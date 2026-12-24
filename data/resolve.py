"""Second and last import step: settle the open cases that import_sources.py left for review.

Run after import_sources.py. Needs pyarrow for one of the sources. Decisions made by reading are in decisions.jsonl.
"""
import csv
import json
import os
import pickle
import re
import subprocess
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor

import align
import match
from common import CACHE, CORRECTIONS, HERE, LAYERS, MASTER, arabic_key, arabic_words, overlap, read_lines, write_lines
from import_sources import BOOKS, COMPANIONS, SAME_EDITION, companion, lexicon_words, load, old_database, raw_info

EVIDENCE, MARGIN = 0.4, 0.15  # calibrated by hiding known matches: 99.6% to 100% come back to the right place
DOUBTS = ("words of the bangla", "bangla may belong", "english names a companion", "same bangla as")


def known_elsewhere(wanted):
    """IDs of the texts that another large Arabic collection has too. `wanted` is {id: words}."""
    import pyarrow.parquet as parquet
    saved = CACHE / "known_elsewhere.json"
    if saved.exists() and (known := json.loads(saved.read_text()))["wanted"] == sorted(wanted):
        return set(known["found"])
    found = set()
    for batch in parquet.ParquetFile(CACHE / "arbml/hadith.parquet").iter_batches(2000, columns=["Text"]):
        for text in batch.column(0).to_pylist():
            words = set(re.findall("[\u0621-\u064a]{3,}", arabic_key(text)))
            found |= {k for k, own in wanted.items() if len(own) >= 5 and len(own & words) >= 0.95 * len(own)}
    saved.write_text(json.dumps({"wanted": sorted(wanted), "found": sorted(found)}))
    return found


def english_words(text):
    return {sys.intern(w[:7]) for w in re.findall("[a-z]{4,}", text.lower())}


def learned_words(layer, split):
    """A word list from `layer` to Bangla, learned once from the texts as import_sources.py wrote them."""
    saved = CACHE / f"lexicon_{layer}.pkl"
    if not saved.exists():
        pairs = []
        for book, *_ in BOOKS[:-1]:
            source = {r["id"]: r["text"] for r in read_lines(MASTER / layer / f"{book}.jsonl")}
            pairs += [(split(source[r["id"]]), match.words(r["text"]))
                      for r in read_lines(MASTER / "bangla" / f"{book}.jsonl") if r["id"] in source]
        saved.write_bytes(pickle.dumps(match.lexicon(pairs)))
    return pickle.loads(saved.read_bytes())


# Hadiths at the edge of a chapter that the second copy, with the right name, puts into the chapter next to it.
CHAPTERS = {"bukhari-521": 9,
            "bukhari-2384": 42,
            "bukhari-2516": 48,
            "bukhari-2711": 54,
            "bukhari-3156": 58,
            "bukhari-4978": 66,
            "muslim-4968": 33,
            "muslim-4969": 33,
            "muslim-4970": 33,
            "muslim-4971": 33,
            "muslim-5885": 41,
            "muslim-5886": 41,
            "tirmidhi-2298": 35,
            "tirmidhi-2735": 42,
            "tirmidhi-2795": 43,
            "tirmidhi-3723": 49,
            "ibnmajah-2435": 15,
            "ibnmajah-2464": 16,
            "ibnmajah-2476": 16,
            "ibnmajah-2477": 16,
            "ibnmajah-2528": 19}


def settle_chapters(book, info):
    """The source gives some hadiths no chapter (0). Take the one on both sides, or the one whose range has the number."""
    ranges = load("info.min.json")[book]["metadata"]
    rows = list(info.values())
    start = 0  # a named chapter 0 is a real introduction at the start of the book
    while ranges["sections"].get("0") and start < len(rows) and rows[start]["chapter"] == 0:
        start += 1
    before = [None] * len(rows)
    after = [None] * len(rows)
    for i in range(start, len(rows)):
        before[i] = rows[i]["chapter"] or (before[i - 1] if i else None)
    for i in range(len(rows) - 1, start - 1, -1):
        after[i] = rows[i]["chapter"] or (after[i + 1] if i + 1 < len(rows) else None)
    for i in range(start, len(rows)):
        if rows[i]["chapter"] == 0:
            number = int(float(rows[i]["id"].split("-")[1]))
            within = [int(c) for c, x in ranges["section_details"].items() if c != "0" and x["hadithnumber_first"]
                      and float(x["hadithnumber_first"]) <= number <= float(x["hadithnumber_last"])]
            found = before[i] if before[i] == after[i] else within[0] if len(within) == 1 else None
            if found:
                rows[i]["chapter"], rows[i]["number_in_chapter"] = found, None
    for key in CHAPTERS.keys() & info.keys():
        info[key]["chapter"], info[key]["number_in_chapter"] = CHAPTERS[key], None


def resolve_book(job):
    book, old_id, translations, from_english, confirmed_elsewhere, decisions = job
    foreign_rows = {str(r[0]): r[1:] for r in old_database().execute("""SELECT hadith_id, bangla_text, chapter_bn, narrator_bn,
        status_bn, note FROM bangla_source1_if WHERE book_id = ? AND bangla_text <> '' ORDER BY CAST(hadith_id AS INTEGER)""",
        (old_id,))} if old_id else {}
    text = {layer: {r["id"]: r["text"] for r in read_lines(p)} if (p := MASTER / layer / f"{book}.jsonl").exists() else {}
            for layer in LAYERS}
    info = {r["id"]: r for r in read_lines(MASTER / "info" / f"{book}.jsonl")}
    arabic, english, bangla, second = (text[layer] for layer in LAYERS)
    entries = raw_info(book)
    for number, entry in entries.items():  # numbers that had no text so far
        if (key := f"{book}-{number}") not in info:
            info[key] = {"id": key, "chapter": entry["reference"]["book"], "number_in_chapter": entry["reference"]["hadith"], "status": "review"}
            if (cited := str(entry.get("arabicnumber") or number)) != number:
                info[key]["cited_as"] = cited
            if grades := [[g["name"].strip(), g["grade"].strip()] for g in entry["grades"] if g["grade"].strip()]:
                info[key]["grades"] = grades
    order, changes, log = sorted(info, key=lambda k: float(k.split("-")[1])), [], Counter()

    def change(layer, key, new, reason, source):
        changes.append({"id": key, "layer": layer, "at": 0, "old": text[layer].get(key, ""), "new": new, "reason": reason, "source": source})
        if new:
            text[layer][key] = new
        else:
            del text[layer][key]

    foreign = {n: row[0].strip() for n, row in foreign_rows.items()}
    foreign_words = {n: match.words(t) for n, t in foreign.items()}
    cosine = align.cosine([*foreign_words.values(), *map(match.words, bangla.values())])

    def translates(arabic_text, english_text, words, bangla_text):
        named = companion(english_text, bangla_text)
        return (0.7 * min(match.fit(translations, lexicon_words(arabic_text), words), 1.5)
                + align.similar(arabic_text, bangla_text) + (0 if named is None else 0.2 if named else -0.5))

    # 0. Decisions made by reading, before anything is placed around these texts
    def edition(k, n):
        _, heading, narrator, grade, note = foreign_rows[n]
        info[k]["islamic_foundation"] = {a: b for a, b in (("number", n), ("heading", heading), ("narrator", narrator),
                                                            ("grade", grade), ("note", note)) if b}

    def take_edition(k, why):
        if k in second:
            change("islamic_foundation", k, "", why, "read and compared")
        return info[k].pop("islamic_foundation", None)
    for k, d in decisions.items():
        if "english" in d.get("layers", ()):
            change("english", k, "", "wrong text: " + d["why"], "read and compared")
        if d["decision"] == "wrong" and "bangla" in d.get("layers", ("bangla",)):
            change("bangla", k, "", "wrong text: " + d["why"], "read and compared")
            if k in second and cosine(match.words(second[k]), match.words(changes[-1]["old"])) >= 0.5:
                take_edition(k, "wrong text: " + d["why"])
        elif d["decision"] == "move":
            moved, own, to = bangla[k], second.get(k), d["to"]
            change("bangla", k, "", f"moved to {to}: {d['why']}", "read and compared")
            change("bangla", to, moved, f"moved from {k}", "read and compared")
            if own and to not in second and not d.get("keep_edition") and cosine(match.words(own), match.words(moved)) >= 0.2:
                row = take_edition(k, f"moved to {to}")
                change("islamic_foundation", to, own, f"moved from {k}", "read and compared")
                info[to]["islamic_foundation"] = row
    placing = {k: d["number"] for k, d in decisions.items() if d["decision"] == "place"}
    if placing:
        taken = set(placing.values())
        for k in order:  # everybody who holds one of these texts gives it back first
            if k in placing or info[k].get("islamic_foundation", {}).get("number") in taken:
                take_edition(k, "book aligned again")
                if k in bangla:
                    change("bangla", k, "", "book aligned again", "arabic")
        for k, n in placing.items():
            change("islamic_foundation", k, foreign[n], "book aligned again", "arabic")
            change("bangla", k, foreign[n], "book aligned again", "arabic")
            edition(k, n)
    for d in decisions.values():
        log[f"read: {d['decision']}"] += 1
    replaced = {c["id"] for c in changes if c["layer"] == "bangla"}
    for k in replaced:  # doubts about a text that is gone
        info[k]["review"] = [x for x in info[k].get("review", ()) if not x.startswith(DOUBTS)]
    for k in [k for k, t in english.items() if re.fullmatch(r"\W*(hadith )?translation (is )?not available\W*", t, re.I)]:
        change("english", k, "", "not a translation", "")

    # 1. Arabic and English that are missing, from the second copy of sunnah.com
    if any(k not in arabic for k in order):
        copy = {str(h["id"]): h for h in sorted(load(f"json/{book}.json")["hadiths"], key=lambda h: h["id"]) if h["arabic"]}
        found = match.by_text(arabic, {k: h["arabic"] for k, h in copy.items()}, arabic_words)
        placed = {k: c for k, (c, score, _) in found.items() if score >= 0.8}
        position, ids, used = {c: i for i, c in enumerate(copy)}, list(copy), set(placed.values())
        write = lambda h: " ".join(x.strip() for x in (h["english"]["narrator"], h["english"]["text"]) if x and x.strip())
        numbered = {}
        if book == "nasai":  # the third source gives the number of each Arabic text
            rows = {str(h["id"]): h["arabic"] for h in load("hf/tirmidhi_hadiths.json") if h["arabic"]}
            rest = {c: copy[c]["arabic"] for c in ids if c not in used}
            numbered = {f"nasai-{n}": c for c, (n, score, margin) in match.by_text(rest, rows, arabic_words).items() if score >= 0.8 and margin >= 1.05}
        for run, low, high in align.gaps(order, placed, position):
            free, empty = [c for c in ids[low + 1:high] if c not in used], [k for k in run if k not in arabic]
            if empty and len(free) == len(empty):
                parts = [[c] for c in free]
            elif book == "tirmidhi" and empty and len(free) == 2 * len(empty):
                parts = [list(pair) for pair in zip(free[::2], free[1::2])]  # two chains of one hadith number
            else:
                parts = [[numbered[k]] if numbered.get(k) in free else [] for k in empty]
            for k, part in zip(empty, parts):
                if part:
                    change("arabic", k, " ".join(copy[c]["arabic"].strip() for c in part), "missing", "json")
                    if k not in english and (written := " ".join(filter(None, (write(copy[c]) for c in part)))):
                        change("english", k, written, "missing", "json")
                    used |= set(part)
                    log["arabic filled"] += 1
            free = [c for c in free if c not in used]
            wanted = [k for k in run if k not in arabic and k in bangla]
            if wanted and free and len(free) <= 40:
                evidence = lambda k, c: translates(copy[c]["arabic"], write(copy[c]), match.words(bangla[k]), bangla[k])
                for i, j, e, margin in align.pair_up(wanted, free, evidence, 0.25):
                    if e >= EVIDENCE and margin >= MARGIN:
                        k, h = wanted[i], copy[free[j]]
                        change("arabic", k, h["arabic"].strip(), "missing", "json")
                        if k not in english and write(h):
                            change("english", k, write(h), "missing", "json")
                        log["arabic filled"] += 1

    # 2. Islamic Foundation texts that had no clear match
    if foreign:
        placed = {k: r["islamic_foundation"]["number"] for k, r in info.items() if "islamic_foundation" in r}
        position, ids, used = {n: i for i, n in enumerate(foreign)}, list(foreign), set(placed.values())

        def evidence(k, n):
            return (translates(arabic.get(k, ""), english.get(k, ""), foreign_words[n], foreign[n])
                    + 2 * cosine(match.words(bangla.get(k, "")), foreign_words[n]))
        for run, low, high in align.gaps(order, placed, position):
            free = [n for n in ids[low + 1:high] if n not in used]
            if not free or len(run) > 100 or len(free) > 100:
                continue
            for i, j, e, margin in align.pair_up(run, free, evidence, 0.25):
                if e < EVIDENCE or margin < MARGIN:
                    continue
                k, n = run[i], free[j]
                change("islamic_foundation", k, foreign[n], "placed by position and content", "islamic_foundation")
                edition(k, n)
                log["islamic foundation placed"] += 1
                if k not in bangla and book in SAME_EDITION:
                    change("bangla", k, foreign[n], "missing", "islamic_foundation")

    # 3. Arabic that the independent copy has inside a neighbouring entry, or that another collection has
    with open(CACHE / f"open/{book}.csv", encoding="utf-8-sig") as file:
        independent = dict(csv.reader(file))
    ids, position = list(independent), {k: i for i, k in enumerate(independent)}
    placed = {k: n for k, (n, score, _) in match.by_text(arabic, independent, arabic_words).items() if score >= 0.8}
    around = {}
    for run, low, high in align.gaps(order, placed, position):
        if high - low <= 8:
            near = set().union(*(arabic_words(independent[n]) for n in ids[max(0, low - 1):high + 2]))
            around.update(dict.fromkeys(run, near))

    def arabic_confirmed(k):
        own = arabic_words(arabic[k])
        return k in placed or k in confirmed_elsewhere or bool(own) and len(own & around.get(k, set())) >= 0.9 * len(own)

    # 4. Is the main Bangla the right one? The Islamic Foundation text is the witness if it fits the Arabic itself.
    place = {k: i for i, k in enumerate(order)}
    neighbours = lambda k: [m for m in order[max(0, place[k] - 6):place[k] + 7] if m != k]
    witness = {k: match.words(t) for k, t in second.items()} if book not in SAME_EDITION else {}
    own_fit = lambda k, words: match.fit(translations, lexicon_words(arabic.get(k, "")), words)
    for k in order:
        if k not in bangla:
            continue
        words, doubts = match.words(bangla[k]), [r for r in info[k].get("review", ()) if r.startswith(DOUBTS)]
        here = cosine(words, witness.get(k, set()))
        there, best = max(((cosine(words, witness.get(m, set())), m) for m in neighbours(k)), default=(0, None))
        if doubts and here >= 0.2 and here >= there and companion(english.get(k), second.get(k)) is not False:
            info[k]["review"] = [r for r in info[k]["review"] if r not in doubts]
            log["doubt cleared by a second translation"] += 1
        elif k in witness and here < 0.12 and there >= 0.35 and own_fit(k, witness[k]) > 1.25 * own_fit(k, words):
            info[k].setdefault("review", []).append(f"bangla is probably the text of {best}")
            log["bangla probably wrong"] += 1
    # The English is a witness too: planted swaps pass this test in 2% of cases.
    both = [k for k in order if k in bangla and k in english]
    where = {k: i for i, k in enumerate(both)}
    for k in both:
        doubts = [r for r in info[k].get("review", ()) if r.startswith(DOUBTS)]
        if doubts:
            words, own_words = match.words(bangla[k]), english_words(english[k])
            others = [english_words(english[m]) for m in both[max(0, where[k] - 4):where[k] + 5] if m != k]
            own = match.fit(from_english, own_words, words)
            other = max((match.fit(from_english, o, words) for o in others if overlap(o, own_words) < 0.8), default=0)
            named = [bool(b.search(match.clean(bangla[k]))) for e, b in COMPANIONS if e.search(english[k][:220])][:1]
            if own >= 0.35 and own >= 1.1 * other and named != [False]:
                info[k]["review"] = [r for r in info[k]["review"] if r not in doubts]
                log["doubt cleared by the english"] += 1
    # One entry in the source for two or three numbers: same English, and one Bangla that may cover only a part.
    for k, m in zip(order, order[1:]):
        if k in bangla and bangla[k] == bangla.get(m) and english.get(k) == english.get(m):
            for one, other in ((k, m), (m, k)):
                info[one].setdefault("combined_with", []).append(other)
                info[one]["review"] = [r for r in info[one].get("review", ()) if not r.startswith((*DOUBTS, "bangla is probably"))]
    for k, d in decisions.items():
        if d["decision"] in ("ok", "doubt") or d.get("layers") == ["english"]:
            info[k]["review"] = [r for r in info[k].get("review", ()) if not r.startswith((*DOUBTS, "bangla is probably"))]
        if d["decision"] == "doubt":
            info[k]["review"].append("read: " + d["why"])
            info[k]["doubt"] = d["code"]

    # 5. What is still open?
    for k in [k for k in order if not any(k in text[x] for x in LAYERS)]:
        del info[k]
    info = {k: info[k] for k in order if k in info}
    settle_chapters(book, info)
    for k, row in info.items():
        reasons = [r for r in row.get("review", ()) if r.startswith((*DOUBTS, "bangla is probably", "damaged", "read: "))]
        reasons += [f"no {x}" for x in ("arabic", "english") if k not in text[x]]
        if k not in bangla and k not in second:
            reasons.append("no bangla")
        row.pop("review", None)
        weak = k in arabic and not arabic_confirmed(k) or k not in bangla
        if reasons:
            row["review"], row["status"] = reasons, "review"
        elif weak or k in replaced:
            row["status"] = "partly checked"
        elif row["status"] == "review":
            row["status"] = "partly checked"
    left = [n for n in foreign if n not in {r["islamic_foundation"]["number"] for r in info.values() if "islamic_foundation" in r}]
    return book, text, info, changes, [(book, n, foreign[n]) for n in left], log


def main():
    started = time.time()
    if (HERE / "VERSION").exists():
        raise SystemExit("The data is frozen. Correct the master files instead (see README.md).")
    if any(c["reason"].startswith("placed by") for c in read_lines(CORRECTIONS / "muslim.jsonl")):
        raise SystemExit("Already done. Run import_sources.py first to start again.")
    open_arabic = {}
    for book, *_ in BOOKS[:-1]:
        wanted = {r["id"] for r in read_lines(MASTER / "info" / f"{book}.jsonl") if "arabic not confirmed" in r.get("review", ())}
        open_arabic[book] = {r["id"]: arabic_words(r["text"]) for r in read_lines(MASTER / "arabic" / f"{book}.jsonl") if r["id"] in wanted}
    known = known_elsewhere({k: words for book in open_arabic.values() for k, words in book.items()})
    translations = learned_words("arabic", lexicon_words)
    from_english = learned_words("english", english_words)
    decisions = defaultdict(dict)
    for d in read_lines(HERE / "decisions.jsonl") if (HERE / "decisions.jsonl").exists() else ():
        decisions[d["id"].split("-")[0]][d["id"]] = d
    jobs = []
    for book, old_id, *_ in BOOKS[:-1]:
        jobs.append((book, old_id, translations, from_english, known & open_arabic[book].keys(), decisions[book]))
    unmatched = []
    # A large book needs most of a gigabyte: use `resolve.py 1` when memory is short.
    with ProcessPoolExecutor(int(sys.argv[1]) if len(sys.argv) > 1 else 4, max_tasks_per_child=1) as pool:
        results = list(pool.map(resolve_book, jobs))  # write only after every book has succeeded
    chapters = read_lines(MASTER / "chapters.jsonl")
    known_chapters = {(c["book"], c["number"]) for c in chapters}
    for book, _, info, *_ in results:
        names = load("info.min.json")[book]["metadata"]["sections"]
        for number in sorted({r["chapter"] for r in info.values()}):
            if (book, number) not in known_chapters:
                chapters.append({"book": book, "number": number, "name_en": names.get(str(number)) or None})
    used = {(book, r["chapter"]) for book, _, info, *_ in results for r in info.values()}
    chapters = [c for c in chapters if (c["book"], c["number"]) in used]
    for c in chapters:  # the source has this name one chapter too early, and none for nasai 3857 to 3938
        if c["book"] == "nasai" and c["number"] in (0, 35):
            c["name_en"] = "The Book of Agriculture" if c["number"] == 0 else "The Book of Oaths and Vows"
    write_lines(MASTER / "chapters.jsonl", sorted(chapters, key=lambda c: ([b[0] for b in BOOKS].index(c["book"]), c["number"])))
    stats = json.loads((HERE / "import_stats.json").read_text(encoding="utf-8"))
    for book, text, info, changes, left, log in results:
        stats[book]["no_text"] = len(raw_info(book)) - len(info)
        for layer in LAYERS:
            if text[layer]:
                write_lines(MASTER / layer / f"{book}.jsonl", ({"id": k, "text": text[layer][k]} for k in info if k in text[layer]))
        write_lines(MASTER / "info" / f"{book}.jsonl", info.values())
        write_lines(CORRECTIONS / f"{book}.jsonl", read_lines(CORRECTIONS / f"{book}.jsonl") + changes)
        unmatched += left
        print(book, dict(log), dict(Counter(r["status"] for r in info.values())))
    with open(HERE / "unmatched.csv", "w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(("book", "islamic_foundation_number", "text"))
        writer.writerows((b, n, " ".join(t.split())[:300]) for b, n, t in unmatched)
    (HERE / "import_stats.json").write_text(json.dumps(stats, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"resolved in {time.time() - started:.0f}s, unmatched {len(unmatched)}")


if __name__ == "__main__":
    if os.environ.get("PYTHONHASHSEED") != "0":  # otherwise ties are settled differently in every run
        sys.exit(subprocess.call([sys.executable, *sys.argv], env={**os.environ, "PYTHONHASHSEED": "0"}))
    sys.stdout.reconfigure(encoding="utf-8")
    main()

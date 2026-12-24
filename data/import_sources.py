"""One-time import: sources -> master/, corrections/, checksums.json.

After version 1.0.0 is frozen this must not run again: correct the master files instead (see README.md).
"""
import csv
import difflib
import gzip
import hashlib
import json
import re
import sqlite3
import subprocess
import sys
import time
import urllib.request
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import match
from common import CACHE, CORRECTIONS, HERE, LAYERS, MASTER, arabic_key, arabic_words, digest, overlap, write_lines

SOURCES = json.loads((HERE / "sources.json").read_text(encoding="utf-8"))

# id, book number in the old app database, English, Arabic, Bangla
BOOKS = [
    ("bukhari", 1, "Sahih al-Bukhari", "صحيح البخاري", "সহিহ বুখারী"),
    ("muslim", 2, "Sahih Muslim", "صحيح مسلم", "সহিহ মুসলিম"),
    ("abudawud", 4, "Sunan Abi Dawud", "سنن أبي داود", "সুনানে আবু দাউদ"),
    ("tirmidhi", 5, "Jami' al-Tirmidhi", "جامع الترمذي", "জামে তিরমিযী"),
    ("nasai", 3, "Sunan al-Nasa'i", "سنن النسائي", "সুনানে নাসাঈ"),
    ("ibnmajah", None, "Sunan Ibn Majah", "سنن ابن ماجه", "সুনানে ইবনে মাজাহ"),
    ("malik", 7, "Muwatta Malik", "موطأ مالك", "মুয়াত্তা ইমাম মালিক"),
    ("daraqutni", 28, "Sunan al-Daraqutni", "سنن الدارقطني", "সুনান আদ-দারাকুতনী"),
]
SAME_EDITION = ("nasai", "malik")  # their main Bangla is the Islamic Foundation text
THIRD = {"bukhari": "hadiths", "muslim": "muslim_hadiths", "nasai": "tirmidhi_hadiths"}  # sic, see sources.json

# Companion named at the start of the English text, and the spellings of that name in Bangla.
COMPANIONS = [(re.compile(e), re.compile(match.clean(b))) for e, b in (
    ("['`‘]?A['`’]?ishah?", "আয়িশা|আয়েশা|আয়শা|আইশা"),
    ("Abu Hurairah?", "হুরায়রা|হুরাইরা"), ("Anas", "আনাস"), ("Jabir", "জাবির|জাবের"),
    ("(?:Ibn|bin|b\\.) ['`‘]?Abbas", "আব্বাস"), ("(?:Ibn|bin|b\\.) ['`‘]?Umar", "উমর|উমার|ওমর"),
    ("Hudhaifah?", "হুযায়ফা|হুযাইফা"), ("Umm Salamah?", "সালামা|সালমা"), ("Samurah?", "সামুরা"),
)]

# Safe removals from the Bangla. Every pattern was read against all its hits before use.
PUBLISHERS = "প্রকাশনী|ফাউন্ডেশন|সেন্টার"
PUBLISHER_NOTE = re.compile(rf"\s*[(\[](?=[^()\[\]]*(?:{PUBLISHERS}))[^()\[\]]*[)\]]"
                            rf"|\s*(?:আধুনিক প্রকাশনী|ইসলাম\S* ফাউন্ডেশন)[^।()\[\]]{{0,70}}$")
EMPTY_MARK = re.compile(r"\s*\[[0-9]{1,2}\]")  # not \d: [১৮] in Bangla digits is a link to hadith 18
GRADE_AT_END = re.compile(r"(?<=[।!?\]’”'\")])\s*((?:খুবই )?(?:সহীহ|সহিহ|হাসান|যঈফ|দুর্বল|মুনকার|শায)(?![\u0980-\u09ff])[^।\[\]()]{0,60})।?\s*$")
PARALLELS = re.compile(r"[(\[]\s*((?:[০-৯]{1,4}\s*[,;]\s*)*[০-৯]{1,4})\s*[,;]?\s*(?:(?:মুসলিম|ম(?=[\s০-৯])|আহমাদ)[^)\]]*)?[)\]]")


def by_number(rows):
    return dict(sorted(rows, key=lambda row: float(row[0])))


def download(item):
    name, source = item
    path = CACHE / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(source["url"], timeout=90) as reply:
            path.write_bytes(reply.read())
    found = hashlib.sha256(path.read_bytes()).hexdigest()
    if found != source["sha256"]:
        raise SystemExit(f"{name}: SHA-256 is {found}, expected {source['sha256']}")


def old_database():
    """The app's first database, read from git history because the file itself will be replaced."""
    path = CACHE / "old.sqlite"
    if not path.exists():
        packed = subprocess.run(["git", "show", SOURCES["islamic_foundation"]], cwd=HERE, check=True, capture_output=True)
        path.write_bytes(gzip.decompress(packed.stdout))
    return sqlite3.connect(f"{path.as_uri()}?mode=ro", uri=True)


def load(name):
    return json.loads((CACHE / name).read_text(encoding="utf-8"))


def lexicon_words(text):
    return {sys.intern((w[2:] if w.startswith("ال") and len(w) > 4 else w)[:6]) for w in arabic_words(text)}


def companion(english, bangla):
    """True or False if the English starts with a known companion; None if it does not."""
    for name, spellings in COMPANIONS:
        if english and bangla and name.search(english[:220]):
            return bool(spellings.search(match.clean(bangla)[:700]))
    return None


class Book:
    """The four text layers of one book, and a record of every change made to them."""

    def __init__(self, book):
        self.book, self.changes = book, []
        self.text = {layer: {} for layer in LAYERS}

    def change(self, layer, number, start, end, new, reason, source=""):
        text = self.text[layer].get(number, "")
        self.changes.append({"id": f"{self.book}-{number}", "layer": layer, "at": start,
                             "old": text[start:end], "new": new, "reason": reason, "source": source})
        self.text[layer][number] = text[:start] + new + text[end:]

    def remove(self, layer, number, pattern, reason):
        while found := pattern.search(self.text[layer][number]):
            self.change(layer, number, found.start(), found.end(), "", reason)


def fill_from_copy(b, order):
    """Add missing Arabic and English and repair damaged letters from the second copy of sunnah.com."""
    copy = {str(h["id"]): h for h in sorted(load(f"json/{b.book}.json")["hadiths"], key=lambda h: h["id"]) if h["arabic"]}
    copied, arabic = list(copy), b.text["arabic"]
    english = lambda h: " ".join(x.strip() for x in (h["english"]["narrator"], h["english"]["text"]) if x and x.strip())
    found = match.by_text(arabic, {k: h["arabic"] for k, h in copy.items()}, arabic_words)
    link = {n: k for n, (k, score, _) in found.items()
            if overlap(arabic_words(arabic[n]), arabic_words(copy[k]["arabic"])) >= 0.95 and score >= 0.8}
    filled = set()
    for n, k in link.items():
        if n not in b.text["english"] and english(copy[k]):
            b.change("english", n, 0, 0, english(copy[k]), "missing", "json")
            filled.add(n)
        if "\ufffd" in arabic[n] and "\ufffd" not in copy[k]["arabic"]:
            before, after = arabic[n], copy[k]["arabic"]
            edits = [o for o in difflib.SequenceMatcher(None, before, after, autojunk=False).get_opcodes()
                     if o[0] != "equal" and "\ufffd" in before[o[1]:o[2]] and o[4] - o[3] <= 12]
            for _, i, j, p, q in reversed(edits):
                b.change("arabic", n, i, j, after[p:q], "damaged letters", "json")
    # A run of hadiths without Arabic is filled only if the copy has exactly as many texts in that place.
    place, used = {k: i for i, k in enumerate(copied)}, set(link.values())
    run = []
    for index, n in enumerate(order + [None]):
        if n is not None and n not in arabic:
            run.append(n)
            continue
        if run:
            first = order[index - len(run) - 1] if index > len(run) else None
            if first in link and n in link:
                between = [k for k in copied[place[link[first]] + 1:place[link[n]]] if k not in used]
                if len(between) == len(run):
                    for target, k in zip(run, between):
                        b.change("arabic", target, 0, 0, copy[k]["arabic"].strip(), "missing", "json")
                        if target not in b.text["english"] and english(copy[k]):
                            b.change("english", target, 0, 0, english(copy[k]), "missing", "json")
                        filled.add(target)
        run = []
    return filled


def import_book(job):
    book, order, raw, foreign_rows, translations = job
    b = Book(book)
    for layer, texts in raw.items():
        b.text[layer] = {n: t for n, t in texts.items()}
    foreign = {k: row[0].strip() for k, row in foreign_rows.items()}
    original_bangla = dict(b.text["bangla"])

    # 1. The Islamic Foundation texts
    candidates = match.by_text(foreign, original_bangla) if foreign else {}
    matches = match.confident(candidates, foreign, original_bangla)
    edition = {target: k for k, target in matches.items()}
    b.text["islamic_foundation"] = {n: foreign[edition[n]] for n in order if n in edition}
    original = {layer: dict(b.text[layer]) for layer in LAYERS}

    # 2. Safe corrections, all recorded
    filled = fill_from_copy(b, order)
    printed_grade, parallels = {}, defaultdict(set)
    for n in list(b.text["bangla"]):
        if book == "bukhari":
            for group in PARALLELS.findall(match.clean(b.text["bangla"][n])):
                parallels[n] |= {str(int(x)) for x in re.findall("[০-৯]+", group)} - {n}
        b.remove("bangla", n, re.compile(r"^।\s*"), "stray mark at the start")
        if book in ("bukhari", "muslim"):
            b.remove("bangla", n, PUBLISHER_NOTE, "broken publisher reference")
        marks = re.findall(r"\[([0-9]{1,2})\]", b.text["bangla"][n])
        if len(marks) == len(set(marks)):  # a repeated mark could be the note itself
            b.remove("bangla", n, EMPTY_MARK, "footnote mark without a footnote")
        if book == "abudawud" and (found := GRADE_AT_END.search(b.text["bangla"][n])):
            printed_grade[n] = found[1].strip()
            b.change("bangla", n, found.start(), found.end(), "", "grade moved to its own field")

    # 3. Independent checks
    arabic, english, bangla = (b.text[x] for x in ("arabic", "english", "bangla"))
    with open(CACHE / f"open/{book}.csv", encoding="utf-8-sig") as file:
        independent = dict(csv.reader(file))
    best = match.by_text(arabic, independent, arabic_words)
    arabic_ok = {n for n, (k, *_) in best.items() if overlap(arabic_words(arabic[n]), arabic_words(independent[k])) >= 0.8}

    strong, in_place, better_elsewhere = set(), set(), {}
    if book in THIRD:
        third = by_number((str(i), h) for i, h in enumerate(load(f"hf/{THIRD[book]}.json")) if h["arabic"] and h["translation"])
        if book != "nasai":
            third = dict(sorted(third.items(), key=lambda x: float(re.sub("[^0-9.]", "", str(x[1]["id"])) or 0)))
        by_arabic = match.by_text({k: h["arabic"] for k, h in third.items()}, arabic, arabic_words)
        linked = {k: n for k, (n, score, margin) in by_arabic.items() if score >= 0.75 and margin >= 1.05}
        by_bangla = match.by_text({k: third[k]["translation"] for k in linked}, bangla)
        for k, (n, score, margin) in by_bangla.items():
            here = linked[k]
            if n == here or bangla.get(n) == bangla.get(here):
                strong.add(here)
            elif score >= 0.4 and margin >= 1.4 and here in bangla:
                better_elsewhere[here] = n
    # The Islamic Foundation text confirms the order only where its own numbers run without a jump,
    # and nothing where the main Bangla is that same text.
    in_order = [n for n in order if n in edition] if book not in SAME_EDITION else []
    for i, n in enumerate(in_order[1:-1], 1):
        before, own, after = (int(edition[in_order[i + s]]) for s in (-1, 0, 1))
        if before < own < after and companion(english.get(n), foreign[edition[n]]) is not False:
            in_place.add(n)
    # Do the words of the Bangla translate this Arabic, or rather the Arabic of a neighbour?
    fits, fits_better = set(), {}
    both = [n for n in order if n in arabic and n in bangla]
    sources = {n: lexicon_words(arabic[n]) for n in both}
    targets = {n: match.words(bangla[n]) for n in both}
    for i, n in enumerate(both):
        own = match.fit(translations, sources[n], targets[n])
        other, best_neighbour = max(((match.fit(translations, sources[m], targets[n]), m) for m in both[max(0, i - 4):i + 5]
                                     if m != n and overlap(sources[n], sources[m]) < 0.8), default=(0, None))
        if own >= 0.35 and own >= 1.25 * other:
            fits.add(n)
        elif other >= 0.35 and other > 1.25 * own:
            fits_better[n] = (best_neighbour, other >= 0.5 and other > 1.5 * own)
    bangla_ok = strong | fits | (in_place - fits_better.keys())

    # 4. Status of every hadith, with the reasons for a review
    same = defaultdict(list)
    for n, text in bangla.items():
        same[text].append(n)
    info = []
    present = [n for n in order if any(n in b.text[x] for x in LAYERS)]
    entries = raw_info(book)
    for n in present:
        reasons = [f"no {x}" for x in ("arabic", "english", "bangla") if n not in b.text[x]]
        if n in filled:
            reasons.append("filled from another copy")
        if n in arabic and n not in arabic_ok:
            reasons.append("arabic not confirmed")
        if "\ufffd" in arabic.get(n, ""):
            reasons.append("damaged arabic")
        if n not in strong and fits_better.get(n, (0, False))[1]:
            reasons.append(f"words of the bangla fit {book}-{fits_better[n][0]} better")
        if n in better_elsewhere and n not in bangla_ok:
            reasons.append(f"bangla may belong to {book}-{better_elsewhere[n]}")
        twins = [t for t in same.get(bangla.get(n), ()) if t != n and n in bangla]
        if any(overlap(arabic_words(arabic.get(n, "")), arabic_words(arabic.get(t, ""))) < 0.6 for t in twins):
            reasons.append("same bangla as " + ", ".join(f"{book}-{t}" for t in twins))
        if companion(english.get(n), bangla.get(n)) is False and n not in bangla_ok:
            reasons.append("english names a companion that the bangla does not")
        entry = entries[n]
        row = {"id": f"{book}-{n}", "chapter": entry["reference"]["book"], "number_in_chapter": entry["reference"]["hadith"],
               "status": "review" if reasons else "checked" if n in arabic_ok and n in bangla_ok else "partly checked"}
        cited = str(entry.get("arabicnumber") or n)
        if cited != n:
            row["cited_as"] = cited
        if reasons:
            row["review"] = reasons
        if entry["grades"]:
            row["grades"] = [[g["name"].strip(), g["grade"].strip()] for g in entry["grades"] if g["grade"].strip()]
        if n in printed_grade:
            row["bangla_grade"] = printed_grade[n]
        related = sorted((x for x in parallels.get(n, ()) if x in arabic and (n in parallels.get(x, ())
                          or overlap(arabic_words(arabic.get(n, "")), arabic_words(arabic[x])) >= 0.5)), key=int)
        if related:
            row["related"] = [f"{book}-{x}" for x in related]
        if n in edition:
            _, heading, narrator, grade, note = foreign_rows[edition[n]]
            row["islamic_foundation"] = {k: v for k, v in (("number", edition[n]), ("heading", heading),
                                         ("narrator", narrator), ("grade", grade), ("note", note)) if v}
        info.append(row)
    left = [(book, k, *candidates.get(k, ("", 0, 0)), re.sub(r"\s+", " ", t)[:160]) for k, t in foreign.items() if k not in matches]
    listed = sum(len(p) for p in parallels.values())
    kept = sum(len(r.get("related", ())) for r in info)
    drift = match.accuracy(matches, original_bangla) if book == "muslim" else None
    sections = load("info.min.json")[book]["metadata"]["sections"]
    chapters = [{"book": book, "number": c, "name_en": sections.get(str(c)) or None} for c in sorted({r["chapter"] for r in info})]
    return b, original, info, chapters, left, {"parallels": [kept, listed], "matching": drift,
                                               "no_text": len(order) - len(present)}


def raw_info(book):
    return {str(h["hadithnumber"]): h for h in load("info.min.json")[book]["hadiths"]}


def main():
    started = time.time()
    if (HERE / "VERSION").exists():
        raise SystemExit("The data is frozen. Correct the master files instead (see README.md).")
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(download, SOURCES["files"].items()))
    old = old_database()
    jobs, result = [], {}
    for book, old_id, *_ in BOOKS:
        rows = by_number((str(r[0]), r[1:]) for r in old.execute("""SELECT hadith_id, bangla_text, chapter_bn, narrator_bn,
            status_bn, note FROM bangla_source1_if WHERE book_id = ? AND bangla_text <> ''""", (old_id,))) if old_id else {}
        if book == "daraqutni":
            only = rows
            continue
        raw = {layer: by_number((str(h["hadithnumber"]), h["text"].strip())
                                for h in load(f"editions/{code}-{book}.min.json")["hadiths"] if h["text"].strip())
               for layer, code in (("arabic", "ara"), ("english", "eng"), ("bangla", "ben"))}
        jobs.append((book, sorted(raw_info(book), key=float), raw, rows))
    translations = match.lexicon((lexicon_words(raw["arabic"][n]), match.words(text))
                                 for _, _, raw, _ in jobs for n, text in raw["bangla"].items() if n in raw["arabic"])
    jobs = [(*job, translations) for job in jobs]
    with ProcessPoolExecutor(7) as pool:
        for done in pool.map(import_book, jobs):
            result[done[0].book] = done

    checksums, chapters, review, stats = {}, [], [], {}
    for book, *_ in BOOKS[:-1]:
        b, original, info, own_chapters, left, numbers = result[book]
        chapters += own_chapters
        review += left
        stats[book] = numbers
        for layer in LAYERS:
            texts = {f"{book}-{n}": t for n, t in sorted(b.text[layer].items(), key=lambda x: float(x[0])) if t}
            if texts:
                write_lines(MASTER / layer / f"{book}.jsonl", ({"id": k, "text": t} for k, t in texts.items()))
                checksums[f"{layer}/{book}"] = digest({f"{book}-{n}": t for n, t in original[layer].items()})
        write_lines(MASTER / "info" / f"{book}.jsonl", info)
        write_lines(CORRECTIONS / f"{book}.jsonl", b.changes)
    texts = {f"daraqutni-{n}": r[0].strip() for n, r in only.items()}
    write_lines(MASTER / "bangla" / "daraqutni.jsonl", ({"id": k, "text": t} for k, t in texts.items()))
    checksums["bangla/daraqutni"] = digest(texts)
    write_lines(MASTER / "info" / "daraqutni.jsonl", ({
        "id": f"daraqutni-{n}", "status": "review", "review": ["no arabic", "no english"], "islamic_foundation": {k: v for k, v in (
            ("number", n), ("heading", r[1]), ("narrator", r[2]), ("grade", r[3]), ("note", r[4])) if v}} for n, r in only.items()))
    write_lines(MASTER / "chapters.jsonl", chapters)
    publisher = dict.fromkeys((*SAME_EDITION, "daraqutni"), "Islamic Foundation")
    write_lines(MASTER / "books.jsonl", ({"id": x[0], "name_en": x[2], "name_ar": x[3], "name_bn": x[4],
                                          "bangla_publisher": publisher.get(x[0])} for x in BOOKS))
    for name, value in (("checksums", checksums), ("import_stats", stats)):
        (HERE / f"{name}.json").write_text(json.dumps(value, indent=1) + "\n", encoding="utf-8", newline="\n")
    with open(HERE / "unmatched.csv", "w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(("book", "islamic_foundation_number", "best_candidate", "score", "margin", "text_start"))
        writer.writerows(review)
    print(f"imported in {time.time() - started:.0f}s", stats)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()

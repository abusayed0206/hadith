"""Build out/hadith.sqlite.gz from the master files and check everything.

Usage: python data/build.py      (Python 3.12+, no packages, no internet)
"""
import csv
import gzip
import hashlib
import json
import random
import re
import sqlite3
import sys
import time
from collections import Counter, defaultdict

from common import CORRECTIONS, HERE, LAYERS, MASTER, OUT, arabic_key, bangla_key, digest, notes, read_chapters, read_lines, undo, without_number
from import_sources import companion

SCHEMA = """
CREATE TABLE books (
  id TEXT PRIMARY KEY, position INTEGER NOT NULL,
  name_en TEXT NOT NULL, name_ar TEXT NOT NULL, name_bn TEXT NOT NULL,
  bangla_publisher TEXT           -- NULL: not confirmed
) WITHOUT ROWID;
CREATE TABLE chapters (
  book_id TEXT NOT NULL REFERENCES books(id), number INTEGER NOT NULL, name_en TEXT NOT NULL, name_bn TEXT NOT NULL,
  name_bn_reviewed INTEGER NOT NULL,  -- 0: a draft that no person has approved
  PRIMARY KEY (book_id, number)
) WITHOUT ROWID;
CREATE TABLE hadiths (
  rowid INTEGER PRIMARY KEY,      -- internal, also used by the search index; may change
  id TEXT NOT NULL UNIQUE,        -- permanent, such as bukhari-52
  book_id TEXT NOT NULL REFERENCES books(id),
  number TEXT NOT NULL,
  cited_as TEXT,                  -- only where people cite another number: muslim-1000 is "445.02"
  chapter INTEGER, number_in_chapter INTEGER,
  status TEXT NOT NULL CHECK (status IN ('checked', 'partly checked', 'review', 'confirmed')),
  arabic TEXT, english TEXT, bangla TEXT,
  bangla_grade TEXT,              -- grade printed with the Bangla text
  FOREIGN KEY (book_id, chapter) REFERENCES chapters(book_id, number)
);
CREATE INDEX hadiths_chapter ON hadiths(book_id, chapter);
CREATE INDEX hadiths_cited_as ON hadiths(book_id, cited_as) WHERE cited_as IS NOT NULL;
CREATE TABLE islamic_foundation (
  hadith INTEGER PRIMARY KEY REFERENCES hadiths(rowid),
  number TEXT NOT NULL,           -- the number in this edition, never a hadith number
  text TEXT,                      -- NULL: the same text as hadiths.bangla
  heading TEXT, narrator TEXT, grade TEXT, note TEXT
);
CREATE TABLE grades (
  hadith INTEGER NOT NULL REFERENCES hadiths(rowid), scholar TEXT NOT NULL, grade TEXT NOT NULL,
  PRIMARY KEY (hadith, scholar, grade)
) WITHOUT ROWID;
CREATE TABLE combined (            -- one text for two or three numbers; the Bangla may cover only a part
  hadith INTEGER NOT NULL REFERENCES hadiths(rowid), other INTEGER NOT NULL REFERENCES hadiths(rowid),
  PRIMARY KEY (hadith, other)
) WITHOUT ROWID;
CREATE TABLE note_texts (code TEXT PRIMARY KEY, bn TEXT NOT NULL, en TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE notes (               -- show next to this text, never inside it
  hadith INTEGER NOT NULL REFERENCES hadiths(rowid),
  layer TEXT NOT NULL CHECK (layer IN ('arabic', 'english', 'bangla')),
  code TEXT NOT NULL REFERENCES note_texts(code),
  other TEXT NOT NULL,            -- hadith IDs that replace {other} in the text, or empty
  PRIMARY KEY (hadith, layer, code)
) WITHOUT ROWID;
CREATE TABLE related (
  hadith INTEGER NOT NULL REFERENCES hadiths(rowid), other INTEGER NOT NULL REFERENCES hadiths(rowid),
  PRIMARY KEY (hadith, other)
) WITHOUT ROWID;
"""

# The app must prepare a query exactly like bangla_key and arabic_key before it searches.
SEARCH = """CREATE VIRTUAL TABLE search USING fts5(bangla, english, arabic, content='',
  tokenize="unicode61 remove_diacritics 0 categories 'L* N* Co Mn Mc'")"""


def same_text(a, b):
    plain = lambda text: re.sub(r"\s+", " ", re.sub(r"^(?:রেওয়ায়ত\s*)?[০-৯]+\s*[.।]\s*", "", bangla_key(text))).strip()
    return bool(a and b) and plain(a) == plain(b)


def load_master(fail):
    """All texts and facts by hadith ID, after proving that every change since the import is recorded."""
    checksums = json.loads((HERE / "checksums.json").read_text(encoding="utf-8"))
    books = read_lines(MASTER / "books.jsonl")
    text, info = {layer: {} for layer in LAYERS}, {}
    for book in (b["id"] for b in books):
        changes = defaultdict(list)
        for change in read_lines(CORRECTIONS / f"{book}.jsonl") if (CORRECTIONS / f"{book}.jsonl").exists() else ():
            changes[change["layer"], change["id"]].append(change)
        for row in read_lines(MASTER / "info" / f"{book}.jsonl"):
            if row["id"] in info:
                fail(f"{row['id']} is there twice")
            info[row["id"]] = row
        for layer in LAYERS:
            path = MASTER / layer / f"{book}.jsonl"
            rows = read_lines(path) if path.exists() else []
            own = {row["id"]: row["text"] for row in rows}
            if len(own) != len(rows):
                fail(f"{layer}/{book}: an ID is there twice")
            text[layer].update(own)
            try:
                first = {k: undo(own.get(k, ""), changes.get((layer, k), ())) for k in
                         {*own, *(k for name, k in changes if name == layer)}}
            except ValueError as error:
                fail(str(error))
                continue
            if rows and digest({k: t for k, t in first.items() if t}) != checksums.get(f"{layer}/{book}"):
                fail(f"{layer}/{book}: a text was changed without a correction record")
    for layer in LAYERS:
        for unknown in text[layer].keys() - info.keys():
            fail(f"{unknown} is in {layer} but not in info")
    return books, text, info


def main():
    started = time.time()
    failures = []
    fail = failures.append
    books, text, info = load_master(fail)
    if failures:
        sys.exit("FAILED:\n" + "\n".join(failures[:20]))

    OUT.mkdir(exist_ok=True)
    path = OUT / "hadith.sqlite"
    path.unlink(missing_ok=True)
    db = sqlite3.connect(path)
    db.executescript(SCHEMA)
    db.executemany("INSERT INTO books VALUES (?,?,?,?,?,?)", (
        (b["id"], n, b["name_en"], b["name_ar"], b["name_bn"], b["bangla_publisher"]) for n, b in enumerate(books, 1)))
    db.executemany("INSERT INTO chapters VALUES (:book, :number, :name_en, :name_bn, :reviewed)", read_chapters())
    rowid = {key: n for n, key in enumerate(info, 1)}
    note_texts = json.loads((HERE / "notes.json").read_text(encoding="utf-8"))
    db.executemany("INSERT INTO note_texts VALUES (?,?,?)", ((code, t["bn"], t["en"]) for code, t in note_texts.items()))
    arabic, english, bangla, second = (text[layer] for layer in LAYERS)
    for key, row in info.items():
        book, number = key.split("-", 1)
        n = rowid[key]
        db.execute("INSERT INTO hadiths VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", (
            n, key, book, number, row.get("cited_as"), row.get("chapter"), row.get("number_in_chapter"), row["status"],
            arabic.get(key), english.get(key), without_number(bangla.get(key)), row.get("bangla_grade")))
        db.executemany("INSERT INTO notes VALUES (?,?,?,?)", ((n, *note) for note in notes(row, text)))
        db.executemany("INSERT OR IGNORE INTO grades VALUES (?,?,?)", ((n, *grade) for grade in row.get("grades", ())))
        for table, others in (("related", "related"), ("combined", "combined_with")):
            db.executemany(f"INSERT INTO {table} VALUES (?,?)", ((n, rowid[other]) for other in row.get(others, ())))
        if edition := row.get("islamic_foundation"):
            db.execute("INSERT INTO islamic_foundation VALUES (?,?,?,?,?,?,?)", (
                n, edition["number"], None if same_text(second.get(key), bangla.get(key)) else without_number(second.get(key)),
                *(edition.get(x) for x in ("heading", "narrator", "grade", "note"))))
    db.commit()

    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok" or db.execute("PRAGMA foreign_key_check").fetchall():
        fail("the database is not consistent")
    overview = []
    for b in books:
        keys = [k for k in info if k.startswith(b["id"] + "-")]
        named = [x for k in keys if (x := companion(english.get(k), bangla.get(k))) is not None]
        if named and sum(named) / len(named) < 0.9:
            fail(f"{b['id']}: the Bangla names the right companion in only {sum(named)} of {len(named)}")
        status = Counter(info[k]["status"] for k in keys)
        full = sum(k in arabic and k in english and k in bangla for k in keys)
        overview.append(f"| {b['name_en']} | {len(keys)} | {full} | {status['checked']} | {status['partly checked']} | {status['review']} | {status['confirmed']} |")

    # The search index is only tried here: the app creates its own on first launch.
    index = sqlite3.connect(":memory:")
    index.execute(SEARCH)
    ready = {k: (bangla_key(bangla.get(k)), (english.get(k) or "").lower(), arabic_key(arabic.get(k))) for k in info}
    index.executemany("INSERT INTO search(rowid, bangla, english, arabic) VALUES (?,?,?,?)", ((rowid[k], *t) for k, t in ready.items()))
    searches = []
    for field, column, word in ((0, "bangla", "রোযা"), (0, "bangla", "যাকাত"), (1, "english", "fasting"),
                                (2, "arabic", arabic_key("الصلاة")), (2, "arabic", "رمضان")):
        start = re.compile(r"(?<![^\W_])(?<![\u0980-\u09ff])" + re.escape(bangla_key(word)))
        expected = {rowid[k] for k, t in ready.items() if start.search(t[field])}
        found = {r[0] for r in index.execute("SELECT rowid FROM search WHERE search MATCH ?", (f'{column}:"{bangla_key(word)}"*',))}
        searches.append(f"| {word} | {len(found)} | {len(expected)} |")
        if not found or len(found & expected) < 0.99 * max(len(found), len(expected)):
            fail(f"search for {word}: found {len(found)}, expected {len(expected)}")
    index.close()

    combined = db.execute("SELECT count(DISTINCT hadith) FROM combined").fetchone()[0]
    only_second = db.execute("SELECT count(*) FROM hadiths h JOIN islamic_foundation f ON f.hadith = h.rowid WHERE bangla IS NULL").fetchone()[0]
    noted = db.execute("SELECT code, count(*) FROM notes GROUP BY 1 ORDER BY 2 DESC").fetchall()
    related, parts = db.execute("SELECT count(*), count(DISTINCT hadith) FROM related").fetchone()
    db.execute("VACUUM")
    db.close()
    packed = OUT / "hadith.sqlite.gz"
    packed.unlink(missing_ok=True)
    if not failures:
        packed.write_bytes(gzip.compress(path.read_bytes(), 9, mtime=0))

    waiting = [(k, r) for k, r in info.items() if r["status"] == "review" and not k.startswith("daraqutni")]
    with open(HERE / "review.csv", "w", encoding="utf-8-sig", newline="") as file:
        writer = csv.writer(file)
        writer.writerow(("id", "why", "arabic", "english", "bangla", "islamic_foundation"))
        writer.writerows((k, "; ".join(r["review"]), *(re.sub(r"\s+", " ", t.get(k, ""))[:400] for t in (arabic, english, bangla, second)))
                         for k, r in waiting)
    reasons = Counter(re.sub(r"(bukhari|muslim|abudawud|tirmidhi|nasai|ibnmajah|malik)-\S+", "another hadith", reason)
                      for _, r in waiting for reason in r["review"])
    fixes = Counter((c["layer"], re.sub(r"^(wrong text|moved to|moved from).*", r"\1", c["reason"])) for f in sorted(CORRECTIONS.glob("*.jsonl")) for c in read_lines(f))
    stats = json.loads((HERE / "import_stats.json").read_text(encoding="utf-8"))
    correct, tested = stats["muslim"]["matching"]
    random.seed(1)
    flat = lambda s: re.sub(r"\s+", " ", s or "-")
    with open(HERE / "SAMPLE.md", "w", encoding="utf-8", newline="\n") as sample:
        sample.write("# Random sample to read\n\nIn every entry, all texts should be the same hadith.\n")
        for b in books[:-1]:
            keys = [k for k, r in info.items() if k.startswith(b["id"] + "-") and r["status"] != "review" and k in english and k in arabic and len(bangla.get(k, "x" * 700)) < 700]
            for k in sorted(random.sample(keys, 5), key=rowid.get):
                sample.write(f"\n## {k} ({info[k]['status']})\n\n- **Arabic:** {flat(arabic[k])}\n- **English:** {flat(english[k])}\n- **Bangla:** {flat(bangla[k])}\n")
                if k in second and not same_text(second[k], bangla[k]):
                    sample.write(f"- **Islamic Foundation:** {flat(second[k])}\n")
    mb = lambda file: f"{file.stat().st_size / 1e6:.1f} MB"
    lines = ["# Data quality report", "", "Written by `data/build.py`; do not edit.", "",
             "**Result: all checks passed.**" if not failures else "**FAILED:** " + "; ".join(failures), "",
             "| Book | Hadiths | All 3 languages | Checked | Partly checked | Review | Confirmed by a person |", "|---|---|---|---|---|---|---|", *overview, "",
             "- **Checked:** the Arabic agrees with an independent copy, and the Bangla is confirmed by another translation or by its words.",
             "- **Partly checked:** nothing looks wrong, but one of the two has no second witness, or only the Islamic Foundation text is there.",
             "- **Review:** something is missing or looks wrong. A person must read it.",
             "- These are checks by a computer. They find mixed-up texts, not mistakes in a translation.", "",
             "## Why hadiths need a review", "", "| Reason | Hadiths |", "|---|---|", *(f"| {r} | {n} |" for r, n in reasons.most_common()), "",
             "## Recorded corrections", "", "| Layer | Reason | Changes |", "|---|---|---|", *(f"| {l} | {r} | {n} |" for (l, r), n in fixes.most_common()), "",
             "## More", "",
             f"- Islamic Foundation texts: {len(second)} matched ({correct} of {tested} correct in a test on Sahih Muslim). The rest is in `unmatched.csv`.",
             f"- Related hadiths: {related} links from {parts} hadiths, all in Sahih al-Bukhari.",
             f"- Combined hadiths: {combined} numbers share one text with their neighbour. Their Bangla may cover only a part.",
             f"- {only_second} hadiths have no main Bangla but do have the Islamic Foundation text.",
             "- Numbers without any text: " + ", ".join(f"{b} {s['no_text']}" for b, s in stats.items() if s["no_text"]) + ".", "",
             "| Note shown to readers | Hadiths |", "|---|---|", *(f"| {note_texts[c]['en']} | {n} |" for c, n in noted), "",
             "| Search | Found | Contain it |", "|---|---|---|", *searches, ""]
    if not failures:
        lines += [f"Database {mb(path)}, packed {mb(packed)}, without the search index.", ""]
    (HERE / "REPORT.md").write_text("\n".join(lines), encoding="utf-8", newline="\n")
    if failures:
        sys.exit("FAILED:\n" + "\n".join(failures))
    print(f"built in {time.time() - started:.0f}s, sha256", hashlib.sha256(packed.read_bytes()).hexdigest())


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()

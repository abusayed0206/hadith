"""Write the Mintlify site from the master files into site/.

Usage: python data/pages.py
"""
import json
import re
import sys
from collections import Counter, defaultdict

from build import load_master
from common import HERE, notes, read_chapters, without_number

SITE = HERE.parent / "site"
PER_PAGE = 40  # fixed once the site is public: another value moves hadiths to other addresses
SHORT = {"bukhari": "Bukhari", "muslim": "Muslim", "abudawud": "Abu Dawud", "tirmidhi": "Tirmidhi", "nasai": "Nasai",
         "ibnmajah": "Ibn Majah", "malik": "Malik", "daraqutni": "Daraqutni"}
TABS = {"bukhari": "বুখারী", "muslim": "মুসলিম", "abudawud": "আবু দাউদ", "tirmidhi": "তিরমিযী", "nasai": "নাসাঈ",
        "ibnmajah": "ইবনে মাজাহ", "malik": "মালিক", "daraqutni": "দারাকুতনী"}
BANGLA_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def plain(text):
    """Text that MDX shows as it is: no Markdown, no JSX, no variables, no math."""
    text = re.sub(r"[\\`*_{}\[\]<>#|~$&]", lambda m: f"&#{ord(m[0])};", text.strip())
    return re.sub(r"[ \t]*\n\s*", "<br />", text)


def quoted(text):
    return json.dumps(text, ensure_ascii=False)


def write(path, text):
    """Leaves an unchanged file alone, so that a running preview reloads only what is new."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if not path.exists() or path.read_text(encoding="utf-8") != text:
        path.write_text(text, encoding="utf-8", newline="\n")


def main():
    problems = []
    books, text, info = load_master(problems.append)
    if problems:
        sys.exit("\n".join(problems[:10]))
    messages = json.loads((HERE / "notes.json").read_text(encoding="utf-8"))
    names = {(c["book"], c["number"]): c for c in read_chapters()}
    drafts = sum(not c["reviewed"] for c in names.values())
    arabic, english, bangla, second = (text[x] for x in ("arabic", "english", "bangla", "islamic_foundation"))

    # 1. The page of every hadith
    pages, page_of = [], {}
    chapters = defaultdict(list)
    for key, row in info.items():
        chapters[key.split("-")[0], row.get("chapter")].append(key)
    for (book, chapter), keys in chapters.items():
        parts = [keys[i:i + PER_PAGE] for i in range(0, len(keys), PER_PAGE)]
        for n, part in enumerate(parts, 1):
            path = f"{book}/{'part' if chapter is None else chapter}" + (f"-{n}" if len(parts) > 1 else "")
            pages.append((path, book, chapter, n, len(parts), part))
            page_of.update(dict.fromkeys(part, path))
    name = {b["id"]: b for b in books}

    def label(key):
        book, number = key.split("-", 1)
        return f"{SHORT[book]} {number}"

    def link(key):
        return f"[{label(key)}](/{page_of[key]}#{key})"

    def hadith(key):
        book, number = key.split("-", 1)
        row = info[key]
        out = [f"## {name[book]['name_bn']} {number.translate(BANGLA_DIGITS)} · {label(key)} {{#{key}}}"]
        shown = notes(row, text)

        def note(layer):
            for _, code, other in (x for x in shown if x[0] == layer):
                other = ", ".join(map(link, other.split(", "))) if other else ""
                out.append("<Note>\n" + "\n\n".join(messages[code][x].replace("{other}", other) for x in ("bn", "en")) + "\n</Note>")
        if "cited_as" in row:
            out.append(f"Also cited as {SHORT[book]} {row['cited_as'].split('.')[0]}.")
        if key in arabic:
            out.append(f'<div dir="rtl" lang="ar" className="hadith-arabic">{plain(arabic[key])}</div>')
        note("arabic")
        if key in bangla or key in second:
            out.append(f'<div lang="bn" className="hadith-bangla">{plain(without_number(bangla.get(key) or second[key]))}</div>')
        note("bangla")
        if key in english:
            out.append(f'<div lang="en" className="hadith-english">{plain(english[key])}</div>')
        note("english")
        if grades := row.get("grades"):
            out.append("**Grades:** " + " · ".join(f"{plain(grade)} ({plain(scholar)})" for scholar, grade in grades))
        if related := row.get("related"):
            out.append("**Related:** " + ", ".join(map(link, related)))
        return "\n\n".join(out)

    def title(book, chapter):
        if chapter is None:
            return name[book]["name_en"]
        return f"{names[book, chapter]['name_bn']} · {names[book, chapter]['name_en'].strip()}"

    def short(book, chapter):
        return number(chapter) + names[book, chapter]["name_bn"]

    def number(chapter):
        return f"{chapter}. " if chapter else ""  # an introduction, or a chapter the source does not number

    # 2. Write them, after removing pages that no longer exist
    wanted = {f"{path}.mdx" for path, *_ in pages} | {f"{b['id']}/index.mdx" for b in books}
    for b in books:
        for file in (SITE / b["id"]).glob("*.mdx"):
            if file.relative_to(SITE).as_posix() not in wanted:
                file.unlink()
    groups = defaultdict(list)
    for path, book, chapter, n, count, keys in pages:
        numbers = f"{keys[0].split('-', 1)[1]} to {keys[-1].split('-', 1)[1]}"
        part = f", part {n}" if count > 1 else ""
        head = f"{title(book, chapter)}{part}"
        about = f"{name[book]['name_en']} ({name[book]['name_bn']}), hadiths {numbers}, in Arabic, Bangla and English."
        side = f"{n}. {numbers}" if chapter is None else short(book, chapter) if count == 1 else f"Part {n}: {numbers}"
        write(SITE / f"{path}.mdx", f"---\ntitle: {quoted(head)}\nsidebarTitle: {quoted(side)}\ndescription: {quoted(about)}\n---\n\n"
              + "\n\n".join(map(hadith, keys)) + "\n")
        groups[book, chapter].append(path)

    # 3. One page per book, the navigation, and the two general pages
    count = Counter(k.split("-")[0] for k in info)
    tabs = [{"tab": "Home", "pages": ["index", "data"]}]
    for b in books:
        own, rows = [], []
        for (book, chapter), paths in groups.items():
            if book != b["id"]:
                continue
            if chapter is None or len(paths) == 1:
                own += paths
            else:
                own.append({"group": short(book, chapter), "pages": paths})
            if chapter is None:
                rows += [f"| [Part {n}](/{p}) | {sum(x == p for x in page_of.values())} |" for n, p in enumerate(paths, 1)]
            else:
                rows.append(f"| {number(chapter)}[{plain(title(book, chapter))}](/{paths[0]}) | {len(chapters[book, chapter])} |")
        write(SITE / b["id"] / "index.mdx", f"---\ntitle: {quoted(b['name_bn'] + ' · ' + b['name_en'])}\nsidebarTitle: \"All chapters\"\n"
              f"description: {quoted(f'All chapters of {b["name_en"]} ({b["name_ar"]}): {count[b["id"]]:,} hadiths in Arabic, Bangla and English.')}\n---\n\n"
              "| Chapter | Hadiths |\n|---|---|\n" + "\n".join(rows) + "\n")
        tabs.append({"tab": TABS[b["id"]], "groups": [{"group": b["name_en"], "pages": [f"{b['id']}/index", *own]}]})
    write(SITE / "navigation.json", json.dumps({"tabs": tabs}, ensure_ascii=False, indent=1) + "\n")

    cards = "\n".join(f'  <Card title={quoted(b["name_bn"])} href="/{b["id"]}/index">\n    {b["name_en"]}, {count[b["id"]]:,} hadiths\n  </Card>' for b in books)
    write(SITE / "index.mdx", f"""---
title: "হাদিস বাংলা"
sidebarTitle: "Home"
description: "Read and search {len(info):,} hadiths from {len(books)} collections in Arabic, Bangla and English."
---

আরবি, বাংলা ও ইংরেজিতে হাদিস পড়ুন ও খুঁজুন।

To open one hadith, search for its book and number, such as "Bukhari 52".

<Columns cols={{2}}>
{cards}
</Columns>

Some hadiths have a note about a missing or doubtful text. [About the data](/data) explains what was checked.
""")
    status = Counter(r["status"] for k, r in info.items() if not k.startswith("daraqutni"))
    total = sum(status.values())
    shown = Counter(code for r in info.values() for _, code, _ in notes(r, text))
    write(SITE / "data.mdx", f"""---
title: "About the data"
description: "Where the hadith texts come from, how they were checked, and what is still missing."
---

## What was checked

A computer compared the texts with independent copies, to find translations that stand beside the wrong hadith. It cannot find mistakes in a translation. No scholar has reviewed this collection yet.

| Result | Hadiths |
|---|---|
| Confirmed by other sources | {status['checked']:,} of {total:,} |
| Nothing looks wrong, but a second source is missing for a part | {status['partly checked']:,} |
| A text is missing or doubtful | {status['review']:,} |

Sunan al-Daraqutni is not counted, because only its Bangla text is available.

## Notes you may see

| Note | Hadiths |
|---|---|
""" + "\n".join(f"| {messages[c]['bn'].replace('{other}', '…')}<br />{messages[c]['en'].replace('{other}', 'another one')} | {n:,} |" for c, n in shown.most_common()) + """

""" + (f"""## Chapter names

The English names come from the source. {drafts} of the {len(names)} Bangla names are our own drafts and are not reviewed yet.

""" if drafts else "") + """## Numbers

Sahih Muslim has more than one numbering. This site counts every narration, and also shows the number that most books cite.

## Sources

- Arabic, English, Bangla and grades: [hadith-api](https://github.com/fawazahmed0/hadith-api)
- Missing texts: [hadith-json](https://github.com/AhmedBaset/hadith-json)
- Checks: [Open-Hadith-Data](https://github.com/mhashim6/Open-Hadith-Data), [hadith-vectors-db](https://huggingface.co/datasets/nahinfarhan/hadith-vectors-db) and [arbml/Hadith](https://huggingface.co/datasets/arbml/Hadith)
- The Islamic Foundation translation is used where the main Bangla translation is missing, and for Sunan al-Daraqutni.
""")

    # 4. Every hadith is on exactly one page, under its own permanent link
    seen, size, wrong = Counter(), 0, []
    for path, *_ in pages:
        content = (SITE / f"{path}.mdx").read_text(encoding="utf-8")
        size = max(size, len(content.encode()))
        seen.update(re.findall(r"^## .* \{#([a-z]+-[0-9.]+)\}$", content, re.M))
        wrong += [f"{path}: {to}#{key}" for to, key in re.findall(r"\]\(/([^)#]+)#([^)]+)\)", content) if page_of.get(key) != to]
    files = {p.relative_to(SITE).with_suffix("").as_posix() for p in SITE.rglob("*.mdx")}
    for page in ["index", "data", *(f"{b['id']}/index" for b in books)]:
        content = (SITE / f"{page}.mdx").read_text(encoding="utf-8")
        wrong += [f"{page}: {to}" for to in re.findall(r"""(?:\]\(|href=")/([^)"#]+)""", content) if to not in files]
    listed = re.findall(r'"([a-z]+/[a-z0-9-]+|index|data)"', (SITE / "navigation.json").read_text(encoding="utf-8"))
    assert not wrong, wrong[:5]
    assert sorted(listed) == sorted(files), "the navigation and the pages differ"
    assert seen.keys() == info.keys() and set(seen.values()) == {1}, "a hadith is missing or there twice"
    assert len({p[0] for p in pages}) == len(pages), "two pages have the same address"
    print(f"{len(pages) + len(books) + 2} pages, {len(seen):,} hadiths, largest page {size / 1000:.0f} kB")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()

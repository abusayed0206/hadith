"""Write the Mintlify site from the master files into site/.

Usage: python data/pages.py
"""
import json
import re
import sys
from collections import Counter, defaultdict
from urllib.parse import quote

from build import load_master
from common import HERE, notes, read_chapters, without_number

SITE = HERE.parent / "site"
PER_PAGE = 40  # fixed once the site is public: another value moves hadiths to other addresses
SHORT = {"bukhari": "Bukhari", "muslim": "Muslim", "abudawud": "Abu Dawud", "tirmidhi": "Tirmidhi", "nasai": "Nasai",
         "ibnmajah": "Ibn Majah", "malik": "Malik", "daraqutni": "Daraqutni"}
TABS = {"bukhari": "বুখারী", "muslim": "মুসলিম", "abudawud": "আবু দাউদ", "tirmidhi": "তিরমিযী", "nasai": "নাসাঈ",
        "ibnmajah": "ইবনে মাজাহ", "malik": "মালিক", "daraqutni": "দারাকুতনী"}
MCP = "https://hadith.sayed.app/mcp"
STORE = "https://apps.microsoft.com/detail/9p7l7bvszjq3"
# The version whose files the home page offers, such as "0.2.0". None: its cards lead to the page of all releases.
RELEASE = "0.2.0"
# True once the assistant is on at app.mintlify.com/products/assistant. It needs a paid plan.
ASSISTANT = False
RELEASES = "https://github.com/abusayed0206/hadith/releases"
BANGLA_DIGITS = str.maketrans("0123456789", "০১২৩৪৫৬৭৮৯")


def plain(text):
    """Text that MDX shows as it is: no Markdown, no JSX, no variables, no math."""
    text = re.sub(r"[\\`*_{}\[\]<>#|~$&]", lambda m: f"&#{ord(m[0])};", text.strip())
    return re.sub(r"[ \t]*\n\s*", "<br />", text)


def quoted(text):
    return json.dumps(text, ensure_ascii=False)


def bangla_number(value):
    return (f"{value:,}" if isinstance(value, int) else value).translate(BANGLA_DIGITS)


def both(bn, en):
    """The same words in both languages. style.css shows the one the reader chose."""
    return f'<span className="in-bangla">{bn}</span><span className="in-english">{en}</span>'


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

    def bangla_label(key):
        book, number = key.split("-", 1)
        return f"{TABS[book]} {bangla_number(number)}"

    def link(key, words):
        return f"[{words}](/{page_of[key]}#{key})"

    def hadith(key):
        book, number = key.split("-", 1)
        row = info[key]
        out = [f"## {name[book]['name_bn']} {bangla_number(number)} <span lang=\"en\" className=\"second-line\">{label(key)}</span> {{#{key}}}"]  # search finds a number by its heading
        shown = notes(row, text)
        has_bangla = key in bangla or key in second
        # A lone translation is always shown, whichever language the reader chose.
        only = " only" if has_bangla != (key in english) else ""

        def note(layer):
            for _, code, other in (x for x in shown if x[0] == layer):
                others = other.split(", ") if other else []
                linked = {"bn": ", ".join(link(k, bangla_label(k)) for k in others), "en": ", ".join(link(k, label(k)) for k in others)}
                out.append(f'<Note className="about-{layer}{only}">\n' + both(*(messages[code][x].replace("{other}", linked[x]) for x in ("bn", "en"))) + "\n</Note>")
        if "cited_as" in row:
            cited = row["cited_as"].split(".")[0]
            out.append(f'<div className="hadith-more cited">{both(f"অন্য গণনায় {TABS[book]} {bangla_number(cited)}", f"Also cited as {SHORT[book]} {cited}")}</div>')
        if key in arabic:
            out.append(f'<div dir="rtl" lang="ar" className="hadith-arabic">{plain(arabic[key])}</div>')
        note("arabic")
        if has_bangla:
            out.append(f'<div lang="bn" className="hadith-bangla{only}">{plain(without_number(bangla.get(key) or second[key]))}</div>')
        note("bangla")
        if key in english:
            out.append(f'<div lang="en" className="hadith-english{only}">{plain(english[key])}</div>')
        note("english")
        if grades := row.get("grades"):
            out.append(f'<div className="hadith-more grades">{both("মান", "Grades")}: ' + " · ".join(f"{plain(grade)} ({plain(scholar)})" for scholar, grade in grades) + "</div>")
        if related := row.get("related"):
            out.append(both("সম্পর্কিত", "Related") + ": " + ", ".join(link(k, both(bangla_label(k), label(k))) for k in related))
        return "\n\n".join(out)

    def short(book, chapter):
        return number(chapter) + names[book, chapter]["name_bn"]

    def number(chapter):
        return f"{bangla_number(str(chapter))}. " if chapter else ""  # an introduction, or a chapter the source does not number

    # 2. Write them, after removing pages that no longer exist
    wanted = {f"{path}.mdx" for path, *_ in pages} | {f"{b['id']}/index.mdx" for b in books}
    for b in books:
        for file in (SITE / b["id"]).glob("*.mdx"):
            if file.relative_to(SITE).as_posix() not in wanted:
                file.unlink()
    groups = defaultdict(list)
    for path, book, chapter, n, count, keys in pages:
        first, last = (keys[x].split("-", 1)[1] for x in (0, -1))
        numbers = f"{bangla_number(first)}–{bangla_number(last)}"
        # Bangla leads; the English name is the line below it.
        head = (name[book] if chapter is None else names[book, chapter])["name_bn"] + (f", অংশ {bangla_number(n)}" if count > 1 else "")
        english_name = "" if chapter is None else names[book, chapter]["name_en"].strip() + ". "
        about = f"{english_name}{name[book]['name_en']}, hadiths {first} to {last}."
        side = short(book, chapter) if count == 1 and chapter is not None else f"হাদিস {numbers}"
        write(SITE / f"{path}.mdx", f"---\ntitle: {quoted(head)}\nsidebarTitle: {quoted(side)}\ndescription: {quoted(about)}\n---\n\n"
              + "\n\n".join(map(hadith, keys)) + "\n")
        groups[book, chapter].append(path)

    # 3. One page per book, the navigation, and the two general pages
    count = Counter(k.split("-")[0] for k in info)
    # The home tab lists the books in its sidebar. They are links, because a page belongs to one tab only.
    tabs = [{"tab": "হোম", "anchors": [
        {"anchor": "হোম", "icon": "house", "pages": ["index", "ai", "data", "privacy"]},
        *({"anchor": b["name_bn"], "icon": "book-open", "href": f"/{b['id']}/index"} for b in books),
    ]}]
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
                rows += [f"| [অংশ {bangla_number(n)}](/{p}) | {bangla_number(sum(x == p for x in page_of.values()))} |" for n, p in enumerate(paths, 1)]
            else:
                rows.append(f"| {number(chapter)}[{plain(names[book, chapter]['name_bn'])}](/{paths[0]})"
                            f'<span lang="en" className="second-line">{plain(names[book, chapter]["name_en"])}</span> | {bangla_number(len(chapters[book, chapter]))} |')
        write(SITE / b["id"] / "index.mdx", f"---\ntitle: {quoted(b['name_bn'])}\nsidebarTitle: \"সব অধ্যায়\"\n"
              f"description: {quoted(f'{b["name_en"]}, {count[b["id"]]:,} hadiths in Arabic, Bangla and English.')}\n---\n\n"
              "| অধ্যায় | হাদিস |\n|---|---|\n" + "\n".join(rows) + "\n")
        tabs.append({"tab": TABS[b["id"]], "groups": [{"group": b["name_bn"], "pages": [f"{b['id']}/index", *own]}]})
    write(SITE / "navigation.json", json.dumps({"tabs": tabs}, ensure_ascii=False, indent=1) + "\n")

    shelf = "\n".join(f"""  <a className="shelf-book" href="/{b['id']}/index">
    <span className="binding binding-{b['id']}" lang="ar">{b['name_ar']}</span>
    <span className="shelf-name">{b['name_bn']}</span>
    <span className="second-line">{bangla_number(count[b['id']])}টি হাদিস</span>
  </a>""" for b in books)

    def app(title, icon, note, file):
        """`file`: its name in the release, a whole address, or "" for an app that is not published yet."""
        url = file if "/" in file else f"{RELEASES}/download/v{RELEASE}/{file.format(RELEASE)}" if RELEASE else RELEASES
        return f'  <Card title="{title}" icon="{icon}"' + (f' href="{url}"' if file else "") + f">\n    {note}\n  </Card>"

    apps = "\n".join(app(*a) for a in (
        ("Microsoft Store", "microsoft", "Windows 10 ও 11, নিজে নিজে আপডেট হয়", STORE),
        ("Windows", "windows", "ইনস্টলার (.exe)", "Hadith-Bangla_{}_x64-setup.exe"),
        ("Android", "android", "APK", "hadith-bangla-{}.apk"),
        ("F-Droid", "/logo/f-droid.svg", "শীঘ্রই আসছে", ""),
        ("Mac, Apple Silicon", "apple", "M1 বা নতুন (.dmg)", "Hadith-Bangla_{}_aarch64.dmg"),
        ("Mac, Intel", "apple", "পুরোনো Mac (.dmg)", "Hadith-Bangla_{}_x64.dmg"),
        ("Linux", "linux", "deb, rpm ও AppImage", f"{RELEASES}/latest"),
        ("সোর্স কোড", "github", "GitHub", "https://github.com/abusayed0206/hadith")))
    write(SITE / "index.mdx", f"""---
title: "হাদিস বাংলা"
sidebarTitle: "গ্রন্থসমূহ"
description: "{bangla_number(len(books))}টি গ্রন্থের {bangla_number(len(info))}টি হাদিস, আরবি, বাংলা ও ইংরেজিতে।"
---

একটি হাদিস সরাসরি খুলতে গ্রন্থের নাম ও নম্বর লিখে খুঁজুন, যেমন "সহিহ বুখারী ৫২"। প্রশ্ন থাকলে [AI-কে জিজ্ঞাসা করুন](/ai)।

<div className="shelf">
{shelf}
</div>

## অ্যাপ

সব হাদিস অ্যাপের ভেতরেই থাকে, তাই ইন্টারনেট ছাড়াই পড়া ও খোঁজা যায়।{"" if RELEASE else " নতুন সংস্করণ ০.২.০ শীঘ্রই আসছে।"}

<Columns cols={{2}}>
{apps}
</Columns>

উইন্ডোজে winget দিয়েও নেওয়া যায়:

```powershell
winget install {STORE.rsplit("/", 1)[1].upper()} --source msstore
```

কিছু হাদিসে অনুপস্থিত বা সন্দেহজনক পাঠ নিয়ে টীকা আছে। কী কী যাচাই করা হয়েছে, তা [এখানে](/data) দেখুন।

<div lang="en" className="hadith-ref">Hadith in Arabic, Bangla and English. To open one, search for its book and number, such as "Bukhari 52". [About the data](/data)</div>
""")
    question = quote("আমি hadith.sayed.app-এর হাদিস সম্পর্কে জানতে চাই। শুধু ওই সাইটের হাদিস থেকে উত্তর দিন এবং উৎসের লিংক দিন। আমার প্রশ্ন: ")
    own = """
  <Card title="এই সাইটের AI" icon="sparkles" href="/ai?assistant">
    এই সাইটের হাদিস থেকে উত্তর দেয়
  </Card>""" if ASSISTANT else ""
    write(SITE / "ai.mdx", f"""---
title: "AI ও MCP"
description: "Ask AI about these hadiths, or add them to Claude, ChatGPT and other AI apps."
---

<Warning>AI ভুল করতে পারে। মূল হাদিসটি নিজে পড়ে নিন, আর মাসআলার জন্য আলেমকে জিজ্ঞাসা করুন।</Warning>

## AI-কে জিজ্ঞাসা করুন

<Columns cols={{2}}>{own}
  <Card title="Claude" icon="comment" href="https://claude.ai/new?q={question}">
    প্রশ্ন লেখার জায়গা খুলবে
  </Card>
  <Card title="ChatGPT" icon="openai" href="https://chatgpt.com/?q={question}">
    প্রশ্ন লেখার জায়গা খুলবে
  </Card>
</Columns>

একটি নির্দিষ্ট পাতা নিয়ে প্রশ্ন করতে সেই পাতার মেনু থেকে **Open in ChatGPT** বা **Open in Claude** বেছে নিন।

<div lang="en" className="hadith-ref">AI can be wrong, so always read the hadith itself. To ask about one page, use its menu.</div>

## নিজের AI অ্যাপে যোগ করুন

এই MCP ঠিকানা দিয়ে আপনার AI অ্যাপ এই হাদিসগুলো খুঁজতে ও উৎস দেখাতে পারে:

```text
{MCP}
```

<Tabs>
  <Tab title="Claude">
    1. [Connectors](https://claude.ai/settings/connectors) খুলুন।
    2. **Add custom connector** বেছে নিন।
    3. নাম দিন "Hadith Bangla", আর ওপরের ঠিকানাটি বসান।
    4. নতুন আলাপে connector-টি চালু করে প্রশ্ন করুন।
  </Tab>
  <Tab title="ChatGPT">
    1. Settings-এর অ্যাপ ও কানেক্টর অংশে **Developer mode** চালু করুন।
    2. নতুন connector তৈরি করে ওপরের ঠিকানাটি বসান।
    3. নতুন আলাপে সেটি বেছে নিয়ে প্রশ্ন করুন।
  </Tab>
  <Tab title="Claude Code">
    ```bash
    claude mcp add --transport http hadith-bangla {MCP}
    ```
  </Tab>
  <Tab title="Cursor, VS Code">
    ```bash
    npx add-mcp {MCP}
    ```
  </Tab>
</Tabs>

উদাহরণ: "নিয়ত সম্পর্কে সহিহ বুখারীর হাদিসগুলো বাংলায় দেখাও, উৎসের লিংকসহ।"
""")
    # The app's own policy, so that there is only one
    policy = (HERE.parent / "PRIVACY.md").read_text(encoding="utf-8").split("\n", 1)[1].strip()
    write(SITE / "privacy.mdx", f"""---
title: "Privacy policy"
description: "The Hadith Bangla app collects no personal data and shares none."
---

{policy}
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

## Credits

- **Islamic Foundation Bangladesh:** the Bangla text of Sunan al-Nasa'i, Muwatta Malik and Sunan al-Daraqutni, and of hadiths whose main Bangla translation is missing
- [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api): Arabic, English and Bangla texts, and grades
- [AhmedBaset/hadith-json](https://github.com/AhmedBaset/hadith-json): texts that were missing
- [mhashim6/Open-Hadith-Data](https://github.com/mhashim6/Open-Hadith-Data): used to check the Arabic
""")

    # 4. Every hadith is on exactly one page, under its own permanent link
    seen, size, wrong = Counter(), 0, []
    for path, *_ in pages:
        content = (SITE / f"{path}.mdx").read_text(encoding="utf-8")
        size = max(size, len(content.encode()))
        seen.update(re.findall(r"^## .* \{#([a-z]+-[0-9.]+)\}$", content, re.M))
        wrong += [f"{path}: {to}#{key}" for to, key in re.findall(r"\]\(/([^)#]+)#([^)]+)\)", content) if page_of.get(key) != to]
    files = {p.relative_to(SITE).with_suffix("").as_posix() for p in SITE.rglob("*.mdx")}
    for page in ["index", "ai", "data", "privacy", *(f"{b['id']}/index" for b in books)]:
        content = (SITE / f"{page}.mdx").read_text(encoding="utf-8")
        wrong += [f"{page}: {to}" for to in re.findall(r"""(?:\]\(|href=")/([^)"#?]+)""", content) if to not in files]
    listed = re.findall(r'"([a-z]+/[a-z0-9-]+|index|ai|data|privacy)"', (SITE / "navigation.json").read_text(encoding="utf-8"))
    assert not wrong, wrong[:5]
    assert sorted(listed) == sorted(files), "the navigation and the pages differ"
    assert seen.keys() == info.keys() and set(seen.values()) == {1}, "a hadith is missing or there twice"
    assert len({p[0] for p in pages}) == len(pages), "two pages have the same address"
    print(f"{len(pages) + len(books) + 4} pages, {len(seen):,} hadiths, largest page {size / 1000:.0f} kB")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()

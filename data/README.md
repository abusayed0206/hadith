# Hadith data

The master copy of all hadith texts. The apps, the website and the MCP server are made from it.

```sh
python data/build.py
```

It needs Python 3.12 or later, no packages and no internet, and takes about half a minute. It stops with an error if any
check fails, or if a letter was changed without a record.

| File | Content |
|---|---|
| `master/<layer>/<book>.jsonl` | The texts, one hadith per line. Layers: `arabic`, `english`, `bangla`, `islamic_foundation` |
| `master/info/<book>.jsonl` | Chapter, status, grades, related hadiths, other numbers |
| `corrections/<book>.jsonl` | Every change since the import, in order: where, old, new, reason, source |
| `checksums.json` | Fingerprints of the texts as imported. Never edit this file |
| `chapter_names_bn.csv` | Bangla chapter names. Correct them here, then write `yes` in the column `reviewed` |
| `notes.json` | The notes that readers see, in Bangla and English |
| `pages.py` | Writes the website into `site/` from the same files |
| `REPORT.md` | Quality report |
| `review.csv` | Hadiths that a person must read, with the reason |
| `unmatched.csv` | Islamic Foundation texts without a clear match |
| `SAMPLE.md` | Random hadiths to read and compare |
| `import_sources.py`, then `resolve.py` | The one-time import. The second step settles what the first left open |
| `decisions.jsonl` | Cases settled by reading the Arabic, English and Bangla, with the reason |
| `match.py`, `align.py`, `sources.json` | How texts are matched and placed, and the exact source versions |
| `out/` | The database (not in git) |

## Correcting a text

1. Change the text in `master/`.
2. Add a line at the end of `corrections/<book>.jsonl`:
   `{"id": "muslim-52", "layer": "bangla", "at": 10, "old": "...", "new": "...", "reason": "...", "source": "..."}`.
   `at` is the position of the first changed letter, counted from 0.
3. Run the build.

After reading a hadith, set its `status` in `master/info` to `confirmed` and remove its `review`.

## Rules

- An ID such as `bukhari-52` is permanent: never reuse it, renumber it or delete it.
- Never join two editions by number. The Islamic Foundation has its own numbering; joining it by number put the wrong
  Bangla beside most hadiths in version 0.1.
- Sahih Muslim is usually cited by another number, `cited_as`: `muslim-1000` is Muslim 445 (second narration).
- Missing text stays missing. Never guess.
- The Arabic is the reference. In Muwatta Malik the English is sometimes a comment by Malik instead of the narration.
- `combined_with`: the source has one text for two or three numbers. Its Bangla may cover only a part.
- Do not run `import_sources.py` or `resolve.py` after the data is frozen or corrected by hand: they write all master files again.
  A file named `VERSION` in this folder blocks them.

## Notes for readers

The database, the website and the apps show the same notes. `notes` in the database says at which text (`layer`) a note
belongs, and `note_texts` has its wording. Show a note next to the text, never inside it. Replace `{other}` with the
hadiths named in `other`.

## Search

The search index is not in the file, to keep it small. The app creates it on first launch with `SEARCH` from `build.py`.
Texts and queries must first pass through the same steps as `bangla_key` and `arabic_key` in `common.py`. Search with a
prefix (`"রোযা"*`) so that words with endings are found too.

## Sources

- Arabic, English, Bangla and grades: [fawazahmed0/hadith-api](https://github.com/fawazahmed0/hadith-api).
- Islamic Foundation texts and Sunan al-Daraqutni: the first database of this app.
- Gaps and damaged letters: [AhmedBaset/hadith-json](https://github.com/AhmedBaset/hadith-json).
- Only compared, never copied: [Open-Hadith-Data](https://github.com/mhashim6/Open-Hadith-Data) (Arabic) and
  [hadith-vectors-db](https://huggingface.co/datasets/nahinfarhan/hadith-vectors-db) (another Bangla translation) and
  [arbml/Hadith](https://huggingface.co/datasets/arbml/Hadith) (Arabic).

The rights to the translations are not confirmed.

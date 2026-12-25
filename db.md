# Database

`python data/build.py` writes `data/out/hadith.sqlite` and the packed copy that every app contains. The exact tables are in `SCHEMA` in [data/build.py](data/build.py), and the rules for the texts in [data/README.md](data/README.md).

| Table | Content |
|---|---|
| `books` | 8 books: `id` such as `bukhari`, `position`, names in Bangla, English and Arabic |
| `chapters` | `book_id`, `number`, `name_bn`, `name_en`. `name_bn_reviewed` is 0 for a draft |
| `hadiths` | `id` such as `bukhari-52` (permanent), `book_id`, `number` (text: there is a `402.2`), `cited_as`, `chapter`, `status`, `arabic`, `english`, `bangla`, `bangla_grade` |
| `islamic_foundation` | The second Bangla translation with its own `number`, `heading`, `narrator`, `grade`, `note`. `text` is NULL when it equals `hadiths.bangla` |
| `grades` | `scholar` and `grade`, several per hadith |
| `notes`, `note_texts` | What a reader must know, by `layer` (`arabic`, `english`, `bangla`) |
| `related`, `combined` | Links between hadiths |

- `hadith` and `other` in these tables are `hadiths.rowid`. The rowid is internal: never show or store it.
- Any text can be missing. Sunan al-Daraqutni has only Bangla and no chapters (`chapter` is NULL).
- Never join two editions by number.

## In the app

`src-tauri/src/db_setup.rs` unpacks the file into the app's data folder as `hadith-<checksum>-<index version>.sqlite`, and removes older databases. The search index `search` (FTS5: `bangla`, `english`, `arabic`) goes into its own file, `….sqlite.search`, while people can already read; queries reach it as `found.search`. Both are made as temporary files that are renamed at the end. The app only reads it afterwards.

Texts and queries pass through the same steps, in `src-tauri/src/db/keys.rs` and `data/common.py`. After a change there or to `SEARCH`, raise the index version in `db_setup.rs`.

# Design

How Hadith Bangla looks, and why. The styles are in `src/styles/styles.css`.

**Idea.** A bound hadith book. The frame (bars, start screen, the top of the home page) is deep green book cloth. The page inside it is plain, so that nothing competes with the text. Red ink marks reference numbers and nothing else, as scribes did.

**Who and where.** People who look up or read a hadith, in Bangla first, often on a phone. Both a light and a dark page, chosen in Settings.

## Colours

| Token | Light | Dark | For |
|---|---|---|---|
| `--cloth` | `#0c3b38` | `#0a2c2a` | The frame |
| `--page`, `--margin` | `#ffffff`, `#e8f0ee` | `#0e1817`, `#142321` | The page, and lists beside it |
| `--ink`, `--ink-quiet` | `#10201d`, `#44605b` | `#e4ecea`, `#a5bab5` | Text |
| `--number` | `#b3201d` | `#ff9385` | Hadith and chapter numbers only |
| `--act` | `#0c5a54` | `#8ed4c8` | Buttons, links, the current place |
| `--warn` | `#7a4a00` | `#f1c67c` | Notes about doubtful or missing texts |

All text has a contrast of at least 4.5:1.

## Fonts

All are packed with the app and under the SIL Open Font License.

| Font | For |
|---|---|
| Noto Serif Bengali | Bangla texts and headings |
| Noto Sans Bengali | Menus, buttons and labels |
| Scheherazade New (SIL) | Arabic |
| Gentium (SIL) | English texts |

## Three layouts, one set of pages

- **Windows and Linux:** places in the top bar, chapters in the margin beside the text.
- **macOS:** a list of books, a list of chapters, then the text. The system's own font, window buttons in the sidebar, and a Go menu with keys.
- **Phones and narrow windows:** a title with a back arrow above, four places below. Controls are at least 44 px high.

Back always returns to the same hadith in the same list. Left and right arrow keys turn to the previous and next hadith, and `/` or Ctrl+K (Cmd+K) opens the search.

## Rules

- No cards around hadiths, no gradients, no glass, no shadows except under a window.
- Notes, grades and the source stay with a text wherever it goes: on screen, copied, or in a picture.
- The two Bangla translations are never mixed.
- Motion only answers an action, and stops when the system asks for less motion.

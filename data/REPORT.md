# Data quality report

Written by `data/build.py`; do not edit.

**Result: all checks passed.**

| Book | Hadiths | All 3 languages | Checked | Partly checked | Review | Confirmed by a person |
|---|---|---|---|---|---|---|
| Sahih al-Bukhari | 7583 | 7526 | 7234 | 311 | 38 | 0 |
| Sahih Muslim | 7398 | 7344 | 6934 | 426 | 38 | 0 |
| Sunan Abi Dawud | 5274 | 5268 | 4131 | 1139 | 4 | 0 |
| Jami' al-Tirmidhi | 3992 | 3893 | 3479 | 458 | 55 | 0 |
| Sunan al-Nasa'i | 5765 | 5722 | 5241 | 481 | 43 | 0 |
| Sunan Ibn Majah | 4342 | 4336 | 2320 | 2014 | 8 | 0 |
| Muwatta Malik | 1838 | 1727 | 757 | 970 | 111 | 0 |
| Sunan al-Daraqutni | 1543 | 0 | 0 | 0 | 1543 | 0 |

- **Checked:** the Arabic agrees with an independent copy, and the Bangla is confirmed by another translation or by its words.
- **Partly checked:** nothing looks wrong, but one of the two has no second witness, or only the Islamic Foundation text is there.
- **Review:** something is missing or looks wrong. A person must read it.
- These are checks by a computer. They find mixed-up texts, not mistakes in a translation.

## Why hadiths need a review

| Reason | Hadiths |
|---|---|
| no bangla | 253 |
| no english | 44 |
| no arabic | 24 |
| read: the content fits, but the Bangla names Ubayy ibn Kab instead of Ibn Abbas | 1 |
| read: the Bangla resembles another hadith | 1 |
| read: the content fits, but the Bangla names Ali instead of Jabir | 1 |

## Recorded corrections

| Layer | Reason | Changes |
|---|---|---|
| bangla | stray mark at the start | 15784 |
| bangla | broken publisher reference | 14884 |
| bangla | footnote mark without a footnote | 4727 |
| bangla | grade moved to its own field | 3459 |
| islamic_foundation | placed by position and content | 2973 |
| english | missing | 192 |
| arabic | missing | 186 |
| bangla | book aligned again | 131 |
| islamic_foundation | book aligned again | 118 |
| arabic | damaged letters | 76 |
| bangla | missing | 75 |
| bangla | moved to | 18 |
| bangla | moved from | 18 |
| english | wrong text | 16 |
| bangla | wrong text | 13 |
| islamic_foundation | moved to | 6 |
| islamic_foundation | moved from | 6 |
| islamic_foundation | wrong text | 6 |
| english | not a translation | 3 |

## More

- Islamic Foundation texts: 29757 matched (6207 of 6224 correct in a test on Sahih Muslim). The rest is in `unmatched.csv`.
- Related hadiths: 8571 links from 5840 hadiths, all in Sahih al-Bukhari.
- Combined hadiths: 729 numbers share one text with their neighbour. Their Bangla may cover only a part.
- 82 hadiths have no main Bangla but do have the Islamic Foundation text.
- Numbers without any text: bukhari 6, muslim 165, tirmidhi 6, ibnmajah 1, malik 20.

| Note shown to readers | Hadiths |
|---|---|
| The English translation of this hadith is missing in our sources. | 1587 |
| The Arabic text of this hadith is missing in our sources. | 1567 |
| The source gives this hadith together with {other}. The Bangla may cover only a part. | 729 |
| The Bangla translation of this hadith is missing in our sources. | 253 |
| The main Bangla translation is missing, so the Islamic Foundation translation is shown. | 82 |
| The Bangla names a different narrator than the Arabic. | 2 |
| The Bangla does not fully match the Arabic. A person has not checked it yet. | 1 |

| Search | Found | Contain it |
|---|---|---|
| রোযা | 665 | 665 |
| যাকাত | 510 | 510 |
| fasting | 677 | 677 |
| الصلاه | 1863 | 1863 |
| رمضان | 499 | 499 |

Database 192.6 MB, packed 31.1 MB, without the search index.

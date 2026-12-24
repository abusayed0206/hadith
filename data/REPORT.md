# Data quality report

Written by `data/build.py`; do not edit.

**Result: all checks passed.**

| Book | Hadiths | All 3 languages | Checked | Partly checked | Review | Confirmed by a person |
|---|---|---|---|---|---|---|
| Sahih al-Bukhari | 7583 | 7526 | 7248 | 123 | 212 | 0 |
| Sahih Muslim | 7397 | 7327 | 7138 | 114 | 145 | 0 |
| Sunan Abi Dawud | 5274 | 5268 | 4138 | 900 | 236 | 0 |
| Jami' al-Tirmidhi | 3959 | 3869 | 3483 | 315 | 161 | 0 |
| Sunan al-Nasa'i | 5682 | 5653 | 5250 | 343 | 89 | 0 |
| Sunan Ibn Majah | 4342 | 4335 | 2322 | 1836 | 184 | 0 |
| Muwatta Malik | 1838 | 1739 | 859 | 591 | 388 | 0 |
| Sunan al-Daraqutni | 1543 | 0 | 0 | 0 | 1543 | 0 |

- **Checked:** the Arabic agrees with an independent copy, and the Bangla is confirmed by another translation or by its words.
- **Partly checked:** nothing looks wrong, but one of the two has no second witness.
- **Review:** something is missing or looks wrong. A person must read it.
- These are checks by a computer. They find mixed-up texts, not mistakes in a translation.

## Why hadiths need a review

| Reason | Hadiths |
|---|---|
| words of the bangla fit another hadith better | 579 |
| arabic not confirmed | 344 |
| no bangla | 280 |
| english names a companion that the bangla does not | 142 |
| no english | 78 |
| no arabic | 77 |
| filled from another copy | 26 |
| bangla may belong to another hadith | 24 |

## Recorded corrections

| Layer | Reason | Changes |
|---|---|---|
| bangla | stray mark at the start | 15784 |
| bangla | broken publisher reference | 14884 |
| bangla | footnote mark without a footnote | 4727 |
| bangla | grade moved to its own field | 3459 |
| arabic | damaged letters | 76 |
| english | missing | 22 |
| arabic | missing | 16 |

## More

- Islamic Foundation texts: 26776 matched (6207 of 6224 correct in a test on Sahih Muslim). The rest is in `unmatched.csv`.
- Related hadiths: 8571 links from 5840 hadiths, all in Sahih al-Bukhari.
- Numbers without any text: bukhari 6, muslim 166, tirmidhi 39, nasai 83, ibnmajah 1, malik 20.

| Search | Found | Contain it |
|---|---|---|
| রোযা | 663 | 663 |
| যাকাত | 509 | 509 |
| fasting | 677 | 677 |
| الصلاه | 1861 | 1861 |
| رمضان | 499 | 499 |

Database 187.8 MB, packed 30.6 MB, without the search index.

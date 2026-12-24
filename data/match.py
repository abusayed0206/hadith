"""Find which hadith each Islamic Foundation (IF) text belongs to.

The IF edition has its own numbering, so its numbers must never be joined to other numbers.
Texts are matched by their words and by the order of the book. The IF numbers printed in other
Bangla editions follow the paper edition, which drifts from this one, so they only test the result.
"""
import math
import re
import statistics
import sys
import unicodedata
from bisect import bisect_left
from collections import Counter, defaultdict
from functools import lru_cache

DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
PRINTED = re.compile(r"ইসলাম\S*\s+ফাউন্ডেশন[\s,ঃ:.\-]*([০-৯]+)")
SOURCES = re.compile(r"\((?:আধুনিক|ইসলাম)[^)]*\)?")
FOLD = str.maketrans({"ী": "ি", "ূ": "ু", "ণ": "ন", "শ": "স", "ষ": "স", "য": "জ", "ঁ": None, "়": None, "ৎ": "ত"})

# Calibrated on Sahih Muslim with accuracy() below; stricter values lose matches without being more correct.
MIN_SCORE, MIN_MARGIN = 0.30, 1.25


def clean(text):
    """One spelling for the same letters: NFC, without invisible joiners."""
    return unicodedata.normalize("NFC", text or "").replace("\u200c", "").replace("\u200d", "").strip()


@lru_cache(None)
def words(text):
    # Five letters absorb most case endings and spelling differences between publishers.
    # intern: the same word in thousands of texts is stored once.
    return {sys.intern(w[:5]) for w in re.findall("[\u0980-\u09ff]{3,}", SOURCES.sub("", clean(text)).translate(FOLD))}


def printed_numbers(texts):
    """{IF number: hadith number}, only where exactly one hadith prints that IF number."""
    found = defaultdict(set)
    for number, text in texts.items():
        for value in PRINTED.findall(clean(text)):
            found[value.translate(DIGITS)].add(number)
    return {value: hadiths.copy().pop() for value, hadiths in found.items() if len(hadiths) == 1}


def longest_increasing(pairs):
    """The largest set of (i, j) pairs, sorted by i, in which j never goes back."""
    tails, ends, previous = [], [], [None] * len(pairs)
    for index, (_, j) in enumerate(pairs):
        at = bisect_left(tails, j)
        previous[index] = ends[at - 1] if at else None
        tails[at:at + 1], ends[at:at + 1] = [j], [index]
    keep, index = [], ends[-1] if ends else None
    while index is not None:
        keep.append(pairs[index])
        index = previous[index]
    return keep[::-1]


def by_text(foreign, base, words=words):
    """{foreign number: (base number, score, margin)} of the best candidate for every text.

    Both arguments are {number: text} in book order; `words` splits a text into a set.
    """
    base_ids, foreign_ids = list(base), list(foreign)
    sets = [words(base[k]) for k in base_ids]
    df = Counter(w for s in sets for w in s)
    idf = {w: math.log(1 + len(sets) / n) for w, n in df.items()}
    unknown = math.log(1 + len(sets))
    weight = lambda s: sum(idf.get(w, unknown) for w in s)
    weights = [weight(s) for s in sets]
    index = defaultdict(list)
    for j, s in enumerate(sets):
        for w in s:
            if df[w] <= 150:
                index[w].append(j)

    queries = [words(foreign[k]) for k in foreign_ids]
    query_weights = [weight(q) for q in queries]

    def score(i, j):
        shared = sum(idf[w] for w in queries[i] & sets[j])
        return shared / math.sqrt(query_weights[i] * weights[j]) if shared else 0.0

    def rank(i, candidates):
        top = sorted(((score(i, j), j) for j in candidates), reverse=True)[:2]
        if not top or not top[0][0]:
            return None
        second = top[1][0] if len(top) > 1 else 0
        return top[0][1], top[0][0], top[0][0] / second if second else 9.0

    anywhere = []
    for i, query in enumerate(queries):
        votes = Counter()
        for w in query:
            for j in index.get(w, ()):
                votes[j] += idf[w]
        anywhere.append(rank(i, [j for j, _ in votes.most_common(8)]))

    anchors = longest_increasing([(i, r[0]) for i, r in enumerate(anywhere) if r and r[1] >= 0.35 and r[2] >= 1.3])
    anchor_i = [i for i, _ in anchors]
    result = {}
    for i, best in enumerate(anywhere):
        at = bisect_left(anchor_i, i)
        low = anchors[at - 1][1] if at else 0
        high = anchors[at][1] if at < len(anchors) else len(sets) - 1
        near = set(range(max(0, low - 4), min(len(sets), high + 5))) if high - low < 200 else set()
        if best and (best[0] in near or best[1] >= 0.6):
            near.add(best[0])
        found = rank(i, near)
        if found:
            result[foreign_ids[i]] = (base_ids[found[0]], round(found[1], 3), round(found[2], 2))
    return result


def confident(candidates, foreign, base):
    """{foreign number: base number} for matches that are clear, in order and one to one."""
    at_base = {k: n for n, k in enumerate(base)}
    at_foreign = {k: n for n, k in enumerate(foreign)}
    clear = [k for k in foreign if k in candidates
             and candidates[k][1] >= MIN_SCORE and candidates[k][2] >= MIN_MARGIN]
    shift = [at_base[candidates[k][0]] - at_foreign[k] for k in clear]
    best = {}
    for n, k in enumerate(clear):
        around = shift[max(0, n - 8):n] + shift[n + 1:n + 9]
        if not around or abs(shift[n] - statistics.median(around)) > 8:
            continue
        target = candidates[k][0]
        if target not in best or candidates[k][1] > candidates[best[target]][1]:
            best[target] = k
    return {k: target for target, k in best.items()}


def accuracy(matches, base):
    """(correct, checked) against the IF numbers printed in `base`, corrected for local drift."""
    row_of = {target: int(k) for k, target in matches.items()}
    printed = sorted((int(p), h) for p, h in printed_numbers(base).items())
    drift = [(row_of[h] - p, p, h) for p, h in printed if h in row_of]
    correct = checked = 0
    for n, (own, _, _) in enumerate(drift):
        around = [d for d, _, _ in drift[max(0, n - 7):n] + drift[n + 1:n + 8]]
        usual, count = Counter(around).most_common(1)[0]
        if count >= 0.8 * len(around):  # skip the few places where the drift itself changes
            checked += 1
            correct += own == usual
    return correct, checked


def lexicon(pairs, low=4, high=500):
    """Learn from (words, words) pairs of the same hadiths which words translate each other.

    Returns {source word: {target word: strength from 0 to 1}}.
    """
    pairs = list(pairs)
    left, right = Counter(w for a, _ in pairs for w in a), Counter(w for _, b in pairs for w in b)
    together = defaultdict(Counter)
    for a, b in pairs:
        useful = [w for w in b if low <= right[w] <= high]
        for w in a:
            if low <= left[w] <= high:
                together[w].update(useful)
    result = {}
    for w, partners in together.items():
        strong = {p: 2 * n / (left[w] + right[p]) for p, n in partners.items() if n >= 3}
        best = sorted(strong, key=strong.get, reverse=True)[:4]
        if best and strong[best[0]] >= 0.15:
            result[w] = {p: strong[p] for p in best if strong[p] >= 0.1}
    return result


def fit(words_of, source, target):
    """How well `target` translates `source`: the share of its known words with a partner, by strength."""
    known = [words_of[w] for w in source if w in words_of]
    if not known:
        return 0.0
    best = [max((s for p, s in partners.items() if p in target), default=0.0) for partners in known]
    return sum(best) / math.sqrt(sum(max(p.values()) for p in known))

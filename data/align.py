"""Place leftover texts between neighbours that are already placed, by position and by content."""
import math
import re
from collections import Counter

import match
from common import arabic_key

SIMILAR_AR = re.compile("مثله|نحوه|بمثل|بنحو|بهذا الاسناد|بمعناه|بهذا الحديث|بهذا الخبر|بهذه القصه|هذا الاسناد")
SIMILAR_BN = re.compile(match.clean("অনুরূপ|অনুরুপ|একই সনদ|উক্ত সনদ|এ সনদ|এই সনদ|একই সানাদ|এ সানাদ|উপরোক্ত|পূর্বোক্ত|সমার্থ"))


def cosine(texts):
    """A function that compares two word sets, giving rare words more weight."""
    df = Counter(w for s in texts for w in s)
    idf = {w: math.log(1 + len(texts) / n) for w, n in df.items()}
    size = lambda s: math.sqrt(sum(idf.get(w, 9) ** 2 for w in s))
    return lambda a, b: sum(idf.get(w, 9) ** 2 for w in a & b) / (size(a) * size(b)) if a and b else 0.0


def similar(arabic, bangla):
    """Bonus if both, or neither, only say "the same as the hadith above"."""
    a, b = bool(SIMILAR_AR.search(arabic_key(arabic))), bool(SIMILAR_BN.search(match.clean(bangla)))
    return 0.35 if a and b else -0.35 if a != b else 0.0


def pair_up(left, right, evidence, minimum):
    """Best order-preserving pairs [(i, j, evidence, margin)] of two short lists.

    The margin is how much worse the best other solution without this pair is.
    """
    n, m = len(left), len(right)
    gain = [[evidence(a, b) - minimum for b in right] for a in left]

    def table(values, n, m):
        t = [[0.0] * (m + 1) for _ in range(n + 1)]
        for i in range(n):
            for j in range(m):
                t[i + 1][j + 1] = max(t[i][j + 1], t[i + 1][j], t[i][j] + values(i, j))
        return t

    ahead = table(lambda i, j: gain[i][j], n, m)
    behind = table(lambda i, j: gain[n - 1 - i][m - 1 - j], n, m)
    through = lambda i, j: ahead[i][j] + gain[i][j] + behind[n - 1 - i][m - 1 - j]
    best = ahead[n][m]
    result = []
    for i in range(n):
        for j in range(m):
            if gain[i][j] > 0 and through(i, j) > best - 1e-9:
                others = [through(i, k) for k in range(m) if k != j] + [through(k, j) for k in range(n) if k != i]
                result.append((i, j, gain[i][j] + minimum, best - max(others, default=0.0)))
    return result


def gaps(order, placed, position):
    """Yield (hadiths without a partner, low, high) between placed neighbours, by the partner's position."""
    run, low = [], None
    for key in order:
        if key in placed:
            if run and low is not None and position[placed[key]] > low:
                yield run, low, position[placed[key]]
            run, low = [], position[placed[key]]
        else:
            run.append(key)

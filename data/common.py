"""What the one-time import and the build share."""
import hashlib
import json
import re
import sys
from functools import lru_cache
from pathlib import Path

import match

HERE = Path(__file__).parent
CACHE, OUT, MASTER, CORRECTIONS = HERE / "cache", HERE / "out", HERE / "master", HERE / "corrections"
LAYERS = ("arabic", "english", "bangla", "islamic_foundation")


def bangla_key(text):
    return match.clean(text)


def arabic_key(text):
    text = re.sub("[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed\u200e\u200f]", "", text or "")
    return text.translate(str.maketrans("أإآٱىة", "اااايه"))


@lru_cache(None)
def arabic_words(text):
    return {sys.intern(w) for w in re.findall("[\u0621-\u064a]{3,}", arabic_key(text))}


def overlap(a, b):
    """Share of the shorter text's words that the other one has too."""
    return len(a & b) / min(len(a), len(b)) if a and b else 0.0


def read_lines(path):
    with open(path, encoding="utf-8") as file:
        return [json.loads(line) for line in file]


def write_lines(path, rows):
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as file:
        file.writelines(json.dumps(row, ensure_ascii=False) + "\n" for row in rows)


def digest(texts):
    """One checksum for {id: text}; any changed letter, added or missing entry changes it."""
    result = hashlib.sha256()
    for key in sorted(texts):
        result.update(f"{key}\0{texts[key]}\0".encode())
    return result.hexdigest()


def undo(text, changes):
    """Take back the recorded changes of one text, last one first."""
    for change in reversed(changes):
        at, new = change["at"], change["new"]
        if text[at:at + len(new)] != new:
            raise ValueError(f"{change['id']} ({change['layer']}): the text no longer has {new!r} at {at}")
        text = text[:at] + change["old"] + text[at + len(new):]
    return text

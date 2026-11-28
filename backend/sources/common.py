"""Hilfsfunktionen für alle Portal-Module."""
import re
import unicodedata

CH_HINTS = {
    "schweiz", "switzerland", "suisse", "zürich", "zurich", "genf", "geneva", "genève", "basel", "bern",
    "lausanne", "zug", "luzern", "lucerne", "st. gallen", "st.gallen", "lugano", "winterthur",
}
AT_HINTS = {"österreich", "austria", "wien", "vienna", "graz", "linz", "salzburg", "innsbruck"}


def country_for(location: str) -> str:
    loc = (location or "").lower()
    if any(h in loc for h in CH_HINTS):
        return "Switzerland"
    if any(h in loc for h in AT_HINTS):
        return "Austria"
    return "Germany"


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(ag|gmbh|se|sa|ltd|inc|llc|plc|co|kg)\b", " ", s)
    s = re.sub(r"\(.*?\)|[^a-z0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def dedup_key(company: str, title: str, location: str) -> str:
    city = norm((location or "").split(",")[0])
    city = {"zurich": "zurich", "zuerich": "zurich", "frankfurt am main": "frankfurt", "munchen": "munchen",
            "muenchen": "munchen", "munich": "munchen", "wien": "wien", "vienna": "wien"}.get(city, city)
    # Gender-Zusätze ("m w d", "w m x" …) unterscheiden sich je Portal -> für den Abgleich entfernen
    t = re.sub(r"\b[mwfdx]( [mwfdx]){1,2}\b|\b(all genders|alle geschlechter|gn|div)\b", " ", norm(title))
    return f"{norm(company)}|{re.sub(r'\s+', ' ', t).strip()}|{city}"


UA = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept-Language": "de-DE,de;q=0.9,en;q=0.8",
}


def slug(s: str) -> str:
    """URL-Slug wie bei StepStone/karriere.at: 'M&A Praktikum' -> 'm-a-praktikum', 'München' -> 'muenchen'."""
    s = (s or "").lower()
    for a, b in (("ä", "ae"), ("ö", "oe"), ("ü", "ue"), ("ß", "ss")):
        s = s.replace(a, b)
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def clean(s) -> str:
    return re.sub(r"\s+", " ", str(s or "")).strip()


STOP = {"m", "w", "d", "f", "x", "der", "die", "das", "in", "im", "the", "and", "und", "a", "of", "for", "fur", "bei", "at",
        "praktikum", "praktikant", "praktikantin", "intern", "internship", "werkstudent", "all", "genders", "gn", "div"}


def fuzzy_key(company: str, title: str, location: str) -> tuple[str, frozenset, str]:
    """Für unscharfen Abgleich: (Firmenkern, Titel-Wortmenge ohne Firmen-/Füllwörter, Stadt)."""
    comp = norm(company).split()
    core = comp[0] if comp else ""
    # eigene Normalisierung: Klammerinhalte wie "(M&A / ECM)" unterscheiden Stellen und müssen bleiben
    t = (title or "").lower().replace("m&a", " manda ").replace("m & a", " manda ")
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()
    words = frozenset(w for w in re.sub(r"[^a-z0-9]+", " ", t).split() if w not in STOP and w not in comp and len(w) > 1)
    city = norm((location or "").split(",")[0]).split(" ")[0]
    return core, words, city


def is_similar(a: tuple, b: tuple, threshold: float = 0.75) -> bool:
    if a[0] != b[0] or a[2] != b[2] or not a[1] or not b[1]:
        return False
    return len(a[1] & b[1]) / len(a[1] | b[1]) >= threshold

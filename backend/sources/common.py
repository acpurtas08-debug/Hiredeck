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
    return f"{norm(company)}|{norm(title)}|{city}"

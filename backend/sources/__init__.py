"""Jobportal-Module. Jedes Modul liefert eine Liste einheitlicher Dicts:

{"company", "title", "location", "url", "description", "posted_at", "portal"}

Neue Portale: Modul anlegen und in SOURCES eintragen. Fehler eines Portals
werden im Radar abgefangen und als Hinweis angezeigt, die anderen laufen weiter.
"""
from sources import jobs_ch, jobspy_source

SOURCES = {
    "linkedin": {"label": "LinkedIn", "search": jobspy_source.make_search("linkedin")},
    "indeed": {"label": "Indeed", "search": jobspy_source.make_search("indeed")},
    "glassdoor": {"label": "Glassdoor", "search": jobspy_source.make_search("glassdoor")},
    "jobs_ch": {"label": "jobs.ch", "search": jobs_ch.search},
}

DEFAULT_SOURCES = ["linkedin", "indeed", "jobs_ch"]

"""Jobportal-Module. Jedes Modul liefert eine Liste einheitlicher Dicts:

{"company", "title", "location", "url", "description", "posted_at", "portal"}

Neue Portale: Modul anlegen und in SOURCES eintragen. Fehler eines Portals
werden im Radar abgefangen und als Hinweis angezeigt, die anderen laufen weiter.
Portale ohne Abdeckung für einen Standort (z. B. karriere.at für Zürich) liefern einfach [].
"""
from sources import arbeitsagentur, efinancialcareers, jobs_ch, jobspy_source, karriere_at, stepstone

SOURCES = {
    "linkedin": {"label": "LinkedIn", "region": "DACH", "search": jobspy_source.make_search("linkedin")},
    "indeed": {"label": "Indeed", "region": "DACH", "search": jobspy_source.make_search("indeed")},
    "stepstone": {"label": "StepStone", "region": "DE · AT", "search": stepstone.search},
    "arbeitsagentur": {"label": "Arbeitsagentur", "region": "DE", "search": arbeitsagentur.search},
    "efinancialcareers": {"label": "eFinancialCareers", "region": "DACH · Finance", "search": efinancialcareers.search},
    "jobs_ch": {"label": "jobs.ch", "region": "CH", "search": jobs_ch.search},
    "jobup": {"label": "jobup.ch", "region": "CH (Romandie)", "search": jobs_ch.search_jobup},
    "karriere_at": {"label": "karriere.at", "region": "AT", "search": karriere_at.search},
    "glassdoor": {"label": "Glassdoor", "region": "DACH", "search": jobspy_source.make_search("glassdoor")},
}

DEFAULT_SOURCES = ["linkedin", "indeed", "stepstone", "arbeitsagentur", "efinancialcareers", "jobs_ch", "jobup", "karriere_at"]

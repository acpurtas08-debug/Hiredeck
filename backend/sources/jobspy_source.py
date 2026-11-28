"""LinkedIn, Indeed, Glassdoor über python-jobspy."""
import logging
import math
import warnings

from sources.common import country_for

logging.getLogger("JobSpy").setLevel(logging.ERROR)
warnings.filterwarnings("ignore")

JOB_TYPES = {"Praktikum": "internship", "Werkstudent": "parttime", "Vollzeit": "fulltime"}


def _clean(v) -> str:
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return ""
    return str(v)


def make_search(site: str):
    def search(keyword: str, location: str, contract_type: str = "", limit: int = 30) -> list[dict]:
        from jobspy import scrape_jobs

        df = scrape_jobs(
            site_name=[site],
            search_term=keyword,
            location=location,
            results_wanted=limit,
            hours_old=24 * 45,
            country_indeed=country_for(location),
            job_type=JOB_TYPES.get(contract_type) if site != "linkedin" else None,
            verbose=0,
        )
        jobs = []
        for _, row in df.iterrows():
            if not _clean(row.get("title")) or not _clean(row.get("company")):
                continue
            jobs.append(
                {
                    "company": _clean(row.get("company")),
                    "title": _clean(row.get("title")),
                    "location": _clean(row.get("location")),
                    "url": _clean(row.get("job_url_direct")) or _clean(row.get("job_url")),
                    "description": _clean(row.get("description"))[:4000],
                    "posted_at": _clean(row.get("date_posted"))[:10] or None,
                    "portal": site,
                }
            )
        return jobs

    return search

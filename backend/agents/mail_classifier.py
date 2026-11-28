"""Mail-Klassifizierer: ordnet Mails einer Bewerbung zu und erkennt Absage/Einladung/Test/Angebot."""
import json
import re

import llm
from sources.common import norm

CATEGORIES = ["Eingangsbestätigung", "Absage", "Interview-Einladung", "Online-Test", "Angebot", "Sonstiges"]
# Vorfilter ohne LLM: nur Mails mit Bewerbungsbezug klassifizieren (spart Requests)
KEYWORDS = re.compile(
    r"bewerbung|application|applied|candida|kandidat|interview|gespräch|assessment|online.?test|hirevue|"
    r"absage|leider|unfortunately|regret|not (be )?moving forward|other candidates|zusage|offer|angebot|vertrag|"
    r"recruit|talent|hiring|eingang|received your|thank you for applying|vielen dank für ihre",
    re.I,
)
ATS_DOMAINS = ("workday", "successfactors", "greenhouse", "lever", "smartrecruiters", "personio", "softgarden",
               "taleo", "icims", "jobvite", "teamtailor", "recruitee", "join.com", "umantis", "avature")


def company_key(company: str) -> str:
    """Wichtigster Namensbestandteil, z. B. 'TW1 Hauswart Gruppe' -> 'hauswart'."""
    tokens = [t for t in norm(company).split() if len(t) >= 4 and t not in {"gruppe", "group", "partners", "capital", "holding", "bank"}]
    return max(tokens, key=len) if tokens else norm(company).replace(" ", "")


def match_application(mail: dict, apps: list[dict]) -> dict | None:
    sender = (mail.get("from") or "").lower()
    domain = sender.split("@")[-1].strip("> ") if "@" in sender else ""
    text = norm(" ".join([mail.get("from", ""), mail.get("subject", ""), (mail.get("body") or "")[:2500]]))
    for a in apps:
        key = company_key(a["company"])
        if len(key) < 3:
            continue
        if key in domain.replace(".", "").replace("-", "") or key in text.replace(" ", ""):
            return a
    return None


def is_candidate(mail: dict, apps: list[dict]) -> bool:
    if match_application(mail, apps):
        return True
    blob = " ".join([mail.get("subject", ""), (mail.get("body") or "")[:3000]])
    sender = (mail.get("from") or "").lower()
    return bool(KEYWORDS.search(blob)) or any(d in sender for d in ATS_DOMAINS)


def classify(mail: dict, apps: list[dict]) -> dict:
    listing = [{"company": a["company"], "title": a["title"]} for a in apps]
    prompt = (
        f"BEWERBUNGEN:\n{json.dumps(listing, ensure_ascii=False)}\n\n"
        f"E-MAIL:\nVon: {mail.get('from')}\nBetreff: {mail.get('subject')}\nDatum: {mail.get('date')}\n\n"
        f"{(mail.get('body') or mail.get('snippet') or '')[:3500]}"
    )
    res = llm.generate(prompt, system=llm.load_prompt("mail_classifier"), json_mode=True, temperature=0.0, fast=True)
    if res.get("category") not in CATEGORIES:
        res["category"] = "Sonstiges"
    return res

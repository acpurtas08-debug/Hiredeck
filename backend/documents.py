"""Erzeugt Anschreiben und Lebenslauf als PDF (fpdf2) und DOCX (python-docx)."""
import re
from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Pt, RGBColor
from fpdf import FPDF

FONT_DIR = Path("C:/Windows/Fonts")
ACCENT = (30, 41, 59)  # slate-800
GREY = (100, 116, 139)

LABELS = {
    "de": {
        "summary": "Profil", "education": "Ausbildung", "experience": "Berufserfahrung", "skills": "Kenntnisse",
        "achievements": "Auszeichnungen", "certifications": "Zertifikate", "letter": "Anschreiben", "cv": "Lebenslauf",
        "months": ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
    },
    "en": {
        "summary": "Profile", "education": "Education", "experience": "Work Experience", "skills": "Skills",
        "achievements": "Achievements", "certifications": "Certifications", "letter": "Cover_Letter", "cv": "CV",
        "months": ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
    },
}


def _date(lang: str) -> str:
    d = date.today()
    m = LABELS[lang]["months"][d.month - 1]
    return f"{d.day}. {m} {d.year}" if lang == "de" else f"{d.day} {m} {d.year}"


def _slug(s: str) -> str:
    return re.sub(r"[^A-Za-z0-9]+", "_", s).strip("_")[:40] or "Firma"


def filenames(personal: dict, company: str, lang: str, cv_lang: str) -> dict:
    base = f"{_slug(personal.get('last_name', ''))}_{_slug(personal.get('first_name', ''))}"
    return {
        "letter": f"{base}_{LABELS[lang]['letter']}_{_slug(company)}",
        "cv": f"{base}_{LABELS[cv_lang]['cv']}_{_slug(company)}",
    }


def _contact_line(p: dict) -> str:
    addr = ", ".join(x for x in [p.get("address"), p.get("city")] if x)
    return "  |  ".join(x for x in [addr, p.get("phone"), p.get("email"), p.get("linkedin")] if x)


# ---------------------------------------------------------------- PDF
class _PDF(FPDF):
    def __init__(self, compact: bool = False):
        super().__init__(format="A4")
        self.compact = compact
        m = 17 if compact else 20
        self.set_margins(m, 13 if compact else 18, m)
        self.set_auto_page_break(True, 13 if compact else 18)
        if (FONT_DIR / "calibri.ttf").exists():
            self.add_font("Body", "", str(FONT_DIR / "calibri.ttf"))
            self.add_font("Body", "B", str(FONT_DIR / "calibrib.ttf"))
            self.add_font("Body", "I", str(FONT_DIR / "calibrii.ttf"))
            self.font = "Body"
        else:
            self.font = "Helvetica"
        self.add_page()

    def txt(self, size, style=""):
        self.set_font(self.font, style, size)

    def section(self, title):
        self.ln(2 if self.compact else 3)
        self.txt(11, "B")
        self.set_text_color(*ACCENT)
        self.cell(0, 6, title.upper(), new_x="LMARGIN", new_y="NEXT")
        self.set_draw_color(*ACCENT)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(1.2)
        self.set_text_color(0, 0, 0)

    def two_cols(self, left, right, size=10, style="B"):
        self.txt(size, style)
        w = self.w - self.l_margin - self.r_margin
        self.cell(w * 0.72, 4.8, left)
        self.txt(size - 0.5, "" if style == "B" else style)
        self.cell(w * 0.28, 4.8, right, align="R", new_x="LMARGIN", new_y="NEXT")

    def bullets(self, items, size=9.5):
        self.txt(size)
        for it in items or []:
            if not it:
                continue
            x = self.l_margin
            self.set_x(x + 2)
            self.cell(4, 4.6, "•")
            self.multi_cell(0, 4.6, it, new_x="LMARGIN", new_y="NEXT")


def cv_pdf(path: Path, personal: dict, cv: dict, lang: str) -> None:
    L = LABELS[lang]
    pdf = _PDF(compact=True)
    pdf.txt(20, "B")
    pdf.set_text_color(*ACCENT)
    pdf.cell(0, 10, f"{personal.get('first_name', '')} {personal.get('last_name', '')}", align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.txt(9.5)
    pdf.set_text_color(*GREY)
    pdf.multi_cell(0, 5, _contact_line(personal), align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(0, 0, 0)

    if cv.get("summary"):
        pdf.section(L["summary"])
        pdf.txt(9.5)
        pdf.multi_cell(0, 4.6, cv["summary"], new_x="LMARGIN", new_y="NEXT")

    pdf.section(L["experience"])
    for e in cv.get("experience", []):
        pdf.two_cols(e.get("company", ""), e.get("location", ""))
        pdf.two_cols(e.get("role", ""), f"{e.get('start', '')} – {e.get('end', '')}", style="I")
        pdf.bullets(e.get("bullets"))
        pdf.ln(1)

    pdf.section(L["education"])
    for e in cv.get("education", []):
        pdf.two_cols(e.get("institution", ""), e.get("location", ""))
        pdf.two_cols(e.get("degree", ""), f"{e.get('start', '')} – {e.get('end', '')}", style="I")
        pdf.bullets(e.get("details"))
        pdf.ln(1)

    if cv.get("skills"):
        pdf.section(L["skills"])
        for s in cv["skills"]:
            if not s.get("items"):
                continue
            pdf.txt(9.5, "B")
            pdf.cell(32, 4.6, s.get("category", ""))
            pdf.txt(9.5)
            pdf.multi_cell(0, 4.6, ", ".join(s["items"]), new_x="LMARGIN", new_y="NEXT")

    for key in ("achievements", "certifications"):
        if [x for x in cv.get(key) or [] if x]:
            pdf.section(L[key])
            pdf.bullets(cv[key])
    pdf.output(str(path))


def letter_pdf(path: Path, personal: dict, letter: dict, company: str, location: str, lang: str) -> None:
    pdf = _PDF()
    pdf.set_top_margin(22)
    # Absender
    pdf.txt(10)
    pdf.set_text_color(*GREY)
    for line in [
        f"{personal.get('first_name', '')} {personal.get('last_name', '')}",
        personal.get("address", ""),
        personal.get("city", ""),
        personal.get("phone", ""),
        personal.get("email", ""),
    ]:
        if line:
            pdf.cell(0, 5, line, align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(0, 0, 0)
    pdf.ln(8)
    # Empfänger
    pdf.txt(10.5)
    for line in [company, location]:
        if line:
            pdf.cell(0, 5.2, line, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(8)
    pdf.cell(0, 5.2, f"{personal.get('city', '')}, {_date(lang)}".lstrip(", "), align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(6)
    pdf.txt(11.5, "B")
    pdf.multi_cell(0, 6, letter.get("subject", ""), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)
    pdf.txt(10.5)
    pdf.multi_cell(0, 5.4, letter.get("salutation", ""), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(2.5)
    for para in letter.get("paragraphs", []):
        pdf.multi_cell(0, 5.4, para, align="J", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(2.5)
    pdf.ln(2)
    pdf.multi_cell(0, 5.4, letter.get("closing", ""), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(10)
    pdf.cell(0, 5.4, f"{personal.get('first_name', '')} {personal.get('last_name', '')}", new_x="LMARGIN", new_y="NEXT")
    pdf.output(str(path))


# ---------------------------------------------------------------- DOCX
def _doc() -> Document:
    d = Document()
    st = d.styles["Normal"]
    st.font.name = "Calibri"
    st.font.size = Pt(10.5)
    for s in d.sections:
        s.left_margin = s.right_margin = Pt(57)
        s.top_margin = s.bottom_margin = Pt(50)
    return d


def _heading(d, text):
    p = d.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run(text.upper())
    r.bold = True
    r.font.size = Pt(11.5)
    r.font.color.rgb = RGBColor(*ACCENT)


def _entry(d, left, right, sub, dates):
    p = d.add_paragraph()
    p.paragraph_format.space_after = Pt(0)
    p.add_run(left).bold = True
    if right:
        p.add_run(f"  ·  {right}")
    p2 = d.add_paragraph()
    p2.paragraph_format.space_after = Pt(1)
    r = p2.add_run(f"{sub}   {dates}")
    r.italic = True


def cv_docx(path: Path, personal: dict, cv: dict, lang: str) -> None:
    L = LABELS[lang]
    d = _doc()
    p = d.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run(f"{personal.get('first_name', '')} {personal.get('last_name', '')}")
    r.bold = True
    r.font.size = Pt(22)
    r.font.color.rgb = RGBColor(*ACCENT)
    p = d.add_paragraph(_contact_line(personal))
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if cv.get("summary"):
        _heading(d, L["summary"])
        d.add_paragraph(cv["summary"])
    _heading(d, L["experience"])
    for e in cv.get("experience", []):
        _entry(d, e.get("company", ""), e.get("location", ""), e.get("role", ""), f"{e.get('start', '')} – {e.get('end', '')}")
        for b in e.get("bullets") or []:
            d.add_paragraph(b, style="List Bullet")
    _heading(d, L["education"])
    for e in cv.get("education", []):
        _entry(d, e.get("institution", ""), e.get("location", ""), e.get("degree", ""), f"{e.get('start', '')} – {e.get('end', '')}")
        for b in e.get("details") or []:
            d.add_paragraph(b, style="List Bullet")
    if cv.get("skills"):
        _heading(d, L["skills"])
        for s in cv["skills"]:
            if s.get("items"):
                p = d.add_paragraph()
                p.add_run(f"{s.get('category', '')}: ").bold = True
                p.add_run(", ".join(s["items"]))
    for key in ("achievements", "certifications"):
        if [x for x in cv.get(key) or [] if x]:
            _heading(d, L[key])
            for b in cv[key]:
                d.add_paragraph(b, style="List Bullet")
    d.save(str(path))


def letter_docx(path: Path, personal: dict, letter: dict, company: str, location: str, lang: str) -> None:
    d = _doc()
    for line in [f"{personal.get('first_name', '')} {personal.get('last_name', '')}", personal.get("address", ""),
                 personal.get("city", ""), personal.get("phone", ""), personal.get("email", "")]:
        if line:
            p = d.add_paragraph(line)
            p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
            p.paragraph_format.space_after = Pt(0)
    d.add_paragraph()
    for line in [company, location]:
        if line:
            d.add_paragraph(line).paragraph_format.space_after = Pt(0)
    d.add_paragraph()
    p = d.add_paragraph(f"{personal.get('city', '')}, {_date(lang)}".lstrip(", "))
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    p = d.add_paragraph()
    r = p.add_run(letter.get("subject", ""))
    r.bold = True
    r.font.size = Pt(11.5)
    d.add_paragraph(letter.get("salutation", ""))
    for para in letter.get("paragraphs", []):
        p = d.add_paragraph(para)
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    d.add_paragraph(letter.get("closing", ""))
    d.add_paragraph()
    d.add_paragraph(f"{personal.get('first_name', '')} {personal.get('last_name', '')}")
    d.save(str(path))


def render_all(out_dir: Path, personal: dict, letter: dict, cv: dict, company: str, location: str, lang: str) -> dict:
    """Erzeugt alle vier Dateien und gibt {art: dateiname} zurück."""
    lang = lang if lang in LABELS else "de"
    cv_lang = cv.get("language") if cv.get("language") in LABELS else lang
    out_dir.mkdir(parents=True, exist_ok=True)
    for old in out_dir.glob("*"):
        old.unlink()
    n = filenames(personal, company, lang, cv_lang)
    files = {
        "letter_pdf": f"{n['letter']}.pdf",
        "letter_docx": f"{n['letter']}.docx",
        "cv_pdf": f"{n['cv']}.pdf",
        "cv_docx": f"{n['cv']}.docx",
    }
    letter_pdf(out_dir / files["letter_pdf"], personal, letter, company, location, lang)
    letter_docx(out_dir / files["letter_docx"], personal, letter, company, location, lang)
    cv_pdf(out_dir / files["cv_pdf"], personal, cv, cv_lang)
    cv_docx(out_dir / files["cv_docx"], personal, cv, cv_lang)
    return files


# ---------------------------------------------------------------- Interview-Bericht
def report_pdf(path: Path, company: str, title: str, rep: dict, evals: list) -> None:
    pdf = _PDF(compact=True)
    pdf.txt(18, "B")
    pdf.set_text_color(*ACCENT)
    pdf.cell(0, 9, "Interview-Bericht", new_x="LMARGIN", new_y="NEXT")
    pdf.txt(10)
    pdf.set_text_color(*GREY)
    pdf.multi_cell(0, 5, f"{company} – {title}  ·  {date.today().strftime('%d.%m.%Y')}", new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(0, 0, 0)
    pdf.ln(3)
    pdf.txt(13, "B")
    nr = {"ja": "Nächste Runde: ja", "knapp": "Nächste Runde: knapp", "nein": "Nächste Runde: eher nein"}.get(rep.get("next_round"), "")
    pdf.cell(0, 7, f"Gesamtnote {rep.get('overall_grade', '–')} / 6    {nr}", new_x="LMARGIN", new_y="NEXT")
    crit = rep.get("criteria") or {}
    if crit:
        pdf.txt(9.5)
        names = {"structure": "Struktur", "content": "Inhalt", "technical": "Fachlich", "persuasiveness": "Überzeugungskraft"}
        pdf.cell(0, 5, "   ".join(f"{names.get(k, k)}: {v}/10" for k, v in crit.items()), new_x="LMARGIN", new_y="NEXT")
    if rep.get("summary"):
        pdf.ln(1)
        pdf.txt(10)
        pdf.multi_cell(0, 5, rep["summary"], new_x="LMARGIN", new_y="NEXT")

    if rep.get("phase_grades"):
        pdf.section("Noten pro Phase")
        for p in rep["phase_grades"]:
            if p.get("grade") is None:
                continue
            pdf.two_cols(p.get("phase", ""), f"{p.get('grade')} / 6", size=10)
            pdf.txt(9.5)
            pdf.multi_cell(0, 4.6, p.get("comment", ""), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(0.8)
    for key, label in [("strengths", "Stärken"), ("weaknesses", "Schwächen")]:
        if rep.get(key):
            pdf.section(label)
            pdf.bullets(rep[key])
    if rep.get("technical_errors"):
        pdf.section("Fachliche Fehler")
        for e in rep["technical_errors"]:
            pdf.txt(9.5, "B")
            pdf.multi_cell(0, 4.6, e.get("question", ""), new_x="LMARGIN", new_y="NEXT")
            pdf.bullets([f"Fehler: {e.get('issue', '')}", f"Richtig: {e.get('correct', '')}"])
            pdf.ln(0.8)
    if rep.get("better_answers"):
        pdf.section("Bessere Formulierungen")
        for b in rep["better_answers"]:
            pdf.txt(9.5, "B")
            pdf.multi_cell(0, 4.6, b.get("question", ""), new_x="LMARGIN", new_y="NEXT")
            pdf.txt(9.5, "I")
            pdf.set_text_color(*GREY)
            pdf.multi_cell(0, 4.6, f"Deine Antwort: {b.get('original', '')}", new_x="LMARGIN", new_y="NEXT")
            pdf.set_text_color(0, 0, 0)
            pdf.txt(9.5)
            pdf.multi_cell(0, 4.6, f"Besser: {b.get('better', '')}", new_x="LMARGIN", new_y="NEXT")
            pdf.ln(1.2)
    if rep.get("homework"):
        pdf.section("Top-3-Hausaufgaben")
        pdf.bullets(rep["homework"])
    pdf.output(str(path))


def prep_pdf(path: Path, company: str, title: str, data: dict) -> None:
    """Interview-Vorbereitung als PDF (Briefing mit Quellen, Fragen, Story-Bank, Pitch, Lernkarten, Checkliste)."""
    pdf = _PDF(compact=True)
    src = {s["id"]: s for s in data.get("sources") or []}

    def ref(f):
        s = src.get(f.get("src"))
        return f" [{s['domain'] or 'Anzeige'}{', ' + s['date'] if s and s.get('date') else ''}]" if s else (" [allgemein]" if f.get("src") == "allgemein" else "")

    pdf.txt(18, "B")
    pdf.set_text_color(*ACCENT)
    pdf.cell(0, 9, "Interview-Vorbereitung", new_x="LMARGIN", new_y="NEXT")
    pdf.txt(10)
    pdf.set_text_color(*GREY)
    pdf.multi_cell(0, 5, f"{company} – {title}  ·  Stand {data.get('generated_at', '')}", new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(0, 0, 0)
    b = data.get("briefing") or {}
    missing = "Nicht gefunden – im Interview nachfragen"
    for key, label in [("business_model", "Geschäftsmodell"), ("size_locations", "Grösse & Standorte"), ("positioning", "Positionierung"),
                       ("competitors", "Wettbewerber"), ("culture", "Kultur & Werte"), ("team", "Abteilung & Team")]:
        pdf.section(label)
        pdf.bullets([f"{f['text']}{ref(f)}" for f in b.get(key) or []] or [missing])
    if b.get("key_figures"):
        pdf.section("Kennzahlen")
        pdf.bullets([f"{f.get('label')}: {f.get('value')}{ref(f)}" for f in b["key_figures"]])
    pdf.section("Aktuelles & Deals")
    pdf.bullets([f"{n.get('date') or ''} {n.get('title')}: {n.get('summary')}{ref(n)} – {n.get('talk_hint', '')}" for n in b.get("news") or []] or [missing])
    if b.get("tasks"):
        pdf.section("Typische Aufgaben")
        pdf.bullets(b["tasks"])
    fit = data.get("fit") or {}
    if fit:
        pdf.section("Deine Passung")
        pdf.bullets([f"Stärke: {x.get('title')} – {x.get('evidence')} ({x.get('link')})" for x in fit.get("strengths") or []]
                    + [f"Schwachstelle: {x.get('gap')} – Strategie: {x.get('strategy')}" for x in fit.get("gaps") or []])
    groups = {"fit": "Fit & Motivation", "cv": "Lebenslauf", "technical": "Fachlich", "market": "Markt"}
    pdf.section("Top-Fragen mit Antwortskizze")
    for q in data.get("questions") or []:
        pdf.txt(9.5, "B")
        pdf.multi_cell(0, 4.6, f"[{groups.get(q.get('group'), '')}] {q.get('q')}", new_x="LMARGIN", new_y="NEXT")
        pdf.txt(9.5)
        pdf.multi_cell(0, 4.6, q.get("sketch", ""), new_x="LMARGIN", new_y="NEXT")
        pdf.set_text_color(*GREY)
        pdf.multi_cell(0, 4.6, f"Darauf achten: {q.get('watch', '')}", new_x="LMARGIN", new_y="NEXT")
        pdf.set_text_color(0, 0, 0)
        pdf.ln(1)
    if data.get("stories"):
        pdf.section("Story-Bank (STAR)")
        for st in data["stories"]:
            pdf.txt(9.5, "B")
            pdf.multi_cell(0, 4.6, f"{st.get('title')} – {st.get('station')}", new_x="LMARGIN", new_y="NEXT")
            pdf.bullets([f"S: {st.get('situation')}", f"T: {st.get('task')}", f"A: {st.get('action')}", f"R: {st.get('result')}",
                         f"Passt zu: {st.get('question')}"])
    p = data.get("pitch") or {}
    if p:
        pdf.section("Elevator Pitch")
        pdf.bullets([f"30 s: {p.get('s30', '')}", f"60 s: {p.get('s60', '')}"])
    if data.get("flashcards"):
        pdf.section("Fachkarten")
        pdf.bullets([f"{c.get('front')} – {c.get('back')}" for c in data["flashcards"]])
    if data.get("ask"):
        pdf.section("Fragen an den Interviewer")
        pdf.bullets([f"{a.get('q')} ({a.get('why')})" for a in data["ask"]])
    cl = data.get("checklist") or {}
    if cl:
        pdf.section("Checkliste für den Tag")
        pdf.bullets([x for x in [*(cl.get("documents") or []), cl.get("dress") or "", *(cl.get("read_before") or []), *(cl.get("other") or [])] if x])
    if data.get("sources"):
        pdf.section("Quellen")
        pdf.bullets([f"{s['id']}: {s.get('title')} – {s.get('url')} ({s.get('date') or 'abgerufen ' + (s.get('retrieved') or '')})" for s in data["sources"] if s.get("url")])
    pdf.output(str(path))

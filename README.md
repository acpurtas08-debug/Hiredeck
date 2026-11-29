<div align="center">

# HireDeck

**Your AI co-pilot for landing Finance & Consulting jobs – from job scan to a live simulated interview.**

*One scan across 9 job portals · tailored, fact-checked applications · one-click browser autofill · a live multi-agent interview with two 3D interviewers.*

![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini-Free_Tier-8E75B2?logo=googlegemini&logoColor=white)
![Cost](https://img.shields.io/badge/cost-0_%E2%82%AC-16a34a)
![Local](https://img.shields.io/badge/runs-locally-4F46E5)

Course project *Experimenting with AI Tools* · University of St. Gallen (HSG) · HS26

![HireDeck live interview simulation](docs/screenshots/demo-interview.gif)

</div>

## Why HireDeck

Applying for internships in M&A, investment banking, private equity or strategy consulting means searching a dozen portals, rewriting every cover letter, typing the same data into every form and preparing for each interview alone. **HireDeck** puts all of that into one local app where specialised AI agents work together – while the human stays in control: **the app fills in, you press submit.**

- **0 € cost** – Gemini free tier, open-source libraries, browser APIs
- **Runs locally** – personal data stays in `data/` on your own machine
- **Only real steps** – every agent action is shown live, every source was actually fetched

## Features at a glance

| | |
|---|---|
| **🛰️ Command Center** – KPIs, top opportunities and a live feed of every agent | **📡 Job Radar** – 9 portals, deduplicated, match score 0–100 with reasoning |
| ![Command Center](docs/screenshots/command-center.png) | ![Job Radar](docs/screenshots/stellen-radar.png) |
| **🧩 Autofill** – Chrome extension fills the real application form | **🎓 Interview Prep** – sourced company briefing, top questions, STAR stories |
| ![Autofill](docs/screenshots/autofill.png) | ![Interview Prep](docs/screenshots/interview-vorbereitung.png) |
| **🎙️ Live Interview** – two AI interviewers in a 3D meeting room | **📊 Report** – grade, radar chart, timeline, better phrasings, homework |
| ![Interview room](docs/screenshots/interview-raum.png) | ![Interview report](docs/screenshots/interview-bericht.png) |

## Features in detail

### 🛰️ Command Center & Agent Run
Home screen with KPIs, top opportunities and a live feed of all agents (Server-Sent Events). Every longer task shows a 3D "agent orb" and the real working steps – web searches, pages read (as source chips), Gemini calls, portal scans. An agent network shows which agent is working and whom it hands over to.

![Agent Run](docs/screenshots/agent-run.png)

### 📡 Job Radar
One scan across **9 portals** – LinkedIn, Indeed, Glassdoor, StepStone, Arbeitsagentur, eFinancialCareers, jobs.ch, jobup.ch, karriere.at – queried in parallel, deduplicated across portals and scored by Gemini against your profile with a **match score from 0 to 100** (including sub-scores and reasoning). View as cards, table or map.

### ✍️ Applications with fact-check & pipeline
One click on "Apply" generates a **cover letter and CV tailored to the posting** – built only from your own profile. A second agent checks every statement against the profile, and the posting's keywords are highlighted. After you **approve**, PDF and DOCX are ready. A kanban board tracks *Discovered → Preparing → Approved → Sent → Interview → Offer / Rejected*; the **Gmail sync** (read-only) recognises confirmations, invitations and rejections and updates the status automatically.

### 🧩 Autofill via Chrome extension
On the company's official application page, the extension fills contact details, the motivation text and both PDFs and highlights the fields in green. Gemini maps unclear fields. **You click "Submit" yourself** – the extension never sends anything.

### 🎓 Interview preparation
For each job, the agents research the company live on the web and read the most relevant pages. Result: company briefing, recent news & deals, department & role, the **top 15 questions with answer outlines from your own CV** (with "Practice" via microphone and instant feedback) and a STAR story bank. **Every company statement carries a source**; a fact-check agent removes unsupported claims and same-name companies – gaps show up as "Not found – ask in the interview".

### 🎙️ Live interview simulation
A 3D meeting room with **two AI interviewers** (HR + a VP from the business) leads a real conversation through 7 phases – by voice or text, in German or English. The interviewers react instantly (≈ 0.5 s), ask follow-ups, nod, take notes and look at whoever is speaking. Behind the scenes four agents work together: **Research → Planner → Interviewers → Evaluator**.

### 📊 Report
After the interview: overall grade (Swiss scale), radar chart for structure, content, expertise, persuasiveness and conciseness, a timeline with colour-coded answers, grades per phase, strengths, weaknesses, better phrasings and top-3 homework – as a page and as a PDF.

## How the agents work together

| Agent | Job |
|---|---|
| **CV parser** | reads the CV (PDF) and builds a structured profile |
| **Radar + matcher** | searches the portals, deduplicates, scores every job against the profile |
| **Writer + fact-checker** | writes cover letter/CV and checks every statement against the profile |
| **Research** | web search (DuckDuckGo) + reading pages, briefing with sources |
| **Coach** | top questions with answer outlines and STAR stories from the CV |
| **Planner** | designs the interviewers and a 7-phase interview plan |
| **Interviewer** | leads the conversation live, streamed sentence by sentence |
| **Evaluator** | silently scores every answer and writes the report |
| **Gmail sync** | classifies replies from companies and updates the status |

All system prompts live as Markdown in [`backend/prompts/`](backend/prompts).

## Tech stack

| Area | Technology |
|---|---|
| Backend | Python, FastAPI, SQLite/SQLModel, Server-Sent Events |
| AI | Google Gemini (free tier) with streaming, retry, throttling, cache and automatic model fallback |
| Frontend | React 19, Vite, Tailwind v4, Motion, Recharts, Leaflet |
| 3D | React Three Fiber, @react-three/postprocessing, [TalkingHead](https://github.com/met4citizen/TalkingHead) |
| Voice | Web Speech API (recognition + synthesis), [HeadTTS](https://github.com/met4citizen/HeadTTS)/Kokoro for English |
| Jobs & web | python-jobspy, custom portal modules, ddgs (DuckDuckGo) |
| Integrations | Gmail API (read-only), Chrome extension (Manifest V3) |
| Documents | python-docx, fpdf2 |
| Video | Remotion + Playwright (promo spot cut from real app recordings, [`video/`](video)) |

## Setup (Windows)

Requirements: Python 3.11+, Node 18+, Git, Google Chrome.

1. **Get a Gemini key:** Google AI Studio → "Get API key" (free, no credit card). Note the name of the current Flash model there.
2. **Fill in `.env`:** copy `.env.example` to `.env` and set `GEMINI_API_KEY`, `GEMINI_MODEL` (optionally `GEMINI_FALLBACK_MODEL`, a fast Lite model). Put your CV at `data/cv.pdf`.
3. **Install + start:** double-click `start.bat`. The first start installs the Python and Node packages. Then open http://localhost:3000 (API docs: http://localhost:8000/docs).
4. **Load the Chrome extension:** `chrome://extensions` → enable "Developer mode" → "Load unpacked" → choose the `extension/` folder → puzzle icon → pin HireDeck.
5. **Connect Gmail (optional):** create an OAuth file once (see below), then "Applications" → "Connect Gmail".

Before a demo: `.venv\Scripts\python.exe scripts\demo_check.py --llm` (go/no-go for all areas in about 30 s).

<details>
<summary><b>Interview simulator: notes & settings</b></summary>

- Use **Google Chrome** (speech recognition + synthesis via the Web Speech API). Allow the microphone; a headset is recommended. Without a microphone, use "Text only".
- Gear icon in the room: speaking rate, pause until "answer finished" (default 800 ms), interrupt by speaking (headset only), 3D room on/off, webcam picture-in-picture, latency debug view.
- Greeting and company introduction are generated during preparation; afterwards Gemini streams sentence by sentence and the interviewer reacts immediately with a short acknowledgement.
- **English interviews:** neural Kokoro voice via HeadTTS with exact lip-sync, running entirely in the browser (WebGPU, otherwise WASM). The first time, the browser downloads the model (about 300 MB from Hugging Face, library from the jsDelivr CDN), afterwards it comes from the cache; no conversation text leaves the machine. If the voice is too slow, the room automatically switches to the Chrome voice.
</details>

<details>
<summary><b>Chrome extension: workflow</b></summary>

1. Generate, review and **approve** documents in HireDeck.
2. Open the official application page (for practice: http://localhost:8000/demo/bewerbungsformular).
3. Extension icon → choose the application (the matching one is suggested) → **"Mit HireDeck ausfüllen"**.
4. Name, contact, address, LinkedIn, motivation text and the PDFs are filled in and **highlighted in green**. Salutation, start date, consents etc. are deliberately left empty.
5. Check everything – **you click "Submit" yourself.**

The extension only needs access to the active tab (after a click) and to `localhost:8000`. After each fill it reports what it entered – visible in the agent feed, the application history and on the kanban card.

**Demo mode** (Profile → toggle): replaces phone, address and e-mail in the app, in newly generated PDFs and when filling forms with placeholders – for presentations and videos.
</details>

<details>
<summary><b>Set up Gmail (once, free)</b></summary>

The app only reads mail (scope `gmail.readonly`), classifies it locally with Gemini and updates the kanban status. Mail contents stay in `data/app.db`.

1. https://console.cloud.google.com → **New project** (no billing needed).
2. **APIs & Services → Library** → "Gmail API" → **Enable**.
3. **Google Auth Platform / OAuth consent screen** → app name, your e-mail as support address, audience **External**.
4. **Audience → Test users** → add the Gmail address that receives application replies.
5. **Clients → Create client** → **Desktop app** → **Download JSON** → save as `data/credentials.json`.
6. In HireDeck under "Applications" → **"Connect Gmail"** → choose the account → warning "not verified" → "Continue" (your own app) → allow read access.
7. **"Sync now"** checks the mails of the last 60 days.

In testing mode the sign-in expires after 7 days – then connect again.
</details>

## Project structure

```
backend/     FastAPI, SQLite (data/app.db), Gemini client (llm.py), live steps (runs.py)
  agents/    cv_parser, matcher, writer, research, prep, planner, interviewer, evaluator, mail_classifier
  prompts/   system prompts of all agents as Markdown
  sources/   job portals: LinkedIn, Indeed, Glassdoor (JobSpy), StepStone, Arbeitsagentur,
             eFinancialCareers, jobs.ch, jobup.ch, karriere.at
frontend/    Vite + React + Tailwind, 3D room (R3F + TalkingHead)
extension/   Chrome extension (Manifest V3)
video/       promo spot: recording script (Playwright) + editing (Remotion)
docs/        demo script, screenshots
data/        personal data, tokens, database – not in the repo
```

## Responsibility & privacy

- **Human in the loop:** documents are only used after approval; the extension never clicks "Submit".
- **Nothing invented:** cover letters only use profile content, company statements only verified sources – both checked by a dedicated fact-check agent.
- **Data stays local:** CV, database, mails and generated applications live in `data/` and are never committed; API keys only in `.env`.

> The app UI is in German (built for the DACH job market); interviews run in German or English.

## Credits

- 3D avatars & lip-sync: [TalkingHead](https://github.com/met4citizen/TalkingHead) (MIT). Sample avatars from the TalkingHead repo in `frontend/public/avatars/`: `brunette.glb` (Ready Player Me, [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/)) and `avatarsdk.glb` (Avatar SDK / MetaPerson, non-commercial only) – used exclusively for this non-commercial university project.
- English voice: [HeadTTS](https://github.com/met4citizen/HeadTTS) (MIT) with the Kokoro model.
- Job search: [python-jobspy](https://pypi.org/project/python-jobspy/); web search: [ddgs](https://pypi.org/project/ddgs/).
- Map tiles: Esri World Light Gray Canvas, © Esri, HERE, Garmin, © OpenStreetMap contributors.

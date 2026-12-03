# Abedhya Cybersecurity Club — Certificate Generator

A multi-event certificate generation and verification system designed with your institutional hierarchy:
- **Primary Header:** Your College Name, Affiliation Subtitle, Department, and College Crest
- **Secondary Organizing Unit:** **Abedhya — The Cybersecurity Club** with shield emblem
- **Tiers:** Distinct layouts & seals for **1st Place**, **2nd Place**, **3rd Place**, and **Participants**
- **Cybersecurity Verification:** Embedded **QR Code** + **Unique Certificate ID** + **HMAC-SHA256 Fingerprint** + static verification portal (`web/verify.html`)

---

## 1. Quick Start (Web Studio — Recommended)

Launch the local studio server:

```bash
cd /home/vicky/Projects/abedhya-certificates
python3 server.py
```

Open **http://127.0.0.1:8765/** in your browser:
1. Update **College Name**, subtitle, department, and upload your real **College Logo** (PNG/JPG).
2. Update **Abedhya Club** details and upload your club logo.
3. Fill in the **3 Signatories** (e.g., HoD, Faculty Coordinator, Club President) and optionally upload signature PNGs.
4. Pick or create an event, add/import your `recipients.csv`, preview any student live, and click **Generate All PDFs**.

Generated files appear in `output/<event-slug>/`:
- Individual PDFs for each student (`ABH-CTF26-0001_aarav-mehta_winner-1.pdf`, etc.)
- `ALL.pdf` (combined multi-page A4 Landscape PDF for batch printing)
- `manifest.csv` (mapping each student's email, Cert ID, verification URL, and PDF file path)
- Auto-updated `web/data/certificates.json` for the Verification Portal

---

## 2. CLI Usage (Fast Bulk Generation)

### Create a new event
```bash
python3 generate.py new-event cyberhack-2026 --name "CyberHack 2026" --type "Hackathon" --date "20-21 March 2026" --accent "#1D4ED8"
```

### Generate PDFs from an event folder
```bash
python3 generate.py generate events/abedhya-ctf-2026
```

### CSV Format (`recipients.csv`)
```csv
name,email,team_name,tier,track,affiliation
Aarav Mehta,aarav@college.edu,RootBreakers,winner_1,Jeopardy CTF,B.Tech CSE
Diya Krishnan,diya@college.edu,NullPointers,winner_2,Jeopardy CTF,B.Tech Cyber Security
Rohan Deshmukh,rohan@college.edu,CipherSquad,winner_3,Jeopardy CTF,B.Tech IT
Sneha Nair,sneha@college.edu,PacketSniffers,participant,Web Exploitation,B.Tech CSE
```
Supported `tier` values: `winner_1` (or `1st`), `winner_2` (or `2nd`), `winner_3` (or `3rd`), `participant`.

---

## 3. Hosting the Free Public Verification Portal

The `web/` folder contains a static verification portal (`verify.html` + `data/certificates.json`).
1. Set `verification.base_url` in `config/institution.json` to your deployed URL (e.g. `https://abedhya.github.io/certs/verify.html`).
2. Change `verification.hmac_secret` to a private string (only kept locally in `config/institution.json`—never publish `config/institution.json`).
3. Copy `assets/abedhya-crest.svg` into `web/data/abedhya-crest.svg` (optional) and deploy the `web/` folder to **GitHub Pages**, **Vercel**, or **Cloudflare Pages**.
4. Whenever you run `generate.py`, `web/data/certificates.json` is automatically updated—just commit & push `web/`!

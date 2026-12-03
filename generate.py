#!/usr/bin/env python3
"""
Abedhya Cybersecurity Club — Multi-Event Certificate Generator.

Generates print-ready A4 Landscape PDF certificates with:
- Primary institutional header (College name, affiliation, department, crest)
- Secondary organizing unit header (Abedhya Cybersecurity Club + shield emblem)
- Distinct tiers for Top 3 Winners (1st / 2nd / 3rd Place) and Participants
- Embedded QR codes and HMAC-SHA256 verification fingerprints
- Automatic sync to web/data/certificates.json for the public verify portal
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import hmac
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from reportlab.graphics import renderPDF
from reportlab.graphics.barcode import qr
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas

ROOT_DIR = Path(__file__).resolve().parent
DEFAULT_CONFIG_PATH = ROOT_DIR / "config" / "institution.json"
REGISTRY_PATH = ROOT_DIR / "web" / "data" / "certificates.json"

PAGE_W, PAGE_H = landscape(A4)  # 841.89 x 595.27 pt

TIER_STYLES: dict[str, dict[str, str]] = {
    "winner_1": {
        "heading": "CERTIFICATE OF MERIT",
        "medal_num": "1ST",
        "medal_sub": "WINNER",
        "rank_label": "1st Place",
        "accent": "#C28B1A",
        "accent_light": "#F7E2A3",
        "accent_dark": "#8A5E08",
        "accent_soft": "#FBF5E6",
    },
    "winner_2": {
        "heading": "CERTIFICATE OF MERIT",
        "medal_num": "2ND",
        "medal_sub": "RUNNER-UP",
        "rank_label": "2nd Place",
        "accent": "#64748B",
        "accent_light": "#E2E8F0",
        "accent_dark": "#334155",
        "accent_soft": "#F1F5F9",
    },
    "winner_3": {
        "heading": "CERTIFICATE OF MERIT",
        "medal_num": "3RD",
        "medal_sub": "RUNNER-UP",
        "rank_label": "3rd Place",
        "accent": "#A65E2E",
        "accent_light": "#F3D3B8",
        "accent_dark": "#6E3A16",
        "accent_soft": "#FAF1EA",
    },
    "participant": {
        "heading": "CERTIFICATE OF PARTICIPATION",
        "medal_num": "VERIFIED",
        "medal_sub": "PARTICIPANT",
        "rank_label": "Participant",
        "accent": "",
        "accent_light": "#CCE3E6",
        "accent_dark": "#09333E",
        "accent_soft": "#EEF5F6",
    },
}

TIER_ALIASES = {
    "1": "winner_1",
    "1st": "winner_1",
    "first": "winner_1",
    "winner_1": "winner_1",
    "winner 1": "winner_1",
    "2": "winner_2",
    "2nd": "winner_2",
    "second": "winner_2",
    "winner_2": "winner_2",
    "winner 2": "winner_2",
    "3": "winner_3",
    "3rd": "winner_3",
    "third": "winner_3",
    "winner_3": "winner_3",
    "winner 3": "winner_3",
    "participant": "participant",
    "participation": "participant",
    "": "participant",
}


def hex_color(value: str, fallback: str = "#0F4C5C") -> colors.Color:
    """Parse a hex color string safely into a ReportLab Color."""
    raw = (value or "").strip()
    if not re.match(r"^#[0-9a-fA-F]{6}$", raw):
        raw = fallback
    return colors.HexColor(raw)


def slugify(text: str) -> str:
    """Create a filesystem-safe slug from text."""
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", text.strip().lower()).strip("-")
    return cleaned or "certificate"


def normalize_tier(raw_tier: str) -> str:
    """Normalize CSV tier values into one of the four canonical tiers."""
    key = (raw_tier or "").strip().lower()
    return TIER_ALIASES.get(key, "participant")


def compute_signature(
    secret: str, cert_id: str, name: str, event_id: str, tier: str
) -> str:
    """Compute a deterministic HMAC-SHA256 verification fingerprint."""
    payload = f"{cert_id}|{name.strip()}|{event_id}|{tier}".encode("utf-8")
    digest = hmac.new(secret.encode("utf-8"), payload, hashlib.sha256).hexdigest()
    return digest[:16].upper()


def wrap_text(text: str, font_name: str, font_size: float, max_width: float) -> list[str]:
    """Wrap text into lines that fit within max_width."""
    words = text.split()
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if stringWidth(candidate, font_name, font_size) <= max_width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines


def fit_font_size(
    text: str, font_name: str, max_size: float, min_size: float, max_width: float
) -> float:
    """Shrink font size until text fits within max_width."""
    size = max_size
    while size > min_size and stringWidth(text, font_name, size) > max_width:
        size -= 1.0
    return size


def try_draw_raster_image(
    c: canvas.Canvas, path_str: str, x: float, y: float, size: float
) -> bool:
    """Draw a raster image (PNG/JPG) centered inside a square box if available."""
    if not path_str:
        return False
    img_path = Path(path_str)
    if not img_path.is_absolute():
        img_path = ROOT_DIR / img_path
    if not img_path.exists() or img_path.suffix.lower() not in {".png", ".jpg", ".jpeg", ".webp"}:
        return False
    try:
        reader = ImageReader(str(img_path))
        iw, ih = reader.getSize()
        scale = min(size / iw, size / ih)
        dw, dh = iw * scale, ih * scale
        c.drawImage(
            reader,
            x + (size - dw) / 2,
            y + (size - dh) / 2,
            width=dw,
            height=dh,
            mask="auto",
            preserveAspectRatio=True,
        )
        return True
    except Exception:
        return False


def draw_college_crest_vector(c: canvas.Canvas, cx: float, cy: float, radius: float) -> None:
    """Draw a crisp institutional college crest vector emblem."""
    navy = colors.HexColor("#1E3A5F")
    gold = colors.HexColor("#B68D40")
    paper = colors.HexColor("#F4F6F9")

    c.saveState()
    c.setFillColor(paper)
    c.setStrokeColor(navy)
    c.setLineWidth(1.8)
    c.circle(cx, cy, radius, stroke=1, fill=1)

    c.setStrokeColor(gold)
    c.setLineWidth(0.8)
    c.setDash(2, 2)
    c.circle(cx, cy, radius * 0.85, stroke=1, fill=0)
    c.setDash()

    # Inner shield
    p = c.beginPath()
    sw = radius * 0.52
    sh_top = cy + radius * 0.58
    sh_mid = cy - radius * 0.05
    sh_bot = cy - radius * 0.62
    p.moveTo(cx, sh_top)
    p.lineTo(cx + sw, cy + radius * 0.36)
    p.lineTo(cx + sw, sh_mid)
    p.curveTo(cx + sw, cy - radius * 0.35, cx + sw * 0.45, cy - radius * 0.52, cx, sh_bot)
    p.curveTo(cx - sw * 0.45, cy - radius * 0.52, cx - sw, cy - radius * 0.35, cx - sw, sh_mid)
    p.lineTo(cx - sw, cy + radius * 0.36)
    p.close()
    c.setFillColor(navy)
    c.drawPath(p, stroke=0, fill=1)

    # Academic book bars inside shield
    c.setStrokeColor(colors.white)
    c.setLineWidth(1.5)
    for dy, w_ratio in [(0.12, 0.46), (-0.02, 0.46), (-0.16, 0.32)]:
        c.line(cx - radius * w_ratio * 0.5, cy + radius * dy, cx + radius * w_ratio * 0.5, cy + radius * dy)
    c.setFillColor(gold)
    c.circle(cx, cy + radius * 0.30, radius * 0.08, stroke=0, fill=1)
    c.restoreState()


def draw_abedhya_shield_vector(
    c: canvas.Canvas, cx: float, cy: float, radius: float, accent: colors.Color
) -> None:
    """Draw the Abedhya Cybersecurity shield emblem in vector."""
    dark = colors.HexColor("#0F172A")
    teal = accent

    c.saveState()
    p = c.beginPath()
    sw = radius * 0.78
    p.moveTo(cx, cy + radius * 0.88)
    p.lineTo(cx + sw, cy + radius * 0.52)
    p.lineTo(cx + sw, cy - radius * 0.08)
    p.curveTo(cx + sw, cy - radius * 0.52, cx + sw * 0.42, cy - radius * 0.78, cx, cy - radius * 0.90)
    p.curveTo(cx - sw * 0.42, cy - radius * 0.78, cx - sw, cy - radius * 0.52, cx - sw, cy - radius * 0.08)
    p.lineTo(cx - sw, cy + radius * 0.52)
    p.close()
    c.setFillColor(dark)
    c.setStrokeColor(teal)
    c.setLineWidth(1.6)
    c.drawPath(p, stroke=1, fill=1)

    # Stylized "A" monogram
    c.setStrokeColor(colors.white)
    c.setLineWidth(1.8)
    c.line(cx, cy + radius * 0.40, cx - radius * 0.32, cy - radius * 0.36)
    c.line(cx, cy + radius * 0.40, cx + radius * 0.32, cy - radius * 0.36)
    c.line(cx - radius * 0.19, cy - radius * 0.08, cx + radius * 0.19, cy - radius * 0.08)

    c.setFillColor(teal)
    c.circle(cx, cy - radius * 0.56, radius * 0.07, stroke=0, fill=1)
    c.restoreState()


def draw_rank_medal(
    c: canvas.Canvas,
    cx: float,
    cy: float,
    tier: str,
    medal_num: str,
    medal_sub: str,
    accent: colors.Color,
    accent_light: colors.Color,
    accent_dark: colors.Color,
) -> None:
    """Draw a golden/silver/bronze bow & medal for winners, or a shield rosette for participants."""
    c.saveState()

    if tier == "participant":
        # Clean ribbon shield rosette (no dashed circle)
        for sign in (-1, 1):
            tail = c.beginPath()
            tail.moveTo(cx + sign * 5, cy - 12)
            tail.lineTo(cx + sign * 16, cy - 42)
            tail.lineTo(cx + sign * 7, cy - 36)
            tail.lineTo(cx + sign * 1, cy - 44)
            tail.lineTo(cx, cy - 16)
            tail.close()
            c.setFillColor(accent_dark)
            c.drawPath(tail, stroke=0, fill=1)

        shield = c.beginPath()
        shield.moveTo(cx, cy + 28)
        shield.lineTo(cx + 25, cy + 16)
        shield.lineTo(cx + 25, cy - 2)
        shield.curveTo(cx + 25, cy - 17, cx + 10, cy - 25, cx, cy - 30)
        shield.curveTo(cx - 10, cy - 25, cx - 25, cy - 17, cx - 25, cy - 2)
        shield.lineTo(cx - 25, cy + 16)
        shield.close()
        c.setFillColor(accent)
        c.setStrokeColor(accent_light)
        c.setLineWidth(1.8)
        c.drawPath(shield, stroke=1, fill=1)

        c.setFillColor(colors.white)
        c.setFont("Helvetica-Bold", 7.2)
        c.drawCentredString(cx, cy + 3, medal_num)
        c.setFont("Helvetica", 5.6)
        c.drawCentredString(cx, cy - 8, medal_sub)
        c.restoreState()
        return

    # 1. Hanging ribbon tails below medal
    c.setFillColor(accent_dark)
    for sign in (-1, 1):
        tail = c.beginPath()
        tail.moveTo(cx + sign * 5, cy - 16)
        tail.lineTo(cx + sign * 16, cy - 48)
        tail.lineTo(cx + sign * 7, cy - 42)
        tail.lineTo(cx - sign * 2, cy - 50)
        tail.lineTo(cx, cy - 20)
        tail.close()
        c.drawPath(tail, stroke=0, fill=1)

    # 2. Golden / Metallic Bow on top of the medal
    bow_y = cy + 28
    c.setStrokeColor(accent_dark)
    c.setLineWidth(1.0)
    for sign in (-1, 1):
        loop = c.beginPath()
        loop.moveTo(cx, bow_y)
        loop.curveTo(
            cx + sign * 18, bow_y + 18,
            cx + sign * 28, bow_y + 6,
            cx + sign * 22, bow_y - 4,
        )
        loop.curveTo(
            cx + sign * 15, bow_y - 8,
            cx + sign * 5, bow_y - 3,
            cx, bow_y,
        )
        loop.close()
        c.setFillColor(accent_light)
        c.drawPath(loop, stroke=1, fill=1)

        # Inner bow fold shadow
        fold = c.beginPath()
        fold.moveTo(cx + sign * 3, bow_y)
        fold.curveTo(cx + sign * 12, bow_y + 7, cx + sign * 19, bow_y + 2, cx + sign * 15, bow_y - 2)
        fold.close()
        c.setFillColor(accent)
        c.drawPath(fold, stroke=0, fill=1)

    # Center knot of bow
    c.setFillColor(accent)
    c.setStrokeColor(accent_dark)
    c.roundRect(cx - 5, bow_y - 5, 10, 10, 3, stroke=1, fill=1)

    # 3. Medal Disc (outer rim + inner gleaming disc)
    medal_y = cy - 2
    c.setFillColor(accent)
    c.setStrokeColor(accent_dark)
    c.setLineWidth(1.6)
    c.circle(cx, medal_y, 26, stroke=1, fill=1)

    c.setFillColor(accent_light)
    c.setStrokeColor(accent_dark)
    c.setLineWidth(0.9)
    c.circle(cx, medal_y, 21, stroke=1, fill=1)

    # Tiny top star inside medal
    c.setFillColor(accent_dark)
    c.circle(cx, medal_y + 14.5, 1.8, stroke=0, fill=1)

    c.setFillColor(accent_dark)
    c.setFont("Helvetica-Bold", 12)
    c.drawCentredString(cx, medal_y - 1, medal_num)
    c.setFont("Helvetica-Bold", 5.8)
    c.drawCentredString(cx, medal_y - 11, medal_sub)
    c.restoreState()


def draw_qr_code(c: canvas.Canvas, url: str, x: float, y: float, size: float) -> None:
    """Render a crisp vector QR code at (x, y) with given square size."""
    widget = qr.QrCodeWidget(url)
    bounds = widget.getBounds()
    w = bounds[2] - bounds[0]
    h = bounds[3] - bounds[1]
    d = Drawing(size, size, transform=[size / w, 0, 0, size / h, 0, 0])
    d.add(widget)
    renderPDF.draw(d, c, x, y)


def draw_certificate_page(
    c: canvas.Canvas,
    institution: dict[str, Any],
    event: dict[str, Any],
    record: dict[str, Any],
) -> None:
    """Draw a single A4 landscape certificate onto the provided ReportLab canvas."""
    tier = record["tier"]
    tier_cfg = TIER_STYLES.get(tier, TIER_STYLES["participant"])

    college = institution["college"]
    club = institution["club"]
    event_accent_hex = event.get("accent_color", "#0F4C5C")
    tier_accent_hex = tier_cfg["accent"] or event_accent_hex

    navy = colors.HexColor("#1E3A5F")
    ink = colors.HexColor("#111827")
    muted = colors.HexColor("#4B5563")
    light_line = colors.HexColor("#CBD5E1")
    paper = colors.HexColor("#FDFCF9")
    accent = hex_color(tier_accent_hex)
    accent_light = hex_color(tier_cfg["accent_light"], "#F7E2A3")
    accent_dark = hex_color(tier_cfg["accent_dark"], "#8A5E08")
    event_accent = hex_color(event_accent_hex)

    # 1. Paper Background & Institutional Border
    c.saveState()
    c.setFillColor(paper)
    c.rect(0, 0, PAGE_W, PAGE_H, stroke=0, fill=1)

    margin = 24
    c.setStrokeColor(navy)
    c.setLineWidth(2.4)
    c.rect(margin, margin, PAGE_W - 2 * margin, PAGE_H - 2 * margin, stroke=1, fill=0)

    inner = margin + 7
    c.setStrokeColor(accent)
    c.setLineWidth(0.9)
    c.rect(inner, inner, PAGE_W - 2 * inner, PAGE_H - 2 * inner, stroke=1, fill=0)

    # Subtle cyber corner brackets
    bracket = 22
    c.setStrokeColor(navy)
    c.setLineWidth(2.2)
    corners = [
        (inner + 8, PAGE_H - inner - 8, 1, -1),
        (PAGE_W - inner - 8, PAGE_H - inner - 8, -1, -1),
        (inner + 8, inner + 8, 1, 1),
        (PAGE_W - inner - 8, inner + 8, -1, 1),
    ]
    for bx, by, dx, dy in corners:
        c.line(bx, by, bx + dx * bracket, by)
        c.line(bx, by, bx, by + dy * bracket)
        c.setFillColor(accent)
        c.circle(bx + dx * bracket, by, 1.8, stroke=0, fill=1)
        c.circle(bx, by + dy * bracket, 1.8, stroke=0, fill=1)

    # 2. PRIMARY INSTITUTION HEADER (College Main)
    top_y = PAGE_H - 66
    crest_size = 54
    left_crest_x = 58
    right_crest_x = PAGE_W - 58 - crest_size

    if not try_draw_raster_image(c, college.get("logo", ""), left_crest_x, top_y - 34, crest_size):
        draw_college_crest_vector(c, left_crest_x + crest_size / 2, top_y - 7, crest_size / 2)

    if not try_draw_raster_image(c, club.get("logo", ""), right_crest_x, top_y - 34, crest_size):
        draw_abedhya_shield_vector(
            c, right_crest_x + crest_size / 2, top_y - 7, crest_size / 2, event_accent
        )

    center_x = PAGE_W / 2
    college_name = college.get("name", "College Name").upper()
    col_font_size = fit_font_size(college_name, "Times-Bold", 19.5, 13.0, PAGE_W - 260)
    c.setFillColor(navy)
    c.setFont("Times-Bold", col_font_size)
    c.drawCentredString(center_x, top_y, college_name)

    c.setFillColor(muted)
    c.setFont("Helvetica", 8.5)
    c.drawCentredString(center_x, top_y - 16, college.get("subtitle", ""))

    c.setFillColor(ink)
    c.setFont("Helvetica-Bold", 9.5)
    c.drawCentredString(center_x, top_y - 30, college.get("department", ""))

    # 3. SECONDARY ORGANIZING UNIT (Abedhya Cybersecurity Club)
    club_y = top_y - 52
    c.setStrokeColor(light_line)
    c.setLineWidth(0.7)
    c.line(150, club_y + 6, PAGE_W - 150, club_y + 6)

    club_pill_text = f"ORGANIZED BY  {club.get('full_title', 'ABEDHYA — THE CYBERSECURITY CLUB').upper()}"
    pill_w = min(stringWidth(club_pill_text, "Helvetica-Bold", 8.5) + 28, PAGE_W - 200)
    c.setFillColor(hex_color("#F1F5F9"))
    c.setStrokeColor(event_accent)
    c.setLineWidth(0.8)
    c.roundRect(center_x - pill_w / 2, club_y - 10, pill_w, 18, 9, stroke=1, fill=1)

    c.setFillColor(event_accent)
    c.setFont("Helvetica-Bold", 8.2)
    c.drawCentredString(center_x, club_y - 4, club_pill_text)

    # 4. CERTIFICATE TITLE & RANK SEAL
    title_y = club_y - 44
    c.setFillColor(ink)
    c.setFont("Times-Bold", 25)
    c.drawCentredString(center_x, title_y, tier_cfg["heading"])

    # Accent underline under title
    c.setStrokeColor(accent)
    c.setLineWidth(2.0)
    c.line(center_x - 85, title_y - 9, center_x + 85, title_y - 9)

    # Rank / Tier Medal with bow on top-right
    draw_rank_medal(
        c,
        PAGE_W - 96,
        title_y - 6,
        tier,
        tier_cfg["medal_num"],
        tier_cfg["medal_sub"],
        accent,
        accent_light,
        accent_dark,
    )

    # 5. RECIPIENT NAME & CITATION
    c.setFillColor(muted)
    c.setFont("Helvetica", 9.5)
    c.drawCentredString(center_x, title_y - 34, "THIS CERTIFICATE IS PROUDLY PRESENTED TO")

    recipient_name = record["name"]
    name_y = title_y - 68
    name_size = fit_font_size(recipient_name, "Times-Bold", 28, 17, PAGE_W - 230)
    c.setFillColor(navy)
    c.setFont("Times-Bold", name_size)
    c.drawCentredString(center_x, name_y, recipient_name)

    # Subtle rule under recipient name
    name_w = min(max(stringWidth(recipient_name, "Times-Bold", name_size) + 44, 240), PAGE_W - 220)
    c.setStrokeColor(light_line)
    c.setLineWidth(0.9)
    c.line(center_x - name_w / 2, name_y - 9, center_x + name_w / 2, name_y - 9)

    # Optional team / track / affiliation line
    meta_parts = []
    if record.get("team_name"):
        meta_parts.append(f"Team: {record['team_name']}")
    if record.get("track"):
        meta_parts.append(f"Track: {record['track']}")
    if record.get("affiliation"):
        meta_parts.append(record["affiliation"])

    cursor_y = name_y - 26
    if meta_parts:
        c.setFillColor(event_accent)
        c.setFont("Helvetica-Bold", 9.5)
        c.drawCentredString(center_x, cursor_y, "   •   ".join(meta_parts))
        cursor_y -= 20

    # Citation paragraph
    template = (
        event.get("participant_citation")
        if tier == "participant"
        else event.get("winner_citation")
    ) or (
        "for actively participating in {event_name} ({event_type}) held on {date}."
        if tier == "participant"
        else "for securing {rank_label} in {event_name} ({event_type}) held on {date}."
    )
    citation_text = template.format(
        event_name=event.get("event_name", "Cybersecurity Event"),
        event_type=event.get("event_type", "Event"),
        date=event.get("date", ""),
        venue=event.get("venue", ""),
        rank_label=tier_cfg["rank_label"],
        club_name=club.get("full_title", "Abedhya Cybersecurity Club"),
        college_name=college.get("name", "College"),
    )

    lines = wrap_text(citation_text, "Helvetica", 11.2, PAGE_W - 230)
    c.setFillColor(ink)
    c.setFont("Helvetica", 11.2)
    for idx, line in enumerate(lines[:3]):
        c.drawCentredString(center_x, cursor_y - idx * 16, line)

    event_meta = f"Event: {event.get('event_name', '')}   |   Date: {event.get('date', '')}"
    if event.get("venue"):
        event_meta += f"   |   Venue: {event['venue']}"
    c.setFillColor(muted)
    c.setFont("Helvetica", 8.5)
    c.drawCentredString(center_x, cursor_y - len(lines[:3]) * 16 - 8, event_meta)

    # 6. FOOTER: SIGNATORIES (LEFT/CENTER) & QR VERIFICATION BLOCK (RIGHT)
    footer_y = 66
    signatories = institution.get("signatories", [])[:3]
    sig_area_left = 56
    sig_area_width = PAGE_W - 260
    slot_w = sig_area_width / max(len(signatories), 1)

    for idx, sig in enumerate(signatories):
        sx = sig_area_left + slot_w * idx + slot_w / 2
        try_draw_raster_image(c, sig.get("signature_image", ""), sx - 32, footer_y + 24, 64)
        c.setStrokeColor(muted)
        c.setLineWidth(0.8)
        c.line(sx - 64, footer_y + 22, sx + 64, footer_y + 22)
        c.setFillColor(ink)
        c.setFont("Helvetica-Bold", 9.2)
        c.drawCentredString(sx, footer_y + 10, sig.get("name", ""))
        c.setFillColor(muted)
        c.setFont("Helvetica", 7.8)
        c.drawCentredString(sx, footer_y - 1, sig.get("role", ""))

    # Verification QR on bottom right with Participant ID centered directly above it
    qr_size = 56
    qr_x = PAGE_W - margin - 28 - qr_size
    qr_y = footer_y - 10
    draw_qr_code(c, record["verify_url"], qr_x, qr_y, qr_size)

    c.setFillColor(ink)
    c.setFont("Courier-Bold", 7.2)
    c.drawCentredString(qr_x + qr_size / 2, qr_y + qr_size + 5, f"ID: {record['cert_id']}")

    c.restoreState()


def load_json(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as fh:
        return json.load(fh)


def update_registry(new_records: list[dict[str, Any]], registry_path: Path = REGISTRY_PATH) -> None:
    """Merge generated certificate records into web/data/certificates.json."""
    registry_path.parent.mkdir(parents=True, exist_ok=True)
    existing: dict[str, Any] = {"certificates": {}}
    if registry_path.exists():
        try:
            existing = load_json(registry_path)
        except Exception:
            existing = {"certificates": {}}

    certs_map = existing.setdefault("certificates", {})
    for rec in new_records:
        certs_map[rec["cert_id"]] = {
            "cert_id": rec["cert_id"],
            "name": rec["name"],
            "team_name": rec["team_name"],
            "track": rec["track"],
            "affiliation": rec["affiliation"],
            "tier": rec["tier"],
            "rank_label": TIER_STYLES[rec["tier"]]["rank_label"],
            "event_id": rec["event_id"],
            "event_name": rec["event_name"],
            "event_type": rec["event_type"],
            "event_date": rec["event_date"],
            "college_name": rec["college_name"],
            "club_name": rec["club_name"],
            "signature": rec["signature"],
            "issued_at": rec["issued_at"],
        }

    existing["updated_at"] = datetime.now(timezone.utc).isoformat()
    with registry_path.open("w", encoding="utf-8") as fh:
        json.dump(existing, fh, indent=2)


def generate_event(
    event_dir: Path,
    config_path: Path = DEFAULT_CONFIG_PATH,
    output_root: Path = ROOT_DIR / "output",
) -> dict[str, Any]:
    """Generate individual PDFs, combined PDF, manifest CSV, and update verify JSON."""
    institution = load_json(config_path)
    event = load_json(event_dir / "event.json")
    csv_path = event_dir / "recipients.csv"

    event_slug = event_dir.name
    event_out = output_root / event_slug
    event_out.mkdir(parents=True, exist_ok=True)

    verify_base = institution.get("verification", {}).get("base_url", "").rstrip("/")
    hmac_secret = institution.get("verification", {}).get("hmac_secret", "ABEDHYA-DEFAULT")
    event_id = event.get("event_id", event_slug.upper())
    issued_at = datetime.now(timezone.utc).isoformat()

    records: list[dict[str, Any]] = []
    with csv_path.open("r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for idx, row in enumerate(reader, start=1):
            name = (row.get("name") or "").strip()
            if not name:
                continue
            tier = normalize_tier(row.get("tier", "participant"))
            manual_id = (row.get("cert_id") or row.get("id") or "").strip()
            cert_id = manual_id or f"{event_id}-{idx:04d}"
            sig = compute_signature(hmac_secret, cert_id, name, event_id, tier)
            sep = "&" if "?" in verify_base else "?"
            verify_url = f"{verify_base}{sep}id={cert_id}" if verify_base else cert_id

            records.append(
                {
                    "cert_id": cert_id,
                    "name": name,
                    "email": (row.get("email") or "").strip(),
                    "team_name": (row.get("team_name") or "").strip(),
                    "tier": tier,
                    "track": (row.get("track") or "").strip(),
                    "affiliation": (row.get("affiliation") or "").strip(),
                    "event_id": event_id,
                    "event_name": event.get("event_name", ""),
                    "event_type": event.get("event_type", ""),
                    "event_date": event.get("date", ""),
                    "college_name": institution["college"]["name"],
                    "club_name": institution["club"]["full_title"],
                    "signature": sig,
                    "verify_url": verify_url,
                    "issued_at": issued_at,
                }
            )

    if not records:
        raise ValueError(f"No valid recipient rows found in {csv_path}")

    combined_pdf_path = event_out / f"{event_slug}_ALL.pdf"
    combined_canvas = canvas.Canvas(str(combined_pdf_path), pagesize=landscape(A4))
    combined_canvas.setTitle(f"{event.get('event_name', event_slug)} Certificates")

    for rec in records:
        tier_tag = rec["tier"].replace("_", "-")
        filename = f"{rec['cert_id']}_{slugify(rec['name'])}_{tier_tag}.pdf"
        single_path = event_out / filename
        rec["pdf_file"] = str(single_path)

        single_canvas = canvas.Canvas(str(single_path), pagesize=landscape(A4))
        single_canvas.setTitle(f"{rec['name']} — {event.get('event_name', '')}")
        draw_certificate_page(single_canvas, institution, event, rec)
        single_canvas.save()

        draw_certificate_page(combined_canvas, institution, event, rec)
        combined_canvas.showPage()

    combined_canvas.save()

    # Write distribution manifest CSV for emailing
    manifest_path = event_out / "manifest.csv"
    with manifest_path.open("w", encoding="utf-8", newline="") as fh:
        writer = csv.DictWriter(
            fh,
            fieldnames=[
                "cert_id",
                "name",
                "email",
                "tier",
                "team_name",
                "signature",
                "verify_url",
                "pdf_file",
            ],
        )
        writer.writeheader()
        for rec in records:
            writer.writerow({k: rec[k] for k in writer.fieldnames})

    update_registry(records)

    return {
        "event_slug": event_slug,
        "count": len(records),
        "output_dir": str(event_out),
        "combined_pdf": str(combined_pdf_path),
        "manifest": str(manifest_path),
        "registry": str(REGISTRY_PATH),
    }


def scaffold_event(slug: str, name: str, event_type: str, date: str, venue: str, accent: str) -> Path:
    """Create a new event directory with template event.json and recipients.csv."""
    clean_slug = slugify(slug)
    event_dir = ROOT_DIR / "events" / clean_slug
    event_dir.mkdir(parents=True, exist_ok=True)

    event_id = "ABH-" + re.sub(r"[^A-Z0-9]", "", clean_slug.upper())[:8]
    event_json = {
        "event_id": event_id,
        "event_name": name,
        "event_type": event_type,
        "date": date,
        "venue": venue,
        "accent_color": accent,
        "participant_citation": "for actively participating in {event_name} ({event_type}) held on {date}, organized by {club_name} under {college_name}.",
        "winner_citation": "for securing {rank_label} in {event_name} ({event_type}) held on {date}, organized by {club_name} under {college_name}.",
    }
    with (event_dir / "event.json").open("w", encoding="utf-8") as fh:
        json.dump(event_json, fh, indent=2)

    csv_file = event_dir / "recipients.csv"
    if not csv_file.exists():
        csv_file.write_text(
            "name,email,team_name,tier,track,affiliation\n"
            "Winner One,winner1@example.edu,AlphaSec,winner_1,Overall,B.Tech CSE\n"
            "Winner Two,winner2@example.edu,BetaByte,winner_2,Overall,B.Tech IT\n"
            "Winner Three,winner3@example.edu,GammaRoot,winner_3,Overall,B.Tech Cyber Security\n"
            "Sample Participant,student@example.edu,,participant,General,B.Tech CSE\n",
            encoding="utf-8",
        )
    return event_dir


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Abedhya Cybersecurity Club — Multi-Event Certificate Generator"
    )
    sub = parser.add_subparsers(dest="command", required=True)

    gen_p = sub.add_parser("generate", help="Generate PDFs & update verification registry")
    gen_p.add_argument("event_dir", help="Path to event folder (e.g. events/abedhya-ctf-2026)")
    gen_p.add_argument("--config", default=str(DEFAULT_CONFIG_PATH), help="Path to institution.json")

    new_p = sub.add_parser("new-event", help="Scaffold a new event folder")
    new_p.add_argument("slug", help="Folder slug, e.g. cyberhack-2026")
    new_p.add_argument("--name", required=True, help="Display name of the event")
    new_p.add_argument("--type", default="Hackathon", help="Event type (Hackathon, Capture The Flag, Workshop)")
    new_p.add_argument("--date", default="2026", help="Event date text")
    new_p.add_argument("--venue", default="College Campus", help="Event venue")
    new_p.add_argument("--accent", default="#0F4C5C", help="Hex accent color")

    args = parser.parse_args()

    if args.command == "new-event":
        created = scaffold_event(args.slug, args.name, args.type, args.date, args.venue, args.accent)
        print(f"Created event scaffold at: {created}")
        print(f"Edit {created / 'recipients.csv'} and run: python3 generate.py generate {created}")
        return 0

    if args.command == "generate":
        target = Path(args.event_dir)
        if not target.is_absolute():
            target = ROOT_DIR / target
        summary = generate_event(target, Path(args.config))
        print(json.dumps(summary, indent=2))
        return 0

    return 1


if __name__ == "__main__":
    sys.exit(main())

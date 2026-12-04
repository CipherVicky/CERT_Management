const STORAGE_KEY = "abedhya_studio_state_v1";
const REGISTRY_KEY = "abedhya_issued_registry_v1";

const TIER_MAP = {
  winner_1: {
    heading: "CERTIFICATE OF MERIT",
    medalNum: "1ST",
    medalSub: "WINNER",
    rankLabel: "1st Place",
    accent: "#C28B1A",
    light: "#F7E2A3",
    dark: "#8A5E08",
    label: "1st Place",
  },
  winner_2: {
    heading: "CERTIFICATE OF MERIT",
    medalNum: "2ND",
    medalSub: "RUNNER-UP",
    rankLabel: "2nd Place",
    accent: "#64748B",
    light: "#E2E8F0",
    dark: "#334155",
    label: "2nd Place",
  },
  winner_3: {
    heading: "CERTIFICATE OF MERIT",
    medalNum: "3RD",
    medalSub: "RUNNER-UP",
    rankLabel: "3rd Place",
    accent: "#A65E2E",
    light: "#F3D3B8",
    dark: "#6E3A16",
    label: "3rd Place",
  },
  participant: {
    heading: "CERTIFICATE OF PARTICIPATION",
    medalNum: "VERIFIED",
    medalSub: "PARTICIPANT",
    rankLabel: "Participant",
    accent: "",
    light: "#CCE3E6",
    dark: "#09333E",
    label: "Participant",
  },
};

const state = {
  institution: null,
  events: [],
  activeEventIndex: 0,
  activeRecipientIndex: 0,
};

const $ = (id) => document.getElementById(id);

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showBanner(html, type = "success") {
  const el = $("status-banner");
  el.className = `status-banner ${type}`;
  el.innerHTML = html;
  el.style.display = "flex";
}

function saveStateLocal() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}

function assetUrl(path) {
  if (!path) return "";
  if (path.startsWith("http") || path.startsWith("data:") || path.startsWith("assets/")) return path;
  if (path.startsWith("/assets/uploads/")) return `assets/${path.split("/").pop()}`;
  if (path.startsWith("assets/uploads/")) return `assets/${path.split("/").pop()}`;
  if (path.startsWith("/")) return path.slice(1);
  return path;
}

function currentEventObj() {
  return state.events[state.activeEventIndex] || {
    slug: "new-event",
    event: {
      event_id: "ABH-NEW26",
      event_name: "Abedhya Cybersecurity Event",
      event_type: "Hackathon",
      date: "2026",
      venue: "Main Auditorium",
      accent_color: "#0F4C5C",
    },
    recipients: [],
  };
}

const DEFAULT_COLLEGE_NAME = "VISAKHA INSTITUTE OF ENGINEERING & TECHNOLOGY";
const DEFAULT_CLUB_NAME = "Abedhya — The Cybersecurity Club";
const TIER_CODE = { winner_1: 1, winner_2: 2, winner_3: 3, participant: 0 };

function encodeBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function resolveVerifyUrl(certId, rec, ev, inst) {
  let base = (inst?.verification?.base_url || "/verify.html").trim();
  if (base.includes("example.edu")) base = "/verify.html";
  const origin = window.location.origin && window.location.origin !== "null" ? window.location.origin : "";
  let fullBase = base;
  if (base.startsWith("/")) {
    fullBase = `${origin}${base}`;
  } else if (!base.startsWith("http")) {
    fullBase = `${origin}/${base}`;
  }
  const college = inst?.college?.name || "";
  const club = inst?.club?.full_title || "";
  const arr = [
    rec.name || "",
    TIER_CODE[rec.tier] ?? 0,
    ev.event_name || "",
    ev.event_type || "",
    ev.date || "",
    ev.venue || "",
    rec.team_name || "",
    rec.track || "",
    rec.affiliation || "",
  ];
  if (college !== DEFAULT_COLLEGE_NAME || club !== DEFAULT_CLUB_NAME) {
    arr.push(college, club);
  }
  const sep = fullBase.includes("?") ? "&" : "?";
  return `${fullBase}${sep}id=${encodeURIComponent(certId)}&d=${encodeBase64Url(JSON.stringify(arr))}`;
}

function buildMedalSvg(tier, tierCfg, eventAccent) {
  const accent = tierCfg.accent || eventAccent;
  const light = tierCfg.light;
  const dark = tierCfg.dark;

  if (tier === "participant") {
    return `
      <svg viewBox="0 0 90 120" xmlns="http://www.w3.org/2000/svg" aria-label="Participant Ribbon">
        <polygon points="36,68 22,112 34,104 42,114 45,74" fill="${dark}" />
        <polygon points="54,68 68,112 56,104 48,114 45,74" fill="${dark}" />
        <path d="M45 14 L77 28 V54 C77 71 60 81 45 87 C30 81 13 71 13 54 V28 Z"
              fill="${accent}" stroke="${light}" stroke-width="3" />
        <text x="45" y="49" text-anchor="middle" fill="#FFFFFF" font-family="system-ui, sans-serif" font-size="11" font-weight="700">${tierCfg.medalNum}</text>
        <text x="45" y="62" text-anchor="middle" fill="${light}" font-family="system-ui, sans-serif" font-size="8" font-weight="600">${tierCfg.medalSub}</text>
      </svg>
    `;
  }

  // Build a 16-point scalloped starburst medal seal (classic embossed award medal, no bow)
  const points = [];
  const cx = 45;
  const cy = 44;
  const spikes = 16;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 35 : 30.5;
    const angle = (Math.PI * i) / spikes - Math.PI / 2;
    points.push(`${(cx + r * Math.cos(angle)).toFixed(1)},${(cy + r * Math.sin(angle)).toFixed(1)}`);
  }

  return `
    <svg viewBox="0 0 90 120" xmlns="http://www.w3.org/2000/svg" aria-label="${tierCfg.rankLabel} Medal">
      <!-- Hanging ribbon tails -->
      <polygon points="35,66 19,116 32,107 41,118 45,76" fill="${dark}" />
      <polygon points="55,66 71,116 58,107 49,118 45,76" fill="${dark}" />
      <polygon points="37,68 25,112 33,106 40,114 44,76" fill="${accent}" opacity="0.65" />
      <polygon points="53,68 65,112 57,106 50,114 46,76" fill="${accent}" opacity="0.65" />
      <!-- Scalloped medal seal -->
      <polygon points="${points.join(" ")}" fill="${accent}" stroke="${dark}" stroke-width="1.6" stroke-linejoin="round" />
      <circle cx="${cx}" cy="${cy}" r="25" fill="${light}" stroke="${dark}" stroke-width="1.2" />
      <circle cx="${cx}" cy="${cy}" r="21" fill="none" stroke="${accent}" stroke-width="1" />
      <!-- Crown star -->
      <polygon points="45,25 46.8,29.2 51.4,29.5 47.9,32.5 49,37 45,34.5 41,37 42.1,32.5 38.6,29.5 43.2,29.2" fill="${dark}" />
      <text x="${cx}" y="51" text-anchor="middle" fill="${dark}" font-family="Georgia, serif" font-size="16" font-weight="800">${tierCfg.medalNum}</text>
      <text x="${cx}" y="62" text-anchor="middle" fill="${dark}" font-family="system-ui, sans-serif" font-size="6.8" font-weight="700" letter-spacing="0.4">${tierCfg.medalSub}</text>
    </svg>
  `;
}

function renderQrSvg(url) {
  if (typeof window.qrcode !== "function") {
    return `<div style="font-size:9px;padding:8px;">QR</div>`;
  }
  const qr = window.qrcode(0, "L");
  qr.addData(url);
  qr.make();
  const count = qr.getModuleCount();
  const scale = 5;
  const margin = 4;
  const size = (count + margin * 2) * scale;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = "#000000";
  for (let r = 0; r < count; r++) {
    for (let c = 0; c < count; c++) {
      if (qr.isDark(r, c)) {
        ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
      }
    }
  }
  return `<img src="${canvas.toDataURL("image/png")}" alt="Certificate QR" style="width:100%;height:100%;display:block;image-rendering:pixelated;">`;
}

function ensureWatermarkConfig() {
  if (!state.institution.watermark) {
    state.institution.watermark = { mode: "club", custom_image: "", opacity: 0.07 };
  }
  return state.institution.watermark;
}

function populateInstitutionInputs() {
  const inst = state.institution;
  const wm = ensureWatermarkConfig();
  $("college-name").value = inst.college.name || "";
  $("college-subtitle").value = inst.college.subtitle || "";
  $("college-dept").value = inst.college.department || "";
  $("club-title").value = inst.club.full_title || "";
  $("verify-url").value = inst.verification.base_url || "/verify.html";
  $("wm-mode").value = wm.mode || "club";
  const pct = Math.round((wm.opacity ?? 0.07) * 100);
  $("wm-opacity").value = String(pct);
  $("wm-opacity-val").textContent = `${pct}%`;
  $("wm-custom-wrap").style.display = wm.mode === "custom" ? "block" : "none";

  const sigWrap = $("signatories-editor");
  sigWrap.innerHTML = "";
  (inst.signatories || []).slice(0, 3).forEach((sig, idx) => {
    const block = document.createElement("div");
    block.className = "field";
    block.innerHTML = `
      <div class="grid-2">
        <input type="text" data-sig-name="${idx}" value="${escapeHtml(sig.name || "")}" placeholder="Name">
        <input type="text" data-sig-role="${idx}" value="${escapeHtml(sig.role || "")}" placeholder="Role">
      </div>
      <div class="file-row" style="margin-top:4px;">
        <span>Signature PNG:</span>
        <input type="file" data-sig-file="${idx}" accept="image/png,image/jpeg">
      </div>
    `;
    sigWrap.appendChild(block);
  });

  sigWrap.querySelectorAll("input[data-sig-name]").forEach((inp) => {
    inp.addEventListener("input", () => {
      state.institution.signatories[Number(inp.dataset.sigName)].name = inp.value;
      saveStateLocal();
      renderPreview();
    });
  });
  sigWrap.querySelectorAll("input[data-sig-role]").forEach((inp) => {
    inp.addEventListener("input", () => {
      state.institution.signatories[Number(inp.dataset.sigRole)].role = inp.value;
      saveStateLocal();
      renderPreview();
    });
  });
  sigWrap.querySelectorAll("input[data-sig-file]").forEach((inp) => {
    inp.addEventListener("change", async () => {
      const file = inp.files[0];
      if (!file) return;
      const idx = Number(inp.dataset.sigFile);
      const dataUrl = await readResizedDataUrl(file, 600);
      state.institution.signatories[idx].signature_image = dataUrl;
      saveStateLocal();
      renderPreview();
    });
  });
}

function populateEventSelect() {
  const sel = $("event-select");
  sel.innerHTML = "";
  state.events.forEach((item, idx) => {
    const opt = document.createElement("option");
    opt.value = String(idx);
    opt.textContent = `${item.event.event_name} (${item.slug})`;
    sel.appendChild(opt);
  });
  sel.value = String(state.activeEventIndex);
}

function populateEventInputs() {
  const item = currentEventObj();
  $("event-slug").value = item.slug || "";
  $("event-id").value = item.event.event_id || "";
  $("event-name").value = item.event.event_name || "";
  $("event-type").value = item.event.event_type || "Hackathon";
  $("event-accent").value = item.event.accent_color || "#0F4C5C";
  $("event-date").value = item.event.date || "";
  $("event-venue").value = item.event.venue || "";
}

function renderRecipientsTable() {
  const item = currentEventObj();
  const tbody = $("recipients-tbody");
  tbody.innerHTML = "";
  item.recipients.forEach((rec, idx) => {
    const tr = document.createElement("tr");
    if (idx === state.activeRecipientIndex) tr.className = "active-row";
    const tierInfo = TIER_MAP[rec.tier] || TIER_MAP.participant;
    tr.innerHTML = `
      <td class="mono">${idx + 1}</td>
      <td><strong>${escapeHtml(rec.name)}</strong></td>
      <td><span class="tier-pill tier-${rec.tier}">${tierInfo.label}</span></td>
      <td>${escapeHtml(rec.team_name || "—")}</td>
      <td>${escapeHtml(rec.track || "—")}</td>
      <td>${escapeHtml(rec.affiliation || "—")}</td>
      <td>${escapeHtml(rec.email || "—")}</td>
      <td><button class="btn btn-sm" data-del="${idx}" type="button">Remove</button></td>
    `;
    tr.addEventListener("click", (e) => {
      if (e.target.dataset.del !== undefined) return;
      state.activeRecipientIndex = idx;
      saveStateLocal();
      renderRecipientsTable();
      renderPreview();
    });
    tr.querySelector("[data-del]").addEventListener("click", () => {
      item.recipients.splice(idx, 1);
      if (state.activeRecipientIndex >= item.recipients.length) {
        state.activeRecipientIndex = Math.max(0, item.recipients.length - 1);
      }
      saveStateLocal();
      renderRecipientsTable();
      renderPreview();
    });
    tbody.appendChild(tr);
  });
}

function renderCertificateForIndex(recipientIndex) {
  const inst = state.institution;
  const item = currentEventObj();
  const ev = item.event;
  const rec = item.recipients[recipientIndex] || {
    name: "Sample Student Name",
    team_name: "FlipperAlpha",
    tier: "winner_1",
    track: "Cyber Hackathon",
    affiliation: "CSE-CS 3rd Year",
  };

  const tierCfg = TIER_MAP[rec.tier] || TIER_MAP.participant;
  const eventAccent = ev.accent_color || "#0F4C5C";
  const certAccent = tierCfg.accent || eventAccent;

  const sheet = $("cert-sheet");
  sheet.style.setProperty("--cert-accent", certAccent);
  sheet.style.setProperty("--event-accent", eventAccent);

  const wm = ensureWatermarkConfig();
  const wmWrap = $("prev-watermark");
  const wmImg = $("prev-watermark-img");
  let wmSrc = "";
  if (wm.mode === "club") wmSrc = assetUrl(inst.club.logo || "assets/abedhya-logo.png");
  else if (wm.mode === "college") wmSrc = assetUrl(inst.college.logo || "assets/college-logo.png");
  else if (wm.mode === "custom") wmSrc = assetUrl(wm.custom_image || inst.club.logo || "assets/abedhya-logo.png");

  if (wm.mode === "none" || !wmSrc) {
    wmWrap.style.display = "none";
  } else {
    wmWrap.style.display = "flex";
    wmImg.src = wmSrc;
    wmImg.style.setProperty("--wm-opacity", String(wm.opacity ?? 0.07));
  }

  $("prev-college-logo").src = assetUrl(inst.college.logo || "assets/college-logo.png");
  $("prev-club-logo").src = assetUrl(inst.club.logo || "assets/abedhya-logo.png");
  $("prev-college-name").textContent = inst.college.name || "";
  $("prev-college-sub").textContent = inst.college.subtitle || "";
  $("prev-college-dept").textContent = inst.college.department || "";
  $("prev-club-pill").textContent = `ORGANIZED BY ${(inst.club.full_title || "ABEDHYA").toUpperCase()}`;

  $("prev-medal").innerHTML = buildMedalSvg(rec.tier, tierCfg, eventAccent);
  $("prev-cert-title").textContent = tierCfg.heading;
  $("prev-recipient-name").textContent = rec.name;

  const metaParts = [];
  if (rec.team_name) metaParts.push(`Team: ${rec.team_name}`);
  if (rec.track) metaParts.push(`Track: ${rec.track}`);
  if (rec.affiliation) metaParts.push(rec.affiliation);
  $("prev-recipient-meta").textContent = metaParts.join("   •   ");

  const tpl =
    rec.tier === "participant"
      ? ev.participant_citation ||
        "for actively participating in {event_name} ({event_type}) held on {date}, organized by {club_name} under {college_name}."
      : ev.winner_citation ||
        "for securing {rank_label} in {event_name} ({event_type}) held on {date}, organized by {club_name} under {college_name}.";

  const citation = tpl
    .replaceAll("{event_name}", ev.event_name || "")
    .replaceAll("{event_type}", ev.event_type || "")
    .replaceAll("{date}", ev.date || "")
    .replaceAll("{venue}", ev.venue || "")
    .replaceAll("{rank_label}", tierCfg.rankLabel)
    .replaceAll("{club_name}", inst.club.full_title || "Abedhya Cybersecurity Club")
    .replaceAll("{college_name}", inst.college.name || "College");
  $("prev-citation").textContent = citation;

  let evLine = `Event: ${ev.event_name || ""}   |   Date: ${ev.date || ""}`;
  if (ev.venue) evLine += `   |   Venue: ${ev.venue}`;
  $("prev-event-line").textContent = evLine;

  const sigContainer = $("prev-signatures");
  sigContainer.innerHTML = "";
  (inst.signatories || []).slice(0, 3).forEach((sig) => {
    const slot = document.createElement("div");
    slot.className = "sig-slot";
    const imgHtml = sig.signature_image
      ? `<img src="${assetUrl(sig.signature_image)}" alt="signature">`
      : "";
    slot.innerHTML = `
      <div class="sig-img-box">${imgHtml}</div>
      <div class="sig-line">
        <div class="sig-name">${escapeHtml(sig.name || "")}</div>
        <div class="sig-role">${escapeHtml(sig.role || "")}</div>
      </div>
    `;
    sigContainer.appendChild(slot);
  });

  const idxNum = String(recipientIndex + 1).padStart(4, "0");
  const certId = `${ev.event_id || "ABH-EVT"}-${idxNum}`;
  $("prev-cert-id").textContent = `ID: ${certId}`;
  $("prev-qr").innerHTML = renderQrSvg(resolveVerifyUrl(certId, rec, ev, inst));
  return { certId, rec };
}

function renderPreview() {
  renderCertificateForIndex(state.activeRecipientIndex);
  syncRegistryLocal();
  updateStageScale();
}

function updateStageScale() {
  const stage = $("preview-stage");
  const box = $("cert-scale-box");
  if (!stage || !box) return;
  const available = stage.clientWidth;
  const scale = Math.min(1, Math.max(0.32, available / 842));
  box.style.transform = `scale(${scale})`;
  stage.style.height = `${Math.ceil(595 * scale)}px`;
}

async function readResizedDataUrl(file, maxDim = 512) {
  const rawUrl = await new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.readAsDataURL(file);
  });
  if (file.type === "image/svg+xml") return rawUrl;
  return await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * ratio);
      canvas.height = Math.round(img.height * ratio);
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve(rawUrl);
    img.src = rawUrl;
  });
}

function parseCsvText(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return [];
  const parseRow = (line) => {
    const out = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === "," && !inQuotes) {
        out.push(cur.trim());
        cur = "";
      } else cur += ch;
    }
    out.push(cur.trim());
    return out;
  };
  const headers = parseRow(lines[0]).map((h) => h.toLowerCase());
  return lines
    .slice(1)
    .map((line) => {
      const cols = parseRow(line);
      const obj = {};
      headers.forEach((h, i) => (obj[h] = cols[i] || ""));
      const rawTier = (obj.tier || "participant").toLowerCase();
      const tier = TIER_MAP[rawTier] ? rawTier : "participant";
      return {
        name: obj.name || "",
        email: obj.email || "",
        team_name: obj.team_name || obj.team || "",
        tier,
        track: obj.track || "",
        affiliation: obj.affiliation || obj.branch || "",
      };
    })
    .filter((r) => r.name);
}

function buildRegistryPayload() {
  const inst = state.institution;
  const item = currentEventObj();
  const ev = item.event;
  const now = new Date().toISOString();
  const map = {};
  item.recipients.forEach((rec, idx) => {
    const certId = `${ev.event_id || "ABH-EVT"}-${String(idx + 1).padStart(4, "0")}`;
    const tierCfg = TIER_MAP[rec.tier] || TIER_MAP.participant;
    map[certId] = {
      cert_id: certId,
      name: rec.name,
      team_name: rec.team_name || "",
      track: rec.track || "",
      affiliation: rec.affiliation || "",
      tier: rec.tier,
      rank_label: tierCfg.rankLabel,
      event_id: ev.event_id || "",
      event_name: ev.event_name || "",
      event_type: ev.event_type || "",
      event_date: ev.date || "",
      venue: ev.venue || "",
      college_name: inst.college.name || "",
      club_name: inst.club.full_title || "",
      issued_at: now,
    };
  });
  return map;
}

function syncRegistryLocal() {
  try {
    const prev = JSON.parse(localStorage.getItem(REGISTRY_KEY) || "{}");
    const merged = { ...prev, ...buildRegistryPayload() };
    localStorage.setItem(REGISTRY_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return buildRegistryPayload();
  }
}

async function captureSheetCanvas() {
  const sheet = $("cert-sheet");
  const box = $("cert-scale-box");
  const prevTransform = box.style.transform;
  box.style.transform = "scale(1)";
  await new Promise((r) => requestAnimationFrame(r));
  try {
    return await window.html2canvas(sheet, {
      scale: 3,
      useCORS: true,
      backgroundColor: "#fdfcf9",
      width: 842,
      height: 595,
    });
  } finally {
    box.style.transform = prevTransform;
  }
}

async function downloadSinglePdf() {
  const btn = $("btn-download-single");
  btn.disabled = true;
  try {
    const { certId, rec } = renderCertificateForIndex(state.activeRecipientIndex);
    const canvas = await captureSheetCanvas();
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 297, 210);
    const safeName = (rec.name || "certificate").toLowerCase().replace(/[^a-z0-9]+/g, "-");
    pdf.save(`${certId}_${safeName}.pdf`);
    syncRegistryLocal();
    showBanner(`Downloaded <strong>${escapeHtml(certId)}_${escapeHtml(safeName)}.pdf</strong> in A4 Landscape certificate ratio.`);
  } catch (err) {
    showBanner(`PDF export failed: ${escapeHtml(err.message)}`, "error");
  } finally {
    btn.disabled = false;
  }
}

async function generateAllPdfs() {
  const btn = $("btn-generate");
  btn.disabled = true;
  const item = currentEventObj();
  if (!item.recipients.length) {
    showBanner("Add at least one recipient before generating.", "error");
    btn.disabled = false;
    return;
  }

  const prevIdx = state.activeRecipientIndex;
  try {
    showBanner(`Rendering ${item.recipients.length} certificates in A4 Landscape ratio...`);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });

    for (let i = 0; i < item.recipients.length; i++) {
      renderCertificateForIndex(i);
      const canvas = await captureSheetCanvas();
      if (i > 0) pdf.addPage("a4", "landscape");
      pdf.addImage(canvas.toDataURL("image/png"), "PNG", 0, 0, 297, 210);
    }

    renderCertificateForIndex(prevIdx);
    const slug = (item.slug || "abedhya-event").toLowerCase().replace(/[^a-z0-9-]+/g, "-");
    pdf.save(`${slug}_ALL.pdf`);
    syncRegistryLocal();

    // Optional sync if running with local Python server.py
    try {
      await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          institution: state.institution,
          event_slug: item.slug,
          event: item.event,
          recipients: item.recipients,
        }),
      });
    } catch {
      // Running standalone on Vercel — browser download already succeeded
    }

    showBanner(
      `Generated <strong>${item.recipients.length}</strong> certificates into <strong>${escapeHtml(slug)}_ALL.pdf</strong> and synced Verification Portal.`
    );
  } catch (err) {
    renderCertificateForIndex(prevIdx);
    showBanner(`Generation error: ${escapeHtml(err.message)}`, "error");
  } finally {
    btn.disabled = false;
  }
}

function exportRegistryJson() {
  const merged = syncRegistryLocal();
  const payload = {
    certificates: merged,
    updated_at: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "certificates.json";
  a.click();
  URL.revokeObjectURL(a.href);
  showBanner("Exported <strong>certificates.json</strong>. Replace <code>web/data/certificates.json</code> to publish globally.");
}

function bindEvents() {
  const syncInst = (id, pathFn) => {
    $(id).addEventListener("input", () => {
      pathFn($(id).value);
      saveStateLocal();
      renderPreview();
    });
  };
  syncInst("college-name", (v) => (state.institution.college.name = v));
  syncInst("college-subtitle", (v) => (state.institution.college.subtitle = v));
  syncInst("college-dept", (v) => (state.institution.college.department = v));
  syncInst("club-title", (v) => (state.institution.club.full_title = v));
  syncInst("verify-url", (v) => (state.institution.verification.base_url = v));

  $("college-logo-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    state.institution.college.logo = await readResizedDataUrl(file, 512);
    saveStateLocal();
    renderPreview();
  });

  $("club-logo-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    state.institution.club.logo = await readResizedDataUrl(file, 512);
    saveStateLocal();
    renderPreview();
  });

  $("wm-mode").addEventListener("change", () => {
    const wm = ensureWatermarkConfig();
    wm.mode = $("wm-mode").value;
    $("wm-custom-wrap").style.display = wm.mode === "custom" ? "block" : "none";
    saveStateLocal();
    renderPreview();
  });

  $("wm-opacity").addEventListener("input", () => {
    const wm = ensureWatermarkConfig();
    const pct = Number($("wm-opacity").value);
    wm.opacity = pct / 100;
    $("wm-opacity-val").textContent = `${pct}%`;
    saveStateLocal();
    renderPreview();
  });

  $("wm-custom-file").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const wm = ensureWatermarkConfig();
    wm.custom_image = await readResizedDataUrl(file, 600);
    wm.mode = "custom";
    $("wm-mode").value = "custom";
    saveStateLocal();
    renderPreview();
  });

  $("event-select").addEventListener("change", () => {
    state.activeEventIndex = Number($("event-select").value);
    state.activeRecipientIndex = 0;
    saveStateLocal();
    populateEventInputs();
    renderRecipientsTable();
    renderPreview();
  });

  $("btn-new-event").addEventListener("click", () => {
    const idx = state.events.length + 1;
    state.events.push({
      slug: `abedhya-event-${idx}`,
      event: {
        event_id: `ABH-EV${idx}`,
        event_name: `Abedhya Hackathon ${idx}`,
        event_type: "Hackathon",
        date: "2026",
        venue: "Main Auditorium",
        accent_color: "#0F4C5C",
      },
      recipients: [
        { name: "Winner One", email: "", team_name: "AlphaSec", tier: "winner_1", track: "Overall", affiliation: "CSE-CS 3rd Year" },
        { name: "Winner Two", email: "", team_name: "BetaSec", tier: "winner_2", track: "Overall", affiliation: "CSE-CS 2nd Year" },
        { name: "Winner Three", email: "", team_name: "GammaSec", tier: "winner_3", track: "Overall", affiliation: "IT 3rd Year" },
        { name: "Sample Participant", email: "", team_name: "", tier: "participant", track: "General", affiliation: "CSE 2nd Year" },
      ],
    });
    state.activeEventIndex = state.events.length - 1;
    state.activeRecipientIndex = 0;
    saveStateLocal();
    populateEventSelect();
    populateEventInputs();
    renderRecipientsTable();
    renderPreview();
  });

  const syncEv = (id, key, isSlug = false) => {
    const handler = () => {
      const item = currentEventObj();
      if (isSlug) item.slug = $(id).value;
      else item.event[key] = $(id).value;
      saveStateLocal();
      renderPreview();
    };
    $(id).addEventListener("input", handler);
    $(id).addEventListener("change", handler);
  };
  syncEv("event-slug", "slug", true);
  syncEv("event-id", "event_id");
  syncEv("event-name", "event_name");
  syncEv("event-type", "event_type");
  syncEv("event-accent", "accent_color");
  syncEv("event-date", "date");
  syncEv("event-venue", "venue");

  $("btn-add-recipient").addEventListener("click", () => {
    const name = $("rec-name").value.trim();
    if (!name) return;
    const item = currentEventObj();
    item.recipients.push({
      name,
      email: $("rec-email").value.trim(),
      team_name: $("rec-team").value.trim(),
      tier: $("rec-tier").value,
      track: $("rec-track").value.trim(),
      affiliation: $("rec-affiliation").value.trim(),
    });
    $("rec-name").value = "";
    $("rec-email").value = "";
    $("rec-team").value = "";
    $("rec-track").value = "";
    $("rec-affiliation").value = "";
    state.activeRecipientIndex = item.recipients.length - 1;
    saveStateLocal();
    renderRecipientsTable();
    renderPreview();
  });

  $("csv-import").addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseCsvText(text);
    if (!parsed.length) {
      showBanner("No valid rows found in CSV. Expected header: name,email,team_name,tier,track,affiliation", "error");
      return;
    }
    currentEventObj().recipients = parsed;
    state.activeRecipientIndex = 0;
    saveStateLocal();
    renderRecipientsTable();
    renderPreview();
    showBanner(`Imported ${parsed.length} recipients from ${escapeHtml(file.name)}.`);
  });

  $("btn-reset").addEventListener("click", async () => {
    localStorage.removeItem(STORAGE_KEY);
    await loadDefaults();
    populateInstitutionInputs();
    populateEventSelect();
    populateEventInputs();
    renderRecipientsTable();
    renderPreview();
    showBanner("Restored default Visakha Institute & Abedhya configuration.");
  });

  $("btn-export-registry").addEventListener("click", exportRegistryJson);
  $("btn-print").addEventListener("click", () => window.print());
  $("btn-download-single").addEventListener("click", downloadSinglePdf);
  $("btn-generate").addEventListener("click", generateAllPdfs);
  window.addEventListener("resize", updateStageScale);
}

async function loadDefaults() {
  const resp = await fetch("data/defaults.json", { cache: "no-store" });
  const data = await resp.json();
  state.institution = data.institution;
  state.events = data.events || [];
  state.activeEventIndex = 0;
  state.activeRecipientIndex = 0;
  saveStateLocal();
}

async function init() {
  let loaded = false;
  try {
    const cached = localStorage.getItem(STORAGE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed && parsed.institution && Array.isArray(parsed.events)) {
        state.institution = parsed.institution;
        state.events = parsed.events;
        state.activeEventIndex = parsed.activeEventIndex || 0;
        state.activeRecipientIndex = parsed.activeRecipientIndex || 0;
        loaded = true;
      }
    }
  } catch {
    loaded = false;
  }

  if (!loaded) {
    await loadDefaults();
  }

  populateInstitutionInputs();
  populateEventSelect();
  populateEventInputs();
  renderRecipientsTable();
  bindEvents();
  renderPreview();
  syncRegistryLocal();
}

init();

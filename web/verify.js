const DEFAULT_COLLEGE_NAME = "VISAKHA INSTITUTE OF ENGINEERING & TECHNOLOGY";
const DEFAULT_CLUB_NAME = "Abedhya — The Cybersecurity Club";
const REGISTRY_KEY = "abedhya_issued_registry_v1";
const TIER_BY_CODE = {
  0: "participant",
  1: "winner_1",
  2: "winner_2",
  3: "winner_3",
};
const TIER_LABELS = {
  winner_1: "1st Place",
  winner_2: "2nd Place",
  winner_3: "3rd Place",
  participant: "Participant",
};
let registry = { certificates: {} };

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function decodeQrData(encoded, certId) {
  if (!encoded) return null;
  try {
    let b64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const arr = JSON.parse(new TextDecoder().decode(bytes));
    if (!Array.isArray(arr) || !arr[0]) return null;
    const rawTier = arr[1];
    const tier = typeof rawTier === "number" ? (TIER_BY_CODE[rawTier] || "participant") : (rawTier || "participant");
    return {
      cert_id: (certId || "").trim() || "VERIFIED",
      name: arr[0] || "",
      tier,
      rank_label: TIER_LABELS[tier] || "Participant",
      event_name: arr[2] || "",
      event_type: arr[3] || "",
      event_date: arr[4] || "",
      venue: arr[5] || "",
      team_name: arr[6] || "",
      track: arr[7] || "",
      affiliation: arr[8] || "",
      college_name: arr[9] || DEFAULT_COLLEGE_NAME,
      club_name: arr[10] || DEFAULT_CLUB_NAME,
      from_qr: true,
    };
  } catch {
    return null;
  }
}

function renderRecord(certId, qrPayload = null) {
  const container = document.getElementById("verify-result");
  const cleanId = (certId || "").trim().toUpperCase();
  if (!cleanId && !qrPayload) {
    container.innerHTML = "";
    return;
  }

  const record = qrPayload || registry.certificates[cleanId];
  if (!record) {
    container.innerHTML = `
      <div class="card" style="border-left: 4px solid #b91c1c;">
        <strong style="color:#b91c1c;">Certificate Not Found</strong>
        <p style="margin:6px 0 0; color:var(--ink-secondary); font-size:13px;">
          No issued certificate matches ID <span class="mono">${escapeHtml(cleanId)}</span>. Check the ID and try again.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="card" style="border-left: 4px solid #0f766e;">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px;">
        <div>
          <div style="font-size:12px; font-weight:600; color:#0f766e;">VERIFIED CREDENTIAL</div>
          <h2 style="margin:2px 0 0; font-size:20px; color:var(--navy);">${escapeHtml(record.name)}</h2>
        </div>
        <span class="tier-pill tier-${escapeHtml(record.tier)}">${escapeHtml(record.rank_label)}</span>
      </div>

      <div class="verify-row">
        <span class="verify-label">Certificate ID</span>
        <span class="verify-val mono">${escapeHtml(record.cert_id)}</span>
      </div>
      <div class="verify-row">
        <span class="verify-label">Issuing Institution (Primary)</span>
        <span class="verify-val">${escapeHtml(record.college_name)}</span>
      </div>
      <div class="verify-row">
        <span class="verify-label">Organizing Club (Secondary)</span>
        <span class="verify-val">${escapeHtml(record.club_name)}</span>
      </div>
      <div class="verify-row">
        <span class="verify-label">Event</span>
        <span class="verify-val">${escapeHtml(record.event_name)} (${escapeHtml(record.event_type)})</span>
      </div>
      <div class="verify-row">
        <span class="verify-label">Event Date</span>
        <span class="verify-val">${escapeHtml(record.event_date)}</span>
      </div>
      ${record.venue ? `
      <div class="verify-row">
        <span class="verify-label">Venue</span>
        <span class="verify-val">${escapeHtml(record.venue)}</span>
      </div>` : ""}
      ${record.team_name ? `
      <div class="verify-row">
        <span class="verify-label">Team</span>
        <span class="verify-val">${escapeHtml(record.team_name)}</span>
      </div>` : ""}
      ${record.track ? `
      <div class="verify-row">
        <span class="verify-label">Track / Category</span>
        <span class="verify-val">${escapeHtml(record.track)}</span>
      </div>` : ""}
      ${record.affiliation ? `
      <div class="verify-row">
        <span class="verify-label">Affiliation</span>
        <span class="verify-val">${escapeHtml(record.affiliation)}</span>
      </div>` : ""}
      ${record.issued_at ? `
      <div class="verify-row">
        <span class="verify-label">Issued At</span>
        <span class="verify-val mono">${escapeHtml(record.issued_at.slice(0, 10))}</span>
      </div>` : ""}
    </div>
  `;
}

async function initVerify() {
  try {
    const resp = await fetch("data/certificates.json", { cache: "no-store" });
    if (resp.ok) {
      registry = await resp.json();
    }
  } catch {
    registry = { certificates: {} };
  }

  try {
    const localCerts = JSON.parse(localStorage.getItem(REGISTRY_KEY) || "{}");
    registry.certificates = { ...(registry.certificates || {}), ...localCerts };
  } catch {
    // ignore storage errors
  }

  const params = new URLSearchParams(window.location.search);
  const initialId = params.get("id") || "";
  const qrPayload = decodeQrData(params.get("d") || "", initialId);
  if (initialId || qrPayload) {
    document.getElementById("cert-id-input").value = initialId;
    renderRecord(initialId, qrPayload);
  }

  document.getElementById("verify-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("cert-id-input").value;
    const url = new URL(window.location.href);
    url.searchParams.set("id", id.trim().toUpperCase());
    url.searchParams.delete("d");
    window.history.replaceState({}, "", url.toString());
    renderRecord(id, null);
  });
}

initVerify();

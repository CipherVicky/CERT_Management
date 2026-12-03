const REGISTRY_KEY = "abedhya_issued_registry_v1";
let registry = { certificates: {} };

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderRecord(certId) {
  const container = document.getElementById("verify-result");
  const rawId = (certId || "").trim();
  if (!rawId) {
    container.innerHTML = "";
    return;
  }

  const certs = registry.certificates || {};
  const upperId = rawId.toUpperCase();
  const record =
    certs[rawId] ||
    certs[upperId] ||
    Object.values(certs).find((c) => (c.cert_id || "").trim().toUpperCase() === upperId);
  if (!record) {
    container.innerHTML = `
      <div class="card" style="border-left: 4px solid #b91c1c;">
        <strong style="color:#b91c1c;">Certificate Not Found</strong>
        <p style="margin:6px 0 0; color:var(--ink-secondary); font-size:13px;">
          No issued certificate matches ID <span class="mono">${escapeHtml(rawId)}</span>. Check the ID and try again.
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
      <div class="verify-row">
        <span class="verify-label">Issued At</span>
        <span class="verify-val mono">${escapeHtml((record.issued_at || "").slice(0, 10))}</span>
      </div>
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
  if (initialId) {
    document.getElementById("cert-id-input").value = initialId;
    renderRecord(initialId);
  }

  document.getElementById("verify-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const id = document.getElementById("cert-id-input").value;
    const url = new URL(window.location.href);
    url.searchParams.set("id", id.trim().toUpperCase());
    window.history.replaceState({}, "", url.toString());
    renderRecord(id);
  });
}

initVerify();

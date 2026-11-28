// Module Dashboard : Vue temps réel des unités en service
import { db } from "../config/firebase.js";
import { getRankById, RADIO_STATUSES } from "../config/ranks.js";
import {
  collection,
  onSnapshot,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubscribeOfficers = null;

export function renderDashboard(container, currentOfficer) {
  container.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Unités en service</div>
        <div class="stat-value" id="stat-onduty">--</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Effectif total LSPD</div>
        <div class="stat-value" id="stat-total">--</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Alertes 10-99</div>
        <div class="stat-value" id="stat-emergencies" style="color: var(--status-red);">0</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Département actif</div>
        <div class="stat-value" style="color: var(--accent-secondary); font-size: 1.4rem;">${currentOfficer.department || "LSPD"}</div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <h3>Unités connectées & Statuts Radio (Temps Réel)</h3>
        <span class="badge-pill">LIVE FIRESTORE</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Indicatif</th>
              <th>Matricule</th>
              <th>Officier</th>
              <th>Grade</th>
              <th>Statut Radio</th>
            </tr>
          </thead>
          <tbody id="live-units-tbody">
            <tr><td colspan="5" style="text-align:center; color: var(--text-secondary);">Chargement des unités...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  if (unsubscribeOfficers) unsubscribeOfficers();

  const q = query(collection(db, "officers"), orderBy("badgeNumber"));
  unsubscribeOfficers = onSnapshot(q, (snapshot) => {
    const officers = [];
    snapshot.forEach((d) => officers.push(d.data()));

    const onDuty = officers.filter((o) => o.status && o.status !== "10-7");
    const emergencies = officers.filter((o) => o.status === "10-99");

    const statOnDuty = document.getElementById("stat-onduty");
    const statTotal = document.getElementById("stat-total");
    const statEmerg = document.getElementById("stat-emergencies");
    const tbody = document.getElementById("live-units-tbody");

    if (!tbody) return;

    statOnDuty.textContent = onDuty.length;
    statTotal.textContent = officers.length;
    statEmerg.textContent = emergencies.length;

    if (officers.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color: var(--text-secondary);">Aucun officier enregistré.</td></tr>`;
      return;
    }

    // Trier : urgences d'abord, puis en service, puis hors service
    officers.sort((a, b) => {
      const score = (s) => (s === "10-99" ? 0 : s === "10-7" ? 2 : 1);
      return score(a.status) - score(b.status);
    });

    tbody.innerHTML = officers.map((off) => {
      const rank = getRankById(off.rankId);
      const st = RADIO_STATUSES.find((s) => s.code === off.status) || RADIO_STATUSES[3];
      return `
        <tr>
          <td><strong>${escapeHtml(off.callsign || "-")}</strong></td>
          <td><span class="badge-pill">#${escapeHtml(off.badgeNumber)}</span></td>
          <td>${escapeHtml(off.firstName)} ${escapeHtml(off.lastName)}</td>
          <td>${escapeHtml(rank.label)}</td>
          <td>
            <span class="status-badge status-${st.color}">
              <span class="status-dot"></span>
              ${escapeHtml(st.label)}
            </span>
          </td>
        </tr>
      `;
    }).join("");
  });
}

export function cleanupDashboard() {
  if (unsubscribeOfficers) {
    unsubscribeOfficers();
    unsubscribeOfficers = null;
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Module 1 : Tableau de bord Temps Réel (les Admins Fantômes sont invisibles)
import { db } from "../config/firebase.js";
import { getRankById, RADIO_STATUSES } from "../config/ranks.js";
import { escapeHtml } from "../core/utils.js";
import {
  collection,
  onSnapshot,
  query,
  where,
  orderBy
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubs = [];

export function renderDashboard(container, ctx) {
  cleanupDashboard();

  container.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Unités en service</div>
        <div class="stat-value" id="stat-onduty">--</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Appels 911 actifs</div>
        <div class="stat-value" id="stat-calls" style="color: var(--accent-gold);">--</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Mandats / BOLO actifs</div>
        <div class="stat-value" id="stat-warrants" style="color: var(--status-red);">--</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Alertes 10-99</div>
        <div class="stat-value" id="stat-emergencies" style="color: var(--status-red);">0</div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header">
        <h3>Unités en patrouille & Statuts Radio (Temps Réel)</h3>
        <span class="badge-pill">LIVE</span>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Indicatif</th>
              <th>Matricule</th>
              <th>Officier</th>
              <th>Grade</th>
              <th>Rôles</th>
              <th>Statut Radio</th>
            </tr>
          </thead>
          <tbody id="live-units-tbody">
            <tr><td colspan="6" style="text-align:center; color: var(--text-secondary);">Chargement des unités...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  // 1. Officiers visibles (masque hiddenFromDispatch et suspended)
  unsubs.push(
    onSnapshot(query(collection(db, "officers"), orderBy("badgeNumber")), (snap) => {
      const visible = [];
      snap.forEach((d) => {
        const data = d.data();
        if (data.hiddenFromDispatch === true || data.suspended === true) return;
        visible.push(data);
      });

      const onDuty = visible.filter((o) => o.status && o.status !== "10-7");
      const emerg = visible.filter((o) => o.status === "10-99");

      const elOnDuty = document.getElementById("stat-onduty");
      const elEmerg = document.getElementById("stat-emergencies");
      const tbody = document.getElementById("live-units-tbody");
      if (!tbody) return;

      elOnDuty.textContent = onDuty.length;
      elEmerg.textContent = emerg.length;

      if (visible.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color: var(--text-secondary);">Aucune unité visible actuellement.</td></tr>`;
        return;
      }

      visible.sort((a, b) => {
        const score = (s) => (s === "10-99" ? 0 : s === "10-7" ? 2 : 1);
        return score(a.status) - score(b.status);
      });

      tbody.innerHTML = visible.map((off) => {
        const rank = getRankById(off.rankId);
        const st = RADIO_STATUSES.find((s) => s.code === off.status) || RADIO_STATUSES[3];
        const roleBadges = (off.roles || []).map((rId) => {
          const rObj = ctx.roles.find((x) => x.id === rId);
          return rObj ? `<span class="role-chip" style="color:${rObj.color}; border-color:${rObj.color}55;">${escapeHtml(rObj.label)}</span>` : "";
        }).join(" ");

        return `
          <tr>
            <td><strong>${escapeHtml(off.callsign || "-")}</strong></td>
            <td><span class="badge-pill">#${escapeHtml(off.badgeNumber)}</span></td>
            <td>${escapeHtml(off.firstName)} ${escapeHtml(off.lastName)}</td>
            <td>${escapeHtml(rank.label)}</td>
            <td>${roleBadges || '<span style="color:var(--text-muted);">—</span>'}</td>
            <td>
              <span class="status-badge status-${st.color}">
                <span class="status-dot"></span>${escapeHtml(st.label)}
              </span>
            </td>
          </tr>
        `;
      }).join("");
    })
  );

  // 2. Appels 911 actifs
  unsubs.push(
    onSnapshot(query(collection(db, "dispatch_calls"), where("status", "==", "open")), (snap) => {
      const el = document.getElementById("stat-calls");
      if (el) el.textContent = snap.size;
    })
  );

  // 3. Citoyens avec mandat/BOLO actif
  unsubs.push(
    onSnapshot(query(collection(db, "citizens"), where("wanted", "==", true)), (snap) => {
      const el = document.getElementById("stat-warrants");
      if (el) el.textContent = snap.size;
    })
  );
}

export function cleanupDashboard() {
  unsubs.forEach((u) => u && u());
  unsubs = [];
}

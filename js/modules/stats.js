// Module Statistiques & Graphiques Direction (Rapports, Amendes, Infractions, Effectifs)
import { db } from "../config/firebase.js";
import { getRankById } from "../config/ranks.js";
import { escapeHtml } from "../core/utils.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export async function renderStats(container, ctx) {
  container.innerHTML = `
    <div class="panel"><div class="panel-body" style="text-align:center; padding:40px; color:var(--text-secondary);">Calcul des statistiques du département...</div></div>
  `;

  try {
    const [repSnap, evSnap, cmpSnap, offSnap, citSnap, szSnap] = await Promise.all([
      getDocs(collection(db, "reports")),
      getDocs(collection(db, "evidence_cases")),
      getDocs(collection(db, "complaints")),
      getDocs(collection(db, "officers")),
      getDocs(collection(db, "citizens")),
      getDocs(collection(db, "seizures"))
    ]);

    const reports = repSnap.docs.map((d) => d.data());
    const cases = evSnap.docs.map((d) => d.data());
    const complaints = cmpSnap.docs.map((d) => d.data());
    const officers = offSnap.docs.map((d) => d.data()).filter((o) => !o.hiddenFromDispatch && !o.suspended);
    const citizens = citSnap.docs.map((d) => d.data());
    const seizures = szSnap.docs.map((d) => d.data());

    const totalFines = reports.reduce((s, r) => s + Number(r.totalFine || 0), 0);
    const totalJail = reports.reduce((s, r) => s + Number(r.totalJail || 0), 0);
    const closedCases = cases.filter((c) => c.status === "closed").length;
    const wantedCount = citizens.filter((c) => c.wanted).length;

    // Top infractions
    const chargeCounts = {};
    reports.forEach((r) => {
      (r.charges || []).forEach((ch) => {
        chargeCounts[ch] = (chargeCounts[ch] || 0) + 1;
      });
    });
    const topCharges = Object.entries(chargeCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7);
    const maxCharge = topCharges.length ? topCharges[0][1] : 1;

    // Répartition des effectifs par grade
    const rankCounts = {};
    officers.forEach((o) => {
      const r = getRankById(o.rankId, ctx.ranks);
      rankCounts[r.label] = (rankCounts[r.label] || 0) + 1;
    });
    const rankRows = Object.entries(rankCounts).sort((a, b) => b[1] - a[1]);
    const maxRank = rankRows.length ? rankRows[0][1] : 1;

    // Plaintes par statut
    const cmpOpen = complaints.filter((c) => c.status === "En attente").length;
    const cmpInv = complaints.filter((c) => c.status === "Enquête ouverte").length;
    const cmpClosed = complaints.filter((c) => c.status === "Classée").length;

    container.innerHTML = `
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Total Rapports / Arrestations</div>
          <div class="stat-value">${reports.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Amendes Infligées</div>
          <div class="stat-value" style="color:var(--accent-gold);">$${totalFines.toLocaleString("fr-FR")}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Peines de Prison</div>
          <div class="stat-value" style="color:var(--status-red);">${totalJail} mois</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Dossiers Preuves Résolus</div>
          <div class="stat-value" style="color:var(--status-green);">${closedCases} / ${cases.length}</div>
        </div>
      </div>

      <div class="two-col-equal">
        <!-- TOP INFRACTIONS -->
        <div class="panel">
          <div class="panel-header"><h3>Top Infractions Constatées</h3><span class="badge-pill">CODE PÉNAL</span></div>
          <div class="panel-body">
            ${topCharges.length === 0
              ? `<p style="color:var(--text-muted);">Aucune infraction enregistrée.</p>`
              : topCharges.map(([label, count]) => `
                <div style="margin-bottom:12px;">
                  <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:4px;">
                    <span>${escapeHtml(label)}</span>
                    <strong>${count}</strong>
                  </div>
                  <div style="height:8px; background:var(--bg-input); border-radius:99px; overflow:hidden;">
                    <div style="height:100%; width:${Math.round((count / maxCharge) * 100)}%; background:var(--accent-primary); border-radius:99px;"></div>
                  </div>
                </div>
              `).join("")}
          </div>
        </div>

        <!-- EFFECTIFS PAR GRADE -->
        <div class="panel">
          <div class="panel-header"><h3>Répartition des Effectifs (${officers.length} agents)</h3><span class="badge-pill gold">RH</span></div>
          <div class="panel-body">
            ${rankRows.map(([label, count]) => `
              <div style="margin-bottom:10px;">
                <div style="display:flex; justify-content:space-between; font-size:0.8rem; margin-bottom:4px;">
                  <span>${escapeHtml(label)}</span>
                  <strong>${count}</strong>
                </div>
                <div style="height:8px; background:var(--bg-input); border-radius:99px; overflow:hidden;">
                  <div style="height:100%; width:${Math.round((count / maxRank) * 100)}%; background:var(--accent-secondary); border-radius:99px;"></div>
                </div>
              </div>
            `).join("")}
          </div>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header"><h3>Synthèse Activité Globale</h3></div>
        <div class="panel-body" style="display:grid; grid-template-columns:repeat(auto-fit, minmax(180px, 1fr)); gap:14px; font-size:0.86rem;">
          <div style="background:var(--bg-input); padding:12px; border-radius:8px;">
            <div style="color:var(--text-muted); font-size:0.74rem;">CITOYENS RECENSÉS</div>
            <strong style="font-size:1.25rem;">${citizens.length}</strong> (${wantedCount} recherchés)
          </div>
          <div style="background:var(--bg-input); padding:12px; border-radius:8px;">
            <div style="color:var(--text-muted); font-size:0.74rem;">PLAINTES CIVILES</div>
            <strong style="font-size:1.25rem;">${complaints.length}</strong> (${cmpOpen} en attente, ${cmpInv} en cours, ${cmpClosed} classées)
          </div>
          <div style="background:var(--bg-input); padding:12px; border-radius:8px;">
            <div style="color:var(--text-muted); font-size:0.74rem;">SCELLÉS / SAISIES</div>
            <strong style="font-size:1.25rem;">${seizures.length}</strong> (${seizures.filter((s) => s.status === "En scellé").length} en stock)
          </div>
        </div>
      </div>
    `;
  } catch (err) {
    console.error(err);
    container.innerHTML = `<div class="panel"><div class="panel-body" style="color:var(--status-red);">Erreur lors du chargement des statistiques.</div></div>`;
  }
}

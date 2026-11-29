// Module 6 : Rapports d'Intervention + Calculateur Automatique du Code Pénal
import { db } from "../config/firebase.js";
import { PENAL_CODE, hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import { logAudit, printOfficialDocument } from "../core/audit.js";
import {
  collection,
  addDoc,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubReports = null;

export async function renderReports(container, ctx) {
  cleanupReports();

  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  // Charger les citoyens pour lier un rapport au casier judiciaire d'un suspect
  const citSnap = await getDocs(query(collection(db, "citizens"), orderBy("lastName")));
  const citizens = [];
  citSnap.forEach((d) => citizens.push({ id: d.id, ...d.data() }));

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <h3>Rédiger un Rapport d'Intervention & Calculateur Code Pénal</h3>
        <div style="display:flex; gap:12px; align-items:center;">
          <span class="badge-pill gold" id="calc-fine-badge">Amende : $0</span>
          <span class="badge-pill red" id="calc-jail-badge">Prison : 0 mois</span>
        </div>
      </div>
      <div class="panel-body">
        <form id="report-form">
          <div class="form-row">
            <div class="form-group">
              <label>Titre du rapport</label>
              <input type="text" id="rep-title" placeholder="Ex: Arrestation suite refus d'obtempérer" required />
            </div>
            <div class="form-group">
              <label>Suspect lié (ajoute auto à son casier)</label>
              <select id="rep-suspect">
                <option value="">— Aucun citoyen lié —</option>
                ${citizens.map((c) => `<option value="${c.id}" data-name="${escapeHtml(c.firstName + " " + c.lastName)}">${escapeHtml(c.firstName)} ${escapeHtml(c.lastName)}</option>`).join("")}
              </select>
            </div>
          </div>

          <div class="form-group">
            <label>Chefs d'accusation (Code Pénal LSPD)</label>
            <div class="penal-grid">
              ${PENAL_CODE.map((p) => `
                <label class="penal-item">
                  <input type="checkbox" class="penal-check" value="${p.code}" data-title="${escapeHtml(p.title)}" data-fine="${p.fine}" data-jail="${p.jail}" />
                  <div>
                    <strong>${p.code}</strong> — ${escapeHtml(p.title)}
                    <div style="font-size:0.72rem; color:var(--accent-gold);">$${p.fine} • ${p.jail} mois</div>
                  </div>
                </label>
              `).join("")}
            </div>
          </div>

          <div class="form-row">
            <div class="form-group">
              <label>Objets / Armes saisis</label>
              <input type="text" id="rep-seized" placeholder="Ex: 1x Pistolet 9mm, 15g cannabis..." />
            </div>
            <div class="form-group">
              <label>Officiers impliqués</label>
              <input type="text" id="rep-officers" value="${escapeHtml(ctx.officer.callsign)} (${escapeHtml(ctx.officer.lastName)})" />
            </div>
          </div>

          <div class="form-group">
            <label>Récit détaillé des faits</label>
            <textarea id="rep-body" placeholder="Chronologie de l'intervention, motifs, déroulement..." required></textarea>
          </div>

          <button type="submit" class="btn btn-primary">Enregistrer le rapport & Mettre à jour le casier</button>
        </form>
      </div>
    </div>

    <div class="panel">
      <div class="panel-header"><h3>Archives des Rapports LSPD</h3></div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Date</th><th>Titre</th><th>Suspect</th><th>Charges</th><th>Peine / Amende</th><th>Rédacteur</th><th>Action</th></tr>
          </thead>
          <tbody id="reports-tbody"></tbody>
        </table>
      </div>
    </div>
  `;

  // Calculateur temps réel
  const updateTotals = () => {
    let fine = 0;
    let jail = 0;
    container.querySelectorAll(".penal-check:checked").forEach((cb) => {
      fine += Number(cb.dataset.fine);
      jail += Number(cb.dataset.jail);
    });
    document.getElementById("calc-fine-badge").textContent = `Amende : $${fine.toLocaleString("fr-FR")}`;
    document.getElementById("calc-jail-badge").textContent = `Prison : ${jail} mois`;
    return { fine, jail };
  };

  container.querySelectorAll(".penal-check").forEach((cb) => cb.addEventListener("change", updateTotals));

  document.getElementById("report-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const { fine, jail } = updateTotals();
    const sel = document.getElementById("rep-suspect");
    const suspectId = sel.value;
    const suspectName = suspectId ? sel.options[sel.selectedIndex].dataset.name : "Non spécifié";

    const charges = [];
    container.querySelectorAll(".penal-check:checked").forEach((cb) => {
      charges.push(`${cb.value} ${cb.dataset.title}`);
    });

    try {
      await addDoc(collection(db, "reports"), {
        title: document.getElementById("rep-title").value.trim(),
        suspectId,
        suspectName,
        charges,
        totalFine: fine,
        totalJail: jail,
        seized: document.getElementById("rep-seized").value.trim(),
        officersInvolved: document.getElementById("rep-officers").value.trim(),
        body: document.getElementById("rep-body").value.trim(),
        authorName: `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`,
        createdAt: serverTimestamp()
      });
      e.target.reset();
      updateTotals();
      showToast("Rapport enregistré dans les archives !", "success");
    } catch (err) {
      console.error(err);
      showToast("Erreur lors de l'enregistrement du rapport.", "error");
    }
  });

  unsubReports = onSnapshot(query(collection(db, "reports"), orderBy("createdAt", "desc")), (snap) => {
    const tbody = document.getElementById("reports-tbody");
    if (!tbody) return;
    if (snap.empty) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-secondary);">Aucun rapport archivé.</td></tr>`;
      return;
    }

    const repMap = {};
    const rows = [];
    snap.forEach((d) => {
      repMap[d.id] = d.data();
      const r = d.data();
      rows.push(`
        <tr>
          <td style="white-space:nowrap; font-size:0.78rem; color:var(--text-muted);">${formatDate(r.createdAt)}</td>
          <td>
            <strong>${escapeHtml(r.title)}</strong>
            <div style="font-size:0.76rem; color:var(--text-secondary); max-width:260px;">${escapeHtml(r.body || "").slice(0, 90)}${(r.body || "").length > 90 ? "..." : ""}</div>
          </td>
          <td>${escapeHtml(r.suspectName || "—")}</td>
          <td style="font-size:0.78rem;">${(r.charges || []).length ? r.charges.map((c) => `<div>• ${escapeHtml(c)}</div>`).join("") : "—"}</td>
          <td style="white-space:nowrap;">
            <span class="badge-pill gold">$${r.totalFine || 0}</span>
            <span class="badge-pill red">${r.totalJail || 0}m</span>
          </td>
          <td style="font-size:0.8rem;">${escapeHtml(r.authorName || "")}</td>
          <td>
            <div class="action-group"><button class="btn btn-secondary btn-sm btn-print-rep" data-id="${d.id}">PDF</button>${canDelete ? `<button class="btn btn-danger btn-sm btn-del-rep" data-id="${d.id}">Suppr.</button>` : ""}</div>
          </td>
        </tr>
      `);
    });

    tbody.innerHTML = rows.join("");

    tbody.querySelectorAll(".btn-print-rep").forEach((btn) => {
      btn.addEventListener("click", () => {
        const r = repMap[btn.dataset.id];
        if (!r) return;
        const body = `
          <div class="section">
            <h2>Détails du Rapport</h2>
            <div class="grid">
              <div><strong>Titre :</strong> ${escapeHtml(r.title)}</div>
              <div><strong>Suspect :</strong> ${escapeHtml(r.suspectName || "—")}</div>
              <div><strong>Amende totale :</strong> $${r.totalFine || 0}</div>
              <div><strong>Peine de prison :</strong> ${r.totalJail || 0} mois</div>
              <div><strong>Officiers :</strong> ${escapeHtml(r.officersInvolved || "—")}</div>
              <div><strong>Rédacteur :</strong> ${escapeHtml(r.authorName || "—")}</div>
            </div>
          </div>
          <div class="section"><h2>Chefs d'accusation</h2><div class="box">${(r.charges || []).join("\n") || "Aucune charge"}</div></div>
          <div class="section"><h2>Saisies</h2><div class="box">${escapeHtml(r.seized || "Aucune saisie")}</div></div>
          <div class="section"><h2>Récit des Faits</h2><div class="box">${escapeHtml(r.body || "")}</div></div>
        `;
        printOfficialDocument(`RAPPORT D'INTERVENTION — ${escapeHtml(r.title)}`, body);
      });
    });

    tbody.querySelectorAll(".btn-del-rep").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer ce rapport ?")) return;
        await deleteDoc(doc(db, "reports", btn.dataset.id));
        logAudit(ctx.officer, "Rapport supprimé", btn.dataset.id);
        showToast("Rapport supprimé.", "success");
      });
    });
  });
}

export function cleanupReports() {
  if (unsubReports) { unsubReports(); unsubReports = null; }
}

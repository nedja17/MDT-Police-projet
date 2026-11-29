// Module Scellés & Saisies (Evidence Locker)
import { db } from "../config/firebase.js";
import { hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, addDoc, updateDoc, deleteDoc, doc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubSeizures = null;

export function renderSeizures(container, ctx) {
  cleanupSeizures();
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-header"><h3>Déposer un Scellé (Saisie)</h3></div>
        <div class="panel-body">
          <form id="seizure-form">
            <div class="form-row">
              <div class="form-group">
                <label>N° de Scellé</label>
                <input type="text" id="sz-code" value="SC-${Math.floor(10000 + Math.random() * 89999)}" required />
              </div>
              <div class="form-group">
                <label>Catégorie</label>
                <select id="sz-cat">
                  <option value="Stupéfiants">Stupéfiants</option>
                  <option value="Arme illégale">Arme illégale</option>
                  <option value="Argent sale">Argent sale</option>
                  <option value="Téléphone / Électronique">Téléphone / Électronique</option>
                  <option value="Autre objet">Autre objet</option>
                </select>
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Objet / Description</label>
                <input type="text" id="sz-item" placeholder="Ex: Pochons de cocaïne, Glock limé..." required />
              </div>
              <div class="form-group">
                <label>Quantité / Montant</label>
                <input type="text" id="sz-qty" placeholder="Ex: 45g / $12,500 / 1x" required />
              </div>
            </div>
            <div class="form-group">
              <label>Confisqué sur (Suspect / Affaire)</label>
              <input type="text" id="sz-suspect" placeholder="Ex: John Doe — Braquage 24/7" required />
            </div>
            <button type="submit" class="btn btn-primary btn-full">Enregistrer en salle des scellés</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Inventaire Salle des Scellés (Evidence Locker)</h3>
          <input type="text" id="sz-search" placeholder="Chercher n° scellé, objet, suspect..." style="max-width:240px; padding:6px 10px; font-size:0.8rem;" />
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Scellé</th><th>Objet & Quantité</th><th>Suspect</th><th>Déposé par</th><th>Statut</th><th>Action</th></tr>
            </thead>
            <tbody id="seizures-tbody"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.getElementById("seizure-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = document.getElementById("sz-code").value.trim().toUpperCase();
    const item = document.getElementById("sz-item").value.trim();
    const qty = document.getElementById("sz-qty").value.trim();

    await addDoc(collection(db, "seizures"), {
      code,
      category: document.getElementById("sz-cat").value,
      item,
      qty,
      suspect: document.getElementById("sz-suspect").value.trim(),
      status: "En scellé",
      depositedBy: `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`,
      createdAt: serverTimestamp()
    });
    logAudit(ctx.officer, "Scellé déposé", code, `${qty} ${item}`);
    e.target.reset();
    document.getElementById("sz-code").value = `SC-${Math.floor(10000 + Math.random() * 89999)}`;
    showToast(`Scellé ${code} enregistré.`, "success");
  });

  let cache = [];
  const renderRows = () => {
    const tbody = document.getElementById("seizures-tbody");
    if (!tbody) return;
    const f = (document.getElementById("sz-search")?.value || "").toLowerCase();
    const list = cache.filter((x) => `${x.code} ${x.item} ${x.category} ${x.suspect}`.toLowerCase().includes(f));

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-secondary);">Aucun scellé trouvé.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((s) => {
      const cls = s.status === "En scellé" ? "gold" : s.status === "Détruit" ? "red" : "green";
      return `
        <tr>
          <td><span class="badge-pill">${escapeHtml(s.code)}</span></td>
          <td>
            <strong>${escapeHtml(s.item)}</strong> <span class="badge-pill gray">${escapeHtml(s.qty)}</span>
            <div style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(s.category)} • ${formatDate(s.createdAt)}</div>
          </td>
          <td style="font-size:0.82rem;">${escapeHtml(s.suspect)}</td>
          <td style="font-size:0.8rem;">${escapeHtml(s.depositedBy)}</td>
          <td><span class="badge-pill ${cls}">${escapeHtml(s.status)}</span></td>
          <td>
            <div class="action-group">
              <select class="sz-st-sel" data-id="${s.id}" data-code="${escapeHtml(s.code)}" style="max-width:110px; padding:4px 6px; font-size:0.76rem;">
                <option value="En scellé" ${s.status === "En scellé" ? "selected" : ""}>En scellé</option>
                <option value="Détruit" ${s.status === "Détruit" ? "selected" : ""}>Détruit</option>
                <option value="Restitué" ${s.status === "Restitué" ? "selected" : ""}>Restitué</option>
              </select>
              ${canDelete ? `<button class="btn btn-danger btn-sm btn-del-sz" data-id="${s.id}" data-code="${escapeHtml(s.code)}">Suppr.</button>` : ""}
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".sz-st-sel").forEach((sel) => {
      sel.addEventListener("change", async () => {
        await updateDoc(doc(db, "seizures", sel.dataset.id), { status: sel.value });
        logAudit(ctx.officer, "Statut scellé modifié", sel.dataset.code, sel.value);
        showToast(`Scellé ${sel.dataset.code} : ${sel.value}`, "info");
      });
    });

    tbody.querySelectorAll(".btn-del-sz").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm(`Supprimer le scellé ${btn.dataset.code} ?`)) return;
        await deleteDoc(doc(db, "seizures", btn.dataset.id));
        logAudit(ctx.officer, "Scellé supprimé", btn.dataset.code);
        showToast("Scellé supprimé.", "success");
      });
    });
  };

  document.getElementById("sz-search").addEventListener("input", renderRows);
  unsubSeizures = onSnapshot(query(collection(db, "seizures"), orderBy("createdAt", "desc")), (snap) => {
    cache = [];
    snap.forEach((d) => cache.push({ id: d.id, ...d.data() }));
    renderRows();
  });
}

export function cleanupSeizures() {
  if (unsubSeizures) { unsubSeizures(); unsubSeizures = null; }
}

// Module Dossiers Gangs & Organisations Criminelles (Photos Ctrl+V)
import { db } from "../config/firebase.js";
import { hasActionPermission } from "../config/ranks.js";
import { escapeHtml, showToast, createImagePasteZone } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, addDoc, updateDoc, deleteDoc, doc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubGangs = null;

export function renderGangs(container, ctx) {
  cleanupGangs();
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-header"><h3>Nouvelle Fiche Gang / Organisation</h3></div>
        <div class="panel-body">
          <form id="gang-form">
            <div class="form-row">
              <div class="form-group"><label>Nom du groupe</label><input type="text" id="g-name" placeholder="Ex: Ballas, Families, Vagos..." required /></div>
              <div class="form-group"><label>Couleur distinctive</label><input type="text" id="g-color" placeholder="Ex: Violet, Vert, Jaune..." required /></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label>Territoire / Quartier</label><input type="text" id="g-territory" placeholder="Ex: Grove Street, Rancho..." required /></div>
              <div class="form-group">
                <label>Niveau de menace</label>
                <select id="g-threat">
                  <option value="Faible">Faible</option>
                  <option value="Modéré" selected>Modéré</option>
                  <option value="Élevé">Élevé</option>
                  <option value="Critique">Critique (Armes lourdes)</option>
                </select>
              </div>
            </div>
            <div class="form-group"><label>Membres identifiés</label><textarea id="g-members" placeholder="Noms, surnoms, chefs connus..."></textarea></div>
            <div class="form-group"><label>Véhicules & Plaques repérés</label><input type="text" id="g-vehicles" placeholder="Ex: Sultan RS violette, Lowriders..." /></div>
            <div class="form-group">
              <label>Photo de repérage / Tag (Ctrl+V)</label>
              <div id="gang-photo-paste"></div>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Enregistrer le dossier Gang</button>
          </form>
        </div>
      </div>

      <div id="gangs-cards-area">
        <div class="panel"><div class="panel-body" style="text-align:center; color:var(--text-secondary);">Chargement des dossiers gangs...</div></div>
      </div>
    </div>
  `;

  const pasteZone = createImagePasteZone(document.getElementById("gang-photo-paste"), "", "Ctrl+V pour coller une photo du gang / quartier");

  document.getElementById("gang-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const name = document.getElementById("g-name").value.trim();
    await addDoc(collection(db, "gangs"), {
      name,
      color: document.getElementById("g-color").value.trim(),
      territory: document.getElementById("g-territory").value.trim(),
      threat: document.getElementById("g-threat").value,
      members: document.getElementById("g-members").value.trim(),
      vehicles: document.getElementById("g-vehicles").value.trim(),
      photoUrl: pasteZone.getValue(),
      createdBy: `#${ctx.officer.badgeNumber}`,
      createdAt: serverTimestamp()
    });
    logAudit(ctx.officer, "Dossier Gang créé", name);
    e.target.reset();
    pasteZone.clear();
    showToast(`Dossier "${name}" ajouté.`, "success");
  });

  unsubGangs = onSnapshot(query(collection(db, "gangs"), orderBy("name")), (snap) => {
    const area = document.getElementById("gangs-cards-area");
    if (!area) return;
    if (snap.empty) {
      area.innerHTML = `<div class="panel"><div class="panel-body" style="text-align:center; color:var(--text-secondary);">Aucune organisation criminelle recensée.</div></div>`;
      return;
    }

    const cards = [];
    snap.forEach((d) => {
      const g = d.data();
      const tCls = g.threat === "Critique" || g.threat === "Élevé" ? "red" : g.threat === "Modéré" ? "gold" : "green";
      cards.push(`
        <div class="panel">
          <div class="panel-header">
            <div style="display:flex; align-items:center; gap:8px;">
              <h3>${escapeHtml(g.name)}</h3>
              <span class="badge-pill">${escapeHtml(g.color)}</span>
              <span class="badge-pill ${tCls}">Menace : ${escapeHtml(g.threat)}</span>
            </div>
            ${canDelete ? `<button class="btn btn-danger btn-sm btn-del-gang" data-id="${d.id}" data-name="${escapeHtml(g.name)}">Suppr.</button>` : ""}
          </div>
          <div class="panel-body" style="display:flex; gap:16px; flex-wrap:wrap;">
            ${g.photoUrl ? `<img src="${escapeHtml(g.photoUrl)}" style="width:160px; height:120px; object-fit:cover; border-radius:8px; border:1px solid var(--border-subtle);" />` : ""}
            <div style="flex:1; min-width:220px; font-size:0.86rem;">
              <div style="margin-bottom:6px;"><strong>Territoire :</strong> ${escapeHtml(g.territory)}</div>
              <div style="margin-bottom:6px;"><strong>Véhicules repérés :</strong> ${escapeHtml(g.vehicles || "—")}</div>
              <div><strong>Membres identifiés :</strong><br/><span style="color:var(--text-secondary); white-space:pre-wrap;">${escapeHtml(g.members || "Aucun membre identifié")}</span></div>
            </div>
          </div>
        </div>
      `);
    });

    area.innerHTML = cards.join("");

    area.querySelectorAll(".btn-del-gang").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm(`Supprimer le dossier "${btn.dataset.name}" ?`)) return;
        await deleteDoc(doc(db, "gangs", btn.dataset.id));
        logAudit(ctx.officer, "Dossier Gang supprimé", btn.dataset.name);
        showToast("Dossier supprimé.", "success");
      });
    });
  });
}

export function cleanupGangs() {
  if (unsubGangs) { unsubGangs(); unsubGangs = null; }
}

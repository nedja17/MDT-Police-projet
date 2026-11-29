// Module 4 : Base Citoyens, Casiers Judiciaires & Mandats d'arrêt (BOLO)
import { db } from "../config/firebase.js";
import { hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast, createImagePasteZone } from "../core/utils.js";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubCitizens = null;
let allCitizens = [];
let selectedCitizenId = null;

export function renderCitizens(container, ctx) {
  cleanupCitizens();

  const canWarrant = hasActionPermission(ctx.officer, "warrants", ctx.permMatrix, ctx.roles);
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div class="two-col">
      <!-- COLONNE GAUCHE : Recherche & Liste -->
      <div class="panel">
        <div class="panel-header">
          <h3>Base Citoyens</h3>
          <button class="btn btn-primary btn-sm" id="btn-new-citizen">+ Nouveau</button>
        </div>
        <div class="panel-body" style="padding:12px;">
          <input type="text" id="citizen-search" placeholder="Rechercher nom, prénom, tél..." />
        </div>
        <div id="citizens-list" style="max-height:600px; overflow-y:auto;">
          <div style="padding:18px; text-align:center; color:var(--text-secondary);">Chargement...</div>
        </div>
      </div>

      <!-- COLONNE DROITE : Fiche détaillée ou Formulaire de création -->
      <div id="citizen-detail-area">
        <div class="panel">
          <div class="panel-body" style="text-align:center; padding:48px 20px; color:var(--text-secondary);">
            Sélectionnez un citoyen dans la liste ou cliquez sur <strong>+ Nouveau</strong> pour créer une fiche.
          </div>
        </div>
      </div>
    </div>
  `;

  const renderList = (filterText = "") => {
    const listEl = document.getElementById("citizens-list");
    if (!listEl) return;
    const f = filterText.trim().toLowerCase();
    const filtered = allCitizens.filter((c) =>
      `${c.firstName} ${c.lastName} ${c.phone || ""}`.toLowerCase().includes(f)
    );

    if (filtered.length === 0) {
      listEl.innerHTML = `<div style="padding:18px; text-align:center; color:var(--text-secondary);">Aucun citoyen trouvé.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((c) => `
      <div class="citizen-list-item ${selectedCitizenId === c.id ? "active" : ""}" data-id="${c.id}">
        <div>
          <strong>${escapeHtml(c.firstName)} ${escapeHtml(c.lastName)}</strong>
          <div style="font-size:0.76rem; color:var(--text-muted);">Né(e) : ${escapeHtml(c.dob || "—")} • Tél : ${escapeHtml(c.phone || "—")}</div>
        </div>
        ${c.wanted ? `<span class="badge-pill red">RECHERCHÉ</span>` : `<span class="badge-pill green">RAS</span>`}
      </div>
    `).join("");

    listEl.querySelectorAll(".citizen-list-item").forEach((el) => {
      el.addEventListener("click", () => {
        const cit = allCitizens.find((x) => x.id === el.dataset.id);
        if (cit) showCitizenDetail(cit, ctx, canWarrant, canDelete);
      });
    });
  };

  document.getElementById("citizen-search").addEventListener("input", (e) => renderList(e.target.value));
  document.getElementById("btn-new-citizen").addEventListener("click", () => showCitizenForm(null, ctx, canWarrant, canDelete));

  unsubCitizens = onSnapshot(query(collection(db, "citizens"), orderBy("lastName")), (snap) => {
    allCitizens = [];
    snap.forEach((d) => allCitizens.push({ id: d.id, ...d.data() }));
    const searchVal = document.getElementById("citizen-search")?.value || "";
    renderList(searchVal);

    if (selectedCitizenId) {
      const updated = allCitizens.find((x) => x.id === selectedCitizenId);
      if (updated) showCitizenDetail(updated, ctx, canWarrant, canDelete);
    }
  });
}

function showCitizenForm(existing, ctx, canWarrant, canDelete) {
  const area = document.getElementById("citizen-detail-area");
  const c = existing || {};

  area.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <h3>${existing ? "Modifier la fiche citoyen" : "Créer une fiche citoyen"}</h3>
      </div>
      <div class="panel-body">
        <form id="citizen-form">
          <div class="form-row">
            <div class="form-group"><label>Prénom</label><input type="text" id="cit-fn" value="${escapeHtml(c.firstName || "")}" required /></div>
            <div class="form-group"><label>Nom</label><input type="text" id="cit-ln" value="${escapeHtml(c.lastName || "")}" required /></div>
          </div>
          <div class="form-row-3">
            <div class="form-group"><label>Date de naissance</label><input type="date" id="cit-dob" value="${escapeHtml(c.dob || "")}" /></div>
            <div class="form-group"><label>Téléphone</label><input type="text" id="cit-phone" value="${escapeHtml(c.phone || "")}" placeholder="555-0192" /></div>
            <div class="form-group"><label>Profession / Gang</label><input type="text" id="cit-job" value="${escapeHtml(c.job || "")}" placeholder="Civil / Mécano..." /></div>
          </div>
          <div class="form-group">
            <label>Photo / Mugshot (Ctrl+V pour coller une capture)</label>
            <div id="cit-photo-paste"></div>
          </div>
          <div class="form-row">
            <div class="form-group">
              <label>Permis de conduire</label>
              <select id="cit-driver">
                <option value="Valide" ${c.driverLicense === "Valide" ? "selected" : ""}>Valide</option>
                <option value="Suspendu" ${c.driverLicense === "Suspendu" ? "selected" : ""}>Suspendu</option>
                <option value="Aucun" ${!c.driverLicense || c.driverLicense === "Aucun" ? "selected" : ""}>Aucun</option>
              </select>
            </div>
            <div class="form-group">
              <label>Permis Port d'Arme (PPA)</label>
              <select id="cit-ppa">
                <option value="Aucun" ${!c.weaponLicense || c.weaponLicense === "Aucun" ? "selected" : ""}>Aucun</option>
                <option value="Valide" ${c.weaponLicense === "Valide" ? "selected" : ""}>Valide</option>
                <option value="Révoqué" ${c.weaponLicense === "Révoqué" ? "selected" : ""}>Révoqué</option>
              </select>
            </div>
          </div>
          <div class="form-group">
            <label>Notes internes de police</label>
            <textarea id="cit-notes" placeholder="Signes distinctifs, comportement, associés...">${escapeHtml(c.notes || "")}</textarea>
          </div>
          <div class="action-group">
            <button type="submit" class="btn btn-primary">${existing ? "Enregistrer les modifications" : "Créer la fiche"}</button>
            ${existing ? `<button type="button" class="btn btn-secondary" id="btn-cancel-cit">Annuler</button>` : ""}
          </div>
        </form>
      </div>
    </div>
  `;

  const pasteZone = createImagePasteZone(document.getElementById("cit-photo-paste"), c.photoUrl || "", "Faites Ctrl+V pour coller le mugshot");

  if (existing) {
    document.getElementById("btn-cancel-cit").addEventListener("click", () => {
      showCitizenDetail(existing, ctx, canWarrant, canDelete);
    });
  }

  document.getElementById("citizen-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      firstName: document.getElementById("cit-fn").value.trim(),
      lastName: document.getElementById("cit-ln").value.trim(),
      dob: document.getElementById("cit-dob").value,
      phone: document.getElementById("cit-phone").value.trim(),
      job: document.getElementById("cit-job").value.trim(),
      photoUrl: pasteZone.getValue(),
      driverLicense: document.getElementById("cit-driver").value,
      weaponLicense: document.getElementById("cit-ppa").value,
      notes: document.getElementById("cit-notes").value.trim(),
      updatedAt: serverTimestamp()
    };

    try {
      if (existing) {
        await updateDoc(doc(db, "citizens", existing.id), payload);
        showToast("Fiche citoyen mise à jour.", "success");
      } else {
        const ref = await addDoc(collection(db, "citizens"), {
          ...payload,
          wanted: false,
          warrantReason: "",
          createdAt: serverTimestamp()
        });
        selectedCitizenId = ref.id;
        showToast("Nouveau citoyen enregistré.", "success");
      }
    } catch (err) {
      console.error(err);
      showToast("Erreur lors de l'enregistrement.", "error");
    }
  });
}

async function showCitizenDetail(c, ctx, canWarrant, canDelete) {
  selectedCitizenId = c.id;
  document.querySelectorAll(".citizen-list-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.id === c.id);
  });

  const area = document.getElementById("citizen-detail-area");

  // Charger son casier (rapports où il est lié)
  let reportsHtml = `<p style="color:var(--text-muted); font-size:0.84rem;">Chargement du casier...</p>`;

  area.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div style="display:flex; align-items:center; gap:10px;">
          <h3>${escapeHtml(c.firstName)} ${escapeHtml(c.lastName)}</h3>
          ${c.wanted ? `<span class="badge-pill red">MANDAT / BOLO ACTIF</span>` : `<span class="badge-pill green">AUCUN MANDAT</span>`}
        </div>
        <div class="action-group">
          <button class="btn btn-secondary btn-sm" id="btn-edit-cit">Modifier</button>
          ${canDelete ? `<button class="btn btn-danger btn-sm" id="btn-del-cit">Supprimer</button>` : ""}
        </div>
      </div>

      <div class="panel-body">
        <div style="display:flex; gap:18px; align-items:flex-start; margin-bottom:18px; flex-wrap:wrap;">
          <div class="mugshot-box">
            ${c.photoUrl ? `<img src="${escapeHtml(c.photoUrl)}" alt="Mugshot" />` : "SANS PHOTO"}
          </div>
          <div style="flex:1; min-width:220px; display:grid; grid-template-columns:1fr 1fr; gap:10px; font-size:0.86rem;">
            <div><span style="color:var(--text-muted);">Naissance :</span> <strong>${escapeHtml(c.dob || "—")}</strong></div>
            <div><span style="color:var(--text-muted);">Téléphone :</span> <strong>${escapeHtml(c.phone || "—")}</strong></div>
            <div><span style="color:var(--text-muted);">Profession :</span> <strong>${escapeHtml(c.job || "—")}</strong></div>
            <div><span style="color:var(--text-muted);">Permis conduire :</span> <span class="badge-pill ${c.driverLicense === "Valide" ? "green" : "gray"}">${escapeHtml(c.driverLicense || "Aucun")}</span></div>
            <div><span style="color:var(--text-muted);">Port d'arme (PPA) :</span> <span class="badge-pill ${c.weaponLicense === "Valide" ? "gold" : "gray"}">${escapeHtml(c.weaponLicense || "Aucun")}</span></div>
          </div>
        </div>

        ${c.wanted ? `
          <div class="alert-box error" style="display:block;">
            <strong>AVIS DE RECHERCHE / MANDAT :</strong> ${escapeHtml(c.warrantReason || "Motif non précisé")}
          </div>
        ` : ""}

        ${canWarrant ? `
          <div style="background:var(--bg-input); border:1px solid var(--border-subtle); border-radius:8px; padding:12px; margin-bottom:18px;">
            <label>Gestion Mandat d'arrêt / BOLO</label>
            <div style="display:flex; gap:8px;">
              <input type="text" id="warrant-reason-input" value="${escapeHtml(c.warrantReason || "")}" placeholder="Motif du mandat (ex: Fuite après braquage Fleeca)" />
              <button class="btn btn-sm ${c.wanted ? "btn-success" : "btn-danger"}" id="btn-toggle-warrant" style="white-space:nowrap;">
                ${c.wanted ? "Lever le mandat" : "Émettre Mandat"}
              </button>
            </div>
          </div>
        ` : ""}

        <div style="margin-bottom:18px;">
          <label>Notes de police</label>
          <div style="background:var(--bg-input); padding:10px 12px; border-radius:8px; font-size:0.86rem; color:var(--text-secondary); white-space:pre-wrap;">${escapeHtml(c.notes || "Aucune note enregistrée.")}</div>
        </div>

        <div>
          <label>Casier Judiciaire (Rapports liés)</label>
          <div id="citizen-criminal-record">${reportsHtml}</div>
        </div>
      </div>
    </div>
  `;

  document.getElementById("btn-edit-cit").addEventListener("click", () => showCitizenForm(c, ctx, canWarrant, canDelete));

  if (canDelete) {
    document.getElementById("btn-del-cit").addEventListener("click", async () => {
      if (!confirm(`Supprimer définitivement la fiche de ${c.firstName} ${c.lastName} ?`)) return;
      await deleteDoc(doc(db, "citizens", c.id));
      selectedCitizenId = null;
      area.innerHTML = `<div class="panel"><div class="panel-body" style="text-align:center; padding:40px; color:var(--text-secondary);">Fiche supprimée.</div></div>`;
      showToast("Fiche citoyen supprimée.", "success");
    });
  }

  if (canWarrant) {
    document.getElementById("btn-toggle-warrant").addEventListener("click", async () => {
      const reason = document.getElementById("warrant-reason-input").value.trim();
      const nextWanted = !c.wanted;
      await updateDoc(doc(db, "citizens", c.id), {
        wanted: nextWanted,
        warrantReason: nextWanted ? (reason || "Mandat d'arrêt actif") : "",
        warrantUpdatedBy: `#${ctx.officer.badgeNumber}`
      });
      showToast(nextWanted ? "Mandat d'arrêt émis !" : "Mandat levé.", nextWanted ? "error" : "success");
    });
  }

  // Charger les rapports liés à ce citoyen
  const recEl = document.getElementById("citizen-criminal-record");
  try {
    const snap = await getDocs(query(collection(db, "reports"), where("suspectId", "==", c.id)));
    if (snap.empty) {
      recEl.innerHTML = `<div style="background:var(--bg-input); padding:12px; border-radius:8px; font-size:0.84rem; color:var(--text-muted);">Casier vierge — Aucun rapport enregistré.</div>`;
    } else {
      const items = [];
      snap.forEach((d) => items.push(d.data()));
      recEl.innerHTML = items.map((r) => `
        <div style="background:var(--bg-input); border:1px solid var(--border-subtle); border-radius:8px; padding:10px 12px; margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:4px;">
            <strong>${escapeHtml(r.title)}</strong>
            <span style="color:var(--text-muted);">${formatDate(r.createdAt)}</span>
          </div>
          <div style="font-size:0.78rem; color:var(--accent-gold); margin-bottom:4px;">
            Amende : $${r.totalFine || 0} • Prison : ${r.totalJail || 0} mois • Officier : ${escapeHtml(r.authorName || "")}
          </div>
          <div style="font-size:0.8rem; color:var(--text-secondary);">${(r.charges || []).map((ch) => escapeHtml(ch)).join(", ") || "Aucune charge"}</div>
        </div>
      `).join("");
    }
  } catch (err) {
    recEl.innerHTML = `<div style="color:var(--text-muted); font-size:0.82rem;">Impossible de charger le casier.</div>`;
  }
}

export function cleanupCitizens() {
  if (unsubCitizens) { unsubCitizens(); unsubCitizens = null; }
  selectedCitizenId = null;
}

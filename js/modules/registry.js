// Module 5 : Registre Armes (n° de série) & Véhicules (plaques)
import { db } from "../config/firebase.js";
import { hasActionPermission } from "../config/ranks.js";
import { escapeHtml, showToast } from "../core/utils.js";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubWeapons = null;
let unsubVehicles = null;

export function renderRegistry(container, ctx) {
  cleanupRegistry();

  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div style="margin-bottom:18px;">
      <div class="sub-tabs">
        <button type="button" class="sub-tab active" data-regtab="weapons">Registre des Armes</button>
        <button type="button" class="sub-tab" data-regtab="vehicles">Registre des Véhicules</button>
      </div>
    </div>

    <!-- ARMES -->
    <div id="reg-tab-weapons" class="two-col">
      <div class="panel">
        <div class="panel-header"><h3>Enregistrer une Arme</h3></div>
        <div class="panel-body">
          <form id="weapon-form">
            <div class="form-group">
              <label>Numéro de série</label>
              <input type="text" id="wpn-serial" placeholder="Ex: LSPD-88412-X" required />
            </div>
            <div class="form-group">
              <label>Modèle / Type</label>
              <input type="text" id="wpn-model" placeholder="Ex: Glock 17, Pistolet 9mm, Pompe..." required />
            </div>
            <div class="form-group">
              <label>Propriétaire / Détenteur</label>
              <input type="text" id="wpn-owner" placeholder="Ex: John Doe (ou Inconnu)" required />
            </div>
            <div class="form-group">
              <label>Statut</label>
              <select id="wpn-status">
                <option value="Enregistrée (Légale)">Enregistrée (Légale)</option>
                <option value="Volée">Volée</option>
                <option value="Saisie / Scellé">Saisie / Scellé</option>
                <option value="Illégale">Illégale</option>
              </select>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Enregistrer l'arme</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Base de données Armes</h3>
          <input type="text" id="wpn-search" placeholder="Chercher n° série ou propriétaire..." style="max-width:260px; padding:6px 10px;" />
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>N° Série</th><th>Modèle</th><th>Propriétaire</th><th>Statut</th><th>Action</th></tr>
            </thead>
            <tbody id="weapons-tbody"></tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- VÉHICULES -->
    <div id="reg-tab-vehicles" class="two-col hidden">
      <div class="panel">
        <div class="panel-header"><h3>Enregistrer un Véhicule</h3></div>
        <div class="panel-body">
          <form id="vehicle-form">
            <div class="form-group">
              <label>Plaque d'immatriculation</label>
              <input type="text" id="veh-plate" placeholder="Ex: 48KLP902" required />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Modèle</label>
                <input type="text" id="veh-model" placeholder="Ex: Buffalo STX" required />
              </div>
              <div class="form-group">
                <label>Couleur</label>
                <input type="text" id="veh-color" placeholder="Ex: Noir mat" />
              </div>
            </div>
            <div class="form-group">
              <label>Propriétaire</label>
              <input type="text" id="veh-owner" placeholder="Ex: Alex Carter" required />
            </div>
            <div class="form-group">
              <label>Statut</label>
              <select id="veh-status">
                <option value="En règle">En règle</option>
                <option value="Volé / BOLO">Volé / BOLO</option>
                <option value="Fourrière">Fourrière</option>
              </select>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Enregistrer le véhicule</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Base de données Véhicules</h3>
          <input type="text" id="veh-search" placeholder="Chercher plaque, modèle ou nom..." style="max-width:260px; padding:6px 10px;" />
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Plaque</th><th>Modèle / Couleur</th><th>Propriétaire</th><th>Statut</th><th>Action</th></tr>
            </thead>
            <tbody id="vehicles-tbody"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  // Sous-onglets
  container.querySelectorAll(".sub-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".sub-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const t = btn.dataset.regtab;
      document.getElementById("reg-tab-weapons").classList.toggle("hidden", t !== "weapons");
      document.getElementById("reg-tab-vehicles").classList.toggle("hidden", t !== "vehicles");
    });
  });

  // Ajout Arme
  document.getElementById("weapon-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await addDoc(collection(db, "weapons"), {
      serial: document.getElementById("wpn-serial").value.trim().toUpperCase(),
      model: document.getElementById("wpn-model").value.trim(),
      owner: document.getElementById("wpn-owner").value.trim(),
      status: document.getElementById("wpn-status").value,
      createdBy: `#${ctx.officer.badgeNumber}`,
      createdAt: serverTimestamp()
    });
    e.target.reset();
    showToast("Arme ajoutée au registre.", "success");
  });

  // Ajout Véhicule
  document.getElementById("vehicle-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await addDoc(collection(db, "vehicles"), {
      plate: document.getElementById("veh-plate").value.trim().toUpperCase(),
      model: document.getElementById("veh-model").value.trim(),
      color: document.getElementById("veh-color").value.trim(),
      owner: document.getElementById("veh-owner").value.trim(),
      status: document.getElementById("veh-status").value,
      createdBy: `#${ctx.officer.badgeNumber}`,
      createdAt: serverTimestamp()
    });
    e.target.reset();
    showToast("Véhicule ajouté au registre.", "success");
  });

  // Liste Armes temps réel
  let weaponsCache = [];
  const renderWeapons = () => {
    const tbody = document.getElementById("weapons-tbody");
    if (!tbody) return;
    const f = (document.getElementById("wpn-search")?.value || "").toLowerCase();
    const list = weaponsCache.filter((w) => `${w.serial} ${w.model} ${w.owner}`.toLowerCase().includes(f));

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Aucune arme enregistrée.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((w) => {
      const cls = w.status.includes("Légale") ? "green" : w.status === "Volée" || w.status === "Illégale" ? "red" : "gold";
      return `
        <tr>
          <td><strong>${escapeHtml(w.serial)}</strong></td>
          <td>${escapeHtml(w.model)}</td>
          <td>${escapeHtml(w.owner)}</td>
          <td><span class="badge-pill ${cls}">${escapeHtml(w.status)}</span></td>
          <td>
            <div class="action-group">
              <button class="btn btn-warning btn-sm btn-flag-wpn" data-id="${w.id}" data-status="${escapeHtml(w.status)}">
                ${w.status === "Volée" ? "Rétablir" : "Signaler volée"}
              </button>
              ${canDelete ? `<button class="btn btn-danger btn-sm btn-del-wpn" data-id="${w.id}">Suppr.</button>` : ""}
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".btn-flag-wpn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = btn.dataset.status === "Volée" ? "Enregistrée (Légale)" : "Volée";
        await updateDoc(doc(db, "weapons", btn.dataset.id), { status: next });
        showToast(`Statut arme passé en : ${next}`, "info");
      });
    });

    tbody.querySelectorAll(".btn-del-wpn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer cette arme du registre ?")) return;
        await deleteDoc(doc(db, "weapons", btn.dataset.id));
        showToast("Arme supprimée.", "success");
      });
    });
  };

  document.getElementById("wpn-search").addEventListener("input", renderWeapons);
  unsubWeapons = onSnapshot(query(collection(db, "weapons"), orderBy("createdAt", "desc")), (snap) => {
    weaponsCache = [];
    snap.forEach((d) => weaponsCache.push({ id: d.id, ...d.data() }));
    renderWeapons();
  });

  // Liste Véhicules temps réel
  let vehiclesCache = [];
  const renderVehicles = () => {
    const tbody = document.getElementById("vehicles-tbody");
    if (!tbody) return;
    const f = (document.getElementById("veh-search")?.value || "").toLowerCase();
    const list = vehiclesCache.filter((v) => `${v.plate} ${v.model} ${v.owner}`.toLowerCase().includes(f));

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Aucun véhicule enregistré.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((v) => {
      const cls = v.status === "En règle" ? "green" : v.status.includes("Volé") ? "red" : "gold";
      return `
        <tr>
          <td><span class="badge-pill">${escapeHtml(v.plate)}</span></td>
          <td><strong>${escapeHtml(v.model)}</strong> ${v.color ? `(${escapeHtml(v.color)})` : ""}</td>
          <td>${escapeHtml(v.owner)}</td>
          <td><span class="badge-pill ${cls}">${escapeHtml(v.status)}</span></td>
          <td>
            <div class="action-group">
              <button class="btn btn-warning btn-sm btn-flag-veh" data-id="${v.id}" data-status="${escapeHtml(v.status)}">
                ${v.status.includes("Volé") ? "En règle" : "BOLO Volé"}
              </button>
              ${canDelete ? `<button class="btn btn-danger btn-sm btn-del-veh" data-id="${v.id}">Suppr.</button>` : ""}
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".btn-flag-veh").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const next = btn.dataset.status.includes("Volé") ? "En règle" : "Volé / BOLO";
        await updateDoc(doc(db, "vehicles", btn.dataset.id), { status: next });
        showToast(`Statut véhicule : ${next}`, "info");
      });
    });

    tbody.querySelectorAll(".btn-del-veh").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer ce véhicule du registre ?")) return;
        await deleteDoc(doc(db, "vehicles", btn.dataset.id));
        showToast("Véhicule supprimé.", "success");
      });
    });
  };

  document.getElementById("veh-search").addEventListener("input", renderVehicles);
  unsubVehicles = onSnapshot(query(collection(db, "vehicles"), orderBy("createdAt", "desc")), (snap) => {
    vehiclesCache = [];
    snap.forEach((d) => vehiclesCache.push({ id: d.id, ...d.data() }));
    renderVehicles();
  });
}

export function cleanupRegistry() {
  if (unsubWeapons) { unsubWeapons(); unsubWeapons = null; }
  if (unsubVehicles) { unsubVehicles(); unsubVehicles = null; }
}

// Module Administration : Gestion des effectifs et des grades (Command+)
import { db } from "../config/firebase.js";
import { LSPD_RANKS, hasPermission } from "../config/ranks.js";
import { showToast } from "../core/auth.js";
import {
  collection,
  getDocs,
  doc,
  updateDoc,
  orderBy,
  query
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export async function renderAdmin(container, currentOfficer) {
  if (!hasPermission(currentOfficer, "admin")) {
    container.innerHTML = `
      <div class="panel">
        <div class="placeholder-box">
          <h3>Accès restreint — Command Staff uniquement</h3>
          <p>Votre grade actuel ne dispose pas des accréditations nécessaires pour gérer les effectifs du LSPD.</p>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <h3>Gestion des Effectifs & Grades LSPD</h3>
        <button class="btn btn-secondary btn-sm" id="btn-refresh-roster">Actualiser</button>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Matricule</th>
              <th>Nom</th>
              <th>Indicatif</th>
              <th>Grade</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody id="admin-roster-tbody">
            <tr><td colspan="5" style="text-align:center; color: var(--text-secondary);">Chargement des effectifs...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  const loadRoster = async () => {
    const tbody = document.getElementById("admin-roster-tbody");
    const snap = await getDocs(query(collection(db, "officers"), orderBy("badgeNumber")));
    const rows = [];

    snap.forEach((docSnap) => {
      const off = docSnap.data();
      const options = LSPD_RANKS.map(
        (r) => `<option value="${r.id}" ${off.rankId === r.id ? "selected" : ""}>${r.label}</option>`
      ).join("");

      rows.push(`
        <tr>
          <td><span class="badge-pill">#${off.badgeNumber}</span></td>
          <td>${off.firstName} ${off.lastName}</td>
          <td>
            <input type="text" class="callsign-input" data-uid="${off.uid}" value="${off.callsign || ""}" style="max-width: 130px; padding: 6px 8px;">
          </td>
          <td>
            <select class="rank-select" data-uid="${off.uid}" style="max-width: 210px; padding: 6px 8px;">
              ${options}
            </select>
          </td>
          <td>
            <button class="btn btn-primary btn-sm btn-save-officer" data-uid="${off.uid}">Enregistrer</button>
          </td>
        </tr>
      `);
    });

    tbody.innerHTML = rows.join("");

    tbody.querySelectorAll(".btn-save-officer").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const uid = btn.dataset.uid;
        const rankId = tbody.querySelector(`.rank-select[data-uid="${uid}"]`).value;
        const callsign = tbody.querySelector(`.callsign-input[data-uid="${uid}"]`).value.trim().toUpperCase();

        btn.disabled = true;
        try {
          await updateDoc(doc(db, "officers", uid), { rankId, callsign });
          showToast("Profil de l'officier mis à jour.", "success");
        } catch (err) {
          console.error(err);
          showToast("Erreur lors de la mise à jour.", "error");
        } finally {
          btn.disabled = false;
        }
      });
    });
  };

  document.getElementById("btn-refresh-roster").addEventListener("click", loadRoster);
  await loadRoster();
}

// Module Demandes de PPA Civil (Permis Port d'Arme) — Lié au Portail Citoyen
import { db } from "../config/firebase.js";
import { getRankLevel, isHighAdmin, hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, updateDoc, deleteDoc, doc, getDocs,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubPpa = null;

export function renderPpa(container, ctx) {
  cleanupPpa();

  const level = getRankLevel(ctx.officer, ctx.ranks);
  const canManage = level >= 6 || isHighAdmin(ctx.officer);
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3>Demandes de Permis Port d'Arme (PPA Civil)</h3>
          <div class="form-hint">Demandes déposées depuis <code>citoyen.html</code>. Approuver une demande met automatiquement le PPA du citoyen en <strong>Valide</strong> s'il existe dans la base.</div>
        </div>
        <select id="ppa-filter" style="max-width:160px; padding:6px 10px; font-size:0.8rem;">
          <option value="all">Tous les statuts</option>
          <option value="En attente">En attente</option>
          <option value="Approuvé">Approuvés</option>
          <option value="Refusé">Refusés</option>
        </select>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr><th>Date</th><th>Demandeur</th><th>Téléphone / Métier</th><th>Motif de la demande</th><th>Statut</th>${canManage ? `<th>Actions</th>` : ""}</tr>
          </thead>
          <tbody id="ppa-tbody">
            <tr><td colspan="${canManage ? 6 : 5}" style="text-align:center; color:var(--text-secondary);">Chargement des demandes PPA...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  let cache = [];
  const renderRows = () => {
    const tbody = document.getElementById("ppa-tbody");
    if (!tbody) return;
    const f = document.getElementById("ppa-filter")?.value || "all";
    const list = f === "all" ? cache : cache.filter((p) => p.status === f);

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="${canManage ? 6 : 5}" style="text-align:center; color:var(--text-secondary); padding:26px;">Aucune demande de PPA trouvée.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((p) => {
      const cls = p.status === "Approuvé" ? "green" : p.status === "Refusé" ? "red" : "gold";
      return `
        <tr>
          <td style="font-size:0.76rem; color:var(--text-muted); white-space:nowrap;">${formatDate(p.createdAt)}</td>
          <td><strong>${escapeHtml(p.fullName)}</strong></td>
          <td style="font-size:0.8rem;">
            <div>Tél : ${escapeHtml(p.phone || "—")}</div>
            <div style="color:var(--text-muted);">${escapeHtml(p.job || "Civil")}</div>
          </td>
          <td style="font-size:0.8rem; color:var(--text-secondary); max-width:300px;">${escapeHtml(p.reason || "")}</td>
          <td>
            <span class="badge-pill ${cls}">${escapeHtml(p.status)}</span>
            ${p.reviewedBy ? `<div style="font-size:0.7rem; color:var(--text-muted); margin-top:3px;">Par ${escapeHtml(p.reviewedBy)}</div>` : ""}
          </td>
          ${canManage ? `
            <td>
              <div class="action-group">
                ${p.status === "En attente" ? `
                  <button class="btn btn-success btn-sm btn-ppa-act" data-id="${p.id}" data-st="Approuvé" data-name="${escapeHtml(p.fullName)}">Valider PPA</button>
                  <button class="btn btn-warning btn-sm btn-ppa-act" data-id="${p.id}" data-st="Refusé" data-name="${escapeHtml(p.fullName)}">Refuser</button>
                ` : ""}
                ${canDelete ? `<button class="btn btn-danger btn-sm btn-ppa-del" data-id="${p.id}">Suppr.</button>` : ""}
              </div>
            </td>
          ` : ""}
        </tr>
      `;
    }).join("");

    if (canManage) {
      tbody.querySelectorAll(".btn-ppa-act").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const st = btn.dataset.st;
          const name = btn.dataset.name;
          await updateDoc(doc(db, "ppa_requests", btn.dataset.id), {
            status: st,
            reviewedBy: `#${ctx.officer.badgeNumber}`,
            reviewedAt: serverTimestamp()
          });

          // Si approuvé, tenter de mettre à jour la fiche citoyen automatiquement
          if (st === "Approuvé") {
            try {
              const citSnap = await getDocs(collection(db, "citizens"));
              const targetLower = name.trim().toLowerCase();
              for (const d of citSnap.docs) {
                const c = d.data();
                if (`${c.firstName} ${c.lastName}`.trim().toLowerCase() === targetLower) {
                  await updateDoc(doc(db, "citizens", d.id), { weaponLicense: "Valide" });
                  break;
                }
              }
            } catch (_) {}
          }

          logAudit(ctx.officer, `PPA Civil ${st}`, name);
          showToast(`Demande PPA de ${name} : ${st}`, "success");
        });
      });

      tbody.querySelectorAll(".btn-ppa-del").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Supprimer cette demande PPA ?")) return;
          await deleteDoc(doc(db, "ppa_requests", btn.dataset.id));
          showToast("Demande supprimée.", "info");
        });
      });
    }
  };

  document.getElementById("ppa-filter").addEventListener("change", renderRows);
  unsubPpa = onSnapshot(query(collection(db, "ppa_requests"), orderBy("createdAt", "desc")), (snap) => {
    cache = [];
    snap.forEach((d) => cache.push({ id: d.id, ...d.data() }));
    renderRows();
  });
}

export function cleanupPpa() {
  if (unsubPpa) { unsubPpa(); unsubPpa = null; }
}

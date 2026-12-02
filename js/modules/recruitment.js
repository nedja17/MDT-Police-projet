// Module Recrutement & Académie (Candidatures déposées via citoyen.html)
import { db } from "../config/firebase.js";
import { getRankLevel, isHighAdmin, officerHasRole, hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, updateDoc, deleteDoc, doc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubApps = null;

export function renderRecruitment(container, ctx) {
  cleanupRecruitment();

  const level = getRankLevel(ctx.officer, ctx.ranks);
  const canManage = level >= 6 || officerHasRole(ctx.officer, "fto") || isHighAdmin(ctx.officer);
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3>Recrutement & Académie LSPD / LSSD</h3>
          <div class="form-hint">Candidatures déposées en ligne depuis le Portail Public Citoyen (<code>citoyen.html</code>).</div>
        </div>
        <select id="rec-filter" style="max-width:160px; padding:6px 10px; font-size:0.8rem;">
          <option value="all">Tous les statuts</option>
          <option value="En attente">En attente</option>
          <option value="Entretien prévu">Entretien prévu</option>
          <option value="Acceptée">Acceptées</option>
          <option value="Refusée">Refusées</option>
        </select>
      </div>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Candidat</th>
              <th>Âge / Tél / Discord</th>
              <th>Motivations & Expérience</th>
              <th>Statut & Note FTO</th>
              ${canManage ? `<th>Actions</th>` : ""}
            </tr>
          </thead>
          <tbody id="recruitment-tbody">
            <tr><td colspan="${canManage ? 6 : 5}" style="text-align:center; color:var(--text-secondary);">Chargement des candidatures...</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  `;

  let cache = [];
  const renderRows = () => {
    const tbody = document.getElementById("recruitment-tbody");
    if (!tbody) return;
    const f = document.getElementById("rec-filter")?.value || "all";
    const list = f === "all" ? cache : cache.filter((a) => a.status === f);

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="${canManage ? 6 : 5}" style="text-align:center; color:var(--text-secondary); padding:28px;">Aucune candidature trouvée.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((a) => {
      const cls = a.status === "Acceptée" ? "green" : a.status === "Refusée" ? "red" : a.status === "Entretien prévu" ? "blue" : "gold";
      return `
        <tr>
          <td style="font-size:0.76rem; color:var(--text-muted); white-space:nowrap;">${formatDate(a.createdAt)}</td>
          <td>
            <strong>${escapeHtml(a.fullName)}</strong>
            <div><span class="badge-pill">${escapeHtml(a.department || "LSPD")}</span></div>
          </td>
          <td style="font-size:0.8rem;">
            <div>Âge : <strong>${escapeHtml(a.age || "—")}</strong></div>
            <div>Tél : ${escapeHtml(a.phone || "—")}</div>
            <div style="color:var(--accent-secondary);">${escapeHtml(a.discord || "—")}</div>
          </td>
          <td style="font-size:0.8rem; color:var(--text-secondary); max-width:300px; white-space:pre-wrap;">${escapeHtml(a.motivation || "")}</td>
          <td>
            <span class="badge-pill ${cls}">${escapeHtml(a.status)}</span>
            ${a.ftoNote ? `<div style="font-size:0.74rem; color:var(--text-muted); margin-top:4px;">Note : ${escapeHtml(a.ftoNote)}</div>` : ""}
          </td>
          ${canManage ? `
            <td>
              <div class="action-group" style="flex-direction:column; align-items:stretch;">
                <input type="text" class="rec-note-inp" data-id="${a.id}" value="${escapeHtml(a.ftoNote || "")}" placeholder="Note FTO / Entretien..." style="padding:4px 7px; font-size:0.76rem;" />
                <div class="action-group">
                  <button class="btn btn-secondary btn-sm btn-rec-act" data-id="${a.id}" data-st="Entretien prévu" data-name="${escapeHtml(a.fullName)}">Entretien</button>
                  <button class="btn btn-success btn-sm btn-rec-act" data-id="${a.id}" data-st="Acceptée" data-name="${escapeHtml(a.fullName)}">Accepter</button>
                  <button class="btn btn-danger btn-sm btn-rec-act" data-id="${a.id}" data-st="Refusée" data-name="${escapeHtml(a.fullName)}">Refuser</button>
                  ${canDelete ? `<button class="btn btn-danger btn-sm btn-rec-del" data-id="${a.id}">X</button>` : ""}
                </div>
              </div>
            </td>
          ` : ""}
        </tr>
      `;
    }).join("");

    if (canManage) {
      tbody.querySelectorAll(".btn-rec-act").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.id;
          const note = tbody.querySelector(`.rec-note-inp[data-id="${id}"]`)?.value.trim() || "";
          await updateDoc(doc(db, "applications", id), {
            status: btn.dataset.st,
            ftoNote: note,
            reviewedBy: `#${ctx.officer.badgeNumber}`,
            reviewedAt: serverTimestamp()
          });
          logAudit(ctx.officer, `Candidature ${btn.dataset.st}`, btn.dataset.name, note);
          showToast(`Candidature de ${btn.dataset.name} : ${btn.dataset.st}`, "success");
        });
      });

      tbody.querySelectorAll(".btn-rec-del").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Supprimer cette candidature ?")) return;
          await deleteDoc(doc(db, "applications", btn.dataset.id));
          showToast("Candidature supprimée.", "info");
        });
      });
    }
  };

  document.getElementById("rec-filter").addEventListener("change", renderRows);
  unsubApps = onSnapshot(query(collection(db, "applications"), orderBy("createdAt", "desc")), (snap) => {
    cache = [];
    snap.forEach((d) => cache.push({ id: d.id, ...d.data() }));
    renderRows();
  });
}

export function cleanupRecruitment() {
  if (unsubApps) { unsubApps(); unsubApps = null; }
}

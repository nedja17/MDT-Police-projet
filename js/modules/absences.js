// Module Demandes d'Absences / Congés (LOA) — Lié au Planning Dispatch
import { db } from "../config/firebase.js";
import { getRankById, getRankLevel, isHighAdmin, hasActionPermission } from "../config/ranks.js";
import { escapeHtml, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, addDoc, updateDoc, deleteDoc, doc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubAbsences = null;

export function renderAbsences(container, ctx) {
  cleanupAbsences();

  const level = getRankLevel(ctx.officer, ctx.ranks);
  const canApprove = level >= 6 || isHighAdmin(ctx.officer);
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  const today = new Date().toISOString().slice(0, 10);

  container.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-header"><h3>Déclarer une Absence (LOA)</h3></div>
        <div class="panel-body">
          <form id="absence-form">
            <div class="form-row">
              <div class="form-group">
                <label>Date de début</label>
                <input type="date" id="abs-start" value="${today}" required />
              </div>
              <div class="form-group">
                <label>Date de fin</label>
                <input type="date" id="abs-end" value="${today}" required />
              </div>
            </div>
            <div class="form-group">
              <label>Motif de l'absence</label>
              <textarea id="abs-reason" placeholder="Vacances, examens, indisponibilité HRP..." required></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Envoyer la demande d'absence</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Demandes d'Absences & Congés (LOA)</h3>
          <select id="abs-filter" style="max-width:155px; padding:6px 8px; font-size:0.8rem;">
            <option value="all">Tous les statuts</option>
            <option value="En attente">En attente</option>
            <option value="Approuvée">Approuvées</option>
            <option value="Refusée">Refusées</option>
          </select>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Officier</th><th>Période</th><th>Motif</th><th>Statut</th><th>Actions</th></tr>
            </thead>
            <tbody id="absences-tbody">
              <tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Chargement...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.getElementById("absence-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const startDate = document.getElementById("abs-start").value;
    const endDate = document.getElementById("abs-end").value;
    const reason = document.getElementById("abs-reason").value.trim();
    const rank = getRankById(ctx.officer.rankId, ctx.ranks);

    await addDoc(collection(db, "absences"), {
      uid: ctx.officer.uid,
      officerName: `${ctx.officer.firstName} ${ctx.officer.lastName}`,
      badgeNumber: ctx.officer.badgeNumber,
      rankBadge: rank.badge,
      startDate,
      endDate,
      reason,
      status: "En attente",
      createdAt: serverTimestamp()
    });
    e.target.reset();
    document.getElementById("abs-start").value = today;
    document.getElementById("abs-end").value = today;
    showToast("Demande d'absence envoyée.", "success");
  });

  let cache = [];
  const renderRows = () => {
    const tbody = document.getElementById("absences-tbody");
    if (!tbody) return;
    const f = document.getElementById("abs-filter")?.value || "all";
    const list = f === "all" ? cache : cache.filter((a) => a.status === f);

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-secondary); padding:26px;">Aucune demande d'absence.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((a) => {
      const cls = a.status === "Approuvée" ? "green" : a.status === "Refusée" ? "red" : "gold";
      const isMine = a.uid === ctx.officer.uid;
      return `
        <tr>
          <td>
            <strong>${escapeHtml(a.officerName)}</strong>
            <div><span class="badge-pill">#${escapeHtml(a.badgeNumber)}</span> <span style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(a.rankBadge || "")}</span></div>
          </td>
          <td style="white-space:nowrap; font-size:0.82rem;">
            Du <strong>${escapeHtml(a.startDate)}</strong><br/>au <strong>${escapeHtml(a.endDate)}</strong>
          </td>
          <td style="font-size:0.82rem; color:var(--text-secondary); max-width:260px;">${escapeHtml(a.reason)}</td>
          <td><span class="badge-pill ${cls}">${escapeHtml(a.status)}</span></td>
          <td>
            <div class="action-group">
              ${canApprove && a.status === "En attente" ? `
                <button class="btn btn-success btn-sm btn-abs-status" data-id="${a.id}" data-st="Approuvée" data-name="${escapeHtml(a.officerName)}">Approuver</button>
                <button class="btn btn-warning btn-sm btn-abs-status" data-id="${a.id}" data-st="Refusée" data-name="${escapeHtml(a.officerName)}">Refuser</button>
              ` : ""}
              ${(canDelete || isMine) ? `<button class="btn btn-danger btn-sm btn-del-abs" data-id="${a.id}">Suppr.</button>` : ""}
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".btn-abs-status").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await updateDoc(doc(db, "absences", btn.dataset.id), {
          status: btn.dataset.st,
          reviewedBy: `#${ctx.officer.badgeNumber}`
        });
        logAudit(ctx.officer, `Absence ${btn.dataset.st}`, btn.dataset.name);
        showToast(`Demande ${btn.dataset.st.toLowerCase()}.`, "success");
      });
    });

    tbody.querySelectorAll(".btn-del-abs").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer cette demande d'absence ?")) return;
        await deleteDoc(doc(db, "absences", btn.dataset.id));
        showToast("Demande supprimée.", "info");
      });
    });
  };

  document.getElementById("abs-filter").addEventListener("change", renderRows);
  unsubAbsences = onSnapshot(query(collection(db, "absences"), orderBy("createdAt", "desc")), (snap) => {
    cache = [];
    snap.forEach((d) => cache.push({ id: d.id, ...d.data() }));
    renderRows();
  });
}

export function cleanupAbsences() {
  if (unsubAbsences) { unsubAbsences(); unsubAbsences = null; }
}

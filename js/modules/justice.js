// Module Espace Justice / Procureur (DOJ) — Mandats de Perquisition & Validation
import { db } from "../config/firebase.js";
import { isHighAdmin, officerHasRole, hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import { logAudit, printOfficialDocument } from "../core/audit.js";
import {
  collection, addDoc, updateDoc, deleteDoc, doc, getDocs,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubWarrants = null;

export async function renderJustice(container, ctx) {
  cleanupJustice();

  const isDOJ = officerHasRole(ctx.officer, "doj") || isHighAdmin(ctx.officer);
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  const evSnap = await getDocs(query(collection(db, "evidence_cases"), orderBy("createdAt", "desc")));
  const cases = evSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  container.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-header"><h3>Demander un Mandat au Procureur (DOJ)</h3></div>
        <div class="panel-body">
          <form id="warrant-req-form">
            <div class="form-group">
              <label>Type de mandat</label>
              <select id="wr-type">
                <option value="Mandat de perquisition">Mandat de perquisition (Domicile / Entrepôt)</option>
                <option value="Mandat d'arrêt fédéral">Mandat d'arrêt / Interpellation</option>
                <option value="Commission rogatoire DOA">Commission rogatoire (DOA / Écoutes)</option>
                <option value="Saisie bancaire / Biens">Saisie de comptes & biens</option>
              </select>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Cible (Nom / Gang / Adresse)</label>
                <input type="text" id="wr-target" placeholder="Ex: Entrepôt La Mesa / John Doe" required />
              </div>
              <div class="form-group">
                <label>Dossier de preuves lié</label>
                <select id="wr-case">
                  <option value="">— Aucun dossier lié —</option>
                  ${cases.map((c) => `<option value="${escapeHtml(c.title)}">${escapeHtml(c.title)}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="form-group">
              <label>Motifs & Éléments à charge pour le Procureur</label>
              <textarea id="wr-reason" placeholder="Preuves réunies, témoignages, justification légale..." required></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Soumettre au Bureau du Procureur</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <div>
            <h3>Registre Justice / DOJ — Mandats & Décisions</h3>
            <div class="form-hint">${isDOJ ? "Vous disposez de l'accréditation Procureur / DOJ (validation autorisée)." : "Seuls les membres du DOJ / Procureurs et la Direction peuvent signer les mandats."}</div>
          </div>
          <div class="action-group">
            <a href="#comms" class="btn btn-secondary btn-sm">Salon #justice-procureur</a>
            <a href="#intranet" class="btn btn-secondary btn-sm">Messagerie Privée</a>
            <span class="badge-pill ${isDOJ ? "gold" : "gray"}">${isDOJ ? "ACCRÉDITATION DOJ" : "DEMANDEUR LSPD"}</span>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Mandat & Cible</th><th>Dossier lié & Motifs</th><th>Statut DOJ</th><th>Actions</th></tr>
            </thead>
            <tbody id="justice-tbody">
              <tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Chargement...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.getElementById("warrant-req-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const type = document.getElementById("wr-type").value;
    const target = document.getElementById("wr-target").value.trim();
    await addDoc(collection(db, "justice_warrants"), {
      type,
      target,
      linkedCase: document.getElementById("wr-case").value,
      reason: document.getElementById("wr-reason").value.trim(),
      status: "En attente DOJ",
      requestedBy: `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`,
      signedBy: "",
      createdAt: serverTimestamp()
    });
    logAudit(ctx.officer, "Demande de mandat DOJ", `${type} — ${target}`);
    e.target.reset();
    showToast("Demande transmise au Procureur (DOJ).", "success");
  });

  unsubWarrants = onSnapshot(query(collection(db, "justice_warrants"), orderBy("createdAt", "desc")), (snap) => {
    const tbody = document.getElementById("justice-tbody");
    if (!tbody) return;
    if (snap.empty) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-secondary); padding:26px;">Aucune demande de mandat enregistrée.</td></tr>`;
      return;
    }

    const map = {};
    const rows = [];
    snap.forEach((d) => {
      const w = d.data();
      map[d.id] = w;
      const cls = w.status === "Approuvé & Signé" ? "green" : w.status === "Refusé" ? "red" : "gold";
      rows.push(`
        <tr>
          <td style="font-size:0.76rem; color:var(--text-muted); white-space:nowrap;">${formatDate(w.createdAt)}</td>
          <td>
            <span class="badge-pill">${escapeHtml(w.type)}</span>
            <div style="font-weight:700; margin-top:3px;">${escapeHtml(w.target)}</div>
            <div style="font-size:0.74rem; color:var(--text-muted);">Demandé par ${escapeHtml(w.requestedBy)}</div>
          </td>
          <td style="font-size:0.8rem; max-width:280px;">
            ${w.linkedCase ? `<div style="color:var(--accent-secondary); margin-bottom:3px;">Dossier : ${escapeHtml(w.linkedCase)}</div>` : ""}
            <div style="color:var(--text-secondary);">${escapeHtml(w.reason)}</div>
          </td>
          <td>
            <span class="badge-pill ${cls}">${escapeHtml(w.status)}</span>
            ${w.signedBy ? `<div style="font-size:0.72rem; color:var(--text-muted); margin-top:3px;">Signé : ${escapeHtml(w.signedBy)}</div>` : ""}
          </td>
          <td>
            <div class="action-group">
              ${w.status === "Approuvé & Signé" ? `<button class="btn btn-secondary btn-sm btn-print-wr" data-id="${d.id}">PDF</button>` : ""}
              ${isDOJ && w.status === "En attente DOJ" ? `
                <button class="btn btn-success btn-sm btn-sign-wr" data-id="${d.id}" data-st="Approuvé & Signé">Signer</button>
                <button class="btn btn-warning btn-sm btn-sign-wr" data-id="${d.id}" data-st="Refusé">Refuser</button>
              ` : ""}
              ${canDelete ? `<button class="btn btn-danger btn-sm btn-del-wr" data-id="${d.id}">Suppr.</button>` : ""}
            </div>
          </td>
        </tr>
      `);
    });
    tbody.innerHTML = rows.join("");

    tbody.querySelectorAll(".btn-sign-wr").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const signer = `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`;
        await updateDoc(doc(db, "justice_warrants", btn.dataset.id), {
          status: btn.dataset.st,
          signedBy: signer,
          signedAt: serverTimestamp()
        });
        logAudit(ctx.officer, `Mandat DOJ ${btn.dataset.st}`, map[btn.dataset.id]?.target || btn.dataset.id);
        showToast(`Décision DOJ enregistrée : ${btn.dataset.st}`, "success");
      });
    });

    tbody.querySelectorAll(".btn-print-wr").forEach((btn) => {
      btn.addEventListener("click", () => {
        const w = map[btn.dataset.id];
        if (!w) return;
        const body = `
          <div class="section">
            <h2>Ordonnance Judiciaire — ${escapeHtml(w.type)}</h2>
            <div class="grid">
              <div><strong>Cible :</strong> ${escapeHtml(w.target)}</div>
              <div><strong>Dossier lié :</strong> ${escapeHtml(w.linkedCase || "—")}</div>
              <div><strong>Officier demandeur :</strong> ${escapeHtml(w.requestedBy)}</div>
              <div><strong>Signé par (DOJ) :</strong> ${escapeHtml(w.signedBy)}</div>
            </div>
          </div>
          <div class="section"><h2>Motifs & Autorisation</h2><div class="box">${escapeHtml(w.reason)}</div></div>
        `;
        printOfficialDocument(`${w.type.toUpperCase()} — ${w.target}`, body, "DEPARTMENT OF JUSTICE — SAN ANDREAS");
      });
    });

    tbody.querySelectorAll(".btn-del-wr").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer ce mandat ?")) return;
        await deleteDoc(doc(db, "justice_warrants", btn.dataset.id));
        showToast("Mandat supprimé.", "info");
      });
    });
  });
}

export function cleanupJustice() {
  if (unsubWarrants) { unsubWarrants(); unsubWarrants = null; }
}

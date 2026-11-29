// Module Plaintes & Mains Courantes (Dépositions civiles)
import { db } from "../config/firebase.js";
import { hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, addDoc, updateDoc, deleteDoc, doc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubComplaints = null;

export function renderComplaints(container, ctx) {
  cleanupComplaints();
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-header"><h3>Enregistrer une Plainte / Main Courante</h3></div>
        <div class="panel-body">
          <form id="complaint-form">
            <div class="form-row">
              <div class="form-group">
                <label>Type</label>
                <select id="cmp-type">
                  <option value="Plainte">Plainte officielle</option>
                  <option value="Main courante">Main courante</option>
                  <option value="Témoignage">Témoignage</option>
                </select>
              </div>
              <div class="form-group">
                <label>Téléphone plaignant</label>
                <input type="text" id="cmp-phone" placeholder="555-0142" />
              </div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Nom du plaignant / Victime</label>
                <input type="text" id="cmp-victim" placeholder="Ex: Sarah Connor" required />
              </div>
              <div class="form-group">
                <label>Suspect présumé (ou X)</label>
                <input type="text" id="cmp-suspect" placeholder="Ex: Contre X / Nom" value="Contre X" />
              </div>
            </div>
            <div class="form-group">
              <label>Objet / Motif</label>
              <input type="text" id="cmp-subject" placeholder="Ex: Vol de véhicule, agression, menaces..." required />
            </div>
            <div class="form-group">
              <label>Déposition complète</label>
              <textarea id="cmp-body" placeholder="Récit des faits rapportés par la victime..." required></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Enregistrer la déposition</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Registre des Plaintes & Mains Courantes</h3>
          <select id="cmp-filter" style="max-width:160px; padding:6px 8px; font-size:0.8rem;">
            <option value="all">Tous les statuts</option>
            <option value="En attente">En attente</option>
            <option value="Enquête ouverte">Enquête ouverte</option>
            <option value="Classée">Classée</option>
          </select>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Type & Objet</th><th>Victime / Suspect</th><th>Statut</th><th>Actions</th></tr>
            </thead>
            <tbody id="complaints-tbody"></tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  document.getElementById("complaint-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const subject = document.getElementById("cmp-subject").value.trim();
    const victim = document.getElementById("cmp-victim").value.trim();
    await addDoc(collection(db, "complaints"), {
      type: document.getElementById("cmp-type").value,
      victim,
      phone: document.getElementById("cmp-phone").value.trim(),
      suspect: document.getElementById("cmp-suspect").value.trim() || "Contre X",
      subject,
      body: document.getElementById("cmp-body").value.trim(),
      status: "En attente",
      officer: `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`,
      createdAt: serverTimestamp()
    });
    logAudit(ctx.officer, "Plainte enregistrée", subject, `Plaignant : ${victim}`);
    e.target.reset();
    showToast("Déposition enregistrée.", "success");
  });

  let cache = [];
  const renderRows = () => {
    const tbody = document.getElementById("complaints-tbody");
    if (!tbody) return;
    const f = document.getElementById("cmp-filter")?.value || "all";
    const list = f === "all" ? cache : cache.filter((x) => x.status === f);

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Aucune plainte enregistrée.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((c) => {
      const cls = c.status === "Enquête ouverte" ? "gold" : c.status === "Classée" ? "gray" : "red";
      return `
        <tr>
          <td style="font-size:0.76rem; color:var(--text-muted); white-space:nowrap;">${formatDate(c.createdAt)}</td>
          <td>
            <span class="badge-pill">${escapeHtml(c.type)}</span>
            <div style="font-weight:600; margin-top:3px;">${escapeHtml(c.subject)}</div>
            <div style="font-size:0.76rem; color:var(--text-secondary); max-width:280px;">${escapeHtml(c.body)}</div>
          </td>
          <td style="font-size:0.82rem;">
            <div><strong>Victime :</strong> ${escapeHtml(c.victim)} ${c.phone ? `(${escapeHtml(c.phone)})` : ""}</div>
            <div style="color:var(--text-muted);"><strong>Suspect :</strong> ${escapeHtml(c.suspect)}</div>
          </td>
          <td><span class="badge-pill ${cls}">${escapeHtml(c.status)}</span></td>
          <td>
            <div class="action-group">
              <select class="cmp-status-sel" data-id="${c.id}" style="max-width:130px; padding:4px 6px; font-size:0.76rem;">
                <option value="En attente" ${c.status === "En attente" ? "selected" : ""}>En attente</option>
                <option value="Enquête ouverte" ${c.status === "Enquête ouverte" ? "selected" : ""}>Enquête ouverte</option>
                <option value="Classée" ${c.status === "Classée" ? "selected" : ""}>Classée</option>
              </select>
              ${canDelete ? `<button class="btn btn-danger btn-sm btn-del-cmp" data-id="${c.id}">Suppr.</button>` : ""}
            </div>
          </td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".cmp-status-sel").forEach((sel) => {
      sel.addEventListener("change", async () => {
        await updateDoc(doc(db, "complaints", sel.dataset.id), { status: sel.value });
        showToast(`Statut passé en : ${sel.value}`, "info");
      });
    });

    tbody.querySelectorAll(".btn-del-cmp").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer cette plainte ?")) return;
        await deleteDoc(doc(db, "complaints", btn.dataset.id));
        logAudit(ctx.officer, "Plainte supprimée", btn.dataset.id);
        showToast("Plainte supprimée.", "success");
      });
    });
  };

  document.getElementById("cmp-filter").addEventListener("change", renderRows);
  unsubComplaints = onSnapshot(query(collection(db, "complaints"), orderBy("createdAt", "desc")), (snap) => {
    cache = [];
    snap.forEach((d) => cache.push({ id: d.id, ...d.data() }));
    renderRows();
  });
}

export function cleanupComplaints() {
  if (unsubComplaints) { unsubComplaints(); unsubComplaints = null; }
}

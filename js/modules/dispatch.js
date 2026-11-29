// Module 2 : Central Dispatch & Appels 911 Temps Réel
import { db } from "../config/firebase.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import {
  collection,
  addDoc,
  updateDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  arrayUnion,
  arrayRemove,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubCalls = null;

export function renderDispatch(container, ctx) {
  cleanupDispatch();

  container.innerHTML = `
    <div class="two-col">
      <div class="panel">
        <div class="panel-header"><h3>Nouvel Appel 911 / Intervention</h3></div>
        <div class="panel-body">
          <form id="dispatch-form">
            <div class="form-group">
              <label>Nature de l'appel</label>
              <input type="text" id="call-title" placeholder="Ex: Braquage supérette 24/7" required />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Priorité</label>
                <select id="call-priority">
                  <option value="Code 3">Code 3 — Urgence vitale</option>
                  <option value="Code 2" selected>Code 2 — Urgent</option>
                  <option value="Code 1">Code 1 — Normal</option>
                </select>
              </div>
              <div class="form-group">
                <label>Code Radio</label>
                <input type="text" id="call-code" placeholder="Ex: 10-90" value="10-31" />
              </div>
            </div>
            <div class="form-group">
              <label>Localisation (Rue / Quartier)</label>
              <input type="text" id="call-location" placeholder="Ex: Vinewood Blvd, devant le Pacific" required />
            </div>
            <div class="form-group">
              <label>Détails / Signalement</label>
              <textarea id="call-desc" placeholder="Nombre de suspects, véhicules, armes aperçues..."></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Diffuser l'appel 911</button>
          </form>
        </div>
      </div>

      <div class="panel">
        <div class="panel-header">
          <h3>Appels 911 en cours</h3>
          <span class="badge-pill gold">TEMPS RÉEL</span>
        </div>
        <div class="panel-body" id="dispatch-calls-list">
          <p style="color:var(--text-secondary);">Chargement des appels...</p>
        </div>
      </div>
    </div>
  `;

  document.getElementById("dispatch-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      await addDoc(collection(db, "dispatch_calls"), {
        title: document.getElementById("call-title").value.trim(),
        priority: document.getElementById("call-priority").value,
        code: document.getElementById("call-code").value.trim(),
        location: document.getElementById("call-location").value.trim(),
        description: document.getElementById("call-desc").value.trim(),
        status: "open",
        assignedUnits: [],
        createdBy: `${ctx.officer.callsign} (#${ctx.officer.badgeNumber})`,
        createdAt: serverTimestamp()
      });
      e.target.reset();
      showToast("Appel 911 diffusé à toutes les unités.", "success");
    } catch (err) {
      console.error(err);
      showToast("Erreur lors de la création de l'appel.", "error");
    }
  });

  const q = query(collection(db, "dispatch_calls"), orderBy("createdAt", "desc"));
  unsubCalls = onSnapshot(q, (snap) => {
    const listEl = document.getElementById("dispatch-calls-list");
    if (!listEl) return;

    const calls = [];
    snap.forEach((d) => calls.push({ id: d.id, ...d.data() }));
    const openCalls = calls.filter((c) => c.status === "open");

    if (openCalls.length === 0) {
      listEl.innerHTML = `<p style="text-align:center; color:var(--text-secondary); padding:28px 0;">Aucun appel 911 actif pour le moment. Ville calme (Code 4).</p>`;
      return;
    }

    const myUnitLabel = `${ctx.officer.callsign} (${ctx.officer.lastName})`;

    listEl.innerHTML = openCalls.map((c) => {
      const pClass = c.priority === "Code 3" ? "red" : c.priority === "Code 2" ? "gold" : "gray";
      const units = Array.isArray(c.assignedUnits) ? c.assignedUnits : [];
      const isAssigned = units.includes(myUnitLabel);

      return `
        <div style="background:var(--bg-input); border:1px solid var(--border-subtle); border-left:4px solid ${c.priority === "Code 3" ? "var(--status-red)" : "var(--accent-gold)"}; border-radius:8px; padding:14px; margin-bottom:12px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px; flex-wrap:wrap;">
            <div>
              <span class="badge-pill ${pClass}">${escapeHtml(c.priority)}</span>
              <span class="badge-pill" style="margin-left:4px;">${escapeHtml(c.code || "911")}</span>
              <strong style="margin-left:8px; font-size:0.95rem;">${escapeHtml(c.title)}</strong>
            </div>
            <span style="font-size:0.75rem; color:var(--text-muted);">${formatDate(c.createdAt)}</span>
          </div>
          <div style="font-size:0.84rem; color:var(--accent-secondary); margin-bottom:4px;">Lieu : ${escapeHtml(c.location)}</div>
          <div style="font-size:0.85rem; color:var(--text-secondary); margin-bottom:10px;">${escapeHtml(c.description || "Aucun détail supplémentaire.")}</div>
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <div style="font-size:0.78rem; color:var(--text-secondary);">
              <strong>Unités engagées :</strong> ${units.length ? units.map((u) => `<span class="badge-pill green" style="margin-left:4px;">${escapeHtml(u)}</span>`).join("") : "Aucune"}
            </div>
            <div class="action-group">
              <button class="btn btn-sm ${isAssigned ? "btn-warning" : "btn-primary"} btn-toggle-unit" data-id="${c.id}" data-assigned="${isAssigned}">
                ${isAssigned ? "Quitter l'inter" : "Prendre l'appel"}
              </button>
              <button class="btn btn-sm btn-success btn-close-call" data-id="${c.id}">Code 4 (Clôturer)</button>
            </div>
          </div>
        </div>
      `;
    }).join("");

    listEl.querySelectorAll(".btn-toggle-unit").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const assigned = btn.dataset.assigned === "true";
        await updateDoc(doc(db, "dispatch_calls", id), {
          assignedUnits: assigned ? arrayRemove(myUnitLabel) : arrayUnion(myUnitLabel)
        });
      });
    });

    listEl.querySelectorAll(".btn-close-call").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await updateDoc(doc(db, "dispatch_calls", btn.dataset.id), {
          status: "closed",
          closedBy: myUnitLabel,
          closedAt: serverTimestamp()
        });
        showToast("Appel clôturé (Code 4).", "success");
      });
    });
  });
}

export function cleanupDispatch() {
  if (unsubCalls) {
    unsubCalls();
    unsubCalls = null;
  }
}

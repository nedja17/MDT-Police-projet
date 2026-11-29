// Module Planning Dispatch Hebdomadaire (Visible Officer I+, Modifiable Sergeant+)
import { db } from "../config/firebase.js";
import { getRankById, getRankLevel, isHighAdmin } from "../config/ranks.js";
import { escapeHtml, showToast } from "../core/utils.js";
import {
  collection,
  doc,
  getDocs,
  setDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const DAYS = [
  { id: "lundi",    label: "Lundi" },
  { id: "mardi",    label: "Mardi" },
  { id: "mercredi", label: "Mercredi" },
  { id: "jeudi",    label: "Jeudi" },
  { id: "vendredi", label: "Vendredi" },
  { id: "samedi",   label: "Samedi" },
  { id: "dimanche", label: "Dimanche" }
];

let unsubSchedule = null;
let activeDay = "lundi";
let scheduleData = {};
let officersList = [];
let policeVehicles = [];

export async function renderDispatch(container, ctx) {
  cleanupDispatch();

  const level = getRankLevel(ctx.officer, ctx.ranks);
  const canView = level >= 2 || isHighAdmin(ctx.officer);
  const canEdit = level >= 6 || isHighAdmin(ctx.officer);

  if (!canView) {
    container.innerHTML = `
      <div class="panel">
        <div class="panel-body" style="text-align:center; padding:52px 20px;">
          <h3>Accès restreint — Police Officer I minimum</h3>
          <p style="color:var(--text-secondary); margin-top:8px;">Le Planning Dispatch de la semaine est réservé aux officiers titularisés (Officer I et +).</p>
        </div>
      </div>
    `;
    return;
  }

  // Jour actuel par défaut
  const jsDay = new Date().getDay(); // 0=Dim, 1=Lun...
  activeDay = DAYS[jsDay === 0 ? 6 : jsDay - 1].id;

  // Charger officiers & véhicules de police pour les menus déroulants (si SGT+)
  const [offSnap, vehSnap] = await Promise.all([
    getDocs(query(collection(db, "officers"), orderBy("badgeNumber"))),
    getDocs(query(collection(db, "vehicles"), orderBy("plate")))
  ]);

  officersList = [];
  offSnap.forEach((d) => {
    const o = d.data();
    if (!o.suspended && !o.hiddenFromDispatch) officersList.push(o);
  });

  policeVehicles = [];
  vehSnap.forEach((d) => {
    const v = d.data();
    if ((v.owner || "").toUpperCase().includes("LSPD") || (v.owner || "").toUpperCase().includes("POLICE") || v.isPolice) {
      policeVehicles.push(v);
    }
  });

  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:18px;">
      <div class="sub-tabs" id="dispatch-day-tabs">
        ${DAYS.map((d) => `<button type="button" class="sub-tab ${d.id === activeDay ? "active" : ""}" data-day="${d.id}">${d.label}</button>`).join("")}
      </div>
      <div>
        ${canEdit
          ? `<span class="badge-pill gold">MODE ÉDITION (SERGEANT+)</span>`
          : `<span class="badge-pill">LECTURE SEULE (OFFICER+)</span>`}
      </div>
    </div>

    <div id="dispatch-day-content">
      <div class="panel"><div class="panel-body" style="text-align:center; color:var(--text-secondary);">Chargement du planning dispatch...</div></div>
    </div>
  `;

  container.querySelectorAll("#dispatch-day-tabs .sub-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeDay = btn.dataset.day;
      container.querySelectorAll("#dispatch-day-tabs .sub-tab").forEach((b) => b.classList.toggle("active", b.dataset.day === activeDay));
      renderDayView(ctx, canEdit);
    });
  });

  unsubSchedule = onSnapshot(collection(db, "dispatch_schedule"), (snap) => {
    scheduleData = {};
    snap.forEach((d) => { scheduleData[d.id] = d.data(); });
    renderDayView(ctx, canEdit);
  });
}

function renderDayView(ctx, canEdit) {
  const wrap = document.getElementById("dispatch-day-content");
  if (!wrap) return;

  const dayObj = DAYS.find((d) => d.id === activeDay) || DAYS[0];
  const data = scheduleData[activeDay] || { watchCommander: "Non assigné", notes: "", units: [] };
  const units = Array.isArray(data.units) ? data.units : [];

  const offOptions = officersList.map((o) => {
    const r = getRankById(o.rankId, ctx.ranks);
    const label = `${o.firstName} ${o.lastName} (#${o.badgeNumber} - ${r.badge})`;
    return `<option value="${escapeHtml(label)}">${escapeHtml(label)}</option>`;
  }).join("");

  const vehOptions = policeVehicles.length
    ? policeVehicles.map((v) => `<option value="${escapeHtml(v.model + " [" + v.plate + "]")}">${escapeHtml(v.model)} — ${escapeHtml(v.plate)}</option>`).join("")
    : `<option value="Crown Victoria [LSPD-01]">Crown Victoria [LSPD-01]</option><option value="Buffalo STX [LSPD-02]">Buffalo STX [LSPD-02]</option>`;

  wrap.innerHTML = `
    <!-- BANDEAU WATCH COMMANDER -->
    <div class="panel" style="border-left:4px solid var(--accent-gold);">
      <div class="panel-header">
        <div>
          <h3>Watch Commander — ${dayObj.label}</h3>
          <div class="form-hint">Superviseur responsable du dispatch et des patrouilles pour la journée.</div>
        </div>
        <span class="badge-pill gold" style="font-size:0.85rem; padding:5px 12px;">
          WC : ${escapeHtml(data.watchCommander || "Non assigné")}
        </span>
      </div>
      ${canEdit ? `
        <div class="panel-body" style="padding:14px 18px;">
          <form id="wc-form" style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end;">
            <div style="flex:1; min-width:220px;">
              <label>Assigner le Watch Commander</label>
              <select id="wc-select">
                <option value="Non assigné">— Non assigné —</option>
                ${officersList.map((o) => {
                  const r = getRankById(o.rankId, ctx.ranks);
                  const val = `${o.firstName} ${o.lastName} (#${o.badgeNumber} - ${r.badge})`;
                  return `<option value="${escapeHtml(val)}" ${data.watchCommander === val ? "selected" : ""}>${escapeHtml(val)}</option>`;
                }).join("")}
              </select>
            </div>
            <div style="flex:2; min-width:240px;">
              <label>Consignes du jour (Secteurs, opérations spéciales...)</label>
              <input type="text" id="wc-notes" value="${escapeHtml(data.notes || "")}" placeholder="Ex: Vigilance renforcée Vinewood & Pacific Bank" />
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Enregistrer WC</button>
          </form>
        </div>
      ` : (data.notes ? `<div class="panel-body" style="padding:12px 18px; color:var(--text-secondary); font-size:0.86rem;"><strong>Consignes :</strong> ${escapeHtml(data.notes)}</div>` : "")}
    </div>

    <div class="${canEdit ? "two-col" : ""}">
      ${canEdit ? `
        <!-- FORMULAIRE AJOUT ÉQUIPAGE (SERGEANT+) -->
        <div class="panel">
          <div class="panel-header"><h3>Ajouter un Équipage (${dayObj.label})</h3></div>
          <div class="panel-body">
            <form id="add-crew-form">
              <div class="form-row">
                <div class="form-group">
                  <label>Indicatif Patrouille</label>
                  <input type="text" id="crew-callsign" placeholder="Ex: Adam-12" required />
                </div>
                <div class="form-group">
                  <label>Secteur / Horaires</label>
                  <input type="text" id="crew-sector" placeholder="Ex: Centre-Ville (20h-00h)" />
                </div>
              </div>
              <div class="form-group">
                <label>Conducteur (Officier 1)</label>
                <select id="crew-driver" required>
                  <option value="">— Choisir —</option>
                  ${offOptions}
                </select>
              </div>
              <div class="form-group">
                <label>Coéquipier (Officier 2 — optionnel)</label>
                <select id="crew-partner">
                  <option value="">— Patrouille Solo (Lincoln) —</option>
                  ${offOptions}
                </select>
              </div>
              <div class="form-group">
                <label>Véhicule de service LSPD</label>
                <select id="crew-vehicle" required>${vehOptions}</select>
              </div>
              <button type="submit" class="btn btn-primary btn-full">+ Ajouter au planning</button>
            </form>
          </div>
        </div>
      ` : ""}

      <!-- TABLEAU DES ÉQUIPAGES DU JOUR -->
      <div class="panel">
        <div class="panel-header">
          <h3>Répartition des Patrouilles — ${dayObj.label}</h3>
          <span class="badge-pill">${units.length} équipage(s)</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Indicatif</th>
                <th>Équipage (Qui monte avec qui)</th>
                <th>Véhicule LSPD</th>
                <th>Secteur / Créneau</th>
                ${canEdit ? `<th>Action</th>` : ""}
              </tr>
            </thead>
            <tbody>
              ${units.length === 0
                ? `<tr><td colspan="${canEdit ? 5 : 4}" style="text-align:center; color:var(--text-secondary); padding:28px;">Aucun équipage planifié pour ${dayObj.label}.</td></tr>`
                : units.map((u, idx) => `
                  <tr>
                    <td><span class="badge-pill">${escapeHtml(u.callsign)}</span></td>
                    <td>
                      <div><strong>${escapeHtml(u.driver)}</strong></div>
                      ${u.partner ? `<div style="font-size:0.8rem; color:var(--accent-secondary);">+ ${escapeHtml(u.partner)}</div>` : `<div style="font-size:0.75rem; color:var(--text-muted);">Patrouille Solo</div>`}
                    </td>
                    <td><strong>${escapeHtml(u.vehicle)}</strong></td>
                    <td style="font-size:0.82rem; color:var(--text-secondary);">${escapeHtml(u.sector || "Patrouille générale")}</td>
                    ${canEdit ? `<td><button class="btn btn-danger btn-sm btn-rem-crew" data-idx="${idx}">Retirer</button></td>` : ""}
                  </tr>
                `).join("")
              }
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  if (canEdit) {
    document.getElementById("wc-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await setDoc(doc(db, "dispatch_schedule", activeDay), {
        watchCommander: document.getElementById("wc-select").value,
        notes: document.getElementById("wc-notes").value.trim(),
        units,
        updatedBy: `#${ctx.officer.badgeNumber}`,
        updatedAt: serverTimestamp()
      });
      showToast(`Watch Commander de ${dayObj.label} mis à jour.`, "success");
    });

    document.getElementById("add-crew-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const newUnit = {
        callsign: document.getElementById("crew-callsign").value.trim().toUpperCase(),
        sector: document.getElementById("crew-sector").value.trim(),
        driver: document.getElementById("crew-driver").value,
        partner: document.getElementById("crew-partner").value,
        vehicle: document.getElementById("crew-vehicle").value
      };
      await setDoc(doc(db, "dispatch_schedule", activeDay), {
        watchCommander: data.watchCommander || "Non assigné",
        notes: data.notes || "",
        units: [...units, newUnit],
        updatedBy: `#${ctx.officer.badgeNumber}`,
        updatedAt: serverTimestamp()
      });
      e.target.reset();
      showToast("Équipage ajouté au planning !", "success");
    });

    wrap.querySelectorAll(".btn-rem-crew").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.dataset.idx);
        const nextUnits = units.filter((_, i) => i !== idx);
        await setDoc(doc(db, "dispatch_schedule", activeDay), {
          watchCommander: data.watchCommander || "Non assigné",
          notes: data.notes || "",
          units: nextUnits,
          updatedBy: `#${ctx.officer.badgeNumber}`,
          updatedAt: serverTimestamp()
        });
        showToast("Équipage retiré.", "info");
      });
    });
  }
}

export function cleanupDispatch() {
  if (unsubSchedule) { unsubSchedule(); unsubSchedule = null; }
}

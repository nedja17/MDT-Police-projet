// Module Planning Dispatch Hebdomadaire + Résumé Semaine + Liaison Absences (LOA)
// Exclusion automatique des agents absents (LOA), agents déjà assignés et véhicules/motos déjà pris
import { db } from "../config/firebase.js";
import { getRankById, getRankLevel, isHighAdmin } from "../config/ranks.js";
import { escapeHtml, showToast } from "../core/utils.js";
import { printOfficialDocument } from "../core/audit.js";
import {
  collection, doc, getDocs, setDoc, onSnapshot,
  query, where, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const DAYS = [
  { id: "resume",   label: "Résumé Semaine" },
  { id: "lundi",    label: "Lundi" },
  { id: "mardi",    label: "Mardi" },
  { id: "mercredi", label: "Mercredi" },
  { id: "jeudi",    label: "Jeudi" },
  { id: "vendredi", label: "Vendredi" },
  { id: "samedi",   label: "Samedi" },
  { id: "dimanche", label: "Dimanche" }
];

let unsubSchedule = null;
let unsubAbsences = null;
let activeDay = "resume";
let scheduleData = {};
let approvedAbsences = [];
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

  activeDay = "resume";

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

    <div id="dispatch-absences-banner" class="hidden" style="margin-bottom:16px;"></div>

    <div id="dispatch-day-content">
      <div class="panel"><div class="panel-body" style="text-align:center; color:var(--text-secondary);">Chargement du planning dispatch...</div></div>
    </div>
  `;

  container.querySelectorAll("#dispatch-day-tabs .sub-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      activeDay = btn.dataset.day;
      container.querySelectorAll("#dispatch-day-tabs .sub-tab").forEach((b) => b.classList.toggle("active", b.dataset.day === activeDay));
      renderCurrentTab(ctx, canEdit);
    });
  });

  unsubAbsences = onSnapshot(query(collection(db, "absences"), where("status", "==", "Approuvée")), (snap) => {
    approvedAbsences = [];
    snap.forEach((d) => approvedAbsences.push(d.data()));
    renderAbsencesBanner();
    // Mettre à jour les listes déroulantes en direct si un agent passe en absence
    if (activeDay !== "resume") renderCurrentTab(ctx, canEdit);
  });

  unsubSchedule = onSnapshot(collection(db, "dispatch_schedule"), (snap) => {
    scheduleData = {};
    snap.forEach((d) => { scheduleData[d.id] = d.data(); });
    renderCurrentTab(ctx, canEdit);
  });
}

function isOfficerAbsent(o) {
  return approvedAbsences.some((a) =>
    (a.uid && o.uid && a.uid === o.uid) ||
    (a.badgeNumber && o.badgeNumber && String(a.badgeNumber) === String(o.badgeNumber))
  );
}

function renderAbsencesBanner() {
  const el = document.getElementById("dispatch-absences-banner");
  if (!el) return;
  if (!approvedAbsences.length) {
    el.classList.add("hidden");
    return;
  }
  el.classList.remove("hidden");
  el.innerHTML = `
    <div class="alert-box info" style="display:block; margin-bottom:0;">
      <strong>Officiers en Absence approuvée (LOA — masqués des sélections) :</strong>
      ${approvedAbsences.map((a) => `<span class="badge-pill gold" style="margin-left:6px;">${escapeHtml(a.officerName)} (#${escapeHtml(a.badgeNumber)}) : ${escapeHtml(a.startDate)} → ${escapeHtml(a.endDate)}</span>`).join("")}
    </div>
  `;
}

function renderCurrentTab(ctx, canEdit) {
  if (activeDay === "resume") {
    renderWeeklySummary();
  } else {
    renderDayView(ctx, canEdit);
  }
}

function formatUnitMembers(u) {
  const parts = [u.driver];
  if (u.partner) parts.push(u.partner);
  if (u.partner2) parts.push(u.partner2);
  return parts;
}

function formatUnitVehicles(u) {
  if (Array.isArray(u.vehicles) && u.vehicles.length) return u.vehicles;
  return u.vehicle ? [u.vehicle] : [];
}

function renderWeeklySummary() {
  const wrap = document.getElementById("dispatch-day-content");
  if (!wrap) return;

  const weekDays = DAYS.filter((d) => d.id !== "resume");

  wrap.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div>
          <h3>Résumé Global du Dispatch — Semaine Complète</h3>
          <div class="form-hint">Vue d'ensemble des Watch Commanders, équipages et véhicules assignés du Lundi au Dimanche.</div>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-print-dispatch">Imprimer / PDF Semaine</button>
      </div>
      <div class="panel-body">
        <div style="display:grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap:16px;">
          ${weekDays.map((d) => {
            const data = scheduleData[d.id] || { watchCommander: "Non assigné", notes: "", units: [] };
            const units = Array.isArray(data.units) ? data.units : [];
            const dayAgents = new Set();
            units.forEach((u) => formatUnitMembers(u).forEach((m) => { if (m) dayAgents.add(m); }));
            return `
              <div style="background:var(--bg-input); border:1px solid var(--border-subtle); border-top:3px solid var(--accent-primary); border-radius:8px; padding:14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
                  <strong style="font-size:0.95rem; text-transform:uppercase;">${d.label}</strong>
                  <div style="display:flex; gap:6px; align-items:center;">
                    <span class="badge-pill green">${dayAgents.size} sur le terrain</span>
                    <span class="badge-pill">${units.length} équipage(s)</span>
                  </div>
                </div>
                <div style="font-size:0.8rem; color:var(--accent-gold); margin-bottom:6px;">
                  <strong>Watch Commander :</strong> ${escapeHtml(data.watchCommander || "Non assigné")}
                </div>
                ${data.notes ? `<div style="font-size:0.76rem; color:var(--text-secondary); margin-bottom:10px; font-style:italic;">« ${escapeHtml(data.notes)} »</div>` : ""}
                <div style="display:flex; flex-direction:column; gap:6px;">
                  ${units.length === 0
                    ? `<div style="font-size:0.78rem; color:var(--text-muted);">Aucun équipage planifié.</div>`
                    : units.map((u) => {
                      const members = formatUnitMembers(u);
                      const vehs = formatUnitVehicles(u);
                      return `
                        <div style="background:var(--bg-surface); border:1px solid var(--border-subtle); border-radius:6px; padding:7px 9px; font-size:0.78rem;">
                          <div style="display:flex; justify-content:space-between;">
                            <span class="badge-pill" style="font-size:0.68rem;">${escapeHtml(u.callsign)}</span>
                            <span style="color:var(--text-muted); font-size:0.72rem;">${members.length} agent(s)</span>
                          </div>
                          <div style="margin-top:4px;"><strong>${escapeHtml(members[0])}</strong>${members.slice(1).map((m) => ` + ${escapeHtml(m)}`).join("")}</div>
                          <div style="font-size:0.72rem; color:var(--accent-secondary);">${vehs.map((v) => escapeHtml(v)).join(" • ")}</div>
                        </div>
                      `;
                    }).join("")
                  }
                </div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    </div>
  `;

  document.getElementById("btn-print-dispatch").addEventListener("click", () => {
    const html = weekDays.map((d) => {
      const data = scheduleData[d.id] || { watchCommander: "Non assigné", notes: "", units: [] };
      const units = Array.isArray(data.units) ? data.units : [];
      return `
        <div class="section">
          <h2>${d.label} — WC : ${escapeHtml(data.watchCommander || "Non assigné")}</h2>
          ${data.notes ? `<div style="font-size:12px; margin-bottom:6px;"><em>Consignes : ${escapeHtml(data.notes)}</em></div>` : ""}
          <div class="box">${units.length ? units.map((u) => `[${u.callsign}] ${formatUnitMembers(u).join(" + ")} — ${formatUnitVehicles(u).join(" / ")}`).join("\n") : "Aucun équipage planifié."}</div>
        </div>
      `;
    }).join("");
    printOfficialDocument("RÉSUMÉ PLANNING DISPATCH — SEMAINE COMPLÈTE", html);
  });
}

function renderDayView(ctx, canEdit) {
  const wrap = document.getElementById("dispatch-day-content");
  if (!wrap) return;

  const dayObj = DAYS.find((d) => d.id === activeDay) || DAYS[1];
  const data = scheduleData[activeDay] || { watchCommander: "Non assigné", notes: "", units: [] };
  const units = Array.isArray(data.units) ? data.units : [];

  // Agents et véhicules déjà assignés sur cette journée
  const usedOfficers = new Set();
  const usedVehicles = new Set();
  units.forEach((u) => {
    formatUnitMembers(u).forEach((m) => { if (m) usedOfficers.add(m); });
    formatUnitVehicles(u).forEach((v) => { if (v) usedVehicles.add(v); });
  });

  // Officiers présents (non absents LOA), triés du grade le plus haut au plus bas
  const presentOfficersByRank = [...officersList]
    .filter((o) => !isOfficerAbsent(o))
    .sort((a, b) => {
      const la = getRankById(a.rankId, ctx.ranks).level;
      const lb = getRankById(b.rankId, ctx.ranks).level;
      if (lb !== la) return lb - la;
      return String(a.lastName).localeCompare(String(b.lastName));
    });

  // Officiers disponibles pour une nouvelle patrouille (présents ET non encore assignés aujourd'hui)
  const availableOfficers = presentOfficersByRank
    .map((o) => {
      const r = getRankById(o.rankId, ctx.ranks);
      return {
        value: `${o.firstName} ${o.lastName} (#${o.badgeNumber} - ${r.badge})`,
        label: `[${r.badge}] ${o.firstName} ${o.lastName} (#${o.badgeNumber})`,
        badge: o.badgeNumber,
        level: r.level
      };
    })
    .filter((o) => !usedOfficers.has(o.value));

  // Véhicules LSPD disponibles (non encore assignés aujourd'hui)
  const rawVehicles = policeVehicles.length
    ? policeVehicles.map((v) => ({
        value: `${v.model} [${v.plate}]`,
        label: `${v.model} — ${v.plate}`,
        isMoto: (v.model || "").toLowerCase().includes("moto") || (v.model || "").toLowerCase().includes("hakuchou")
      }))
    : [
        { value: "Crown Victoria [LSPD-01]", label: "Crown Victoria — LSPD-01", isMoto: false },
        { value: "Buffalo STX [LSPD-02]", label: "Buffalo STX — LSPD-02", isMoto: false }
      ];

  const availableVehicles = rawVehicles.filter((v) => !usedVehicles.has(v.value));
  const availableMotos = availableVehicles.filter((v) => v.isMoto);
  const motoPool = availableMotos.length ? availableMotos : availableVehicles;

  wrap.innerHTML = `
    <div class="panel" style="border-left:4px solid var(--accent-gold);">
      <div class="panel-header">
        <div>
          <h3>Watch Commander — ${dayObj.label}</h3>
          <div class="form-hint">Superviseur responsable du dispatch (trié du plus haut grade au plus bas, hors agents en absence).</div>
        </div>
        <span class="badge-pill gold" style="font-size:0.85rem; padding:5px 12px;">
          WC : ${escapeHtml(data.watchCommander || "Non assigné")}
        </span>
      </div>
      ${canEdit ? `
        <div class="panel-body" style="padding:14px 18px;">
          <form id="wc-form" style="display:flex; gap:10px; flex-wrap:wrap; align-items:flex-end;">
            <div style="flex:1; min-width:240px;">
              <label>Assigner le Watch Commander</label>
              <select id="wc-select">
                <option value="Non assigné">— Non assigné —</option>
                ${presentOfficersByRank.map((o) => {
                  const r = getRankById(o.rankId, ctx.ranks);
                  const val = `${o.firstName} ${o.lastName} (#${o.badgeNumber} - ${r.badge})`;
                  return `<option value="${escapeHtml(val)}" ${data.watchCommander === val ? "selected" : ""}>[${r.badge}] ${escapeHtml(o.firstName)} ${escapeHtml(o.lastName)} (#${escapeHtml(o.badgeNumber)})</option>`;
                }).join("")}
              </select>
            </div>
            <div style="flex:2; min-width:240px;">
              <label>Consignes du jour (opérations spéciales, priorités...)</label>
              <input type="text" id="wc-notes" value="${escapeHtml(data.notes || "")}" placeholder="Ex: Vigilance renforcée Vinewood & Pacific Bank" />
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Enregistrer WC</button>
          </form>
        </div>
      ` : (data.notes ? `<div class="panel-body" style="padding:12px 18px; color:var(--text-secondary); font-size:0.86rem;"><strong>Consignes :</strong> ${escapeHtml(data.notes)}</div>` : "")}
    </div>

    <div class="${canEdit ? "two-col" : ""}">
      ${canEdit ? `
        <div class="panel">
          <div class="panel-header">
            <h3>Ajouter un Équipage (${dayObj.label})</h3>
            <span class="badge-pill green" style="font-size:0.68rem;">${availableOfficers.length} agent(s) dispo</span>
          </div>
          <div class="panel-body">
            <form id="add-crew-form">
              <div class="form-row">
                <div class="form-group">
                  <label>N° Station</label>
                  <input type="text" id="crew-station" value="22" placeholder="Ex: 22" required />
                </div>
                <div class="form-group">
                  <label>Type Patrouille</label>
                  <select id="crew-type">
                    <option value="PAPA">PAPA (Patrouille)</option>
                    <option value="ADAM">ADAM (Binôme)</option>
                    <option value="LINCOLN">LINCOLN (Solo)</option>
                    <option value="MARY">MARY (Moto — Multi-motos)</option>
                    <option value="DAVID">DAVID (SWAT)</option>
                    <option value="AIR">AIR (Hélico)</option>
                    <option value="KING">KING (K9)</option>
                  </select>
                </div>
              </div>
              <div class="form-group">
                <label>Officier 1 (Conducteur)</label>
                <select id="crew-driver" required></select>
              </div>
              <div class="form-group">
                <label>Officier 2 (Coéquipier — optionnel)</label>
                <select id="crew-partner"></select>
              </div>
              <div class="form-group">
                <label>Officier 3 (3ème binôme — optionnel)</label>
                <select id="crew-partner2"></select>
              </div>
              <div class="form-group">
                <label>Indicatif généré (Modifiable)</label>
                <input type="text" id="crew-callsign" placeholder="Ex: 22 PAPA 110" required />
              </div>
              <div class="form-group">
                <label id="crew-veh1-label">Véhicule de service LSPD (${availableVehicles.length} dispo)</label>
                <select id="crew-vehicle" required></select>
              </div>
              <div id="mary-extra-motos" class="hidden" style="background:var(--bg-input); border:1px solid var(--border-subtle); border-radius:8px; padding:10px; margin-bottom:14px;">
                <div style="font-size:0.74rem; color:var(--accent-secondary); font-weight:700; margin-bottom:8px; text-transform:uppercase;">Patrouille MARY — Motos supplémentaires</div>
                <div class="form-group" style="margin-bottom:8px;">
                  <label>Moto 2 (optionnel)</label>
                  <select id="crew-moto2"></select>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label>Moto 3 (optionnel)</label>
                  <select id="crew-moto3"></select>
                </div>
              </div>
              <button type="submit" class="btn btn-primary btn-full">+ Ajouter au planning</button>
            </form>
          </div>
        </div>
      ` : ""}

      <div class="panel">
        <div class="panel-header">
          <h3>Répartition des Patrouilles — ${dayObj.label}</h3>
          <div style="display:flex; gap:8px; align-items:center;">
            <span class="badge-pill green">${usedOfficers.size} agent(s) sur le terrain</span>
            <span class="badge-pill">${units.length} équipage(s)</span>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Indicatif</th>
                <th>Équipage (Jusqu'à 3 agents)</th>
                <th>Véhicule(s) LSPD</th>
                ${canEdit ? `<th>Action</th>` : ""}
              </tr>
            </thead>
            <tbody>
              ${units.length === 0
                ? `<tr><td colspan="${canEdit ? 4 : 3}" style="text-align:center; color:var(--text-secondary); padding:28px;">Aucun équipage planifié pour ${dayObj.label}.</td></tr>`
                : units.map((u, idx) => {
                  const members = formatUnitMembers(u);
                  const vehs = formatUnitVehicles(u);
                  return `
                    <tr>
                      <td>${canEdit
                        ? `<div style="display:flex; gap:4px; align-items:center;"><input type="text" class="edit-crew-cs" data-idx="${idx}" value="${escapeHtml(u.callsign)}" style="max-width:135px; padding:4px 7px; font-size:0.78rem; font-weight:700;" /><button type="button" class="btn btn-secondary btn-sm btn-save-cs" data-idx="${idx}" title="Enregistrer l'indicatif">✓</button></div>`
                        : `<span class="badge-pill">${escapeHtml(u.callsign)}</span>`}</td>
                      <td>
                        <div><strong>${escapeHtml(members[0])}</strong></div>
                        ${members.slice(1).map((m) => `<div style="font-size:0.8rem; color:var(--accent-secondary);">+ ${escapeHtml(m)}</div>`).join("")}
                        ${members.length === 1 ? `<div style="font-size:0.75rem; color:var(--text-muted);">Patrouille Solo</div>` : ""}
                      </td>
                      <td>
                        ${vehs.map((v, vi) => `<div style="${vi === 0 ? "font-weight:700;" : "font-size:0.82rem; color:var(--accent-secondary);"}">${vi > 0 ? "+ " : ""}${escapeHtml(v)}</div>`).join("")}
                      </td>
                      ${canEdit ? `<td><button class="btn btn-danger btn-sm btn-rem-crew" data-idx="${idx}">Retirer</button></td>` : ""}
                    </tr>
                  `;
                }).join("")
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

    const offSelectIds = ["crew-driver", "crew-partner", "crew-partner2"];
    const vehSelectIds = ["crew-vehicle", "crew-moto2", "crew-moto3"];

    // Met à jour les 3 selects Officiers pour exclure tout agent déjà choisi dans un des 2 autres selects
    const syncOfficerSelects = () => {
      const currentVals = {};
      offSelectIds.forEach((id) => {
        currentVals[id] = document.getElementById(id)?.value || "";
      });

      offSelectIds.forEach((id, idx) => {
        const sel = document.getElementById(id);
        if (!sel) return;
        const chosenElsewhere = new Set(
          offSelectIds.filter((other) => other !== id).map((other) => currentVals[other]).filter(Boolean)
        );
        const placeholder = idx === 0
          ? (availableOfficers.length ? "— Choisir —" : "— Aucun agent disponible —")
          : "— Aucun —";

        const opts = [`<option value="">${placeholder}</option>`];
        availableOfficers.forEach((o) => {
          if (chosenElsewhere.has(o.value)) return;
          opts.push(`<option value="${escapeHtml(o.value)}" data-badge="${escapeHtml(o.badge)}" data-level="${o.level}" ${currentVals[id] === o.value ? "selected" : ""}>${escapeHtml(o.label)}</option>`);
        });
        sel.innerHTML = opts.join("");
      });
    };

    // Met à jour les selects Véhicules / Motos pour exclure tout véhicule déjà choisi dans un autre select
    const syncVehicleSelects = () => {
      const isMary = document.getElementById("crew-type")?.value === "MARY";
      document.getElementById("mary-extra-motos")?.classList.toggle("hidden", !isMary);
      const lbl = document.getElementById("crew-veh1-label");
      if (lbl) {
        lbl.textContent = isMary
          ? `Moto 1 (Officier 1 — ${motoPool.length} dispo)`
          : `Véhicule de service LSPD (${availableVehicles.length} dispo)`;
      }

      if (!isMary) {
        const m2 = document.getElementById("crew-moto2");
        const m3 = document.getElementById("crew-moto3");
        if (m2) m2.value = "";
        if (m3) m3.value = "";
      }

      const currentVals = {};
      vehSelectIds.forEach((id) => {
        currentVals[id] = document.getElementById(id)?.value || "";
      });

      vehSelectIds.forEach((id, idx) => {
        const sel = document.getElementById(id);
        if (!sel) return;
        const pool = isMary ? motoPool : availableVehicles;
        const chosenElsewhere = new Set(
          vehSelectIds.filter((other) => other !== id).map((other) => currentVals[other]).filter(Boolean)
        );

        const placeholder = idx === 0
          ? (pool.length ? "— Choisir un véhicule —" : "— Aucun véhicule disponible —")
          : "— Aucune —";

        const opts = [`<option value="">${placeholder}</option>`];
        pool.forEach((v) => {
          if (chosenElsewhere.has(v.value)) return;
          opts.push(`<option value="${escapeHtml(v.value)}" ${currentVals[id] === v.value ? "selected" : ""}>${escapeHtml(v.label)}</option>`);
        });
        sel.innerHTML = opts.join("");
      });
    };

    const updateAutoCallsign = () => {
      syncOfficerSelects();
      syncVehicleSelects();

      const st = (document.getElementById("crew-station")?.value || "22").trim();
      const tp = document.getElementById("crew-type")?.value || "PAPA";

      let bestBadge = "";
      let bestLvl = -1;
      offSelectIds.forEach((id) => {
        const sel = document.getElementById(id);
        const opt = sel?.options[sel.selectedIndex];
        if (opt && opt.dataset.badge && Number(opt.dataset.level || 0) > bestLvl) {
          bestBadge = opt.dataset.badge;
          bestLvl = Number(opt.dataset.level || 0);
        }
      });
      if (bestBadge) {
        document.getElementById("crew-callsign").value = `${st} ${tp} ${bestBadge}`.toUpperCase();
      }
    };

    // Initialisation des listes au chargement
    syncOfficerSelects();
    syncVehicleSelects();

    ["crew-station", "crew-type", ...offSelectIds].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", updateAutoCallsign);
      document.getElementById(id)?.addEventListener("input", updateAutoCallsign);
    });

    vehSelectIds.forEach((id) => {
      document.getElementById(id)?.addEventListener("change", syncVehicleSelects);
    });

    wrap.querySelectorAll(".btn-save-cs").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.dataset.idx);
        const newCs = wrap.querySelector(`.edit-crew-cs[data-idx="${idx}"]`).value.trim().toUpperCase();
        if (!newCs) return;
        const nextUnits = units.map((u, i) => (i === idx ? { ...u, callsign: newCs } : u));
        await setDoc(doc(db, "dispatch_schedule", activeDay), {
          watchCommander: data.watchCommander || "Non assigné",
          notes: data.notes || "",
          units: nextUnits,
          updatedBy: `#${ctx.officer.badgeNumber}`,
          updatedAt: serverTimestamp()
        });
        showToast(`Indicatif mis à jour : ${newCs}`, "success");
      });
    });

    document.getElementById("add-crew-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const isMary = document.getElementById("crew-type").value === "MARY";
      const v1 = document.getElementById("crew-vehicle").value;
      if (!v1) {
        showToast("Veuillez sélectionner un véhicule disponible.", "error");
        return;
      }
      const vehicles = [v1];
      if (isMary) {
        const m2 = document.getElementById("crew-moto2").value;
        const m3 = document.getElementById("crew-moto3").value;
        if (m2) vehicles.push(m2);
        if (m3) vehicles.push(m3);
      }

      const newUnit = {
        callsign: document.getElementById("crew-callsign").value.trim().toUpperCase(),
        driver: document.getElementById("crew-driver").value,
        partner: document.getElementById("crew-partner").value,
        partner2: document.getElementById("crew-partner2").value,
        vehicle: v1,
        vehicles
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
        showToast("Équipage retiré — agent(s) et véhicule(s) de nouveau disponibles.", "info");
      });
    });
  }
}

export function cleanupDispatch() {
  if (unsubSchedule) { unsubSchedule(); unsubSchedule = null; }
  if (unsubAbsences) { unsubAbsences(); unsubAbsences = null; }
}

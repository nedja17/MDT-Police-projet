// Module Planning Dispatch Hebdomadaire v9.0
// Types de patrouille dynamiques (Admin) + Recherche clavier Officiers & Véhicules + Exclusion auto LOA/doublons + Édition
import { db } from "../config/firebase.js";
import { getRankById, getRankLevel, isHighAdmin, DEFAULT_PATROL_TYPES } from "../config/ranks.js";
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
let editingUnitIdx = null;
let scheduleData = {};
let approvedAbsences = [];
let officersList = [];
let policeVehicles = [];

/**
 * Composant ComboBox avec recherche clavier instantanée
 */
function createSearchableSelect(containerEl, { placeholder = "Rechercher...", allowClear = true, onChange = null } = {}) {
  let options = [];
  let selectedValue = "";
  let selectedItem = null;

  containerEl.innerHTML = `
    <div class="combo-wrap">
      <div class="combo-input-row">
        <input type="text" class="combo-input" placeholder="${escapeHtml(placeholder)}" autocomplete="off" />
        ${allowClear ? `<button type="button" class="combo-clear-btn hidden" title="Effacer">×</button>` : ""}
      </div>
      <div class="combo-dropdown hidden"></div>
    </div>
  `;

  const input = containerEl.querySelector(".combo-input");
  const clearBtn = containerEl.querySelector(".combo-clear-btn");
  const dropdown = containerEl.querySelector(".combo-dropdown");

  const updateClearBtn = () => {
    if (clearBtn) clearBtn.classList.toggle("hidden", !selectedValue);
  };

  const renderDropdown = (filterText = "") => {
    const q = filterText.trim().toLowerCase();
    const filtered = q
      ? options.filter((o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q))
      : options;

    if (!filtered.length) {
      dropdown.innerHTML = `<div class="combo-empty">Aucun résultat disponible</div>`;
      return;
    }

    dropdown.innerHTML = filtered.map((o) => `
      <div class="combo-item ${o.value === selectedValue ? "selected" : ""}" data-val="${escapeHtml(o.value)}">
        ${escapeHtml(o.label)}
      </div>
    `).join("");

    dropdown.querySelectorAll(".combo-item").forEach((el) => {
      el.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const val = el.dataset.val;
        const found = options.find((x) => x.value === val) || null;
        selectedValue = found ? found.value : "";
        selectedItem = found;
        input.value = found ? found.label : "";
        dropdown.classList.add("hidden");
        updateClearBtn();
        if (onChange) onChange(selectedValue, selectedItem);
      });
    });
  };

  input.addEventListener("focus", () => {
    renderDropdown("");
    dropdown.classList.remove("hidden");
    input.select();
  });

  input.addEventListener("input", () => {
    renderDropdown(input.value);
    dropdown.classList.remove("hidden");
  });

  input.addEventListener("blur", () => {
    setTimeout(() => {
      dropdown.classList.add("hidden");
      // Restaure le libellé de la valeur sélectionnée si l'utilisateur a tapé sans cliquer
      input.value = selectedItem ? selectedItem.label : "";
    }, 150);
  });

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      selectedValue = "";
      selectedItem = null;
      input.value = "";
      updateClearBtn();
      if (onChange) onChange("", null);
    });
  }

  return {
    setOptions(nextOpts) {
      options = nextOpts;
      if (selectedValue) {
        const stillThere = options.find((o) => o.value === selectedValue);
        if (stillThere) {
          selectedItem = stillThere;
          if (document.activeElement !== input) input.value = stillThere.label;
        } else {
          selectedValue = "";
          selectedItem = null;
          if (document.activeElement !== input) input.value = "";
        }
      }
      updateClearBtn();
    },
    setValue(val) {
      selectedValue = val || "";
      selectedItem = options.find((o) => o.value === selectedValue) || null;
      input.value = selectedItem ? selectedItem.label : (selectedValue || "");
      updateClearBtn();
    },
    getValue() {
      return selectedValue;
    },
    getItem() {
      return selectedItem;
    },
    setPlaceholder(txt) {
      input.placeholder = txt;
    }
  };
}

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
  editingUnitIdx = null;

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
      editingUnitIdx = null;
      container.querySelectorAll("#dispatch-day-tabs .sub-tab").forEach((b) => b.classList.toggle("active", b.dataset.day === activeDay));
      renderCurrentTab(ctx, canEdit);
    });
  });

  unsubAbsences = onSnapshot(query(collection(db, "absences"), where("status", "==", "Approuvée")), (snap) => {
    approvedAbsences = [];
    snap.forEach((d) => approvedAbsences.push(d.data()));
    renderAbsencesBanner();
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

function getPatrolTypes(ctx) {
  return Array.isArray(ctx.patrolTypes) && ctx.patrolTypes.length ? ctx.patrolTypes : DEFAULT_PATROL_TYPES;
}

function inferUnitMeta(u, patrolTypes) {
  const cs = (u.callsign || "").toUpperCase();
  let type = u.type || "";
  if (!type) {
    const found = patrolTypes.find((t) => cs.includes(t.code));
    type = found ? found.code : (formatUnitVehicles(u).length > 1 ? "MARY" : patrolTypes[0].code);
  }
  let station = u.station || "22";
  const m = cs.match(/^(\d+)\s+/);
  if (!u.station && m) station = m[1];
  return { station, type };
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

  const patrolTypes = getPatrolTypes(ctx);
  const dayObj = DAYS.find((d) => d.id === activeDay) || DAYS[1];
  const data = scheduleData[activeDay] || { watchCommander: "Non assigné", notes: "", units: [] };
  const units = Array.isArray(data.units) ? data.units : [];

  if (editingUnitIdx !== null && (editingUnitIdx < 0 || editingUnitIdx >= units.length)) {
    editingUnitIdx = null;
  }
  const editingUnit = editingUnitIdx !== null ? units[editingUnitIdx] : null;
  const editMeta = editingUnit ? inferUnitMeta(editingUnit, patrolTypes) : { station: "22", type: patrolTypes[0].code };
  const editVehs = editingUnit ? formatUnitVehicles(editingUnit) : [];

  // Total agents sur le terrain (toutes patrouilles confondues)
  const allUsedOfficers = new Set();
  units.forEach((u) => formatUnitMembers(u).forEach((m) => { if (m) allUsedOfficers.add(m); }));

  // Agents et véhicules déjà pris par les AUTRES patrouilles (on libère ceux de la patrouille en cours d'édition)
  const usedByOtherOfficers = new Set();
  const usedByOtherVehicles = new Set();
  units.forEach((u, i) => {
    if (i === editingUnitIdx) return;
    formatUnitMembers(u).forEach((m) => { if (m) usedByOtherOfficers.add(m); });
    formatUnitVehicles(u).forEach((v) => { if (v) usedByOtherVehicles.add(v); });
  });

  // Officiers présents (non absents LOA), triés du grade le plus haut au plus bas
  const presentOfficersByRank = [...officersList]
    .filter((o) => !isOfficerAbsent(o))
    .sort((a, b) => {
      const la = getRankById(a.rankId, ctx.ranks).level;
      const lb = getRankById(b.rankId, ctx.ranks).level;
      if (lb !== la) return lb - la;
      return String(a.lastName).localeCompare(String(b.lastName));
    })
    .map((o) => {
      const r = getRankById(o.rankId, ctx.ranks);
      return {
        value: `${o.firstName} ${o.lastName} (#${o.badgeNumber} - ${r.badge})`,
        label: `[${r.badge}] ${o.firstName} ${o.lastName} (#${o.badgeNumber})`,
        badge: o.badgeNumber,
        level: r.level
      };
    });

  // Officiers disponibles (présents ET non pris par une autre patrouille)
  const availableOfficers = presentOfficersByRank.filter((o) => !usedByOtherOfficers.has(o.value));

  // Véhicules LSPD disponibles (non pris par une autre patrouille)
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

  const availableVehicles = rawVehicles.filter((v) => !usedByOtherVehicles.has(v.value));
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
              <div id="wc-combo"></div>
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
        <div class="panel" style="${editingUnit ? "border-top:3px solid var(--accent-gold);" : ""}">
          <div class="panel-header">
            <h3>${editingUnit ? `Modifier : ${escapeHtml(editingUnit.callsign)}` : `Ajouter un Équipage (${dayObj.label})`}</h3>
            <span class="badge-pill ${editingUnit ? "gold" : "green"}" style="font-size:0.68rem;">
              ${editingUnit ? "ÉDITION EN COURS" : `${availableOfficers.length} agent(s) dispo`}
            </span>
          </div>
          <div class="panel-body">
            <form id="add-crew-form">
              <div class="form-row">
                <div class="form-group">
                  <label>N° Station</label>
                  <input type="text" id="crew-station" value="${escapeHtml(editMeta.station)}" placeholder="Ex: 22" required />
                </div>
                <div class="form-group">
                  <label>Type Patrouille</label>
                  <select id="crew-type">
                    ${patrolTypes.map((pt) => `<option value="${escapeHtml(pt.code)}" ${editMeta.type === pt.code ? "selected" : ""}>${escapeHtml(pt.code)} (${escapeHtml(pt.label)})</option>`).join("")}
                  </select>
                </div>
              </div>
              <div class="form-group">
                <label>Officier 1 (Conducteur)</label>
                <div id="combo-driver"></div>
              </div>
              <div class="form-group">
                <label>Officier 2 (Coéquipier — optionnel)</label>
                <div id="combo-partner"></div>
              </div>
              <div class="form-group">
                <label>Officier 3 (3ème binôme — optionnel)</label>
                <div id="combo-partner2"></div>
              </div>
              <div class="form-group">
                <label>Indicatif généré (Modifiable)</label>
                <input type="text" id="crew-callsign" value="${escapeHtml(editingUnit?.callsign || "")}" placeholder="Ex: 22 PAPA 110" required />
              </div>
              <div class="form-group">
                <label id="crew-veh1-label">Véhicule de service LSPD (${availableVehicles.length} dispo)</label>
                <div id="combo-vehicle"></div>
              </div>
              <div id="mary-extra-motos" class="hidden" style="background:var(--bg-input); border:1px solid var(--border-subtle); border-radius:8px; padding:10px; margin-bottom:14px;">
                <div style="font-size:0.74rem; color:var(--accent-secondary); font-weight:700; margin-bottom:8px; text-transform:uppercase;">Patrouille Multi-véhicules / Motos</div>
                <div class="form-group" style="margin-bottom:8px;">
                  <label>Véhicule / Moto 2 (optionnel)</label>
                  <div id="combo-moto2"></div>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label>Véhicule / Moto 3 (optionnel)</label>
                  <div id="combo-moto3"></div>
                </div>
              </div>
              <div style="display:flex; gap:8px;">
                <button type="submit" class="btn btn-primary" style="flex:1;">
                  ${editingUnit ? "Enregistrer les modifications" : "+ Ajouter au planning"}
                </button>
                ${editingUnit ? `<button type="button" class="btn btn-secondary" id="btn-cancel-edit">Annuler</button>` : ""}
              </div>
            </form>
          </div>
        </div>
      ` : ""}

      <div class="panel">
        <div class="panel-header">
          <h3>Répartition des Patrouilles — ${dayObj.label}</h3>
          <div style="display:flex; gap:8px; align-items:center;">
            <span class="badge-pill green">${allUsedOfficers.size} agent(s) sur le terrain</span>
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
                ${canEdit ? `<th>Actions</th>` : ""}
              </tr>
            </thead>
            <tbody>
              ${units.length === 0
                ? `<tr><td colspan="${canEdit ? 4 : 3}" style="text-align:center; color:var(--text-secondary); padding:28px;">Aucun équipage planifié pour ${dayObj.label}.</td></tr>`
                : units.map((u, idx) => {
                  const members = formatUnitMembers(u);
                  const vehs = formatUnitVehicles(u);
                  const isEditingThis = idx === editingUnitIdx;
                  return `
                    <tr style="${isEditingThis ? "background:rgba(245,158,11,0.08);" : ""}">
                      <td><span class="badge-pill ${isEditingThis ? "gold" : ""}">${escapeHtml(u.callsign)}</span></td>
                      <td>
                        <div><strong>${escapeHtml(members[0])}</strong></div>
                        ${members.slice(1).map((m) => `<div style="font-size:0.8rem; color:var(--accent-secondary);">+ ${escapeHtml(m)}</div>`).join("")}
                        ${members.length === 1 ? `<div style="font-size:0.75rem; color:var(--text-muted);">Patrouille Solo</div>` : ""}
                      </td>
                      <td>
                        ${vehs.map((v, vi) => `<div style="${vi === 0 ? "font-weight:700;" : "font-size:0.82rem; color:var(--accent-secondary);"}">${vi > 0 ? "+ " : ""}${escapeHtml(v)}</div>`).join("")}
                      </td>
                      ${canEdit ? `
                        <td>
                          <div class="action-group">
                            <button type="button" class="btn btn-secondary btn-sm btn-edit-crew" data-idx="${idx}">${isEditingThis ? "En cours..." : "Modifier"}</button>
                            <button type="button" class="btn btn-danger btn-sm btn-rem-crew" data-idx="${idx}">Retirer</button>
                          </div>
                        </td>
                      ` : ""}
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
    // Watch Commander ComboBox
    const wcCombo = createSearchableSelect(document.getElementById("wc-combo"), {
      placeholder: "Rechercher un Watch Commander...",
      allowClear: true
    });
    wcCombo.setOptions(presentOfficersByRank);
    if (data.watchCommander && data.watchCommander !== "Non assigné") {
      wcCombo.setValue(data.watchCommander);
    }

    document.getElementById("wc-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      await setDoc(doc(db, "dispatch_schedule", activeDay), {
        watchCommander: wcCombo.getValue() || "Non assigné",
        notes: document.getElementById("wc-notes").value.trim(),
        units,
        updatedBy: `#${ctx.officer.badgeNumber}`,
        updatedAt: serverTimestamp()
      });
      showToast(`Watch Commander de ${dayObj.label} mis à jour.`, "success");
    });

    // ComboBoxes Officiers (1, 2, 3) & Véhicules (1, 2, 3)
    const isCurrentMulti = () => {
      const code = document.getElementById("crew-type")?.value || "";
      const found = patrolTypes.find((t) => t.code === code);
      return Boolean(found?.multiVehicle || code === "MARY");
    };

    const driverCombo = createSearchableSelect(document.getElementById("combo-driver"), {
      placeholder: availableOfficers.length ? "Rechercher Officier 1 (nom, matricule, grade)..." : "Aucun agent disponible",
      allowClear: true,
      onChange: () => updateAutoCallsign()
    });
    const partnerCombo = createSearchableSelect(document.getElementById("combo-partner"), {
      placeholder: "Rechercher Officier 2 (optionnel)...",
      allowClear: true,
      onChange: () => updateAutoCallsign()
    });
    const partner2Combo = createSearchableSelect(document.getElementById("combo-partner2"), {
      placeholder: "Rechercher Officier 3 (optionnel)...",
      allowClear: true,
      onChange: () => updateAutoCallsign()
    });

    const veh1Combo = createSearchableSelect(document.getElementById("combo-vehicle"), {
      placeholder: "Rechercher un véhicule (modèle ou plaque)...",
      allowClear: true,
      onChange: () => syncVehicleCombos()
    });
    const moto2Combo = createSearchableSelect(document.getElementById("combo-moto2"), {
      placeholder: "Rechercher Véhicule / Moto 2...",
      allowClear: true,
      onChange: () => syncVehicleCombos()
    });
    const moto3Combo = createSearchableSelect(document.getElementById("combo-moto3"), {
      placeholder: "Rechercher Véhicule / Moto 3...",
      allowClear: true,
      onChange: () => syncVehicleCombos()
    });

    const offCombos = [driverCombo, partnerCombo, partner2Combo];
    const vehCombos = [veh1Combo, moto2Combo, moto3Combo];

    const syncOfficerCombos = () => {
      const vals = offCombos.map((c) => c.getValue());
      offCombos.forEach((combo, idx) => {
        const chosenElsewhere = new Set(vals.filter((v, i) => i !== idx && v));
        combo.setOptions(availableOfficers.filter((o) => !chosenElsewhere.has(o.value)));
      });
    };

    const syncVehicleCombos = () => {
      const multi = isCurrentMulti();
      const isMary = document.getElementById("crew-type")?.value === "MARY";
      document.getElementById("mary-extra-motos")?.classList.toggle("hidden", !multi);
      const lbl = document.getElementById("crew-veh1-label");
      const pool = isMary ? motoPool : availableVehicles;
      if (lbl) {
        lbl.textContent = isMary
          ? `Moto 1 (Officier 1 — ${pool.length} dispo)`
          : `Véhicule de service LSPD (${pool.length} dispo)`;
      }

      if (!multi) {
        moto2Combo.setValue("");
        moto3Combo.setValue("");
      }

      const vals = vehCombos.map((c) => c.getValue());
      vehCombos.forEach((combo, idx) => {
        const chosenElsewhere = new Set(vals.filter((v, i) => i !== idx && v));
        combo.setOptions(pool.filter((v) => !chosenElsewhere.has(v.value)));
      });
    };

    const updateAutoCallsign = () => {
      syncOfficerCombos();
      syncVehicleCombos();

      const st = (document.getElementById("crew-station")?.value || "22").trim();
      const tp = document.getElementById("crew-type")?.value || patrolTypes[0].code;

      let bestBadge = "";
      let bestLvl = -1;
      offCombos.forEach((c) => {
        const item = c.getItem();
        if (item && item.badge && Number(item.level || 0) > bestLvl) {
          bestBadge = item.badge;
          bestLvl = Number(item.level || 0);
        }
      });
      if (bestBadge) {
        document.getElementById("crew-callsign").value = `${st} ${tp} ${bestBadge}`.toUpperCase();
      }
    };

    // Initialisation des options + pré-remplissage si mode édition
    syncOfficerCombos();
    syncVehicleCombos();
    if (editingUnit) {
      driverCombo.setValue(editingUnit.driver || "");
      partnerCombo.setValue(editingUnit.partner || "");
      partner2Combo.setValue(editingUnit.partner2 || "");
      syncOfficerCombos();

      veh1Combo.setValue(editVehs[0] || "");
      moto2Combo.setValue(editVehs[1] || "");
      moto3Combo.setValue(editVehs[2] || "");
      syncVehicleCombos();
    }

    ["crew-station", "crew-type"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", updateAutoCallsign);
      document.getElementById(id)?.addEventListener("input", updateAutoCallsign);
    });

    document.getElementById("btn-cancel-edit")?.addEventListener("click", () => {
      editingUnitIdx = null;
      renderDayView(ctx, canEdit);
    });

    wrap.querySelectorAll(".btn-edit-crew").forEach((btn) => {
      btn.addEventListener("click", () => {
        editingUnitIdx = Number(btn.dataset.idx);
        renderDayView(ctx, canEdit);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    document.getElementById("add-crew-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const driver = driverCombo.getValue();
      if (!driver) {
        showToast("Veuillez sélectionner au moins l'Officier 1.", "error");
        return;
      }
      const v1 = veh1Combo.getValue();
      if (!v1) {
        showToast("Veuillez sélectionner un véhicule disponible.", "error");
        return;
      }
      const station = document.getElementById("crew-station").value.trim();
      const type = document.getElementById("crew-type").value;
      const multi = isCurrentMulti();

      const vehicles = [v1];
      if (multi) {
        const m2 = moto2Combo.getValue();
        const m3 = moto3Combo.getValue();
        if (m2) vehicles.push(m2);
        if (m3) vehicles.push(m3);
      }

      const unitObj = {
        station,
        type,
        callsign: document.getElementById("crew-callsign").value.trim().toUpperCase(),
        driver,
        partner: partnerCombo.getValue(),
        partner2: partner2Combo.getValue(),
        vehicle: v1,
        vehicles
      };

      const isEdit = editingUnitIdx !== null;
      const nextUnits = isEdit
        ? units.map((u, i) => (i === editingUnitIdx ? unitObj : u))
        : [...units, unitObj];

      editingUnitIdx = null;
      await setDoc(doc(db, "dispatch_schedule", activeDay), {
        watchCommander: data.watchCommander || "Non assigné",
        notes: data.notes || "",
        units: nextUnits,
        updatedBy: `#${ctx.officer.badgeNumber}`,
        updatedAt: serverTimestamp()
      });
      showToast(isEdit ? "Patrouille modifiée !" : "Équipage ajouté au planning !", "success");
    });

    wrap.querySelectorAll(".btn-rem-crew").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.dataset.idx);
        if (editingUnitIdx === idx) editingUnitIdx = null;
        else if (editingUnitIdx !== null && idx < editingUnitIdx) editingUnitIdx--;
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
  editingUnitIdx = null;
}

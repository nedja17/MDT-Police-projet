// Module Planning Dispatch Hebdomadaire + Résumé Semaine + Liaison Absences (LOA)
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
  });

  unsubSchedule = onSnapshot(collection(db, "dispatch_schedule"), (snap) => {
    scheduleData = {};
    snap.forEach((d) => { scheduleData[d.id] = d.data(); });
    renderCurrentTab(ctx, canEdit);
  });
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
      <strong>Officiers en Absence approuvée (LOA) :</strong>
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
            return `
              <div style="background:var(--bg-input); border:1px solid var(--border-subtle); border-top:3px solid var(--accent-primary); border-radius:8px; padding:14px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                  <strong style="font-size:0.95rem; text-transform:uppercase;">${d.label}</strong>
                  <span class="badge-pill">${units.length} équipage(s)</span>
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

  // Officiers triés du grade le plus haut au plus bas (pour Watch Commander & équipages)
  const officersByRank = [...officersList].sort((a, b) => {
    const la = getRankById(a.rankId, ctx.ranks).level;
    const lb = getRankById(b.rankId, ctx.ranks).level;
    if (lb !== la) return lb - la;
    return String(a.lastName).localeCompare(String(b.lastName));
  });

  const offOptions = officersByRank.map((o) => {
    const r = getRankById(o.rankId, ctx.ranks);
    const label = `${o.firstName} ${o.lastName} (#${o.badgeNumber} - ${r.badge})`;
    return `<option value="${escapeHtml(label)}" data-badge="${escapeHtml(o.badgeNumber)}" data-level="${r.level}">${escapeHtml(label)}</option>`;
  }).join("");

  const vehOptions = policeVehicles.length
    ? policeVehicles.map((v) => `<option value="${escapeHtml(v.model + " [" + v.plate + "]")}">${escapeHtml(v.model)} — ${escapeHtml(v.plate)}</option>`).join("")
    : `<option value="Crown Victoria [LSPD-01]">Crown Victoria [LSPD-01]</option><option value="Buffalo STX [LSPD-02]">Buffalo STX [LSPD-02]</option>`;

  const motoList = policeVehicles.filter((v) => (v.model || "").toLowerCase().includes("moto") || (v.model || "").toLowerCase().includes("hakuchou"));
  const motoOptions = (motoList.length ? motoList : policeVehicles).map((v) =>
    `<option value="${escapeHtml(v.model + " [" + v.plate + "]")}">${escapeHtml(v.model)} — ${escapeHtml(v.plate)}</option>`
  ).join("") || `<option value="Moto Police Hakuchou [LSPD-M1]">Moto Police Hakuchou [LSPD-M1]</option>`;

  wrap.innerHTML = `
    <div class="panel" style="border-left:4px solid var(--accent-gold);">
      <div class="panel-header">
        <div>
          <h3>Watch Commander — ${dayObj.label}</h3>
          <div class="form-hint">Superviseur responsable du dispatch et des patrouilles pour la journée (trié du plus haut grade au plus bas).</div>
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
                ${officersByRank.map((o) => {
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
          <div class="panel-header"><h3>Ajouter un Équipage (${dayObj.label})</h3></div>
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
                <select id="crew-driver" required>
                  <option value="">— Choisir —</option>
                  ${offOptions}
                </select>
              </div>
              <div class="form-group">
                <label>Officier 2 (Coéquipier — optionnel)</label>
                <select id="crew-partner">
                  <option value="">— Aucun —</option>
                  ${offOptions}
                </select>
              </div>
              <div class="form-group">
                <label>Officier 3 (3ème binôme — optionnel)</label>
                <select id="crew-partner2">
                  <option value="">— Aucun —</option>
                  ${offOptions}
                </select>
              </div>
              <div class="form-group">
                <label>Indicatif généré (Modifiable)</label>
                <input type="text" id="crew-callsign" placeholder="Ex: 22 PAPA 110" required />
              </div>
              <div class="form-group">
                <label id="crew-veh1-label">Véhicule de service LSPD</label>
                <select id="crew-vehicle" required>${vehOptions}</select>
              </div>
              <div id="mary-extra-motos" class="hidden" style="background:var(--bg-input); border:1px solid var(--border-subtle); border-radius:8px; padding:10px; margin-bottom:14px;">
                <div style="font-size:0.74rem; color:var(--accent-secondary); font-weight:700; margin-bottom:8px; text-transform:uppercase;">Patrouille MARY — Motos supplémentaires</div>
                <div class="form-group" style="margin-bottom:8px;">
                  <label>Moto 2 (optionnel)</label>
                  <select id="crew-moto2">
                    <option value="">— Aucune —</option>
                    ${motoOptions}
                  </select>
                </div>
                <div class="form-group" style="margin-bottom:0;">
                  <label>Moto 3 (optionnel)</label>
                  <select id="crew-moto3">
                    <option value="">— Aucune —</option>
                    ${motoOptions}
                  </select>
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
          <span class="badge-pill">${units.length} équipage(s)</span>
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

    const toggleMaryMotos = () => {
      const isMary = document.getElementById("crew-type")?.value === "MARY";
      document.getElementById("mary-extra-motos")?.classList.toggle("hidden", !isMary);
      const lbl = document.getElementById("crew-veh1-label");
      if (lbl) lbl.textContent = isMary ? "Moto 1 (Officier 1)" : "Véhicule de service LSPD";
    };

    const updateAutoCallsign = () => {
      toggleMaryMotos();
      const st = (document.getElementById("crew-station")?.value || "22").trim();
      const tp = document.getElementById("crew-type")?.value || "PAPA";
      const selects = ["crew-driver", "crew-partner", "crew-partner2"];

      let bestBadge = "";
      let bestLvl = -1;
      selects.forEach((id) => {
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

    ["crew-station", "crew-type", "crew-driver", "crew-partner", "crew-partner2"].forEach((id) => {
      document.getElementById(id)?.addEventListener("change", updateAutoCallsign);
      document.getElementById(id)?.addEventListener("input", updateAutoCallsign);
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
      toggleMaryMotos();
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
  if (unsubAbsences) { unsubAbsences(); unsubAbsences = null; }
}

// Recherche Globale Instantanée (Ctrl+K) : Citoyens, Plaques, Armes, Rapports & Preuves
import { db } from "../config/firebase.js";
import { escapeHtml } from "./utils.js";
import { collection, getDocs } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let cache = null;
let cacheTime = 0;

async function ensureCache() {
  const now = Date.now();
  if (cache && now - cacheTime < 30000) return cache;

  const [citSnap, vehSnap, wpnSnap, repSnap, evSnap] = await Promise.all([
    getDocs(collection(db, "citizens")),
    getDocs(collection(db, "vehicles")),
    getDocs(collection(db, "weapons")),
    getDocs(collection(db, "reports")),
    getDocs(collection(db, "evidence_cases"))
  ]);

  cache = {
    citizens: citSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    vehicles: vehSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    weapons:  wpnSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    reports:  repSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    evidence: evSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
  };
  cacheTime = now;
  return cache;
}

export function initGlobalSearch() {
  if (document.getElementById("global-search-modal")) return;

  const modal = document.createElement("div");
  modal.id = "global-search-modal";
  modal.className = "search-modal-backdrop hidden";
  modal.innerHTML = `
    <div class="search-modal-card">
      <div class="search-modal-head">
        <input type="text" id="global-search-input" placeholder="Rechercher un nom, une plaque, un n° de série d'arme, un rapport, un dossier..." autocomplete="off" />
        <button type="button" class="btn btn-secondary btn-sm" id="btn-close-gsearch">Échap</button>
      </div>
      <div class="search-modal-results" id="global-search-results">
        <div style="padding:24px; text-align:center; color:var(--text-muted); font-size:0.85rem;">
          Tapez au moins 2 caractères pour fouiller toutes les bases de données du MDT.
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  const input = document.getElementById("global-search-input");
  const resultsEl = document.getElementById("global-search-results");

  const openModal = () => {
    modal.classList.remove("hidden");
    input.value = "";
    input.focus();
    ensureCache();
  };

  const closeModal = () => {
    modal.classList.add("hidden");
  };

  document.getElementById("btn-close-gsearch").addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => { if (e.target === modal) closeModal(); });

  const triggerBtn = document.getElementById("btn-open-gsearch");
  if (triggerBtn) triggerBtn.addEventListener("click", openModal);

  window.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (modal.classList.contains("hidden")) openModal();
      else closeModal();
    } else if (e.key === "Escape" && !modal.classList.contains("hidden")) {
      closeModal();
    }
  });

  input.addEventListener("input", async () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) {
      resultsEl.innerHTML = `<div style="padding:24px; text-align:center; color:var(--text-muted); font-size:0.85rem;">Tapez au moins 2 caractères...</div>`;
      return;
    }

    const data = await ensureCache();
    const sections = [];

    const cits = data.citizens.filter((c) => `${c.firstName} ${c.lastName} ${c.phone || ""} ${c.job || ""}`.toLowerCase().includes(q)).slice(0, 6);
    if (cits.length) {
      sections.push({
        title: "Citoyens",
        route: "#citizens",
        items: cits.map((c) => ({
          main: `${c.firstName} ${c.lastName}`,
          sub: `${c.job || "Civil"} • Tél: ${c.phone || "—"}`,
          badge: c.wanted ? `<span class="badge-pill red">RECHERCHÉ</span>` : `<span class="badge-pill green">RAS</span>`
        }))
      });
    }

    const vehs = data.vehicles.filter((v) => `${v.plate} ${v.model} ${v.owner}`.toLowerCase().includes(q)).slice(0, 6);
    if (vehs.length) {
      sections.push({
        title: "Véhicules",
        route: "#registry",
        items: vehs.map((v) => ({
          main: `[${v.plate}] ${v.model}`,
          sub: `Propriétaire : ${v.owner} (${v.color || "—"})`,
          badge: `<span class="badge-pill ${v.status?.includes("Volé") ? "red" : "green"}">${escapeHtml(v.status || "En règle")}</span>`
        }))
      });
    }

    const wpns = data.weapons.filter((w) => `${w.serial} ${w.model} ${w.owner}`.toLowerCase().includes(q)).slice(0, 6);
    if (wpns.length) {
      sections.push({
        title: "Armes",
        route: "#registry",
        items: wpns.map((w) => ({
          main: `${w.serial} — ${w.model}`,
          sub: `Détenteur : ${w.owner}`,
          badge: `<span class="badge-pill ${w.status?.includes("Légale") ? "green" : "red"}">${escapeHtml(w.status || "")}</span>`
        }))
      });
    }

    const reps = data.reports.filter((r) => `${r.title} ${r.suspectName || ""} ${(r.charges || []).join(" ")}`.toLowerCase().includes(q)).slice(0, 5);
    if (reps.length) {
      sections.push({
        title: "Rapports & Casiers",
        route: "#reports",
        items: reps.map((r) => ({
          main: r.title,
          sub: `Suspect : ${r.suspectName || "—"} • Amende: $${r.totalFine || 0}`,
          badge: `<span class="badge-pill gold">${r.totalJail || 0}m</span>`
        }))
      });
    }

    const evs = data.evidence.filter((ev) => `${ev.title} ${ev.type} ${ev.location || ""}`.toLowerCase().includes(q)).slice(0, 5);
    if (evs.length) {
      sections.push({
        title: "Dossiers Preuves",
        route: "#evidence",
        items: evs.map((ev) => ({
          main: ev.title,
          sub: `${ev.type} • ${ev.location || "—"}`,
          badge: `<span class="badge-pill ${ev.status === "closed" ? "gray" : "gold"}">${ev.status === "closed" ? "CLÔTURÉ" : "EN COURS"}</span>`
        }))
      });
    }

    if (!sections.length) {
      resultsEl.innerHTML = `<div style="padding:24px; text-align:center; color:var(--text-muted);">Aucun résultat pour « ${escapeHtml(q)} ».</div>`;
      return;
    }

    resultsEl.innerHTML = sections.map((sec) => `
      <div class="gsearch-group">
        <div class="gsearch-group-title">${sec.title}</div>
        ${sec.items.map((it) => `
          <div class="gsearch-item" data-route="${sec.route}">
            <div>
              <strong>${escapeHtml(it.main)}</strong>
              <div style="font-size:0.75rem; color:var(--text-muted);">${escapeHtml(it.sub)}</div>
            </div>
            ${it.badge}
          </div>
        `).join("")}
      </div>
    `).join("");

    resultsEl.querySelectorAll(".gsearch-item").forEach((el) => {
      el.addEventListener("click", () => {
        window.location.hash = el.dataset.route;
        closeModal();
      });
    });
  });
}

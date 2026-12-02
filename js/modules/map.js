// Module Carte Tactique Interactive de Los Santos & Blaine County (DOA, Gangs, Caméras, Zones à risque)
import { db } from "../config/firebase.js";
import { hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, addDoc, deleteDoc, doc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubMarkers = null;

const MARKER_CATS = {
  doa:    { label: "DOA / Stupéfiants", color: "#10b981", icon: "💊" },
  gang:   { label: "Territoire Gang",   color: "#a855f7", icon: "💀" },
  risk:   { label: "Zone à Risque",     color: "#ef4444", icon: "⚠️" },
  camera: { label: "Caméra / Radars",   color: "#38bdf8", icon: "📷" },
  ops:    { label: "Intervention / POI",color: "#f59e0b", icon: "🚓" }
};

export function renderMap(container, ctx) {
  cleanupMap();

  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);
  let pendingCoords = null;
  let markersCache = [];

  container.innerHTML = `
    <div class="two-col">
      <!-- COLONNE GAUCHE : Contrôles & Ajout de marqueur -->
      <div class="panel">
        <div class="panel-header"><h3>Poser un Marqueur Tactique</h3></div>
        <div class="panel-body">
          <div class="alert-box info" style="display:block; font-size:0.8rem;">
            <strong>1.</strong> Cliquez n'importe où sur la carte de San Andreas à droite pour placer le viseur.<br/>
            <strong>2.</strong> Choisissez la catégorie (DOA, Gang, Caméra...) et enregistrez.
          </div>
          <form id="map-marker-form">
            <div class="form-row">
              <div class="form-group">
                <label>Position X / Y</label>
                <input type="text" id="mk-coords" placeholder="Cliquez sur la carte →" readonly required />
              </div>
              <div class="form-group">
                <label>Catégorie</label>
                <select id="mk-cat">
                  ${Object.entries(MARKER_CATS).map(([k, v]) => `<option value="${k}">${v.icon} ${v.label}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="form-group">
              <label>Nom du point / Secteur</label>
              <input type="text" id="mk-title" placeholder="Ex: Labo Meth Sandy Shores, Deal Grove..." required />
            </div>
            <div class="form-group">
              <label>Informations de renseignement</label>
              <textarea id="mk-desc" placeholder="Heures d'activité, véhicules repérés, niveau de menace..."></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-full">Enregistrer le marqueur</button>
          </form>

          <hr style="border:none; border-top:1px solid var(--border-subtle); margin:18px 0;" />

          <label>Filtrer les marqueurs</label>
          <select id="map-filter-cat" style="margin-bottom:12px;">
            <option value="all">Toutes les catégories</option>
            ${Object.entries(MARKER_CATS).map(([k, v]) => `<option value="${k}">${v.icon} ${v.label}</option>`).join("")}
          </select>

          <div id="map-markers-list" style="max-height:260px; overflow-y:auto;"></div>
        </div>
      </div>

      <!-- COLONNE DROITE : Carte Interactive GTA V -->
      <div class="panel">
        <div class="panel-header">
          <h3>Carte Tactique — San Andreas (Los Santos & Blaine County)</h3>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            ${Object.values(MARKER_CATS).map((c) => `<span class="role-chip" style="color:${c.color}; border-color:${c.color}55;">${c.icon} ${c.label}</span>`).join("")}
          </div>
        </div>
        <div class="panel-body" style="padding:12px;">
          <div class="gtav-map-stage" id="gtav-map-stage">
            <!-- Carte Tactique Vectorielle fidèle à l'île de San Andreas (GTA V) -->
            <svg viewBox="0 0 800 960" class="gtav-map-svg" aria-label="Carte GTA V San Andreas">
              <defs>
                <pattern id="tacGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(56,189,248,0.08)" stroke-width="1"/>
                </pattern>
              </defs>
              <!-- Océan -->
              <rect width="800" height="960" fill="#071526"/>
              <rect width="800" height="960" fill="url(#tacGrid)"/>

              <!-- Île de San Andreas (forme reconnaissable) -->
              <path d="M 380,45 L 485,68 L 545,140 L 605,220 L 645,350 L 660,480 L 620,610 L 585,730 L 520,835 L 430,895 L 330,885 L 250,835 L 185,755 L 155,640 L 135,510 L 160,380 L 210,270 L 275,165 L 325,85 Z"
                    fill="#142234" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="2.5"/>

              <!-- Alamo Sea -->
              <path d="M 340,295 Q 430,275 495,315 Q 510,365 440,385 Q 350,380 330,335 Z"
                    fill="#0a2540" stroke="#38bdf8" stroke-opacity="0.4" stroke-width="1.5"/>

              <!-- Mont Chiliad -->
              <polygon points="365,120 435,200 295,200" fill="#1e2f47" stroke="rgba(148,163,184,0.3)" stroke-width="1"/>

              <!-- Autoroutes principales (Route 68, Senora Fwy, Great Ocean Hwy) -->
              <path d="M 390,70 Q 560,240 570,480 Q 565,680 450,810" fill="none" stroke="#f59e0b" stroke-opacity="0.45" stroke-width="3"/>
              <path d="M 370,70 Q 210,260 190,520 Q 200,720 340,830" fill="none" stroke="#f59e0b" stroke-opacity="0.45" stroke-width="3"/>
              <path d="M 195,430 Q 380,415 570,445" fill="none" stroke="#94a3b8" stroke-opacity="0.4" stroke-width="2"/>
              <path d="M 210,640 Q 400,620 575,650" fill="none" stroke="#94a3b8" stroke-opacity="0.4" stroke-width="2"/>

              <!-- Labels des secteurs majeurs GTA V -->
              <g fill="#94a3b8" font-family="monospace" font-size="13" font-weight="bold" text-anchor="middle">
                <text x="395" y="88" fill="#38bdf8">PALETO BAY</text>
                <text x="365" y="185" font-size="11">MOUNT CHILIAD</text>
                <text x="530" y="235">GRAPESEED</text>
                <text x="425" y="340" fill="#38bdf8" font-size="11">ALAMO SEA</text>
                <text x="485" y="405" fill="#fcd34d">SANDY SHORES</text>
                <text x="230" y="375">FORT ZANCUDO</text>
                <text x="360" y="510">VINEWOOD HILLS</text>
                <text x="260" y="610">ROCKFORD HILLS</text>
                <text x="205" y="675">DEL PERRO</text>
                <text x="405" y="670" fill="#38bdf8">MISSION ROW (LSPD)</text>
                <text x="520" y="665">LA MESA</text>
                <text x="395" y="750" fill="#f87171">DAVIS / GROVE ST</text>
                <text x="495" y="760">RANCHO</text>
                <text x="285" y="820">LSIA (AÉROPORT)</text>
                <text x="455" y="855">DOCKS / PORT</text>
              </g>
            </svg>

            <!-- Couche des marqueurs interactifs -->
            <div id="gtav-markers-layer" class="gtav-markers-layer"></div>
            <div id="gtav-pending-pin" class="gtav-pending-pin hidden"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  const stage = document.getElementById("gtav-map-stage");
  const layer = document.getElementById("gtav-markers-layer");
  const pendingPin = document.getElementById("gtav-pending-pin");

  stage.addEventListener("click", (e) => {
    if (e.target.closest(".gtav-marker-pin")) return;
    const rect = stage.getBoundingClientRect();
    const xPct = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(2));
    const yPct = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(2));
    pendingCoords = { x: xPct, y: yPct };
    document.getElementById("mk-coords").value = `X:${xPct}% / Y:${yPct}%`;
    pendingPin.style.left = `${xPct}%`;
    pendingPin.style.top = `${yPct}%`;
    pendingPin.classList.remove("hidden");
  });

  document.getElementById("map-marker-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!pendingCoords) {
      showToast("Cliquez d'abord sur la carte pour choisir un emplacement.", "error");
      return;
    }
    const cat = document.getElementById("mk-cat").value;
    const title = document.getElementById("mk-title").value.trim();
    await addDoc(collection(db, "map_markers"), {
      x: pendingCoords.x,
      y: pendingCoords.y,
      category: cat,
      title,
      description: document.getElementById("mk-desc").value.trim(),
      createdBy: `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`,
      createdAt: serverTimestamp()
    });
    logAudit(ctx.officer, "Marqueur Carte ajouté", title, MARKER_CATS[cat]?.label || cat);
    e.target.reset();
    pendingCoords = null;
    pendingPin.classList.add("hidden");
    showToast(`Marqueur "${title}" placé sur la carte !`, "success");
  });

  const renderMarkers = () => {
    const filter = document.getElementById("map-filter-cat")?.value || "all";
    const listEl = document.getElementById("map-markers-list");
    if (!layer || !listEl) return;

    const visible = filter === "all" ? markersCache : markersCache.filter((m) => m.category === filter);

    layer.innerHTML = visible.map((m) => {
      const cat = MARKER_CATS[m.category] || MARKER_CATS.ops;
      return `
        <div class="gtav-marker-pin" style="left:${m.x}%; top:${m.y}%; border-color:${cat.color};" title="${escapeHtml(m.title)} — ${escapeHtml(m.description || "")}">
          <span>${cat.icon}</span>
          <div class="gtav-marker-tooltip">
            <strong style="color:${cat.color};">${escapeHtml(m.title)}</strong>
            <div style="font-size:0.72rem; color:var(--text-secondary); margin-top:2px;">${escapeHtml(m.description || "Aucun détail")}</div>
            <div style="font-size:0.66rem; color:var(--text-muted); margin-top:3px;">Par ${escapeHtml(m.createdBy || "")}</div>
          </div>
        </div>
      `;
    }).join("");

    if (!visible.length) {
      listEl.innerHTML = `<div style="text-align:center; color:var(--text-muted); font-size:0.8rem; padding:12px;">Aucun marqueur dans cette catégorie.</div>`;
      return;
    }

    listEl.innerHTML = visible.map((m) => {
      const cat = MARKER_CATS[m.category] || MARKER_CATS.ops;
      return `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px; border-bottom:1px solid var(--border-subtle); font-size:0.8rem;">
          <div>
            <span>${cat.icon}</span> <strong>${escapeHtml(m.title)}</strong>
            <div style="font-size:0.72rem; color:var(--text-muted);">${escapeHtml(m.description || "").slice(0, 55)}</div>
          </div>
          ${canDelete ? `<button class="btn btn-danger btn-sm btn-del-mk" data-id="${m.id}">X</button>` : ""}
        </div>
      `;
    }).join("");

    listEl.querySelectorAll(".btn-del-mk").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer ce marqueur de la carte ?")) return;
        await deleteDoc(doc(db, "map_markers", btn.dataset.id));
        showToast("Marqueur retiré.", "info");
      });
    });
  };

  document.getElementById("map-filter-cat").addEventListener("change", renderMarkers);
  unsubMarkers = onSnapshot(query(collection(db, "map_markers"), orderBy("createdAt", "desc")), (snap) => {
    markersCache = [];
    snap.forEach((d) => markersCache.push({ id: d.id, ...d.data() }));
    renderMarkers();
  });
}

export function cleanupMap() {
  if (unsubMarkers) { unsubMarkers(); unsubMarkers = null; }
}

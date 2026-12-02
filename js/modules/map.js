// Module Carte de la Ville — Vraie Carte GTA V Interactive avec Zoom & Déplacement
import { db } from "../config/firebase.js";
import { hasActionPermission } from "../config/ranks.js";
import { escapeHtml, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, addDoc, deleteDoc, doc,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubMarkers = null;

// Vraie image haute résolution de la carte de GTA V (Atlas / Satellite)
const GTAV_MAP_URL = "https://www.bragitoff.com/wp-content/uploads/2015/11/GTAV-HD-MAP-satellite.jpg";
const GTAV_MAP_FALLBACK = "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4e/GTA_V_Map.jpg/1024px-GTA_V_Map.jpg";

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

  // État Zoom & Pan
  let scale = 1;
  let panX = 0;
  let panY = 0;
  let isDragging = false;
  let dragMoved = false;
  let startX = 0;
  let startY = 0;

  container.innerHTML = `
    <div class="two-col">
      <!-- COLONNE GAUCHE : Contrôles & Ajout de marqueur -->
      <div class="panel">
        <div class="panel-header"><h3>Poser un Marqueur</h3></div>
        <div class="panel-body">
          <div class="alert-box info" style="display:block; font-size:0.8rem;">
            <strong>Molette / + / -</strong> pour zoomer • <strong>Cliquer-glisser</strong> pour déplacer • <strong>Clic simple</strong> pour poser un point.
          </div>
          <form id="map-marker-form">
            <div class="form-row">
              <div class="form-group">
                <label>Position sur la carte</label>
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

          <hr style="border:none; border-top:1px solid var(--border-subtle); margin:16px 0;" />

          <label>Filtrer les marqueurs</label>
          <select id="map-filter-cat" style="margin-bottom:10px;">
            <option value="all">Toutes les catégories</option>
            ${Object.entries(MARKER_CATS).map(([k, v]) => `<option value="${k}">${v.icon} ${v.label}</option>`).join("")}
          </select>

          <div id="map-markers-list" style="max-height:250px; overflow-y:auto;"></div>
        </div>
      </div>

      <!-- COLONNE DROITE : Vraie Carte GTA V Zoomable -->
      <div class="panel">
        <div class="panel-header">
          <h3>Carte de la Ville — Los Santos & Blaine County</h3>
          <div class="action-group">
            <button type="button" class="btn btn-secondary btn-sm" id="btn-zoom-in">Zoom +</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-zoom-out">Zoom -</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-zoom-reset">Réinitialiser (100%)</button>
            <span class="badge-pill" id="map-zoom-label">100%</span>
          </div>
        </div>
        <div class="panel-body" style="padding:10px;">
          <div class="gtav-map-viewport" id="gtav-map-viewport" style="position:relative; width:100%; height:72vh; min-height:520px; overflow:hidden; background:#071526; border-radius:10px; border:1px solid var(--border-strong); cursor:grab; user-select:none;">
            <div id="gtav-map-canvas" style="position:relative; width:100%; transform-origin: 0 0; will-change: transform;">
              <img id="gtav-map-img" src="${GTAV_MAP_URL}" onerror="this.onerror=null; this.src='${GTAV_MAP_FALLBACK}';" alt="Carte de la Ville GTA V" draggable="false" style="display:block; width:100%; height:auto; pointer-events:none;" />
              <div id="gtav-markers-layer" class="gtav-markers-layer"></div>
              <div id="gtav-pending-pin" class="gtav-pending-pin hidden"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;

  const viewport = document.getElementById("gtav-map-viewport");
  const canvas = document.getElementById("gtav-map-canvas");
  const layer = document.getElementById("gtav-markers-layer");
  const pendingPin = document.getElementById("gtav-pending-pin");
  const zoomLabel = document.getElementById("map-zoom-label");

  const applyTransform = () => {
    canvas.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
    zoomLabel.textContent = `${Math.round(scale * 100)}%`;
    // Garder les pins à une taille lisible quand on zoome
    canvas.querySelectorAll(".gtav-marker-pin, .gtav-pending-pin").forEach((pin) => {
      pin.style.transform = `translate(-50%, -50%) scale(${1 / Math.sqrt(scale)})`;
    });
  };

  const setZoom = (nextScale, centerX = null, centerY = null) => {
    const clamped = Math.min(5, Math.max(0.8, nextScale));
    if (centerX !== null && centerY !== null) {
      const ratio = clamped / scale;
      panX = centerX - (centerX - panX) * ratio;
      panY = centerY - (centerY - panY) * ratio;
    }
    scale = clamped;
    applyTransform();
  };

  document.getElementById("btn-zoom-in").addEventListener("click", () => setZoom(scale * 1.35, viewport.clientWidth / 2, viewport.clientHeight / 2));
  document.getElementById("btn-zoom-out").addEventListener("click", () => setZoom(scale / 1.35, viewport.clientWidth / 2, viewport.clientHeight / 2));
  document.getElementById("btn-zoom-reset").addEventListener("click", () => { scale = 1; panX = 0; panY = 0; applyTransform(); });

  // Zoom à la molette de la souris
  viewport.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = viewport.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
    setZoom(scale * factor, cx, cy);
  }, { passive: false });

  // Déplacement (Pan) en cliquant-glissant
  viewport.addEventListener("mousedown", (e) => {
    if (e.target.closest(".gtav-marker-pin")) return;
    isDragging = true;
    dragMoved = false;
    startX = e.clientX - panX;
    startY = e.clientY - panY;
    viewport.style.cursor = "grabbing";
  });

  window.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    const nx = e.clientX - startX;
    const ny = e.clientY - startY;
    if (Math.abs(nx - panX) > 4 || Math.abs(ny - panY) > 4) dragMoved = true;
    panX = nx;
    panY = ny;
    applyTransform();
  });

  window.addEventListener("mouseup", () => {
    if (!isDragging) return;
    isDragging = false;
    viewport.style.cursor = "grab";
  });

  // Clic simple (sans glisser) -> placer le marqueur
  canvas.addEventListener("click", (e) => {
    if (dragMoved || e.target.closest(".gtav-marker-pin")) return;
    const rect = canvas.getBoundingClientRect();
    const xPct = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(2));
    const yPct = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(2));
    pendingCoords = { x: xPct, y: yPct };
    document.getElementById("mk-coords").value = `X:${xPct}% / Y:${yPct}%`;
    pendingPin.style.left = `${xPct}%`;
    pendingPin.style.top = `${yPct}%`;
    pendingPin.classList.remove("hidden");
    applyTransform();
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
        <div class="gtav-marker-pin" style="left:${m.x}%; top:${m.y}%; border-color:${cat.color};" title="${escapeHtml(m.title)}">
          <span>${cat.icon}</span>
          <div class="gtav-marker-tooltip">
            <strong style="color:${cat.color};">${escapeHtml(m.title)}</strong>
            <div style="font-size:0.72rem; color:var(--text-secondary); margin-top:2px;">${escapeHtml(m.description || "Aucun détail")}</div>
            <div style="font-size:0.66rem; color:var(--text-muted); margin-top:3px;">Par ${escapeHtml(m.createdBy || "")}</div>
          </div>
        </div>
      `;
    }).join("");

    applyTransform();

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
        if (!confirm("Supprimer ce marqueur ?")) return;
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

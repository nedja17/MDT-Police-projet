// Module Dossiers de Preuves : Braquages, Otages, Galerie Photos & Clôture de Dossier
import { db } from "../config/firebase.js";
import { hasActionPermission, getRankLevel } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast, createImagePasteZone } from "../core/utils.js";
import { logAudit, printOfficialDocument } from "../core/audit.js";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  arrayUnion,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubCases = null;
let allCases = [];
let selectedCaseId = null;

/**
 * Compresse une image locale (depuis le PC) en DataURL JPEG légère pour stockage direct dans Firestore
 */
function compressImageFile(file, maxWidth = 900, quality = 0.72) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Lecture fichier impossible"));
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => reject(new Error("Image invalide"));
      img.onload = () => {
        let w = img.width;
        let h = img.height;
        if (w > maxWidth) {
          h = Math.round((h * maxWidth) / w);
          w = maxWidth;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const c2d = canvas.getContext("2d");
        c2d.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export function renderEvidence(container, ctx) {
  cleanupEvidence();

  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);
  const canReopen = getRankLevel(ctx.officer) >= 6 || ctx.officer.isAdmin;

  container.innerHTML = `
    <div class="two-col">
      <!-- COLONNE GAUCHE : Liste des dossiers -->
      <div class="panel">
        <div class="panel-header">
          <h3>Dossiers de Preuves</h3>
          <button class="btn btn-primary btn-sm" id="btn-new-case">+ Nouveau dossier</button>
        </div>
        <div class="panel-body" style="padding:10px; display:flex; gap:8px;">
          <input type="text" id="case-search" placeholder="Chercher titre, lieu, type..." style="flex:1;" />
          <select id="case-filter-status" style="max-width:125px; padding:6px 8px; font-size:0.8rem;">
            <option value="all">Tous</option>
            <option value="open">En cours</option>
            <option value="closed">Clôturés</option>
          </select>
        </div>
        <div id="cases-list" style="max-height:620px; overflow-y:auto;">
          <div style="padding:18px; text-align:center; color:var(--text-secondary);">Chargement des dossiers...</div>
        </div>
      </div>

      <!-- COLONNE DROITE : Détail du dossier ou Formulaire de création -->
      <div id="case-detail-area">
        <div class="panel">
          <div class="panel-body" style="text-align:center; padding:52px 20px; color:var(--text-secondary);">
            Sélectionnez un dossier de preuve à gauche ou cliquez sur <strong>+ Nouveau dossier</strong> (ex: Braquage, Fusillade, Enquête).
          </div>
        </div>
      </div>
    </div>
  `;

  const renderList = () => {
    const listEl = document.getElementById("cases-list");
    if (!listEl) return;
    const f = (document.getElementById("case-search")?.value || "").trim().toLowerCase();
    const st = document.getElementById("case-filter-status")?.value || "all";

    const filtered = allCases.filter((c) => {
      if (st !== "all" && c.status !== st) return false;
      return `${c.title} ${c.type} ${c.location || ""}`.toLowerCase().includes(f);
    });

    if (filtered.length === 0) {
      listEl.innerHTML = `<div style="padding:18px; text-align:center; color:var(--text-secondary);">Aucun dossier trouvé.</div>`;
      return;
    }

    listEl.innerHTML = filtered.map((c) => `
      <div class="citizen-list-item ${selectedCaseId === c.id ? "active" : ""}" data-id="${c.id}">
        <div>
          <strong>${escapeHtml(c.title)}</strong>
          <div style="font-size:0.75rem; color:var(--text-muted);">
            ${escapeHtml(c.type)} • ${c.suspectCount || 0} suspect(s) • ${(c.images || []).length} preuve(s)
          </div>
        </div>
        ${c.status === "closed"
          ? `<span class="badge-pill gray">CLÔTURÉ</span>`
          : `<span class="badge-pill gold">EN COURS</span>`}
      </div>
    `).join("");

    listEl.querySelectorAll(".citizen-list-item").forEach((el) => {
      el.addEventListener("click", () => {
        const item = allCases.find((x) => x.id === el.dataset.id);
        if (item) showCaseDetail(item, ctx, canDelete, canReopen);
      });
    });
  };

  document.getElementById("case-search").addEventListener("input", renderList);
  document.getElementById("case-filter-status").addEventListener("change", renderList);
  document.getElementById("btn-new-case").addEventListener("click", () => showNewCaseForm(ctx, canDelete, canReopen));

  unsubCases = onSnapshot(query(collection(db, "evidence_cases"), orderBy("createdAt", "desc")), (snap) => {
    allCases = [];
    snap.forEach((d) => allCases.push({ id: d.id, ...d.data() }));
    renderList();

    if (selectedCaseId) {
      const updated = allCases.find((x) => x.id === selectedCaseId);
      if (updated) showCaseDetail(updated, ctx, canDelete, canReopen);
    }
  });
}

function showNewCaseForm(ctx, canDelete, canReopen) {
  selectedCaseId = null;
  const area = document.getElementById("case-detail-area");

  area.innerHTML = `
    <div class="panel">
      <div class="panel-header"><h3>Ouvrir un Nouveau Dossier de Preuves</h3></div>
      <div class="panel-body">
        <form id="new-case-form">
          <div class="form-row">
            <div class="form-group">
              <label>Titre de l'affaire</label>
              <input type="text" id="ev-title" placeholder="Ex: Braquage Pacific Standard Bank" required />
            </div>
            <div class="form-group">
              <label>Type d'incident</label>
              <select id="ev-type">
                <option value="Braquage">Braquage</option>
                <option value="Fusillade / Échange de tirs">Fusillade / Échange de tirs</option>
                <option value="Prise d'otage / Enlèvement">Prise d'otage / Enlèvement</option>
                <option value="Trafic de stupéfiants / Armes">Trafic de stupéfiants / Armes</option>
                <option value="Homicide">Homicide</option>
                <option value="Autre enquête">Autre enquête</option>
              </select>
            </div>
          </div>

          <div class="form-row-3">
            <div class="form-group">
              <label>Lieu</label>
              <input type="text" id="ev-location" placeholder="Ex: Vinewood Blvd" required />
            </div>
            <div class="form-group">
              <label>Nombre de suspects</label>
              <input type="number" id="ev-suspects" min="0" value="1" required />
            </div>
            <div class="form-group">
              <label>Présence d'otages ?</label>
              <select id="ev-has-hostages">
                <option value="no">Non</option>
                <option value="yes">Oui</option>
              </select>
            </div>
          </div>

          <div class="form-group hidden" id="ev-hostage-count-wrap">
            <label>Nombre d'otages</label>
            <input type="number" id="ev-hostage-count" min="1" value="1" />
          </div>

          <div class="form-group">
            <label>Résumé des faits & constats</label>
            <textarea id="ev-summary" placeholder="Déroulement, armes utilisées, véhicules de fuite, revendications..." required></textarea>
          </div>

          <div class="form-group">
            <label>Première preuve photo (optionnel — Ctrl+V pour coller)</label>
            <div id="ev-first-paste"></div>
            <input type="text" id="ev-first-caption" placeholder="Légende de la photo (ex: Caméra de surveillance entrée)" style="margin-top:8px;" />
          </div>

          <button type="submit" class="btn btn-primary" id="btn-create-case">Ouvrir le dossier de preuves</button>
        </form>
      </div>
    </div>
  `;

  const firstPasteZone = createImagePasteZone(document.getElementById("ev-first-paste"), "", "Collez votre capture de preuve avec Ctrl+V");
  const hostSel = document.getElementById("ev-has-hostages");
  const hostWrap = document.getElementById("ev-hostage-count-wrap");
  hostSel.addEventListener("change", () => {
    hostWrap.classList.toggle("hidden", hostSel.value !== "yes");
  });

  document.getElementById("new-case-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btn-create-case");
    btn.disabled = true;
    btn.textContent = "Création...";

    try {
      const hasHostages = hostSel.value === "yes";
      const hostageCount = hasHostages ? Number(document.getElementById("ev-hostage-count").value || 1) : 0;

      const images = [];
      const pastedSrc = firstPasteZone.getValue();
      const caption = document.getElementById("ev-first-caption").value.trim() || "Preuve #1";
      if (pastedSrc) {
        images.push({ src: pastedSrc, caption, addedBy: `#${ctx.officer.badgeNumber}`, addedAt: new Date().toISOString() });
      }

      const ref = await addDoc(collection(db, "evidence_cases"), {
        title: document.getElementById("ev-title").value.trim(),
        type: document.getElementById("ev-type").value,
        location: document.getElementById("ev-location").value.trim(),
        suspectCount: Number(document.getElementById("ev-suspects").value || 0),
        hasHostages,
        hostageCount,
        summary: document.getElementById("ev-summary").value.trim(),
        images,
        status: "open",
        createdBy: `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`,
        createdAt: serverTimestamp()
      });

      selectedCaseId = ref.id;
      showToast("Dossier de preuves ouvert !", "success");
    } catch (err) {
      console.error(err);
      showToast("Erreur lors de la création du dossier.", "error");
      btn.disabled = false;
      btn.textContent = "Ouvrir le dossier de preuves";
    }
  });
}

function showCaseDetail(c, ctx, canDelete, canReopen) {
  selectedCaseId = c.id;
  document.querySelectorAll("#cases-list .citizen-list-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.id === c.id);
  });

  const isClosed = c.status === "closed";
  const images = Array.isArray(c.images) ? c.images : [];
  const area = document.getElementById("case-detail-area");

  area.innerHTML = `
    <div class="panel">
      <div class="panel-header">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <h3>${escapeHtml(c.title)}</h3>
          <span class="badge-pill">${escapeHtml(c.type)}</span>
          ${isClosed ? `<span class="badge-pill gray">DOSSIER CLÔTURÉ</span>` : `<span class="badge-pill gold">EN COURS</span>`}
        </div>
        <div class="action-group">
          <button class="btn btn-secondary btn-sm" id="btn-print-case">Imprimer / PDF</button>
          ${!isClosed
            ? `<button class="btn btn-success btn-sm" id="btn-close-case">Clôturer le dossier</button>`
            : (canReopen ? `<button class="btn btn-warning btn-sm" id="btn-reopen-case">Rouvrir le dossier</button>` : "")}
          ${canDelete ? `<button class="btn btn-danger btn-sm" id="btn-del-case">Supprimer</button>` : ""}
        </div>
      </div>

      <div class="panel-body">
        ${isClosed ? `
          <div class="alert-box info" style="display:block;">
            <strong>Dossier clôturé</strong> par ${escapeHtml(c.closedBy || "—")} le ${formatDate(c.closedAt)}. Le dossier est verrouillé en lecture seule.
          </div>
        ` : ""}

        <div class="stats-grid" style="margin-bottom:18px;">
          <div class="stat-card" style="padding:12px 14px;">
            <div class="stat-label">Suspects</div>
            <div class="stat-value" style="font-size:1.35rem;">${c.suspectCount ?? 0}</div>
          </div>
          <div class="stat-card" style="padding:12px 14px;">
            <div class="stat-label">Otages</div>
            <div class="stat-value" style="font-size:1.35rem; color:${c.hasHostages ? "var(--status-red)" : "var(--status-green)"};">
              ${c.hasHostages ? `OUI (${c.hostageCount || 1})` : "NON"}
            </div>
          </div>
          <div class="stat-card" style="padding:12px 14px;">
            <div class="stat-label">Lieu</div>
            <div style="font-weight:600; margin-top:6px; font-size:0.9rem;">${escapeHtml(c.location || "—")}</div>
          </div>
          <div class="stat-card" style="padding:12px 14px;">
            <div class="stat-label">Ouvert par</div>
            <div style="font-weight:600; margin-top:6px; font-size:0.82rem;">${escapeHtml(c.createdBy || "—")}</div>
          </div>
        </div>

        <div style="margin-bottom:20px;">
          <label>Résumé des faits</label>
          <div style="background:var(--bg-input); padding:12px 14px; border-radius:8px; font-size:0.88rem; white-space:pre-wrap; color:var(--text-primary);">${escapeHtml(c.summary || "")}</div>
        </div>

        <!-- GALERIE DE PREUVES -->
        <div style="margin-bottom:18px;">
          <label>Galerie des Preuves Photographiques (${images.length})</label>
          ${images.length === 0
            ? `<div style="background:var(--bg-input); padding:16px; border-radius:8px; color:var(--text-muted); font-size:0.84rem;">Aucune image de preuve ajoutée pour le moment.</div>`
            : `<div class="evidence-gallery">
                ${images.map((img, idx) => `
                  <div class="evidence-card">
                    <a href="${escapeHtml(img.src)}" target="_blank" rel="noopener">
                      <img src="${escapeHtml(img.src)}" alt="Preuve ${idx + 1}" />
                    </a>
                    <div class="evidence-caption">
                      <strong>${escapeHtml(img.caption || `Preuve #${idx + 1}`)}</strong>
                      <div style="font-size:0.7rem; color:var(--text-muted);">Ajouté par ${escapeHtml(img.addedBy || "")}</div>
                    </div>
                  </div>
                `).join("")}
              </div>`
          }
        </div>

        <!-- AJOUTER UNE PREUVE (UNIQUEMENT SI DOSSIER OUVERT) -->
        ${!isClosed ? `
          <form id="add-evidence-img-form" style="background:var(--bg-input); border:1px solid var(--border-subtle); border-radius:8px; padding:14px;">
            <label>Ajouter une nouvelle image de preuve (Ctrl+V)</label>
            <div id="add-ev-paste" style="margin-bottom:10px;"></div>
            <div style="display:flex; gap:8px;">
              <input type="text" id="add-ev-caption" placeholder="Légende de la preuve (ex: Arme retrouvée, plaque véhicule...)" required />
              <button type="submit" class="btn btn-primary btn-sm" id="btn-add-img" style="white-space:nowrap;">+ Ajouter preuve</button>
            </div>
          </form>
        ` : ""}
      </div>
    </div>
  `;

  document.getElementById("btn-print-case").addEventListener("click", () => {
    const imgsHtml = images.length
      ? `<div class="section"><h2>Preuves Photographiques (${images.length})</h2><div class="gallery">${images.map((im) => `<div><img src="${escapeHtml(im.src)}" /><div class="caption">${escapeHtml(im.caption)} (${escapeHtml(im.addedBy || "")})</div></div>`).join("")}</div></div>`
      : "";
    const body = `
      <div class="section">
        <h2>Informations Générales</h2>
        <div class="grid">
          <div><strong>Affaire :</strong> ${escapeHtml(c.title)}</div>
          <div><strong>Type :</strong> ${escapeHtml(c.type)}</div>
          <div><strong>Lieu :</strong> ${escapeHtml(c.location || "—")}</div>
          <div><strong>Statut :</strong> ${isClosed ? "CLÔTURÉ" : "EN COURS"}</div>
          <div><strong>Suspects :</strong> ${c.suspectCount ?? 0}</div>
          <div><strong>Otages :</strong> ${c.hasHostages ? "OUI (" + (c.hostageCount || 1) + ")" : "NON"}</div>
          <div><strong>Ouvert par :</strong> ${escapeHtml(c.createdBy || "—")}</div>
          ${isClosed ? `<div><strong>Clôturé par :</strong> ${escapeHtml(c.closedBy || "—")}</div>` : ""}
        </div>
      </div>
      <div class="section"><h2>Résumé des Faits</h2><div class="box">${escapeHtml(c.summary || "")}</div></div>
      ${imgsHtml}
    `;
    printOfficialDocument(`DOSSIER DE PREUVES — ${escapeHtml(c.title)}`, body);
  });

  if (!isClosed) {
    document.getElementById("btn-close-case").addEventListener("click", async () => {
      if (!confirm("Clôturer définitivement ce dossier de preuves ?")) return;
      await updateDoc(doc(db, "evidence_cases", c.id), {
        status: "closed",
        closedBy: `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`,
        closedAt: serverTimestamp()
      });
      logAudit(ctx.officer, "Dossier Preuve clôturé", c.title);
      showToast("Dossier clôturé et verrouillé.", "success");
    });

    const addPasteZone = createImagePasteZone(document.getElementById("add-ev-paste"), "", "Faites Ctrl+V pour coller une preuve");
    document.getElementById("add-evidence-img-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("btn-add-img");
      const caption = document.getElementById("add-ev-caption").value.trim();
      const src = addPasteZone.getValue();
      if (!src) {
        showToast("Faites Ctrl+V pour coller une image avant d'ajouter.", "error");
        return;
      }
      btn.disabled = true;
      btn.textContent = "Ajout...";
      try {

        await updateDoc(doc(db, "evidence_cases", c.id), {
          images: arrayUnion({
            src,
            caption,
            addedBy: `#${ctx.officer.badgeNumber}`,
            addedAt: new Date().toISOString()
          })
        });
        showToast("Preuve ajoutée au dossier !", "success");
      } catch (err) {
        console.error(err);
        showToast("Erreur lors de l'ajout de l'image.", "error");
        btn.disabled = false;
        btn.textContent = "+ Ajouter preuve";
      }
    });
  } else if (canReopen) {
    document.getElementById("btn-reopen-case").addEventListener("click", async () => {
      await updateDoc(doc(db, "evidence_cases", c.id), { status: "open" });
      showToast("Dossier rouvert.", "info");
    });
  }

  if (canDelete) {
    document.getElementById("btn-del-case").addEventListener("click", async () => {
      if (!confirm(`Supprimer définitivement le dossier "${c.title}" ?`)) return;
      await deleteDoc(doc(db, "evidence_cases", c.id));
      selectedCaseId = null;
      area.innerHTML = `<div class="panel"><div class="panel-body" style="text-align:center; padding:40px; color:var(--text-secondary);">Dossier supprimé.</div></div>`;
      logAudit(ctx.officer, "Dossier Preuve supprimé", c.title);
      showToast("Dossier supprimé.", "success");
    });
  }
}

export function cleanupEvidence() {
  if (unsubCases) { unsubCases(); unsubCases = null; }
  selectedCaseId = null;
}

// Module 7 : Manuel & Procédures LSPD (Éditable par les Hauts Gradés / Admins)
import { db } from "../config/firebase.js";
import { hasActionPermission, DEFAULT_MANUAL_SECTIONS } from "../config/ranks.js";
import { escapeHtml, showToast } from "../core/utils.js";
import {
  collection,
  addDoc,
  setDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubManual = null;

export function renderManual(container, ctx) {
  cleanupManual();

  const canEdit = hasActionPermission(ctx.officer, "editManual", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:18px; flex-wrap:wrap; gap:10px;">
      <div>
        <h2 style="font-size:1.15rem;">Manuel Officiel des Procédures LSPD</h2>
        <div class="form-hint">Guide de référence des agents : 10-codes, arrestations, droits Miranda et règlement interne.</div>
      </div>
      ${canEdit ? `<button class="btn btn-primary btn-sm" id="btn-add-section">+ Ajouter un chapitre</button>` : ""}
    </div>

    ${canEdit ? `
      <div class="panel hidden" id="manual-editor-panel">
        <div class="panel-header"><h3 id="manual-editor-title">Nouveau chapitre du Manuel</h3></div>
        <div class="panel-body">
          <form id="manual-form">
            <input type="hidden" id="man-id" />
            <div class="form-row-3">
              <div class="form-group" style="grid-column: span 2;">
                <label>Titre du chapitre</label>
                <input type="text" id="man-title" placeholder="Ex: 5. Poursuites & Manœuvre PIT" required />
              </div>
              <div class="form-group">
                <label>Catégorie</label>
                <input type="text" id="man-cat" placeholder="Ex: Procédures" value="Procédures" />
              </div>
            </div>
            <div class="form-group">
              <label>Contenu du guide</label>
              <textarea id="man-content" style="min-height:180px;" required></textarea>
            </div>
            <div class="action-group">
              <button type="submit" class="btn btn-primary">Enregistrer le chapitre</button>
              <button type="button" class="btn btn-secondary" id="btn-cancel-manual">Annuler</button>
            </div>
          </form>
        </div>
      </div>
    ` : ""}

    <div id="manual-sections-container">
      <div class="panel"><div class="panel-body" style="text-align:center; color:var(--text-secondary);">Chargement du manuel...</div></div>
    </div>
  `;

  if (canEdit) {
    const edPanel = document.getElementById("manual-editor-panel");
    document.getElementById("btn-add-section").addEventListener("click", () => {
      document.getElementById("man-id").value = "";
      document.getElementById("man-title").value = "";
      document.getElementById("man-cat").value = "Procédures";
      document.getElementById("man-content").value = "";
      document.getElementById("manual-editor-title").textContent = "Nouveau chapitre du Manuel";
      edPanel.classList.remove("hidden");
    });

    document.getElementById("btn-cancel-manual").addEventListener("click", () => {
      edPanel.classList.add("hidden");
    });

    document.getElementById("manual-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const id = document.getElementById("man-id").value;
      const payload = {
        title: document.getElementById("man-title").value.trim(),
        category: document.getElementById("man-cat").value.trim(),
        content: document.getElementById("man-content").value.trim(),
        order: Date.now(),
        updatedBy: `#${ctx.officer.badgeNumber}`,
        updatedAt: serverTimestamp()
      };

      if (id) {
        delete payload.order;
        await setDoc(doc(db, "manual", id), payload, { merge: true });
        showToast("Chapitre mis à jour.", "success");
      } else {
        await addDoc(collection(db, "manual"), payload);
        showToast("Nouveau chapitre ajouté au manuel.", "success");
      }
      edPanel.classList.add("hidden");
    });
  }

  unsubManual = onSnapshot(query(collection(db, "manual"), orderBy("order", "asc")), (snap) => {
    const wrap = document.getElementById("manual-sections-container");
    if (!wrap) return;

    const sections = [];
    snap.forEach((d) => sections.push({ id: d.id, ...d.data() }));

    // Fallback si la base n'a pas encore été initialisée
    const list = sections.length ? sections : DEFAULT_MANUAL_SECTIONS;

    wrap.innerHTML = list.map((s) => `
      <div class="panel">
        <div class="panel-header">
          <div style="display:flex; align-items:center; gap:10px;">
            <h3>${escapeHtml(s.title)}</h3>
            <span class="badge-pill">${escapeHtml(s.category || "Guide")}</span>
          </div>
          ${canEdit && sections.length ? `
            <div class="action-group">
              <button class="btn btn-secondary btn-sm btn-edit-man" data-id="${s.id}">Éditer</button>
              <button class="btn btn-danger btn-sm btn-del-man" data-id="${s.id}">Suppr.</button>
            </div>
          ` : ""}
        </div>
        <div class="panel-body">
          <div class="manual-content">${escapeHtml(s.content)}</div>
        </div>
      </div>
    `).join("");

    if (canEdit && sections.length) {
      wrap.querySelectorAll(".btn-edit-man").forEach((btn) => {
        btn.addEventListener("click", () => {
          const item = sections.find((x) => x.id === btn.dataset.id);
          if (!item) return;
          document.getElementById("man-id").value = item.id;
          document.getElementById("man-title").value = item.title;
          document.getElementById("man-cat").value = item.category || "";
          document.getElementById("man-content").value = item.content;
          document.getElementById("manual-editor-title").textContent = "Modifier le chapitre";
          document.getElementById("manual-editor-panel").classList.remove("hidden");
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });

      wrap.querySelectorAll(".btn-del-man").forEach((btn) => {
        btn.addEventListener("click", async () => {
          if (!confirm("Supprimer ce chapitre du manuel ?")) return;
          await deleteDoc(doc(db, "manual", btn.dataset.id));
          showToast("Chapitre supprimé.", "success");
        });
      });
    }
  });
}

export function cleanupManual() {
  if (unsubManual) { unsubManual(); unsubManual = null; }
}

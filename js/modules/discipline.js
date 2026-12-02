// Module RH : Dossier Blâmes, Avertissements, Suivi Rookie & Médailles
import { db } from "../config/firebase.js";
import { getRankById, getRankLevel, isHighAdmin, hasActionPermission } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection, addDoc, deleteDoc, doc, getDocs,
  onSnapshot, query, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubDiscipline = null;

const SANCTION_TYPES = [
  { id: "Avertissement oral",  cls: "gold"  },
  { id: "Avertissement écrit", cls: "gold"  },
  { id: "Blâme officiel",      cls: "red"   },
  { id: "Mise à pied",         cls: "red"   },
  { id: "Note de suivi",       cls: "blue"  },
  { id: "Félicitations / Médaille", cls: "green" }
];

export async function renderDiscipline(container, ctx) {
  cleanupDiscipline();

  const level = getRankLevel(ctx.officer, ctx.ranks);
  const canManage = level >= 6 || isHighAdmin(ctx.officer);
  const canDelete = hasActionPermission(ctx.officer, "deleteRecords", ctx.permMatrix, ctx.roles);

  let officers = [];
  if (canManage) {
    const offSnap = await getDocs(query(collection(db, "officers"), orderBy("badgeNumber")));
    offSnap.forEach((d) => {
      const o = d.data();
      if (!o.hiddenFromDispatch) officers.push(o);
    });
  }

  container.innerHTML = `
    <div class="${canManage ? "two-col" : ""}">
      ${canManage ? `
        <div class="panel">
          <div class="panel-header"><h3>Ajouter une Entrée Disciplinaire / RH</h3></div>
          <div class="panel-body">
            <form id="discipline-form">
              <div class="form-group">
                <label>Officier concerné</label>
                <select id="disc-target" required>
                  <option value="">— Sélectionner un officier —</option>
                  ${officers.map((o) => {
                    const r = getRankById(o.rankId, ctx.ranks);
                    return `<option value="${o.uid}" data-name="${escapeHtml(o.firstName + " " + o.lastName)}" data-badge="${escapeHtml(o.badgeNumber)}">#${escapeHtml(o.badgeNumber)} ${escapeHtml(o.firstName)} ${escapeHtml(o.lastName)} (${escapeHtml(r.badge)})</option>`;
                  }).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>Type de sanction / note</label>
                <select id="disc-type" required>
                  ${SANCTION_TYPES.map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.id)}</option>`).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>Motif / Faits reprochés ou félicitations</label>
                <textarea id="disc-reason" placeholder="Détails précis, date de l'incident, remarques..." required></textarea>
              </div>
              <button type="submit" class="btn btn-primary btn-full">Enregistrer au dossier RH</button>
            </form>
          </div>
        </div>
      ` : ""}

      <div class="panel">
        <div class="panel-header">
          <div>
            <h3>${canManage ? "Registre Disciplinaire & RH (Tous les officiers)" : "Mon Dossier Disciplinaire & RH"}</h3>
            <div class="form-hint">${canManage ? "Visible et gérable par Sergeant+ et Direction." : "Vous consultez uniquement les entrées liées à votre matricule."}</div>
          </div>
          ${canManage ? `<input type="text" id="disc-search" placeholder="Chercher officier, motif..." style="max-width:220px; padding:6px 10px; font-size:0.8rem;" />` : ""}
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Officier</th><th>Type</th><th>Motif / Détails</th><th>Émis par</th>${canDelete ? `<th>Action</th>` : ""}</tr>
            </thead>
            <tbody id="discipline-tbody">
              <tr><td colspan="${canDelete ? 6 : 5}" style="text-align:center; color:var(--text-secondary);">Chargement...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  if (canManage) {
    document.getElementById("discipline-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const sel = document.getElementById("disc-target");
      const targetUid = sel.value;
      if (!targetUid) return;
      const opt = sel.options[sel.selectedIndex];
      const targetName = opt.dataset.name;
      const targetBadge = opt.dataset.badge;
      const type = document.getElementById("disc-type").value;
      const reason = document.getElementById("disc-reason").value.trim();

      await addDoc(collection(db, "discipline_records"), {
        targetUid,
        targetName,
        targetBadge,
        type,
        reason,
        issuedBy: `${ctx.officer.firstName} ${ctx.officer.lastName} (#${ctx.officer.badgeNumber})`,
        createdAt: serverTimestamp()
      });
      logAudit(ctx.officer, type, `${targetName} (#${targetBadge})`, reason.slice(0, 80));
      e.target.reset();
      showToast(`${type} enregistré pour ${targetName}.`, "success");
    });
  }

  let cache = [];
  const renderRows = () => {
    const tbody = document.getElementById("discipline-tbody");
    if (!tbody) return;
    const f = (document.getElementById("disc-search")?.value || "").trim().toLowerCase();

    const list = cache.filter((item) => {
      if (!canManage && item.targetUid !== ctx.officer.uid && item.targetBadge !== ctx.officer.badgeNumber) {
        return false;
      }
      if (!f) return true;
      return `${item.targetName} ${item.targetBadge} ${item.type} ${item.reason}`.toLowerCase().includes(f);
    });

    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="${canDelete ? 6 : 5}" style="text-align:center; color:var(--text-secondary); padding:26px;">Aucune entrée disciplinaire enregistrée.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((d) => {
      const tObj = SANCTION_TYPES.find((x) => x.id === d.type) || { cls: "gray" };
      return `
        <tr>
          <td style="font-size:0.76rem; color:var(--text-muted); white-space:nowrap;">${formatDate(d.createdAt)}</td>
          <td><strong>${escapeHtml(d.targetName)}</strong> <span class="badge-pill">#${escapeHtml(d.targetBadge)}</span></td>
          <td><span class="badge-pill ${tObj.cls}">${escapeHtml(d.type)}</span></td>
          <td style="font-size:0.82rem; color:var(--text-secondary); max-width:320px;">${escapeHtml(d.reason)}</td>
          <td style="font-size:0.8rem;">${escapeHtml(d.issuedBy)}</td>
          ${canDelete ? `<td><button class="btn btn-danger btn-sm btn-del-disc" data-id="${d.id}">Suppr.</button></td>` : ""}
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll(".btn-del-disc").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer cette entrée du dossier RH ?")) return;
        await deleteDoc(doc(db, "discipline_records", btn.dataset.id));
        logAudit(ctx.officer, "Entrée RH supprimée", btn.dataset.id);
        showToast("Entrée supprimée.", "success");
      });
    });
  };

  if (canManage) {
    document.getElementById("disc-search").addEventListener("input", renderRows);
  }

  unsubDiscipline = onSnapshot(query(collection(db, "discipline_records"), orderBy("createdAt", "desc")), (snap) => {
    cache = [];
    snap.forEach((d) => cache.push({ id: d.id, ...d.data() }));
    renderRows();
  });
}

export function cleanupDiscipline() {
  if (unsubDiscipline) { unsubDiscipline(); unsubDiscipline = null; }
}

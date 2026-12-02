// Module 8 : Panneau Direction & Super-Admin (Visible UNIQUEMENT par le plus haut grade / Admin)
import { db } from "../config/firebase.js";
import {
  LSPD_RANKS,
  DEPARTMENTS,
  MDT_TABS,
  MDT_ACTIONS,
  DEFAULT_PERMISSIONS,
  CERTIFICATIONS,
  DEFAULT_PATROL_TYPES,
  isHighAdmin
} from "../config/ranks.js";
import { createOfficerAsAdmin, createDojAccountAsAdmin, seedDefaultMdtData } from "../core/auth.js";
import { escapeHtml, formatDate, generatePassword, showToast } from "../core/utils.js";
import { logAudit } from "../core/audit.js";
import {
  collection,
  getDocs,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  orderBy,
  query,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export async function renderAdmin(container, ctx) {
  if (!isHighAdmin(ctx.officer)) {
    container.innerHTML = `
      <div class="panel">
        <div class="panel-body" style="text-align:center; padding:56px 20px;">
          <h3>Accès strictement réservé à la Direction</h3>
          <p style="color:var(--text-secondary); margin-top:8px;">Seul le plus haut grade (Chief of Police) ou un Super-Admin peut accéder à ce panneau.</p>
        </div>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; margin-bottom:20px;">
      <div class="sub-tabs">
        <button type="button" class="sub-tab active" data-admintab="accounts">Comptes & Rôles</button>
        <button type="button" class="sub-tab" data-admintab="create">+ Créer un Officier</button>
        <button type="button" class="sub-tab" data-admintab="create-doj" style="color:var(--accent-gold);">+ Créer un Procureur / DOJ</button>
        <button type="button" class="sub-tab" data-admintab="permissions">Permissions par Grade</button>
        <button type="button" class="sub-tab" data-admintab="ranks">Gérer les Grades</button>
        <button type="button" class="sub-tab" data-admintab="roles">Gérer les Rôles</button>
        <button type="button" class="sub-tab" data-admintab="patrols">Types Patrouille</button>
        <button type="button" class="sub-tab" data-admintab="audit">Journal d'Audit</button>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <span class="badge-pill purple">${ctx.officer.hiddenFromDispatch ? "MODE FANTÔME ACTIF" : "VISIBLE EN DISPATCH"}</span>
        <button type="button" class="btn btn-secondary btn-sm" id="btn-toggle-my-ghost">
          ${ctx.officer.hiddenFromDispatch ? "Devenir visible" : "Mode Fantôme"}
        </button>
      </div>
    </div>

    <!-- 1. GESTION DES COMPTES (LSPD & DOJ SÉPARÉS) -->
    <div id="admin-tab-accounts">
      <div class="panel">
        <div class="panel-header">
          <h3>Effectifs Police (LSPD)</h3>
          <div class="action-group">
            <input type="text" id="roster-search" placeholder="Rechercher nom, matricule..." style="max-width:200px; padding:6px 10px; font-size:0.8rem;" />
            <select id="roster-sort" style="max-width:190px; padding:6px 10px; font-size:0.8rem;">
              <option value="rank_desc">Trier : Grade (Haut → Bas)</option>
              <option value="rank_asc">Trier : Grade (Bas → Haut)</option>
              <option value="name_asc">Trier : Nom (A → Z)</option>
              <option value="name_desc">Trier : Nom (Z → A)</option>
              <option value="badge_asc">Trier : Matricule (0 → 9)</option>
            </select>
            <button class="btn btn-secondary btn-sm" id="btn-seed-data">Réinitialiser Manuel/Salons</button>
            <button class="btn btn-secondary btn-sm" id="btn-refresh-roster">Actualiser</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Matricule</th>
                <th>Officier</th>
                <th>Grade</th>
                <th>Rôles & Certifications</th>
                <th class="center">Admin</th>
                <th class="center">Fantôme</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="admin-roster-tbody">
              <tr><td colspan="7" style="text-align:center; color:var(--text-secondary);">Chargement...</td></tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="panel" style="border-top:3px solid var(--accent-gold);">
        <div class="panel-header">
          <h3>Comptes Justice / Procureurs (DOJ) — Séparés du LSPD</h3>
          <span class="badge-pill gold">PORTAIL JUSTICE</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Identifiant</th>
                <th>Prénom & Nom</th>
                <th>Fonction Justice</th>
                <th>Statut</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody id="admin-doj-tbody">
              <tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Chargement...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 2. CRÉER UN COMPTE OFFICIER SANS SE DÉCONNECTER -->
    <div id="admin-tab-create" class="hidden">
      <div class="panel" style="max-width:680px;">
        <div class="panel-header"><h3>Créer un nouveau compte Officier</h3></div>
        <div class="panel-body">
          <div id="created-creds-box" class="alert-box success"></div>
          <form id="admin-create-form">
            <div class="form-group">
              <label>Matricule</label>
              <input type="text" id="new-badge" placeholder="Ex: 500" required />
            </div>
            <div class="form-row">
              <div class="form-group"><label>Prénom</label><input type="text" id="new-fn" required /></div>
              <div class="form-group"><label>Nom</label><input type="text" id="new-ln" required /></div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Grade initial</label>
                <select id="new-rank">
                  ${ctx.ranks.map((r) => `<option value="${r.id}">${escapeHtml(r.label)} (Niv.${r.level})</option>`).join("")}
                </select>
              </div>
              <div class="form-group">
                <label>Mot de passe</label>
                <div style="display:flex; gap:6px;">
                  <input type="text" id="new-pass" value="${generatePassword(10)}" required minlength="6" />
                  <button type="button" class="btn btn-secondary btn-sm" id="btn-gen-pass">Générer</button>
                </div>
              </div>
            </div>
            <div class="form-group">
              <label>Rôles spéciaux à attribuer</label>
              <div class="checkbox-pills">
                ${ctx.roles.filter((r) => r.id !== "doj").map((r) => `
                  <label class="checkbox-pill">
                    <input type="checkbox" class="new-role-cb" value="${r.id}" />
                    <span style="color:${r.color}; font-weight:600;">${escapeHtml(r.label)}</span>
                  </label>
                `).join("")}
              </div>
            </div>
            <div class="form-group" style="display:flex; gap:18px;">
              <label class="checkbox-pill"><input type="checkbox" id="new-isadmin" /> Accès Super-Admin</label>
              <label class="checkbox-pill"><input type="checkbox" id="new-ghost" /> Mode Fantôme (Invisible)</label>
            </div>
            <button type="submit" class="btn btn-primary" id="btn-submit-new-off">Créer le compte immédiatement</button>
          </form>
        </div>
      </div>
    </div>


    <!-- 2B. CRÉER UN COMPTE PROCUREUR / JUGE / DOJ (SANS MATRICULE NI GRADE LSPD) -->
    <div id="admin-tab-create-doj" class="hidden">
      <div class="panel" style="max-width:640px;">
        <div class="panel-header">
          <div>
            <h3>Créer un compte Justice (Procureur / Juge / DOJ)</h3>
            <div class="form-hint">Aucun matricule ni grade LSPD requis. Ce compte accède uniquement au portail Justice (<code>doj.html</code>).</div>
          </div>
        </div>
        <div class="panel-body">
          <div id="created-doj-creds-box" class="alert-box success"></div>
          <form id="admin-create-doj-form">
            <div class="form-row">
              <div class="form-group"><label>Prénom</label><input type="text" id="doj-new-fn" placeholder="Ex: Claire" required /></div>
              <div class="form-group"><label>Nom</label><input type="text" id="doj-new-ln" placeholder="Ex: Moreau" required /></div>
            </div>
            <div class="form-row">
              <div class="form-group">
                <label>Fonction / Rôle Justice</label>
                <select id="doj-new-title">
                  <option value="Procureur">Procureur</option>
                  <option value="Procureur Adjoint">Procureur Adjoint</option>
                  <option value="Juge">Juge</option>
                  <option value="Avocat Général">Avocat Général</option>
                  <option value="Greffier">Greffier</option>
                  <option value="DOJ">Membre DOJ</option>
                </select>
              </div>
              <div class="form-group">
                <label>Identifiant de connexion</label>
                <input type="text" id="doj-new-login" placeholder="Ex: claire.moreau" required />
              </div>
            </div>
            <div class="form-group">
              <label>Mot de passe</label>
              <div style="display:flex; gap:6px;">
                <input type="text" id="doj-new-pass" value="${generatePassword(10)}" required minlength="6" />
                <button type="button" class="btn btn-secondary btn-sm" id="btn-gen-doj-pass">Générer</button>
              </div>
            </div>
            <button type="submit" class="btn btn-primary" id="btn-submit-new-doj">Créer le compte Justice / DOJ</button>
          </form>
        </div>
      </div>
    </div>

    <!-- 3. MATRICE DES PERMISSIONS PAR GRADE -->
    <div id="admin-tab-permissions" class="hidden">
      <div class="panel">
        <div class="panel-header">
          <div>
            <h3>Visibilité des Onglets & Droits par Grade</h3>
            <div class="form-hint">Cochez ce que chaque grade peut voir. Les modifications s'appliquent en temps réel.</div>
          </div>
          <button class="btn btn-primary btn-sm" id="btn-save-matrix">Enregistrer la matrice</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Grade</th>
                ${MDT_TABS.filter((t) => t.id !== "dashboard").map((t) => `<th class="center">${t.label}</th>`).join("")}
                ${MDT_ACTIONS.map((a) => `<th class="center" style="color:var(--accent-gold);">${a.label}</th>`).join("")}
              </tr>
            </thead>
            <tbody id="admin-matrix-tbody"></tbody>
          </table>
        </div>
      </div>
    </div>

    <!-- 3B. GESTION DES GRADES -->
    <div id="admin-tab-ranks" class="hidden">
      <div class="two-col">
        <div class="panel">
          <div class="panel-header"><h3>Ajouter un nouveau Grade</h3></div>
          <div class="panel-body">
            <form id="create-rank-form">
              <div class="form-group">
                <label>Nom du grade</label>
                <input type="text" id="rank-label" placeholder="Ex: Corporal, Commander, SWAT Leader..." required />
              </div>
              <div class="form-row">
                <div class="form-group">
                  <label>Abréviation (Badge)</label>
                  <input type="text" id="rank-badge" placeholder="Ex: CPL" maxlength="8" required />
                </div>
                <div class="form-group">
                  <label>Niveau hiérarchique (1 à 10)</label>
                  <input type="number" id="rank-level" min="1" max="10" value="4" required />
                </div>
              </div>
              <div class="form-hint" style="margin-bottom:14px;">
                Niveau 1 = Rookie • Niveau 2+ = Voit le Planning Dispatch • Niveau 6+ = Peut éditer le Dispatch & voir #sergeant-et-plus • Niveau 10 = Direction.
              </div>
              <button type="submit" class="btn btn-primary btn-full">+ Ajouter ce grade</button>
            </form>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Grades actuels du département</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Niv.</th><th>Badge</th><th>Nom du grade</th><th>Action</th></tr></thead>
              <tbody id="ranks-list-tbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- 4. GESTION DES RÔLES SPÉCIAUX -->
    <div id="admin-tab-roles" class="hidden">
      <div class="two-col">
        <div class="panel">
          <div class="panel-header"><h3>Créer un Rôle Spécial</h3></div>
          <div class="panel-body">
            <form id="create-role-form">
              <div class="form-group"><label>Nom du rôle</label><input type="text" id="role-label" placeholder="Ex: Unité Hélico / Air-1" required /></div>
              <div class="form-group"><label>Couleur (Hex)</label><input type="text" id="role-color" value="#38bdf8" /></div>
              <div class="form-group">
                <label>Onglets bonus débloqués par ce rôle</label>
                <div class="checkbox-pills">
                  ${MDT_TABS.filter((t) => t.id !== "dashboard").map((t) => `
                    <label class="checkbox-pill"><input type="checkbox" class="role-bonus-tab" value="${t.id}" /> ${t.label}</label>
                  `).join("")}
                </div>
              </div>
              <div class="form-group">
                <label>Actions bonus débloquées</label>
                <div class="checkbox-pills">
                  ${MDT_ACTIONS.map((a) => `
                    <label class="checkbox-pill"><input type="checkbox" class="role-bonus-act" value="${a.id}" /> ${a.label}</label>
                  `).join("")}
                </div>
              </div>
              <button type="submit" class="btn btn-primary btn-full">Ajouter le rôle</button>
            </form>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Rôles existants</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Rôle</th><th>Onglets bonus</th><th>Actions bonus</th><th>Action</th></tr></thead>
              <tbody id="roles-list-tbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>


    <!-- 4B. GESTION DES TYPES DE PATROUILLE (DISPATCH) -->
    <div id="admin-tab-patrols" class="hidden">
      <div class="two-col">
        <div class="panel">
          <div class="panel-header"><h3>Ajouter un Type de Patrouille</h3></div>
          <div class="panel-body">
            <form id="create-patrol-type-form">
              <div class="form-group">
                <label>Code / Indicatif (ex: MARY, CHARLIE, XRAY...)</label>
                <input type="text" id="pt-code" placeholder="Ex: CHARLIE" maxlength="16" required />
              </div>
              <div class="form-group">
                <label>Description</label>
                <input type="text" id="pt-label" placeholder="Ex: Unité Banalisée, Moto, SWAT..." required />
              </div>
              <div class="form-group">
                <label class="checkbox-pill">
                  <input type="checkbox" id="pt-multi" />
                  Autoriser plusieurs véhicules / motos (comme MARY)
                </label>
              </div>
              <button type="submit" class="btn btn-primary btn-full">+ Ajouter ce type de patrouille</button>
            </form>
          </div>
        </div>

        <div class="panel">
          <div class="panel-header"><h3>Types de Patrouille actifs (Dispatch)</h3></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Code</th><th>Description</th><th class="center">Multi-véhicules</th><th>Action</th></tr></thead>
              <tbody id="patrol-types-tbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </div>

    <!-- 5. JOURNAL D'AUDIT (LOGS DIRECTION) -->
    <div id="admin-tab-audit" class="hidden">
      <div class="panel">
        <div class="panel-header">
          <h3>Journal d'Audit du MDT (100 dernières actions)</h3>
          <button class="btn btn-secondary btn-sm" id="btn-refresh-audit">Actualiser les logs</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Date</th><th>Officier</th><th>Action</th><th>Cible</th><th>Détails</th></tr>
            </thead>
            <tbody id="audit-logs-tbody">
              <tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Chargement des logs...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;

  // Navigation sous-onglets
  container.querySelectorAll(".sub-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      container.querySelectorAll(".sub-tab").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      const target = btn.dataset.admintab;
      ["accounts", "create", "create-doj", "permissions", "ranks", "roles", "patrols", "audit"].forEach((id) => {
        document.getElementById(`admin-tab-${id}`).classList.toggle("hidden", id !== target);
      });
    });
  });

  // Toggle Mode Fantôme personnel
  document.getElementById("btn-toggle-my-ghost").addEventListener("click", async () => {
    const nextVal = !ctx.officer.hiddenFromDispatch;
    await updateDoc(doc(db, "officers", ctx.officer.uid), { hiddenFromDispatch: nextVal });
    showToast(nextVal ? "Mode Fantôme activé (invisible)." : "Vous êtes visible sur le Dashboard.", "success");
  });

  // Seed manuel & salons par défaut
  document.getElementById("btn-seed-data").addEventListener("click", async () => {
    await seedDefaultMdtData();
    showToast("Salons & Manuel LSPD par défaut restaurés.", "success");
  });

  // Générer mdp aléatoire
  document.getElementById("btn-gen-pass").addEventListener("click", () => {
    document.getElementById("new-pass").value = generatePassword(10);
  });

  // Créer un officier depuis le panneau Admin
  document.getElementById("admin-create-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btn-submit-new-off");
    const box = document.getElementById("created-creds-box");
    btn.disabled = true;

    const badgeNumber = document.getElementById("new-badge").value.trim();
    const password = document.getElementById("new-pass").value.trim();
    const roles = [];
    container.querySelectorAll(".new-role-cb:checked").forEach((cb) => roles.push(cb.value));

    try {
      await createOfficerAsAdmin({
        badgeNumber,
        callsign: "",
        department: "LSPD",
        firstName: document.getElementById("new-fn").value.trim(),
        lastName: document.getElementById("new-ln").value.trim(),
        rankId: document.getElementById("new-rank").value,
        password,
        roles,
        isAdmin: document.getElementById("new-isadmin").checked,
        hiddenFromDispatch: document.getElementById("new-ghost").checked
      });
      box.innerHTML = `<strong>Compte créé !</strong> Identifiant (Matricule) : <strong>${escapeHtml(badgeNumber)}</strong> — Mot de passe : <strong>${escapeHtml(password)}</strong>`;
      box.style.display = "block";
      e.target.reset();
      document.getElementById("new-pass").value = generatePassword(10);
      showToast(`Compte #${badgeNumber} créé avec succès.`, "success");
      await loadRoster();
    } catch (err) {
      console.error(err);
      showToast("Erreur : " + err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });


  // Auto-remplir identifiant prenom.nom pour le formulaire DOJ
  const dojFn = document.getElementById("doj-new-fn");
  const dojLn = document.getElementById("doj-new-ln");
  const dojLogin = document.getElementById("doj-new-login");
  const autoDojLogin = () => {
    const f = (dojFn.value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    const l = (dojLn.value || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
    if (f && l) dojLogin.value = `${f}.${l}`;
  };
  dojFn.addEventListener("input", autoDojLogin);
  dojLn.addEventListener("input", autoDojLogin);

  document.getElementById("btn-gen-doj-pass").addEventListener("click", () => {
    document.getElementById("doj-new-pass").value = generatePassword(10);
  });

  document.getElementById("admin-create-doj-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("btn-submit-new-doj");
    const box = document.getElementById("created-doj-creds-box");
    btn.disabled = true;

    const loginId = dojLogin.value.trim();
    const password = document.getElementById("doj-new-pass").value.trim();
    const dojTitle = document.getElementById("doj-new-title").value;

    try {
      await createDojAccountAsAdmin({
        loginId,
        firstName: dojFn.value.trim(),
        lastName: dojLn.value.trim(),
        dojTitle,
        password
      });
      box.innerHTML = `<strong>Compte ${escapeHtml(dojTitle)} créé !</strong> Identifiant : <strong>${escapeHtml(loginId)}</strong> — Mot de passe : <strong>${escapeHtml(password)}</strong>`;
      box.style.display = "block";
      logAudit(ctx.officer, "Compte DOJ créé", `${dojFn.value.trim()} ${dojLn.value.trim()}`, dojTitle);
      e.target.reset();
      document.getElementById("doj-new-pass").value = generatePassword(10);
      showToast(`Compte ${dojTitle} (${loginId}) créé !`, "success");
      await loadRoster();
    } catch (err) {
      console.error(err);
      showToast("Erreur : " + err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  // Charger, filtrer et trier les comptes
  let rosterCache = [];

  const renderRosterRows = () => {
    const tbody = document.getElementById("admin-roster-tbody");
    if (!tbody) return;

    const searchVal = (document.getElementById("roster-search")?.value || "").trim().toLowerCase();
    const sortVal = document.getElementById("roster-sort")?.value || "rank_desc";

    const getLvl = (rankId) => {
      const r = ctx.ranks.find((x) => x.id === rankId);
      return r ? r.level : 0;
    };

    const isDojAccount = (o) => o.department === "DOJ" || ((o.roles || []).includes("doj") && !o.isAdmin);
    const dojAccounts = rosterCache.filter(isDojAccount);
    const lspdAccounts = rosterCache.filter((o) => !isDojAccount(o));

    // Rendu du tableau séparé DOJ
    const dojTbody = document.getElementById("admin-doj-tbody");
    if (dojTbody) {
      if (dojAccounts.length === 0) {
        dojTbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Aucun compte Procureur / DOJ enregistré.</td></tr>`;
      } else {
        dojTbody.innerHTML = dojAccounts.map((d) => `
          <tr style="${d.suspended ? "opacity:0.6;" : ""}">
            <td><span class="badge-pill gold">${escapeHtml(d.badgeNumber)}</span></td>
            <td><strong>${escapeHtml(d.firstName)} ${escapeHtml(d.lastName)}</strong></td>
            <td>
              <input type="text" class="doj-title-inp" data-uid="${d.uid}" value="${escapeHtml(d.dojTitle || "Procureur")}" style="max-width:170px; padding:5px 7px;" />
            </td>
            <td>${d.suspended ? '<span class="badge-pill red">SUSPENDU</span>' : '<span class="badge-pill green">ACTIF</span>'}</td>
            <td>
              <div class="action-group">
                <button class="btn btn-primary btn-sm btn-save-doj" data-uid="${d.uid}">Sauver</button>
                <button class="btn btn-warning btn-sm btn-susp-off" data-uid="${d.uid}" data-susp="${Boolean(d.suspended)}">${d.suspended ? "Réact." : "Susp."}</button>
                <button class="btn btn-danger btn-sm btn-del-off" data-uid="${d.uid}" data-name="${escapeHtml(d.firstName + " " + d.lastName)}">Suppr.</button>
              </div>
            </td>
          </tr>
        `).join("");

        dojTbody.querySelectorAll(".btn-save-doj").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const uid = btn.dataset.uid;
            const title = dojTbody.querySelector(`.doj-title-inp[data-uid="${uid}"]`).value.trim() || "Procureur";
            await updateDoc(doc(db, "officers", uid), { dojTitle: title });
            showToast("Compte DOJ mis à jour !", "success");
          });
        });
        dojTbody.querySelectorAll(".btn-susp-off").forEach((btn) => {
          btn.addEventListener("click", async () => {
            const susp = btn.dataset.susp === "true";
            await updateDoc(doc(db, "officers", btn.dataset.uid), { suspended: !susp });
            showToast(susp ? "Compte DOJ réactivé." : "Compte DOJ suspendu.", "success");
            await loadRoster();
          });
        });
        dojTbody.querySelectorAll(".btn-del-off").forEach((btn) => {
          btn.addEventListener("click", async () => {
            if (!confirm(`Supprimer le compte DOJ de ${btn.dataset.name} ?`)) return;
            await deleteDoc(doc(db, "officers", btn.dataset.uid));
            showToast("Compte DOJ supprimé.", "success");
            await loadRoster();
          });
        });
      }
    }

    const filtered = lspdAccounts.filter((off) =>
      `${off.badgeNumber} ${off.firstName} ${off.lastName}`.toLowerCase().includes(searchVal)
    );

    filtered.sort((a, b) => {
      switch (sortVal) {
        case "rank_desc":
          return getLvl(b.rankId) - getLvl(a.rankId) || String(a.lastName).localeCompare(String(b.lastName));
        case "rank_asc":
          return getLvl(a.rankId) - getLvl(b.rankId) || String(a.lastName).localeCompare(String(b.lastName));
        case "name_asc":
          return `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`);
        case "name_desc":
          return `${b.lastName} ${b.firstName}`.localeCompare(`${a.lastName} ${a.firstName}`);
        case "dept_asc":
          return String(a.department || "LSPD").localeCompare(String(b.department || "LSPD")) || getLvl(b.rankId) - getLvl(a.rankId);
        case "badge_asc":
        default:
          return String(a.badgeNumber).localeCompare(String(b.badgeNumber), undefined, { numeric: true });
      }
    });

    if (filtered.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-secondary);">Aucun officier trouvé.</td></tr>`;
      return;
    }

    const rows = [];

    filtered.forEach((off) => {
      const isSelf = off.uid === ctx.officer.uid;
      const offRoles = Array.isArray(off.roles) ? off.roles : [];
      const offCerts = Array.isArray(off.certifications) ? off.certifications : [];

      const rankOpts = ctx.ranks.map((r) => `<option value="${r.id}" ${off.rankId === r.id ? "selected" : ""}>${r.label}</option>`).join("");
      const deptOpts = Object.values(DEPARTMENTS).map((d) => `<option value="${d.id}" ${(off.department || "LSPD") === d.id ? "selected" : ""}>${d.shortName}</option>`).join("");

      const rolesCheckboxes = ctx.roles.filter((r) => r.id !== "doj").map((r) => `
        <label style="display:inline-flex; align-items:center; gap:4px; margin:2px 6px 2px 0; font-size:0.72rem; text-transform:none; cursor:pointer; color:${r.color};">
          <input type="checkbox" class="off-role-cb" data-uid="${off.uid}" value="${r.id}" ${offRoles.includes(r.id) ? "checked" : ""} style="width:13px; height:13px;" />
          ${escapeHtml(r.label.split(" ")[0])}
        </label>
      `).join("");

      rows.push(`
        <tr style="${off.suspended ? "opacity:0.6;" : ""}">
          <td><span class="badge-pill">#${escapeHtml(off.badgeNumber)}</span></td>
          <td><strong>${escapeHtml(off.firstName)} ${escapeHtml(off.lastName)}</strong> ${off.suspended ? '<span class="badge-pill red">SUSPENDU</span>' : ""}</td>
          <td><select class="rank-select" data-uid="${off.uid}" style="max-width:170px; padding:5px 7px;">${rankOpts}</select></td>
          <td style="min-width:220px;">
            <div>${rolesCheckboxes}</div>
            <div style="margin-top:4px; padding-top:4px; border-top:1px dashed var(--border-subtle);">
              ${CERTIFICATIONS.map((c) => `
                <label style="display:inline-flex; align-items:center; gap:3px; margin:2px 5px 0 0; font-size:0.68rem; text-transform:none; cursor:pointer; color:${c.color};">
                  <input type="checkbox" class="off-cert-cb" data-uid="${off.uid}" value="${c.id}" ${offCerts.includes(c.id) ? "checked" : ""} style="width:12px; height:12px;" />
                  ${escapeHtml(c.label)}
                </label>
              `).join("")}
            </div>
          </td>
          <td class="center"><input type="checkbox" class="admin-check" data-uid="${off.uid}" ${off.isAdmin ? "checked" : ""} ${isSelf ? "disabled" : ""} /></td>
          <td class="center"><input type="checkbox" class="ghost-check" data-uid="${off.uid}" ${off.hiddenFromDispatch ? "checked" : ""} /></td>
          <td>
            <div class="action-group">
              <button class="btn btn-primary btn-sm btn-save-off" data-uid="${off.uid}">Sauver</button>
              ${!isSelf ? `
                <button class="btn btn-warning btn-sm btn-susp-off" data-uid="${off.uid}" data-susp="${Boolean(off.suspended)}">${off.suspended ? "Réact." : "Susp."}</button>
                <button class="btn btn-danger btn-sm btn-del-off" data-uid="${off.uid}" data-name="${escapeHtml(off.firstName + " " + off.lastName)}">Suppr.</button>
              ` : ""}
            </div>
          </td>
        </tr>
      `);
    });

    tbody.innerHTML = rows.join("");

    tbody.querySelectorAll(".btn-save-off").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const uid = btn.dataset.uid;
        const selectedRoles = [];
        tbody.querySelectorAll(`.off-role-cb[data-uid="${uid}"]:checked`).forEach((cb) => selectedRoles.push(cb.value));
        const selectedCerts = [];
        tbody.querySelectorAll(`.off-cert-cb[data-uid="${uid}"]:checked`).forEach((cb) => selectedCerts.push(cb.value));

        await updateDoc(doc(db, "officers", uid), {
          department: "LSPD",
          rankId: tbody.querySelector(`.rank-select[data-uid="${uid}"]`).value,
          roles: selectedRoles,
          certifications: selectedCerts,
          isAdmin: tbody.querySelector(`.admin-check[data-uid="${uid}"]`).checked,
          hiddenFromDispatch: tbody.querySelector(`.ghost-check[data-uid="${uid}"]`).checked
        });
        logAudit(ctx.officer, "Profil officier modifié", uid, `Rôles: ${selectedRoles.join(",")} | Certs: ${selectedCerts.join(",")}`);
        showToast("Compte, rôles & certifications mis à jour !", "success");
      });
    });

    tbody.querySelectorAll(".btn-susp-off").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const susp = btn.dataset.susp === "true";
        await updateDoc(doc(db, "officers", btn.dataset.uid), { suspended: !susp });
        showToast(susp ? "Compte réactivé." : "Compte suspendu.", "success");
        await loadRoster();
      });
    });

    tbody.querySelectorAll(".btn-del-off").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm(`Supprimer la fiche de ${btn.dataset.name} ?`)) return;
        await deleteDoc(doc(db, "officers", btn.dataset.uid));
        showToast("Fiche supprimée.", "success");
        await loadRoster();
      });
    });
  };

  const loadRoster = async () => {
    const snap = await getDocs(query(collection(db, "officers"), orderBy("badgeNumber")));
    rosterCache = [];
    snap.forEach((docSnap) => rosterCache.push(docSnap.data()));
    renderRosterRows();
  };

  document.getElementById("roster-search").addEventListener("input", renderRosterRows);
  document.getElementById("roster-sort").addEventListener("change", renderRosterRows);

  // Matrice des permissions
  const buildMatrix = () => {
    const tbody = document.getElementById("admin-matrix-tbody");
    const matrix = ctx.permMatrix || DEFAULT_PERMISSIONS;
    const tabs = MDT_TABS.filter((t) => t.id !== "dashboard");

    tbody.innerHTML = ctx.ranks.map((rank) => {
      const rp = matrix[rank.id] || DEFAULT_PERMISSIONS[rank.id];
      return `
        <tr>
          <td><strong>${rank.label}</strong> <span class="badge-pill">${rank.badge}</span></td>
          ${tabs.map((t) => `<td class="center"><input type="checkbox" class="perm-tab-cb" data-rank="${rank.id}" data-tab="${t.id}" ${rp?.tabs?.[t.id] ? "checked" : ""} /></td>`).join("")}
          ${MDT_ACTIONS.map((a) => `<td class="center"><input type="checkbox" class="perm-act-cb" data-rank="${rank.id}" data-act="${a.id}" ${rp?.actions?.[a.id] ? "checked" : ""} /></td>`).join("")}
        </tr>
      `;
    }).join("");
  };

  document.getElementById("btn-save-matrix").addEventListener("click", async () => {
    const newMatrix = {};
    ctx.ranks.forEach((r) => { newMatrix[r.id] = { tabs: { dashboard: true }, actions: {} }; });
    container.querySelectorAll(".perm-tab-cb").forEach((cb) => { newMatrix[cb.dataset.rank].tabs[cb.dataset.tab] = cb.checked; });
    container.querySelectorAll(".perm-act-cb").forEach((cb) => { newMatrix[cb.dataset.rank].actions[cb.dataset.act] = cb.checked; });

    await setDoc(doc(db, "settings", "permissions"), {
      matrix: newMatrix,
      updatedAt: serverTimestamp()
    }, { merge: true });
    showToast("Matrice des permissions enregistrée !", "success");
  });

  // Liste des rôles spéciaux
  const renderRolesTable = () => {
    const tbody = document.getElementById("roles-list-tbody");
    tbody.innerHTML = ctx.roles.map((r) => `
      <tr>
        <td><span class="role-chip" style="color:${r.color}; border-color:${r.color}55;">${escapeHtml(r.label)}</span></td>
        <td style="font-size:0.78rem;">${(r.bonusTabs || []).join(", ") || "—"}</td>
        <td style="font-size:0.78rem;">${(r.bonusActions || []).join(", ") || "—"}</td>
        <td><button class="btn btn-danger btn-sm btn-del-role" data-id="${r.id}">Suppr.</button></td>
      </tr>
    `).join("");

    tbody.querySelectorAll(".btn-del-role").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const nextRoles = ctx.roles.filter((r) => r.id !== btn.dataset.id);
        await setDoc(doc(db, "settings", "permissions"), { roles: nextRoles, updatedAt: serverTimestamp() }, { merge: true });
        showToast("Rôle supprimé.", "success");
      });
    });
  };

  document.getElementById("create-role-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const label = document.getElementById("role-label").value.trim();
    const id = label.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 20);
    const color = document.getElementById("role-color").value.trim() || "#38bdf8";
    const bonusTabs = [];
    const bonusActions = [];
    container.querySelectorAll(".role-bonus-tab:checked").forEach((cb) => bonusTabs.push(cb.value));
    container.querySelectorAll(".role-bonus-act:checked").forEach((cb) => bonusActions.push(cb.value));

    const nextRoles = [...ctx.roles.filter((r) => r.id !== id), { id, label, color, bonusTabs, bonusActions }];
    await setDoc(doc(db, "settings", "permissions"), { roles: nextRoles, updatedAt: serverTimestamp() }, { merge: true });
    e.target.reset();
    showToast(`Rôle "${label}" créé !`, "success");
  });

  // Liste, Édition & Création des Grades personnalisés
  const renderRanksTable = () => {
    const tbody = document.getElementById("ranks-list-tbody");
    const sorted = [...ctx.ranks].sort((a, b) => a.level - b.level);
    tbody.innerHTML = sorted.map((r) => `
      <tr>
        <td style="width:80px;">
          <input type="number" class="edit-rank-level" data-id="${r.id}" value="${r.level}" min="1" max="10" style="padding:5px 7px; width:65px;" ${r.id === "chief" || r.id === "rookie" ? "disabled" : ""} />
        </td>
        <td style="width:110px;">
          <input type="text" class="edit-rank-badge" data-id="${r.id}" value="${escapeHtml(r.badge)}" maxlength="8" style="padding:5px 7px; width:90px;" />
        </td>
        <td>
          <input type="text" class="edit-rank-label" data-id="${r.id}" value="${escapeHtml(r.label)}" style="padding:5px 8px;" />
        </td>
        <td>
          <div class="action-group">
            <button class="btn btn-primary btn-sm btn-save-rank" data-id="${r.id}">Sauver</button>
            ${r.id === "chief" || r.id === "rookie"
              ? `<span style="font-size:0.72rem; color:var(--text-muted);">Système</span>`
              : `<button class="btn btn-danger btn-sm btn-del-rank" data-id="${r.id}">Suppr.</button>`}
          </div>
        </td>
      </tr>
    `).join("");

    tbody.querySelectorAll(".btn-save-rank").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const newLabel = tbody.querySelector(`.edit-rank-label[data-id="${id}"]`).value.trim();
        const newBadge = tbody.querySelector(`.edit-rank-badge[data-id="${id}"]`).value.trim().toUpperCase();
        const newLevel = Number(tbody.querySelector(`.edit-rank-level[data-id="${id}"]`).value || 1);

        if (!newLabel || !newBadge) {
          showToast("Le nom et le badge du grade sont obligatoires.", "error");
          return;
        }

        const nextRanks = ctx.ranks
          .map((r) => (r.id === id ? { ...r, label: newLabel, badge: newBadge, level: newLevel } : r))
          .sort((a, b) => a.level - b.level);

        await setDoc(doc(db, "settings", "permissions"), { ranks: nextRanks, updatedAt: serverTimestamp() }, { merge: true });
        showToast(`Grade "${newLabel}" mis à jour partout dans le MDT !`, "success");
      });
    });

    tbody.querySelectorAll(".btn-del-rank").forEach((btn) => {
      btn.addEventListener("click", async () => {
        if (!confirm("Supprimer ce grade ?")) return;
        const nextRanks = ctx.ranks.filter((r) => r.id !== btn.dataset.id);
        await setDoc(doc(db, "settings", "permissions"), { ranks: nextRanks, updatedAt: serverTimestamp() }, { merge: true });
        showToast("Grade supprimé.", "success");
      });
    });
  };

  document.getElementById("create-rank-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const label = document.getElementById("rank-label").value.trim();
    const badge = document.getElementById("rank-badge").value.trim().toUpperCase();
    const level = Number(document.getElementById("rank-level").value || 2);
    const id = label.toLowerCase().replace(/[^a-z0-9]/g, "_").slice(0, 22);

    const nextRanks = [...ctx.ranks.filter((r) => r.id !== id), { id, label, badge, level }]
      .sort((a, b) => a.level - b.level);

    // Donner des permissions par défaut cohérentes au nouveau grade
    const nextMatrix = { ...(ctx.permMatrix || DEFAULT_PERMISSIONS) };
    if (!nextMatrix[id]) {
      nextMatrix[id] = {
        tabs: { dashboard: true, dispatch: level >= 2, comms: true, intranet: true, evidence: true, citizens: true, registry: level >= 2, reports: level >= 2, manual: true },
        actions: { warrants: level >= 3, deleteRecords: level >= 6, editManual: level >= 6, manageChannels: level >= 7 }
      };
    }

    await setDoc(doc(db, "settings", "permissions"), {
      ranks: nextRanks,
      matrix: nextMatrix,
      updatedAt: serverTimestamp()
    }, { merge: true });

    e.target.reset();
    showToast(`Grade "${label}" ajouté et disponible partout !`, "success");
  });

  document.getElementById("btn-refresh-roster").addEventListener("click", loadRoster);

  // Gestion des Types de Patrouille (Dispatch)
  const renderPatrolTypesTable = () => {
    const tbody = document.getElementById("patrol-types-tbody");
    if (!tbody) return;
    const list = Array.isArray(ctx.patrolTypes) && ctx.patrolTypes.length ? ctx.patrolTypes : DEFAULT_PATROL_TYPES;
    tbody.innerHTML = list.map((pt) => `
      <tr>
        <td><span class="badge-pill">${escapeHtml(pt.code)}</span></td>
        <td><strong>${escapeHtml(pt.label)}</strong></td>
        <td class="center">${pt.multiVehicle ? '<span class="badge-pill green">OUI (jusqu\'à 3)</span>' : '<span style="color:var(--text-muted);">Non</span>'}</td>
        <td><button type="button" class="btn btn-danger btn-sm btn-del-pt" data-code="${escapeHtml(pt.code)}">Suppr.</button></td>
      </tr>
    `).join("");

    tbody.querySelectorAll(".btn-del-pt").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const code = btn.dataset.code;
        if (!confirm(`Supprimer le type de patrouille "${code}" ?`)) return;
        const nextList = list.filter((x) => x.code !== code);
        if (!nextList.length) {
          showToast("Il doit rester au moins un type de patrouille.", "error");
          return;
        }
        await setDoc(doc(db, "settings", "permissions"), { patrolTypes: nextList, updatedAt: serverTimestamp() }, { merge: true });
        logAudit(ctx.officer, "Type patrouille supprimé", code);
        showToast(`Type "${code}" supprimé.`, "success");
      });
    });
  };

  document.getElementById("create-patrol-type-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = document.getElementById("pt-code").value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
    const label = document.getElementById("pt-label").value.trim();
    const multiVehicle = document.getElementById("pt-multi").checked;
    if (!code || !label) return;

    const current = Array.isArray(ctx.patrolTypes) && ctx.patrolTypes.length ? ctx.patrolTypes : DEFAULT_PATROL_TYPES;
    const nextList = [...current.filter((x) => x.code !== code), { code, label, multiVehicle }];
    await setDoc(doc(db, "settings", "permissions"), { patrolTypes: nextList, updatedAt: serverTimestamp() }, { merge: true });
    logAudit(ctx.officer, "Type patrouille ajouté", code, label);
    e.target.reset();
    showToast(`Type de patrouille "${code}" ajouté au Dispatch !`, "success");
  });

  buildMatrix();
  renderRanksTable();
  renderRolesTable();
  renderPatrolTypesTable();
  // Charger le Journal d'Audit
  const loadAuditLogs = async () => {
    const tbody = document.getElementById("audit-logs-tbody");
    if (!tbody) return;
    try {
      const snap = await getDocs(query(collection(db, "audit_logs"), orderBy("createdAt", "desc"), limit(100)));
      if (snap.empty) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-secondary);">Aucune action enregistrée dans le journal.</td></tr>`;
        return;
      }
      const rows = [];
      snap.forEach((d) => {
        const l = d.data();
        rows.push(`
          <tr>
            <td style="font-size:0.76rem; color:var(--text-muted); white-space:nowrap;">${formatDate(l.createdAt)}</td>
            <td><strong>${escapeHtml(l.actorName)}</strong> <span class="badge-pill">#${escapeHtml(l.actorBadge)}</span></td>
            <td><span class="badge-pill gold">${escapeHtml(l.action)}</span></td>
            <td style="font-size:0.82rem;">${escapeHtml(l.target || "—")}</td>
            <td style="font-size:0.78rem; color:var(--text-secondary);">${escapeHtml(l.details || "—")}</td>
          </tr>
        `);
      });
      tbody.innerHTML = rows.join("");
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted);">Impossible de charger les logs.</td></tr>`;
    }
  };
  document.getElementById("btn-refresh-audit").addEventListener("click", loadAuditLogs);
  loadAuditLogs();

  await loadRoster();
}

// Module 3 : Salons Internes filtrés par Grade & Rôle (Un Rookie ne voit pas Sergeant+)
import { db } from "../config/firebase.js";
import {
  LSPD_RANKS,
  canAccessChannel,
  hasActionPermission,
  getRankById
} from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import {
  collection,
  addDoc,
  setDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubChannels = null;
let unsubMessages = null;
let activeChannelId = null;

export function renderComms(container, ctx) {
  cleanupComms();

  const canManage = hasActionPermission(ctx.officer, "manageChannels", ctx.permMatrix, ctx.roles);

  container.innerHTML = `
    <div class="comms-layout">
      <div class="channels-sidebar">
        <div class="panel-header">
          <h3>Salons accrédités</h3>
          ${canManage ? `<button class="btn btn-primary btn-sm" id="btn-toggle-new-channel">+ Salon</button>` : ""}
        </div>

        ${canManage ? `
          <form id="new-channel-form" class="hidden" style="padding:12px; border-bottom:1px solid var(--border-subtle); background:var(--bg-input);">
            <div class="form-group">
              <label>Nom du salon</label>
              <input type="text" id="ch-name" placeholder="Ex: briefing-sgt" required />
            </div>
            <div class="form-group">
              <label>Description</label>
              <input type="text" id="ch-desc" placeholder="Usage du salon" />
            </div>
            <div class="form-group">
              <label>Grade minimum requis</label>
              <select id="ch-minlevel">
                ${LSPD_RANKS.map((r) => `<option value="${r.level}">${r.label} (Niv. ${r.level})</option>`).join("")}
              </select>
            </div>
            <div class="form-group">
              <label>OU Rôle spécial autorisé</label>
              <select id="ch-role">
                <option value="">Aucun rôle bonus</option>
                ${ctx.roles.map((r) => `<option value="${r.id}">${escapeHtml(r.label)}</option>`).join("")}
              </select>
            </div>
            <button type="submit" class="btn btn-primary btn-sm btn-full">Créer le salon</button>
          </form>
        ` : ""}

        <div class="channel-list" id="channels-list">
          <div style="padding:14px; font-size:0.82rem; color:var(--text-secondary);">Chargement des salons...</div>
        </div>
      </div>

      <div class="chat-box">
        <div class="panel-header">
          <div>
            <h3 id="chat-channel-title">Sélectionnez un salon</h3>
            <div class="form-hint" id="chat-channel-desc" style="margin-top:2px;">Les salons auxquels votre grade n'a pas accès sont masqués.</div>
          </div>
          ${canManage ? `<button class="btn btn-danger btn-sm hidden" id="btn-delete-channel">Supprimer salon</button>` : ""}
        </div>

        <div class="chat-messages" id="chat-messages">
          <div style="text-align:center; color:var(--text-secondary); margin:auto;">Choisissez un salon à gauche pour consulter les transmissions.</div>
        </div>

        <form class="chat-input-bar hidden" id="chat-send-form">
          <input type="text" id="chat-msg-input" placeholder="Écrire une transmission..." autocomplete="off" required />
          <button type="submit" class="btn btn-primary">Envoyer</button>
        </form>
      </div>
    </div>
  `;

  if (canManage) {
    document.getElementById("btn-toggle-new-channel").addEventListener("click", () => {
      document.getElementById("new-channel-form").classList.toggle("hidden");
    });

    document.getElementById("new-channel-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const rawName = document.getElementById("ch-name").value.trim().toLowerCase().replace(/[^a-z0-9-_]/g, "-");
      if (!rawName) return;
      try {
        await setDoc(doc(db, "channels", rawName), {
          id: rawName,
          name: rawName,
          desc: document.getElementById("ch-desc").value.trim(),
          minLevel: Number(document.getElementById("ch-minlevel").value),
          requiredRole: document.getElementById("ch-role").value,
          createdAt: serverTimestamp()
        });
        e.target.reset();
        e.target.classList.add("hidden");
        showToast(`Salon #${rawName} créé.`, "success");
      } catch (err) {
        console.error(err);
        showToast("Erreur lors de la création du salon.", "error");
      }
    });

    document.getElementById("btn-delete-channel").addEventListener("click", async () => {
      if (!activeChannelId) return;
      if (!confirm(`Supprimer le salon #${activeChannelId} ?`)) return;
      await deleteDoc(doc(db, "channels", activeChannelId));
      activeChannelId = null;
      showToast("Salon supprimé.", "success");
    });
  }

  // Écouter les salons et NE MONTRER que ceux autorisés au grade / rôle de l'officier
  unsubChannels = onSnapshot(query(collection(db, "channels"), orderBy("minLevel")), (snap) => {
    const listEl = document.getElementById("channels-list");
    if (!listEl) return;

    const allowed = [];
    snap.forEach((d) => {
      const ch = { id: d.id, ...d.data() };
      if (canAccessChannel(ctx.officer, ch, ctx.ranks)) {
        allowed.push(ch);
      }
    });

    if (allowed.length === 0) {
      listEl.innerHTML = `<div style="padding:14px; font-size:0.82rem; color:var(--text-secondary);">Aucun salon disponible.</div>`;
      return;
    }

    listEl.innerHTML = allowed.map((ch) => {
      const minRank = LSPD_RANKS.find((r) => r.level === ch.minLevel) || LSPD_RANKS[0];
      const roleTag = ch.requiredRole ? ` ou ${ch.requiredRole.toUpperCase()}` : "";
      return `
        <button type="button" class="channel-btn ${activeChannelId === ch.id ? "active" : ""}" data-id="${ch.id}">
          <span class="channel-name"># ${escapeHtml(ch.name)}</span>
          <span class="channel-meta">Accès : ${escapeHtml(minRank.badge)}+${escapeHtml(roleTag)}</span>
        </button>
      `;
    }).join("");

    listEl.querySelectorAll(".channel-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ch = allowed.find((c) => c.id === btn.dataset.id);
        if (ch) selectChannel(ch, ctx, canManage);
      });
    });

    // Ouvrir automatiquement le premier salon autorisé
    if (!activeChannelId || !allowed.some((c) => c.id === activeChannelId)) {
      selectChannel(allowed[0], ctx, canManage);
    }
  });

  document.getElementById("chat-send-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeChannelId) return;
    const input = document.getElementById("chat-msg-input");
    const text = input.value.trim();
    if (!text) return;

    const rank = getRankById(ctx.officer.rankId, ctx.ranks);
    input.value = "";
    try {
      await addDoc(collection(db, "channels", activeChannelId, "messages"), {
        text,
        authorName: `${ctx.officer.firstName} ${ctx.officer.lastName}`,
        authorBadge: ctx.officer.badgeNumber,
        authorRank: rank.badge,
        authorUid: ctx.officer.uid,
        createdAt: serverTimestamp()
      });
    } catch (err) {
      console.error(err);
      showToast("Erreur d'envoi du message.", "error");
    }
  });
}

function selectChannel(ch, ctx, canManage) {
  activeChannelId = ch.id;
  document.querySelectorAll(".channel-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.id === ch.id);
  });

  document.getElementById("chat-channel-title").textContent = `# ${ch.name}`;
  document.getElementById("chat-channel-desc").textContent = ch.desc || "";
  document.getElementById("chat-send-form").classList.remove("hidden");

  const delBtn = document.getElementById("btn-delete-channel");
  if (delBtn && canManage) {
    delBtn.classList.toggle("hidden", ch.id === "general-lspd");
  }

  if (unsubMessages) unsubMessages();

  const q = query(
    collection(db, "channels", ch.id, "messages"),
    orderBy("createdAt", "asc"),
    limit(100)
  );

  unsubMessages = onSnapshot(q, (snap) => {
    const box = document.getElementById("chat-messages");
    if (!box) return;

    if (snap.empty) {
      box.innerHTML = `<div style="text-align:center; color:var(--text-muted); margin:auto;">Aucun message dans #${escapeHtml(ch.name)}.</div>`;
      return;
    }

    const msgs = [];
    snap.forEach((d) => msgs.push(d.data()));

    box.innerHTML = msgs.map((m) => `
      <div class="chat-msg">
        <div class="chat-msg-head">
          <div>
            <span class="badge-pill" style="margin-right:6px;">${escapeHtml(m.authorRank)}</span>
            <strong>${escapeHtml(m.authorName)}</strong>
            <span style="color:var(--text-muted); margin-left:4px;">#${escapeHtml(m.authorBadge)}</span>
          </div>
          <span style="color:var(--text-muted);">${formatDate(m.createdAt)}</span>
        </div>
        <div class="chat-msg-body">${escapeHtml(m.text)}</div>
      </div>
    `).join("");

    box.scrollTop = box.scrollHeight;
  });
}

export function cleanupComms() {
  if (unsubChannels) { unsubChannels(); unsubChannels = null; }
  if (unsubMessages) { unsubMessages(); unsubMessages = null; }
  activeChannelId = null;
}

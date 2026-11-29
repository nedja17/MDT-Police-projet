// Module Intranet : Messagerie Privée Sécurisée strictement 1-à-1 entre 2 officiers
import { db } from "../config/firebase.js";
import { getRankById } from "../config/ranks.js";
import { escapeHtml, formatDate, showToast } from "../core/utils.js";
import {
  collection,
  doc,
  setDoc,
  addDoc,
  getDocs,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

let unsubThreads = null;
let unsubMessages = null;
let activeThreadId = null;
let activeOtherInfo = null;

function buildThreadId(uidA, uidB) {
  return "dm_" + [uidA, uidB].sort().join("_");
}

export async function renderIntranet(container, ctx) {
  cleanupIntranet();

  // Charger la liste des officiers pour démarrer une nouvelle conv 1-à-1
  const offSnap = await getDocs(query(collection(db, "officers"), orderBy("badgeNumber")));
  const officers = [];
  offSnap.forEach((d) => {
    const o = d.data();
    if (o.uid === ctx.officer.uid || o.suspended) return;
    // Les admins en mode fantôme n'apparaissent que si l'utilisateur courant est aussi admin
    if (o.hiddenFromDispatch && !ctx.officer.isAdmin) return;
    officers.push(o);
  });

  container.innerHTML = `
    <div class="comms-layout">
      <!-- COLONNE GAUCHE : Conversations privées -->
      <div class="channels-sidebar">
        <div class="panel-header">
          <h3>Intranet Privé (1-à-1)</h3>
          <span class="badge-pill green">CHIFFRÉ</span>
        </div>

        <div style="padding:10px; border-bottom:1px solid var(--border-subtle); background:var(--bg-input);">
          <label style="margin-bottom:6px;">Démarrer une conv sécurisée</label>
          <div style="display:flex; gap:6px;">
            <select id="dm-new-target" style="padding:7px 8px; font-size:0.8rem;">
              <option value="">— Choisir un officier —</option>
              ${officers.map((o) => {
                const r = getRankById(o.rankId);
                return `<option value="${o.uid}" data-name="${escapeHtml(o.firstName + " " + o.lastName)}" data-badge="${escapeHtml(o.badgeNumber)}" data-rank="${escapeHtml(r.badge)}">#${escapeHtml(o.badgeNumber)} ${escapeHtml(o.firstName)} ${escapeHtml(o.lastName)} (${escapeHtml(r.badge)})</option>`;
              }).join("")}
            </select>
            <button type="button" class="btn btn-primary btn-sm" id="btn-start-dm">Ouvrir</button>
          </div>
        </div>

        <div class="channel-list" id="dm-threads-list">
          <div style="padding:14px; font-size:0.82rem; color:var(--text-secondary);">Chargement de vos conversations...</div>
        </div>
      </div>

      <!-- COLONNE DROITE : Zone de discussion 1-à-1 -->
      <div class="chat-box">
        <div class="panel-header">
          <div>
            <h3 id="dm-chat-title">Sélectionnez une conversation</h3>
            <div class="form-hint" id="dm-chat-sub" style="margin-top:2px;">
              Conversation strictement privée entre 2 personnes — invisible pour le reste du commissariat.
            </div>
          </div>
          <span class="badge-pill purple hidden" id="dm-lock-badge">ACCÈS STRICTEMENT 2 PERSONNES</span>
        </div>

        <div class="chat-messages" id="dm-messages">
          <div style="text-align:center; color:var(--text-secondary); margin:auto; max-width:380px;">
            Choisissez un officier à gauche pour ouvrir un canal privé 1-à-1. Seuls vous et votre interlocuteur pouvez lire ces messages.
          </div>
        </div>

        <form class="chat-input-bar hidden" id="dm-send-form">
          <input type="text" id="dm-msg-input" placeholder="Message privé sécurisé..." autocomplete="off" required />
          <button type="submit" class="btn btn-primary">Envoyer</button>
        </form>
      </div>
    </div>
  `;

  // Démarrer ou ouvrir une conversation avec l'officier sélectionné
  document.getElementById("btn-start-dm").addEventListener("click", async () => {
    const sel = document.getElementById("dm-new-target");
    const targetUid = sel.value;
    if (!targetUid) return;

    const opt = sel.options[sel.selectedIndex];
    const otherInfo = {
      uid: targetUid,
      name: opt.dataset.name,
      badge: opt.dataset.badge,
      rank: opt.dataset.rank
    };

    const myRank = getRankById(ctx.officer.rankId);
    const threadId = buildThreadId(ctx.officer.uid, targetUid);

    try {
      await setDoc(doc(db, "dm_threads", threadId), {
        participants: [ctx.officer.uid, targetUid].sort(),
        participantInfo: {
          [ctx.officer.uid]: {
            name: `${ctx.officer.firstName} ${ctx.officer.lastName}`,
            badge: ctx.officer.badgeNumber,
            rank: myRank.badge
          },
          [targetUid]: {
            name: otherInfo.name,
            badge: otherInfo.badge,
            rank: otherInfo.rank
          }
        },
        updatedAt: serverTimestamp()
      }, { merge: true });

      sel.value = "";
      openThread(threadId, otherInfo, ctx);
    } catch (err) {
      console.error(err);
      showToast("Impossible d'ouvrir la conversation.", "error");
    }
  });

  // Écouter UNIQUEMENT les conversations où l'officier connecté fait partie des 2 participants
  const q = query(
    collection(db, "dm_threads"),
    where("participants", "array-contains", ctx.officer.uid)
  );

  unsubThreads = onSnapshot(q, (snap) => {
    const listEl = document.getElementById("dm-threads-list");
    if (!listEl) return;

    const threads = [];
    snap.forEach((d) => threads.push({ id: d.id, ...d.data() }));

    // Tri côté client par date de dernier message (évite le besoin d'index composite Firestore)
    threads.sort((a, b) => {
      const ta = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : 0;
      const tb = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : 0;
      return tb - ta;
    });

    if (threads.length === 0) {
      listEl.innerHTML = `<div style="padding:14px; font-size:0.82rem; color:var(--text-muted); text-align:center;">Aucune conversation privée pour l'instant.</div>`;
      return;
    }

    listEl.innerHTML = threads.map((t) => {
      const otherUid = (t.participants || []).find((u) => u !== ctx.officer.uid);
      const other = t.participantInfo?.[otherUid] || { name: "Officier", badge: "---", rank: "" };
      return `
        <button type="button" class="channel-btn ${activeThreadId === t.id ? "active" : ""}" data-id="${t.id}" data-other-uid="${otherUid}">
          <span class="channel-name">${escapeHtml(other.name)} <span style="font-size:0.72rem; color:var(--accent-secondary);">#${escapeHtml(other.badge)}</span></span>
          <span class="channel-meta">${escapeHtml((t.lastMessage || "Nouvelle conversation").slice(0, 38))}</span>
        </button>
      `;
    }).join("");

    listEl.querySelectorAll(".channel-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const t = threads.find((x) => x.id === btn.dataset.id);
        const otherUid = btn.dataset.otherUid;
        const other = t?.participantInfo?.[otherUid] || { name: "Officier", badge: "---", rank: "" };
        openThread(t.id, { uid: otherUid, ...other }, ctx);
      });
    });
  });

  // Envoi d'un message privé
  document.getElementById("dm-send-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!activeThreadId) return;
    const input = document.getElementById("dm-msg-input");
    const text = input.value.trim();
    if (!text) return;

    input.value = "";
    try {
      await addDoc(collection(db, "dm_threads", activeThreadId, "messages"), {
        text,
        senderUid: ctx.officer.uid,
        senderName: `${ctx.officer.firstName} ${ctx.officer.lastName}`,
        senderBadge: ctx.officer.badgeNumber,
        createdAt: serverTimestamp()
      });

      await setDoc(doc(db, "dm_threads", activeThreadId), {
        lastMessage: text,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (err) {
      console.error(err);
      showToast("Erreur lors de l'envoi du message privé.", "error");
    }
  });
}

function openThread(threadId, otherInfo, ctx) {
  activeThreadId = threadId;
  activeOtherInfo = otherInfo;

  document.querySelectorAll("#dm-threads-list .channel-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.id === threadId);
  });

  document.getElementById("dm-chat-title").textContent = `${otherInfo.name} (#${otherInfo.badge})`;
  document.getElementById("dm-chat-sub").textContent = `Canal privé 1-à-1 entre vous (#${ctx.officer.badgeNumber}) et #${otherInfo.badge}`;
  document.getElementById("dm-lock-badge").classList.remove("hidden");
  document.getElementById("dm-send-form").classList.remove("hidden");

  if (unsubMessages) unsubMessages();

  const q = query(
    collection(db, "dm_threads", threadId, "messages"),
    orderBy("createdAt", "asc"),
    limit(150)
  );

  unsubMessages = onSnapshot(q, (snap) => {
    const box = document.getElementById("dm-messages");
    if (!box) return;

    if (snap.empty) {
      box.innerHTML = `<div style="text-align:center; color:var(--text-muted); margin:auto;">Début de votre conversation privée avec ${escapeHtml(otherInfo.name)}.</div>`;
      return;
    }

    const msgs = [];
    snap.forEach((d) => msgs.push(d.data()));

    box.innerHTML = msgs.map((m) => {
      const isMe = m.senderUid === ctx.officer.uid;
      return `
        <div class="dm-bubble ${isMe ? "dm-me" : "dm-other"}">
          <div class="chat-msg-head" style="margin-bottom:3px;">
            <strong>${isMe ? "Vous" : escapeHtml(m.senderName)}</strong>
            <span style="color:var(--text-muted); font-size:0.72rem; margin-left:10px;">${formatDate(m.createdAt)}</span>
          </div>
          <div class="chat-msg-body">${escapeHtml(m.text)}</div>
        </div>
      `;
    }).join("");

    box.scrollTop = box.scrollHeight;
  });
}

export function cleanupIntranet() {
  if (unsubThreads) { unsubThreads(); unsubThreads = null; }
  if (unsubMessages) { unsubMessages(); unsubMessages = null; }
  activeThreadId = null;
  activeOtherInfo = null;
}

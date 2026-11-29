// Journal d'Audit (Logs Direction), Notifications Sonores (Web Audio API) & Export PDF
import { db } from "../config/firebase.js";
import { collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export async function logAudit(officer, action, target = "", details = "") {
  if (!officer) return;
  try {
    await addDoc(collection(db, "audit_logs"), {
      actorUid: officer.uid || "",
      actorName: `${officer.firstName || ""} ${officer.lastName || ""}`.trim(),
      actorBadge: officer.badgeNumber || "---",
      department: officer.department || "LSPD",
      action,
      target,
      details,
      createdAt: serverTimestamp()
    });
  } catch (err) {
    console.warn("Audit log skipped:", err);
  }
}

/**
 * Synthétise un son discret sans fichier audio externe
 * type: "dm" (nouveau message privé) | "code99" (alerte officier à terre)
 */
export function playAlertSound() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    // Petit chime discret pour nouveau DM Intranet
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
    gain.gain.setValueAtTime(0.06, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.23);
  } catch (_) {}
}

/**
 * Ouvre une fenêtre d'impression / Export PDF officielle LSPD/LSSD
 */
export function printOfficialDocument(title, bodyHtml, deptName = "LOS SANTOS POLICE DEPARTMENT") {
  const win = window.open("", "_blank", "width=900,height=750");
  if (!win) {
    alert("Veuillez autoriser les pop-ups pour exporter en PDF.");
    return;
  }
  const nowStr = new Date().toLocaleString("fr-FR");
  win.document.write(`<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #111827; padding: 36px; line-height: 1.55; }
    .doc-header { border-bottom: 3px solid #1e3a8a; padding-bottom: 14px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: flex-end; }
    .doc-header h1 { margin: 0; font-size: 20px; color: #1e3a8a; text-transform: uppercase; letter-spacing: 0.04em; }
    .doc-meta { font-size: 12px; color: #4b5563; text-align: right; }
    .section { margin-bottom: 20px; }
    .section h2 { font-size: 14px; text-transform: uppercase; color: #1e3a8a; border-bottom: 1px solid #d1d5db; padding-bottom: 4px; margin-bottom: 10px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; font-size: 13px; margin-bottom: 12px; }
    .box { background: #f3f4f6; border: 1px solid #d1d5db; border-radius: 6px; padding: 12px; font-size: 13px; white-space: pre-wrap; }
    .gallery { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-top: 10px; }
    .gallery img { width: 100%; max-height: 220px; object-fit: cover; border: 1px solid #9ca3af; border-radius: 4px; }
    .caption { font-size: 11px; color: #374151; margin-top: 4px; }
    .footer { margin-top: 36px; border-top: 1px solid #d1d5db; padding-top: 10px; font-size: 11px; color: #6b7280; text-align: center; }
    @media print { .no-print { display: none; } body { padding: 12px; } }
  </style>
</head>
<body>
  <div class="doc-header">
    <div>
      <h1>${deptName}</h1>
      <div style="font-size:13px; font-weight:600; margin-top:4px;">${title}</div>
    </div>
    <div class="doc-meta">
      DOCUMENT OFFICIEL MDT<br/>
      Édité le ${nowStr}
    </div>
  </div>
  ${bodyHtml}
  <div class="footer">Document généré depuis le Mobile Data Terminal — Confidentiel Forces de l'Ordre</div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

// Gestion de l'authentification, des profils officiers et des notifications
import { auth, db } from "../config/firebase.js";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

/**
 * Permet de se connecter soit avec un matricule (ex: "402" -> "402@lspd.mdt")
 * soit avec une adresse email complète.
 */
export function normalizeIdentifier(identifier) {
  const clean = identifier.trim().toLowerCase();
  if (clean.includes("@")) return clean;
  return `${clean.replace(/[^a-z0-9._-]/g, "")}@lspd.mdt`;
}

export async function loginOfficer(identifier, password) {
  const email = normalizeIdentifier(identifier);
  const cred = await signInWithEmailAndPassword(auth, email, password);
  await updateDoc(doc(db, "officers", cred.user.uid), {
    lastSeen: serverTimestamp()
  }).catch(() => {});
  return cred.user;
}

export async function registerOfficer({ badgeNumber, firstName, lastName, callsign, password }) {
  const cleanBadge = badgeNumber.trim();
  const email = normalizeIdentifier(cleanBadge);

  // Vérifier si c'est le tout premier compte du MDT -> Chief of Police auto
  const existingSnap = await getDocs(query(collection(db, "officers"), limit(1)));
  const isFirstOfficer = existingSnap.empty;

  const cred = await createUserWithEmailAndPassword(auth, email, password);

  const profile = {
    uid: cred.user.uid,
    badgeNumber: cleanBadge,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    callsign: (callsign || `1-A-${cleanBadge}`).trim().toUpperCase(),
    department: "LSPD",
    rankId: isFirstOfficer ? "chief" : "cadet",
    status: "10-7",
    createdAt: serverTimestamp(),
    lastSeen: serverTimestamp()
  };

  await setDoc(doc(db, "officers", cred.user.uid), profile);
  return { user: cred.user, profile, isFirstOfficer };
}

export async function logoutOfficer(uid) {
  if (uid) {
    await updateDoc(doc(db, "officers", uid), {
      status: "10-7",
      lastSeen: serverTimestamp()
    }).catch(() => {});
  }
  await signOut(auth);
  window.location.href = "index.html";
}

export async function updateOfficerStatus(uid, newStatus) {
  await updateDoc(doc(db, "officers", uid), {
    status: newStatus,
    lastSeen: serverTimestamp()
  });
}

export function requireAuth(onReady) {
  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      window.location.href = "index.html";
      return;
    }
    const snap = await getDoc(doc(db, "officers", user.uid));
    if (!snap.exists()) {
      await signOut(auth);
      window.location.href = "index.html";
      return;
    }
    onReady(user, snap.data());
  });
}

export function showToast(message, type = "info") {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.appendChild(container);
  }
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

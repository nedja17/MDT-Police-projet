// Authentification, Création de comptes par l'Admin & Synchronisation Temps Réel
import { auth, db, getSecondaryAuth } from "../config/firebase.js";
import {
  LSPD_RANKS,
  DEFAULT_PERMISSIONS,
  DEFAULT_ROLES,
  DEFAULT_CHANNELS,
  DEFAULT_MANUAL_SECTIONS,
  DEFAULT_PATROL_TYPES
} from "../config/ranks.js";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  updatePassword
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export function normalizeIdentifier(identifier) {
  const clean = identifier.trim().toLowerCase();
  if (clean.includes("@")) return clean;
  return `${clean.replace(/[^a-z0-9._-]/g, "")}@lspd.mdt`;
}

export async function loginOfficer(identifier, password) {
  const email = normalizeIdentifier(identifier);
  const cred = await signInWithEmailAndPassword(auth, email, password);
  const snap = await getDoc(doc(db, "officers", cred.user.uid));

  if (!snap.exists()) {
    await signOut(auth);
    throw new Error("Ce compte n'a pas de fiche officier active dans le MDT.");
  }
  if (snap.data().suspended) {
    await signOut(auth);
    throw new Error("Votre accès au MDT a été suspendu par la Direction.");
  }

  await updateDoc(doc(db, "officers", cred.user.uid), {
    lastSeen: serverTimestamp()
  }).catch(() => {});

  return cred.user;
}

export async function registerOfficer({ badgeNumber, firstName, lastName, callsign, password }) {
  const cleanBadge = badgeNumber.trim();
  const email = normalizeIdentifier(cleanBadge);

  const existingSnap = await getDocs(query(collection(db, "officers"), limit(1)));
  const isFirst = existingSnap.empty;

  const cred = await createUserWithEmailAndPassword(auth, email, password);

  const profile = {
    uid: cred.user.uid,
    badgeNumber: cleanBadge,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    callsign: (callsign || `1-A-${cleanBadge}`).trim().toUpperCase(),
    department: "LSPD",
    rankId: isFirst ? "chief" : "rookie",
    roles: [],
    certifications: isFirst ? ["ppa", "cevital", "shotgun", "mp5", "m4"] : ["ppa"],
    isAdmin: isFirst,
    hiddenFromDispatch: isFirst,
    suspended: false,
    status: "10-7",
    createdAt: serverTimestamp(),
    lastSeen: serverTimestamp()
  };

  await setDoc(doc(db, "officers", cred.user.uid), profile);

  if (isFirst) {
    await seedDefaultMdtData();
  }

  return { user: cred.user, profile, isFirst };
}

/**
 * Permet au Chief / Super-Admin de créer un compte officier sans être déconnecté
 */
export async function createOfficerAsAdmin({
  badgeNumber, firstName, lastName, callsign, password,
  rankId = "rookie", department = "LSPD", roles = [], certifications = ["ppa"],
  isAdmin = false, hiddenFromDispatch = false
}) {
  const cleanBadge = badgeNumber.trim();
  const email = normalizeIdentifier(cleanBadge);
  const secAuth = getSecondaryAuth();

  const cred = await createUserWithEmailAndPassword(secAuth, email, password);
  const uid = cred.user.uid;

  const profile = {
    uid,
    badgeNumber: cleanBadge,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    callsign: (callsign || `1-A-${cleanBadge}`).trim().toUpperCase(),
    department,
    rankId,
    roles,
    certifications,
    isAdmin,
    hiddenFromDispatch,
    suspended: false,
    status: "10-7",
    createdAt: serverTimestamp(),
    lastSeen: serverTimestamp()
  };

  await setDoc(doc(db, "officers", uid), profile);
  await signOut(secAuth);
  return profile;
}

/**
 * Initialise les permissions, rôles, salons par grade et manuel LSPD dans Firestore
 */
export async function seedDefaultMdtData() {
  await setDoc(doc(db, "settings", "permissions"), {
    matrix: DEFAULT_PERMISSIONS,
    roles: DEFAULT_ROLES,
    ranks: LSPD_RANKS,
    patrolTypes: DEFAULT_PATROL_TYPES,
    updatedAt: serverTimestamp()
  }, { merge: true });

  for (const ch of DEFAULT_CHANNELS) {
    await setDoc(doc(db, "channels", ch.id), {
      ...ch,
      createdAt: serverTimestamp()
    }, { merge: true });
  }

  for (const sec of DEFAULT_MANUAL_SECTIONS) {
    await setDoc(doc(db, "manual", sec.id), {
      ...sec,
      updatedAt: serverTimestamp()
    }, { merge: true });
  }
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

/**
 * Écoute en temps réel : Auth + Profil Officier + Matrice Permissions & Rôles
 */
export function requireAuthLive(onUpdate) {
  let unsubProfile = null;
  let unsubPerms = null;

  onAuthStateChanged(auth, (user) => {
    if (unsubProfile) unsubProfile();
    if (unsubPerms) unsubPerms();

    if (!user) {
      window.location.href = "index.html";
      return;
    }

    let currentProfile = null;
    let currentMatrix = DEFAULT_PERMISSIONS;
    let currentRoles = DEFAULT_ROLES;
    let currentRanks = LSPD_RANKS;
    let currentPatrolTypes = DEFAULT_PATROL_TYPES;

    const emit = () => {
      if (currentProfile) {
        onUpdate(user, currentProfile, currentMatrix, currentRoles, currentRanks, currentPatrolTypes);
      }
    };

    unsubProfile = onSnapshot(doc(db, "officers", user.uid), async (snap) => {
      if (!snap.exists() || snap.data().suspended) {
        await signOut(auth);
        window.location.href = "index.html";
        return;
      }
      currentProfile = snap.data();
      emit();
    });

    unsubPerms = onSnapshot(doc(db, "settings", "permissions"), (snap) => {
      if (snap.exists()) {
        const d = snap.data();
        currentMatrix = d.matrix || DEFAULT_PERMISSIONS;
        currentRoles = d.roles || DEFAULT_ROLES;
        currentRanks = Array.isArray(d.ranks) && d.ranks.length ? d.ranks : LSPD_RANKS;
        currentPatrolTypes = Array.isArray(d.patrolTypes) && d.patrolTypes.length ? d.patrolTypes : DEFAULT_PATROL_TYPES;
      } else {
        currentMatrix = DEFAULT_PERMISSIONS;
        currentRoles = DEFAULT_ROLES;
        currentRanks = LSPD_RANKS;
        currentPatrolTypes = DEFAULT_PATROL_TYPES;
      }
      emit();
    });
  });
}

export async function changeOwnPassword(newPassword) {
  if (!auth.currentUser) throw new Error("Non connecté");
  await updatePassword(auth.currentUser, newPassword);
}

/**
 * Permet au Super-Admin de créer un compte Procureur / Juge / DOJ (sans matricule ni grade LSPD)
 */
export async function createDojAccountAsAdmin({
  loginId, firstName, lastName, dojTitle = "Procureur", password
}) {
  const cleanLogin = loginId.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
  const email = normalizeIdentifier(cleanLogin);
  const secAuth = getSecondaryAuth();

  const cred = await createUserWithEmailAndPassword(secAuth, email, password);
  const uid = cred.user.uid;

  const profile = {
    uid,
    badgeNumber: cleanLogin,
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    callsign: "DOJ",
    department: "DOJ",
    rankId: "officer_1",
    dojTitle: dojTitle.trim() || "Procureur",
    roles: ["doj"],
    certifications: [],
    isAdmin: false,
    hiddenFromDispatch: true,
    suspended: false,
    status: "10-10",
    createdAt: serverTimestamp(),
    lastSeen: serverTimestamp()
  };

  await setDoc(doc(db, "officers", uid), profile);
  await signOut(secAuth);
  return profile;
}

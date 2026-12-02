// Configuration Firebase - MDT Police Projet (Session isolée par onglet pour multi-comptes)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, setPersistence, browserSessionPersistence } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyD5I3jzYWBU9rPt_14q_CDm7WtT3abK6Gc",
  authDomain: "mdt-police-projet.firebaseapp.com",
  projectId: "mdt-police-projet",
  storageBucket: "mdt-police-projet.firebasestorage.app",
  messagingSenderId: "95326110978",
  appId: "1:95326110978:web:72cc96ceab30b83adb2e1b",
  measurementId: "G-J0DQ6CJKW1"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Persistance par onglet : permet d'ouvrir 1 onglet Admin, 1 onglet DOJ, 1 onglet Officier en même temps
setPersistence(auth, browserSessionPersistence).catch(() => {});

// Instance secondaire utilisée par le Super-Admin pour créer des comptes sans être déconnecté
let secondaryApp = null;
export function getSecondaryAuth() {
  if (!secondaryApp) {
    secondaryApp = initializeApp(firebaseConfig, "AdminUserCreator");
  }
  return getAuth(secondaryApp);
}

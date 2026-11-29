// Hiérarchie LSPD, Rôles Spéciaux, Permissions, Code Pénal & Manuel par défaut

export const DEPARTMENTS = {
  LSPD: {
    id: "LSPD",
    name: "Los Santos Police Department",
    shortName: "LSPD",
    motto: "To Protect and to Serve",
    themeFile: "css/theme-lspd.css"
  },
  LSSD: {
    id: "LSSD",
    name: "Los Santos Sheriff's Department",
    shortName: "LSSD",
    motto: "A Tradition of Service",
    themeFile: "css/theme-sheriff.css"
  }
};

export const LSPD_RANKS = [
  { id: "rookie",       label: "Rookie / Cadet",       level: 1,  badge: "RKE"    },
  { id: "officer_1",    label: "Police Officer I",     level: 2,  badge: "PO-I"   },
  { id: "officer_2",    label: "Police Officer II",    level: 3,  badge: "PO-II"  },
  { id: "officer_3",    label: "Police Officer III",   level: 4,  badge: "PO-III" },
  { id: "slo",          label: "Senior Lead Officer",  level: 5,  badge: "SLO"    },
  { id: "sergeant",     label: "Sergeant",             level: 6,  badge: "SGT"    },
  { id: "lieutenant",   label: "Lieutenant",           level: 7,  badge: "LT"     },
  { id: "captain",      label: "Captain",              level: 8,  badge: "CPT"    },
  { id: "deputy_chief", label: "Deputy Chief",         level: 9,  badge: "DC"     },
  { id: "chief",        label: "Chief of Police",      level: 10, badge: "COP"    }
];

// Rôles / Divisions attribuables par le Chief / Super-Admin
export const DEFAULT_ROLES = [
  { id: "swat",      label: "SWAT / Metro",        color: "#ef4444", bonusTabs: ["registry", "reports"], bonusActions: ["warrants"] },
  { id: "detective", label: "Detective / Enquêtes",color: "#f59e0b", bonusTabs: ["citizens", "registry", "reports"], bonusActions: ["warrants"] },
  { id: "fto",       label: "FTO / Formateur",     color: "#10b981", bonusTabs: ["manual", "reports"], bonusActions: ["editManual"] },
  { id: "traffic",   label: "Traffic / Moto",      color: "#38bdf8", bonusTabs: ["registry"], bonusActions: [] },
  { id: "k9",        label: "Unité K9",            color: "#a855f7", bonusTabs: [], bonusActions: [] },
  { id: "ia",        label: "Internal Affairs",    color: "#ec4899", bonusTabs: ["reports", "citizens"], bonusActions: ["deleteRecords"] }
];

export const MDT_TABS = [
  { id: "dashboard", label: "Tableau de bord" },
  { id: "dispatch",  label: "Dispatch & 911" },
  { id: "comms",     label: "Salons Internes" },
  { id: "intranet",  label: "Intranet Privé (1-à-1)" },
  { id: "evidence",  label: "Dossiers Preuves" },
  { id: "citizens",  label: "Citoyens & Casier" },
  { id: "registry",  label: "Armes & Véhicules" },
  { id: "reports",   label: "Rapports & Code Pénal" },
  { id: "manual",    label: "Manuel LSPD" }
];

export const MDT_ACTIONS = [
  { id: "warrants",      label: "Mandats / BOLO" },
  { id: "deleteRecords", label: "Supprimer Dossiers" },
  { id: "editManual",    label: "Éditer le Manuel" },
  { id: "manageChannels",label: "Gérer Salons" }
];

export const DEFAULT_PERMISSIONS = {
  rookie: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: false, reports: false, manual: true },
    actions: { warrants: false, deleteRecords: false, editManual: false, manageChannels: false }
  },
  officer_1: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: false, deleteRecords: false, editManual: false, manageChannels: false }
  },
  officer_2: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: true, deleteRecords: false, editManual: false, manageChannels: false }
  },
  officer_3: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: true, deleteRecords: false, editManual: false, manageChannels: false }
  },
  slo: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: true, deleteRecords: false, editManual: false, manageChannels: false }
  },
  sergeant: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: false }
  },
  lieutenant: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: true }
  },
  captain: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: true }
  },
  deputy_chief: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: true }
  },
  chief: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, citizens: true, registry: true, reports: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: true }
  }
};

export const RADIO_STATUSES = [
  { code: "10-8",  label: "10-8 | En patrouille",     color: "green" },
  { code: "10-6",  label: "10-6 | Occupé / Inter",    color: "amber" },
  { code: "10-15", label: "10-15 | Transport suspect",color: "blue"  },
  { code: "10-7",  label: "10-7 | Hors service",      color: "gray"  },
  { code: "10-99", label: "10-99 | URGENCE AGENT",    color: "red"   }
];

export const PENAL_CODE = [
  { code: "PC-101", title: "Excès de vitesse (> 30 km/h)",          category: "Route",      fine: 750,   jail: 0  },
  { code: "PC-102", title: "Conduite dangereuse / Mise en danger",  category: "Route",      fine: 1500,  jail: 5  },
  { code: "PC-103", title: "Délit de fuite / Refus d'obtempérer",   category: "Route",      fine: 3500,  jail: 15 },
  { code: "PC-104", title: "Conduite sans permis",                  category: "Route",      fine: 1200,  jail: 5  },
  { code: "PC-201", title: "Outrage à agent / Menaces",             category: "Délit",      fine: 1800,  jail: 10 },
  { code: "PC-202", title: "Vol de véhicule (GTA)",                 category: "Délit",      fine: 4000,  jail: 20 },
  { code: "PC-203", title: "Possession de stupéfiants",             category: "Délit",      fine: 2500,  jail: 15 },
  { code: "PC-204", title: "Trafic / Vente de stupéfiants",         category: "Crime",      fine: 8000,  jail: 35 },
  { code: "PC-301", title: "Port d'arme illégal (Catégorie 1)",     category: "Armes",      fine: 5000,  jail: 20 },
  { code: "PC-302", title: "Port d'arme lourde / automatique",      category: "Armes",      fine: 12000, jail: 45 },
  { code: "PC-401", title: "Braquage de supérette",                 category: "Crime",      fine: 7500,  jail: 30 },
  { code: "PC-402", title: "Braquage de banque / Bijouterie",       category: "Crime",      fine: 20000, jail: 60 },
  { code: "PC-403", title: "Prise d'otage / Séquestration",         category: "Crime",      fine: 15000, jail: 50 },
  { code: "PC-501", title: "Tentative de meurtre sur civil",        category: "Crime",      fine: 15000, jail: 50 },
  { code: "PC-502", title: "Tentative de meurtre sur agent LSPD",   category: "Crime",      fine: 25000, jail: 75 },
  { code: "PC-503", title: "Homicide volontaire",                   category: "Crime",      fine: 35000, jail: 90 }
];

export const DEFAULT_CHANNELS = [
  { id: "general-lspd",    name: "général-lspd",       desc: "Informations générales du commissariat",    minLevel: 1,  requiredRole: "" },
  { id: "patrouille-ops",  name: "patrouille-ops",     desc: "Consignes de patrouille (Officer I+)",      minLevel: 2,  requiredRole: "" },
  { id: "enquetes-cid",    name: "enquêtes-detective", desc: "Dossiers confidentiels (Detective ou SGT+)",minLevel: 6,  requiredRole: "detective" },
  { id: "swat-tactical",   name: "swat-tactique",      desc: "Opérations spéciales (SWAT ou LT+)",        minLevel: 7,  requiredRole: "swat" },
  { id: "sergeant-plus",   name: "sergeant-et-plus",   desc: "Coordination superviseurs (Sergeant+)",     minLevel: 6,  requiredRole: "" },
  { id: "command-staff",   name: "command-staff",      desc: "Haut Commandement (Lieutenant+)",           minLevel: 7,  requiredRole: "" },
  { id: "direction-chief", name: "direction-chief",    desc: "Direction LSPD (Deputy Chief & Chief)",     minLevel: 9,  requiredRole: "" }
];

export const DEFAULT_MANUAL_SECTIONS = [
  {
    id: "codes-radio",
    order: 1,
    title: "1. Codes Radio (10-Codes) & Codes de Réponse",
    category: "Communications",
    content: `=== 10-CODES ESSENTIELS ===
10-4  : Bien reçu / Affirmatif
10-6  : Occupé / Indisponible
10-7  : Fin de service / Hors service
10-8  : En service / Disponible en patrouille
10-10 : Fin d'intervention
10-15 : Suspect en garde à vue / Transport au poste
10-20 : Position actuelle
10-32 : Demande de renforts
10-50 : Accident de la circulation
10-70 : Course-poursuite en cours
10-99 : URGENCE ABSOLUE — Agent en danger / À terre

=== CODES DE RÉPONSE ===
Code 1 : Intervention calme (pas de gyrophare, pas de sirène)
Code 2 : Intervention urgente (gyrophares uniquement, sirène aux carrefours)
Code 3 : Urgence vitale (gyrophares + sirènes en continu)
Code 4 : Situation sous contrôle, plus besoin de renforts`
  },
  {
    id: "droits-miranda",
    order: 2,
    title: "2. Droits Miranda & Procédure d'Arrestation",
    category: "Procédures",
    content: `=== DROITS MIRANDA (OBLIGATOIRES AVANT TOUT INTERROGATOIRE) ===
« Vous avez le droit de garder le silence. Tout ce que vous direz pourra être et sera retenu contre vous devant une cour de justice. Vous avez le droit à un avocat. Si vous n'avez pas les moyens d'en engager un, un avocat vous sera commis d'office. Avez-vous bien compris vos droits ? »

=== ÉTAPES D'ARRESTATION ===
1. Sécuriser la zone et menotter le suspect.
2. Effectuer une palpation de sécurité (saisir armes et objets dangereux).
3. Énoncer clairement les Droits Miranda.
4. Vérifier l'identité dans le MDT (Citoyens & Casier + Mandats).
5. Transporter en 10-15 au commissariat de Mission Row.
6. Rédiger le rapport d'intervention complet dans le MDT avec le calculateur du Code Pénal.`
  },
  {
    id: "traffic-stop",
    order: 3,
    title: "3. Contrôle Routier (Traffic Stop)",
    category: "Terrain",
    content: `1. Activer les gyrophares et signaler le contrôle à la radio (10-20, plaque, modèle, couleur, nombre d'occupants).
2. Positionner le véhicule de patrouille en décalé vers la gauche pour créer un couloir de sécurité.
3. Demander au conducteur de couper le moteur et de garder les mains sur le volant.
4. Vérifier la plaque dans le MDT (Registre Armes & Véhicules) avant de quitter la voiture.
5. Se présenter poliment (Grade, Nom, LSPD), indiquer le motif du contrôle et demander permis + papiers du véhicule.`
  },
  {
    id: "use-of-force",
    order: 4,
    title: "4. Échelle de la Force (Use of Force)",
    category: "Règlement",
    content: `Niveau 1 : Présence policière et tenue réglementaire.
Niveau 2 : Commandes verbales claires et fermes.
Niveau 3 : Contrôle physique à mains nues (immobilisation).
Niveau 4 : Armes intermédiaires (Matraque, Gaz lacrymogène, Taser X26).
Niveau 5 : Force létale (Arme à feu) — UNIQUEMENT en cas de menace imminente de mort ou de blessure grave envers un civil ou un officier.`
  }
];

export function getRankById(rankId) {
  return LSPD_RANKS.find((r) => r.id === rankId) || LSPD_RANKS[0];
}

export function getRankLevel(officerProfile) {
  if (!officerProfile) return 0;
  return getRankById(officerProfile.rankId).level;
}

// Seul le plus haut grade (Chief of Police) ou un compte Super-Admin a accès au Panneau Direction/Admin
export function isHighAdmin(officerProfile) {
  return Boolean(officerProfile?.isAdmin === true || officerProfile?.rankId === "chief");
}

export function officerHasRole(officerProfile, roleId) {
  if (!officerProfile || !roleId) return false;
  return Array.isArray(officerProfile.roles) && officerProfile.roles.includes(roleId);
}

export function canAccessTab(officerProfile, tabId, permMatrix, rolesList) {
  if (!officerProfile) return false;
  if (isHighAdmin(officerProfile)) return true;
  if (tabId === "admin") return false;
  if (tabId === "dashboard") return true;

  const matrix = permMatrix || DEFAULT_PERMISSIONS;
  const rankPerms = matrix[officerProfile.rankId] || DEFAULT_PERMISSIONS[officerProfile.rankId];
  if (rankPerms?.tabs?.[tabId]) return true;

  // Vérifier si un de ses rôles spéciaux débloque cet onglet
  const allRoles = rolesList || DEFAULT_ROLES;
  const myRoles = Array.isArray(officerProfile.roles) ? officerProfile.roles : [];
  return myRoles.some((rId) => {
    const roleObj = allRoles.find((r) => r.id === rId);
    return roleObj?.bonusTabs?.includes(tabId);
  });
}

export function hasActionPermission(officerProfile, actionKey, permMatrix, rolesList) {
  if (!officerProfile) return false;
  if (isHighAdmin(officerProfile)) return true;

  const matrix = permMatrix || DEFAULT_PERMISSIONS;
  const rankPerms = matrix[officerProfile.rankId] || DEFAULT_PERMISSIONS[officerProfile.rankId];
  if (rankPerms?.actions?.[actionKey]) return true;

  const allRoles = rolesList || DEFAULT_ROLES;
  const myRoles = Array.isArray(officerProfile.roles) ? officerProfile.roles : [];
  return myRoles.some((rId) => {
    const roleObj = allRoles.find((r) => r.id === rId);
    return roleObj?.bonusActions?.includes(actionKey);
  });
}

export function canAccessChannel(officerProfile, channel) {
  if (!officerProfile || !channel) return false;
  if (isHighAdmin(officerProfile)) return true;

  const level = getRankLevel(officerProfile);
  if (channel.requiredRole && officerHasRole(officerProfile, channel.requiredRole)) {
    return true;
  }
  return level >= (channel.minLevel || 1);
}

// Hiérarchie LSPD, Rôles Spéciaux, Permissions, Code Pénal & Manuel par défaut

export const DEPARTMENTS = {
  LSPD: {
    id: "LSPD",
    name: "Los Santos Police Department",
    shortName: "LSPD",
    motto: "To Protect and to Serve",
    themeFile: "css/theme-lspd.css"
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

// Certifications / Formations validées par officier
export const CERTIFICATIONS = [
  { id: "ppa",         label: "PPA",          color: "#38bdf8" },
  { id: "cevital",     label: "CEVITAL",      color: "#10b981" },
  { id: "shotgun",     label: "Fusil Pompe",  color: "#f59e0b" },
  { id: "mp5",         label: "MP5",          color: "#fb923c" },
  { id: "m4",          label: "M4A1",         color: "#ef4444" },
  { id: "interceptor", label: "Interceptor",  color: "#a855f7" },
  { id: "medic",       label: "Médic Combat", color: "#ec4899" },
  { id: "air1",        label: "Pilote Air-1", color: "#06b6d4" }
];

export const LSSD_RANKS = [
  { id: "rookie",       label: "Cadet Sheriff",    level: 1,  badge: "CDT"   },
  { id: "officer_1",    label: "Deputy I",         level: 2,  badge: "DEP-I" },
  { id: "officer_2",    label: "Deputy II",        level: 3,  badge: "DEP-II"},
  { id: "officer_3",    label: "Senior Deputy",    level: 4,  badge: "S-DEP" },
  { id: "slo",          label: "Corporal",         level: 5,  badge: "CPL"   },
  { id: "sergeant",     label: "Sergeant LSSD",    level: 6,  badge: "SGT"   },
  { id: "lieutenant",   label: "Lieutenant LSSD",  level: 7,  badge: "LT"    },
  { id: "captain",      label: "Captain LSSD",     level: 8,  badge: "CPT"   },
  { id: "deputy_chief", label: "Undersheriff",     level: 9,  badge: "U-SHF" },
  { id: "chief",        label: "Sheriff",          level: 10, badge: "SHF"   }
];

// Rôles / Divisions attribuables par le Chief / Super-Admin
export const DEFAULT_ROLES = [
  { id: "swat",      label: "SWAT / Metro",        color: "#ef4444", bonusTabs: ["registry", "reports"], bonusActions: ["warrants"] },
  { id: "detective", label: "Detective / Enquêtes",color: "#f59e0b", bonusTabs: ["citizens", "registry", "reports", "gangs"], bonusActions: ["warrants"] },
  { id: "fto",       label: "FTO / Formateur",     color: "#10b981", bonusTabs: ["manual", "reports"], bonusActions: ["editManual"] },
  { id: "traffic",   label: "Traffic / Moto",      color: "#38bdf8", bonusTabs: ["registry"], bonusActions: [] },
  { id: "k9",        label: "Unité K9",            color: "#a855f7", bonusTabs: [], bonusActions: [] },
  { id: "doa",       label: "DOA / Stupéfiants",   color: "#22c55e", bonusTabs: ["map", "seizures", "evidence", "gangs"], bonusActions: ["warrants"] },
  { id: "ia",        label: "Internal Affairs",    color: "#ec4899", bonusTabs: ["reports", "citizens"], bonusActions: ["deleteRecords"] }
];

export const MDT_TABS = [
  { id: "dashboard", label: "Tableau de bord" },
  { id: "dispatch",  label: "Planning Dispatch" },
  { id: "map",       label: "Carte de la Ville" },
  { id: "comms",     label: "Salons Internes" },
  { id: "intranet",  label: "Messagerie Privée" },
  { id: "evidence",  label: "Dossiers Preuves" },
  { id: "complaints",label: "Plaintes & Mains Courantes" },
  { id: "seizures",  label: "Scellés & Saisies" },
  { id: "gangs",     label: "Dossiers Gangs" },
  { id: "citizens",  label: "Citoyens & Casier" },
  { id: "registry",  label: "Armes & Véhicules" },
  { id: "reports",   label: "Rapports & Code Pénal" },
  { id: "justice",   label: "Justice / Procureur (DOJ)" },
  { id: "ppa",       label: "Demandes PPA Civil" },
  { id: "stats",     label: "Statistiques Direction" },
  { id: "recruitment",label: "Recrutement & Académie" },
  { id: "discipline",label: "Blâmes & RH" },
  { id: "absences",  label: "Absences / LOA" },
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
    tabs:    { dashboard: true, dispatch: false, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: false, citizens: true, registry: false, reports: false, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: false, deleteRecords: false, editManual: false, manageChannels: false }
  },
  officer_1: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: false, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: false, deleteRecords: false, editManual: false, manageChannels: false }
  },
  officer_2: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: false, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: true, deleteRecords: false, editManual: false, manageChannels: false }
  },
  officer_3: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: false, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: true, deleteRecords: false, editManual: false, manageChannels: false }
  },
  slo: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: false, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: true, deleteRecords: false, editManual: false, manageChannels: false }
  },
  sergeant: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: true, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: false }
  },
  lieutenant: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: true, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: true }
  },
  captain: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: true, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: true }
  },
  deputy_chief: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: true, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: true }
  },
  chief: {
    tabs:    { dashboard: true, dispatch: true, comms: true, intranet: true, evidence: true, complaints: true, seizures: true, gangs: true, citizens: true, registry: true, reports: true, map: true, justice: true, ppa: true, stats: true, recruitment: true, discipline: true, absences: true, manual: true },
    actions: { warrants: true, deleteRecords: true, editManual: true, manageChannels: true }
  }
};

export const RADIO_STATUSES = [
  { code: "10-8",    label: "10-8 | En patrouille",       color: "green" },
  { code: "10-6",    label: "10-6 | Occupé / Inter",      color: "amber" },
  { code: "10-15",   label: "10-15 | Transport suspect",  color: "blue"  },
  { code: "10-10",   label: "10-10 | Fin de service",     color: "gray"  },
  { code: "Code 99", label: "Code 99 | Officier à terre", color: "red"   }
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
  { id: "doa-stups",       name: "doa-stupéfiants",    desc: "Enquêtes DOA & trafic de stupéfiants (DOA ou SGT+)", minLevel: 6, requiredRole: "doa" },
  { id: "justice-doj",     name: "justice-procureur",  desc: "Liaison LSPD / Procureur DOJ (DOJ ou LT+)", minLevel: 7, requiredRole: "doj" },
  { id: "sergeant-plus",   name: "sergeant-et-plus",   desc: "Coordination superviseurs (Sergeant+)",     minLevel: 6,  requiredRole: "" },
  { id: "command-staff",   name: "command-staff",      desc: "Haut Commandement (Lieutenant+)",           minLevel: 7,  requiredRole: "" },
  { id: "direction-chief", name: "direction-chief",    desc: "Direction LSPD/LSSD (Deputy Chief & Chief)",minLevel: 9,  requiredRole: "" }
];

export const DEFAULT_MANUAL_SECTIONS = [
  {
    id: "codes-radio",
    order: 1,
    title: "1. Codes Radio, Codes 10 & Codes de Situation (LSPD / BCSO)",
    category: "Communications",
    content: `=== CODES D'INTERVENTION (DISPATCH) ===
10-31 : Tirs d'arme à feu / Coup de feu
10-37 : Cambriolage
10-38 : Contrôle routier / Traffic stop
10-40 : Braquage de supérette
10-50 : Accident
10-56 : Refus d'obtempérer
10-57 : Délit de fuite
10-59 : Vol de véhicule
10-60 : Vente de drogue
10-61 : Braquage d'ATM
10-62 : Vol de véhicule à main armée
10-82 : Vol de sac à main
10-91 : Braquage de banque (Fleeca)
10-92 : Braquage de bijouterie

=== ALERTES SPÉCIALES ===
• Bracelet Électronique
• Braquage Armurerie
• Braquage de Galerie d'Art
• Fourgon Blindé
• Go-Fast

=== CODES RADIO & STATUTS ===
10-4  : Message reçu (copy)
10-6  : Occupé / Indisponible
10-8  : Prise de service / En patrouille
10-10 : Fin de service / Hors service
10-15 : Suspect arrêté, transport du suspect
10-20 : Position actuelle (localisation)
10-27 : Sujet recherché (mandat)
ETA   : Estimation du temps d'arrivée

=== CODES DE SITUATION & RENFORTS ===
Code 2      : Demande de renfort légère (position)
Code 3      : Demande de renfort urgente
Code 4      : Situation stable, situation réglée
Code 4 Adam : Suspect toujours en fuite, en recherche
Code 5      : En surveillance dans une zone (préciser le lieu)
Code 6      : Arrivé sur les lieux
Code 99     : Officier à terre, toutes les unités demandées`
  },
  {
    id: "droits-miranda",
    order: 2,
    title: "2. Droits Miranda & Procédure d'Arrestation",
    category: "Procédures",
    content: `=== DROITS MIRANDA (VERSION RP FIVEM — À LIRE OBLIGATOIREMENT) ===
« Monsieur / Madame, vous êtes en état d'arrestation. Vous avez le droit de garder le silence. Tout ce que vous direz pourra être et sera retenu contre vous devant une cour de justice. Vous avez le droit à un avocat. Si vous n'avez pas les moyens d'en engager un, un avocat vous sera commis d'office. Vous avez également le droit à des soins médicaux ainsi qu'à de la nourriture et de l'eau si vous en avez besoin. Avez-vous bien compris vos droits ? »

⚠️ IMPORTANT : Si le suspect répond « Non » ou ne répond pas, relire les droits une deuxième fois (maximum 3 fois). Sans lecture des droits Miranda, la procédure peut être annulée par un avocat / juge.

=== DÉROULEMENT D'UNE ARRESTATION ===
1. Menotter le suspect et sécuriser le périmètre.
2. Effectuer une palpation de sécurité (saisir armes, couteaux, moyens de communication).
3. Lire clairement les Droits Miranda.
4. Contrôler l'identité et vérifier le casier / les mandats dans le MDT.
5. Annoncer le 10-15 à la radio et conduire le suspect en cellule (Mission Row).
6. Rédiger le rapport d'intervention dans le MDT avec le calculateur du Code Pénal et saisir les preuves.`
  },
  {
    id: "regle-cevital",
    order: 3,
    title: "3. Sécurité & Maniement des Armes — La Règle du CEVITAL",
    category: "Armement",
    content: `=== LES 7 ÉTAPES DU CEVITAL (PROCÉDURE DE TIR OBLIGATOIRE) ===

• C – Certitude d’identification :
  Être certain de l'objectif, de sa nature et de sa distance (règle de sécurité).

• E – Élévation de l’arme :
  Monter l'arme à deux mains rapidement jusqu'à la hauteur des yeux.

• V – Visée :
  Aligner les organes de visée (ou l'optique) sur la cible.

• I – Index sur la détente :
  Placer l'index sur la queue de détente et rattraper le jeu progressivement.

• T – Tir :
  Déclencher le coup en maintenant une action fluide sur la détente.

• A – Analyse :
  Analyser le résultat du tir, l'état de l'adversaire et contrôler l'arme.

• L – Latéralité :
  Regarder autour de soi pour vérifier l'environnement et la position des équipiers.`
  },
  {
    id: "traffic-stop",
    order: 4,
    title: "4. Contrôle Routier (10-38) & Felony Stop",
    category: "Terrain",
    content: `=== CONTRÔLE ROUTIER CLASSIQUE (10-38) ===
1. Allumer les gyrophares et annoncer le 10-38 à la radio : 10-20 (lieu), plaque (10-28), modèle, couleur et nombre d'occupants.
2. Garer le véhicule de patrouille légèrement en décalé vers la gauche pour créer un couloir de sécurité.
3. Demander au conducteur de couper le moteur et de laisser les mains visibles sur le volant.
4. Vérifier la plaque dans le MDT (Registre Armes & Véhicules) avant de sortir.
5. Se présenter (Grade, Nom, LSPD), annoncer le motif du contrôle et demander permis + papiers.

=== FELONY STOP (CONTRÔLE À HAUT RISQUE / VÉHICULE VOLÉ OU ARMÉ) ===
1. Ne JAMAIS s'approcher du véhicule seul : demander au moins 2 unités en renfort (10-32).
2. Rester à couvert derrière les portières du véhicule de patrouille, armes pointées.
3. Au mégaphone : demander au conducteur de couper le moteur, jeter les clés par la fenêtre, sortir les mains en l'air et reculer lentement vers la voix des officiers.
4. Menotter les occupants un par un avant de sécuriser le véhicule.`
  },
  {
    id: "use-of-force",
    order: 5,
    title: "5. Échelle de la Force (Use of Force)",
    category: "Règlement",
    content: `Tout officier doit adapter sa réponse de manière proportionnelle à la menace :

Niveau 1 — Présence policière : Tenue réglementaire, véhicule sérigraphié, posture professionnelle.
Niveau 2 — Commandes verbales : Sommations claires, fermes et audibles.
Niveau 3 — Contrôle physique : Immobilisation à mains nues, clés de bras, menottage.
Niveau 4 — Force intermédiaire : Matraque, gaz lacrymogène, Taser X26 (individu non coopératif ou dangereux sans arme létale).
Niveau 5 — Force létale (Arme à feu) : UNIQUEMENT en cas de légitime défense face à une menace imminente de mort ou de blessure grave envers un civil ou un officier (appliquer strictement le CEVITAL).`
  }
];

export function getRankById(rankId, ranksList = null) {
  const list = Array.isArray(ranksList) && ranksList.length ? ranksList : LSPD_RANKS;
  return list.find((r) => r.id === rankId) || list[0];
}

export function getRankLevel(officerProfile, ranksList = null) {
  if (!officerProfile) return 0;
  return getRankById(officerProfile.rankId, ranksList).level;
}

export function isHighAdmin(officerProfile) {
  return Boolean(officerProfile?.isAdmin === true || officerProfile?.rankId === "chief");
}

export function officerHasRole(officerProfile, roleId) {
  if (!officerProfile || !roleId) return false;
  return Array.isArray(officerProfile.roles) && officerProfile.roles.includes(roleId);
}

export function canAccessTab(officerProfile, tabId, permMatrix, rolesList, ranksList = null) {
  if (!officerProfile) return false;
  if (isHighAdmin(officerProfile)) return true;
  if (tabId === "admin") return false;
  if (tabId === "dashboard") return true;

  // Règle stricte : Planning Dispatch visible uniquement pour Officer I+ (niveau >= 2)
  if (tabId === "dispatch" && getRankLevel(officerProfile, ranksList) < 2) {
    return false;
  }

  const matrix = permMatrix || DEFAULT_PERMISSIONS;
  const rankPerms = matrix[officerProfile.rankId] || DEFAULT_PERMISSIONS[officerProfile.rankId] || DEFAULT_PERMISSIONS.officer_1;
  if (rankPerms?.tabs?.[tabId]) return true;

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
  const rankPerms = matrix[officerProfile.rankId] || DEFAULT_PERMISSIONS[officerProfile.rankId] || DEFAULT_PERMISSIONS.officer_1;
  if (rankPerms?.actions?.[actionKey]) return true;

  const allRoles = rolesList || DEFAULT_ROLES;
  const myRoles = Array.isArray(officerProfile.roles) ? officerProfile.roles : [];
  return myRoles.some((rId) => {
    const roleObj = allRoles.find((r) => r.id === rId);
    return roleObj?.bonusActions?.includes(actionKey);
  });
}

export function canAccessChannel(officerProfile, channel, ranksList = null) {
  if (!officerProfile || !channel) return false;
  if (isHighAdmin(officerProfile)) return true;

  const level = getRankLevel(officerProfile, ranksList);
  if (channel.requiredRole && officerHasRole(officerProfile, channel.requiredRole)) {
    return true;
  }
  return level >= (channel.minLevel || 1);
}


// Types de patrouilles par défaut (éditables depuis le Panneau Direction / Admin)
export const DEFAULT_PATROL_TYPES = [
  { code: "PAPA",    label: "Patrouille",        multiVehicle: false },
  { code: "ADAM",    label: "Binôme",            multiVehicle: false },
  { code: "LINCOLN", label: "Solo",              multiVehicle: false },
  { code: "MARY",    label: "Moto (Multi-motos)",multiVehicle: true  },
  { code: "DAVID",   label: "SWAT",              multiVehicle: false },
  { code: "AIR",     label: "Hélico",            multiVehicle: false },
  { code: "KING",    label: "K9",                multiVehicle: false }
];

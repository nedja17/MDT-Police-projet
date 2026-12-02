// Peuplement complet réaliste du MDT LSPD (40 policiers, 200 citoyens, 40 casiers, 60 armes, 100 véhicules, preuves, discussions & dispatch)
import { db } from "../config/firebase.js";
import { LSPD_RANKS, PENAL_CODE } from "../config/ranks.js";
import {
  doc,
  writeBatch,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const FIRST_NAMES = [
  "Marcus","Elena","Lucas","Noah","Chloe","Ethan","Maya","Liam","Sofia","Daniel",
  "Claire","Mason","Lina","Victor","Sarah","Owen","Nora","Julian","Camille","Ryan",
  "Emma","Nathan","Jade","Aaron","Eva","Caleb","Mila","Dylan","Zoe","Leo",
  "Gabriel","Ines","Adam","Alice","Hugo","Lea","Theo","Manon","Louis","Clara"
];

const LAST_NAMES = [
  "Vance","Reyes","Mercer","Brooks","Carter","Moreau","Kowalski","Delgado","Hayes","Bennett",
  "Foster","Rivera","Sullivan","Vargas","Cole","Dawson","Mendez","Price","Walker","Reed",
  "Morgan","Bell","Murphy","Bailey","Cooper","Richardson","Cox","Howard","Ward","Torres",
  "Peterson","Gray","Ramirez","James","Watson","Kelly","Sanders","Price","Ross","Henderson"
];

const JOBS = [
  "Mécano Benny's","Chauffeur Taxi","Vendeur 24/7","Livreur PostOP","Barman Unicorn",
  "Agent immobilier","Avocat","Journaliste Weazel","Sans emploi","Gérant Ammu-Nation",
  "Pêcheur","Bûcheron","Mineur","Médecin EMS","DJ Bahama Mamas","Vendeur Concessionnaire"
];

const CIVIL_CARS = [
  "Sultan RS","Elegy RH8","Dominator GTX","Blista Kanjo","Kuruma","Schafter V12",
  "Tailgater S","Futo GTX","Banshee","Comet S2","Buffalo S","Sentinel XS",
  "Gauntlet Hellfire","Calico GTF","Jester RR","Cypher","Baller ST","Toros",
  "Dubsta","Sandking XL","Bati 801","Sanchez","Faggio","Panto","Issi Sport"
];

const COLORS = ["Noir","Blanc","Gris métallisé","Bleu nuit","Rouge","Vert olive","Argent","Jaune","Bordeaux","Matte Black"];

const POLICE_MODELS = [
  "Crown Victoria LSPD","Buffalo STX Interceptor","Dodge Charger Pursuit",
  "Granger 3600LX SUV","Moto Police Hakuchou","Fourgon SWAT Riot","Explorer Unmarked"
];

const POLICE_WEAPONS = [
  "Fusil d'assaut M4A1 LSPD","Fusil à pompe Remington 870","Pistolet Glock 17 Gen5",
  "Taser X26P","Pistolet-mitrailleur MP5 SWAT","Fusil de précision M24","Matraque Télescopique"
];

const CIVIL_WEAPONS = [
  "Pistolet 9mm","Pistolet Cal.50","SNS Pistol","Revolver Lourd",
  "Fusil à pompe scié","Micro-SMG","AK-47 (Illégale)","Pistolet Vintage","Couteau de chasse"
];

function makeSvgEvidence(title, subtitle, color = "#2563eb") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
    <rect width="600" height="360" fill="#0d1321"/>
    <rect x="16" y="16" width="568" height="328" fill="none" stroke="${color}" stroke-width="3" stroke-dasharray="8 6"/>
    <text x="300" y="70" fill="#94a3b8" font-family="monospace" font-size="16" text-anchor="middle">LSPD — PIÈCE À CONVICTION / SCÈNE DE CRIME</text>
    <text x="300" y="175" fill="#f1f5f9" font-family="sans-serif" font-weight="bold" font-size="26" text-anchor="middle">${title}</text>
    <text x="300" y="218" fill="#38bdf8" font-family="monospace" font-size="16" text-anchor="middle">${subtitle}</text>
    <text x="300" y="315" fill="#64748b" font-family="monospace" font-size="13" text-anchor="middle">CONFIDENTIEL — MISSION ROW EVIDENCE LOCKER</text>
  </svg>`;
  return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
}

async function commitOpsInBatches(ops, onProgress) {
  const CHUNK = 200;
  for (let i = 0; i < ops.length; i += CHUNK) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK);
    for (const op of slice) {
      batch.set(op.ref, op.data, { merge: true });
    }
    await batch.commit();
    if (onProgress) onProgress(Math.min(i + CHUNK, ops.length), ops.length);
  }
}

export async function populateRealisticDatabase(onStatus) {
  const ops = [];
  const log = (msg) => onStatus && onStatus(msg);

  log("Préparation de 40 policiers, 200 citoyens, 40 casiers, ~150 armes (dont 114 LSPD), 100 véhicules...");

  // 1. 35 policiers supplémentaires (+ les 5 comptes créés par setup = 40 policiers au total)
  const rankPool = [
    "deputy_chief","captain","captain","lieutenant","lieutenant","lieutenant",
    "sergeant","sergeant","sergeant","sergeant","sergeant",
    "slo","slo","slo","slo",
    "officer_3","officer_3","officer_3","officer_3","officer_3",
    "officer_2","officer_2","officer_2","officer_2","officer_2",
    "officer_1","officer_1","officer_1","officer_1","officer_1",
    "rookie","rookie","rookie","rookie","rookie"
  ];
  const rolePool = [["swat"],["detective"],["fto"],["traffic"],["k9"],["ia"],[],[]];
  const statusPool = ["10-8","10-8","10-8","10-6","10-15","10-10","10-10"];

  const allPoliceList = [
    { badge: "100", fn: "Marcus", ln: "Vance", callsign: "1-C-01", rankId: "chief", roles: [] },
    { badge: "201", fn: "Elena",  ln: "Reyes", callsign: "1-S-01", rankId: "sergeant", roles: ["detective"] },
    { badge: "301", fn: "Lucas",  ln: "Mercer",callsign: "1-A-12", rankId: "officer_2", roles: ["swat"] },
    { badge: "401", fn: "Noah",   ln: "Brooks",callsign: "1-R-01", rankId: "rookie", roles: [] }
  ];

  for (let i = 0; i < 36; i++) {
    const badge = String(110 + i * 3);
    const fn = FIRST_NAMES[(i + 4) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 3 + 5) % LAST_NAMES.length];
    const rankId = rankPool[i % rankPool.length];
    const roles = rolePool[i % rolePool.length];
    const callsign = `1-${rankId === "sergeant" ? "S" : rankId === "rookie" ? "R" : "A"}-${10 + i}`;
    const uid = `npc_officer_${badge}`;

    allPoliceList.push({ badge, fn, ln, callsign, rankId, roles });

    const rObjTmp = LSPD_RANKS.find((r) => r.id === rankId) || LSPD_RANKS[0];
    const lvlTmp = rObjTmp.level;
    const certs = ["ppa"];
    if (lvlTmp >= 2) certs.push("cevital");
    if (lvlTmp >= 3 && (roles.includes("swat") || i % 2 === 0)) certs.push("shotgun");
    if (lvlTmp >= 6) certs.push("mp5");
    if (lvlTmp >= 7) certs.push("m4");
    if (roles.includes("traffic")) certs.push("interceptor");
    if (roles.includes("swat")) certs.push("medic");

    ops.push({
      ref: doc(db, "officers", uid),
      data: {
        uid,
        badgeNumber: badge,
        firstName: fn,
        lastName: ln,
        callsign,
        department: i >= 30 ? "LSSD" : "LSPD",
        rankId,
        roles,
        certifications: certs,
        isAdmin: false,
        hiddenFromDispatch: false,
        suspended: false,
        status: statusPool[i % statusPool.length],
        createdAt: serverTimestamp(),
        lastSeen: serverTimestamp()
      }
    });
  }

  // 2. 200 CITOYENS (dont les 40 policiers recensés + 160 civils)
  const civilianIds = [];

  // 2A. Les 40 policiers recensés dans la BD citoyens
  allPoliceList.forEach((p, idx) => {
    const rObj = LSPD_RANKS.find((r) => r.id === p.rankId) || LSPD_RANKS[0];
    ops.push({
      ref: doc(db, "citizens", `cit_lspd_${p.badge}`),
      data: {
        firstName: p.fn,
        lastName: p.ln,
        dob: `${1982 + (idx % 18)}-${String(1 + (idx % 12)).padStart(2, "0")}-${String(1 + (idx % 27)).padStart(2, "0")}`,
        phone: `555-${String(1000 + idx * 17).slice(0, 4)}`,
        job: `LSPD — ${rObj.label} (#${p.badge})`,
        photoUrl: "",
        driverLicense: "Valide",
        weaponLicense: "Valide",
        notes: `Officier assermenté LSPD. Indicatif : ${p.callsign}.`,
        wanted: false,
        warrantReason: "",
        createdAt: serverTimestamp()
      }
    });
  });

  // 2B. 160 civils
  for (let i = 0; i < 160; i++) {
    const id = `cit_civ_${String(i + 1).padStart(3, "0")}`;
    const fn = FIRST_NAMES[(i * 7 + 3) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 11 + 2) % LAST_NAMES.length];
    const isWanted = i < 8; // 8 avis de recherche / mandats actifs
    civilianIds.push({ id, name: `${fn} ${ln}` });

    ops.push({
      ref: doc(db, "citizens", id),
      data: {
        firstName: fn,
        lastName: ln,
        dob: `${1975 + (i % 28)}-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 27)).padStart(2, "0")}`,
        phone: `555-${String(2000 + i * 31).slice(0, 4)}`,
        job: JOBS[i % JOBS.length],
        photoUrl: "",
        driverLicense: i % 9 === 0 ? "Suspendu" : "Valide",
        weaponLicense: i % 6 === 0 ? "Valide" : "Aucun",
        notes: isWanted ? "Individu considéré comme armé et dangereux. Ne pas approcher seul." : (i % 5 === 0 ? "Déjà contrôlé secteur South Side." : ""),
        wanted: isWanted,
        warrantReason: isWanted ? (i % 2 === 0 ? "Fuite après braquage Fleeca" : "Non-présentation au tribunal / Port d'arme illégal") : "",
        createdAt: serverTimestamp()
      }
    });
  }

  // 3. 40 CASIERS JUDICIAIRES (40 rapports liés aux citoyens civils)
  const reportTitles = [
    "Refus d'obtempérer & conduite dangereuse","Braquage supérette 24/7 Innocence Blvd",
    "Possession de stupéfiants secteur Grove","Port d'arme illégal contrôle routier",
    "Vol de véhicule (10-59) Del Perro","Outrage à agent Mission Row",
    "Braquage ATM Vinewood","Course-poursuite autoroute Est"
  ];
  for (let i = 0; i < 40; i++) {
    const target = civilianIds[i];
    const pc1 = PENAL_CODE[i % PENAL_CODE.length];
    const pc2 = PENAL_CODE[(i + 3) % PENAL_CODE.length];
    const off = allPoliceList[i % allPoliceList.length];

    ops.push({
      ref: doc(db, "reports", `rep_seed_${String(i + 1).padStart(3, "0")}`),
      data: {
        title: reportTitles[i % reportTitles.length],
        suspectId: target.id,
        suspectName: target.name,
        charges: [`${pc1.code} ${pc1.title}`, `${pc2.code} ${pc2.title}`],
        totalFine: pc1.fine + pc2.fine,
        totalJail: pc1.jail + pc2.jail,
        seized: i % 2 === 0 ? "1x Pistolet 9mm, 12g résine" : "Téléphone, cagoule, outil de crochetage",
        officersInvolved: `${off.callsign} (${off.ln})`,
        body: `Interpellation effectuée sans incident majeur suite à un contrôle / signalement radio. Droits Miranda lus et compris. Individu conduit au poste de Mission Row.`,
        authorName: `${off.fn} ${off.ln} (#${off.badge})`,
        createdAt: serverTimestamp()
      }
    });
  }

  // 4. ~114 ARMES DE SERVICE LSPD (par grade & accréditation) + 35 ARMES CIVILES
  // Règles d'armement LSPD :
  // - Glock 17 Gen5 + Taser X26P : pour TOUS les officiers (40 + 40 = 80)
  // - Fusil à pompe Remington 870 : certains Officer II et + sous autorisation (~12)
  // - MP5 : à partir de Sergeant et + (niveau >= 6)
  // - M4A1 : à partir de Lieutenant et + (niveau >= 7)
  let wpnCounter = 1;
  let shotgunCount = 0;

  allPoliceList.forEach((off, idx) => {
    const rObj = LSPD_RANKS.find((r) => r.id === off.rankId) || LSPD_RANKS[0];
    const lvl = rObj.level;
    const ownerBase = `LSPD — ${off.fn} ${off.ln} (#${off.badge} - ${rObj.badge})`;

    // 1. Glock 17 Gen5 (Dotation standard — tout le monde)
    ops.push({
      ref: doc(db, "weapons", `wpn_lspd_glock_${off.badge}`),
      data: {
        serial: `LSPD-G17-${1000 + wpnCounter++}`,
        model: "Pistolet Glock 17 Gen5",
        owner: ownerBase,
        status: "Enregistrée (Légale)",
        createdBy: "#100",
        createdAt: serverTimestamp()
      }
    });

    // 2. Taser X26P (Dotation standard — tout le monde)
    ops.push({
      ref: doc(db, "weapons", `wpn_lspd_taser_${off.badge}`),
      data: {
        serial: `LSPD-X26-${2000 + wpnCounter++}`,
        model: "Taser X26P",
        owner: ownerBase,
        status: "Enregistrée (Légale)",
        createdBy: "#100",
        createdAt: serverTimestamp()
      }
    });

    // 3. Fusil à pompe Remington 870 (Certains Officer II et + sous autorisation)
    const hasShotgunAuth = lvl >= 3 && (off.roles.includes("swat") || idx % 2 === 0) && shotgunCount < 12;
    if (hasShotgunAuth) {
      shotgunCount++;
      ops.push({
        ref: doc(db, "weapons", `wpn_lspd_shotgun_${off.badge}`),
        data: {
          serial: `LSPD-R870-${3000 + wpnCounter++}`,
          model: "Fusil à pompe Remington 870 (Sous autorisation)",
          owner: ownerBase,
          status: "Enregistrée (Légale)",
          createdBy: "#100",
          createdAt: serverTimestamp()
        }
      });
    }

    // 4. MP5 (À partir de Sergeant et +, niveau >= 6)
    if (lvl >= 6) {
      ops.push({
        ref: doc(db, "weapons", `wpn_lspd_mp5_${off.badge}`),
        data: {
          serial: `LSPD-MP5-${4000 + wpnCounter++}`,
          model: "Pistolet-mitrailleur MP5",
          owner: ownerBase,
          status: "Enregistrée (Légale)",
          createdBy: "#100",
          createdAt: serverTimestamp()
        }
      });
    }

    // 5. Fusil d'assaut M4A1 (À partir de Lieutenant et +, niveau >= 7)
    if (lvl >= 7) {
      ops.push({
        ref: doc(db, "weapons", `wpn_lspd_m4_${off.badge}`),
        data: {
          serial: `LSPD-M4A1-${5000 + wpnCounter++}`,
          model: "Fusil d'assaut M4A1",
          owner: ownerBase,
          status: "Enregistrée (Légale)",
          createdBy: "#100",
          createdAt: serverTimestamp()
        }
      });
    }
  });

  const wpnStatuses = ["Enregistrée (Légale)","Enregistrée (Légale)","Volée","Saisie / Scellé","Illégale"];
  for (let i = 0; i < 35; i++) {
    const civ = civilianIds[(i * 3) % civilianIds.length];
    ops.push({
      ref: doc(db, "weapons", `wpn_civ_${String(i + 1).padStart(3, "0")}`),
      data: {
        serial: `LS-${40000 + i * 79}-X`,
        model: CIVIL_WEAPONS[i % CIVIL_WEAPONS.length],
        owner: i % 5 === 4 ? "Inconnu (Numéro limé)" : civ.name,
        status: wpnStatuses[i % wpnStatuses.length],
        createdBy: "#201",
        createdAt: serverTimestamp()
      }
    });
  }

  // 5. 100 VÉHICULES ENREGISTRÉS (28 véhicules LSPD + 72 véhicules civils)
  const lspdPlates = [];
  for (let i = 0; i < 28; i++) {
    const plate = `LSPD${String(101 + i)}`;
    const model = POLICE_MODELS[i % POLICE_MODELS.length];
    lspdPlates.push(`${model} [${plate}]`);
    ops.push({
      ref: doc(db, "vehicles", `veh_lspd_${String(i + 1).padStart(3, "0")}`),
      data: {
        plate,
        model,
        color: model.includes("Unmarked") ? "Noir mat (Banalisé)" : "Noir & Blanc LSPD",
        owner: "LSPD — Flotte Officielle",
        isPolice: true,
        status: "En règle",
        createdBy: "#100",
        createdAt: serverTimestamp()
      }
    });
  }
  const vehStatuses = ["En règle","En règle","En règle","En règle","Volé / BOLO","Fourrière"];
  for (let i = 0; i < 72; i++) {
    const civ = civilianIds[(i * 2) % civilianIds.length];
    const plate = `${10 + (i % 89)}${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + ((i * 3) % 26))}${100 + i}`;
    ops.push({
      ref: doc(db, "vehicles", `veh_civ_${String(i + 1).padStart(3, "0")}`),
      data: {
        plate,
        model: CIVIL_CARS[i % CIVIL_CARS.length],
        color: COLORS[i % COLORS.length],
        owner: civ.name,
        isPolice: false,
        status: vehStatuses[i % vehStatuses.length],
        createdBy: "#301",
        createdAt: serverTimestamp()
      }
    });
  }

  // 6. 6 DOSSIERS DE PREUVES (Braquages, Otages, Fusillade, Go-Fast)
  const evidenceCases = [
    {
      id: "ev_pacific_01",
      title: "Braquage Pacific Standard Bank",
      type: "Braquage",
      location: "Vinewood Blvd — Pacific Standard",
      suspectCount: 5,
      hasHostages: true,
      hostageCount: 3,
      summary: "5 individus lourdement armés (AK-47 / M4) cagoulés. 3 otages civils retenus dans le hall principal. Fuite en deux Sultan RS noires direction Nord.",
      status: "open",
      images: [
        { src: makeSvgEvidence("CAMÉRA HALL PACIFIC", "5 SUSPECTS ARMÉS • 3 OTAGES", "#ef4444"), caption: "Capture vidéosurveillance entrée principale", addedBy: "#201" },
        { src: makeSvgEvidence("DOUILLES 7.62mm", "PRÉLÈVEMENT BALISTIQUE #44", "#f59e0b"), caption: "Douilles retrouvées devant le coffre", addedBy: "#301" }
      ],
      createdBy: "Elena Reyes (#201)"
    },
    {
      id: "ev_vangelico_02",
      title: "Braquage Bijouterie Vangelico",
      type: "Braquage",
      location: "Rockford Hills — Portola Dr",
      suspectCount: 3,
      hasHostages: true,
      hostageCount: 1,
      summary: "Vitrines brisées à l'arme lourde, 1 employé pris en otage le temps de la fuite. Moto Bati 801 aperçue vers les égouts.",
      status: "open",
      images: [
        { src: makeSvgEvidence("BIJOUTERIE VANGELICO", "VITRINES BRISÉES • 10-92", "#f59e0b"), caption: "État des lieux après départ des suspects", addedBy: "#201" }
      ],
      createdBy: "Elena Reyes (#201)"
    },
    {
      id: "ev_gofast_03",
      title: "Interception Go-Fast Autoroute Est",
      type: "Trafic de stupéfiants / Armes",
      location: "Palomino Freeway — Sortie 4",
      suspectCount: 2,
      hasHostages: false,
      hostageCount: 0,
      summary: "Véhicule Buffalo S intercepté après 10-56. Saisie de 12 kg de cocaïne et 2 pistolets 9mm dans le coffre.",
      status: "closed",
      closedBy: "Marcus Vance (#100)",
      images: [
        { src: makeSvgEvidence("SAISIE STUPÉFIANTS", "12 KG COCAÏNE + 2x 9MM", "#10b981"), caption: "Coffre du véhicule après fouille", addedBy: "#301" }
      ],
      createdBy: "Lucas Mercer (#301)"
    },
    {
      id: "ev_grove_04",
      title: "Échange de tirs (10-31) Grove Street",
      type: "Fusillade / Échange de tirs",
      location: "Grove Street — Cul-de-sac",
      suspectCount: 4,
      hasHostages: false,
      hostageCount: 0,
      summary: "Plusieurs détonations signalées. 1 blessé léger pris en charge par les EMS, véhicule vert en fuite.",
      status: "open",
      images: [
        { src: makeSvgEvidence("PÉRIMÈTRE GROVE ST", "IMPACT BALISTIQUE 9MM", "#38bdf8"), caption: "Impacts sur façade", addedBy: "#301" }
      ],
      createdBy: "Lucas Mercer (#301)"
    },
    {
      id: "ev_superette_05",
      title: "Braquage Supérette 24/7 (10-40)",
      type: "Braquage",
      location: "Innocence Blvd",
      suspectCount: 2,
      hasHostages: true,
      hostageCount: 1,
      summary: "Suspects interpellés 4 minutes après le départ. Caissier sain et sauf, butin récupéré.",
      status: "closed",
      closedBy: "Elena Reyes (#201)",
      images: [],
      createdBy: "Elena Reyes (#201)"
    }
  ];

  for (const ev of evidenceCases) {
    ops.push({
      ref: doc(db, "evidence_cases", ev.id),
      data: { ...ev, createdAt: serverTimestamp(), ...(ev.status === "closed" ? { closedAt: serverTimestamp() } : {}) }
    });
  }

  // 7. PLANNING DISPATCH DE LA SEMAINE (Lundi -> Dimanche)
  const days = ["lundi","mardi","mercredi","jeudi","vendredi","samedi","dimanche"];
  const wcNotes = [
    "Vigilance renforcée secteur Vinewood & Pacific Standard.",
    "Opération contrôle routier (10-38) sur l'autoroute Ouest.",
    "Formation CEVITAL pour les Rookies à 21h00.",
    "Patrouilles binômes obligatoires secteur South Side.",
    "Soirée chargée : priorité aux 10-91 et 10-92.",
    "Renforts SWAT en astreinte toute la soirée.",
    "Patrouille générale calme, vérification des mandats actifs."
  ];

  days.forEach((day, dIdx) => {
    const wc = allPoliceList[(dIdx % 5) + 1];
    const wcRank = LSPD_RANKS.find((r) => r.id === wc.rankId) || LSPD_RANKS[5];
    const dayUnits = [];
    for (let u = 0; u < 4; u++) {
      const p1 = allPoliceList[(dIdx * 3 + u * 2 + 2) % allPoliceList.length];
      const p2 = allPoliceList[(dIdx * 3 + u * 2 + 3) % allPoliceList.length];
      const r1 = LSPD_RANKS.find((r) => r.id === p1.rankId) || LSPD_RANKS[1];
      const r2 = LSPD_RANKS.find((r) => r.id === p2.rankId) || LSPD_RANKS[1];
      dayUnits.push({
        callsign: u === 3 ? `MARY-0${dIdx + 1}` : `ADAM-${10 + dIdx + u}`,
        driver: `${p1.fn} ${p1.ln} (#${p1.badge} - ${r1.badge})`,
        partner: u === 3 ? "" : `${p2.fn} ${p2.ln} (#${p2.badge} - ${r2.badge})`,
        vehicle: lspdPlates[(dIdx * 3 + u) % lspdPlates.length],
        sector: ["Centre-Ville / Mission Row","Vinewood / Rockford","South Side / Grove","Autoroute & Périphérie"][u]
      });
    }
    ops.push({
      ref: doc(db, "dispatch_schedule", day),
      data: {
        watchCommander: `${wc.fn} ${wc.ln} (#${wc.badge} - ${wcRank.badge})`,
        notes: wcNotes[dIdx],
        units: dayUnits,
        updatedBy: "#100",
        updatedAt: serverTimestamp()
      }
    });
  });

  // 8. DISCUSSIONS VIVANTES DANS LES SALONS INTERNES
  const channelMsgs = [
    { ch: "general-lspd", id: "m1", authorName: "Marcus Vance", authorBadge: "100", authorRank: "COP", text: "Bonjour à tous. Rappel : pensez à bien renseigner vos saisies dans l'onglet Dossiers Preuves (vous pouvez maintenant faire Ctrl+V directement pour coller vos screens)." },
    { ch: "general-lspd", id: "m2", authorName: "Elena Reyes",  authorBadge: "201", authorRank: "SGT", text: "10-4 Chief ! Le planning dispatch de toute la semaine est à jour, merci de vérifier vos équipages avant la prise de service." },
    { ch: "general-lspd", id: "m3", authorName: "Lucas Mercer", authorBadge: "301", authorRank: "PO-II", text: "Bien reçu SGT, je prends le Buffalo STX #LSPD102 avec mon binôme ce soir." },
    { ch: "patrouille-ops", id: "m1", authorName: "Elena Reyes", authorBadge: "201", authorRank: "SGT", text: "Attention secteur Vinewood : deux Sultan RS noires signalées sur le 10-91 de la Pacific. Si visuel, ne pas engager seul -> Code 2 immédiatement." },
    { ch: "patrouille-ops", id: "m2", authorName: "Lucas Mercer", authorBadge: "301", authorRank: "PO-II", text: "Copy SGT, on garde un œil sur Rockford Hills et Vinewood Blvd." },
    { ch: "sergeant-plus", id: "m1", authorName: "Marcus Vance", authorBadge: "100", authorRank: "COP", text: "Point superviseurs : quels Rookies sont prêts pour passer Police Officer I cette semaine ?" },
    { ch: "sergeant-plus", id: "m2", authorName: "Elena Reyes", authorBadge: "201", authorRank: "SGT", text: "Noah Brooks (#401) maîtrise bien ses codes radio et le CEVITAL. Encore 2 patrouilles encadrées et c'est bon pour moi." },
    { ch: "enquetes-cid", id: "m1", authorName: "Elena Reyes", authorBadge: "201", authorRank: "SGT", text: "J'ai ouvert le dossier preuve pour le braquage Pacific Standard + Vangelico. Merci de centraliser toutes les plaques suspectes dessus." },
    { ch: "swat-tactical", id: "m1", authorName: "Lucas Mercer", authorBadge: "301", authorRank: "PO-II", text: "Équipement SWAT vérifié à l'armurerie : M4A1 et MP5 prêts, Fourgon Riot opérationnel." },
    { ch: "sheriff-lssd", id: "m1", authorName: "Marcus Vance", authorBadge: "100", authorRank: "COP", text: "Coordination LSPD / LSSD : n'hésitez pas à prévenir sur ce canal en cas de poursuite qui remonte sur Sandy Shores ou Paleto Bay." },
    { ch: "command-staff", id: "m1", authorName: "Marcus Vance", authorBadge: "100", authorRank: "COP", text: "Rappel Command Staff : les dotations M4A1 sont désormais enregistrées pour tous les Lieutenants et +. Merci de vérifier vos numéros de série dans le registre." },
    { ch: "direction-chief", id: "m1", authorName: "Marcus Vance", authorBadge: "100", authorRank: "COP", text: "Le journal d'audit est actif. Toutes les clôtures de dossiers et saisies en scellés sont tracées automatiquement." },
    { ch: "justice-doj", id: "m1", authorName: "Claire Moreau", authorBadge: "901", authorRank: "DOJ", text: "Bonjour à tous, Bureau du Procureur en ligne. Merci de lier systématiquement un Dossier de Preuves à vos demandes de mandats de perquisition pour validation rapide." },
    { ch: "justice-doj", id: "m2", authorName: "Elena Reyes", authorBadge: "201", authorRank: "SGT", text: "Bien reçu Mme la Procureure, le dossier Pacific Standard vient d'être transmis pour le mandat sur l'entrepôt de La Mesa." }
  ];

  for (const m of channelMsgs) {
    ops.push({
      ref: doc(db, "channels", m.ch, "messages", m.id),
      data: {
        text: m.text,
        authorName: m.authorName,
        authorBadge: m.authorBadge,
        authorRank: m.authorRank,
        authorUid: `seed_${m.authorBadge}`,
        createdAt: serverTimestamp()
      }
    });
  }


  // 9. PLAINTES, SCELLÉS, GANGS & JOURNAL D'AUDIT (v4.1 — Base vivante)
  const sampleComplaints = [
    { id: "cmp_01", type: "Plainte", victim: "Chloe Carter", phone: "555-3412", suspect: "Contre X", subject: "Vol de véhicule devant le Benny's", body: "Ma Sultan RS bleue a été volée pendant que j'étais à l'intérieur du garage. Deux individus cagoulés sont partis vers l'autoroute.", status: "Enquête ouverte", officer: "Lucas Mercer (#301)" },
    { id: "cmp_02", type: "Main courante", victim: "Daniel Hayes", phone: "555-8821", suspect: "Individu masqué", subject: "Rôdeur autour de l'entrepôt", body: "Un individu en moto Sanchez noire observe les livraisons depuis 2 jours vers 22h.", status: "En attente", officer: "Noah Brooks (#401)" },
    { id: "cmp_03", type: "Plainte", victim: "Sarah Bennett", phone: "555-4190", suspect: "Homme veste jaune", subject: "Agression et vol de sac (10-82)", body: "Arrachage de sac à main devant la banque Fleeca de Del Perro. Téléphone et $800 dérobés.", status: "Enquête ouverte", officer: "Elena Reyes (#201)" },
    { id: "cmp_04", type: "Plainte", victim: "Owen Foster", phone: "555-7743", suspect: "Contre X", subject: "Cambriolage villa Vinewood Hills (10-37)", body: "Porte arrière forcée entre 14h et 18h. Coffre-fort ouvert, montres et bijoux disparus.", status: "Enquête ouverte", officer: "Elena Reyes (#201)" },
    { id: "cmp_05", type: "Témoignage", victim: "Maya Sullivan", phone: "555-6201", suspect: "2 hommes en Buffalo noire", subject: "Tirs entendus ruelle Mirror Park", body: "J'ai vu deux hommes sortir d'une Buffalo noire et tirer en l'air avant de fuir vers l'Est.", status: "En attente", officer: "Lucas Mercer (#301)" },
    { id: "cmp_06", type: "Main courante", victim: "Julian Cole", phone: "555-9034", suspect: "Voisin (apt 4B)", subject: "Menaces verbales répétées", body: "Dispute de voisinage qui dégénère, menaces proférées sur le parking de la résidence.", status: "Classée", officer: "Noah Brooks (#401)" },
    { id: "cmp_07", type: "Plainte", victim: "Emma Walker", phone: "555-5128", suspect: "Conducteur Kuruma grise", subject: "Délit de fuite après accident (10-57)", body: "Mon véhicule a été percuté au feu rouge d'Alta Street. Le conducteur ne s'est pas arrêté.", status: "En attente", officer: "Lucas Mercer (#301)" },
    { id: "cmp_08", type: "Plainte", victim: "Gérant 24/7 Innocence", phone: "555-1189", suspect: "2 individus cagoulés", subject: "Dégradations & braquage caisse (10-40)", body: "Vitrine brisée et caisse vidée sous menace d'arme de poing. Caméras remises aux enquêteurs.", status: "Classée", officer: "Elena Reyes (#201)" },
    { id: "cmp_09", type: "Témoignage", victim: "Liam Reed", phone: "555-3309", suspect: "Groupe en tenue violette", subject: "Vente de stupéfiants (10-60) Davis", body: "Allées et venues incessantes sur le parking du Mega Mall tous les soirs après 21h.", status: "Enquête ouverte", officer: "Elena Reyes (#201)" },
    { id: "cmp_10", type: "Plainte", victim: "Camille Moreau", phone: "555-6654", suspect: "Contre X", subject: "Escroquerie vente véhicule", body: "Acompte de $15,000 versé pour une Comet S2 jamais livrée, le vendeur a coupé son téléphone.", status: "En attente", officer: "Lucas Mercer (#301)" },
    { id: "cmp_11", type: "Main courante", victim: "Victor Delgado", phone: "555-2941", suspect: "Contre X", subject: "Perte de papiers & permis", body: "Portefeuille perdu sur la plage de Vespucci contenant carte d'identité et permis de conduire.", status: "Classée", officer: "Noah Brooks (#401)" },
    { id: "cmp_12", type: "Plainte", victim: "Claire Price", phone: "555-8472", suspect: "Motard blouson cuir", subject: "Intimidation devant commerce", body: "Demande d'argent contre 'protection' du salon de coiffure sur Hawick Ave.", status: "Enquête ouverte", officer: "Elena Reyes (#201)" }
  ];
  for (const c of sampleComplaints) {
    ops.push({ ref: doc(db, "complaints", c.id), data: { ...c, createdAt: serverTimestamp() } });
  }

  const sampleSeizures = [
    { id: "sz_01", code: "SC-44810", category: "Stupéfiants", item: "Pochons de cocaïne pure", qty: "12 kg", suspect: "Interception Go-Fast Est", status: "En scellé", depositedBy: "Lucas Mercer (#301)" },
    { id: "sz_02", code: "SC-44811", category: "Arme illégale", item: "Pistolet 9mm (Numéro limé)", qty: "2x", suspect: "Braquage 24/7 Innocence", status: "En scellé", depositedBy: "Elena Reyes (#201)" },
    { id: "sz_03", code: "SC-44812", category: "Argent sale", item: "Liasse billets marqués", qty: "$45,000", suspect: "Dossier Pacific Standard", status: "En scellé", depositedBy: "Marcus Vance (#100)" },
    { id: "sz_04", code: "SC-44813", category: "Stupéfiants", item: "Résine de cannabis", qty: "350 g", suspect: "Contrôle Grove Street", status: "Détruit", depositedBy: "Lucas Mercer (#301)" },
    { id: "sz_05", code: "SC-44814", category: "Arme illégale", item: "AK-47 + 3 chargeurs", qty: "1x", suspect: "Fusillade South Side", status: "En scellé", depositedBy: "Elena Reyes (#201)" },
    { id: "sz_06", code: "SC-44815", category: "Téléphone / Électronique", item: "Téléphone crypté (Burner)", qty: "3x", suspect: "Enquête Vangelico", status: "En scellé", depositedBy: "Elena Reyes (#201)" },
    { id: "sz_07", code: "SC-44816", category: "Autre objet", item: "Kit de crochetage & perceuse thermique", qty: "2 kits", suspect: "Tentative ATM Vinewood", status: "En scellé", depositedBy: "Lucas Mercer (#301)" },
    { id: "sz_08", code: "SC-44817", category: "Argent sale", item: "Enveloppes cash non déclaré", qty: "$18,200", suspect: "Trafic Rancho", status: "En scellé", depositedBy: "Elena Reyes (#201)" },
    { id: "sz_09", code: "SC-44818", category: "Arme illégale", item: "Micro-SMG", qty: "1x", suspect: "Refus d'obtempérer Del Perro", status: "En scellé", depositedBy: "Lucas Mercer (#301)" },
    { id: "sz_10", code: "SC-44819", category: "Stupéfiants", item: "Sachets de méthamphétamine", qty: "180 g", suspect: "Patrouille Sandy Shores", status: "Détruit", depositedBy: "Marcus Vance (#100)" },
    { id: "sz_11", code: "SC-44820", category: "Téléphone / Électronique", item: "Brouilleur d'ondes radio", qty: "1x", suspect: "Braquage Galerie d'Art", status: "En scellé", depositedBy: "Elena Reyes (#201)" },
    { id: "sz_12", code: "SC-44821", category: "Autre objet", item: "Fausses plaques d'immatriculation", qty: "4 jeux", suspect: "Atelier clandestin La Mesa", status: "En scellé", depositedBy: "Lucas Mercer (#301)" }
  ];
  for (const s of sampleSeizures) {
    ops.push({ ref: doc(db, "seizures", s.id), data: { ...s, createdAt: serverTimestamp() } });
  }

  const sampleGangs = [
    { id: "gang_ballas", name: "Ballas", color: "Violet", territory: "Grove Street / Davis", threat: "Élevé", members: "Individus identifiés en tenue violette. Trafic de stupéfiants actif autour du cul-de-sac et du Mega Mall.", vehicles: "Lowriders violets, Sultan RS, Kuruma", photoUrl: makeSvgEvidence("DOSSIER GANG — BALLAS", "SECTEUR DAVIS / GROVE ST", "#a855f7") },
    { id: "gang_vagos", name: "Los Santos Vagos", color: "Jaune", territory: "Rancho / Jamestown St", threat: "Élevé", members: "Activités de braquages supérettes, vols de véhicules et revente d'armes légères.", vehicles: "Motos Sanchez, Buccaneer jaune, Elegy", photoUrl: makeSvgEvidence("DOSSIER GANG — VAGOS", "SECTEUR RANCHO / JAMESTOWN", "#eab308") },
    { id: "gang_families", name: "The Families", color: "Vert", territory: "Chamberlain Hills / Forum Dr", threat: "Modéré", members: "Rivalité forte avec les Ballas. Contrôles fréquents dans le secteur Forum Drive.", vehicles: "Véhicules verts, Bati 801, Chino", photoUrl: makeSvgEvidence("DOSSIER GANG — FAMILIES", "CHAMBERLAIN HILLS", "#10b981") },
    { id: "gang_marabunta", name: "Marabunta Grande", color: "Bleu clair", territory: "El Burro Heights / Fudge Lane", threat: "Élevé", members: "Groupe très mobile sur l'Est de Los Santos, impliqué dans des cambriolages et vols armés.", vehicles: "Rebel, Sanchez bleues, Burrito", photoUrl: makeSvgEvidence("DOSSIER GANG — MARABUNTA", "EL BURRO HEIGHTS", "#38bdf8") },
    { id: "gang_lost", name: "The Lost MC", color: "Noir / Cuir", territory: "Stab City / East Vinewood", threat: "Critique", members: "Club de motards armé. Soupçonné de trafic d'armes lourdes (AK-47) et production de meth au Nord.", vehicles: "Motos Hexer, Daemon, Slamvan", photoUrl: makeSvgEvidence("DOSSIER — THE LOST MC", "MENACE CRITIQUE • ARMES LOURDES", "#ef4444") }
  ];
  for (const g of sampleGangs) {
    ops.push({ ref: doc(db, "gangs", g.id), data: { ...g, createdBy: "#201", createdAt: serverTimestamp() } });
  }

  const sampleAuditLogs = [
    { id: "aud_01", actorName: "Marcus Vance", actorBadge: "100", department: "LSPD", action: "Dotation Armurerie", target: "Effectif LSPD (40 agents)", details: "PPA validé pour tous, Pompe (PO-II+), MP5 (SGT+), M4A1 (LT+)" },
    { id: "aud_02", actorName: "Elena Reyes",  actorBadge: "201", department: "LSPD", action: "Dossier Preuve ouvert", target: "Braquage Pacific Standard Bank", details: "5 suspects, 3 otages, 2 photos scellées" },
    { id: "aud_03", actorName: "Lucas Mercer", actorBadge: "301", department: "LSPD", action: "Scellé déposé", target: "SC-44810", details: "12 kg Pochons de cocaïne pure" },
    { id: "aud_04", actorName: "Marcus Vance", actorBadge: "100", department: "LSPD", action: "Dossier Preuve clôturé", target: "Interception Go-Fast Autoroute Est", details: "Verrouillé après jugement" },
    { id: "aud_05", actorName: "Elena Reyes",  actorBadge: "201", department: "LSPD", action: "Plainte enregistrée", target: "Cambriolage villa Vinewood Hills (10-37)", details: "Plaignant : Owen Foster" },
    { id: "aud_06", actorName: "Elena Reyes",  actorBadge: "201", department: "LSPD", action: "Dossier Gang créé", target: "The Lost MC", details: "Niveau de menace : Critique" },
    { id: "aud_07", actorName: "Marcus Vance", actorBadge: "100", department: "LSPD", action: "Planning Dispatch publié", target: "Semaine complète (Lun-Dim)", details: "Watch Commanders & équipages assignés" }
  ];
  for (const a of sampleAuditLogs) {
    ops.push({ ref: doc(db, "audit_logs", a.id), data: { ...a, actorUid: `seed_${a.actorBadge}`, createdAt: serverTimestamp() } });
  }


  // 10. BLÂMES / AVERTISSEMENTS (RH) & ABSENCES LOA (v5.0)
  const sampleDiscipline = [
    { id: "disc_01", targetUid: "npc_officer_116", targetName: "Liam Delgado", targetBadge: "116", type: "Avertissement oral", reason: "Oubli d'annoncer le 10-38 à la radio lors d'un contrôle routier secteur Del Perro.", issuedBy: "Elena Reyes (#201)" },
    { id: "disc_02", targetUid: "npc_officer_113", targetName: "Maya Kowalski", targetBadge: "113", type: "Félicitations / Médaille", reason: "Excellente gestion d'une prise d'otage sur la supérette d'Innocence Blvd, aucun blessé.", issuedBy: "Marcus Vance (#100)" },
    { id: "disc_03", targetUid: "npc_officer_125", targetName: "Mason Sullivan", targetBadge: "125", type: "Blâme officiel", reason: "Non-respect de l'échelle de la force et conduite imprudente en Code 1.", issuedBy: "Marcus Vance (#100)" },
    { id: "disc_04", targetUid: "seed_401", targetName: "Noah Brooks", targetBadge: "401", type: "Note de suivi", reason: "Très bonne maîtrise du CEVITAL et des Droits Miranda. Prêt pour l'évaluation Police Officer I.", issuedBy: "Elena Reyes (#201)" }
  ];
  for (const d of sampleDiscipline) {
    ops.push({ ref: doc(db, "discipline_records", d.id), data: { ...d, createdAt: serverTimestamp() } });
  }

  const sampleAbsences = [
    { id: "abs_01", uid: "npc_officer_119", officerName: "Sofia Hayes", badgeNumber: "119", rankBadge: "PO-II", startDate: "2026-12-02", endDate: "2026-12-06", reason: "Déplacement professionnel HRP.", status: "Approuvée", reviewedBy: "#201" },
    { id: "abs_02", uid: "npc_officer_122", officerName: "Daniel Bennett", badgeNumber: "122", rankBadge: "PO-I", startDate: "2026-12-04", endDate: "2026-12-08", reason: "Examens universitaires.", status: "En attente" },
    { id: "abs_03", uid: "npc_officer_128", officerName: "Lina Vargas", badgeNumber: "128", rankBadge: "SLO", startDate: "2026-12-01", endDate: "2026-12-05", reason: "Congés annuels.", status: "Approuvée", reviewedBy: "#100" }
  ];
  for (const a of sampleAbsences) {
    ops.push({ ref: doc(db, "absences", a.id), data: { ...a, createdAt: serverTimestamp() } });
  }


  // 11. CARTE TACTIQUE (DOA / GANGS / CAMÉRAS), RECRUTEMENT & JUSTICE DOJ (v6.0)
  const sampleMarkers = [
    { id: "mk_doa_01", x: 61, y: 42, category: "doa", title: "Labo Meth Suspect (DOA)", description: "Odeurs chimiques et allées et venues de vans la nuit près de Sandy Shores.", createdBy: "Elena Reyes (#201)" },
    { id: "mk_doa_02", x: 56, y: 88, category: "doa", title: "Point de livraison Docks (DOA)", description: "Conteneurs surveillés par la DOA — suspicion d'importation de cocaïne.", createdBy: "Elena Reyes (#201)" },
    { id: "mk_gang_01", x: 49, y: 78, category: "gang", title: "Territoire Ballas — Grove St", description: "Forte présence armée en soirée. Ne pas patrouiller seul.", createdBy: "Lucas Mercer (#301)" },
    { id: "mk_risk_01", x: 45, y: 54, category: "risk", title: "Zone Braquage Pacific Bank", description: "Axe de fuite privilégié vers Vinewood Hills.", createdBy: "Marcus Vance (#100)" },
    { id: "mk_cam_01", x: 50, y: 69, category: "camera", title: "Caméra LSPD Mission Row", description: "Couverture 360° sur le carrefour principal.", createdBy: "Marcus Vance (#100)" }
  ];
  for (const m of sampleMarkers) {
    ops.push({ ref: doc(db, "map_markers", m.id), data: { ...m, createdAt: serverTimestamp() } });
  }

  const sampleApps = [
    { id: "app_01", fullName: "Kevin Parker", department: "LSPD", age: 25, phone: "555-7812", discord: "kevin_rp#4421", motivation: "Ancien ambulancier EMS, je souhaite rejoindre le LSPD pour protéger les citoyens de Los Santos.", status: "En attente", ftoNote: "" },
    { id: "app_02", fullName: "Laura Mendes", department: "LSSD", age: 28, phone: "555-9941", discord: "laura_m#1029", motivation: "Très motivée par le secteur Nord (Sandy Shores / Paleto), disponible tous les soirs.", status: "Entretien prévu", ftoNote: "Bon profil, entretien prévu jeudi 21h." }
  ];
  for (const a of sampleApps) {
    ops.push({ ref: doc(db, "applications", a.id), data: { ...a, createdAt: serverTimestamp() } });
  }

  const sampleJustice = [
    { id: "wr_01", type: "Mandat de perquisition", target: "Entrepôt La Mesa #14", linkedCase: "Braquage Pacific Standard Bank", reason: "Plaques des deux Sultan RS noires repérées entrant dans l'entrepôt à 23h15.", status: "En attente DOJ", requestedBy: "Elena Reyes (#201)", signedBy: "" },
    { id: "wr_02", type: "Commission rogatoire DOA", target: "Réseau Go-Fast Autoroute Est", linkedCase: "Interception Go-Fast Autoroute Est", reason: "Autorisation d'exploitation des téléphones cryptés saisis (SC-44815).", status: "Approuvé & Signé", requestedBy: "Elena Reyes (#201)", signedBy: "Marcus Vance (#100)" }
  ];
  for (const j of sampleJustice) {
    ops.push({ ref: doc(db, "justice_warrants", j.id), data: { ...j, createdAt: serverTimestamp() } });
  }


  // 12. DEMANDES DE PPA CIVIL (v7.0)
  const samplePpa = [
    { id: "ppa_01", fullName: "Chloe Carter", phone: "555-3412", job: "Agent immobilier", reason: "Protection personnelle lors des visites tardives sur Vinewood Hills.", status: "En attente" },
    { id: "ppa_02", fullName: "Owen Foster", phone: "555-7743", job: "Gérant commerce", reason: "Suite au cambriolage de mon domicile, je souhaite disposer d'une arme légale enregistrée.", status: "En attente" }
  ];
  for (const p of samplePpa) {
    ops.push({ ref: doc(db, "ppa_requests", p.id), data: { ...p, createdAt: serverTimestamp() } });
  }

  log(`Envoi de ${ops.length} enregistrements vers Firebase...`);
  await commitOpsInBatches(ops, (done, total) => {
    log(`Synchronisation Firebase : ${done} / ${total} éléments enregistrés...`);
  });

  log("Base de données réaliste entièrement peuplée ✓");
}

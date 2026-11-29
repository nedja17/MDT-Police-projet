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

    ops.push({
      ref: doc(db, "officers", uid),
      data: {
        uid,
        badgeNumber: badge,
        firstName: fn,
        lastName: ln,
        callsign,
        department: "LSPD",
        rankId,
        roles,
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
    { ch: "swat-tactical", id: "m1", authorName: "Lucas Mercer", authorBadge: "301", authorRank: "PO-II", text: "Équipement SWAT vérifié à l'armurerie : M4A1 et MP5 prêts, Fourgon Riot opérationnel." }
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

  log(`Envoi de ${ops.length} enregistrements vers Firebase...`);
  await commitOpsInBatches(ops, (done, total) => {
    log(`Synchronisation Firebase : ${done} / ${total} éléments enregistrés...`);
  });

  log("Base de données réaliste entièrement peuplée ✓");
}

// Routeur SPA sécurisé v4.0 Ultimate
import { canAccessTab } from "../config/ranks.js";
import { renderDashboard, cleanupDashboard } from "../modules/dashboard.js";
import { renderDispatch, cleanupDispatch } from "../modules/dispatch.js";
import { renderMap, cleanupMap } from "../modules/map.js";
import { renderJustice, cleanupJustice } from "../modules/justice.js";
import { renderRecruitment, cleanupRecruitment } from "../modules/recruitment.js";
import { renderPpa, cleanupPpa } from "../modules/ppa.js";
import { renderStats } from "../modules/stats.js";
import { renderComms, cleanupComms } from "../modules/comms.js";
import { renderIntranet, cleanupIntranet } from "../modules/intranet.js";
import { renderEvidence, cleanupEvidence } from "../modules/evidence.js";
import { renderComplaints, cleanupComplaints } from "../modules/complaints.js";
import { renderSeizures, cleanupSeizures } from "../modules/seizures.js";
import { renderGangs, cleanupGangs } from "../modules/gangs.js";
import { renderCitizens, cleanupCitizens } from "../modules/citizens.js";
import { renderRegistry, cleanupRegistry } from "../modules/registry.js";
import { renderReports, cleanupReports } from "../modules/reports.js";
import { renderDiscipline, cleanupDiscipline } from "../modules/discipline.js";
import { renderAbsences, cleanupAbsences } from "../modules/absences.js";
import { renderManual, cleanupManual } from "../modules/manual.js";
import { renderAdmin } from "../modules/admin.js";

const ROUTE_TITLES = {
  dashboard:  "Tableau de bord — Vue Opérationnelle",
  dispatch:   "Planning Dispatch Hebdomadaire",
  map:        "Carte Tactique Interactive — San Andreas (DOA / Gangs / POI)",
  comms:      "Salons Internes (Par Accréditation)",
  intranet:   "Intranet — Messagerie Privée 1-à-1",
  evidence:   "Dossiers de Preuves & Enquêtes",
  complaints: "Plaintes & Mains Courantes",
  seizures:   "Salle des Scellés & Saisies (Evidence Locker)",
  gangs:      "Dossiers Gangs & Organisations Criminelles",
  citizens:   "Base Citoyens, Casiers & Mandats (BOLO)",
  registry:   "Registre Armes & Véhicules",
  reports:    "Rapports d'Intervention & Code Pénal",
  justice:    "Espace Justice / Procureur (DOJ) — Mandats",
  ppa:        "Demandes de Permis Port d'Arme (PPA Civil)",
  stats:      "Statistiques & Indicateurs du Département",
  recruitment:"Recrutement & Académie LSPD / LSSD",
  discipline: "Dossier RH — Blâmes, Avertissements & Médailles",
  absences:   "Demandes d'Absences & Congés (LOA)",
  manual:     "Manuel & Procédures LSPD / LSSD",
  admin:      "Direction & Super-Admin MDT"
};

let ctx = { officer: null, permMatrix: null, roles: [], ranks: [] };
let initialized = false;
let currentRoute = null;

export function updateRouterState(officer, permMatrix, roles, ranks) {
  ctx = { officer, permMatrix, roles, ranks };
  if (!initialized) {
    initialized = true;
    window.addEventListener("hashchange", () => navigate(true));
    navigate(true);
  } else {
    if (currentRoute && !canAccessTab(officer, currentRoute, permMatrix, roles, ranks)) {
      window.location.hash = "#dashboard";
      navigate(true);
    } else if (currentRoute === "admin") {
      navigate(true);
    }
  }
}

function cleanupAll() {
  cleanupDashboard();
  cleanupDispatch();
  cleanupMap();
  cleanupJustice();
  cleanupRecruitment();
  cleanupPpa();
  cleanupComms();
  cleanupIntranet();
  cleanupEvidence();
  cleanupComplaints();
  cleanupSeizures();
  cleanupGangs();
  cleanupCitizens();
  cleanupRegistry();
  cleanupReports();
  cleanupDiscipline();
  cleanupAbsences();
  cleanupManual();
}

function navigate(force = false) {
  const container = document.getElementById("view-container");
  const titleEl = document.getElementById("topbar-title");
  if (!container || !ctx.officer) return;

  const hash = (window.location.hash || "#dashboard").replace("#", "");
  let route = ROUTE_TITLES[hash] ? hash : "dashboard";

  if (!canAccessTab(ctx.officer, route, ctx.permMatrix, ctx.roles, ctx.ranks)) {
    route = "dashboard";
    window.location.hash = "#dashboard";
  }

  if (!force && route === currentRoute) return;
  currentRoute = route;

  cleanupAll();

  document.querySelectorAll(".nav-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.route === route);
  });

  // Effacer le badge non-lu quand on ouvre l'Intranet Privé
  if (route === "intranet") {
    const dot = document.getElementById("dm-unread-dot");
    if (dot) dot.classList.add("hidden");
  }

  titleEl.textContent = ROUTE_TITLES[route];

  switch (route) {
    case "dashboard":  renderDashboard(container, ctx);  break;
    case "dispatch":   renderDispatch(container, ctx);   break;
    case "map":        renderMap(container, ctx);        break;
    case "justice":    renderJustice(container, ctx);    break;
    case "ppa":        renderPpa(container, ctx);        break;
    case "stats":      renderStats(container, ctx);      break;
    case "recruitment":renderRecruitment(container, ctx);break;
    case "comms":      renderComms(container, ctx);      break;
    case "intranet":   renderIntranet(container, ctx);   break;
    case "evidence":   renderEvidence(container, ctx);   break;
    case "complaints": renderComplaints(container, ctx); break;
    case "seizures":   renderSeizures(container, ctx);   break;
    case "gangs":      renderGangs(container, ctx);      break;
    case "citizens":   renderCitizens(container, ctx);   break;
    case "registry":   renderRegistry(container, ctx);   break;
    case "reports":    renderReports(container, ctx);    break;
    case "discipline": renderDiscipline(container, ctx); break;
    case "absences":   renderAbsences(container, ctx);   break;
    case "manual":     renderManual(container, ctx);     break;
    case "admin":      renderAdmin(container, ctx);      break;
  }
}

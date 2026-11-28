// Routeur SPA léger pour le MDT
import { renderDashboard, cleanupDashboard } from "../modules/dashboard.js";
import { renderAdmin } from "../modules/admin.js";
import { renderPlaceholder } from "../modules/placeholders.js";

const ROUTE_TITLES = {
  dashboard: "Tableau de bord — Vue Opérationnelle",
  dispatch:  "Dispatch & Appels 911",
  citizens:  "Base Citoyens & Casiers",
  registry:  "Registre Armes & Véhicules",
  reports:   "Rapports & Code Pénal",
  manual:    "Manuel de Police LSPD",
  admin:     "Administration & Effectifs"
};

export function initRouter(currentOfficer) {
  const container = document.getElementById("view-container");
  const titleEl = document.getElementById("topbar-title");

  const navigate = () => {
    const hash = (window.location.hash || "#dashboard").replace("#", "");
    const route = ROUTE_TITLES[hash] ? hash : "dashboard";

    cleanupDashboard();

    // Mise à jour de la sidebar active
    document.querySelectorAll(".nav-item").forEach((el) => {
      el.classList.toggle("active", el.dataset.route === route);
    });

    titleEl.textContent = ROUTE_TITLES[route];

    switch (route) {
      case "dashboard":
        renderDashboard(container, currentOfficer);
        break;
      case "admin":
        renderAdmin(container, currentOfficer);
        break;
      default:
        renderPlaceholder(container, route);
        break;
    }
  };

  window.addEventListener("hashchange", navigate);
  navigate();
}

// Vues préparées pour les Blocs 2, 3 et 4
const MODULE_INFO = {
  citizens: {
    title: "Base Citoyens, Casiers & Mandats (BOLO)",
    bloc: "Bloc 2",
    desc: "Recherche d'identité, photos (mugshots), historique judiciaire complet, avis de recherche et mandats d'arrêt actifs."
  },
  registry: {
    title: "Registre Armes & Véhicules",
    bloc: "Bloc 2",
    desc: "Enregistrement des armes par numéro de série, vérification des permis de port d'arme, plaques d'immatriculation et signalements de vols."
  },
  dispatch: {
    title: "Central Dispatch & Appels 911",
    bloc: "Bloc 3",
    desc: "Création et suivi des appels d'urgence 911 en temps réel, assignation des patrouilles et historique des interventions."
  },
  reports: {
    title: "Rapports d'Intervention & Code Pénal",
    bloc: "Bloc 3",
    desc: "Rédaction de rapports liés aux fiches suspects, saisie d'objets et calculateur automatique d'amendes et peines de prison."
  },
  manual: {
    title: "Manuel & Procédures LSPD",
    bloc: "Bloc 4",
    desc: "Guide complet des policiers : codes radio (10-codes), procédures d'arrestation, droits Miranda, hiérarchie (éditable par les Hauts Gradés)."
  }
};

export function renderPlaceholder(container, routeKey) {
  const info = MODULE_INFO[routeKey] || {
    title: "Module",
    bloc: "À venir",
    desc: "Ce module sera activé dans la prochaine mise à jour."
  };

  container.innerHTML = `
    <div class="panel">
      <div class="placeholder-box">
        <span class="badge-pill gold" style="margin-bottom: 14px;">PRÉVU DANS LE ${info.bloc.toUpperCase()}</span>
        <h3>${info.title}</h3>
        <p>${info.desc}</p>
        <p style="font-size: 0.82rem; color: var(--text-muted);">
          Le socle Firebase, l'authentification et les permissions sont déjà actifs. Ce module viendra se brancher ici automatiquement.
        </p>
      </div>
    </div>
  `;
}

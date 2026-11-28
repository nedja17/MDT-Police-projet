// Hiérarchie LSPD & Permissions (extensible pour LSSD/Sheriff plus tard)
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
  { id: "cadet",       label: "Cadet",                level: 1,  badge: "CDT",  perms: { patrol: true,  warrants: false, deleteRecords: false, editManual: false, admin: false } },
  { id: "officer_1",   label: "Police Officer I",     level: 2,  badge: "PO-I", perms: { patrol: true,  warrants: false, deleteRecords: false, editManual: false, admin: false } },
  { id: "officer_2",   label: "Police Officer II",    level: 3,  badge: "PO-II",perms: { patrol: true,  warrants: true,  deleteRecords: false, editManual: false, admin: false } },
  { id: "officer_3",   label: "Police Officer III",   level: 4,  badge: "PO-III",perms:{ patrol: true,  warrants: true,  deleteRecords: false, editManual: false, admin: false } },
  { id: "slo",         label: "Senior Lead Officer",  level: 5,  badge: "SLO",  perms: { patrol: true,  warrants: true,  deleteRecords: false, editManual: false, admin: false } },
  { id: "sergeant",    label: "Sergeant",             level: 6,  badge: "SGT",  perms: { patrol: true,  warrants: true,  deleteRecords: true,  editManual: true,  admin: false } },
  { id: "lieutenant",  label: "Lieutenant",           level: 7,  badge: "LT",   perms: { patrol: true,  warrants: true,  deleteRecords: true,  editManual: true,  admin: true  } },
  { id: "captain",     label: "Captain",              level: 8,  badge: "CPT",  perms: { patrol: true,  warrants: true,  deleteRecords: true,  editManual: true,  admin: true  } },
  { id: "deputy_chief",label: "Deputy Chief",         level: 9,  badge: "DC",   perms: { patrol: true,  warrants: true,  deleteRecords: true,  editManual: true,  admin: true  } },
  { id: "chief",       label: "Chief of Police",      level: 10, badge: "COP",  perms: { patrol: true,  warrants: true,  deleteRecords: true,  editManual: true,  admin: true  } }
];

export const RADIO_STATUSES = [
  { code: "10-8",  label: "10-8 | En patrouille",    color: "green"  },
  { code: "10-6",  label: "10-6 | Occupé / Inter",   color: "amber"  },
  { code: "10-15", label: "10-15 | Transport suspect",color: "blue"  },
  { code: "10-7",  label: "10-7 | Hors service",     color: "gray"   },
  { code: "10-99", label: "10-99 | URGENCE AGENT",   color: "red"    }
];

export function getRankById(rankId) {
  return LSPD_RANKS.find(r => r.id === rankId) || LSPD_RANKS[0];
}

export function hasPermission(officerProfile, permKey) {
  if (!officerProfile) return false;
  const rank = getRankById(officerProfile.rankId);
  return Boolean(rank?.perms?.[permKey]);
}

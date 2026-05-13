export type PageTitle = { title: string; description?: string };

const MAP: { match: RegExp; title: string; description?: string }[] = [
  { match: /^\/dashboard/, title: "Dashboard", description: "Klärungs-Queue & KPIs" },
  { match: /^\/termine\/[^/]+$/, title: "Termin-Details" },
  { match: /^\/termine/, title: "Termine" },
  { match: /^\/patienten\/[^/]+$/, title: "Patient" },
  { match: /^\/patienten/, title: "Patienten" },
  { match: /^\/mitarbeiter\/[^/]+$/, title: "Mitarbeiter" },
  { match: /^\/mitarbeiter/, title: "Mitarbeiter" },
  { match: /^\/karte\/mitarbeiter/, title: "Tagesroute" },
  { match: /^\/karte/, title: "Routen-Karte" },
  { match: /^\/settings\/qualifikationen/, title: "Qualifikationen" },
  { match: /^\/settings\/anstellungsarten/, title: "Anstellungsarten" },
  { match: /^\/settings\/scoring/, title: "Score-Konfiguration" },
  { match: /^\/settings/, title: "Einstellungen" },
  { match: /^\/team/, title: "Team" },
  { match: /^\/audit/, title: "Audit-Log" },
  { match: /^\/me\/heute/, title: "Mein Tagesplan" },
  { match: /^\/me\/woche/, title: "Meine Woche" },
  { match: /^\/me/, title: "Mein Bereich" },
  { match: /^\/admin\/tenants/, title: "Standorte" },
  { match: /^\/admin\/users/, title: "Benutzer" },
  { match: /^\/admin\/cache/, title: "Cache-Verwaltung" },
  { match: /^\/admin\/global/, title: "Globale Auswertungen" },
  { match: /^\/admin/, title: "Plattform-Admin" },
];

export function titleFromPath(path: string): PageTitle {
  const p = path.split("?")[0] ?? path;
  for (const e of MAP) {
    if (e.match.test(p)) return { title: e.title, description: e.description };
  }
  return { title: "Alltagsbegleiter Planung" };
}

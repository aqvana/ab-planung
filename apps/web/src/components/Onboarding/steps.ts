/**
 * Schritte für die Einführungs-Tour.
 *
 * Anker werden per [data-tour="key"] im DOM gefunden. Liegt der Anker auf einer
 * anderen Seite, setzt navigateTo den Pfad — die Tour ruft die Seite vor dem
 * Schritt auf.
 */

export type Placement = "top" | "bottom" | "left" | "right" | "center";

export type TourStep = {
  key: string;
  /** Welche Seite muss aufgerufen werden, damit der Anker sichtbar ist. */
  navigateTo?: string;
  /** CSS-Selektor oder data-tour-Schlüssel. */
  anchor?: string;
  /** Wenn kein Anker: zentriertes Fenster. */
  placement?: Placement;
  title: string;
  body: string;
  /** Optionaler Beschriftungstext für den Weiter-Schalter. */
  ctaLabel?: string;
};

export type TourRole = "OWNER" | "PLANER" | "PFLEGER" | "PLATFORM_ADMIN";

/* ─── Planer-Tour ─────────────────────────────────────────────────────────── */

const PLANER_STEPS: TourStep[] = [
  {
    key: "welcome",
    placement: "center",
    title: "Willkommen in der Einsatzplanung",
    body: "Eine kurze Einführung in die wichtigsten Bereiche, ungefähr 90 Sekunden. Du kannst die Tour jederzeit über das Fragezeichen oben rechts erneut starten.",
    ctaLabel: "Tour starten",
  },
  {
    key: "sidebar",
    navigateTo: "/dashboard",
    anchor: '[data-tour="sidebar"]',
    placement: "right",
    title: "Deine Werkzeuge in der Seitenleiste",
    body: "Dashboard, Termine, Patienten, Mitarbeiter und Routen sind nur einen Klick entfernt. Das Standort-Kürzel oben (zum Beispiel BERLIN) zeigt dir, in welchem Bereich du gerade arbeitest.",
  },
  {
    key: "dashboard-kennzahlen",
    navigateTo: "/dashboard",
    anchor: '[data-tour="klaerung-queue"]',
    placement: "bottom",
    title: "Übersicht und Klärungs-Liste",
    body: "Die Kennzahlen oben zeigen dir, wie viele Patienten und Mitarbeiter aktiv sind, wie viele Termine offen sind und wie viele Entwürfe noch auf deine Freigabe warten. Die Klärungs-Liste darunter sammelt Termine, die deine Aufmerksamkeit brauchen — Feiertage, Ausfälle, Überlastung — mit jeweils einem konkreten Vorschlag.",
  },
  {
    key: "termine-list",
    navigateTo: "/termine",
    anchor: '[data-tour="termine-page"]',
    placement: "bottom",
    title: "Alle Termine im Blick",
    body: "Wechsle zwischen Wochen- und Listenansicht. Filtere nach Status (Offen, Entwurf, Eingeplant, …) und nach Ampel (Rot, Gelb, Grün). In der Listenansicht kannst du zusätzlich auf einen Spaltenkopf klicken, um danach zu sortieren. Ein Klick auf einen Termin öffnet ein Schnellfenster mit der Mehrfach-Bewertung — du siehst sofort die drei besten Mitarbeiter mit Anfahrtszeit und Bewertung.",
  },
  {
    key: "workflow",
    navigateTo: "/termine",
    placement: "center",
    title: "Ablauf: Entwurf zuerst, dann freigeben",
    body: "Wichtig zu verstehen: Wenn du einen Mitarbeiter zuweist, wird der Termin zuerst als Entwurf gespeichert (lila Markierung). Der Mitarbeiter sieht davon noch nichts. Erst wenn du den Termin freigibst, wird er eingeplant (grüne Markierung) und der Mitarbeiter wird per E-Mail benachrichtigt. So kannst du in Ruhe planen, Mitarbeiter wechseln oder Zeiten anpassen, bevor etwas verbindlich wird.",
  },
  {
    key: "termine-erstellen",
    navigateTo: "/termine",
    anchor: '[data-tour="termine-erstellen"]',
    placement: "left",
    title: "Termine anlegen",
    body: "Wähle einen Patienten — das System erkennt das wiederkehrende Muster aus der Historie (zum Beispiel Montag und Donnerstag um 10 Uhr für 45 Minuten). Die automatische Zuweisung schlägt pro Termin den passendsten Mitarbeiter vor. Beim Speichern werden Entwürfe erzeugt, die du anschließend einzeln oder gesammelt freigeben kannst.",
  },
  {
    key: "karte",
    navigateTo: "/karte",
    anchor: '[data-tour="karte-page"]',
    placement: "bottom",
    title: "Routen-Karte",
    body: "Tagestouren aller Mitarbeiter auf einer Karte mit echten Strecken. Gestrichelte Linien sind Entwurfs-Touren, durchgezogene sind freigegeben. Klick auf einen Mitarbeiter in der Liste links, um nur seine Tour anzuzeigen.",
  },
  {
    key: "search",
    anchor: '[data-tour="search"]',
    placement: "bottom",
    title: "Globale Suche",
    body: "Mit Strg + K (oder Cmd + K) öffnest du die Suche von überall. Tippe einen Namen, eine Adresse oder eine Kundennummer ein — Patienten, Mitarbeiter und Termine erscheinen sofort.",
  },
  {
    key: "theme",
    anchor: '[data-tour="theme"]',
    placement: "bottom",
    title: "Helles oder dunkles Erscheinungsbild",
    body: "Tagsüber heller, abends dunkler — der Wechsel passt sofort alle Farben an, ohne dass die Seite neu geladen werden muss.",
  },
  {
    key: "help",
    anchor: '[data-tour="help"]',
    placement: "bottom",
    title: "Hilfe und Tour erneut starten",
    body: "Über das Fragezeichen hier oben kannst du diese Tour jederzeit erneut starten. Neue Funktionen erscheinen hier künftig als Hinweis.",
  },
  {
    key: "done",
    placement: "center",
    title: "Bereit zum Planen",
    body: "Das war's. Ein Tipp zum Einstieg: Fang beim Dashboard an — die Klärungs-Liste zeigt dir sofort, wo Handlungsbedarf besteht. Viel Erfolg!",
    ctaLabel: "Loslegen",
  },
];

/* ─── Inhaberinnen-/Inhaber-Tour: alles vom Planer + zusätzliche Schritte ─ */

const OWNER_STEPS: TourStep[] = [
  ...PLANER_STEPS.slice(0, -1),
  {
    key: "team",
    navigateTo: "/team",
    anchor: '[data-tour="team-link"]',
    placement: "right",
    title: "Team verwalten",
    body: "Hier lädst du Inhaber, Planung und Pflegekräfte ein. Trag Vorname, Nachname und E-Mail ein und wähl die Rolle. Pflegekräfte werden automatisch mit einem Mitarbeiter-Eintrag im Standort verknüpft — fehlt der Eintrag, leitet das System dich direkt zum Stammdaten-Formular weiter.",
  },
  {
    key: "owner-settings",
    navigateTo: "/settings/qualifikationen",
    anchor: '[data-tour="settings-link"]',
    placement: "right",
    title: "Einstellungen (nur für Inhaber)",
    body: "Qualifikationen, Anstellungsarten und die Bewertungs-Konfiguration pflegst du hier. Für die Bewertung gibt es drei Voreinstellungen — meistens reicht die ausgewogene. Im Archiv-Bereich findest du archivierte Patienten, Mitarbeiter und Termine und kannst sie bei Bedarf wiederherstellen.",
  },
  {
    key: "audit",
    navigateTo: "/audit",
    anchor: '[data-tour="audit-link"]',
    placement: "right",
    title: "Protokoll",
    body: "Jede wichtige Änderung wird hier festgehalten — wer hat wann was geändert. Bei Nachfragen zum Datenschutz oder bei einem Vorfall ist das deine Quelle.",
  },
  {
    key: "done",
    placement: "center",
    title: "Bereit zum Verwalten",
    body: "Du hast alle Werkzeuge gesehen. Tipp: Lege zuerst die Qualifikationen und Anstellungsarten an, dann ein paar Mitarbeiter über den Team-Bereich — danach kannst du loslegen.",
    ctaLabel: "Loslegen",
  },
];

/* ─── Pflegekraft-Tour ────────────────────────────────────────────────────── */

const PFLEGER_STEPS: TourStep[] = [
  {
    key: "welcome",
    placement: "center",
    title: "Willkommen in deiner Tagesplan-Ansicht",
    body: "Eine kurze Einführung, ungefähr 30 Sekunden. Du siehst hier nur deine eigenen, von der Planung freigegebenen Termine.",
    ctaLabel: "Tour starten",
  },
  {
    key: "heute",
    navigateTo: "/me/heute",
    anchor: '[data-tour="heute"]',
    placement: "bottom",
    title: "Deine Termine heute",
    body: "Pro Termin siehst du Uhrzeit, Patient, Adresse mit Telefonnummer und wichtige Hinweise. Es werden nur freigegebene Termine angezeigt — Entwürfe der Planung sind für dich unsichtbar.",
  },
  {
    key: "woche",
    navigateTo: "/me/woche",
    anchor: '[data-tour="woche"]',
    placement: "bottom",
    title: "Diese Woche",
    body: "Die Wochenübersicht zeigt alle deine freigegebenen Einsätze. So weißt du auch vorab, was auf dich zukommt.",
  },
  {
    key: "ausfall",
    navigateTo: "/me/heute",
    placement: "center",
    title: "Ausfall melden",
    body: "Kannst du einen Termin nicht wahrnehmen — Krankheit, Patient nicht erreichbar, …? Tippe auf den Termin und wähle die Funktion Ausfall melden mit einem kurzen Grund. Das System informiert die Planung sofort, sie kümmern sich um Ersatz.",
  },
  {
    key: "notiz",
    navigateTo: "/me/heute",
    placement: "center",
    title: "Notiz hinterlassen",
    body: "Du kannst nach einem Termin direkt eine Notiz hinterlegen — zum Beispiel dass der Patient heute besonders kraftlos war. Die Planung sieht das beim nächsten Aufruf des Termins.",
  },
  {
    key: "done",
    placement: "center",
    title: "Du bist startklar",
    body: "Bei Fragen wende dich an deine Planung. Viel Erfolg und schöne Touren!",
    ctaLabel: "Loslegen",
  },
];

export function getStepsForRole(role: TourRole): TourStep[] {
  switch (role) {
    case "OWNER":
      return OWNER_STEPS;
    case "PLANER":
      return PLANER_STEPS;
    case "PFLEGER":
      return PFLEGER_STEPS;
    default:
      return PLANER_STEPS;
  }
}

/**
 * Schlüssel im localStorage — pro Rolle eigener Schlüssel, sodass die Tour
 * nach einem Rollenwechsel erneut gezeigt wird.
 *
 * Versionsnummer im Schlüssel: hochzählen, wenn die Tour-Schritte sich
 * inhaltlich ändern, damit bestehende Konten die neue Version automatisch
 * sehen.
 */
const TOUR_VERSION = 4;
export function lsKey(globalUserId: string, role: TourRole): string {
  return `abp-onboarding:v${TOUR_VERSION}:${role}:${globalUserId}`;
}

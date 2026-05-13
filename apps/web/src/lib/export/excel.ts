/**
 * Excel-Export-Builder fuer Routenplan + Wochenkalender.
 *
 * Pure-Functions: bekommen die Termine als Input, returnen Workbook-Bytes.
 * Bewusst PII-arm — KEINE Telefon-Nummern, KEIN Pflegegrad, KEINE
 * Besonderheiten, KEIN Score/Ampel. Die Excel-Datei darf in eine Tasche
 * gesteckt werden, ohne dass sensible Daten leaken.
 */

import ExcelJS from "exceljs";

const BRAND_ACCENT = "FF1F8AA0"; // ARGB
const BRAND_BG = "FFEEF3F5";

export type RoutenplanRow = {
  start: Date;
  ende: Date;
  patientName: string;
  adresse: string;
  dauerMinuten: number;
  wegzeitMinuten: number | null;
};

export type RoutenplanInput = {
  mitarbeiterName: string;
  standortName: string;
  von: Date;
  bis: Date;
  rows: RoutenplanRow[];
};

export async function buildRoutenplan(
  input: RoutenplanInput,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ab-planung";
  wb.created = new Date();
  wb.title = `Routenplan ${input.mitarbeiterName}`;

  const ws = wb.addWorksheet("Routenplan", {
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true },
  });

  // Branding-Header
  ws.mergeCells("A1:G1");
  const titleCell = ws.getCell("A1");
  titleCell.value = `Routenplan · ${input.mitarbeiterName}`;
  titleCell.font = { name: "Calibri", size: 16, bold: true, color: { argb: BRAND_ACCENT } };
  titleCell.alignment = { vertical: "middle" };
  ws.getRow(1).height = 26;

  ws.mergeCells("A2:G2");
  const metaCell = ws.getCell("A2");
  metaCell.value = `${input.standortName} · ${formatDate(input.von)} – ${formatDate(input.bis)}`;
  metaCell.font = { name: "Calibri", size: 10, color: { argb: "FF6A8A92" } };
  ws.getRow(2).height = 18;

  // Spalten-Headers (Zeile 4)
  ws.getRow(4).values = [
    "Datum",
    "Start",
    "Ende",
    "Patient",
    "Adresse",
    "Dauer (min)",
    "Wegzeit (min)",
  ];
  const headerRow = ws.getRow(4);
  headerRow.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: BRAND_ACCENT },
    };
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      bottom: { style: "thin", color: { argb: BRAND_ACCENT } },
    };
  });
  headerRow.height = 22;

  // Spaltenbreiten
  ws.columns = [
    { width: 14 },
    { width: 9 },
    { width: 9 },
    { width: 26 },
    { width: 40 },
    { width: 11 },
    { width: 13 },
  ];

  // Datenzeilen
  const rowsSorted = [...input.rows].sort(
    (a, b) => a.start.getTime() - b.start.getTime(),
  );
  let lastDay = "";
  let rowIdx = 5;
  for (const r of rowsSorted) {
    const dayKey = isoDay(r.start);
    const newDay = dayKey !== lastDay;
    if (newDay && lastDay !== "") {
      // Trennzeile zwischen Tagen
      rowIdx++;
    }
    lastDay = dayKey;

    const row = ws.getRow(rowIdx);
    row.values = [
      r.start.toLocaleDateString("de-DE", {
        weekday: "short",
        day: "2-digit",
        month: "2-digit",
      }),
      formatTime(r.start),
      formatTime(r.ende),
      r.patientName,
      r.adresse,
      r.dauerMinuten,
      r.wegzeitMinuten ?? "",
    ];
    row.eachCell((cell, col) => {
      cell.font = { name: "Calibri", size: 10 };
      cell.alignment = {
        vertical: "middle",
        horizontal: col === 2 || col === 3 || col === 6 || col === 7 ? "right" : "left",
      };
      if (newDay && rowIdx > 5) {
        cell.border = {
          top: { style: "medium", color: { argb: "FFC0D2D6" } },
        };
      } else {
        cell.border = {
          bottom: { style: "thin", color: { argb: "FFDEE7E9" } },
        };
      }
      // Tag-Spalte fett
      if (col === 1 && newDay) {
        cell.font = { name: "Calibri", size: 10, bold: true };
      }
    });
    row.height = 19;
    rowIdx++;
  }

  // Footer mit Summe
  const totalDauer = rowsSorted.reduce((s, r) => s + r.dauerMinuten, 0);
  const totalWeg = rowsSorted.reduce(
    (s, r) => s + (r.wegzeitMinuten ?? 0),
    0,
  );
  rowIdx++;
  const sumRow = ws.getRow(rowIdx);
  sumRow.values = [
    `Σ ${rowsSorted.length} Termine`,
    "",
    "",
    "",
    "",
    totalDauer,
    totalWeg,
  ];
  sumRow.eachCell((cell, col) => {
    cell.font = { name: "Calibri", size: 10, bold: true };
    if (col === 6 || col === 7) {
      cell.alignment = { horizontal: "right" };
    }
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: BRAND_BG },
    };
  });

  // Header-Repeat beim Drucken
  ws.pageSetup.printTitlesRow = "1:4";

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

// ─── Wochenkalender (Pivot MA × Tag) ─────────────────────────────────────

export type WochenkalenderTermin = {
  mitarbeiterName: string;
  start: Date;
  patientName: string;
};

export type WochenkalenderInput = {
  standortName: string;
  von: Date;
  bis: Date;
  termine: WochenkalenderTermin[];
};

export async function buildWochenkalender(
  input: WochenkalenderInput,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "ab-planung";
  wb.created = new Date();

  const ws = wb.addWorksheet("Wochenplan", {
    pageSetup: { paperSize: 9, orientation: "landscape", fitToPage: true },
  });

  // Tage in der Range
  const days: Date[] = [];
  const cursor = new Date(input.von);
  cursor.setHours(0, 0, 0, 0);
  const end = new Date(input.bis);
  end.setHours(23, 59, 59, 999);
  while (cursor <= end) {
    days.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  // MA-Namen sammeln
  const maSet = new Set<string>();
  for (const t of input.termine) maSet.add(t.mitarbeiterName);
  const maNames = [...maSet].sort();

  // Pivot Map: maName -> dayKey -> Termine[]
  const pivot = new Map<string, Map<string, WochenkalenderTermin[]>>();
  for (const t of input.termine) {
    const dKey = isoDay(t.start);
    if (!pivot.has(t.mitarbeiterName)) pivot.set(t.mitarbeiterName, new Map());
    const dayMap = pivot.get(t.mitarbeiterName)!;
    if (!dayMap.has(dKey)) dayMap.set(dKey, []);
    dayMap.get(dKey)!.push(t);
  }

  // Brand-Header
  ws.mergeCells(1, 1, 1, days.length + 1);
  ws.getCell(1, 1).value = `Wochenkalender · ${input.standortName}`;
  ws.getCell(1, 1).font = { name: "Calibri", size: 16, bold: true, color: { argb: BRAND_ACCENT } };
  ws.getRow(1).height = 26;

  ws.mergeCells(2, 1, 2, days.length + 1);
  ws.getCell(2, 1).value = `${formatDate(input.von)} – ${formatDate(input.bis)}`;
  ws.getCell(2, 1).font = { name: "Calibri", size: 10, color: { argb: "FF6A8A92" } };

  // Spalten-Header (Zeile 4)
  const header = ws.getRow(4);
  header.getCell(1).value = "Mitarbeiter";
  for (let i = 0; i < days.length; i++) {
    const d = days[i]!;
    header.getCell(2 + i).value = d.toLocaleDateString("de-DE", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
    });
  }
  header.eachCell((cell) => {
    cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: BRAND_ACCENT },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
  });
  header.height = 22;

  // Spaltenbreiten
  ws.getColumn(1).width = 24;
  for (let i = 0; i < days.length; i++) ws.getColumn(2 + i).width = 22;

  // Datenzeilen pro MA
  let rowIdx = 5;
  for (const maName of maNames) {
    const row = ws.getRow(rowIdx);
    row.getCell(1).value = maName;
    row.getCell(1).font = { name: "Calibri", size: 10, bold: true };
    row.getCell(1).alignment = { vertical: "top" };

    const dayMap = pivot.get(maName) ?? new Map();
    let maxLines = 1;
    for (let i = 0; i < days.length; i++) {
      const d = days[i]!;
      const tList = (dayMap.get(isoDay(d)) ?? []).sort(
        (a: WochenkalenderTermin, b: WochenkalenderTermin) =>
          a.start.getTime() - b.start.getTime(),
      );
      const lines = tList.map(
        (t: WochenkalenderTermin) =>
          `${formatTime(t.start)} ${t.patientName}`,
      );
      const cell = row.getCell(2 + i);
      cell.value = lines.join("\n");
      cell.alignment = {
        vertical: "top",
        wrapText: true,
      };
      cell.font = { name: "Calibri", size: 9 };
      if (lines.length > maxLines) maxLines = lines.length;
    }
    row.height = Math.max(20, 14 + maxLines * 12);
    rowIdx++;
  }

  // Zebra-Streifen für Lesbarkeit
  for (let r = 5; r < 5 + maNames.length; r++) {
    if ((r - 5) % 2 === 1) {
      for (let c = 1; c <= days.length + 1; c++) {
        ws.getRow(r).getCell(c).fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: BRAND_BG },
        };
      }
    }
    // Borders
    for (let c = 1; c <= days.length + 1; c++) {
      ws.getRow(r).getCell(c).border = {
        right: { style: "thin", color: { argb: "FFDEE7E9" } },
        bottom: { style: "thin", color: { argb: "FFDEE7E9" } },
      };
    }
  }

  ws.pageSetup.printTitlesRow = "1:4";

  const ab = await wb.xlsx.writeBuffer();
  return Buffer.from(ab);
}

// ─── Helpers ─────────────────────────────────────────────────────────────

function isoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatDate(d: Date): string {
  return d.toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function formatTime(d: Date): string {
  return d.toLocaleTimeString("de-DE", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

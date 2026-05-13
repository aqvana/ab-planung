/**
 * Robust-CSV-Parser für AB-Planung Daten-Imports.
 *
 * - BOM-tolerant (﻿ wird ignoriert)
 * - Quoted Fields mit Kommas und Newlines innen
 * - "" escape innerhalb von Quotes
 * - Header-Detection auf erster Zeile
 * - Returnt Array<Record<string, string>>
 *
 * Implementiert als kleine State-Machine, kein externer Dependency-Bedarf.
 */

import { readFileSync } from "node:fs";

export type CsvRow = Record<string, string>;

export function parseCsv(text: string): { headers: string[]; rows: CsvRow[] } {
  // BOM strippen
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);

  const records = tokenize(text);
  if (records.length === 0) return { headers: [], rows: [] };

  const headers = records[0]!.map((h) => h.trim());
  const rows: CsvRow[] = [];
  for (let r = 1; r < records.length; r++) {
    const fields = records[r]!;
    // Komplett-leere Zeile (z.B. EOF) skippen
    if (fields.length === 1 && fields[0] === "") continue;
    const row: CsvRow = {};
    for (let c = 0; c < headers.length; c++) {
      row[headers[c]!] = (fields[c] ?? "").trim();
    }
    rows.push(row);
  }
  return { headers, rows };
}

/**
 * State-Machine CSV-Tokenizer. Returnt Array<Array<string>> — ein Sub-Array
 * pro Logical-Row (multi-line quoted fields zählen als 1 Row).
 */
function tokenize(text: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let i = 0;
  const len = text.length;

  while (i < len) {
    const ch = text[i]!;

    if (inQuotes) {
      if (ch === '"') {
        // Lookahead: doppelter Quote = escape
        if (i + 1 < len && text[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        // Single Quote → Quotes-Bereich Ende
        inQuotes = false;
        i++;
        continue;
      }
      // Innerhalb Quotes: alles akzeptieren (auch \n, ,)
      field += ch;
      i++;
      continue;
    }

    // Außerhalb Quotes
    if (ch === '"') {
      inQuotes = true;
      i++;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      i++;
      continue;
    }
    if (ch === "\r") {
      // CRLF: \r überspringen, \n triggert Row-Ende
      i++;
      continue;
    }
    if (ch === "\n") {
      row.push(field);
      out.push(row);
      row = [];
      field = "";
      i++;
      continue;
    }
    field += ch;
    i++;
  }

  // Letztes Feld + letzte Row
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    out.push(row);
  }
  return out;
}

/** Convenience: liest direkt aus Datei. */
export function parseCsvFile(path: string): { headers: string[]; rows: CsvRow[] } {
  return parseCsv(readFileSync(path, "utf-8"));
}

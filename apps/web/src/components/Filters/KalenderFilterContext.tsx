"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";

type Ctx = {
  q: string;
  setQ: (v: string) => void;
  /** Prüft, ob ein Termin-Eintrag zum aktuellen Filter passt. */
  matches: (...searchableFields: (string | null | undefined)[]) => boolean;
};

const KalenderFilterCtx = createContext<Ctx | null>(null);

export function KalenderFilterProvider({
  children,
  initialQ = "",
}: {
  children: ReactNode;
  initialQ?: string;
}) {
  const [q, setQ] = useState(initialQ);

  const matches = useCallback(
    (...fields: (string | null | undefined)[]): boolean => {
      return tokenMatch(q, fields);
    },
    [q],
  );

  return (
    <KalenderFilterCtx.Provider value={{ q, setQ, matches }}>
      {children}
    </KalenderFilterCtx.Provider>
  );
}

export function useKalenderFilter(): Ctx {
  const ctx = useContext(KalenderFilterCtx);
  if (!ctx) {
    // No-op-Fallback wenn Provider fehlt (z. B. /me/heute) — verhindert Crashes
    return {
      q: "",
      setQ: () => {},
      matches: () => true,
    };
  }
  return ctx;
}

/**
 * Token-Match-Suche:
 *
 * - Query wird an Whitespace gesplittet, jedes Token wird einzeln gegen den
 *   zusammengesetzten Haystack (alle Felder ohne Trenner gejoined) geprüft.
 * - Case-insensitive.
 * - „müller helmut" matcht „Müller, Helmut", „Helmut Müller", „Müller, Anita Helmut Schmidt", etc.
 * - „mül helm" matcht auch (Substring pro Token).
 * - Leere Query → alle Treffer (true).
 */
export function tokenMatch(
  query: string,
  fields: (string | null | undefined)[],
): boolean {
  const q = query.toLowerCase().trim();
  if (q.length === 0) return true;
  const tokens = q.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  // Trenner Leerzeichen + Komma + Punkt entfernen sodass „Müller, Helmut" als
  // „müller helmut" durchsuchbar wird.
  const haystack = fields
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/[,.]/g, " ")
    .replace(/\s+/g, " ");
  return tokens.every((t) => haystack.includes(t));
}

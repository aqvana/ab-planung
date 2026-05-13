import { describe, it, expect } from "vitest";
import { generateSerieDates, isWeekend, isoDate, nextWeekday } from "../date";

describe("date helpers", () => {
  it("recognises weekends", () => {
    expect(isWeekend(new Date("2026-05-09"))).toBe(true); // Sa
    expect(isWeekend(new Date("2026-05-10"))).toBe(true); // So
    expect(isWeekend(new Date("2026-05-11"))).toBe(false); // Mo
  });

  it("nextWeekday rolls weekend → Mo", () => {
    expect(isoDate(nextWeekday(new Date("2026-05-09")))).toBe("2026-05-11");
    expect(isoDate(nextWeekday(new Date("2026-05-10")))).toBe("2026-05-11");
    expect(isoDate(nextWeekday(new Date("2026-05-11")))).toBe("2026-05-11");
  });
});

describe("generateSerieDates", () => {
  it("generates Mo+Do bi-weekly for 1 month", () => {
    const beginn = new Date("2026-05-04"); // Mo
    const ende = new Date("2026-05-31");
    const result = generateSerieDates({
      beginn,
      ende,
      intervallWochen: 2,
      wochentage: [1, 4], // Mo + Do
    });
    const isos = result.map((r) => isoDate(r.date));
    // Wochen mit Termin: 04.05. (Mo), 07.05. (Do), 18.05. (Mo), 21.05. (Do)
    expect(isos).toEqual(["2026-05-04", "2026-05-07", "2026-05-18", "2026-05-21"]);
  });

  it("flags feiertag dates", () => {
    const beginn = new Date("2026-04-27");
    const ende = new Date("2026-05-08");
    const result = generateSerieDates({
      beginn,
      ende,
      intervallWochen: 1,
      wochentage: [5], // Fr
      feiertage: new Set(["2026-05-01"]),
    });
    expect(result).toHaveLength(2);
    expect(isoDate(result[0]!.date)).toBe("2026-05-01");
    expect(result[0]!.fallsOnFeiertag).toBe(true);
    expect(result[1]!.fallsOnFeiertag).toBe(false);
  });
});

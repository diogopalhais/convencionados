import { describe, expect, it } from "vitest";
import { formatEuro, formatKm, formatPct } from "../src/format";
import { isPostalCode } from "../src/geo";

describe("formatos portugueses", () => {
  it("usa vírgula decimal e espaço não separável", () => {
    expect(formatPct(99.4)).toBe("99,4%");
    expect(formatPct(100)).toBe("100%");
    expect(formatKm(0.366)).toBe("366\u00a0m");
    expect(formatKm(1.25)).toMatch(/^1,[23]\u00a0km$/);
    expect(formatKm(12.6)).toBe("13\u00a0km");
    expect(formatEuro(3.5)).toMatch(/^3,50\s€$/);
  });
});

describe("isPostalCode", () => {
  it("aceita 4 ou 7 dígitos, com ou sem hífen", () => {
    for (const ok of ["1000", "1000-001", "1000001", " 1000-001 "])
      expect(isPostalCode(ok)).toBe(true);
    for (const bad of ["", "12", "1000-", "1000-01", "lisboa"])
      expect(isPostalCode(bad)).toBe(false);
  });
});

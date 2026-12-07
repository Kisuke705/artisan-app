import { describe, expect, it } from "vitest";
import { ajusterTaux, regimesPossibles, tauxPourNouvelleLigne } from "../regime";

describe("taux selon le régime du devis", () => {
  it("nouvelle ligne", () => {
    expect(tauxPourNouvelleLigne("normal", "assujetti", true)).toBe(6);
    expect(tauxPourNouvelleLigne("normal", "assujetti", null)).toBe(21);
    expect(tauxPourNouvelleLigne("autoliquidation", "assujetti", true)).toBe(0);
    expect(tauxPourNouvelleLigne("franchise", "franchise", true)).toBe(0);
  });

  it("passer en autoliquidation met toutes les lignes à 0 %", () => {
    const lignes = [{ taux_tva: 21 as const }, { taux_tva: 6 as const }];
    expect(ajusterTaux(lignes, "autoliquidation", "assujetti", true).map((l) => l.taux_tva)).toEqual([0, 0]);
  });

  it("revenir au régime normal redonne le taux proposé aux lignes à 0 %, sans toucher les autres", () => {
    const lignes = [{ taux_tva: 0 as const }, { taux_tva: 21 as const }];
    expect(ajusterTaux(lignes, "normal", "assujetti", true).map((l) => l.taux_tva)).toEqual([6, 21]);
    expect(ajusterTaux(lignes, "normal", "assujetti", false).map((l) => l.taux_tva)).toEqual([21, 21]);
  });

  it("une entreprise en franchise n'a qu'un régime possible", () => {
    expect(regimesPossibles("franchise")).toEqual(["franchise"]);
    expect(regimesPossibles("assujetti")).toEqual(["normal", "autoliquidation"]);
  });
});

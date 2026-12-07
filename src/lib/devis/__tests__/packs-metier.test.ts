import { describe, expect, it } from "vitest";
import { schemaPrestation } from "@/lib/validation/intervention";
import { cleDescription, LISTE_METIERS, PACKS_METIER, prestationsAImporter } from "../packs-metier";

describe("packs métier", () => {
  it("chaque métier a au moins 10 prestations valides, sans doublon", () => {
    for (const metier of LISTE_METIERS) {
      const { prestations } = PACKS_METIER[metier];
      expect(prestations.length, metier).toBeGreaterThanOrEqual(10);
      const cles = prestations.map((p) => cleDescription(p.description));
      expect(new Set(cles).size, metier).toBe(cles.length);
      for (const p of prestations) {
        const verif = schemaPrestation.safeParse({
          description: p.description, unite: p.unite, prix_unitaire_htva: p.prix, domaine: p.domaine ?? "",
        });
        expect(verif.success, `${metier} : ${p.description}`).toBe(true);
        expect(p.prix, p.description).toBeGreaterThan(0);
      }
    }
  });

  it("chaque pack contient le déplacement et la main d'œuvre, communs à tous les domaines", () => {
    for (const metier of LISTE_METIERS) {
      const communes = PACKS_METIER[metier].prestations.filter((p) => p.domaine === null).map((p) => p.unite);
      expect(communes).toEqual(["forfait", "heure"]);
    }
  });

  it("n'importe pas une prestation déjà présente (majuscules et accents ignorés)", () => {
    const aImporter = prestationsAImporter("plombier", ["DEPLACEMENT", "main d'oeuvre", "Débouchage  canalisation"]);
    const descriptions = aImporter.map((p) => p.description);
    expect(descriptions).not.toContain("Déplacement");
    expect(descriptions).not.toContain("Main d'œuvre");
    expect(descriptions).not.toContain("Débouchage canalisation");
    expect(descriptions).toContain("Recherche de fuite");
  });

  it("importer deux fois le même pack ne fait rien la deuxième fois", () => {
    const premier = prestationsAImporter("serrurier", []);
    expect(prestationsAImporter("serrurier", premier.map((p) => p.description))).toEqual([]);
  });
});

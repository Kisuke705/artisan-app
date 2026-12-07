import { describe, expect, it } from "vitest";
import { erreursParChamp } from "../formulaire";
import { schemaFinalisationDevis, schemaReglagesDevis, schemaReponseClient } from "../devis";

describe("schemaFinalisationDevis", () => {
  it("lit le formulaire", () => {
    expect(
      schemaFinalisationDevis.parse({ objet: " Chauffe-eau ", regime_tva: "normal", attestation_tva_6: "on", validite_jours: "30", notes: "" }),
    ).toEqual({ objet: "Chauffe-eau", regime_tva: "normal", attestation_tva_6: true, validite_jours: 30, notes: null });
  });

  it("refuse une validité hors limites", () => {
    const r = schemaFinalisationDevis.safeParse({ regime_tva: "normal", validite_jours: "3" });
    expect(erreursParChamp(r.error!)).toEqual({ validite_jours: "Entre 7 et 180 jours." });
  });
});

describe("schemaReglagesDevis", () => {
  it("accepte J+3 / J+7", () => {
    expect(
      schemaReglagesDevis.parse({ validite_devis_jours: "30", relances_actives: "on", relance_1_jours: "3", relance_2_jours: "7" }),
    ).toEqual({ validite_devis_jours: 30, relances_actives: true, relance_1_jours: 3, relance_2_jours: 7 });
  });

  it("la 2e relance doit suivre la 1re", () => {
    const r = schemaReglagesDevis.safeParse({ validite_devis_jours: "30", relance_1_jours: "7", relance_2_jours: "7" });
    expect(erreursParChamp(r.error!)).toEqual({ relance_2_jours: "La 2e relance doit venir après la 1re." });
  });
});

describe("schemaReponseClient", () => {
  it("accepter exige le nom et la case « Bon pour accord »", () => {
    const r = schemaReponseClient.safeParse({ reponse: "accepte", nom: " " });
    expect(erreursParChamp(r.error!)).toEqual({
      nom: "Indiquez votre nom pour accepter le devis.",
      accord: "Cochez la case « Bon pour accord ».",
    });
    expect(schemaReponseClient.safeParse({ reponse: "accepte", nom: "Anne", accord: "on" }).success).toBe(true);
  });

  it("une question doit avoir un message ; un refus peut être anonyme", () => {
    expect(schemaReponseClient.safeParse({ reponse: "question", nom: "Anne" }).success).toBe(false);
    expect(schemaReponseClient.safeParse({ reponse: "refuse" }).success).toBe(true);
  });
});

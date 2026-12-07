import { describe, expect, it } from "vitest";
import {
  actionAFaire,
  ajouterJours,
  dateBruxelles,
  joursEntre,
  relanceDue,
  statutDevis,
  type SuiviDevis,
} from "../suivi";

const AUJOURDHUI = "2026-12-10";
const reglages = { relances_actives: true, relance_1_jours: 3, relance_2_jours: 7 };

/** Devis envoyé le 3 décembre à 10 h (heure belge), sans réponse */
const envoye: SuiviDevis = {
  statut: "envoye",
  date_echeance: "2027-01-02",
  envoye_le: "2026-12-03T09:00:00Z",
  ouvert_le: null,
  relances_envoyees: 0,
  question_en_attente: false,
};

describe("dates", () => {
  it("compte les jours de calendrier", () => {
    expect(joursEntre("2026-12-03", "2026-12-10")).toBe(7);
    expect(joursEntre("2026-12-31", "2027-01-01")).toBe(1);
    expect(joursEntre("2026-03-28", "2026-03-30")).toBe(2); // passage à l'heure d'été
  });

  it("ajoute des jours", () => {
    expect(ajouterJours("2026-12-15", 30)).toBe("2027-01-14");
  });

  it("lit la date à Bruxelles, pas en UTC", () => {
    // 23 h 30 UTC le 9 = 0 h 30 le 10 à Bruxelles
    expect(dateBruxelles("2026-12-09T23:30:00Z")).toBe("2026-12-10");
  });
});

describe("statutDevis", () => {
  it("distingue « à envoyer », « envoyé » et « vu »", () => {
    expect(statutDevis({ ...envoye, statut: "emis", envoye_le: null }, AUJOURDHUI)).toBe("a_envoyer");
    expect(statutDevis(envoye, AUJOURDHUI)).toBe("envoye");
    expect(statutDevis({ ...envoye, ouvert_le: "2026-12-04T18:00:00Z" }, AUJOURDHUI)).toBe("vu");
  });

  it("signale un devis expiré tant qu'il n'a pas de réponse", () => {
    const vieux = { ...envoye, date_echeance: "2026-12-09" };
    expect(statutDevis(vieux, AUJOURDHUI)).toBe("expire");
    expect(statutDevis({ ...vieux, statut: "accepte" }, AUJOURDHUI)).toBe("accepte");
  });

  it("un devis est encore valable le dernier jour", () => {
    expect(statutDevis({ ...envoye, date_echeance: AUJOURDHUI }, AUJOURDHUI)).toBe("envoye");
  });
});

describe("relanceDue", () => {
  it("pas de relance avant J+3", () => {
    expect(relanceDue(envoye, reglages, "2026-12-05")).toBeNull();
  });

  it("1re relance à J+3, 2e à J+7 (comptés depuis l'envoi)", () => {
    expect(relanceDue(envoye, reglages, "2026-12-06")).toEqual({ numero: 1, joursDepuisEnvoi: 3 });
    const relanceUneFois = { ...envoye, relances_envoyees: 1 };
    expect(relanceDue(relanceUneFois, reglages, "2026-12-09")).toBeNull();
    expect(relanceDue(relanceUneFois, reglages, "2026-12-10")).toEqual({ numero: 2, joursDepuisEnvoi: 7 });
  });

  it("n'insiste pas après 2 relances", () => {
    expect(relanceDue({ ...envoye, relances_envoyees: 2 }, reglages, "2026-12-30")).toBeNull();
  });

  it("ne relance pas si le client a répondu, posé une question ou si le devis a expiré", () => {
    expect(relanceDue({ ...envoye, statut: "accepte" }, reglages, AUJOURDHUI)).toBeNull();
    expect(relanceDue({ ...envoye, statut: "refuse" }, reglages, AUJOURDHUI)).toBeNull();
    expect(relanceDue({ ...envoye, question_en_attente: true }, reglages, AUJOURDHUI)).toBeNull();
    expect(relanceDue({ ...envoye, date_echeance: "2026-12-09" }, reglages, AUJOURDHUI)).toBeNull();
  });

  it("ne relance pas un devis jamais envoyé, ni si les relances sont désactivées", () => {
    expect(relanceDue({ ...envoye, statut: "emis", envoye_le: null }, reglages, AUJOURDHUI)).toBeNull();
    expect(relanceDue(envoye, { ...reglages, relances_actives: false }, AUJOURDHUI)).toBeNull();
  });

  it("respecte des délais personnalisés", () => {
    const lents = { relances_actives: true, relance_1_jours: 5, relance_2_jours: 12 };
    expect(relanceDue(envoye, lents, "2026-12-07")).toBeNull();
    expect(relanceDue(envoye, lents, "2026-12-08")?.numero).toBe(1);
  });
});

describe("actionAFaire", () => {
  it("donne la priorité à la question du client", () => {
    expect(actionAFaire({ ...envoye, question_en_attente: true }, reglages, AUJOURDHUI)).toBe("repondre_question");
  });

  it("propose d'envoyer un devis émis, puis de relancer", () => {
    expect(actionAFaire({ ...envoye, statut: "emis", envoye_le: null }, reglages, AUJOURDHUI)).toBe("envoyer");
    expect(actionAFaire(envoye, reglages, AUJOURDHUI)).toBe("relancer");
    expect(actionAFaire(envoye, reglages, "2026-12-04")).toBeNull();
  });

  it("rien à faire sur un devis accepté", () => {
    expect(actionAFaire({ ...envoye, statut: "accepte" }, reglages, AUJOURDHUI)).toBeNull();
  });
});

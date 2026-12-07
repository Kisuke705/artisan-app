import { describe, expect, it } from "vitest";
import {
  lienEmail,
  lienSms,
  lienWhatsApp,
  messageEnvoi,
  messageRelance,
  sujetEmail,
  telephoneInternational,
  type InfosMessage,
} from "../messages";

const infos: InfosMessage = {
  nomClient: "Anne Peeters",
  nomEntreprise: "Dupont Sanitaire",
  signataire: "Marc Dupont",
  numero: "D-2026-0012",
  objet: "Remplacement chauffe-eau",
  totalTvac: 1034.55,
  lien: "https://app.example/d/abc",
  valableJusquau: "09/01/2027",
};

describe("messages", () => {
  it("premier envoi : montant, validité, lien et signature", () => {
    const m = messageEnvoi(infos);
    expect(m.startsWith("Bonjour Anne Peeters,")).toBe(true);
    expect(m).toContain("le devis D-2026-0012 (Remplacement chauffe-eau)");
    expect(m).toMatch(/1\s034,55\s€ TVAC/);
    expect(m).toContain("valable jusqu'au 09/01/2027");
    expect(m).toContain("https://app.example/d/abc");
    expect(m.endsWith("Marc Dupont\nDupont Sanitaire")).toBe(true);
  });

  it("sans objet ni validité, pas de ligne vide en trop", () => {
    const m = messageEnvoi({ ...infos, objet: null, valableJusquau: null, signataire: null });
    expect(m).toContain("Voici le devis D-2026-0012, pour");
    expect(m).not.toContain("valable");
    expect(m).not.toContain("\n\n\n");
    expect(m.endsWith("Dupont Sanitaire")).toBe(true);
  });

  it("deux relances différentes, toujours avec le lien", () => {
    const r1 = messageRelance(infos, 1);
    const r2 = messageRelance(infos, 2);
    expect(r1).toContain("Avez-vous pu le consulter");
    expect(r2).toContain("une dernière fois");
    expect(r2).toContain("jusqu'au 09/01/2027");
    for (const r of [r1, r2]) expect(r).toContain(infos.lien);
  });

  it("objet de l'email", () => {
    expect(sujetEmail(infos)).toBe("Devis D-2026-0012 – Remplacement chauffe-eau – Dupont Sanitaire");
  });
});

describe("telephoneInternational", () => {
  it("transforme un numéro belge", () => {
    expect(telephoneInternational("0470 12 34 56")).toBe("32470123456");
    expect(telephoneInternational("081/22.33.44")).toBe("3281223344");
  });

  it("garde un numéro déjà international", () => {
    expect(telephoneInternational("+32 470 12 34 56")).toBe("32470123456");
    expect(telephoneInternational("+33 6 12 34 56 78")).toBe("33612345678");
    expect(telephoneInternational("0032 470 12 34 56")).toBe("32470123456");
  });

  it("refuse un numéro trop court", () => {
    expect(telephoneInternational("12 34")).toBeNull();
  });
});

describe("liens d'envoi", () => {
  it("WhatsApp avec ou sans numéro", () => {
    expect(lienWhatsApp("0470 12 34 56", "Bonjour & merci")).toBe("https://wa.me/32470123456?text=Bonjour%20%26%20merci");
    expect(lienWhatsApp(null, "Salut")).toBe("https://wa.me/?text=Salut");
  });

  it("SMS compatible iPhone et Android", () => {
    expect(lienSms("+32 470 12 34 56", "Lien : x")).toBe("sms:+32470123456?&body=Lien%20%3A%20x");
  });

  it("email avec objet et texte encodés", () => {
    expect(lienEmail("a@b.be", "Devis n°1", "Ligne 1\nLigne 2")).toBe(
      "mailto:a%40b.be?subject=Devis%20n%C2%B01&body=Ligne%201%0ALigne%202",
    );
  });
});

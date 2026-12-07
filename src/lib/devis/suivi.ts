/**
 * Suivi d'un devis : où en est-il, et faut-il relancer le client ?
 * Fonctions pures (testées) : la date du jour est toujours passée en
 * paramètre, jamais lue en cachette, pour que les tests soient fiables.
 */

/**
 * Statut enregistré en base. Un devis n'utilise que les cinq premiers
 * (la base l'impose) ; « paye » et « annule » sont ceux des factures.
 */
export type StatutDocumentDevis = "brouillon" | "emis" | "envoye" | "accepte" | "refuse" | "paye" | "annule";

/** Ce que l'artisan voit : le statut « réel », ouverture et expiration comprises */
export type StatutDevis = "brouillon" | "a_envoyer" | "envoye" | "vu" | "accepte" | "refuse" | "expire";

export const STATUTS_DEVIS: Record<StatutDevis, { libelle: string; couleur: string }> = {
  brouillon: { libelle: "Brouillon", couleur: "bg-stone-200 text-stone-700" },
  a_envoyer: { libelle: "À envoyer", couleur: "bg-amber-100 text-amber-800" },
  envoye: { libelle: "Envoyé", couleur: "bg-sky-100 text-sky-800" },
  vu: { libelle: "Vu par le client", couleur: "bg-indigo-100 text-indigo-800" },
  accepte: { libelle: "Accepté", couleur: "bg-green-100 text-green-800" },
  refuse: { libelle: "Refusé", couleur: "bg-red-100 text-red-800" },
  expire: { libelle: "Expiré", couleur: "bg-stone-200 text-stone-600" },
};

export type SuiviDevis = {
  statut: StatutDocumentDevis;
  date_echeance: string | null; // « 2026-12-31 » : valable jusqu'au
  envoye_le: string | null;
  ouvert_le: string | null;
  relances_envoyees: number;
  question_en_attente: boolean;
};

export type ReglagesRelance = {
  relances_actives: boolean;
  relance_1_jours: number;
  relance_2_jours: number;
};

/** Nombre maximal de relances proposées (au-delà, on n'insiste plus) */
export const RELANCES_MAX = 2;

const FUSEAU = "Europe/Brussels";

/** Date (AAAA-MM-JJ) à Bruxelles d'un instant */
export function dateBruxelles(instant: string | Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: FUSEAU }).format(new Date(instant));
}

/** Nombre de jours de calendrier entre deux dates « AAAA-MM-JJ » */
export function joursEntre(debut: string, fin: string): number {
  const ms = Date.parse(`${fin}T12:00:00Z`) - Date.parse(`${debut}T12:00:00Z`);
  return Math.round(ms / 86_400_000);
}

/** Ajoute des jours à une date « AAAA-MM-JJ » */
export function ajouterJours(date: string, jours: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

export function estExpire(d: Pick<SuiviDevis, "statut" | "date_echeance">, aujourdhui: string): boolean {
  return (d.statut === "emis" || d.statut === "envoye") && d.date_echeance !== null && d.date_echeance < aujourdhui;
}

export function statutDevis(d: SuiviDevis, aujourdhui: string): StatutDevis {
  if (d.statut === "brouillon") return "brouillon";
  if (d.statut === "accepte") return "accepte";
  if (d.statut === "refuse") return "refuse";
  if (estExpire(d, aujourdhui)) return "expire";
  if (d.ouvert_le) return "vu";
  if (d.statut === "envoye") return "envoye";
  return "a_envoyer";
}

/** Le devis attend-il encore une réponse du client ? */
export function enAttenteDeReponse(d: SuiviDevis, aujourdhui: string): boolean {
  return (d.statut === "emis" || d.statut === "envoye") && !estExpire(d, aujourdhui);
}

/**
 * Faut-il relancer ? Renvoie le numéro de la relance à faire, ou null.
 *
 * On relance seulement un devis :
 *  - envoyé, sans réponse, pas expiré ;
 *  - sans question du client en attente (c'est à l'artisan de répondre) ;
 *  - quand le délai est atteint : J+3 pour la 1re, J+7 pour la 2e (réglable),
 *    comptés depuis l'ENVOI du devis.
 */
export function relanceDue(
  d: SuiviDevis,
  reglages: ReglagesRelance,
  aujourdhui: string,
): { numero: number; joursDepuisEnvoi: number } | null {
  if (!reglages.relances_actives) return null;
  if (!d.envoye_le || !enAttenteDeReponse(d, aujourdhui)) return null;
  if (d.question_en_attente) return null;
  if (d.relances_envoyees >= RELANCES_MAX) return null;

  const joursDepuisEnvoi = joursEntre(dateBruxelles(d.envoye_le), aujourdhui);
  const delai = d.relances_envoyees === 0 ? reglages.relance_1_jours : reglages.relance_2_jours;
  if (joursDepuisEnvoi < delai) return null;
  return { numero: d.relances_envoyees + 1, joursDepuisEnvoi };
}

/** Ce que l'artisan doit faire en priorité sur ce devis (pour trier la liste) */
export type ActionDevis = "repondre_question" | "relancer" | "envoyer" | "finir_brouillon" | null;

export function actionAFaire(d: SuiviDevis, reglages: ReglagesRelance, aujourdhui: string): ActionDevis {
  if (d.question_en_attente && enAttenteDeReponse(d, aujourdhui)) return "repondre_question";
  if (d.statut === "brouillon") return "finir_brouillon";
  if (d.statut === "emis" && !d.envoye_le && !estExpire(d, aujourdhui)) return "envoyer";
  if (relanceDue(d, reglages, aujourdhui)) return "relancer";
  return null;
}

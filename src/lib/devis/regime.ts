/**
 * Taux de TVA des lignes d'un devis selon son régime.
 */
import type { TauxTva } from "@/lib/facturation/calculs";
import { tauxAutorises, type RegimeTvaDocument, type RegimeTvaEntreprise } from "@/lib/facturation/regles-tva";
import { tauxParDefaut } from "@/lib/interventions";

/** Taux proposé pour une nouvelle ligne */
export function tauxPourNouvelleLigne(
  regime: RegimeTvaDocument,
  regimeEntreprise: RegimeTvaEntreprise,
  logementPlus10Ans: boolean | null,
): TauxTva {
  return regime === "normal" ? tauxParDefaut(regimeEntreprise, logementPlus10Ans) : 0;
}

/**
 * Quand l'artisan change le régime du devis, les lignes suivent :
 *   - autoliquidation / franchise : tout passe à 0 % ;
 *   - retour au régime normal : les lignes à 0 % reprennent le taux proposé,
 *     celles déjà à 6 % ou 21 % ne bougent pas.
 */
export function ajusterTaux<T extends { taux_tva: TauxTva }>(
  lignes: T[],
  regime: RegimeTvaDocument,
  regimeEntreprise: RegimeTvaEntreprise,
  logementPlus10Ans: boolean | null,
): T[] {
  const autorises = tauxAutorises(regime);
  const parDefaut = tauxPourNouvelleLigne(regime, regimeEntreprise, logementPlus10Ans);
  return lignes.map((l) => (autorises.includes(l.taux_tva) ? l : { ...l, taux_tva: parDefaut }));
}

/** Régimes que l'artisan peut choisir pour un devis */
export function regimesPossibles(regimeEntreprise: RegimeTvaEntreprise): RegimeTvaDocument[] {
  return regimeEntreprise === "franchise" ? ["franchise"] : ["normal", "autoliquidation"];
}

/**
 * Réglages des devis : durée de validité et rappels de relance.
 */
import type { Metadata } from "next";
import { enregistrerReglagesDevis } from "@/actions/devis";
import { FormulaireReglagesDevis } from "@/components/devis/formulaire-reglages";
import { EnTetePage } from "@/components/ui/en-tete-page";
import { exigerEntreprise } from "@/lib/auth";

export const metadata: Metadata = { title: "Réglages des devis" };

export default async function PageReglagesDevis() {
  const { entreprise } = await exigerEntreprise();
  return (
    <>
      <EnTetePage titre="Réglages des devis" retour={{ href: "/devis", libelle: "Devis" }} />
      <FormulaireReglagesDevis
        action={enregistrerReglagesDevis}
        valeurs={{
          validite_devis_jours: entreprise.validite_devis_jours,
          relances_actives: entreprise.relances_actives,
          relance_1_jours: entreprise.relance_1_jours,
          relance_2_jours: entreprise.relance_2_jours,
        }}
      />
    </>
  );
}

/**
 * Devis, étape « Prestations » : toucher les prestations du catalogue,
 * ajuster quantités et prix. Enregistrement automatique.
 */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { enregistrerLignesDevis } from "@/actions/devis";
import { PacksMetier } from "@/components/catalogue/packs-metier";
import { EtapesDevis } from "@/components/devis/etapes-devis";
import { EditeurLignes } from "@/components/interventions/editeur-lignes";
import { EnTetePage } from "@/components/ui/en-tete-page";
import { exigerEntreprise } from "@/lib/auth";
import { tauxPourNouvelleLigne } from "@/lib/devis/regime";
import { lireDevis } from "@/lib/donnees/devis";
import { LIBELLES_REGIME, tauxAutorises } from "@/lib/facturation/regles-tva";
import type { Prestation } from "@/types/modeles";

export const metadata: Metadata = { title: "Prestations du devis" };

export default async function PageLignesDevis({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const devis = await lireDevis(id);
  if (devis.statut !== "brouillon") redirect(`/devis/${id}`);

  const { supabase, entreprise } = await exigerEntreprise();
  const { data: catalogue } = await supabase
    .from("prestation_catalogue")
    .select("*")
    .eq("actif", true)
    .order("description");

  const logement10Ans = devis.adresse_chantier?.logement_plus_10_ans ?? null;
  const sousTitre =
    devis.regime_tva !== "normal"
      ? `${LIBELLES_REGIME[devis.regime_tva]} : pas de TVA sur les lignes`
      : logement10Ans
        ? "Logement de plus de 10 ans : TVA 6 % proposée"
        : "TVA 21 % proposée";

  return (
    <>
      <EnTetePage titre={devis.client.nom} sousTitre={sousTitre} retour={{ href: "/devis", libelle: "Devis" }} />
      <EtapesDevis devisId={id} actuelle="lignes" />
      {(catalogue ?? []).length === 0 && (
        <div className="mb-4">
          <PacksMetier catalogueVide />
        </div>
      )}
      <EditeurLignes
        lignesInitiales={devis.document_ligne}
        catalogue={(catalogue ?? []) as Prestation[]}
        domaine={null}
        tauxDefaut={tauxPourNouvelleLigne(devis.regime_tva, entreprise.regime_tva, logement10Ans)}
        tauxProposes={tauxAutorises(devis.regime_tva)}
        dureeHeures={null}
        enregistrer={enregistrerLignesDevis.bind(null, id)}
        lienFin={`/devis/${id}`}
        libelleFin="Continuer : vérifier et émettre →"
      />
    </>
  );
}

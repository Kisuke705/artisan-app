/**
 * Aperçu du devis tel que le client le verra, et impression / PDF.
 */
import type { Metadata } from "next";
import { BoutonImprimer } from "@/components/devis/bouton-imprimer";
import { DocumentDevis, donneesDepuisDevis } from "@/components/devis/document-devis";
import { EnTetePage } from "@/components/ui/en-tete-page";
import { exigerEntreprise } from "@/lib/auth";
import { lienLogo, lireDevis } from "@/lib/donnees/devis";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const devis = await lireDevis((await params).id);
  // Le titre devient le nom du fichier PDF proposé par le navigateur
  return { title: devis.numero ? `Devis ${devis.numero}` : "Aperçu du devis" };
}

export default async function PageDocumentDevis({ params }: Props) {
  const { id } = await params;
  const [devis, { entreprise }] = await Promise.all([lireDevis(id), exigerEntreprise()]);
  const cheminLogo =
    devis.statut !== "brouillon" && devis.entreprise_snapshot
      ? (devis.entreprise_snapshot.logo_chemin as string | null)
      : entreprise.logo_chemin;
  const donnees = donneesDepuisDevis(devis, entreprise, await lienLogo(cheminLogo));

  return (
    <div className="flex flex-col gap-4">
      <div className="print:hidden">
        <EnTetePage titre="Aperçu du devis" retour={{ href: `/devis/${id}`, libelle: devis.numero ?? "Devis" }} />
      </div>
      <DocumentDevis d={donnees} />
      <BoutonImprimer libelle={devis.numero ? "Télécharger en PDF" : "Imprimer l'aperçu"} />
    </div>
  );
}

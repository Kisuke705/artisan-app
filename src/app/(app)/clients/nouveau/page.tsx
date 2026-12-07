import type { Metadata } from "next";
import { creerClient } from "@/actions/clients";
import { FormulaireClient } from "@/components/clients/formulaire-client";
import { EnTetePage } from "@/components/ui/en-tete-page";

export const metadata: Metadata = { title: "Nouveau client" };

export default async function PageNouveauClient({
  searchParams,
}: {
  searchParams: Promise<{ suite?: string }>;
}) {
  const { suite } = await searchParams;
  const parcours = suite === "intervention" || suite === "devis" ? suite : undefined;
  const retour = { intervention: "/interventions/nouvelle", devis: "/devis/nouveau" } as const;
  return (
    <>
      <EnTetePage
        titre="Nouveau client"
        retour={parcours ? { href: retour[parcours], libelle: "Retour" } : { href: "/clients", libelle: "Clients" }}
      />
      <FormulaireClient mode="creation" action={creerClient} suite={parcours} />
    </>
  );
}

"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerEntreprise } from "@/lib/auth";
import { erreursParChamp, lireFormulaire, type EtatFormulaire } from "@/lib/validation/formulaire";
import { LISTE_METIERS, PACKS_METIER, prestationsAImporter, type Metier } from "@/lib/devis/packs-metier";
import { schemaPrestation } from "@/lib/validation/intervention";

export async function creerPrestation(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const valeurs = lireFormulaire(formData);
  const verif = schemaPrestation.safeParse(valeurs);
  if (!verif.success) return { erreurs: erreursParChamp(verif.error), valeurs };

  const { supabase, entreprise } = await exigerEntreprise();
  const { error } = await supabase.from("prestation_catalogue").insert({ ...verif.data, entreprise_id: entreprise.id });
  if (error) {
    console.error("Catalogue :", error);
    return { message: "Impossible d'enregistrer. Réessayez.", valeurs };
  }
  revalidatePath("/catalogue");
  redirect("/catalogue");
}

export async function modifierPrestation(
  prestationId: string,
  _etat: EtatFormulaire,
  formData: FormData,
): Promise<EtatFormulaire> {
  const valeurs = lireFormulaire(formData);
  const verif = schemaPrestation.safeParse(valeurs);
  if (!verif.success) return { erreurs: erreursParChamp(verif.error), valeurs };

  const { supabase } = await exigerEntreprise();
  const { error } = await supabase.from("prestation_catalogue").update(verif.data).eq("id", prestationId);
  if (error) return { message: "Impossible d'enregistrer. Réessayez.", valeurs };
  revalidatePath("/catalogue");
  redirect("/catalogue");
}

/**
 * On ne supprime pas une prestation : on la désactive. Elle disparaît des
 * suggestions mais les anciennes lignes qui l'ont utilisée restent intactes.
 */
export async function basculerPrestation(prestationId: string, actif: boolean) {
  const { supabase } = await exigerEntreprise();
  await supabase.from("prestation_catalogue").update({ actif }).eq("id", prestationId);
  revalidatePath("/catalogue");
}

/**
 * Pack de démarrage : ajoute au catalogue les prestations courantes d'un
 * métier (celles qui y sont déjà ne sont pas ajoutées une 2e fois).
 */
export async function importerPackMetier(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const metier = formData.get("metier");
  if (typeof metier !== "string" || !LISTE_METIERS.includes(metier as Metier)) {
    return { message: "Choisissez un métier." };
  }

  const { supabase, entreprise } = await exigerEntreprise();
  const { data: existantes } = await supabase.from("prestation_catalogue").select("description");
  const nouvelles = prestationsAImporter(metier as Metier, (existantes ?? []).map((p) => p.description));
  if (nouvelles.length === 0) {
    return { succes: true, message: "Ces prestations sont déjà dans votre catalogue." };
  }

  const { error } = await supabase.from("prestation_catalogue").insert(
    nouvelles.map((p) => ({
      entreprise_id: entreprise.id,
      description: p.description,
      unite: p.unite,
      prix_unitaire_htva: p.prix,
      domaine: p.domaine,
    })),
  );
  if (error) {
    console.error("Pack métier :", error);
    return { message: "Impossible d'ajouter les prestations. Réessayez." };
  }
  revalidatePath("/", "layout"); // catalogue, mais aussi l'écran de lignes en cours
  return {
    succes: true,
    message: `${nouvelles.length} prestations ajoutées (${PACKS_METIER[metier as Metier].libelle}). Les prix sont des exemples : touchez une prestation pour mettre vos tarifs.`,
  };
}

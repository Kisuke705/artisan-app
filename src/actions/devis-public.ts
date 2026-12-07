"use server";
/**
 * Actions de la page publique du devis (le client, sans compte).
 * Elles n'utilisent QUE le lien secret, via les fonctions SQL prévues.
 */
import { revalidatePath } from "next/cache";
import { creerClientPublic } from "@/lib/supabase/public";
import { schemaReponseClient } from "@/lib/validation/devis";
import { erreursParChamp, lireFormulaire, type EtatFormulaire } from "@/lib/validation/formulaire";

const FORMAT_LIEN = /^[0-9a-f]{48}$/;

/** Première ouverture de la page (appelé par le navigateur, pas par les aperçus de lien) */
export async function signalerOuverture(token: string) {
  if (!FORMAT_LIEN.test(token)) return;
  await creerClientPublic().rpc("marquer_devis_ouvert", { p_token: token });
}

export async function repondreAuDevis(token: string, _etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  if (!FORMAT_LIEN.test(token)) return { message: "Lien invalide." };
  const valeurs = lireFormulaire(formData);
  const verif = schemaReponseClient.safeParse(valeurs);
  if (!verif.success) return { erreurs: erreursParChamp(verif.error), valeurs };

  const { error } = await creerClientPublic().rpc("repondre_devis", {
    p_token: token,
    p_reponse: verif.data.reponse,
    p_nom: verif.data.nom,
    p_message: verif.data.message,
  });
  if (error) {
    // Nos messages SQL (code P0001) sont écrits pour le client : on les montre
    return { message: error.code === "P0001" ? error.message : "Votre réponse n'a pas pu être envoyée. Réessayez.", valeurs };
  }

  revalidatePath(`/d/${token}`);
  const merci = {
    accepte: "Merci ! Votre accord a bien été transmis à l'artisan. Il va vous recontacter pour fixer la date.",
    refuse: "Votre réponse a bien été transmise. Merci d'avoir pris le temps de répondre.",
    question: "Votre question a bien été envoyée. L'artisan vous répondra rapidement.",
  };
  return { succes: true, message: merci[verif.data.reponse] };
}

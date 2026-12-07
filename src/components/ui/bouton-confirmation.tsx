"use client";
/**
 * Bouton qui demande confirmation avant de lancer une action serveur.
 * Si le serveur refuse, son message s'affiche sous le bouton.
 */
import { useActionState } from "react";
import type { EtatFormulaire } from "@/lib/validation/formulaire";
import { Bouton } from "./bouton";
import { Alerte } from "./champs";

export function BoutonConfirmation({ action, libelle, confirmation, variante = "secondaire" }: {
  action: () => Promise<EtatFormulaire>;
  libelle: string;
  confirmation: string;
  variante?: "principal" | "secondaire" | "danger";
}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  return (
    <form
      action={envoyer}
      onSubmit={(evenement) => {
        if (!window.confirm(confirmation)) evenement.preventDefault();
      }}
      className="flex flex-col gap-2"
    >
      {etat.message && !etat.succes && <Alerte type="erreur">{etat.message}</Alerte>}
      <Bouton type="submit" variante={variante} pleineLargeur disabled={enCours}>
        {enCours ? "Un instant…" : libelle}
      </Bouton>
    </form>
  );
}

"use client";
/**
 * « Je suis plombier » → le catalogue se remplit des prestations courantes.
 * Un toucher par métier ; on peut en ajouter plusieurs (ex. plombier + chauffagiste).
 */
import { useActionState } from "react";
import { importerPackMetier } from "@/actions/catalogue";
import { Alerte } from "@/components/ui/champs";
import { LISTE_METIERS, PACKS_METIER } from "@/lib/devis/packs-metier";

export function PacksMetier({ catalogueVide }: { catalogueVide: boolean }) {
  const [etat, envoyer, enCours] = useActionState(importerPackMetier, {});

  const contenu = (
    <form action={envoyer} className="flex flex-col gap-3">
      <p className="text-sm text-gris">
        Touchez votre métier : ses prestations courantes s&apos;ajoutent à votre catalogue. Les prix sont des
        exemples, à remplacer par vos tarifs.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {LISTE_METIERS.map((metier) => (
          <button
            key={metier}
            type="submit"
            name="metier"
            value={metier}
            disabled={enCours}
            className="flex min-h-14 items-center gap-2 rounded-xl border border-bord bg-white px-3 text-left font-semibold active:bg-marque-clair disabled:opacity-60"
          >
            <span className="text-xl" aria-hidden>{PACKS_METIER[metier].emoji}</span>
            {PACKS_METIER[metier].libelle}
          </button>
        ))}
      </div>
      {enCours && <p role="status" className="text-sm text-gris">Ajout en cours…</p>}
      {etat.message && <Alerte type={etat.succes ? "succes" : "erreur"}>{etat.message}</Alerte>}
    </form>
  );

  if (catalogueVide) {
    return (
      <section className="flex flex-col gap-3 rounded-2xl border border-marque/30 bg-marque-clair p-4">
        <h2 className="text-lg font-bold">Quel est votre métier ?</h2>
        {contenu}
      </section>
    );
  }

  return (
    <details className="rounded-2xl bg-white p-4 shadow-sm">
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-marque">
        Ajouter les prestations d&apos;un métier
      </summary>
      <div className="mt-3">{contenu}</div>
    </details>
  );
}

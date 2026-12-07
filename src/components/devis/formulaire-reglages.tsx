"use client";
import { useActionState } from "react";
import { Bouton } from "@/components/ui/bouton";
import { Alerte, Champ } from "@/components/ui/champs";
import type { EtatFormulaire } from "@/lib/validation/formulaire";

export function FormulaireReglagesDevis({ action, valeurs }: {
  action: (etat: EtatFormulaire, formData: FormData) => Promise<EtatFormulaire>;
  valeurs: { validite_devis_jours: number; relances_actives: boolean; relance_1_jours: number; relance_2_jours: number };
}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  const v = (champ: keyof typeof valeurs) => etat.valeurs?.[champ] ?? String(valeurs[champ]);
  const e = etat.erreurs ?? {};
  const relancesActives = etat.valeurs ? etat.valeurs.relances_actives === "on" : valeurs.relances_actives;

  return (
    <form action={envoyer} className="flex flex-col gap-4">
      {etat.message && <Alerte type={etat.succes ? "succes" : "erreur"}>{etat.message}</Alerte>}

      <section className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">Validité</h2>
        <Champ
          etiquette="Un devis est valable pendant (jours)"
          nom="validite_devis_jours"
          type="number"
          inputMode="numeric"
          min={7}
          max={180}
          defaultValue={v("validite_devis_jours")}
          erreur={e.validite_devis_jours}
          aide="Proposé par défaut ; modifiable devis par devis."
        />
      </section>

      <section className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold">Relances</h2>
        <label className="flex min-h-12 items-start gap-3">
          <input type="checkbox" name="relances_actives" defaultChecked={relancesActives} className="mt-1 size-5 shrink-0 accent-marque" />
          <span>
            <span className="block font-medium">Me rappeler de relancer les clients sans réponse</span>
            <span className="block text-sm text-gris">
              Le devis passe dans « À traiter » avec un message de relance tout prêt. Rien ne part sans vous.
            </span>
          </span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Champ
            etiquette="1re relance (jours après l'envoi)"
            nom="relance_1_jours"
            type="number"
            inputMode="numeric"
            min={1}
            max={30}
            defaultValue={v("relance_1_jours")}
            erreur={e.relance_1_jours}
          />
          <Champ
            etiquette="2e relance (jours après l'envoi)"
            nom="relance_2_jours"
            type="number"
            inputMode="numeric"
            min={2}
            max={60}
            defaultValue={v("relance_2_jours")}
            erreur={e.relance_2_jours}
          />
        </div>
      </section>

      <Bouton type="submit" pleineLargeur disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer"}</Bouton>
    </form>
  );
}

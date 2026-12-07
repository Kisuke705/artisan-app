"use client";
/**
 * Devis, étape « Vérifier et émettre » : objet, régime TVA, validité, notes.
 * « Émettre » donne au devis son numéro définitif : il ne pourra plus changer.
 */
import { useActionState, useState } from "react";
import { Bouton } from "@/components/ui/bouton";
import { Alerte, Champ, ChoixBoutons, ZoneTexte } from "@/components/ui/champs";
import { LIBELLES_REGIME, MENTIONS, type RegimeTvaDocument } from "@/lib/facturation/regles-tva";
import type { EtatFormulaire } from "@/lib/validation/formulaire";

const DETAILS_REGIME: Record<RegimeTvaDocument, string> = {
  normal: "Client particulier, ou travaux non immobiliers",
  autoliquidation: "Travaux immobiliers pour une entreprise assujettie : elle déclare la TVA",
  franchise: "Pas de TVA facturée",
};

export function FormulaireFinalisation({
  action, objet, notes, regime, regimesPossibles, attestation, validiteJours, logementPlus10Ans, aDesLignes,
}: {
  action: (etat: EtatFormulaire, formData: FormData) => Promise<EtatFormulaire>;
  objet: string | null;
  notes: string | null;
  regime: RegimeTvaDocument;
  regimesPossibles: RegimeTvaDocument[];
  attestation: boolean;
  validiteJours: number;
  logementPlus10Ans: boolean | null;
  aDesLignes: boolean;
}) {
  const [etat, envoyer, enCours] = useActionState(action, {});
  const [regimeChoisi, setRegimeChoisi] = useState<string>(etat.valeurs?.regime_tva ?? regime);
  const v = (champ: string, defaut: string) => etat.valeurs?.[champ] ?? defaut;
  const e = etat.erreurs ?? {};

  return (
    <form action={envoyer} className="flex flex-col gap-4">
      {etat.message && <Alerte type={etat.succes ? "succes" : "erreur"}>{etat.message}</Alerte>}

      <section className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm">
        <Champ
          etiquette="Objet du devis"
          nom="objet"
          defaultValue={v("objet", objet ?? "")}
          erreur={e.objet}
          placeholder="Ex. Remplacement du chauffe-eau"
          aide="Une ligne qui résume les travaux. Elle apparaît en haut du devis et dans le message au client."
          maxLength={200}
        />

        {regimesPossibles.length > 1 ? (
          <ChoixBoutons
            etiquette="TVA"
            nom="regime_tva"
            valeurParDefaut={regimeChoisi}
            onChange={setRegimeChoisi}
            erreur={e.regime_tva}
            options={regimesPossibles.map((r) => ({ valeur: r, libelle: LIBELLES_REGIME[r], detail: DETAILS_REGIME[r] }))}
          />
        ) : (
          <input type="hidden" name="regime_tva" value={regimesPossibles[0]} />
        )}

        {regimeChoisi === "normal" && logementPlus10Ans === true && (
          <label className="flex min-h-12 items-start gap-3 rounded-xl border border-bord p-3">
            <input
              type="checkbox"
              name="attestation_tva_6"
              defaultChecked={v("attestation_tva_6", attestation ? "on" : "") === "on"}
              className="mt-1 size-5 shrink-0 accent-marque"
            />
            <span>
              <span className="block font-medium">Le client signera l&apos;attestation TVA 6 %</span>
              <span className="block text-sm text-gris">{MENTIONS.tva6}</span>
            </span>
          </label>
        )}

        <Champ
          etiquette="Valable pendant (jours)"
          nom="validite_jours"
          type="number"
          inputMode="numeric"
          min={7}
          max={180}
          defaultValue={v("validite_jours", String(validiteJours))}
          erreur={e.validite_jours}
        />

        <ZoneTexte
          etiquette="Remarques (imprimées sur le devis)"
          nom="notes"
          defaultValue={v("notes", notes ?? "")}
          erreur={e.notes}
          placeholder="Ex. Délai d'intervention : 2 semaines après acceptation. Pièces garanties 2 ans."
        />
      </section>

      <div className="flex flex-col gap-2">
        <Bouton type="submit" name="intention" value="emettre" pleineLargeur disabled={enCours || !aDesLignes} className="min-h-14 text-lg">
          {enCours ? "Un instant…" : "Émettre le devis"}
        </Bouton>
        {!aDesLignes && <p className="text-center text-sm text-erreur">Ajoutez au moins une prestation avant d&apos;émettre.</p>}
        <p className="text-center text-sm text-gris">
          Le devis reçoit son numéro et ne peut plus être modifié. Vous pourrez ensuite l&apos;envoyer.
        </p>
        <Bouton type="submit" name="intention" value="brouillon" variante="secondaire" pleineLargeur disabled={enCours}>
          Enregistrer le brouillon
        </Bouton>
      </div>
    </form>
  );
}

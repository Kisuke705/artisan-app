"use client";
/**
 * Ce que le client peut faire sur la page de son devis :
 * accepter, poser une question, ou refuser.
 */
import { useActionState, useEffect, useRef, useState } from "react";
import { repondreAuDevis, signalerOuverture } from "@/actions/devis-public";
import { Bouton } from "@/components/ui/bouton";
import { Alerte, Champ, ZoneTexte } from "@/components/ui/champs";

/** Note la première ouverture. Lancé par le navigateur : les robots d'aperçu (WhatsApp…) ne comptent pas. */
export function SignalOuverture({ token }: { token: string }) {
  const deja = useRef(false);
  useEffect(() => {
    if (deja.current) return;
    deja.current = true;
    void signalerOuverture(token);
  }, [token]);
  return null;
}

type Mode = "accepte" | "question" | "refuse" | null;

const STYLE_ACCEPTER =
  "inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-succes px-5 text-lg font-semibold text-white hover:bg-green-800 disabled:opacity-60";

export function ReponseClient({ token, nomClient, peutAccepter, peutRefuser }: {
  token: string;
  nomClient: string;
  peutAccepter: boolean;
  peutRefuser: boolean;
}) {
  const [etat, envoyer, enCours] = useActionState(repondreAuDevis.bind(null, token), {});
  const [mode, setMode] = useState<Mode>(null);
  const e = etat.erreurs ?? {};
  const v = (champ: string, defaut = "") => etat.valeurs?.[champ] ?? defaut;

  if (etat.succes) {
    return <Alerte type="succes">{etat.message}</Alerte>;
  }

  return (
    <section className="flex flex-col gap-3 print:hidden" aria-label="Votre réponse">
      {etat.message && <Alerte type="erreur">{etat.message}</Alerte>}

      {mode === null && (
        <>
          {peutAccepter && (
            <button type="button" onClick={() => setMode("accepte")} className={STYLE_ACCEPTER}>
              ✓ Accepter le devis
            </button>
          )}
          <Bouton type="button" variante="secondaire" onClick={() => setMode("question")} pleineLargeur>
            Poser une question
          </Bouton>
          {peutRefuser && (
            <button type="button" onClick={() => setMode("refuse")} className="min-h-11 text-sm text-gris underline">
              Refuser le devis
            </button>
          )}
        </>
      )}

      {mode !== null && (
        <form action={envoyer} className="flex flex-col gap-4 rounded-2xl bg-white p-5 shadow-sm">
          <input type="hidden" name="reponse" value={mode} />
          <h2 className="text-lg font-bold">
            {mode === "accepte" && "Accepter le devis"}
            {mode === "question" && "Votre question"}
            {mode === "refuse" && "Refuser le devis"}
          </h2>

          {mode === "question" && (
            <ZoneTexte etiquette="Question" nom="message" defaultValue={v("message")} erreur={e.message} required maxLength={2000} />
          )}

          <Champ
            etiquette={mode === "accepte" ? "Votre nom et prénom" : "Votre nom (facultatif)"}
            nom="nom"
            autoComplete="name"
            defaultValue={v("nom", mode === "accepte" ? nomClient : "")}
            erreur={e.nom}
            required={mode === "accepte"}
            maxLength={120}
          />

          {mode === "accepte" && (
            <label className="flex min-h-12 items-start gap-3 rounded-xl border border-bord p-3">
              <input type="checkbox" name="accord" required className="mt-1 size-5 shrink-0 accent-marque" />
              <span>
                <span className="block font-semibold">Bon pour accord</span>
                <span className="block text-sm text-gris">J&apos;accepte ce devis, son montant et ses conditions.</span>
                {e.accord && <span className="block text-sm font-medium text-erreur">{e.accord}</span>}
              </span>
            </label>
          )}

          {mode !== "question" && (
            <ZoneTexte
              etiquette={mode === "accepte" ? "Un message pour l'artisan (facultatif)" : "Pourquoi ? (facultatif, aide l'artisan)"}
              nom="message"
              defaultValue={v("message")}
              erreur={e.message}
              rows={2}
              maxLength={2000}
            />
          )}

          {mode === "accepte" ? (
            <button type="submit" disabled={enCours} className={STYLE_ACCEPTER}>
              {enCours ? "Envoi…" : "Confirmer mon accord"}
            </button>
          ) : (
            <Bouton type="submit" variante={mode === "refuse" ? "danger" : "principal"} pleineLargeur disabled={enCours}>
              {enCours ? "Envoi…" : mode === "question" ? "Envoyer la question" : "Confirmer le refus"}
            </Bouton>
          )}
          <button type="button" onClick={() => setMode(null)} className="min-h-11 text-sm text-gris underline">
            Annuler
          </button>
        </form>
      )}
    </section>
  );
}

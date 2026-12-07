/**
 * Fiche d'un devis.
 *  - Brouillon : étape « Vérifier et émettre ».
 *  - Émis : envoyer, suivre (ouvert, accepté, question), relancer, historique.
 */
import type { Metadata } from "next";
import Link from "next/link";
import {
  dupliquerDevis,
  enregistrerRelance,
  finaliserDevis,
  marquerEnvoye,
  marquerQuestionTraitee,
  noterReponse,
  supprimerDevis,
} from "@/actions/devis";
import { BadgeDevis } from "@/components/devis/carte-devis";
import { EtapesDevis } from "@/components/devis/etapes-devis";
import { FormulaireFinalisation } from "@/components/devis/formulaire-finalisation";
import { PanneauEnvoi } from "@/components/devis/panneau-envoi";
import { Bouton, LienBouton } from "@/components/ui/bouton";
import { BoutonConfirmation } from "@/components/ui/bouton-confirmation";
import { BoutonSupprimer } from "@/components/ui/bouton-supprimer";
import { Alerte } from "@/components/ui/champs";
import { EnTetePage } from "@/components/ui/en-tete-page";
import { exigerEntreprise } from "@/lib/auth";
import { lienTelephone } from "@/lib/belgique/telephone";
import { messageEnvoi, messageRelance, sujetEmail, type InfosMessage } from "@/lib/devis/messages";
import { regimesPossibles } from "@/lib/devis/regime";
import { enAttenteDeReponse, relanceDue, RELANCES_MAX, statutDevis } from "@/lib/devis/suivi";
import { lienPublicDevis, lireDevis } from "@/lib/donnees/devis";
import { calculerTotaux, totalLigne } from "@/lib/facturation/calculs";
import { verifierDocument } from "@/lib/facturation/regles-tva";
import { aujourdhuiIso, formaterDate, formaterEuros, formaterNombre } from "@/lib/format";
import type { DevisComplet, EvenementDevis } from "@/types/modeles";

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ emis?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const devis = await lireDevis((await params).id);
  return { title: devis.numero ?? "Devis" };
}

const LIBELLES_EVENEMENT: Record<EvenementDevis["type"], string> = {
  emis: "Devis émis",
  envoye: "Envoyé au client",
  ouvert: "Ouvert par le client",
  relance: "Relance",
  accepte: "Accepté",
  refuse: "Refusé",
  question: "Question du client",
  question_traitee: "Question traitée",
};

const heure = (instant: string) =>
  new Intl.DateTimeFormat("fr-BE", {
    timeZone: "Europe/Brussels", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
  }).format(new Date(instant));

function Bloc({ titre, action, children }: { titre: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{titre}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Lignes({ devis }: { devis: DevisComplet }) {
  const lignes = devis.document_ligne;
  const totaux = calculerTotaux(lignes.map((l) => ({ quantite: l.quantite, prixUnitaireHtva: l.prix_unitaire_htva, tauxTva: l.taux_tva })));
  if (lignes.length === 0) return <p className="text-gris">Aucune prestation.</p>;
  return (
    <>
      <ul className="divide-y divide-bord">
        {lignes.map((l) => (
          <li key={l.id} className="flex justify-between gap-3 py-2">
            <span className="min-w-0">
              <span className="block">{l.description}</span>
              <span className="block text-sm text-gris">
                {formaterNombre(l.quantite)} {l.unite} × {formaterEuros(l.prix_unitaire_htva)}
                {devis.regime_tva === "normal" && ` · TVA ${l.taux_tva} %`}
              </span>
            </span>
            <span className="shrink-0 font-medium">
              {formaterEuros(totalLigne({ quantite: l.quantite, prixUnitaireHtva: l.prix_unitaire_htva, tauxTva: l.taux_tva }))}
            </span>
          </li>
        ))}
      </ul>
      <dl className="mt-1 flex flex-col gap-1 border-t border-bord pt-3">
        <div className="flex justify-between text-gris"><dt>Total HTVA</dt><dd>{formaterEuros(totaux.totalHtva)}</dd></div>
        {totaux.parTaux.filter((t) => t.taux > 0).map((t) => (
          <div key={t.taux} className="flex justify-between text-gris"><dt>TVA {t.taux} %</dt><dd>{formaterEuros(t.tva)}</dd></div>
        ))}
        <div className="flex justify-between text-xl font-bold"><dt>Total TVAC</dt><dd>{formaterEuros(totaux.totalTvac)}</dd></div>
      </dl>
    </>
  );
}

export default async function PageDevis({ params, searchParams }: Props) {
  const { id } = await params;
  const { emis } = await searchParams;
  const [devis, { entreprise, utilisateur }] = await Promise.all([lireDevis(id), exigerEntreprise()]);
  const client = devis.client;

  // ---------------------------------------------------------------- Brouillon
  if (devis.statut === "brouillon") {
    const problemes = verifierDocument({
      regimeEntreprise: entreprise.regime_tva,
      regimeDocument: devis.regime_tva,
      lignes: devis.document_ligne.map((l) => ({ tauxTva: l.taux_tva })),
      client: { type: client.type, numeroTva: client.numero_tva },
      adresse: devis.adresse_chantier ? { logementPlus10Ans: devis.adresse_chantier.logement_plus_10_ans } : null,
      attestationTva6: true, // l'attestation se coche juste en dessous
    });

    return (
      <div className="flex flex-col gap-4">
        <EnTetePage
          titre={client.nom}
          sousTitre={devis.adresse_chantier ? `${devis.adresse_chantier.rue}, ${devis.adresse_chantier.ville}` : undefined}
          retour={{ href: "/devis", libelle: "Devis" }}
          action={<BadgeDevis statut="brouillon" />}
        />
        <div className="-mb-5"><EtapesDevis devisId={id} actuelle="verifier" /></div>

        <Bloc titre="Prestations" action={<Link href={`/devis/${id}/lignes`} className="flex min-h-11 items-center px-2 text-sm font-semibold text-marque">Modifier</Link>}>
          <Lignes devis={devis} />
        </Bloc>

        {problemes.length > 0 && devis.document_ligne.length > 0 && (
          <Alerte type="erreur">{problemes.join(" ")}</Alerte>
        )}

        <FormulaireFinalisation
          action={finaliserDevis.bind(null, id)}
          objet={devis.objet}
          notes={devis.notes}
          regime={devis.regime_tva}
          regimesPossibles={regimesPossibles(entreprise.regime_tva)}
          attestation={devis.attestation_tva_6}
          validiteJours={entreprise.validite_devis_jours}
          logementPlus10Ans={devis.adresse_chantier?.logement_plus_10_ans ?? null}
          aDesLignes={devis.document_ligne.length > 0}
        />

        <LienBouton href={`/devis/${id}/document`} variante="discret" pleineLargeur>
          Voir l&apos;aperçu du devis
        </LienBouton>

        <BoutonSupprimer
          action={supprimerDevis.bind(null, id)}
          libelle="Supprimer le brouillon"
          confirmation="Supprimer définitivement ce brouillon de devis ?"
        />
      </div>
    );
  }

  // ---------------------------------------------------------------- Devis émis
  const aujourdhui = aujourdhuiIso();
  const statut = statutDevis(devis, aujourdhui);
  const attente = enAttenteDeReponse(devis, aujourdhui);
  const relance = relanceDue(devis, entreprise, aujourdhui);
  const lien = await lienPublicDevis(devis.token_public);

  const infos: InfosMessage = {
    nomClient: client.nom,
    nomEntreprise: entreprise.nom,
    signataire: utilisateur.nom_complet,
    numero: devis.numero!,
    objet: devis.objet,
    totalTvac: devis.total_tvac,
    lien,
    valableJusquau: devis.date_echeance ? formaterDate(devis.date_echeance) : null,
  };
  const commun = { sujet: sujetEmail(infos), telephone: client.telephone, email: client.email };
  const derniereQuestion = [...devis.devis_evenement].reverse().find((e) => e.type === "question");

  return (
    <div className="flex flex-col gap-4">
      <EnTetePage
        titre={client.nom}
        sousTitre={`${devis.numero}${devis.objet ? ` · ${devis.objet}` : ""}`}
        retour={{ href: "/devis", libelle: "Devis" }}
        action={<BadgeDevis statut={statut} />}
      />

      {emis && !devis.envoye_le && (
        <Alerte type="succes">Devis {devis.numero} émis. Il ne reste qu&apos;à l&apos;envoyer à votre client 👇</Alerte>
      )}

      {/* Réponse du client */}
      {devis.statut === "accepte" && (
        <div className="rounded-2xl border border-succes/40 bg-green-50 p-4">
          <p className="text-lg font-bold text-succes">✓ Devis accepté</p>
          <p className="text-sm">
            {devis.reponse_nom ? `Par ${devis.reponse_nom}` : "Noté par vous"}
            {devis.repondu_le && `, le ${formaterDate(devis.repondu_le)}`}
          </p>
          {devis.reponse_message && <p className="mt-2 whitespace-pre-line italic">« {devis.reponse_message} »</p>}
        </div>
      )}
      {devis.statut === "refuse" && (
        <div className="rounded-2xl border border-erreur/30 bg-red-50 p-4">
          <p className="text-lg font-bold text-erreur">Devis refusé</p>
          {devis.repondu_le && <p className="text-sm">Le {formaterDate(devis.repondu_le)}</p>}
          {devis.reponse_message && <p className="mt-2 whitespace-pre-line italic">« {devis.reponse_message} »</p>}
        </div>
      )}

      {/* Question en attente */}
      {devis.question_en_attente && derniereQuestion && (
        <section className="flex flex-col gap-3 rounded-2xl border-2 border-indigo-300 bg-indigo-50 p-4">
          <p className="font-bold">❓ Votre client a une question</p>
          <p className="whitespace-pre-line">{derniereQuestion.detail}</p>
          <p className="text-xs text-gris">{heure(derniereQuestion.created_at)}</p>
          <div className="grid grid-cols-2 gap-2">
            {client.telephone ? (
              <LienBouton href={lienTelephone(client.telephone)} variante="secondaire">Appeler</LienBouton>
            ) : (
              <span />
            )}
            <form action={marquerQuestionTraitee.bind(null, id)}>
              <Bouton type="submit" variante="secondaire" pleineLargeur>Répondu ✓</Bouton>
            </form>
          </div>
        </section>
      )}

      {/* Envoyer / relancer */}
      {statut === "expire" ? (
        <Alerte type="erreur">
          Ce devis a expiré le {formaterDate(devis.date_echeance!)}. Faites-en une nouvelle version (bouton plus bas).
        </Alerte>
      ) : attente && !devis.envoye_le ? (
        <PanneauEnvoi titre="Envoyer le devis" messageInitial={messageEnvoi(infos)} noterEnvoi={marquerEnvoye.bind(null, id)} {...commun} />
      ) : attente && relance ? (
        <PanneauEnvoi
          titre={`⏰ Relancer le client (relance ${relance.numero})`}
          messageInitial={messageRelance(infos, relance.numero)}
          noterEnvoi={enregistrerRelance.bind(null, id)}
          {...commun}
        />
      ) : attente ? (
        <>
          <p className="rounded-2xl bg-white p-4 text-sm text-gris shadow-sm">
            Envoyé le {formaterDate(devis.envoye_le!)}
            {devis.ouvert_le ? ` · vu par le client le ${formaterDate(devis.ouvert_le)}` : " · pas encore ouvert"}.
            {entreprise.relances_actives && devis.relances_envoyees < RELANCES_MAX && !devis.question_en_attente &&
              " S'il ne répond pas, le devis apparaîtra dans « À traiter » le jour où il faudra relancer."}
          </p>
          <PanneauEnvoi
            titre={devis.relances_envoyees < RELANCES_MAX ? "Relancer maintenant" : "Renvoyer le lien"}
            messageInitial={devis.relances_envoyees < RELANCES_MAX ? messageRelance(infos, devis.relances_envoyees + 1) : messageEnvoi(infos)}
            noterEnvoi={devis.relances_envoyees < RELANCES_MAX ? enregistrerRelance.bind(null, id) : marquerEnvoye.bind(null, id)}
            ouvert={false}
            {...commun}
          />
        </>
      ) : null}

      <Bloc
        titre="Montant"
        action={<Link href={`/devis/${id}/document`} className="flex min-h-11 items-center px-2 text-sm font-semibold text-marque">Voir le devis</Link>}
      >
        <Lignes devis={devis} />
        {devis.date_echeance && <p className="text-sm text-gris">Valable jusqu&apos;au {formaterDate(devis.date_echeance)}</p>}
      </Bloc>

      <Bloc titre="Historique">
        <ol className="flex flex-col gap-3 border-l-2 border-bord pl-4">
          {devis.devis_evenement.map((e) => (
            <li key={e.id} className="relative">
              <span aria-hidden className={`absolute top-1.5 -left-[1.4rem] size-3 rounded-full ${e.par_client ? "bg-marque" : "bg-bord"}`} />
              <p className="font-medium">
                {LIBELLES_EVENEMENT[e.type]}
                {e.par_client && e.type !== "ouvert" && e.type !== "question" ? " par le client" : ""}
                {!e.par_client && (e.type === "accepte" || e.type === "refuse") ? " (noté par vous)" : ""}
              </p>
              {e.detail && <p className="text-sm whitespace-pre-line text-gris">{e.detail}</p>}
              <p className="text-xs text-gris">{heure(e.created_at)}</p>
            </li>
          ))}
        </ol>
      </Bloc>

      {/* Le client a répondu autrement (téléphone, sur place) */}
      {(attente || devis.statut === "refuse") && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Le client vous a répondu de vive voix ?</h2>
          <div className="grid grid-cols-2 gap-2">
            <BoutonConfirmation
              action={noterReponse.bind(null, id, "accepte")}
              libelle="Accepté"
              confirmation="Noter ce devis comme accepté par le client ?"
            />
            {attente && (
              <BoutonConfirmation
                action={noterReponse.bind(null, id, "refuse")}
                libelle="Refusé"
                confirmation="Noter ce devis comme refusé par le client ?"
              />
            )}
          </div>
        </section>
      )}

      <form action={dupliquerDevis.bind(null, id)}>
        <Bouton type="submit" variante="secondaire" pleineLargeur>
          {statut === "expire" || devis.statut === "refuse" ? "Faire une nouvelle version" : "Dupliquer ce devis"}
        </Bouton>
      </form>

      <a href={lien} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center text-sm text-gris underline">
        Voir la page du client
      </a>
    </div>
  );
}

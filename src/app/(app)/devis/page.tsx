/**
 * Liste des devis, avec ce qu'il y a à faire en premier :
 * répondre à une question, relancer, envoyer, terminer un brouillon.
 */
import type { Metadata } from "next";
import Link from "next/link";
import { RechercheClients } from "@/components/clients/recherche-clients";
import { CarteDevis } from "@/components/devis/carte-devis";
import { LienBouton } from "@/components/ui/bouton";
import { EnTetePage } from "@/components/ui/en-tete-page";
import { exigerEntreprise } from "@/lib/auth";
import { actionAFaire, enAttenteDeReponse, type ReglagesRelance } from "@/lib/devis/suivi";
import { listerDevis, totauxBrouillons } from "@/lib/donnees/devis";
import { aujourdhuiIso, formaterEuros } from "@/lib/format";
import type { DevisResume } from "@/types/modeles";

export const metadata: Metadata = { title: "Devis" };

const VUES = {
  a_faire: "À traiter",
  en_attente: "En attente",
  acceptes: "Acceptés",
  tous: "Tous",
} as const;
type Vue = keyof typeof VUES;

/** Ordre d'urgence dans « À traiter » */
const PRIORITE = { repondre_question: 0, relancer: 1, envoyer: 2, finir_brouillon: 3 } as const;

/** Enlève accents et majuscules pour la recherche */
const cle = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export default async function PageDevis({ searchParams }: { searchParams: Promise<{ vue?: string; q?: string }> }) {
  const { vue: vueDemandee, q = "" } = await searchParams;
  const { entreprise } = await exigerEntreprise();
  const reglages: ReglagesRelance = entreprise;
  const aujourdhui = aujourdhuiIso();

  const tous = await listerDevis();
  const brouillons = await totauxBrouillons(tous.filter((d) => d.statut === "brouillon").map((d) => d.id));

  const listes: Record<Vue, DevisResume[]> = {
    a_faire: tous
      .filter((d) => actionAFaire(d, reglages, aujourdhui))
      .sort((a, b) => PRIORITE[actionAFaire(a, reglages, aujourdhui)!] - PRIORITE[actionAFaire(b, reglages, aujourdhui)!]),
    en_attente: tous.filter((d) => enAttenteDeReponse(d, aujourdhui)),
    acceptes: tous.filter((d) => d.statut === "accepte"),
    tous,
  };

  const recherche = cle(q.trim());
  const vue: Vue = recherche ? "tous" : vueDemandee && vueDemandee in VUES ? (vueDemandee as Vue) : listes.a_faire.length ? "a_faire" : "tous";
  const affiches = listes[vue].filter(
    (d) => !recherche || cle(`${d.client.nom} ${d.numero ?? ""} ${d.objet ?? ""}`).includes(recherche),
  );

  // L'argent qui « dort » dans les devis sans réponse
  const montantEnAttente = listes.en_attente.reduce((somme, d) => somme + d.total_tvac, 0);

  return (
    <div className="flex flex-col gap-4">
      <EnTetePage
        titre="Devis"
        action={<LienBouton href="/devis/nouveau" className="whitespace-nowrap">+ Devis</LienBouton>}
        sousTitre={
          listes.en_attente.length > 0
            ? `${listes.en_attente.length} en attente de réponse · ${formaterEuros(montantEnAttente)}`
            : undefined
        }
      />

      {tous.length > 0 && <RechercheClients rechercheInitiale={q} />}

      {!recherche && (
        <nav aria-label="Filtrer les devis" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {(Object.keys(VUES) as Vue[]).map((v) => (
            <Link
              key={v}
              href={`/devis?vue=${v}`}
              aria-current={v === vue ? "page" : undefined}
              className={`flex min-h-11 shrink-0 items-center rounded-full border px-4 text-sm font-semibold ${
                v === vue ? "border-marque bg-marque text-white" : "border-bord bg-white text-encre"
              }`}
            >
              {VUES[v]}
              <span className={`ml-1.5 ${v === vue ? "text-white/80" : "text-gris"}`}>{listes[v].length}</span>
            </Link>
          ))}
        </nav>
      )}

      {tous.length === 0 ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-white p-5 text-center shadow-sm">
          <p className="font-semibold">Aucun devis pour l&apos;instant</p>
          <p className="text-sm text-gris">
            Faites votre premier devis en 2 minutes : choisissez le client, touchez vos prestations, envoyez.
          </p>
          <LienBouton href="/devis/nouveau" pleineLargeur>+ Nouveau devis</LienBouton>
        </div>
      ) : affiches.length === 0 ? (
        <p className="rounded-2xl bg-white p-5 text-center text-gris shadow-sm">
          {recherche ? `Aucun devis ne correspond à « ${q} ».` : vue === "a_faire" ? "Rien à traiter : tout est à jour 👌" : "Aucun devis ici."}
        </p>
      ) : (
        <ul className="divide-y divide-bord overflow-hidden rounded-2xl bg-white shadow-sm">
          {affiches.map((d) => (
            <li key={d.id}>
              <CarteDevis devis={d} reglages={reglages} aujourdhui={aujourdhui} totalBrouillon={brouillons[d.id]} />
            </li>
          ))}
        </ul>
      )}

      <Link href="/devis/reglages" className="flex min-h-11 items-center justify-center text-sm text-gris underline">
        Réglages des devis (validité, relances)
      </Link>
    </div>
  );
}

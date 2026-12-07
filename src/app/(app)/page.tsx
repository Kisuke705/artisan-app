/**
 * Accueil. Deviendra le tableau de bord à l'étape 7
 * (chiffre du mois, factures impayées, interventions récentes).
 */
import Link from "next/link";
import { LienBouton } from "@/components/ui/bouton";
import { CarteDevis } from "@/components/devis/carte-devis";
import { CarteIntervention } from "@/components/interventions/carte-intervention";
import { exigerEntreprise } from "@/lib/auth";
import { actionAFaire, dateBruxelles, joursEntre } from "@/lib/devis/suivi";
import { listerDevis } from "@/lib/donnees/devis";
import { listerInterventions } from "@/lib/donnees/interventions";
import { aujourdhuiIso, formaterDateLongue } from "@/lib/format";

export default async function PageAccueil() {
  const { utilisateur, entreprise } = await exigerEntreprise();
  const prenom = utilisateur.nom_complet?.split(" ")[0];
  const aTerminer = (await listerInterventions()).filter((i) => i.statut === "brouillon");

  // Devis : réponses reçues ces 7 derniers jours, et ce qu'il faut faire
  // (question à traiter, relance, envoi). Les brouillons restent dans l'onglet Devis.
  const aujourdhui = aujourdhuiIso();
  const devis = await listerDevis();
  const reponsesRecentes = devis.filter(
    (d) => (d.statut === "accepte" || d.statut === "refuse") && d.repondu_le && d.reponse_nom !== null
      && joursEntre(dateBruxelles(d.repondu_le), aujourdhui) <= 7,
  );
  const devisATraiter = devis.filter((d) => {
    const action = actionAFaire(d, entreprise, aujourdhui);
    return action !== null && action !== "finir_brouillon";
  });

  // Ce qui manque encore pour des factures complètes
  const aCompleter = [
    !entreprise.iban && "votre IBAN (pour être payé par virement)",
    !entreprise.logo_chemin && "votre logo",
    !entreprise.email && "votre email de contact",
  ].filter(Boolean) as string[];

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm text-gris first-letter:uppercase">{formaterDateLongue(new Date())}</p>
        <h1 className="text-2xl font-bold">Bonjour{prenom ? ` ${prenom}` : ""} !</h1>
      </div>

      {aCompleter.length > 0 && (
        <Link href="/entreprise" className="block rounded-2xl border border-marque/30 bg-marque-clair p-5">
          <p className="font-semibold">Complétez votre fiche entreprise</p>
          <p className="mt-1 text-sm text-gris">Il manque : {aCompleter.join(", ")}.</p>
        </Link>
      )}

      <div className="grid grid-cols-2 gap-3">
        <LienBouton href="/interventions/nouvelle" className="min-h-16 text-lg">+ Intervention</LienBouton>
        <LienBouton href="/devis/nouveau" className="min-h-16 text-lg">+ Devis</LienBouton>
      </div>

      {reponsesRecentes.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Réponses de vos clients</h2>
          <ul className="divide-y divide-bord overflow-hidden rounded-2xl border-2 border-green-300 bg-white shadow-sm">
            {reponsesRecentes.map((d) => (
              <li key={d.id}><CarteDevis devis={d} reglages={entreprise} aujourdhui={aujourdhui} /></li>
            ))}
          </ul>
        </section>
      )}

      {devisATraiter.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Devis à traiter ({devisATraiter.length})</h2>
          <ul className="divide-y divide-bord overflow-hidden rounded-2xl border-2 border-amber-300 bg-white shadow-sm">
            {devisATraiter.map((d) => (
              <li key={d.id}><CarteDevis devis={d} reglages={entreprise} aujourdhui={aujourdhui} /></li>
            ))}
          </ul>
        </section>
      )}

      {aTerminer.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">À terminer ({aTerminer.length})</h2>
          <ul className="divide-y divide-bord overflow-hidden rounded-2xl border-2 border-amber-300 bg-white shadow-sm">
            {aTerminer.map((i) => <li key={i.id}><CarteIntervention intervention={i} /></li>)}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-2 gap-3">
        <LienBouton href="/clients/nouveau" variante="secondaire">+ Client</LienBouton>
        <LienBouton href="/catalogue" variante="secondaire">Catalogue</LienBouton>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <p className="font-semibold">Bientôt ici</p>
        <p className="mt-1 text-sm text-gris">
          Votre tableau de bord : chiffre du mois, factures impayées, interventions récentes.
        </p>
      </div>
    </div>
  );
}

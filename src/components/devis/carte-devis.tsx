/**
 * Un devis dans une liste : client, numéro, montant, statut et ce qu'il y a à faire.
 */
import Link from "next/link";
import { actionAFaire, relanceDue, STATUTS_DEVIS, statutDevis, type ReglagesRelance, type StatutDevis } from "@/lib/devis/suivi";
import { formaterDate, formaterEuros } from "@/lib/format";
import type { DevisResume } from "@/types/modeles";

export function BadgeDevis({ statut }: { statut: StatutDevis }) {
  const { libelle, couleur } = STATUTS_DEVIS[statut];
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${couleur}`}>{libelle}</span>;
}

const ACTIONS = {
  repondre_question: { texte: "❓ Question du client", couleur: "text-indigo-700" },
  relancer: { texte: "⏰ À relancer", couleur: "text-amber-700" },
  envoyer: { texte: "📤 À envoyer", couleur: "text-amber-700" },
  finir_brouillon: { texte: "✏️ À terminer", couleur: "text-gris" },
} as const;

export function CarteDevis({
  devis, reglages, aujourdhui, totalBrouillon,
}: {
  devis: DevisResume;
  reglages: ReglagesRelance;
  aujourdhui: string;
  totalBrouillon?: number; // un brouillon n'a pas encore de total en base
}) {
  const statut = statutDevis(devis, aujourdhui);
  const action = actionAFaire(devis, reglages, aujourdhui);
  const relance = action === "relancer" ? relanceDue(devis, reglages, aujourdhui) : null;
  const montant = devis.statut === "brouillon" ? totalBrouillon : devis.total_tvac;
  const href = devis.statut === "brouillon" ? `/devis/${devis.id}/lignes` : `/devis/${devis.id}`;

  return (
    <Link href={href} className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-fond">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{devis.client.nom}</span>
        <span className="block truncate text-sm text-gris">
          {devis.numero ?? "Brouillon"}
          {devis.objet && ` · ${devis.objet}`}
        </span>
        {action ? (
          <span className={`block text-sm font-semibold ${ACTIONS[action].couleur}`}>
            {ACTIONS[action].texte}
            {relance && ` (relance ${relance.numero})`}
          </span>
        ) : (
          devis.date_emission && <span className="block text-sm text-gris">{formaterDate(devis.date_emission)}</span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        <span className="font-semibold">{montant ? formaterEuros(montant) : "—"}</span>
        <BadgeDevis statut={statut} />
      </span>
    </Link>
  );
}

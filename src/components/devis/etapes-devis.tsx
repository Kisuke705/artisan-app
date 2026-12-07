/**
 * Barre de progression d'un devis en préparation : Lignes → Vérifier et émettre.
 */
import Link from "next/link";

const ETAPES = [
  { cle: "lignes", libelle: "Prestations", chemin: "/lignes" },
  { cle: "verifier", libelle: "Vérifier et émettre", chemin: "" },
] as const;

export function EtapesDevis({ devisId, actuelle }: { devisId: string; actuelle: (typeof ETAPES)[number]["cle"] }) {
  const indexActuel = ETAPES.findIndex((e) => e.cle === actuelle);
  return (
    <nav aria-label="Étapes du devis" className="mb-5">
      <ol className="grid grid-cols-2 gap-2">
        {ETAPES.map((etape, index) => (
          <li key={etape.cle}>
            <Link
              href={`/devis/${devisId}${etape.chemin}`}
              aria-current={index === indexActuel ? "step" : undefined}
              className="flex min-h-11 flex-col gap-1.5 text-xs font-medium"
            >
              <span className={`h-1.5 rounded-full ${index <= indexActuel ? "bg-marque" : "bg-bord"}`} />
              <span className={index === indexActuel ? "text-encre" : "text-gris"}>
                {index + 1}. {etape.libelle}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

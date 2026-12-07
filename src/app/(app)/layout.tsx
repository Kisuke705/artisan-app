/**
 * Mise en page de toutes les pages privées.
 * exigerEntreprise() renvoie vers /connexion ou /bienvenue si besoin :
 * aucune page de ce dossier ne s'affiche sans compte ET sans fiche entreprise.
 */
import Link from "next/link";
import { BarreNavigation } from "@/components/navigation/barre-navigation";
import { exigerEntreprise } from "@/lib/auth";

export default async function MiseEnPageApp({ children }: { children: React.ReactNode }) {
  const { entreprise } = await exigerEntreprise();

  return (
    <>
      <header className="sticky top-0 z-20 border-b border-bord bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-xl items-center justify-between gap-3 px-4">
          <p className="truncate font-bold">{entreprise.nom}</p>
          {/* Fiche entreprise, catalogue, réglages : accessibles depuis l'en-tête */}
          <Link href="/entreprise" aria-label="Mon entreprise et réglages" className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-xl text-gris active:bg-fond">
            <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              <path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4" />
            </svg>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 pt-5 pb-28 print:max-w-none print:p-0">{children}</main>
      <BarreNavigation />
    </>
  );
}

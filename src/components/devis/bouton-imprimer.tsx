"use client";
/**
 * « Télécharger en PDF » : ouvre la fenêtre d'impression du téléphone ou de
 * l'ordinateur, où l'on choisit « Enregistrer au format PDF ».
 * La page est mise en forme pour une feuille A4 (voir globals.css).
 */
export function BoutonImprimer({ libelle = "Télécharger en PDF" }: { libelle?: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-bord bg-white px-5 font-semibold print:hidden"
    >
      <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
        <path d="M12 3v12m0 0-4-4m4 4 4-4M5 21h14" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {libelle}
    </button>
  );
}

"use client";
/**
 * Envoyer (ou relancer) un devis depuis le téléphone de l'artisan.
 *
 * Le message est prêt et modifiable. Chaque bouton ouvre l'application
 * correspondante (WhatsApp, SMS, Mail) avec le texte déjà rempli : l'artisan
 * n'a plus qu'à toucher « Envoyer ». En même temps, l'application note que
 * le devis est envoyé (ou relancé), pour le suivi et les rappels.
 */
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { lienEmail, lienSms, lienWhatsApp } from "@/lib/devis/messages";

type Resultat = { ok: true } | { ok: false; message: string };

export function PanneauEnvoi({
  titre, messageInitial, sujet, telephone, email, noterEnvoi, ouvert = true,
}: {
  titre: string;
  messageInitial: string;
  sujet: string;
  telephone: string | null;
  email: string | null;
  noterEnvoi: () => Promise<Resultat>; // marquerEnvoye ou enregistrerRelance (déjà liés au devis)
  ouvert?: boolean;
}) {
  const router = useRouter();
  const [message, setMessage] = useState(messageInitial);
  const [retour, setRetour] = useState<{ type: "ok" | "erreur"; texte: string } | null>(null);
  const [, demarrer] = useTransition();
  // Le bouton « Autre… » n'existe que si le téléphone sait partager
  // (false côté serveur, puis la vraie valeur dans le navigateur)
  const peutPartager = useSyncExternalStore(
    () => () => {},
    () => "share" in navigator,
    () => false,
  );

  // Noté en arrière-plan : on ne bloque pas l'ouverture de WhatsApp / Mail
  const noter = (canal: string) =>
    demarrer(async () => {
      const resultat = await noterEnvoi();
      setRetour(resultat.ok ? { type: "ok", texte: `✓ Noté : envoyé par ${canal}.` } : { type: "erreur", texte: resultat.message });
      router.refresh();
    });

  async function copier() {
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      // Page non sécurisée (test en http sur le réseau local) : copie à l'ancienne
      const zone = document.createElement("textarea");
      zone.value = message;
      document.body.appendChild(zone);
      zone.select();
      document.execCommand("copy");
      zone.remove();
    }
    noter("message copié");
  }

  async function partager() {
    try {
      await navigator.share({ title: sujet, text: message });
      noter("partage");
    } catch {
      // L'artisan a fermé la fenêtre de partage : rien n'est envoyé
    }
  }

  const styleBouton =
    "flex min-h-14 items-center justify-center gap-2 rounded-xl px-3 font-semibold active:opacity-80";

  return (
    <details open={ouvert} className="group rounded-2xl bg-white p-4 shadow-sm">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-lg font-bold">
        {titre}
        <span aria-hidden className="text-gris transition-transform group-open:rotate-180">⌄</span>
      </summary>

      <div className="mt-3 flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Message (modifiable)</span>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={8}
            className="w-full rounded-xl border border-bord px-3 py-2.5 text-base leading-snug"
          />
        </label>

        <div className="grid grid-cols-2 gap-2">
          <a
            href={lienWhatsApp(telephone, message)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => noter("WhatsApp")}
            className={`${styleBouton} col-span-2 bg-[#128c4b] text-white`}
          >
            WhatsApp{telephone ? "" : " (choisir le contact)"}
          </a>
          <a href={lienSms(telephone, message)} onClick={() => noter("SMS")} className={`${styleBouton} border border-bord bg-white`}>
            SMS
          </a>
          <a
            href={lienEmail(email, sujet, message)}
            onClick={() => noter("email")}
            className={`${styleBouton} border border-bord bg-white`}
          >
            Email
          </a>
          <button type="button" onClick={copier} className={`${styleBouton} border border-bord bg-white`}>
            Copier le message
          </button>
          {peutPartager && (
            <button type="button" onClick={partager} className={`${styleBouton} border border-bord bg-white`}>
              Autre…
            </button>
          )}
        </div>

        {!email && <p className="text-sm text-gris">Pas d&apos;email enregistré pour ce client : vous le choisirez dans Mail.</p>}
        {retour && (
          <p role="status" className={`text-sm font-medium ${retour.type === "ok" ? "text-succes" : "text-erreur"}`}>
            {retour.texte}
          </p>
        )}
      </div>
    </details>
  );
}

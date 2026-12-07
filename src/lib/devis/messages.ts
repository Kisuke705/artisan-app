/**
 * Messages envoyés au client (WhatsApp, SMS, email) et liens d'envoi.
 *
 * L'envoi part du TÉLÉPHONE de l'artisan (son WhatsApp, sa boîte mail) :
 * le client reconnaît l'expéditeur et ses réponses arrivent directement
 * chez l'artisan. Fonctions pures, testées.
 */
import { formaterEuros } from "@/lib/format";

export type InfosMessage = {
  nomClient: string;
  nomEntreprise: string;
  signataire: string | null; // prénom + nom de l'artisan, si connu
  numero: string; // D-2026-0012
  objet: string | null;
  totalTvac: number;
  lien: string; // page du devis pour le client
  valableJusquau: string | null; // « 31/12/2026 »
};

/** « Bonjour Madame Peeters » est risqué (on ne connaît pas le genre) : « Bonjour Anne Peeters » */
function salutation(nomClient: string): string {
  return `Bonjour ${nomClient.trim()},`;
}

function signature(i: InfosMessage): string {
  return i.signataire ? `${i.signataire}\n${i.nomEntreprise}` : i.nomEntreprise;
}

function intitule(i: InfosMessage): string {
  return i.objet ? `le devis ${i.numero} (${i.objet})` : `le devis ${i.numero}`;
}

export function sujetEmail(i: InfosMessage): string {
  return `Devis ${i.numero}${i.objet ? ` – ${i.objet}` : ""} – ${i.nomEntreprise}`;
}

/** Premier envoi */
export function messageEnvoi(i: InfosMessage): string {
  return [
    salutation(i.nomClient),
    "",
    `Voici ${intitule(i)}, pour un montant de ${formaterEuros(i.totalTvac)} TVAC.`,
    i.valableJusquau ? `Il est valable jusqu'au ${i.valableJusquau}.` : null,
    "",
    "Vous pouvez le consulter, le télécharger et l'accepter en ligne ici :",
    i.lien,
    "",
    "Une question ? Répondez simplement à ce message.",
    "",
    "Bien à vous,",
    signature(i),
  ]
    .filter((ligne) => ligne !== null)
    .join("\n");
}

/** Relance n° 1 (douce) ou n° 2 (plus directe, mais toujours polie) */
export function messageRelance(i: InfosMessage, numeroRelance: number): string {
  const corps =
    numeroRelance <= 1
      ? [
          `Je me permets de revenir vers vous au sujet de ${intitule(i)}.`,
          "Avez-vous pu le consulter ? Je reste disponible si vous avez des questions ou si vous souhaitez adapter quelque chose.",
        ]
      : [
          `Je reviens une dernière fois vers vous au sujet de ${intitule(i)}.`,
          i.valableJusquau
            ? `Il reste valable jusqu'au ${i.valableJusquau}. Pouvez-vous me dire si le projet est toujours d'actualité ? Cela m'aide à organiser mon planning.`
            : "Pouvez-vous me dire si le projet est toujours d'actualité ? Cela m'aide à organiser mon planning.",
        ];
  return [
    salutation(i.nomClient),
    "",
    ...corps,
    "",
    "Le devis est ici :",
    i.lien,
    "",
    "Bien à vous,",
    signature(i),
  ].join("\n");
}

/**
 * Numéro au format international sans « + » (exigé par WhatsApp) :
 *   « 0470 12 34 56 »     → « 32470123456 »  (numéro belge)
 *   « +33 6 12 34 56 78 » → « 33612345678 »  (numéro étranger gardé tel quel)
 *   « 0032 470 … »        → « 32470… »
 */
export function telephoneInternational(saisie: string): string | null {
  const nettoye = saisie.trim();
  const chiffres = nettoye.replace(/\D/g, "");
  if (chiffres.length < 8) return null;
  if (nettoye.startsWith("+")) return chiffres;
  if (chiffres.startsWith("00")) return chiffres.slice(2);
  if (chiffres.startsWith("0")) return `32${chiffres.slice(1)}`;
  return chiffres;
}

/** WhatsApp : sans numéro, WhatsApp laisse choisir le contact */
export function lienWhatsApp(telephone: string | null, texte: string): string {
  const numero = telephone ? telephoneInternational(telephone) : null;
  return `https://wa.me/${numero ?? ""}?text=${encodeURIComponent(texte)}`;
}

/** SMS : « ?&body= » fonctionne à la fois sur iPhone et Android */
export function lienSms(telephone: string | null, texte: string): string {
  const numero = telephone ? telephone.replace(/[^\d+]/g, "") : "";
  return `sms:${numero}?&body=${encodeURIComponent(texte)}`;
}

export function lienEmail(email: string | null, sujet: string, corps: string): string {
  return `mailto:${email ? encodeURIComponent(email) : ""}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
}

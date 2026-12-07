/**
 * Page du devis pour le CLIENT (sans compte, ouverte depuis le lien reçu).
 * Il peut lire le devis, l'enregistrer en PDF, l'accepter, poser une
 * question ou le refuser.
 */
import type { Metadata } from "next";
import { cache } from "react";
import { BoutonImprimer } from "@/components/devis/bouton-imprimer";
import {
  clientDepuisSnapshot,
  DocumentDevis,
  entrepriseDepuisSnapshot,
  type DonneesDocumentDevis,
} from "@/components/devis/document-devis";
import { ReponseClient, SignalOuverture } from "@/components/devis/reponse-client";
import { lienTelephone } from "@/lib/belgique/telephone";
import { aujourdhuiIso, formaterDate, formaterDateLongue } from "@/lib/format";
import { creerClientPublic } from "@/lib/supabase/public";
import { creerClientServeur } from "@/lib/supabase/serveur";

type DevisPublic = {
  entreprise_id: string;
  numero: string;
  objet: string | null;
  statut: "emis" | "envoye" | "accepte" | "refuse";
  expire: boolean;
  regime_tva: DonneesDocumentDevis["regime_tva"];
  date_emission: string;
  date_echeance: string | null;
  notes: string | null;
  repondu_le: string | null;
  reponse_nom: string | null;
  entreprise: Record<string, unknown>;
  client: Record<string, unknown>;
  lignes: { description: string; quantite: number; unite: string; prix_unitaire_htva: number; taux_tva: 0 | 6 | 21 }[];
};

type Props = { params: Promise<{ token: string }> };

/** Une seule lecture par affichage (cache partagé avec generateMetadata) */
const lireDevisPublic = cache(async (token: string): Promise<DevisPublic | null> => {
  if (!/^[0-9a-f]{48}$/.test(token)) return null;
  const { data, error } = await creerClientPublic().rpc("devis_public", { p_token: token });
  if (error) console.error("Devis public :", error);
  return (data as DevisPublic | null) ?? null;
});

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const devis = await lireDevisPublic((await params).token);
  return {
    title: devis ? { absolute: `Devis ${devis.numero} – ${String(devis.entreprise.nom ?? "")}` } : "Devis",
    robots: { index: false, follow: false },
  };
}

/** L'artisan qui ouvre son propre lien ne doit pas compter comme « vu par le client » */
async function estLArtisan(entrepriseId: string): Promise<boolean> {
  try {
    const supabase = await creerClientServeur();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims) return false;
    const { data: utilisateur } = await supabase
      .from("utilisateur")
      .select("entreprise_id")
      .eq("id", data.claims.sub)
      .maybeSingle();
    return utilisateur?.entreprise_id === entrepriseId;
  } catch {
    return false;
  }
}

export default async function PageDevisClient({ params }: Props) {
  const { token } = await params;
  const devis = await lireDevisPublic(token);

  if (!devis) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <h1 className="text-2xl font-bold">Devis introuvable</h1>
        <p className="text-gris">
          Ce lien n&apos;est pas (ou plus) valable. Vérifiez que vous l&apos;avez copié en entier, ou demandez un nouveau
          lien à votre artisan.
        </p>
      </main>
    );
  }

  const apercuArtisan = await estLArtisan(devis.entreprise_id);
  const entreprise = entrepriseDepuisSnapshot(devis.entreprise);
  const { client, chantier } = clientDepuisSnapshot(devis.client);

  const cheminLogo = typeof devis.entreprise.logo_chemin === "string" ? devis.entreprise.logo_chemin : null;
  const logoUrl = cheminLogo
    ? ((await creerClientPublic().storage.from("logos").createSignedUrl(cheminLogo, 3600)).data?.signedUrl ?? null)
    : null;

  const donnees: DonneesDocumentDevis = {
    numero: devis.numero,
    objet: devis.objet,
    date_emission: devis.date_emission,
    date_echeance: devis.date_echeance,
    regime_tva: devis.regime_tva,
    notes: devis.notes,
    entreprise,
    logoUrl,
    client,
    chantier,
    lignes: devis.lignes.map((l) => ({ ...l, quantite: Number(l.quantite), prix_unitaire_htva: Number(l.prix_unitaire_htva) })),
    acceptation: devis.statut === "accepte" && devis.repondu_le ? { nom: devis.reponse_nom, le: devis.repondu_le } : null,
  };

  const enAttente = (devis.statut === "emis" || devis.statut === "envoye") && !devis.expire;
  // Après un refus, le client peut encore changer d'avis tant que le devis est valable
  const refusModifiable = devis.statut === "refuse" && (!devis.date_echeance || devis.date_echeance >= aujourdhuiIso());

  return (
    <div className="min-h-dvh bg-fond print:bg-white">
      {!apercuArtisan && enAttente && <SignalOuverture token={token} />}

      <header className="border-b border-bord bg-white print:hidden">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <p className="min-w-0 truncate font-bold">{entreprise.nom}</p>
          <div className="flex shrink-0 gap-2">
            {entreprise.telephone && (
              <a href={lienTelephone(entreprise.telephone)} className="flex min-h-11 items-center rounded-xl border border-bord px-3 text-sm font-semibold">
                Appeler
              </a>
            )}
            {entreprise.email && (
              <a href={`mailto:${entreprise.email}?subject=${encodeURIComponent(`Devis ${devis.numero}`)}`} className="flex min-h-11 items-center rounded-xl border border-bord px-3 text-sm font-semibold">
                Email
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5 print:max-w-none print:p-0">
        {apercuArtisan && (
          <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-900 print:hidden">
            Aperçu artisan : vous voyez la page telle que votre client la voit. Vos visites ne sont pas comptées.
          </p>
        )}

        {devis.statut === "accepte" && (
          <p className="rounded-2xl border border-succes/40 bg-green-50 p-4 font-semibold text-succes print:hidden">
            ✓ Vous avez accepté ce devis{devis.repondu_le ? ` le ${formaterDateLongue(devis.repondu_le)}` : ""}.{" "}
            {entreprise.nom} va vous recontacter.
          </p>
        )}
        {refusModifiable && (
          <p className="rounded-2xl bg-white p-4 text-gris shadow-sm print:hidden">
            Vous avez refusé ce devis. Vous avez changé d&apos;avis ? Vous pouvez encore l&apos;accepter ci-dessous
            {devis.date_echeance ? ` jusqu'au ${formaterDate(devis.date_echeance)}` : ""}.
          </p>
        )}
        {devis.expire && (
          <p className="rounded-2xl border border-erreur/30 bg-red-50 p-4 text-erreur print:hidden">
            Ce devis a expiré le {formaterDate(devis.date_echeance!)}. Contactez {entreprise.nom} pour en recevoir une
            version à jour.
          </p>
        )}

        {enAttente && !apercuArtisan && (
          <p className="text-gris print:hidden">
            Bonjour, voici votre devis. Lisez-le tranquillement : vous pouvez l&apos;accepter en bas de la page.
          </p>
        )}

        <DocumentDevis d={donnees} />

        <BoutonImprimer />

        {!apercuArtisan && (enAttente || refusModifiable) && (
          <ReponseClient
            token={token}
            nomClient={client.nom}
            peutAccepter
            peutRefuser={devis.statut !== "refuse"}
          />
        )}

        <p className="pb-6 text-center text-xs text-gris print:hidden">
          Devis envoyé par {entreprise.nom} avec Chantier.
        </p>
      </main>
    </div>
  );
}

/**
 * Le devis « papier » : ce que le client voit, imprime ou enregistre en PDF.
 *
 * Utilisé à trois endroits, avec les MÊMES données :
 *   - l'aperçu de l'artisan (/devis/[id]/document) ;
 *   - la page du client (/d/[token]) ;
 *   - l'impression (« Enregistrer en PDF » du téléphone).
 * Les totaux sont recalculés avec la même fonction que la base.
 */
import { formaterBce, formaterIban, formaterTva } from "@/lib/belgique/identifiants";
import { calculerTotaux, totalLigne, type TauxTva } from "@/lib/facturation/calculs";
import { mentionsTva, type RegimeTvaDocument } from "@/lib/facturation/regles-tva";
import { formaterDate, formaterDateLongue, formaterEuros, formaterNombre } from "@/lib/format";
import type { DevisComplet, Entreprise } from "@/types/modeles";

type Adresse = { rue: string; code_postal: string; ville: string };

export type DonneesDocumentDevis = {
  numero: string | null; // null = brouillon
  objet: string | null;
  date_emission: string | null;
  date_echeance: string | null;
  regime_tva: RegimeTvaDocument;
  notes: string | null;
  entreprise: {
    nom: string;
    numero_bce: string;
    numero_tva: string | null;
    rue: string;
    code_postal: string;
    ville: string;
    email: string | null;
    telephone: string | null;
    iban: string | null;
    bic: string | null;
    mentions_legales: string | null;
  };
  logoUrl: string | null;
  client: {
    nom: string;
    numero_tva: string | null;
    email: string | null;
    telephone: string | null;
    adresse: Adresse | null;
  };
  chantier: (Adresse & { libelle: string | null }) | null;
  lignes: { description: string; quantite: number; unite: string; prix_unitaire_htva: number; taux_tva: TauxTva }[];
  acceptation: { nom: string | null; le: string } | null;
};

// ---------------------------------------------------------------------------
// Préparer les données
// ---------------------------------------------------------------------------

type Snapshot = Record<string, unknown>;
const texte = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);
const adresse = (v: unknown): Adresse | null => {
  const a = v as Snapshot | null;
  return a && texte(a.rue) ? { rue: String(a.rue), code_postal: String(a.code_postal ?? ""), ville: String(a.ville ?? "") } : null;
};

/** Coordonnées de l'entreprise : celles figées à l'émission, sinon les actuelles */
export function entrepriseDepuisSnapshot(s: Snapshot): DonneesDocumentDevis["entreprise"] {
  return {
    nom: String(s.nom ?? ""),
    numero_bce: String(s.numero_bce ?? ""),
    numero_tva: texte(s.numero_tva),
    rue: String(s.rue ?? ""),
    code_postal: String(s.code_postal ?? ""),
    ville: String(s.ville ?? ""),
    email: texte(s.email),
    telephone: texte(s.telephone),
    iban: texte(s.iban),
    bic: texte(s.bic),
    mentions_legales: texte(s.mentions_legales),
  };
}

export function clientDepuisSnapshot(s: Snapshot): Pick<DonneesDocumentDevis, "client" | "chantier"> {
  const chantier = s.chantier as Snapshot | null;
  return {
    client: {
      nom: String(s.nom ?? ""),
      numero_tva: texte(s.numero_tva),
      email: texte(s.email),
      telephone: texte(s.telephone),
      adresse: adresse(s.adresse),
    },
    chantier: chantier && adresse(chantier) ? { ...adresse(chantier)!, libelle: texte(chantier.libelle) } : null,
  };
}

/** Données du document à partir d'un devis lu par l'artisan */
export function donneesDepuisDevis(devis: DevisComplet, entreprise: Entreprise, logoUrl: string | null): DonneesDocumentDevis {
  const emis = devis.statut !== "brouillon" && devis.entreprise_snapshot && devis.client_snapshot;
  const { client, adresse_chantier: chantier } = devis;
  return {
    numero: devis.numero,
    objet: devis.objet,
    date_emission: devis.date_emission,
    date_echeance: devis.date_echeance,
    regime_tva: devis.regime_tva,
    notes: devis.notes,
    entreprise: emis ? entrepriseDepuisSnapshot(devis.entreprise_snapshot!) : entrepriseDepuisSnapshot(entreprise),
    logoUrl,
    ...(emis
      ? clientDepuisSnapshot(devis.client_snapshot!)
      : {
          client: {
            nom: client.nom,
            numero_tva: client.numero_tva,
            email: client.email,
            telephone: client.telephone,
            adresse: client.rue ? { rue: client.rue, code_postal: client.code_postal ?? "", ville: client.ville ?? "" } : chantier,
          },
          chantier: chantier ? { rue: chantier.rue, code_postal: chantier.code_postal, ville: chantier.ville, libelle: chantier.libelle } : null,
        }),
    lignes: devis.document_ligne,
    acceptation: devis.statut === "accepte" && devis.repondu_le ? { nom: devis.reponse_nom, le: devis.repondu_le } : null,
  };
}

// ---------------------------------------------------------------------------
// Affichage
// ---------------------------------------------------------------------------

function BlocAdresse({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold tracking-wide text-gris uppercase">{titre}</p>
      <div className="mt-1 text-sm leading-relaxed">{children}</div>
    </div>
  );
}

export function DocumentDevis({ d }: { d: DonneesDocumentDevis }) {
  const totaux = calculerTotaux(
    d.lignes.map((l) => ({ quantite: l.quantite, prixUnitaireHtva: l.prix_unitaire_htva, tauxTva: l.taux_tva })),
  );
  const mentions = mentionsTva(d.regime_tva, d.lignes.some((l) => l.taux_tva === 6));
  const avecTva = d.regime_tva === "normal";
  const e = d.entreprise;

  return (
    <article className="document-devis relative overflow-hidden rounded-2xl bg-white p-5 text-encre shadow-sm sm:p-8 print:rounded-none print:p-0 print:shadow-none">
      {!d.numero && (
        <p className="mb-4 rounded-lg bg-amber-100 px-3 py-2 text-center text-sm font-semibold text-amber-900">
          Brouillon : ce devis n&apos;a pas encore de numéro et n&apos;est pas valable.
        </p>
      )}

      {/* En-tête : artisan à gauche, titre à droite */}
      <header className="flex flex-col gap-4 border-b border-bord pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {d.logoUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- lien signé temporaire, pas d'optimisation possible
            <img src={d.logoUrl} alt="" className="max-h-16 max-w-28 shrink-0 object-contain" />
          )}
          <div className="min-w-0 text-sm leading-relaxed">
            <p className="text-base font-bold">{e.nom}</p>
            <p>{e.rue}</p>
            <p>{e.code_postal} {e.ville}</p>
            {e.telephone && <p>{e.telephone}</p>}
            {e.email && <p className="break-all">{e.email}</p>}
          </div>
        </div>
        <div className="sm:text-right">
          <h1 className="text-2xl font-bold">Devis</h1>
          {d.numero && <p className="font-semibold">N° {d.numero}</p>}
          {d.date_emission && <p className="text-sm text-gris">Date : {formaterDate(d.date_emission)}</p>}
          {d.date_echeance && <p className="text-sm text-gris">Valable jusqu&apos;au {formaterDate(d.date_echeance)}</p>}
        </div>
      </header>

      {/* Client et chantier */}
      <section className="grid gap-4 border-b border-bord py-5 sm:grid-cols-2">
        <BlocAdresse titre="Client">
          <p className="font-semibold">{d.client.nom}</p>
          {d.client.adresse && (
            <>
              <p>{d.client.adresse.rue}</p>
              <p>{d.client.adresse.code_postal} {d.client.adresse.ville}</p>
            </>
          )}
          {d.client.numero_tva && (
            <p>TVA {d.client.numero_tva.startsWith("BE") ? formaterTva(d.client.numero_tva) : d.client.numero_tva}</p>
          )}
        </BlocAdresse>
        {d.chantier && (
          <BlocAdresse titre="Adresse du chantier">
            {d.chantier.libelle && <p className="font-semibold">{d.chantier.libelle}</p>}
            <p>{d.chantier.rue}</p>
            <p>{d.chantier.code_postal} {d.chantier.ville}</p>
          </BlocAdresse>
        )}
      </section>

      {d.objet && (
        <p className="border-b border-bord py-4">
          <span className="font-semibold">Objet : </span>
          {d.objet}
        </p>
      )}

      {/* Lignes : une carte par ligne sur téléphone, un tableau à l'impression / sur grand écran */}
      <section className="py-4">
        <h2 className="sr-only">Détail des prestations</h2>
        <ul className="divide-y divide-bord sm:hidden print:hidden">
          {d.lignes.map((l, i) => (
            <li key={i} className="flex justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block break-words">{l.description}</span>
                <span className="block text-sm text-gris">
                  {formaterNombre(l.quantite)} {l.unite} × {formaterEuros(l.prix_unitaire_htva)}
                  {avecTva && ` · TVA ${l.taux_tva} %`}
                </span>
              </span>
              <span className="shrink-0 font-medium">
                {formaterEuros(totalLigne({ quantite: l.quantite, prixUnitaireHtva: l.prix_unitaire_htva, tauxTva: l.taux_tva }))}
              </span>
            </li>
          ))}
        </ul>
        <table className="hidden w-full text-sm sm:table print:table">
          <thead>
            <tr className="border-b border-encre text-left text-xs tracking-wide text-gris uppercase">
              <th className="py-2 pr-2 font-semibold">Description</th>
              <th className="px-2 py-2 text-right font-semibold">Qté</th>
              <th className="px-2 py-2 font-semibold">Unité</th>
              <th className="px-2 py-2 text-right font-semibold">P.U. HTVA</th>
              {avecTva && <th className="px-2 py-2 text-right font-semibold">TVA</th>}
              <th className="py-2 pl-2 text-right font-semibold">Total HTVA</th>
            </tr>
          </thead>
          <tbody>
            {d.lignes.map((l, i) => (
              <tr key={i} className="border-b border-bord align-top break-inside-avoid">
                <td className="py-2 pr-2 break-words">{l.description}</td>
                <td className="px-2 py-2 text-right whitespace-nowrap">{formaterNombre(l.quantite)}</td>
                <td className="px-2 py-2">{l.unite}</td>
                <td className="px-2 py-2 text-right whitespace-nowrap">{formaterEuros(l.prix_unitaire_htva)}</td>
                {avecTva && <td className="px-2 py-2 text-right whitespace-nowrap">{l.taux_tva} %</td>}
                <td className="py-2 pl-2 text-right whitespace-nowrap">
                  {formaterEuros(totalLigne({ quantite: l.quantite, prixUnitaireHtva: l.prix_unitaire_htva, tauxTva: l.taux_tva }))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* Totaux */}
      <section className="flex justify-end break-inside-avoid">
        <dl className="flex w-full max-w-xs flex-col gap-1 text-sm">
          <div className="flex justify-between"><dt>Total HTVA</dt><dd>{formaterEuros(totaux.totalHtva)}</dd></div>
          {avecTva &&
            totaux.parTaux.map((t) => (
              <div key={t.taux} className="flex justify-between text-gris">
                <dt>TVA {t.taux} % sur {formaterEuros(t.htva)}</dt>
                <dd>{formaterEuros(t.tva)}</dd>
              </div>
            ))}
          <div className="mt-1 flex justify-between border-t-2 border-encre pt-2 text-lg font-bold">
            <dt>Total {avecTva ? "TVAC" : "à payer"}</dt>
            <dd>{formaterEuros(totaux.totalTvac)}</dd>
          </div>
        </dl>
      </section>

      {d.notes && (
        <section className="mt-5 rounded-xl bg-fond p-4 text-sm whitespace-pre-line break-inside-avoid print:border print:border-bord print:bg-white">
          {d.notes}
        </section>
      )}

      {/* Acceptation ou zone de signature */}
      <section className="mt-5 break-inside-avoid">
        {d.acceptation ? (
          <p className="rounded-xl border border-succes/40 bg-green-50 p-4 text-sm text-succes">
            ✓ Devis accepté en ligne{d.acceptation.nom ? ` par ${d.acceptation.nom}` : ""} le{" "}
            {formaterDateLongue(d.acceptation.le)}.
          </p>
        ) : (
          <div className="hidden grid-cols-2 gap-6 text-sm print:grid">
            <div>
              <p className="font-semibold">Pour accord, date et signature du client :</p>
              <p className="text-gris">Précédé de la mention « Bon pour accord »</p>
              <div className="mt-2 h-24 rounded border border-bord" />
            </div>
          </div>
        )}
      </section>

      {/* Mentions légales */}
      <footer className="mt-6 flex flex-col gap-1 border-t border-bord pt-4 text-xs leading-relaxed text-gris">
        {mentions.map((m) => <p key={m}>{m}</p>)}
        <p>
          {e.nom} · BCE {formaterBce(e.numero_bce)}
          {e.numero_tva && ` · TVA ${formaterTva(e.numero_tva)}`}
          {e.iban && ` · IBAN ${formaterIban(e.iban)}`}
          {e.bic && ` · BIC ${e.bic}`}
        </p>
        {e.mentions_legales && <p className="whitespace-pre-line">{e.mentions_legales}</p>}
      </footer>
    </article>
  );
}

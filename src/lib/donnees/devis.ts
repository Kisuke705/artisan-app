/**
 * Lecture des devis (côté serveur, utilisateur connecté : la RLS s'applique).
 */
import "server-only";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { exigerEntreprise } from "@/lib/auth";
import { calculerTotaux, type TauxTva } from "@/lib/facturation/calculs";
import type { DevisComplet, DevisResume, Document, LigneDocument } from "@/types/modeles";

const SELECTION_COMPLETE = "*, client(*), adresse_chantier(*), document_ligne(*), devis_evenement(*)";

/** Postgres renvoie les « numeric » en texte : on les remet en nombres */
function nombres<T extends Pick<Document, "total_htva" | "total_tva" | "total_tvac">>(d: T): T {
  return { ...d, total_htva: Number(d.total_htva), total_tva: Number(d.total_tva), total_tvac: Number(d.total_tvac) };
}

function lignesEnNombres(lignes: LigneDocument[]): LigneDocument[] {
  return lignes.map((l) => ({ ...l, quantite: Number(l.quantite), prix_unitaire_htva: Number(l.prix_unitaire_htva) }));
}

export async function lireDevis(id: string): Promise<DevisComplet> {
  const { supabase } = await exigerEntreprise();
  const { data } = await supabase
    .from("document")
    .select(SELECTION_COMPLETE)
    .eq("id", id)
    .eq("type", "devis")
    .order("position", { referencedTable: "document_ligne" })
    .order("created_at", { referencedTable: "devis_evenement" })
    .maybeSingle<DevisComplet>();
  if (!data) notFound();
  return { ...nombres(data), document_ligne: lignesEnNombres(data.document_ligne) };
}

export async function listerDevis(limite = 200): Promise<DevisResume[]> {
  const { supabase } = await exigerEntreprise();
  const { data, error } = await supabase
    .from("document")
    .select("*, client(id, nom, telephone, email)")
    .eq("type", "devis")
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) console.error("Liste devis :", error);
  return ((data ?? []) as DevisResume[]).map(nombres);
}

/**
 * Totaux d'un brouillon : en base, ils ne sont calculés qu'à l'émission.
 * Pour la liste, on les recalcule à partir des lignes.
 */
export async function totauxBrouillons(ids: string[]): Promise<Record<string, number>> {
  if (ids.length === 0) return {};
  const { supabase } = await exigerEntreprise();
  const { data } = await supabase
    .from("document_ligne")
    .select("document_id, quantite, prix_unitaire_htva, taux_tva")
    .in("document_id", ids);
  const parDocument = new Map<string, { quantite: number; prixUnitaireHtva: number; tauxTva: TauxTva }[]>();
  for (const l of data ?? []) {
    const liste = parDocument.get(l.document_id) ?? [];
    liste.push({ quantite: Number(l.quantite), prixUnitaireHtva: Number(l.prix_unitaire_htva), tauxTva: l.taux_tva });
    parDocument.set(l.document_id, liste);
  }
  return Object.fromEntries([...parDocument].map(([id, lignes]) => [id, calculerTotaux(lignes).totalTvac]));
}

/** Adresse publique de l'application (pour le lien envoyé au client) */
export async function adresseDuSite(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const hote = h.get("x-forwarded-host") ?? h.get("host");
  const protocole = h.get("x-forwarded-proto") ?? (hote?.startsWith("localhost") ? "http" : "https");
  return `${protocole}://${hote}`;
}

export async function lienPublicDevis(token: string): Promise<string> {
  return `${await adresseDuSite()}/d/${token}`;
}

/** Lien temporaire (1 h) vers le logo de l'entreprise, ou null */
export async function lienLogo(chemin: string | null | undefined): Promise<string | null> {
  if (!chemin) return null;
  const { supabase } = await exigerEntreprise();
  const { data } = await supabase.storage.from("logos").createSignedUrl(chemin, 3600);
  return data?.signedUrl ?? null;
}

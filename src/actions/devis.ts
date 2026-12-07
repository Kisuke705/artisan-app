"use server";
/**
 * Server Actions des devis (côté artisan connecté).
 *
 * Le parcours : 1. Pour qui ? → 2. Lignes → 3. Vérifier et émettre → 4. Envoyer
 * Le devis est un BROUILLON jusqu'à l'émission : tout reste modifiable.
 * À l'émission, la base lui donne son numéro (D-2026-0001) et le fige.
 */
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { exigerEntreprise } from "@/lib/auth";
import { ajusterTaux, regimesPossibles } from "@/lib/devis/regime";
import { ajouterJours } from "@/lib/devis/suivi";
import { regimeParDefaut, verifierDocument } from "@/lib/facturation/regles-tva";
import { aujourdhuiIso } from "@/lib/format";
import { schemaFinalisationDevis, schemaReglagesDevis } from "@/lib/validation/devis";
import { erreursParChamp, lireFormulaire, type EtatFormulaire } from "@/lib/validation/formulaire";
import { schemaLignes, type DonneesLigne } from "@/lib/validation/intervention";
import type { AdresseChantier, Client } from "@/types/modeles";

type Resultat = { ok: true } | { ok: false; message: string };

/**
 * Les messages levés par NOS fonctions SQL (« raise exception », code P0001)
 * sont écrits en français pour l'artisan : on les affiche tels quels.
 * Les autres erreurs (techniques) sont remplacées par un message simple.
 */
function messageBase(erreur: { code?: string; message: string }): string {
  return erreur.code === "P0001" ? erreur.message : "Impossible d'enregistrer. Réessayez.";
}

function rafraichir(devisId?: string) {
  revalidatePath("/devis");
  revalidatePath("/");
  if (devisId) revalidatePath(`/devis/${devisId}`);
}

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

/**
 * Crée un brouillon pour une adresse de chantier, avec des lignes de départ
 * éventuelles (copiées d'une intervention ou d'un autre devis).
 */
async function creerBrouillon(
  adresseId: string,
  depart: {
    lignes?: DonneesLigne[];
    objet?: string | null;
    notes?: string | null;
    interventionId?: string;
  } = {},
): Promise<string> {
  const { supabase, entreprise } = await exigerEntreprise();

  const { data: adresse } = await supabase
    .from("adresse_chantier")
    .select("*, client(*)")
    .eq("id", adresseId)
    .maybeSingle<AdresseChantier & { client: Client }>();
  if (!adresse) throw new Error("Adresse introuvable.");

  const regime = regimeParDefaut(entreprise.regime_tva, {
    type: adresse.client.type,
    numeroTva: adresse.client.numero_tva,
  });

  const { data: devis, error } = await supabase
    .from("document")
    .insert({
      entreprise_id: entreprise.id,
      type: "devis",
      regime_tva: regime,
      client_id: adresse.client.id,
      adresse_chantier_id: adresse.id,
      intervention_id: depart.interventionId ?? null,
      objet: depart.objet ?? null,
      notes: depart.notes ?? null,
    })
    .select("id")
    .single();
  if (error) {
    console.error("Création devis :", error);
    throw new Error("Impossible de créer le devis.");
  }

  if (depart.lignes?.length) {
    const lignes = ajusterTaux(depart.lignes, regime, entreprise.regime_tva, adresse.logement_plus_10_ans);
    const { error: erreurLignes } = await supabase.rpc("remplacer_lignes_document", {
      p_document_id: devis.id,
      p_lignes: lignes,
    });
    if (erreurLignes) {
      console.error("Copie des lignes :", erreurLignes);
      await supabase.from("document").delete().eq("id", devis.id);
      throw new Error("Impossible de copier les lignes.");
    }
  }

  rafraichir();
  return devis.id;
}

/** Écran « Pour qui ? » : toucher une adresse crée le brouillon. */
export async function creerDevis(adresseId: string) {
  const id = await creerBrouillon(adresseId);
  redirect(`/devis/${id}/lignes`);
}

/** Depuis la fiche d'une intervention : le devis reprend ses lignes. */
export async function creerDevisDepuisIntervention(interventionId: string) {
  const { supabase } = await exigerEntreprise();
  const { data: intervention } = await supabase
    .from("intervention")
    .select("adresse_chantier_id, probleme_constate, intervention_ligne(*)")
    .eq("id", interventionId)
    .order("position", { referencedTable: "intervention_ligne" })
    .maybeSingle();
  if (!intervention) throw new Error("Intervention introuvable.");

  const id = await creerBrouillon(intervention.adresse_chantier_id, {
    interventionId,
    lignes: intervention.intervention_ligne.map(versDonneesLigne),
  });
  redirect(`/devis/${id}/lignes`);
}

/** Refaire un devis à partir d'un autre (nouvelle version, devis expiré…). */
export async function dupliquerDevis(devisId: string) {
  const { supabase } = await exigerEntreprise();
  const { data: source } = await supabase
    .from("document")
    .select("adresse_chantier_id, objet, notes, document_ligne(*)")
    .eq("id", devisId)
    .order("position", { referencedTable: "document_ligne" })
    .maybeSingle();
  if (!source?.adresse_chantier_id) throw new Error("Devis introuvable.");

  const id = await creerBrouillon(source.adresse_chantier_id, {
    objet: source.objet,
    notes: source.notes,
    lignes: source.document_ligne.map(versDonneesLigne),
  });
  redirect(`/devis/${id}/lignes`);
}

function versDonneesLigne(l: {
  description: string;
  quantite: number | string;
  unite: string;
  prix_unitaire_htva: number | string;
  taux_tva: 0 | 6 | 21;
}): DonneesLigne {
  return {
    description: l.description,
    quantite: Number(l.quantite),
    unite: l.unite,
    prix_unitaire_htva: Number(l.prix_unitaire_htva),
    taux_tva: l.taux_tva,
  };
}

// ---------------------------------------------------------------------------
// Brouillon : lignes, finalisation, émission
// ---------------------------------------------------------------------------

export async function enregistrerLignesDevis(devisId: string, lignes: DonneesLigne[]): Promise<Resultat> {
  const verif = schemaLignes.safeParse(lignes);
  if (!verif.success) return { ok: false, message: verif.error.issues[0]?.message ?? "Lignes invalides." };

  const { supabase } = await exigerEntreprise();
  const { error } = await supabase.rpc("remplacer_lignes_document", {
    p_document_id: devisId,
    p_lignes: verif.data,
  });
  if (error) {
    console.error("Lignes devis :", error);
    return { ok: false, message: messageBase(error) };
  }
  revalidatePath(`/devis/${devisId}`);
  return { ok: true };
}

/**
 * Écran « Vérifier et émettre ».
 * Deux boutons : « Enregistrer » (reste brouillon) et « Émettre le devis ».
 */
export async function finaliserDevis(
  devisId: string,
  _etat: EtatFormulaire,
  formData: FormData,
): Promise<EtatFormulaire> {
  const valeurs = lireFormulaire(formData);
  const verif = schemaFinalisationDevis.safeParse(valeurs);
  if (!verif.success) return { erreurs: erreursParChamp(verif.error), valeurs };
  const d = verif.data;
  const emettre = valeurs.intention === "emettre";

  const { supabase, entreprise } = await exigerEntreprise();
  if (!regimesPossibles(entreprise.regime_tva).includes(d.regime_tva)) {
    return { erreurs: { regime_tva: "Ce régime n'est pas possible pour votre entreprise." }, valeurs };
  }

  const { data: devis } = await supabase
    .from("document")
    .select("statut, regime_tva, client(*), adresse_chantier(*), document_ligne(*)")
    .eq("id", devisId)
    .maybeSingle<{
      statut: string;
      regime_tva: string;
      client: Client;
      adresse_chantier: AdresseChantier | null;
      document_ligne: { description: string; quantite: number; unite: string; prix_unitaire_htva: number; taux_tva: 0 | 6 | 21; position: number }[];
    }>();
  if (!devis) return { message: "Devis introuvable.", valeurs };
  if (devis.statut !== "brouillon") redirect(`/devis/${devisId}`);

  // 1. Le régime a changé : les taux des lignes suivent
  let lignes = [...devis.document_ligne].sort((a, b) => a.position - b.position).map(versDonneesLigne);
  if (d.regime_tva !== devis.regime_tva) {
    lignes = ajusterTaux(lignes, d.regime_tva, entreprise.regime_tva, devis.adresse_chantier?.logement_plus_10_ans ?? null);
    const { error } = await supabase.rpc("remplacer_lignes_document", { p_document_id: devisId, p_lignes: lignes });
    if (error) return { message: messageBase(error), valeurs };
  }

  // 2. Enregistrer les informations du brouillon
  const { error: erreurMaj } = await supabase
    .from("document")
    .update({
      objet: d.objet,
      notes: d.notes,
      regime_tva: d.regime_tva,
      attestation_tva_6: d.attestation_tva_6,
      // La validité court à partir d'aujourd'hui (jour de l'émission)
      date_echeance: ajouterJours(aujourdhuiIso(), d.validite_jours),
    })
    .eq("id", devisId);
  if (erreurMaj) {
    console.error("Finalisation devis :", erreurMaj);
    return { message: "Impossible d'enregistrer. Réessayez.", valeurs };
  }

  if (!emettre) {
    rafraichir(devisId);
    return { succes: true, message: "Brouillon enregistré." };
  }

  // 3. Vérifier les règles TVA avant d'émettre (la base revérifie de son côté)
  const problemes = verifierDocument({
    regimeEntreprise: entreprise.regime_tva,
    regimeDocument: d.regime_tva,
    lignes: lignes.map((l) => ({ tauxTva: l.taux_tva })),
    client: { type: devis.client.type, numeroTva: devis.client.numero_tva },
    adresse: devis.adresse_chantier ? { logementPlus10Ans: devis.adresse_chantier.logement_plus_10_ans } : null,
    attestationTva6: d.attestation_tva_6,
  });
  if (problemes.length > 0) {
    rafraichir(devisId);
    return { message: problemes.join(" "), valeurs };
  }

  // 4. Émettre : la base attribue le numéro et fige le devis
  const { error: erreurEmission } = await supabase.rpc("emettre_document", { p_document_id: devisId });
  if (erreurEmission) {
    console.error("Émission devis :", erreurEmission);
    return { message: messageBase(erreurEmission), valeurs };
  }

  rafraichir(devisId);
  redirect(`/devis/${devisId}?emis=1`);
}

export async function supprimerDevis(devisId: string): Promise<EtatFormulaire> {
  const { supabase } = await exigerEntreprise();
  const { error } = await supabase.from("document").delete().eq("id", devisId).eq("statut", "brouillon");
  if (error) return { message: messageBase(error) };
  rafraichir();
  redirect("/devis");
}

// ---------------------------------------------------------------------------
// Après l'émission : envoi, relances, réponses
// ---------------------------------------------------------------------------

/** Appelé quand l'artisan touche « WhatsApp », « Email », « SMS » ou « Copier le lien » */
export async function marquerEnvoye(devisId: string): Promise<Resultat> {
  const { supabase } = await exigerEntreprise();
  const { error } = await supabase.rpc("marquer_devis_envoye", { p_document_id: devisId });
  if (error) return { ok: false, message: messageBase(error) };
  rafraichir(devisId);
  return { ok: true };
}

export async function enregistrerRelance(devisId: string): Promise<Resultat> {
  const { supabase } = await exigerEntreprise();
  const { error } = await supabase.rpc("enregistrer_relance", { p_document_id: devisId });
  if (error) return { ok: false, message: messageBase(error) };
  rafraichir(devisId);
  return { ok: true };
}

export async function marquerQuestionTraitee(devisId: string) {
  const { supabase } = await exigerEntreprise();
  await supabase.from("document").update({ question_en_attente: false }).eq("id", devisId);
  rafraichir(devisId);
}

/** Le client a répondu par téléphone : l'artisan note la réponse lui-même. */
export async function noterReponse(devisId: string, reponse: "accepte" | "refuse"): Promise<EtatFormulaire> {
  const { supabase } = await exigerEntreprise();
  const { error } = await supabase
    .from("document")
    .update({ statut: reponse, repondu_le: new Date().toISOString(), question_en_attente: false })
    .eq("id", devisId);
  if (error) return { message: messageBase(error) };
  rafraichir(devisId);
  return { succes: true };
}

// ---------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------

export async function enregistrerReglagesDevis(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
  const valeurs = lireFormulaire(formData);
  const verif = schemaReglagesDevis.safeParse(valeurs);
  if (!verif.success) return { erreurs: erreursParChamp(verif.error), valeurs };

  const { supabase, entreprise } = await exigerEntreprise();
  const { error } = await supabase.from("entreprise").update(verif.data).eq("id", entreprise.id);
  if (error) {
    console.error("Réglages devis :", error);
    return { message: "Impossible d'enregistrer. Réessayez.", valeurs };
  }
  revalidatePath("/", "layout");
  return { succes: true, message: "Réglages enregistrés." };
}

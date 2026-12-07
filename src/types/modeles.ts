/**
 * Types TypeScript qui décrivent les lignes de nos tables.
 * Ils doivent rester alignés avec supabase/migrations/*.sql.
 * (Plus tard, on pourra les générer automatiquement avec
 * « npx supabase gen types typescript --local ».)
 */
import type { RegimeTvaDocument, RegimeTvaEntreprise } from "@/lib/facturation/regles-tva";
import type { Domaine } from "@/lib/interventions";

export type Entreprise = {
  id: string;
  nom: string;
  numero_bce: string;
  numero_tva: string | null;
  regime_tva: RegimeTvaEntreprise;
  rue: string;
  code_postal: string;
  ville: string;
  pays: string;
  email: string | null;
  telephone: string | null;
  iban: string | null;
  bic: string | null;
  logo_chemin: string | null;
  mentions_legales: string | null;
  delai_paiement_jours: number;
  validite_devis_jours: number;
  relances_actives: boolean;
  relance_1_jours: number;
  relance_2_jours: number;
  created_at: string;
};

export type RoleUtilisateur = "patron" | "technicien";

export type Utilisateur = {
  id: string;
  entreprise_id: string;
  role: RoleUtilisateur;
  nom_complet: string | null;
  created_at: string;
};

export type TypeClient = "particulier" | "entreprise";

export type Client = {
  id: string;
  entreprise_id: string;
  type: TypeClient;
  nom: string;
  telephone: string | null;
  email: string | null;
  numero_tva: string | null;
  // adresse de facturation (facultative)
  rue: string | null;
  code_postal: string | null;
  ville: string | null;
  pays: string;
  notes: string | null;
  created_at: string;
};

export type AdresseChantier = {
  id: string;
  entreprise_id: string;
  client_id: string;
  libelle: string | null;
  rue: string;
  code_postal: string;
  ville: string;
  logement_plus_10_ans: boolean | null;
  notes: string | null;
  created_at: string;
};

export type ClientAvecAdresses = Client & { adresse_chantier: AdresseChantier[] };

export type Intervention = {
  id: string;
  entreprise_id: string;
  adresse_chantier_id: string;
  technicien_id: string | null;
  date_intervention: string; // « 2026-11-25 »
  heure_debut: string | null; // « 08:30:00 »
  heure_fin: string | null;
  domaine: Domaine;
  probleme_constate: string | null;
  travaux_effectues: string | null;
  probleme_resolu: boolean | null;
  statut: "brouillon" | "terminee" | "facturee";
  signature_chemin: string | null;
  signataire_nom: string | null;
  signe_le: string | null;
  created_at: string;
  updated_at: string;
};

export type LigneIntervention = {
  id: string;
  intervention_id: string;
  position: number;
  description: string;
  quantite: number;
  unite: string;
  prix_unitaire_htva: number;
  taux_tva: 0 | 6 | 21;
};

export type Photo = {
  id: string;
  intervention_id: string;
  moment: "avant" | "apres";
  chemin: string;
  created_at: string;
};

export type Prestation = {
  id: string;
  entreprise_id: string;
  description: string;
  unite: string;
  prix_unitaire_htva: number;
  domaine: Intervention["domaine"] | null;
  actif: boolean;
};

/** Intervention avec tout ce qu'il faut pour l'afficher */
export type InterventionComplete = Intervention & {
  adresse_chantier: AdresseChantier & { client: Client };
  intervention_ligne: LigneIntervention[];
  photo: Photo[];
};

/** Devis, facture ou note de crédit (table « document ») */
export type Document = {
  id: string;
  entreprise_id: string;
  type: "devis" | "facture" | "note_credit";
  regime_tva: RegimeTvaDocument;
  statut: "brouillon" | "emis" | "envoye" | "accepte" | "refuse" | "paye" | "annule";
  client_id: string;
  adresse_chantier_id: string | null;
  intervention_id: string | null;
  document_origine_id: string | null;
  numero: string | null;
  date_emission: string | null;
  date_echeance: string | null;
  attestation_tva_6: boolean;
  objet: string | null;
  notes: string | null;
  entreprise_snapshot: Record<string, unknown> | null;
  client_snapshot: Record<string, unknown> | null;
  total_htva: number;
  total_tva: number;
  total_tvac: number;
  token_public: string;
  envoye_le: string | null;
  ouvert_le: string | null;
  repondu_le: string | null;
  reponse_nom: string | null;
  reponse_message: string | null;
  question_en_attente: boolean;
  relances_envoyees: number;
  derniere_relance_le: string | null;
  created_at: string;
};

export type LigneDocument = {
  id: string;
  document_id: string;
  position: number;
  description: string;
  quantite: number;
  unite: string;
  prix_unitaire_htva: number;
  taux_tva: 0 | 6 | 21;
};

export type EvenementDevis = {
  id: string;
  document_id: string;
  type: "emis" | "envoye" | "ouvert" | "relance" | "accepte" | "refuse" | "question" | "question_traitee";
  par_client: boolean;
  detail: string | null;
  created_at: string;
};

/** Devis avec son client, son adresse, ses lignes et son historique */
export type DevisComplet = Document & {
  client: Client;
  adresse_chantier: AdresseChantier | null;
  document_ligne: LigneDocument[];
  devis_evenement: EvenementDevis[];
};

/** Devis dans une liste */
export type DevisResume = Document & { client: Pick<Client, "id" | "nom" | "telephone" | "email"> };

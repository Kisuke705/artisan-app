/**
 * Packs de démarrage par métier.
 *
 * Un artisan qui commence n'a pas envie de remplir un catalogue vide :
 * il choisit son métier et reçoit une liste de prestations courantes,
 * qu'il ajuste ensuite à ses propres prix.
 *
 * ⚠️ Les prix sont des EXEMPLES indicatifs (HTVA, Belgique, 2026) pour que le
 * premier devis aille vite. Chaque artisan doit les adapter : ils ne
 * reflètent ni un barème officiel ni ses tarifs réels.
 */
import type { Domaine } from "@/lib/interventions";

export type PrestationPack = {
  description: string;
  unite: string;
  prix: number; // HTVA, en euros
  domaine: Domaine | null; // null = commun à tous les domaines (déplacement, main d'œuvre)
};

export type Metier = "plombier" | "electricien" | "chauffagiste" | "serrurier" | "peintre";

type Pack = { libelle: string; emoji: string; domaine: Domaine; prestations: PrestationPack[] };

/** Construit les lignes d'un pack : les deux premières sont communes */
function pack(
  libelle: string,
  emoji: string,
  domaine: Domaine,
  communes: { deplacement: number; heure: number },
  propres: [description: string, unite: string, prix: number][],
): Pack {
  return {
    libelle,
    emoji,
    domaine,
    prestations: [
      { description: "Déplacement", unite: "forfait", prix: communes.deplacement, domaine: null },
      { description: "Main d'œuvre", unite: "heure", prix: communes.heure, domaine: null },
      ...propres.map(([description, unite, prix]) => ({ description, unite, prix, domaine })),
    ],
  };
}

export const PACKS_METIER: Record<Metier, Pack> = {
  plombier: pack("Plombier", "🚿", "plomberie", { deplacement: 35, heure: 55 }, [
    ["Recherche de fuite", "forfait", 95],
    ["Débouchage canalisation", "forfait", 110],
    ["Remplacement mitigeur (pose)", "pièce", 55],
    ["Fourniture mitigeur évier", "pièce", 75],
    ["Remplacement mécanisme de chasse WC", "forfait", 85],
    ["Remplacement siphon", "pièce", 45],
    ["Remplacement flexible", "pièce", 25],
    ["Raccordement lave-linge / lave-vaisselle", "forfait", 75],
    ["Pose chauffe-eau électrique", "forfait", 280],
    ["Fourniture chauffe-eau électrique 150 L", "pièce", 520],
    ["Tuyau multicouche 16 mm (fourni et posé)", "m", 14],
    ["Évacuation PVC 40 mm (fournie et posée)", "m", 18],
  ]),
  electricien: pack("Électricien", "⚡", "electricite", { deplacement: 35, heure: 60 }, [
    ["Recherche de panne", "heure", 65],
    ["Remplacement prise", "pièce", 35],
    ["Ajout prise (fournie et posée)", "pièce", 85],
    ["Remplacement interrupteur", "pièce", 35],
    ["Ajout point lumineux", "pièce", 110],
    ["Remplacement disjoncteur", "pièce", 75],
    ["Remplacement différentiel 30 mA", "pièce", 160],
    ["Câble 3G2,5 sous gaine (fourni et posé)", "m", 9],
    ["Nouveau tableau électrique (fourni et posé)", "forfait", 1450],
    ["Schémas unifilaire et de position (préparation du contrôle RGIE)", "forfait", 350],
  ]),
  chauffagiste: pack("Chauffagiste", "🔥", "chauffage", { deplacement: 35, heure: 60 }, [
    ["Entretien chaudière gaz + attestation", "forfait", 130],
    ["Entretien chaudière mazout + attestation", "forfait", 170],
    ["Dépannage chaudière (première heure)", "forfait", 95],
    ["Purge et équilibrage des radiateurs", "forfait", 75],
    ["Remplacement vanne thermostatique", "pièce", 65],
    ["Remplacement thermostat d'ambiance", "pièce", 150],
    ["Remplacement circulateur", "pièce", 290],
    ["Remplacement vase d'expansion", "pièce", 220],
    ["Ajout radiateur (fourni et posé)", "pièce", 480],
    ["Désembouage de l'installation", "forfait", 450],
  ]),
  serrurier: pack("Serrurier", "🔑", "serrurerie", { deplacement: 45, heure: 60 }, [
    ["Ouverture de porte claquée", "forfait", 95],
    ["Ouverture de porte fermée à clé", "forfait", 160],
    ["Remplacement cylindre (pose)", "pièce", 60],
    ["Fourniture cylindre de sécurité", "pièce", 145],
    ["Remplacement serrure en applique", "pièce", 180],
    ["Pose serrure multipoints", "forfait", 420],
    ["Pose verrou supplémentaire", "pièce", 140],
    ["Reproduction clé de sécurité", "pièce", 35],
    ["Supplément urgence (soir, week-end)", "forfait", 60],
  ]),
  peintre: pack("Peintre", "🖌️", "peinture", { deplacement: 35, heure: 45 }, [
    ["Protection et préparation des supports", "m²", 6],
    ["Rebouchage et ponçage", "m²", 8],
    ["Enduit de lissage", "m²", 18],
    ["Pose toile de rénovation", "m²", 14],
    ["Peinture murs (2 couches)", "m²", 16],
    ["Peinture plafond (2 couches)", "m²", 19],
    ["Peinture porte (2 faces)", "pièce", 95],
    ["Peinture châssis", "pièce", 120],
    ["Peinture façade", "m²", 35],
    ["Fourniture peinture (seau de 10 L)", "pièce", 85],
  ]),
};

export const LISTE_METIERS = Object.keys(PACKS_METIER) as Metier[];

/** Compare deux descriptions sans tenir compte des majuscules, accents et espaces */
export function cleDescription(description: string): string {
  return description
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/**
 * Prestations du pack qui ne sont pas déjà dans le catalogue.
 * Importer deux fois le même pack (ou deux packs qui partagent
 * « Déplacement ») ne crée donc aucun doublon.
 */
export function prestationsAImporter(metier: Metier, descriptionsExistantes: string[]): PrestationPack[] {
  const deja = new Set(descriptionsExistantes.map(cleDescription));
  return PACKS_METIER[metier].prestations.filter((p) => !deja.has(cleDescription(p.description)));
}

/**
 * Validation des formulaires du module devis.
 */
import { z } from "zod";
import { texteOptionnel } from "./formulaire";

const entier = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, message)
    .transform(Number)
    .pipe(z.number().min(min, message).max(max, message));

/** Écran « Vérifier et émettre » d'un devis */
export const schemaFinalisationDevis = z.object({
  objet: texteOptionnel.refine((v) => v === null || v.length <= 200, "200 caractères maximum."),
  regime_tva: z.enum(["normal", "autoliquidation", "franchise"], { error: "Choisissez le régime TVA." }),
  attestation_tva_6: z
    .string()
    .optional()
    .transform((v) => v === "on"),
  validite_jours: entier(7, 180, "Entre 7 et 180 jours."),
  notes: texteOptionnel.refine((v) => v === null || v.length <= 2000, "2000 caractères maximum."),
});
export type DonneesFinalisation = z.infer<typeof schemaFinalisationDevis>;

/** Réglages des devis (validité et relances) */
export const schemaReglagesDevis = z
  .object({
    validite_devis_jours: entier(7, 180, "Entre 7 et 180 jours."),
    relances_actives: z
      .string()
      .optional()
      .transform((v) => v === "on"),
    relance_1_jours: entier(1, 30, "Entre 1 et 30 jours."),
    relance_2_jours: entier(2, 60, "Entre 2 et 60 jours."),
  })
  .refine((d) => d.relance_2_jours > d.relance_1_jours, {
    path: ["relance_2_jours"],
    message: "La 2e relance doit venir après la 1re.",
  });

/** Réponse du client sur la page publique */
export const schemaReponseClient = z
  .object({
    reponse: z.enum(["accepte", "refuse", "question"], { error: "Réponse inconnue." }),
    nom: texteOptionnel.refine((v) => v === null || v.length <= 120, "120 caractères maximum."),
    message: texteOptionnel.refine((v) => v === null || v.length <= 2000, "2000 caractères maximum."),
    accord: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    if (d.reponse === "accepte") {
      if (!d.nom) ctx.addIssue({ code: "custom", path: ["nom"], message: "Indiquez votre nom pour accepter le devis." });
      if (d.accord !== "on")
        ctx.addIssue({ code: "custom", path: ["accord"], message: "Cochez la case « Bon pour accord »." });
    }
    if (d.reponse === "question" && !d.message) {
      ctx.addIssue({ code: "custom", path: ["message"], message: "Écrivez votre question." });
    }
  });

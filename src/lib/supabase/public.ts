/**
 * Client Supabase « visiteur » : pour la page publique du devis.
 *
 * Aucune session, aucun cookie : il parle à la base avec le rôle « anon ».
 * Ce rôle ne peut RIEN lire directement (RLS) ; il peut seulement appeler
 * les trois fonctions prévues pour le client : devis_public,
 * marquer_devis_ouvert et repondre_devis, avec le lien secret.
 */
import "server-only";
import { createClient } from "@supabase/supabase-js";

export function creerClientPublic() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

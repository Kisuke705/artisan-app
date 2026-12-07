-- =====================================================================
-- 8. DEVIS : envoi, page client, réponses et relances
-- =====================================================================
-- Le devis existe déjà dans la table « document » (type = 'devis') et
-- s'émet avec emettre_document(). Ce fichier ajoute tout ce qui se
-- passe APRÈS l'émission :
--   - un lien secret que le client ouvre sans compte ;
--   - le suivi : envoyé, ouvert, accepté, refusé, question ;
--   - les relances (J+3 et J+7 par défaut, réglables) ;
--   - un historique des événements de chaque devis.
-- =====================================================================


-- ---------- Réglages des devis (fiche entreprise) ------------------------

alter table entreprise
  add column validite_devis_jours int not null default 30 check (validite_devis_jours between 7 and 180),
  add column relances_actives     boolean not null default true,
  add column relance_1_jours      int not null default 3 check (relance_1_jours between 1 and 30),
  add column relance_2_jours      int not null default 7 check (relance_2_jours between 2 and 60),
  add constraint relances_dans_l_ordre check (relance_2_jours > relance_1_jours);


-- ---------- Colonnes de suivi d'un document -------------------------------

alter table document
  -- Titre court du devis : « Remplacement chaudière », « Rénovation salle de bain »
  add column objet text check (char_length(objet) <= 200),
  -- Lien secret de la page client : 48 caractères aléatoires, impossible à deviner
  add column token_public text not null unique
    default encode(extensions.gen_random_bytes(24), 'hex'),
  add column ouvert_le           timestamptz,  -- première ouverture par le client
  add column repondu_le          timestamptz,  -- acceptation ou refus
  add column reponse_nom         text,         -- nom tapé par le client en acceptant
  add column reponse_message     text,         -- commentaire du client
  add column question_en_attente boolean not null default false,
  add column relances_envoyees   int not null default 0 check (relances_envoyees between 0 and 10),
  add column derniere_relance_le timestamptz;


-- ---------- Protection d'un document émis (version complétée) ------------
-- Même règle qu'avant : un document émis ne change plus. On autorise
-- seulement les colonnes de SUIVI (statut, envoi, ouverture, réponse,
-- relances). Pour un devis, le statut suit un ordre logique.

create or replace function proteger_document() returns trigger
language plpgsql as $$
declare
  v_modifiables text[] := array[
    'statut', 'envoye_le', 'paye_le',
    'ouvert_le', 'repondu_le', 'reponse_nom', 'reponse_message',
    'question_en_attente', 'relances_envoyees', 'derniere_relance_le'
  ];
begin
  if tg_op = 'DELETE' then
    if old.statut <> 'brouillon' then
      raise exception 'Le document % est émis : il ne peut pas être supprimé.', old.numero;
    end if;
    return old;
  end if;

  -- Cas 1 : brouillon. Tout est modifiable, sauf l'émission « à la main ».
  if old.statut = 'brouillon' then
    if (new.statut <> 'brouillon' or new.numero is not null)
       and coalesce(current_setting('app.emission_en_cours', true), '') <> 'oui' then
      raise exception 'Pour émettre un document, utilisez la fonction emettre_document().';
    end if;
    return new;
  end if;

  -- Cas 2 : document émis. Seules les colonnes de suivi changent.
  if (to_jsonb(new) - v_modifiables) is distinct from (to_jsonb(old) - v_modifiables) then
    raise exception 'Le document % est émis : il ne peut plus être modifié. Faites une note de crédit.', old.numero;
  end if;

  -- Ordre des statuts d'un devis :
  --   émis → envoyé → accepté / refusé ; un refus peut devenir une acceptation
  if old.type = 'devis' and new.statut is distinct from old.statut then
    if not (
         (old.statut = 'emis'    and new.statut in ('envoye', 'accepte', 'refuse'))
      or (old.statut = 'envoye'  and new.statut in ('accepte', 'refuse'))
      or (old.statut = 'refuse'  and new.statut = 'accepte')
    ) then
      raise exception 'Le devis % ne peut pas passer de « % » à « % ».', old.numero, old.statut, new.statut;
    end if;
  end if;

  if new.statut = 'paye' and new.paye_le is null then
    new.paye_le := current_date;
  end if;
  return new;
end $$;


-- ---------- Historique des événements d'un devis ---------------------------

create type type_evenement_devis as enum (
  'emis', 'envoye', 'ouvert', 'relance', 'accepte', 'refuse', 'question', 'question_traitee'
);

create table devis_evenement (
  id            uuid primary key default gen_random_uuid(),
  entreprise_id uuid not null,
  document_id   uuid not null,
  type          type_evenement_devis not null,
  par_client    boolean not null default false,  -- action du client (page publique) ou de l'artisan
  detail        text,
  created_at    timestamptz not null default now(),
  foreign key (document_id, entreprise_id) references document (id, entreprise_id) on delete cascade
);
create index devis_evenement_par_document on devis_evenement (document_id, created_at);

-- Lecture seule pour l'artisan. Aucune règle d'écriture : l'historique
-- n'est rempli que par la base elle-même (trigger et fonctions ci-dessous).
alter table devis_evenement enable row level security;
create policy "lire_mes_evenements" on devis_evenement
  for select using (entreprise_id = current_entreprise_id());


-- Le trigger note chaque changement dans l'historique.
-- « security definer » : il écrit dans devis_evenement malgré la RLS.
create function journaliser_devis() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_client boolean := coalesce(current_setting('app.reponse_client', true), '') = 'oui';
begin
  if new.statut is distinct from old.statut
     and new.statut in ('emis', 'envoye', 'accepte', 'refuse') then
    insert into devis_evenement (entreprise_id, document_id, type, par_client, detail)
    values (new.entreprise_id, new.id, new.statut::text::type_evenement_devis, v_client,
            case when v_client and new.statut in ('accepte', 'refuse')
                 then nullif(concat_ws(' — ', new.reponse_nom, new.reponse_message), '') end);
  end if;

  if old.ouvert_le is null and new.ouvert_le is not null then
    insert into devis_evenement (entreprise_id, document_id, type, par_client)
    values (new.entreprise_id, new.id, 'ouvert', true);
  end if;

  if new.relances_envoyees > old.relances_envoyees then
    insert into devis_evenement (entreprise_id, document_id, type, detail)
    values (new.entreprise_id, new.id, 'relance', 'Relance n° ' || new.relances_envoyees);
  end if;

  if old.question_en_attente and not new.question_en_attente and not v_client then
    insert into devis_evenement (entreprise_id, document_id, type)
    values (new.entreprise_id, new.id, 'question_traitee');
  end if;

  return new;
end $$;

create trigger devis_journal
  after update on document
  for each row when (new.type = 'devis')
  execute function journaliser_devis();


-- =====================================================================
-- Côté ARTISAN (connecté : la RLS s'applique, pas de security definer)
-- =====================================================================

-- Enregistrer toutes les lignes d'un document d'un coup (comme pour les
-- interventions). Le trigger document_ligne_protection refuse si le
-- document est déjà émis.
create function remplacer_lignes_document(p_document_id uuid, p_lignes jsonb)
returns void
language plpgsql as $$
declare
  v_entreprise_id uuid;
begin
  select entreprise_id into v_entreprise_id from document where id = p_document_id;
  if v_entreprise_id is null then
    raise exception 'Document introuvable.';
  end if;

  delete from document_ligne where document_id = p_document_id;

  insert into document_ligne
    (entreprise_id, document_id, position, description, quantite, unite, prix_unitaire_htva, taux_tva)
  select
    v_entreprise_id,
    p_document_id,
    ligne.numero::int,
    ligne.donnees ->> 'description',
    (ligne.donnees ->> 'quantite')::numeric,
    ligne.donnees ->> 'unite',
    (ligne.donnees ->> 'prix_unitaire_htva')::numeric,
    (ligne.donnees ->> 'taux_tva')::smallint
  from jsonb_array_elements(p_lignes) with ordinality as ligne(donnees, numero);
end $$;

-- L'artisan a envoyé le lien (WhatsApp, email, SMS…)
create function marquer_devis_envoye(p_document_id uuid) returns void
language plpgsql as $$
begin
  update document
  set envoye_le = coalesce(envoye_le, now()),
      statut    = case when statut = 'emis' then 'envoye'::statut_document else statut end
  where id = p_document_id and type = 'devis' and statut <> 'brouillon';
  if not found then
    raise exception 'Devis introuvable ou pas encore émis.';
  end if;
end $$;

-- L'artisan a relancé le client
create function enregistrer_relance(p_document_id uuid) returns void
language plpgsql as $$
begin
  update document
  set relances_envoyees   = relances_envoyees + 1,
      derniere_relance_le = now()
  where id = p_document_id and type = 'devis' and statut in ('emis', 'envoye');
  if not found then
    raise exception 'Ce devis ne peut plus être relancé.';
  end if;
end $$;


-- =====================================================================
-- Côté CLIENT (page publique, sans compte)
-- =====================================================================
-- Le client n'a pas de compte : il n'a que le lien secret. Ces trois
-- fonctions sont les SEULES portes d'entrée. Elles ne donnent accès
-- qu'au devis correspondant au lien, et seulement s'il est émis.

-- Date du jour en Belgique
create function aujourdhui_bruxelles() returns date
language sql stable as $$ select (now() at time zone 'Europe/Brussels')::date $$;


create function devis_public(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_doc    document;
  v_lignes jsonb;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then
    return null;
  end if;

  select * into v_doc from document
  where token_public = p_token and type = 'devis' and statut <> 'brouillon';
  if v_doc.id is null then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
           'description', description, 'quantite', quantite, 'unite', unite,
           'prix_unitaire_htva', prix_unitaire_htva, 'taux_tva', taux_tva)
         order by position, id), '[]'::jsonb)
  into v_lignes
  from document_ligne where document_id = v_doc.id;

  return jsonb_build_object(
    'entreprise_id',     v_doc.entreprise_id,
    'numero',            v_doc.numero,
    'objet',             v_doc.objet,
    'statut',            v_doc.statut,
    'expire',            v_doc.statut in ('emis', 'envoye') and v_doc.date_echeance < aujourdhui_bruxelles(),
    'regime_tva',        v_doc.regime_tva,
    'attestation_tva_6', v_doc.attestation_tva_6,
    'date_emission',     v_doc.date_emission,
    'date_echeance',     v_doc.date_echeance,
    'notes',             v_doc.notes,
    'total_htva',        v_doc.total_htva,
    'total_tva',         v_doc.total_tva,
    'total_tvac',        v_doc.total_tvac,
    'repondu_le',        v_doc.repondu_le,
    'reponse_nom',       v_doc.reponse_nom,
    -- Les réglages internes (relances…) ne regardent pas le client
    'entreprise',        v_doc.entreprise_snapshot
                           - 'validite_devis_jours' - 'relances_actives'
                           - 'relance_1_jours' - 'relance_2_jours',
    'client',            v_doc.client_snapshot,
    'lignes',            v_lignes
  );
end $$;


-- Première ouverture de la page par le client
create function marquer_devis_ouvert(p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  update document set ouvert_le = now()
  where token_public = p_token and type = 'devis' and statut <> 'brouillon' and ouvert_le is null;
end $$;


-- Réponse du client : 'accepte', 'refuse' ou 'question'
create function repondre_devis(p_token text, p_reponse text, p_nom text, p_message text)
returns statut_document
language plpgsql security definer set search_path = public as $$
declare
  v_doc     document;
  v_nom     text := nullif(btrim(p_nom), '');
  v_message text := nullif(btrim(p_message), '');
begin
  select * into v_doc from document
  where token_public = p_token and type = 'devis' and statut <> 'brouillon'
  for update;
  if v_doc.id is null then
    raise exception 'Devis introuvable.';
  end if;

  if char_length(v_nom) > 120 or char_length(v_message) > 2000 then
    raise exception 'Votre message est trop long.';
  end if;

  -- Ce drapeau dit au trigger d'historique que c'est le CLIENT qui agit
  perform set_config('app.reponse_client', 'oui', true);

  if p_reponse = 'accepte' then
    if v_doc.statut = 'accepte' then
      raise exception 'Ce devis est déjà accepté.';
    end if;
    if v_doc.statut not in ('emis', 'envoye', 'refuse') then
      raise exception 'Ce devis ne peut plus être accepté.';
    end if;
    if v_doc.date_echeance < aujourdhui_bruxelles() then
      raise exception 'Ce devis a expiré. Contactez l''artisan pour en recevoir une nouvelle version.';
    end if;
    if v_nom is null then
      raise exception 'Indiquez votre nom pour accepter le devis.';
    end if;
    update document set
      statut = 'accepte', repondu_le = now(), reponse_nom = v_nom, reponse_message = v_message,
      question_en_attente = false, ouvert_le = coalesce(ouvert_le, now())
    where id = v_doc.id;

  elsif p_reponse = 'refuse' then
    if v_doc.statut not in ('emis', 'envoye') then
      raise exception 'Ce devis a déjà reçu une réponse.';
    end if;
    update document set
      statut = 'refuse', repondu_le = now(), reponse_nom = v_nom, reponse_message = v_message,
      question_en_attente = false, ouvert_le = coalesce(ouvert_le, now())
    where id = v_doc.id;

  elsif p_reponse = 'question' then
    if v_message is null then
      raise exception 'Écrivez votre question.';
    end if;
    if (select count(*) from devis_evenement
        where document_id = v_doc.id and type = 'question') >= 20 then
      raise exception 'Trop de questions sur ce devis : appelez directement l''artisan.';
    end if;
    update document set question_en_attente = true, ouvert_le = coalesce(ouvert_le, now())
    where id = v_doc.id;
    insert into devis_evenement (entreprise_id, document_id, type, par_client, detail)
    values (v_doc.entreprise_id, v_doc.id, 'question', true, concat_ws(' — ', v_nom, v_message));

  else
    raise exception 'Réponse inconnue.';
  end if;

  perform set_config('app.reponse_client', '', true);
  return (select statut from document where id = v_doc.id);
end $$;


-- ---------- Droits d'exécution ---------------------------------------------
-- Supabase donne par défaut l'exécution de toute fonction à « anon ».
-- On fixe explicitement qui peut appeler quoi.

revoke execute on function remplacer_lignes_document, marquer_devis_envoye, enregistrer_relance
  from public, anon;
grant execute on function remplacer_lignes_document, marquer_devis_envoye, enregistrer_relance
  to authenticated;

revoke execute on function devis_public, marquer_devis_ouvert, repondre_devis from public;
grant execute on function devis_public, marquer_devis_ouvert, repondre_devis to anon, authenticated;

revoke execute on function journaliser_devis from public, anon, authenticated;


-- ---------- Logos lisibles par la page client ------------------------------
-- Le logo est imprimé sur chaque devis : ce n'est pas une donnée secrète.
-- Le client (sans compte) doit pouvoir l'afficher. Les chemins contiennent
-- l'identifiant aléatoire de l'entreprise : impossibles à deviner.
create policy "logos_lisibles_par_tous" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'logos');

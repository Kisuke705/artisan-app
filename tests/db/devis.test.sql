-- =====================================================================
-- Tests du module devis : lien client, réponses, relances, historique
-- Lancement : npm run test:db
-- =====================================================================
\ir outils.sql

-- Se présenter comme un visiteur SANS compte (le client qui ouvre le lien)
create function pg_temp.anonyme() returns void
language plpgsql as $$
begin
  -- Comme Supabase : un jeton « anon » sans identifiant d'utilisateur
  perform set_config('request.jwt.claims', '{"role": "anon"}', false);
  perform set_config('role', 'anon', false);
end $$;

-- Nombre d'événements d'un type pour un devis (lu en administrateur)
create function pg_temp.evenements(p_document uuid, p_type text) returns int
language sql security definer as $$
  select count(*)::int from devis_evenement where document_id = p_document and type::text = p_type
$$;

grant execute on all functions in schema pg_temp to anon, authenticated;

-- ---------- Préparation : Gaëlle (plombière) et Hugo (électricien) ---------

insert into auth.users (id, email) values
  ('de510000-0000-0000-0000-0000000000a1', 'gaelle@sanitaire.be'),
  ('de510000-0000-0000-0000-0000000000b2', 'hugo@elec.be');

select pg_temp.connecter('de510000-0000-0000-0000-0000000000a1');
select creer_entreprise('Gaëlle Sanitaire', '0123456749', 'BE0123456749', 'assujetti',
                        'Rue Neuve 5', '1000', 'Bruxelles');
insert into client (id, entreprise_id, nom, type, telephone)
  values ('de51c000-0000-0000-0000-000000000001', current_entreprise_id(), 'Mme Peeters', 'particulier', '0470 11 22 33');
insert into adresse_chantier (id, entreprise_id, client_id, rue, code_postal, ville, logement_plus_10_ans)
  values ('de51ad00-0000-0000-0000-000000000001', current_entreprise_id(),
          'de51c000-0000-0000-0000-000000000001', 'Rue du Midi 9', '1000', 'Bruxelles', true);

-- Devis n° 1 : deux lignes à 21 %
insert into document (id, entreprise_id, type, client_id, adresse_chantier_id, objet)
  values ('de51d000-0000-0000-0000-000000000001', current_entreprise_id(), 'devis',
          'de51c000-0000-0000-0000-000000000001', 'de51ad00-0000-0000-0000-000000000001',
          'Remplacement chauffe-eau');
select remplacer_lignes_document('de51d000-0000-0000-0000-000000000001',
  '[{"description": "Chauffe-eau 150 L", "quantite": 1, "unite": "pièce", "prix_unitaire_htva": 690, "taux_tva": 21},
    {"description": "Main d''œuvre", "quantite": 3, "unite": "heure", "prix_unitaire_htva": 55, "taux_tva": 21}]');

create temp table jeton as
  select token_public as valeur from document where id = 'de51d000-0000-0000-0000-000000000001';
grant select on jeton to anon, authenticated;


\echo '--- Lignes du devis ---'

select pg_temp.verifier(
  (select array_agg(description order by position) from document_ligne
   where document_id = 'de51d000-0000-0000-0000-000000000001')
    = array['Chauffe-eau 150 L', 'Main d''œuvre'],
  'remplacer_lignes_document enregistre les lignes dans l''ordre');

select pg_temp.verifier(
  (select valeur from jeton) ~ '^[0-9a-f]{48}$',
  'Chaque devis reçoit un lien secret de 48 caractères');


\echo '--- Un brouillon reste invisible pour le client ---'

select pg_temp.anonyme();
select pg_temp.verifier(
  devis_public((select valeur from jeton)) is null,
  'Le lien d''un brouillon ne montre rien');
select pg_temp.doit_echouer(
  format($$select repondre_devis(%L, 'accepte', 'Mme Peeters', null)$$, (select valeur from jeton)),
  'introuvable',
  'Un brouillon ne peut pas être accepté');


\echo '--- Émission ---'

select pg_temp.connecter('de510000-0000-0000-0000-0000000000a1');
select pg_temp.verifier(
  (emettre_document('de51d000-0000-0000-0000-000000000001')).numero like 'D-%-0001',
  'Le devis émis reçoit le numéro D-AAAA-0001');
select pg_temp.verifier(
  pg_temp.evenements('de51d000-0000-0000-0000-000000000001', 'emis') = 1,
  'L''émission est notée dans l''historique');


\echo '--- Ce que voit le client ---'

select pg_temp.anonyme();
select pg_temp.verifier(
  (select (d ->> 'numero') like 'D-%' and jsonb_array_length(d -> 'lignes') = 2
          and (d ->> 'total_tvac')::numeric = 1034.55
   from devis_public((select valeur from jeton)) as d),
  'Le client voit le devis : numéro, 2 lignes, 1 034,55 € TVAC');
select pg_temp.verifier(
  (select not (d -> 'entreprise' ? 'relance_1_jours') and (d -> 'entreprise' ->> 'nom') = 'Gaëlle Sanitaire'
   from devis_public((select valeur from jeton)) as d),
  'Il voit les coordonnées de l''artisan, mais pas ses réglages internes');
select pg_temp.verifier(
  devis_public('abc') is null and devis_public(repeat('0', 48)) is null,
  'Un lien faux ou inventé ne montre rien');
select pg_temp.verifier(
  (select count(*) from document) = 0,
  'Sans compte, la table des documents reste fermée');
select pg_temp.doit_echouer(
  $$select marquer_devis_envoye('de51d000-0000-0000-0000-000000000001')$$,
  'permission denied',
  'Sans compte, on ne peut pas utiliser les fonctions de l''artisan');


\echo '--- Envoi et ouverture ---'

select pg_temp.connecter('de510000-0000-0000-0000-0000000000a1');
select marquer_devis_envoye('de51d000-0000-0000-0000-000000000001');
select pg_temp.verifier(
  (select statut = 'envoye' and envoye_le is not null from document
   where id = 'de51d000-0000-0000-0000-000000000001'),
  'Après l''envoi, le devis est « envoyé »');

select pg_temp.anonyme();
select marquer_devis_ouvert((select valeur from jeton));
select marquer_devis_ouvert((select valeur from jeton));
select pg_temp.verifier(
  pg_temp.evenements('de51d000-0000-0000-0000-000000000001', 'ouvert') = 1,
  'Deux ouvertures → une seule ligne « ouvert » dans l''historique');


\echo '--- Question du client ---'

select pg_temp.doit_echouer(
  format($$select repondre_devis(%L, 'question', 'Mme Peeters', '   ')$$, (select valeur from jeton)),
  'Écrivez votre question',
  'Une question vide est refusée');
select repondre_devis((select valeur from jeton), 'question', 'Mme Peeters', 'Le chauffe-eau peut-il être posé jeudi ?');

select pg_temp.connecter('de510000-0000-0000-0000-0000000000a1');
select pg_temp.verifier(
  (select question_en_attente and statut = 'envoye' from document
   where id = 'de51d000-0000-0000-0000-000000000001'),
  'La question est en attente et le devis reste « envoyé »');
select pg_temp.verifier(
  (select detail like '%jeudi%' and par_client from devis_evenement
   where document_id = 'de51d000-0000-0000-0000-000000000001' and type = 'question'),
  'L''artisan lit la question dans l''historique');


\echo '--- Relances et protection ---'

select enregistrer_relance('de51d000-0000-0000-0000-000000000001');
select pg_temp.verifier(
  (select relances_envoyees = 1 and derniere_relance_le is not null from document
   where id = 'de51d000-0000-0000-0000-000000000001'),
  'Une relance est comptée et datée');

update document set question_en_attente = false where id = 'de51d000-0000-0000-0000-000000000001';
select pg_temp.verifier(
  pg_temp.evenements('de51d000-0000-0000-0000-000000000001', 'question_traitee') = 1,
  'L''artisan peut marquer la question comme traitée');

select pg_temp.doit_echouer(
  $$update document set objet = 'Autre chose' where id = 'de51d000-0000-0000-0000-000000000001'$$,
  'ne peut plus être modifié',
  'Le contenu d''un devis émis ne change plus');
select pg_temp.doit_echouer(
  $$select remplacer_lignes_document('de51d000-0000-0000-0000-000000000001', '[]')$$,
  'ne peuvent plus être modifiées',
  'Les lignes d''un devis émis ne changent plus');


\echo '--- Acceptation ---'

select pg_temp.anonyme();
select pg_temp.doit_echouer(
  format($$select repondre_devis(%L, 'accepte', '  ', null)$$, (select valeur from jeton)),
  'Indiquez votre nom',
  'Accepter sans donner son nom est refusé');
select pg_temp.verifier(
  repondre_devis((select valeur from jeton), 'accepte', 'Anne Peeters', 'Parfait, merci !') = 'accepte',
  'Le client accepte le devis');
select pg_temp.doit_echouer(
  format($$select repondre_devis(%L, 'refuse', null, null)$$, (select valeur from jeton)),
  'déjà reçu une réponse',
  'Un devis accepté ne peut plus être refusé par le client');

select pg_temp.connecter('de510000-0000-0000-0000-0000000000a1');
select pg_temp.verifier(
  (select statut = 'accepte' and reponse_nom = 'Anne Peeters' and repondu_le is not null
   from document where id = 'de51d000-0000-0000-0000-000000000001'),
  'L''artisan voit l''acceptation et le nom du client');
select pg_temp.verifier(
  (select detail = 'Anne Peeters — Parfait, merci !' and par_client from devis_evenement
   where document_id = 'de51d000-0000-0000-0000-000000000001' and type = 'accepte'),
  'L''acceptation est notée avec le nom et le message du client');
select pg_temp.doit_echouer(
  $$select enregistrer_relance('de51d000-0000-0000-0000-000000000001')$$,
  'ne peut plus être relancé',
  'On ne relance pas un devis accepté');
select pg_temp.doit_echouer(
  $$update document set statut = 'envoye' where id = 'de51d000-0000-0000-0000-000000000001'$$,
  'ne peut pas passer',
  'Un devis accepté ne revient pas en arrière');


\echo '--- Refus puis changement d''avis ---'

insert into document (id, entreprise_id, type, client_id)
  values ('de51d000-0000-0000-0000-000000000002', current_entreprise_id(), 'devis',
          'de51c000-0000-0000-0000-000000000001');
select remplacer_lignes_document('de51d000-0000-0000-0000-000000000002',
  '[{"description": "Détartrage", "quantite": 1, "unite": "forfait", "prix_unitaire_htva": 90, "taux_tva": 21}]');
select emettre_document('de51d000-0000-0000-0000-000000000002');

-- Le client n'a pas accès à la table : on lui « donne » le lien
select pg_temp.deconnecter();
create temp table jeton2 as
  select token_public as valeur from document where id = 'de51d000-0000-0000-0000-000000000002';
grant select on jeton2 to anon;

select pg_temp.anonyme();
select pg_temp.verifier(
  repondre_devis((select valeur from jeton2), 'refuse', null, 'Trop cher pour moi') = 'refuse',
  'Le client peut refuser sans donner son nom');
select pg_temp.verifier(
  repondre_devis((select valeur from jeton2), 'accepte', 'Anne Peeters', null) = 'accepte',
  'Le client peut changer d''avis et accepter après un refus');


\echo '--- Devis expiré ---'

select pg_temp.connecter('de510000-0000-0000-0000-0000000000a1');
insert into document (id, entreprise_id, type, client_id, date_echeance)
  values ('de51d000-0000-0000-0000-000000000003', current_entreprise_id(), 'devis',
          'de51c000-0000-0000-0000-000000000001', current_date - 1);
select remplacer_lignes_document('de51d000-0000-0000-0000-000000000003',
  '[{"description": "Réparation", "quantite": 1, "unite": "forfait", "prix_unitaire_htva": 50, "taux_tva": 21}]');
select emettre_document('de51d000-0000-0000-0000-000000000003');
select pg_temp.deconnecter();
create temp table jeton3 as
  select token_public as valeur from document where id = 'de51d000-0000-0000-0000-000000000003';
grant select on jeton3 to anon;

select pg_temp.anonyme();
select pg_temp.verifier(
  (devis_public((select valeur from jeton3)) ->> 'expire')::boolean,
  'Un devis dépassé est signalé « expiré » au client');
select pg_temp.doit_echouer(
  format($$select repondre_devis(%L, 'accepte', 'Anne Peeters', null)$$, (select valeur from jeton3)),
  'a expiré',
  'Un devis expiré ne peut plus être accepté');


\echo '--- Isolation entre artisans ---'

select pg_temp.connecter('de510000-0000-0000-0000-0000000000b2');
select creer_entreprise('Hugo Élec', '0234567873', null, 'franchise', 'Rue Basse 1', '4000', 'Liège');
select pg_temp.verifier(
  (select count(*) from devis_evenement) = 0,
  'Hugo ne voit pas l''historique des devis de Gaëlle');
select pg_temp.doit_echouer(
  $$select marquer_devis_envoye('de51d000-0000-0000-0000-000000000001')$$,
  'introuvable',
  'Hugo ne peut pas toucher aux devis de Gaëlle');
select pg_temp.doit_echouer(
  $$insert into devis_evenement (entreprise_id, document_id, type)
    values (current_entreprise_id(), 'de51d000-0000-0000-0000-000000000001', 'accepte')$$,
  'row-level security',
  'Personne ne peut écrire dans l''historique à la main');

select pg_temp.deconnecter();

\echo ''
\echo 'Tous les tests des devis sont passés.'

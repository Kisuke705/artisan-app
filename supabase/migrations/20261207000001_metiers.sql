-- =====================================================================
-- 7. MÉTIERS : serrurerie et peinture rejoignent la liste des domaines
-- =====================================================================
-- Fichier séparé du suivant : Postgres n'accepte pas qu'une nouvelle
-- valeur d'énumération soit utilisée dans la transaction qui l'ajoute.
-- =====================================================================

alter type domaine_intervention add value if not exists 'serrurerie';
alter type domaine_intervention add value if not exists 'peinture';

-- 016 : le brouillon de la fenêtre Publier garde aussi les choix déjà faits (quoi, sur quel titre).
-- Il prend donc plus de place que le texte seul.
-- Appliqué au projet Supabase le 24 décembre 2026.
alter table public.brouillons
  drop constraint brouillons_texte_check,
  add constraint brouillons_texte_check check (
    char_length(texte) <= case when cle like 'watchlist/%' then 400000 else 40000 end
  );

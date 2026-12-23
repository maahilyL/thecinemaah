-- 004 : le résumé de chaque épisode, en français et en anglais.
-- Appliqué au projet Supabase le 23 décembre 2026.
alter table public.episodes
  add column resume_fr text,
  add column resume_en text;

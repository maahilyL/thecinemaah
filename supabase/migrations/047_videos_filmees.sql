-- 047 : les vidéos filmées dans l'appli.
-- Appliqué au projet Supabase le 31 décembre 2026.

begin;

-- Elles vont dans « medias », avec les vocaux : « …-480x640-12s.mp4 ». Leur image d'aperçu est rangée à côté,
-- sous le même nom suivi de « .jpg ». Dans la Waatchlist, c'est un bloc « video », avec « film » au lieu de « lien ».
-- 30 secondes pèsent environ 5 Mo sur iPhone, un peu plus sur Android.
update storage.buckets set file_size_limit = 12582912,
  allowed_mime_types = array['audio/mp4', 'audio/webm', 'video/mp4', 'video/webm', 'image/jpeg']
where id = 'medias';

-- L'image d'aperçu suit la vidéo : qui peut voir l'une peut voir l'autre.
create or replace function public.media_lisible(nom text) returns boolean
language sql stable set search_path = ''
as $$
  select split_part(nom, '/', 1) = public.mon_id()::text or public.est_administratrice()
    or exists (select 1 from public.publications p where p.medias @> array[f.media]
      or p.blocs @> jsonb_build_array(jsonb_build_object('type', 'vocal', 'vocal', f.media))
      or p.blocs @> jsonb_build_array(jsonb_build_object('type', 'video', 'film', f.media)))
    or exists (select 1 from public.commentaires c where c.medias @> array[f.media])
    or exists (select 1 from public.messages m where m.medias @> array[f.media])
  from (select regexp_replace(nom, '\.jpg$', '') as media) f
$$;

create or replace function public.medias_inutiles() returns setof text
language sql stable security definer set search_path = ''
as $$
  select o.name from storage.objects o, lateral (select regexp_replace(o.name, '\.jpg$', '') as media) f
  where public.est_administratrice() and o.bucket_id = 'medias' and o.created_at < now() - interval '7 days'
    and not exists (select 1 from public.publications p where p.medias @> array[f.media]
      or p.blocs @> jsonb_build_array(jsonb_build_object('type', 'vocal', 'vocal', f.media))
      or p.blocs @> jsonb_build_array(jsonb_build_object('type', 'video', 'film', f.media)))
    and not exists (select 1 from public.commentaires c where c.medias @> array[f.media])
    and not exists (select 1 from public.messages m where m.medias @> array[f.media])
    and not exists (select 1 from public.brouillons b where b.cle like 'watchlist/%' and position(f.media in b.texte) > 0)
  limit 100
$$;

notify pgrst, 'reload schema';
commit;

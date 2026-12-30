-- 025 : l'administratrice peut cacher le résumé d'une œuvre ou d'un épisode, pour le faire regarder à l'aveugle.
-- C'est un choix d'affichage : le texte vient de TMDB, il est public, et il reste dans la base.
-- Appliqué au projet Supabase le 30 décembre 2026.
alter table public.oeuvres  add column resume_cache boolean not null default false;
alter table public.episodes add column resume_cache boolean not null default false;

-- Sans épisode : le résumé de l'œuvre entière. Avec un épisode : le sien seulement.
create function public.cacher_resume(fiche bigint, l_episode bigint, cache boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  if l_episode is null then
    update public.oeuvres set resume_cache = cache where id = fiche;
  else
    update public.episodes set resume_cache = cache where id = l_episode and oeuvre_id = fiche;
  end if;
  if not found then raise exception 'introuvable' using errcode = 'P0002'; end if;
end;
$$;

revoke execute on function public.cacher_resume(bigint, bigint, boolean) from public, anon;
grant execute on function public.cacher_resume(bigint, bigint, boolean) to authenticated;

-- 022 : ce que chacun a vu. Les épisodes d'une série, un par un ; un film ou une entrée libre, en entier.
-- Sert à ranger les favoris (à voir, en cours, vu) et à cacher ce qui parle d'un épisode pas encore vu.
-- Appliqué au projet Supabase le 27 décembre 2026.

create table public.episodes_vus (
  membre      uuid not null default public.mon_id() references public.membres (id) on delete cascade,
  episode_id  bigint not null references public.episodes (id) on delete cascade,
  primary key (membre, episode_id)
);
create index on public.episodes_vus (episode_id);

create table public.oeuvres_vues (
  membre     uuid not null default public.mon_id() references public.membres (id) on delete cascade,
  oeuvre_id  bigint not null references public.oeuvres (id) on delete cascade,
  primary key (membre, oeuvre_id)
);
create index on public.oeuvres_vues (oeuvre_id);

alter table public.episodes_vus enable row level security;
alter table public.oeuvres_vues enable row level security;
revoke all on public.episodes_vus, public.oeuvres_vues from anon, authenticated;
grant select, insert (episode_id), delete on public.episodes_vus to authenticated;
grant select, insert (oeuvre_id), delete on public.oeuvres_vues to authenticated;

-- Chacun ne voit et ne change que ce qui est à lui.
create policy "épisodes vus : les siens"
  on public.episodes_vus for select to authenticated using (membre = (select public.mon_id()));
-- Un jour de marge : il peut être déjà demain sur le téléphone.
create policy "épisodes vus : marquer un épisode déjà diffusé"
  on public.episodes_vus for insert to authenticated
  with check (
    membre = (select public.mon_id())
    and exists (select 1 from public.episodes e where e.id = episode_id
      and (e.date_diffusion is null or e.date_diffusion <= current_date + 1))
  );
create policy "épisodes vus : retirer les siens"
  on public.episodes_vus for delete to authenticated using (membre = (select public.mon_id()));

create policy "œuvres vues : les siennes"
  on public.oeuvres_vues for select to authenticated using (membre = (select public.mon_id()));
create policy "œuvres vues : marquer un film ou une entrée libre"
  on public.oeuvres_vues for insert to authenticated
  with check (
    membre = (select public.mon_id())
    and exists (select 1 from public.oeuvres o where o.id = oeuvre_id and o.categorie <> 'series')
  );
create policy "œuvres vues : retirer les siennes"
  on public.oeuvres_vues for delete to authenticated using (membre = (select public.mon_id()));

-- Tout ce que la personne connectée a vu, en une seule réponse.
create function public.mes_vus() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'episodes', (select coalesce(jsonb_agg(episode_id order by episode_id), '[]') from public.episodes_vus where membre = public.mon_id()),
    'oeuvres',  (select coalesce(jsonb_agg(oeuvre_id order by oeuvre_id), '[]') from public.oeuvres_vues where membre = public.mon_id())
  );
$$;

-- Où ranger chacun de ses favoris. Une série est « vue » quand elle est terminée et que tout est vu ;
-- tant qu'elle continue, ou s'il reste des épisodes, elle est en cours.
create function public.mes_rangements() returns table (oeuvre_id bigint, rangement text)
language sql stable security definer set search_path = ''
as $$
  select o.id, case
    when o.categorie <> 'series' then
      case when exists (select 1 from public.oeuvres_vues v where v.membre = f.membre and v.oeuvre_id = o.id)
        then 'vu' else 'a_voir' end
    when not exists (select 1 from public.episodes_vus v join public.episodes e on e.id = v.episode_id
        where v.membre = f.membre and e.oeuvre_id = o.id) then 'a_voir'
    when o.statut in ('Ended', 'Canceled') and not exists (select 1 from public.episodes e
        where e.oeuvre_id = o.id and (e.date_diffusion is null or e.date_diffusion <= current_date)
          and not exists (select 1 from public.episodes_vus v where v.membre = f.membre and v.episode_id = e.id)) then 'vu'
    else 'en_cours' end
  from public.favoris f join public.oeuvres o on o.id = f.oeuvre_id
  where f.membre = public.mon_id();
$$;

revoke execute on function public.mes_vus(), public.mes_rangements() from public, anon;
grant execute on function public.mes_vus(), public.mes_rangements() to authenticated;

-- Écrire sur un épisode déjà diffusé, c'est l'avoir vu.
create function public.noter_vu() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.episodes_vus (membre, episode_id)
  select new.auteur, e.id from public.episodes e
  where e.id = new.episode_id and new.auteur is not null
    and (e.date_diffusion is null or e.date_diffusion <= current_date)
  on conflict do nothing;
  return null;
end;
$$;
revoke execute on function public.noter_vu() from public, anon, authenticated;
create trigger publication_episode_vu after insert on public.publications
  for each row when (new.episode_id is not null) execute function public.noter_vu();

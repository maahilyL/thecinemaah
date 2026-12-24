-- 014 : la une, en haut du fil : des publications (Waatchlist comprise) et des fiches.
-- Appliqué au projet Supabase le 24 décembre 2026.

-- La dernière mise à la une est montrée en grand. Une publication supprimée ou
-- une fiche retirée quitte la une toute seule.
create table public.une (
  id              bigint generated always as identity primary key,
  oeuvre_id       bigint unique references public.oeuvres (id) on delete cascade,
  publication_id  bigint unique references public.publications (id) on delete cascade,
  mise_le         timestamptz not null default now(),
  check (num_nonnulls(oeuvre_id, publication_id) = 1)
);

alter table public.une enable row level security;
revoke all on public.une from anon, authenticated;
grant select, insert (oeuvre_id, publication_id), delete on public.une to authenticated;

create policy "une : lire ce qu'on a le droit de voir"
  on public.une for select to authenticated
  using (
    exists (select 1 from public.oeuvres o where o.id = oeuvre_id)
    or exists (select 1 from public.publications p where p.id = publication_id)
  );
create policy "une : l'administratrice y met ce qu'elle veut"
  on public.une for insert to authenticated with check ((select public.est_administratrice()));
create policy "une : l'administratrice en retire ce qu'elle veut"
  on public.une for delete to authenticated using ((select public.est_administratrice()));

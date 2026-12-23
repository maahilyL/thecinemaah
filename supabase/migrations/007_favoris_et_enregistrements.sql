-- 007 : les favoris (séries et films) et les publications enregistrées.
-- Appliqué au projet Supabase le 23 décembre 2026.

-- Chacun choisit si les autres membres voient ses favoris. Au départ : non.
alter table public.membres add column favoris_visibles boolean not null default false;

create function public.regler_favoris_visibles(visibles boolean) returns void
language sql security definer set search_path = ''
as $$
  update public.membres set favoris_visibles = visibles
  where email = lower(auth.jwt() ->> 'email');
$$;

-- « Ce membre montre-t-il ses favoris ? » Réservé aux membres.
create function public.montre_ses_favoris(qui uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.est_membre()
    and exists (select 1 from public.membres where id = qui and favoris_visibles);
$$;

-- vu_le : jusqu'où la personne a vu ce que l'administratrice a écrit sur cette série.
create table public.favoris (
  membre     uuid not null default public.mon_id() references public.membres (id) on delete cascade,
  oeuvre_id  bigint not null references public.oeuvres (id) on delete cascade,
  ajoute_le  timestamptz not null default now(),
  vu_le      timestamptz not null default now(),
  primary key (membre, oeuvre_id)
);
create index on public.favoris (oeuvre_id);

create table public.enregistrements (
  membre          uuid not null default public.mon_id() references public.membres (id) on delete cascade,
  publication_id  bigint not null references public.publications (id) on delete cascade,
  ajoute_le       timestamptz not null default now(),
  primary key (membre, publication_id)
);
create index on public.enregistrements (publication_id);

alter table public.favoris enable row level security;
alter table public.enregistrements enable row level security;
revoke all on public.favoris, public.enregistrements from anon, authenticated;
-- vu_le n'est lisible par personne : il dirait aux autres quand quelqu'un est passé.
grant select (membre, oeuvre_id, ajoute_le), insert (oeuvre_id), delete on public.favoris to authenticated;
grant select, insert (publication_id), delete on public.enregistrements to authenticated;

create policy "favoris : les siens, ceux qui sont montrés, administratrice : tous"
  on public.favoris for select to authenticated
  using (
    membre = (select public.mon_id())
    or (select public.est_administratrice())
    or public.montre_ses_favoris(membre)
  );
create policy "favoris : ajouter pour soi"
  on public.favoris for insert to authenticated
  with check (
    membre = (select public.mon_id())
    and exists (select 1 from public.oeuvres o where o.id = oeuvre_id)
  );
create policy "favoris : retirer les siens"
  on public.favoris for delete to authenticated
  using (membre = (select public.mon_id()));

-- Décidé par M : les enregistrements restent privés, mais elle voit tout.
create policy "enregistrements : les siens, administratrice : tous"
  on public.enregistrements for select to authenticated
  using (membre = (select public.mon_id()) or (select public.est_administratrice()));
create policy "enregistrements : ajouter pour soi"
  on public.enregistrements for insert to authenticated
  with check (
    membre = (select public.mon_id())
    and exists (select 1 from public.publications p where p.id = publication_id)
  );
create policy "enregistrements : retirer les siens"
  on public.enregistrements for delete to authenticated
  using (membre = (select public.mon_id()));

-- Ce que l'administratrice a écrit de nouveau (publications et commentaires)
-- sur les séries mises en favori par la personne connectée.
create function public.mes_nouveautes()
returns table (oeuvre_id bigint, publication_id bigint, saison integer, numero integer, quand timestamptz)
language sql stable security definer set search_path = ''
as $$
  select f.oeuvre_id, x.publication_id, e.saison, e.numero, max(x.quand)
  from public.favoris f
  join public.oeuvres o on o.id = f.oeuvre_id and o.categorie = 'series'
  join (
    select p.oeuvre_id, p.episode_id, p.id as publication_id, p.auteur, p.creee_le as quand
      from public.publications p
    union all
    select p.oeuvre_id, p.episode_id, p.id, c.auteur, c.cree_le
      from public.commentaires c join public.publications p on p.id = c.publication_id
  ) x on x.oeuvre_id = f.oeuvre_id and x.quand > f.vu_le
  join public.membres a on a.id = x.auteur and a.role = 'administratrice'
  left join public.episodes e on e.id = x.episode_id
  where f.membre = public.mon_id() and x.auteur <> f.membre
  group by f.oeuvre_id, x.publication_id, e.saison, e.numero
  order by max(x.quand) desc;
$$;

create function public.marquer_vu(oeuvre bigint, jusqua timestamptz) returns void
language sql security definer set search_path = ''
as $$
  update public.favoris set vu_le = greatest(vu_le, least(jusqua, now()))
  where membre = public.mon_id() and oeuvre_id = oeuvre;
$$;

revoke execute on function public.regler_favoris_visibles(boolean), public.montre_ses_favoris(uuid),
  public.mes_nouveautes(), public.marquer_vu(bigint, timestamptz) from public, anon;
grant execute on function public.regler_favoris_visibles(boolean), public.montre_ses_favoris(uuid),
  public.mes_nouveautes(), public.marquer_vu(bigint, timestamptz) to authenticated;

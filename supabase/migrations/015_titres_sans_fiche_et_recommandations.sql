-- 015 : écrire sur un titre qui n'a pas encore de fiche, et recommander.
-- Appliqué au projet Supabase le 24 décembre 2026.

-- --- Les fiches en attente ---
-- Un membre écrit sur un titre sans fiche : la fiche est créée « en attente ».
-- Seuls la voient ceux qui l'ont proposée et l'administratrice, qui l'ouvre ou la refuse.
create table public.propositions (
  oeuvre_id  bigint not null references public.oeuvres (id) on delete cascade,
  membre     uuid not null references public.membres (id) on delete cascade,
  primary key (oeuvre_id, membre)
);
alter table public.propositions enable row level security;
revoke all on public.propositions from anon, authenticated;
grant select on public.propositions to authenticated;
grant select, insert on public.propositions to service_role; -- pour la fonction « tmdb »
create policy "propositions : les siennes"
  on public.propositions for select to authenticated using (membre = (select public.mon_id()));

drop policy "membres : voir les fiches validées, administratrice : toutes" on public.oeuvres;
create policy "voir les fiches validées et celles qu'on a proposées, administratrice : toutes"
  on public.oeuvres for select to authenticated
  using (
    (etat = 'validee' and (select public.est_membre()))
    or (select public.est_administratrice())
    or exists (select 1 from public.propositions x where x.oeuvre_id = id and x.membre = (select public.mon_id()))
  );

-- --- Les publications ---
-- en_attente : sur une fiche en attente. La base le remplit elle-même.
-- recommandation : porte sur une œuvre entière, et il faut dire pourquoi.
alter table public.publications
  add column en_attente boolean not null default false,
  add column recommandation boolean not null default false,
  add constraint recommandation_expliquee check (
    not recommandation or (oeuvre_id is not null and episode_id is null and btrim(texte) <> '')
  );
create index on public.publications (oeuvre_id) where en_attente;
grant insert (recommandation) on public.publications to authenticated;

create function public.noter_attente() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.en_attente := exists (select 1 from public.oeuvres where id = new.oeuvre_id and etat = 'en_attente');
  return new;
end;
$$;
revoke execute on function public.noter_attente() from public, anon, authenticated;
create trigger publication_en_attente before insert on public.publications
  for each row execute function public.noter_attente();

drop policy "membres : lire la Watchlist et les publications des fiches visibles" on public.publications;
create policy "membres : lire la Watchlist et les publications des fiches visibles"
  on public.publications for select to authenticated
  using (
    case when oeuvre_id is null then (select public.est_membre())
      else exists (select 1 from public.oeuvres o where o.id = oeuvre_id) end
    and (not en_attente or auteur = (select public.mon_id()) or (select public.est_administratrice()))
  );

-- --- Ouvrir une fiche --- (la refuser, c'est la retirer : ses publications partent avec elle)
create function public.ouvrir_fiche(fiche bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.oeuvres set etat = 'validee', creee_le = now() where id = fiche and etat = 'en_attente';
  if not found then return; end if; -- déjà ouverte
  -- Ce qui attendait arrive maintenant, en haut du fil.
  update public.publications set en_attente = false, activite_le = now() where oeuvre_id = fiche;
  delete from public.propositions where oeuvre_id = fiche;
end;
$$;

-- Un livre, une expo… proposés par un membre : un titre et ce que c'est.
create function public.proposer_fiche_libre(le_titre text, le_genre text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  moi uuid := public.mon_id();
  nouvelle bigint;
  chemin text;
begin
  if moi is null then raise exception 'interdit' using errcode = '42501'; end if;
  if coalesce(btrim(le_titre), '') = '' or char_length(le_titre) > 200 then
    raise exception 'fiche invalide' using errcode = '23514';
  end if;
  chemin := public.adresse_libre(le_titre);
  insert into public.oeuvres (adresse, categorie, origine, titre_fr, titre_en, genre, etat)
  values (chemin, 'autre', 'main', btrim(le_titre), btrim(le_titre), nullif(btrim(le_genre), ''), 'en_attente')
  returning id into nouvelle;
  insert into public.propositions (oeuvre_id, membre) values (nouvelle, moi);
  return chemin;
end;
$$;

revoke execute on function public.ouvrir_fiche(bigint), public.proposer_fiche_libre(text, text) from public, anon;
grant execute on function public.ouvrir_fiche(bigint), public.proposer_fiche_libre(text, text) to authenticated;

-- --- La cloche --- (comme en 013, avec les recommandations et ce qui attend une validation)
create or replace function public.mes_notifications()
returns table (quoi text, publication_id bigint, serie_fr text, serie_en text,
  saison integer, numero integer, titre text, quand timestamptz, neuf boolean,
  geste text, qui text)
language sql stable security definer set search_path = ''
as $$
  with moi as (
    select * from public.membres where id = public.mon_id()
  ), ecrits as (
    select p.id, p.auteur, p.creee_le as quand, false as commentaire from public.publications p
    union all
    select c.publication_id, c.auteur, c.cree_le, true from public.commentaires c
  ), retenus as (
    -- un membre : l'administratrice a écrit sur une de ses séries favorites ou publié dans la Waatchlist
    select p.id, null::text as geste, null::text as qui, x.quand
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur and a.role = 'administratrice'
    join public.publications p on p.id = x.id
    left join public.oeuvres o on o.id = p.oeuvre_id
    left join public.favoris f on f.oeuvre_id = p.oeuvre_id and f.membre = moi.id
    where moi.role = 'membre' and not p.en_attente and case
      when p.oeuvre_id is null then not x.commentaire and x.quand > moi.ajoute_le
      else o.categorie = 'series' and x.quand > f.ajoute_le end
    union all
    -- l'administratrice : un membre a publié ou commenté
    select p.id,
      case when p.en_attente then 'a_valider'
        when not x.commentaire and p.recommandation then 'recommandation'
        when not x.commentaire then 'publication'
        when p.auteur = moi.id then 'commentaire_mien' else 'commentaire' end,
      a.pseudo, x.quand
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur
    join public.publications p on p.id = x.id
    where moi.role = 'administratrice' and not (p.en_attente and x.commentaire) and case
      when not x.commentaire then moi.notif_publications
      when p.auteur = moi.id then moi.notif_commentaires_miens
      else moi.notif_commentaires_autres end
  )
  select case when p.oeuvre_id is null then 'watchlist' else 'serie' end,
    p.id, o.titre_fr, o.titre_en, e.saison, e.numero, p.titre,
    max(r.quand), max(r.quand) > moi.notifications_vues_le, r.geste, r.qui
  from moi
  cross join retenus r
  join public.publications p on p.id = r.id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  group by p.id, o.id, e.id, moi.notifications_vues_le, r.geste, r.qui
  order by max(r.quand) desc
  limit 30;
$$;

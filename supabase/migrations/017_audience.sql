-- 017 : qui peut lire une publication : tout le monde, ou seulement l'administratrice.
-- Appliqué au projet Supabase le 24 décembre 2026.

-- Choisi en publiant, et fixe ensuite. Les commentaires, les enregistrements et la une
-- suivent tout seuls : leurs règles demandent de pouvoir lire la publication.
alter table public.publications add column prive boolean not null default false;
grant insert (prive) on public.publications to authenticated;

drop policy "membres : lire la Watchlist et les publications des fiches visibles" on public.publications;
create policy "membres : lire la Watchlist et les publications des fiches visibles"
  on public.publications for select to authenticated
  using (
    case when oeuvre_id is null then (select public.est_membre())
      else exists (select 1 from public.oeuvres o where o.id = oeuvre_id) end
    and (not (en_attente or prive) or auteur = (select public.mon_id()) or (select public.est_administratrice()))
  );

-- L'administratrice écrit toujours pour tout le monde.
create or replace function public.noter_attente() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.en_attente := exists (select 1 from public.oeuvres where id = new.oeuvre_id and etat = 'en_attente');
  new.prive := new.prive and not public.est_administratrice();
  return new;
end;
$$;

-- Les images d'une publication privée : seulement son auteur et l'administratrice.
create index publications_images_privees on public.publications using gin (images) where prive;
create function public.image_privee(nom text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.publications p
    where p.prive and p.images @> array[nom] and p.auteur is distinct from public.mon_id())
    and not public.est_administratrice();
$$;
revoke execute on function public.image_privee(text) from public, anon;
grant execute on function public.image_privee(text) to authenticated;
drop policy "images : les membres les voient" on storage.objects;
create policy "images : les membres les voient"
  on storage.objects for select to authenticated
  using (bucket_id = 'images' and (select public.est_membre()) and not public.image_privee(name));

-- Une publication privée ne va pas à la une.
drop policy "une : l'administratrice y met ce qu'elle veut" on public.une;
create policy "une : l'administratrice y met ce qu'elle veut"
  on public.une for insert to authenticated
  with check (
    (select public.est_administratrice())
    and not exists (select 1 from public.publications p where p.id = publication_id and p.prive)
  );

-- La cloche : les réponses à une publication privée ne préviennent pas les autres membres.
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
    where moi.role = 'membre' and not p.en_attente and (not p.prive or p.auteur = moi.id) and case
      when p.oeuvre_id is null then not x.commentaire and x.quand > moi.ajoute_le
      else o.categorie = 'series' and x.quand > f.ajoute_le end
    union all
    -- l'administratrice : un membre a publié ou commenté
    select p.id,
      case when p.en_attente then 'a_valider'
        when p.prive then 'prive'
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

-- Le point sur une série : pareil.
create or replace function public.mes_nouveautes()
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
      where not p.prive or p.auteur = public.mon_id()
  ) x on x.oeuvre_id = f.oeuvre_id and x.quand > f.vu_le
  join public.membres a on a.id = x.auteur and a.role = 'administratrice'
  left join public.episodes e on e.id = x.episode_id
  where f.membre = public.mon_id() and x.auteur <> f.membre
  group by f.oeuvre_id, x.publication_id, e.saison, e.numero
  order by max(x.quand) desc;
$$;

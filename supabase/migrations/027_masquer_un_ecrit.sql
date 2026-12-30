-- 027 : l'administratrice masque un seul post ou un seul commentaire, quand elle veut, challenge ou pas.
-- Son auteur le voit encore ; les autres non. Rien n'est effacé.
-- Appliqué au projet Supabase le 30 décembre 2026.

alter table public.publications add column masque boolean not null default false;
alter table public.commentaires add column masque boolean not null default false;

-- Sous un post masqué, les commentaires le sont aussi.
create or replace function public.est_masquee(publication bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select not p.prive and (p.masque or public.est_masque(p.oeuvre_id, p.episode_id))
    from public.publications p where p.id = publication), false);
$$;

drop policy "masqués : chacun ne lit que ses publications" on public.publications;
create policy "masqués : chacun ne lit que ses publications"
  on public.publications as restrictive for select to authenticated
  using (
    auteur = (select public.mon_id()) or (select public.est_administratrice())
    or prive or not (masque or public.est_masque(oeuvre_id, episode_id))
  );
drop policy "masqués : chacun ne lit que ses commentaires" on public.commentaires;
create policy "masqués : chacun ne lit que ses commentaires"
  on public.commentaires as restrictive for select to authenticated
  using (
    auteur = (select public.mon_id()) or (select public.est_administratrice())
    or not (masque or public.est_masquee(publication_id))
  );

-- Un échange privé ne se masque pas : il n'est lu que par deux personnes.
create function public.masquer_publication(laquelle bigint, masquer boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.publications set masque = masquer where id = laquelle and not prive;
  if not found then raise exception 'introuvable' using errcode = 'P0002'; end if;
end;
$$;

create function public.masquer_commentaire(lequel bigint, masquer boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  update public.commentaires c set masque = masquer from public.publications p
    where c.id = lequel and p.id = c.publication_id and not p.prive;
  if not found then raise exception 'introuvable' using errcode = 'P0002'; end if;
end;
$$;

-- La cloche et le point n'annoncent pas ce qu'on ne peut pas lire.
create or replace function public.mes_notifications()
returns table (quoi text, publication_id bigint, serie_fr text, serie_en text,
  saison integer, numero integer, titre text, quand timestamptz, neuf boolean,
  geste text, qui text, conversation uuid, adresse text)
language sql stable security definer set search_path = ''
as $$
  with moi as (
    select * from public.membres where id = public.mon_id()
  ), ecrits as (
    select p.id, p.auteur, p.creee_le as quand, false as commentaire, p.masque from public.publications p
    union all
    select c.publication_id, c.auteur, c.cree_le, true, c.masque from public.commentaires c
  ), retenus as (
    -- un membre : l'administratrice a écrit sur une de ses séries favorites ou publié dans la Waatchlist
    -- ou elle a répondu à sa publication privée
    select p.id, case when p.prive then 'reponse' end as geste,
      case when p.prive then a.pseudo end as qui, x.quand
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur and a.role = 'administratrice'
    join public.publications p on p.id = x.id
    left join public.oeuvres o on o.id = p.oeuvre_id
    left join public.favoris f on f.oeuvre_id = p.oeuvre_id and f.membre = moi.id
    where moi.role = 'membre' and (p.prive or not p.en_attente) and case
      when p.prive then p.auteur = moi.id and x.commentaire
      when p.masque or x.masque then false
      when p.oeuvre_id is null then not x.commentaire and x.quand > moi.ajoute_le
      when public.est_masque(p.oeuvre_id, p.episode_id) then false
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
  select * from (
  select case when p.oeuvre_id is null then 'watchlist' else 'serie' end,
    p.id, o.titre_fr, o.titre_en, e.saison, e.numero, p.titre,
    max(r.quand), max(r.quand) > moi.notifications_vues_le, r.geste, r.qui, null::uuid, null::text
  from moi
  cross join retenus r
  join public.publications p on p.id = r.id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  group by p.id, o.id, e.id, moi.notifications_vues_le, r.geste, r.qui
  union all
  -- la messagerie : une ligne par conversation. Un message déjà lu n'est plus du nouveau.
  select 'message', null, null, null, null, null, null, max(m.cree_le),
    bool_or(m.cree_le > moi.notifications_vues_le and not m.lu), 'prive', a.pseudo, m.membre, null
  from moi
  join public.messages m on case when moi.role = 'administratrice' then moi.notif_messages else m.membre = moi.id end
  join public.membres a on a.id = m.auteur
  where m.auteur <> moi.id
  group by m.membre, a.id, a.pseudo
  union all
  -- l'administratrice a écrit l'avant-propos d'une de ses séries favorites
  select 'avant_propos', null, o.titre_fr, o.titre_en, null, null, null, o.avant_propos_le,
    o.avant_propos_le > moi.notifications_vues_le, null, null, null, o.adresse
  from moi
  join public.favoris f on f.membre = moi.id
  join public.oeuvres o on o.id = f.oeuvre_id
  where moi.role = 'membre' and o.categorie = 'series' and o.etat = 'validee'
    and o.avant_propos is not null and o.avant_propos_le > f.ajoute_le
  ) tout (quoi, publication_id, serie_fr, serie_en, saison, numero, titre, quand, neuf, geste, qui, conversation, adresse)
  order by tout.quand desc
  limit 30;
$$;

create or replace function public.mes_nouveautes()
returns table (oeuvre_id bigint, publication_id bigint, saison integer, numero integer, quand timestamptz)
language sql stable security definer set search_path = ''
as $$
  select f.oeuvre_id, x.publication_id, e.saison, e.numero, max(x.quand)
  from public.favoris f
  join public.oeuvres o on o.id = f.oeuvre_id and o.categorie = 'series'
  join (
    select p.oeuvre_id, p.episode_id, p.id as publication_id, p.auteur, p.creee_le as quand
      from public.publications p where not p.masque
    union all
    select p.oeuvre_id, p.episode_id, p.id, c.auteur, c.cree_le
      from public.commentaires c join public.publications p on p.id = c.publication_id
      where (not p.prive or p.auteur = public.mon_id()) and not p.masque and not c.masque
    union all
    select o.id, null, null, o.avant_propos_de, o.avant_propos_le
      from public.oeuvres o where o.avant_propos is not null and o.etat = 'validee'
  ) x on x.oeuvre_id = f.oeuvre_id and x.quand > f.vu_le
  join public.membres a on a.id = x.auteur and a.role = 'administratrice'
  left join public.episodes e on e.id = x.episode_id
  where f.membre = public.mon_id() and x.auteur <> f.membre
    and (x.publication_id is null or not public.est_masque(x.oeuvre_id, x.episode_id))
  group by f.oeuvre_id, x.publication_id, e.saison, e.numero
  order by max(x.quand) desc;
$$;

revoke execute on function public.masquer_publication(bigint, boolean), public.masquer_commentaire(bigint, boolean) from public, anon;
grant execute on function public.masquer_publication(bigint, boolean), public.masquer_commentaire(bigint, boolean) to authenticated;

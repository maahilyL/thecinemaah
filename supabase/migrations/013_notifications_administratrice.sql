-- 013 : l'administratrice est prévenue quand un membre publie ou commente,
-- et choisit pour quoi. Ses choix valent pour la cloche et pour le téléphone.
-- Appliqué au projet Supabase le 24 décembre 2026.

alter table public.membres
  add column notif_publications boolean not null default true,
  add column notif_commentaires_miens boolean not null default true,   -- sous ses publications à elle
  add column notif_commentaires_autres boolean not null default true;

grant select (notif_publications, notif_commentaires_miens, notif_commentaires_autres)
  on public.membres to service_role;

create function public.regler_notifications(publications boolean, miens boolean, autres boolean) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.membres
    set notif_publications = publications, notif_commentaires_miens = miens, notif_commentaires_autres = autres
  where id = public.mon_id() and role = 'administratrice';
  if not found then raise exception 'interdit' using errcode = '42501'; end if;
end;
$$;

-- La cloche. Pour un membre, rien ne change (voir 012). Pour l'administratrice : ce que
-- les membres ont écrit, selon ses choix. On dit qui et où, jamais quoi (contre les spoilers).
drop function public.mes_notifications();
create function public.mes_notifications()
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
    where moi.role = 'membre' and case
      when p.oeuvre_id is null then not x.commentaire and x.quand > moi.ajoute_le
      else o.categorie = 'series' and x.quand > f.ajoute_le end
    union all
    -- l'administratrice : un membre a publié ou commenté
    select p.id,
      case when not x.commentaire then 'publication'
        when p.auteur = moi.id then 'commentaire_mien' else 'commentaire' end,
      a.pseudo, x.quand
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur
    join public.publications p on p.id = x.id
    where moi.role = 'administratrice' and case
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

revoke execute on function public.mes_notifications(), public.regler_notifications(boolean, boolean, boolean) from public, anon;
grant execute on function public.mes_notifications(), public.regler_notifications(boolean, boolean, boolean) to authenticated;

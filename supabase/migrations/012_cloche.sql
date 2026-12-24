-- 012 : la cloche, la liste de ce dont on a été prévenu.
-- Appliqué au projet Supabase le 24 décembre 2026.

-- Jusqu'où la personne a regardé sa cloche.
alter table public.membres add column notifications_vues_le timestamptz not null default now();

-- Les 30 dernières choses dont la personne connectée est prévenue, comme pour les
-- notifications du téléphone : l'administratrice a écrit sur une de ses séries
-- favorites (depuis qu'elle l'a mise en favori), ou publié dans la Waatchlist.
-- On dit où, jamais quoi (contre les spoilers).
create function public.mes_notifications()
returns table (quoi text, publication_id bigint, serie_fr text, serie_en text,
  saison integer, numero integer, titre text, quand timestamptz, neuf boolean)
language sql stable security definer set search_path = ''
as $$
  with moi as (
    select id, ajoute_le, notifications_vues_le from public.membres where id = public.mon_id()
  ), ecrits as (
    select p.id, p.auteur, p.creee_le as quand from public.publications p
    union all
    -- un commentaire ne prévient que sur une série, pas dans la Waatchlist
    select p.id, c.auteur, c.cree_le from public.commentaires c
      join public.publications p on p.id = c.publication_id and p.oeuvre_id is not null
  )
  select case when p.oeuvre_id is null then 'watchlist' else 'serie' end,
    p.id, o.titre_fr, o.titre_en, e.saison, e.numero, p.titre,
    max(x.quand), max(x.quand) > moi.notifications_vues_le
  from moi
  join ecrits x on x.auteur <> moi.id
  join public.membres a on a.id = x.auteur and a.role = 'administratrice'
  join public.publications p on p.id = x.id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  left join public.favoris f on f.oeuvre_id = p.oeuvre_id and f.membre = moi.id
  where case when p.oeuvre_id is null then x.quand > moi.ajoute_le
    else o.categorie = 'series' and x.quand > f.ajoute_le end
  group by p.id, o.id, e.id, moi.notifications_vues_le
  order by max(x.quand) desc
  limit 30;
$$;

create function public.voir_notifications(jusqua timestamptz) returns void
language sql security definer set search_path = ''
as $$
  update public.membres
    set notifications_vues_le = greatest(notifications_vues_le, least(jusqua, now()))
  where id = public.mon_id();
$$;

revoke execute on function public.mes_notifications(), public.voir_notifications(timestamptz) from public, anon;
grant execute on function public.mes_notifications(), public.voir_notifications(timestamptz) to authenticated;

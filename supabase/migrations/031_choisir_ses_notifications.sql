-- 031 : les favoris préviennent pour toutes les fiches, plus seulement les séries, et chaque membre
-- choisit ce qui le prévient. Ses choix valent pour la cloche et le téléphone.
-- Appliqué au projet Supabase le 30 décembre 2026.

-- « tous » : toutes les fiches. « favoris » : celles qu'il a en favori. « non » : rien.
alter table public.membres
  add column notif_maah_posts        text not null default 'favoris' check (notif_maah_posts in ('tous', 'favoris', 'non')),
  add column notif_maah_commentaires text not null default 'favoris' check (notif_maah_commentaires in ('tous', 'favoris', 'non')),
  add column notif_news              text not null default 'favoris' check (notif_news in ('tous', 'favoris', 'non')),
  add column notif_waatchlist        text not null default 'tous' check (notif_waatchlist in ('tous', 'non')),
  -- les commentaires sous ses posts : de tout le monde, ou de l'administratrice seulement
  add column notif_reponses          text not null default 'tous' check (notif_reponses in ('tous', 'maah', 'non')),
  -- rien sur le téléphone jusque-là ; la cloche continue. « infinity » : jusqu'à ce qu'il l'enlève.
  add column notif_pause             timestamptz;
grant select (notif_maah_posts, notif_maah_commentaires, notif_news, notif_waatchlist, notif_reponses, notif_pause)
  on public.membres to service_role;

create function public.choisir_notification(quoi text, choix text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if quoi not in ('maah_posts', 'maah_commentaires', 'news', 'waatchlist', 'reponses') or choix is null then
    raise exception 'choix inconnu' using errcode = '22023';
  end if;
  update public.membres set
    notif_maah_posts        = case quoi when 'maah_posts' then choix else notif_maah_posts end,
    notif_maah_commentaires = case quoi when 'maah_commentaires' then choix else notif_maah_commentaires end,
    notif_news              = case quoi when 'news' then choix else notif_news end,
    notif_waatchlist        = case quoi when 'waatchlist' then choix else notif_waatchlist end,
    notif_reponses          = case quoi when 'reponses' then choix else notif_reponses end
  where id = public.mon_id();
  if not found then raise exception 'interdit' using errcode = '42501'; end if;
end;
$$;

-- Sans date : la pause est finie.
create function public.mettre_en_pause(jusqua timestamptz) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.membres set notif_pause = jusqua where id = public.mon_id();
  if not found then raise exception 'interdit' using errcode = '42501'; end if;
end;
$$;

create function public.notif_voulue(choix text, quand timestamptz, membre_le timestamptz, favori_le timestamptz) returns boolean
language sql immutable set search_path = ''
as $$ select coalesce(case choix when 'tous' then quand > membre_le when 'favoris' then quand > favori_le end, false); $$;

-- La cloche.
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
    -- un membre, selon ses choix : quelqu'un a commenté son post ; l'administratrice a écrit sur une fiche ou
    -- publié dans la Waatchlist. Une réponse à sa publication privée le prévient toujours.
    select p.id, case when p.prive then 'reponse' when p.auteur = moi.id then 'commentaire_mien' end as geste,
      case when p.auteur = moi.id then a.pseudo end as qui, x.quand
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur
    join public.publications p on p.id = x.id
    left join public.favoris f on f.oeuvre_id = p.oeuvre_id and f.membre = moi.id
    where moi.role = 'membre' and (a.role = 'administratrice' or p.auteur = moi.id) and (p.prive or not p.en_attente) and case
      when p.prive then p.auteur = moi.id and x.commentaire
      when p.masque or x.masque then false
      when public.est_masque(p.oeuvre_id, p.episode_id) then false
      when p.auteur = moi.id then moi.notif_reponses = 'tous' or (moi.notif_reponses = 'maah' and a.role = 'administratrice')
      when p.oeuvre_id is null then not x.commentaire and moi.notif_waatchlist = 'tous' and x.quand > moi.ajoute_le
      else public.notif_voulue(case when x.commentaire then moi.notif_maah_commentaires else moi.notif_maah_posts end,
        x.quand, moi.ajoute_le, f.ajoute_le) end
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
  select case when p.oeuvre_id is null then 'watchlist' when o.categorie = 'series' then 'serie' else 'fiche' end,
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
  -- son avant-propos, comme ses posts
  select 'avant_propos', null, o.titre_fr, o.titre_en, null, null, null, o.avant_propos_le,
    o.avant_propos_le > moi.notifications_vues_le, null, null, null, o.adresse
  from moi
  join public.oeuvres o on o.etat = 'validee' and o.avant_propos is not null
  left join public.favoris f on f.membre = moi.id and f.oeuvre_id = o.id
  where moi.role = 'membre' and public.notif_voulue(moi.notif_maah_posts, o.avant_propos_le, moi.ajoute_le, f.ajoute_le)
  union all
  -- une news ou une alerte
  select 'annonce', null, o.titre_fr, o.titre_en, null, null,
    case when char_length(o.annonce) > 200 then left(o.annonce, 199) || '…' else o.annonce end, o.annonce_le,
    o.annonce_le > moi.notifications_vues_le, null, null, null, o.adresse
  from moi
  join public.oeuvres o on o.etat = 'validee' and o.annonce is not null
  left join public.favoris f on f.membre = moi.id and f.oeuvre_id = o.id
  where moi.role = 'membre' and public.notif_voulue(moi.notif_news, o.annonce_le, moi.ajoute_le, f.ajoute_le)
  ) tout (quoi, publication_id, serie_fr, serie_en, saison, numero, titre, quand, neuf, geste, qui, conversation, adresse)
  order by tout.quand desc
  limit 30;
$$;

-- Le point sur les fiches en favori.
create or replace function public.mes_nouveautes()
returns table (oeuvre_id bigint, publication_id bigint, saison integer, numero integer, quand timestamptz)
language sql stable security definer set search_path = ''
as $$
  select f.oeuvre_id, x.publication_id, e.saison, e.numero, max(x.quand)
  from public.favoris f
  join public.membres moi on moi.id = f.membre
  join (
    select p.oeuvre_id, p.episode_id, p.id as publication_id, p.auteur, p.creee_le as quand, 'post' as sorte
      from public.publications p where not p.masque
    union all
    select p.oeuvre_id, p.episode_id, p.id, c.auteur, c.cree_le, 'commentaire'
      from public.commentaires c join public.publications p on p.id = c.publication_id
      where (not p.prive or p.auteur = public.mon_id()) and not p.masque and not c.masque
    union all
    select o.id, null, null, o.avant_propos_de, o.avant_propos_le, 'post'
      from public.oeuvres o where o.avant_propos is not null and o.etat = 'validee'
    union all
    select o.id, null, null, o.annonce_de, o.annonce_le, 'news'
      from public.oeuvres o where o.annonce is not null and o.etat = 'validee'
  ) x on x.oeuvre_id = f.oeuvre_id and x.quand > f.vu_le
  join public.membres a on a.id = x.auteur and a.role = 'administratrice'
  left join public.episodes e on e.id = x.episode_id
  where f.membre = public.mon_id() and x.auteur <> f.membre
    and case x.sorte when 'post' then moi.notif_maah_posts when 'commentaire' then moi.notif_maah_commentaires else moi.notif_news end <> 'non'
    and (x.publication_id is null or not public.est_masque(x.oeuvre_id, x.episode_id))
  group by f.oeuvre_id, x.publication_id, e.saison, e.numero
  order by max(x.quand) desc;
$$;

revoke execute on function public.choisir_notification(text, text), public.mettre_en_pause(timestamptz),
  public.notif_voulue(text, timestamptz, timestamptz, timestamptz) from public, anon;
grant execute on function public.choisir_notification(text, text), public.mettre_en_pause(timestamptz) to authenticated;

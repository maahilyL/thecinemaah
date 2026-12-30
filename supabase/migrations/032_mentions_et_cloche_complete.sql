-- 032 : les mentions (« @Léa » dans un post ou un commentaire), et la cloche garde tout.
-- Les choix de chacun ne règlent plus que le téléphone.
-- Appliqué au projet Supabase le 30 décembre 2026.

alter table public.membres
  add column notif_mentions text not null default 'tous' check (notif_mentions in ('tous', 'maah', 'non'));
grant select (notif_mentions) on public.membres to service_role;

-- Qui est mentionné. Rempli par la base elle-même, jamais par l'appli.
alter table public.publications add column mentions uuid[] not null default '{}';
alter table public.commentaires add column mentions uuid[] not null default '{}';

-- Les pseudos les plus longs d'abord : « @Léa Maria » n'est pas aussi une mention de « Léa ».
create function public.trouver_mentions(contenu text) returns uuid[]
language plpgsql stable security definer set search_path = ''
as $$
declare
  m record;
  motif text;
  trouves uuid[] := '{}';
begin
  if position('@' in contenu) = 0 then return trouves; end if;
  for m in select id, pseudo from public.membres where pseudo is not null order by char_length(pseudo) desc loop
    motif := '(^|[^[:alnum:]_])@' || regexp_replace(m.pseudo, '([^[:alnum:][:space:]])', '\\\1', 'g') || '(?![[:alnum:]_])';
    if contenu ~* motif then
      trouves := trouves || m.id;
      contenu := regexp_replace(contenu, motif, '\1 ', 'gi');
    end if;
  end loop;
  return trouves;
end;
$$;

create function public.noter_mentions() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare contenu text := coalesce(new.texte, '');
begin
  if tg_table_name = 'publications' then
    if jsonb_typeof(new.blocs) = 'array' then
      contenu := contenu || ' ' || coalesce((select string_agg(b ->> 'texte', ' ') from jsonb_array_elements(new.blocs) b), '');
    end if;
  end if;
  new.mentions := array_remove(public.trouver_mentions(contenu), new.auteur);
  return new;
end;
$$;
create trigger publication_mentions before insert or update of texte, blocs on public.publications
  for each row execute function public.noter_mentions();
create trigger commentaire_mentions before insert or update of texte on public.commentaires
  for each row execute function public.noter_mentions();

create or replace function public.choisir_notification(quoi text, choix text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if quoi not in ('maah_posts', 'maah_commentaires', 'news', 'waatchlist', 'reponses', 'mentions') or choix is null then
    raise exception 'choix inconnu' using errcode = '22023';
  end if;
  update public.membres set
    notif_maah_posts        = case quoi when 'maah_posts' then choix else notif_maah_posts end,
    notif_maah_commentaires = case quoi when 'maah_commentaires' then choix else notif_maah_commentaires end,
    notif_news              = case quoi when 'news' then choix else notif_news end,
    notif_waatchlist        = case quoi when 'waatchlist' then choix else notif_waatchlist end,
    notif_reponses          = case quoi when 'reponses' then choix else notif_reponses end,
    notif_mentions          = case quoi when 'mentions' then choix else notif_mentions end
  where id = public.mon_id();
  if not found then raise exception 'interdit' using errcode = '42501'; end if;
end;
$$;

-- La cloche : tout, quels que soient les choix.
create or replace function public.mes_notifications()
returns table (quoi text, publication_id bigint, serie_fr text, serie_en text,
  saison integer, numero integer, titre text, quand timestamptz, neuf boolean,
  geste text, qui text, conversation uuid, adresse text)
language sql stable security definer set search_path = ''
as $$
  with moi as (
    select * from public.membres where id = public.mon_id()
  ), ecrits as (
    select p.id, p.auteur, p.creee_le as quand, false as commentaire, p.masque, p.mentions from public.publications p
    union all
    select c.publication_id, c.auteur, c.cree_le, true, c.masque, c.mentions from public.commentaires c
  ), retenus as (
    -- un membre : on l'a mentionné, on a commenté son post, l'administratrice lui a répondu en privé,
    -- ou elle a écrit sur une fiche ou publié dans la Waatchlist.
    select p.id,
      case when p.prive then 'reponse' when moi.id = any (x.mentions) then 'mention' when p.auteur = moi.id then 'commentaire_mien' end as geste,
      case when p.auteur = moi.id or moi.id = any (x.mentions) then a.pseudo end as qui, x.quand
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur
    join public.publications p on p.id = x.id
    where moi.role = 'membre' and (p.prive or not p.en_attente) and case
      when p.prive then p.auteur = moi.id and x.commentaire and a.role = 'administratrice'
      when p.masque or x.masque then false
      when public.est_masque(p.oeuvre_id, p.episode_id) then false
      when p.auteur = moi.id or moi.id = any (x.mentions) then true
      else a.role = 'administratrice' and x.quand > moi.ajoute_le and not (p.oeuvre_id is null and x.commentaire) end
    union all
    -- l'administratrice : un membre a publié ou commenté
    select p.id,
      case when p.en_attente then 'a_valider'
        when p.prive then 'prive'
        when moi.id = any (x.mentions) then 'mention'
        when not x.commentaire and p.recommandation then 'recommandation'
        when not x.commentaire then 'publication'
        when p.auteur = moi.id then 'commentaire_mien' else 'commentaire' end,
      a.pseudo, x.quand
    from moi
    join ecrits x on x.auteur <> moi.id
    join public.membres a on a.id = x.auteur
    join public.publications p on p.id = x.id
    where moi.role = 'administratrice' and not (p.en_attente and x.commentaire)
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
  join public.messages m on moi.role = 'administratrice' or m.membre = moi.id
  join public.membres a on a.id = m.auteur
  where m.auteur <> moi.id
  group by m.membre, a.id, a.pseudo
  union all
  -- son avant-propos
  select 'avant_propos', null, o.titre_fr, o.titre_en, null, null, null, o.avant_propos_le,
    o.avant_propos_le > moi.notifications_vues_le, null, null, null, o.adresse
  from moi
  join public.oeuvres o on o.etat = 'validee' and o.avant_propos is not null
  where moi.role = 'membre' and o.avant_propos_le > moi.ajoute_le
  union all
  -- une news ou une alerte
  select 'annonce', null, o.titre_fr, o.titre_en, null, null,
    case when char_length(o.annonce) > 200 then left(o.annonce, 199) || '…' else o.annonce end, o.annonce_le,
    o.annonce_le > moi.notifications_vues_le, null, null, null, o.adresse
  from moi
  join public.oeuvres o on o.etat = 'validee' and o.annonce is not null
  where moi.role = 'membre' and o.annonce_le > moi.ajoute_le
  ) tout (quoi, publication_id, serie_fr, serie_en, saison, numero, titre, quand, neuf, geste, qui, conversation, adresse)
  order by tout.quand desc
  limit 30;
$$;

-- Le point sur les fiches en favori : pareil.
create or replace function public.mes_nouveautes()
returns table (oeuvre_id bigint, publication_id bigint, saison integer, numero integer, quand timestamptz)
language sql stable security definer set search_path = ''
as $$
  select f.oeuvre_id, x.publication_id, e.saison, e.numero, max(x.quand)
  from public.favoris f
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
    union all
    select o.id, null, null, o.annonce_de, o.annonce_le
      from public.oeuvres o where o.annonce is not null and o.etat = 'validee'
  ) x on x.oeuvre_id = f.oeuvre_id and x.quand > f.vu_le
  join public.membres a on a.id = x.auteur and a.role = 'administratrice'
  left join public.episodes e on e.id = x.episode_id
  where f.membre = public.mon_id() and x.auteur <> f.membre
    and (x.publication_id is null or not public.est_masque(x.oeuvre_id, x.episode_id))
  group by f.oeuvre_id, x.publication_id, e.saison, e.numero
  order by max(x.quand) desc;
$$;

drop function public.notif_voulue(text, timestamptz, timestamptz, timestamptz);
revoke execute on function public.trouver_mentions(text), public.noter_mentions() from public, anon, authenticated;

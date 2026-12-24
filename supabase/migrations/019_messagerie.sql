-- 019 : la messagerie. Une conversation par membre, entre lui et l'administratrice :
-- les membres ne s'écrivent pas entre eux (décidé par M).
-- Appliqué au projet Supabase le 24 décembre 2026.

create table public.messages (
  id              bigint generated always as identity primary key,
  -- la conversation : celle de ce membre avec l'administratrice
  membre          uuid not null references public.membres (id) on delete cascade,
  auteur          uuid default public.mon_id() references public.membres (id) on delete set null,
  -- la publication à laquelle on répond en privé, s'il y en a une
  publication_id  bigint references public.publications (id) on delete set null,
  texte           text not null check (btrim(texte) <> '' and char_length(texte) <= 5000),
  cree_le         timestamptz not null default now(),
  lu              boolean not null default false
);
create index on public.messages (membre, id desc);
create index on public.messages (publication_id);

alter table public.messages enable row level security;
revoke all on public.messages from anon, authenticated;
-- « lu » n'est pas lisible : personne ne sait si l'autre a lu son message.
grant select (id, membre, auteur, publication_id, texte, cree_le), delete on public.messages to authenticated;
grant insert (membre, publication_id, texte) on public.messages to authenticated;
grant select on public.messages to service_role;

create policy "messages : le membre et l'administratrice"
  on public.messages for select to authenticated
  using (membre = (select public.mon_id()) or (select public.est_administratrice()));

create policy "messages : écrire dans sa conversation, ou à un membre pour l'administratrice"
  on public.messages for insert to authenticated
  with check (
    auteur = (select public.mon_id())
    and exists (select 1 from public.membres m where m.id = auteur and m.pseudo is not null)
    and (membre = (select public.mon_id()) or (select public.est_administratrice()))
    and exists (select 1 from public.membres m where m.id = membre and m.role = 'membre')
    and (publication_id is null or exists (select 1 from public.publications p where p.id = publication_id))
  );

create policy "messages : chacun supprime les siens"
  on public.messages for delete to authenticated
  using (auteur = (select public.mon_id()));

-- Tout ce qui s'est dit en privé avec un membre, du plus ancien au plus récent : les messages,
-- ses publications privées et leurs commentaires. Chacun n'y trouve que ce qu'il a le droit de lire.
create function public.conversation(avec uuid, nombre integer)
returns table (sorte text, id bigint, auteur uuid, texte text, images text[], quand timestamptz,
  publication_id bigint, publication_auteur uuid, publication_titre text,
  serie_fr text, serie_en text, saison integer, numero integer)
language sql stable set search_path = ''
as $$
  with tout as (
    select 'message' as sorte, m.id, m.auteur, m.texte, '{}'::text[] as images, m.cree_le as quand, m.publication_id
    from public.messages m where m.membre = avec
    union all
    select 'publication', p.id, p.auteur, p.texte, p.images, p.creee_le, p.id
    from public.publications p where p.prive and p.auteur = avec
    union all
    select 'commentaire', c.id, c.auteur, c.texte, '{}', c.cree_le, c.publication_id
    from public.commentaires c join public.publications p on p.id = c.publication_id
    where p.prive and p.auteur = avec
  ), derniers as (
    select * from tout order by tout.quand desc, tout.id desc limit least(nombre, 1000)
  )
  select d.sorte, d.id, d.auteur, d.texte, d.images, d.quand, p.id, p.auteur, p.titre,
    o.titre_fr, o.titre_en, e.saison, e.numero
  from derniers d
  left join public.publications p on p.id = d.publication_id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  order by d.quand, d.id;
$$;

-- Pour l'administratrice : tous les membres, ceux qui ont parlé le plus récemment d'abord.
create function public.mes_conversations()
returns table (membre uuid, pseudo text, quand timestamptz, non_lus integer)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.pseudo,
    greatest(
      (select max(x.cree_le) from public.messages x where x.membre = m.id),
      (select max(greatest(p.creee_le, (select max(c.cree_le) from public.commentaires c where c.publication_id = p.id)))
        from public.publications p where p.prive and p.auteur = m.id)) as quand,
    (select count(*)::integer from public.messages x
      where x.membre = m.id and not x.lu and x.auteur is distinct from public.mon_id())
  from public.membres m
  where public.est_administratrice() and m.role = 'membre' and m.pseudo is not null
  order by 3 desc nulls last, lower(m.pseudo);
$$;

create function public.messages_non_lus() returns integer
language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from public.messages x
  where not x.lu and x.auteur is distinct from public.mon_id()
    and (x.membre = public.mon_id() or public.est_administratrice());
$$;

-- La conversation est à l'écran, jusqu'à ce message.
create function public.lire_messages(avec uuid, jusqua bigint) returns void
language sql security definer set search_path = ''
as $$
  update public.messages x set lu = true
  where x.membre = avec and x.id <= jusqua and not x.lu and x.auteur is distinct from public.mon_id()
    and (x.membre = public.mon_id() or public.est_administratrice());
$$;

-- L'administratrice choisit aussi si elle est prévenue des messages.
alter table public.membres add column notif_messages boolean not null default true;
grant select (notif_messages) on public.membres to service_role;

drop function public.regler_notifications(boolean, boolean, boolean);
create function public.regler_notifications(publications boolean, miens boolean, autres boolean,
  messages boolean default null) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.membres
    set notif_publications = publications, notif_commentaires_miens = miens, notif_commentaires_autres = autres,
      notif_messages = coalesce(messages, notif_messages)
  where id = public.mon_id() and role = 'administratrice';
  if not found then raise exception 'interdit' using errcode = '42501'; end if;
end;
$$;

-- La cloche montre aussi les messages.
drop function public.mes_notifications();
create function public.mes_notifications()
returns table (quoi text, publication_id bigint, serie_fr text, serie_en text,
  saison integer, numero integer, titre text, quand timestamptz, neuf boolean,
  geste text, qui text, conversation uuid)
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
  select * from (
  select case when p.oeuvre_id is null then 'watchlist' else 'serie' end,
    p.id, o.titre_fr, o.titre_en, e.saison, e.numero, p.titre,
    max(r.quand), max(r.quand) > moi.notifications_vues_le, r.geste, r.qui, null::uuid
  from moi
  cross join retenus r
  join public.publications p on p.id = r.id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  group by p.id, o.id, e.id, moi.notifications_vues_le, r.geste, r.qui
  union all
  -- la messagerie : une ligne par conversation. Un message déjà lu n'est plus du nouveau.
  select 'message', null, null, null, null, null, null, max(m.cree_le),
    bool_or(m.cree_le > moi.notifications_vues_le and not m.lu), 'prive', a.pseudo, m.membre
  from moi
  join public.messages m on case when moi.role = 'administratrice' then moi.notif_messages else m.membre = moi.id end
  join public.membres a on a.id = m.auteur
  where m.auteur <> moi.id
  group by m.membre, a.id, a.pseudo
  ) tout (quoi, publication_id, serie_fr, serie_en, saison, numero, titre, quand, neuf, geste, qui, conversation)
  order by tout.quand desc
  limit 30;
$$;

revoke execute on function public.conversation(uuid, integer), public.mes_conversations(), public.messages_non_lus(),
  public.lire_messages(uuid, bigint), public.regler_notifications(boolean, boolean, boolean, boolean),
  public.mes_notifications() from public, anon;
grant execute on function public.conversation(uuid, integer), public.mes_conversations(), public.messages_non_lus(),
  public.lire_messages(uuid, bigint), public.regler_notifications(boolean, boolean, boolean, boolean),
  public.mes_notifications() to authenticated;

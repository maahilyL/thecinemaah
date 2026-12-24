-- 020 : dans la messagerie, des images, des messages qu'on peut modifier, et l'administratrice
-- voit si les siens ont été lus (demandé par M).
-- Appliqué au projet Supabase le 24 décembre 2026.

alter table public.messages
  add column images text[] not null default '{}' check (cardinality(images) <= 4),
  add column modifie_le timestamptz,
  alter column texte set default '',
  drop constraint messages_texte_check,
  add constraint messages_texte_check check (char_length(texte) <= 5000 and (btrim(texte) <> '' or cardinality(images) > 0));
create index on public.messages using gin (images);

grant select (images, modifie_le), insert (images), update (texte) on public.messages to authenticated;
create trigger message_modifie before update of texte on public.messages
  for each row execute function public.noter_modification();

create policy "messages : chacun modifie les siens"
  on public.messages for update to authenticated
  using (auteur = (select public.mon_id()))
  with check (auteur = (select public.mon_id()));

-- Les images des messages sont rangées à part : <auteur>/prive/<image>.
drop policy "messages : écrire dans sa conversation, ou à un membre pour l'administratrice" on public.messages;
create policy "messages : écrire dans sa conversation, ou à un membre pour l'administratrice"
  on public.messages for insert to authenticated
  with check (
    auteur = (select public.mon_id())
    and exists (select 1 from public.membres m where m.id = auteur and m.pseudo is not null)
    and (membre = (select public.mon_id()) or (select public.est_administratrice()))
    and exists (select 1 from public.membres m where m.id = membre and m.role = 'membre')
    and (publication_id is null or exists (select 1 from public.publications p where p.id = publication_id))
    and not exists (
      select 1 from unnest(images) i where i not like (select public.mon_id())::text || '/prive/%'
    )
  );

-- Une image de ce rangement n'est visible que de son auteur, de l'administratrice
-- et du membre qui l'a reçue.
create or replace function public.image_privee(nom text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select not public.est_administratrice() and (
    exists (select 1 from public.publications p
      where p.prive and p.images @> array[nom] and p.auteur is distinct from public.mon_id())
    or (split_part(nom, '/', 2) = 'prive'
      and split_part(nom, '/', 1) is distinct from public.mon_id()::text
      and not exists (select 1 from public.messages m
        where m.membre = public.mon_id() and m.images @> array[nom]))
  );
$$;

-- Les commentaires lus, sous les publications privées. L'appli n'y touche pas directement.
create table public.commentaires_lus (
  commentaire_id bigint primary key references public.commentaires (id) on delete cascade
);
alter table public.commentaires_lus enable row level security;
revoke all on public.commentaires_lus from anon, authenticated;

create function public.lire_commentaires(publication bigint, jusqua bigint) returns void
language sql security definer set search_path = ''
as $$
  insert into public.commentaires_lus
  select c.id from public.commentaires c join public.publications p on p.id = c.publication_id
  where p.id = publication and p.prive and c.id <= jusqua and c.auteur is distinct from public.mon_id()
    and (p.auteur = public.mon_id() or public.est_administratrice())
  on conflict do nothing;
$$;

-- La conversation est à l'écran, jusqu'à ce message et ce commentaire.
drop function public.lire_messages(uuid, bigint);
create function public.lire_messages(avec uuid, jusqua bigint, commentaire bigint default 0) returns void
language sql security definer set search_path = ''
as $$
  update public.messages x set lu = true
  where x.membre = avec and x.id <= jusqua and not x.lu and x.auteur is distinct from public.mon_id()
    and (x.membre = public.mon_id() or public.est_administratrice());
  insert into public.commentaires_lus
  select c.id from public.commentaires c join public.publications p on p.id = c.publication_id
  where p.prive and p.auteur = avec and c.id <= commentaire and c.auteur is distinct from public.mon_id()
    and (avec = public.mon_id() or public.est_administratrice())
  on conflict do nothing;
$$;

-- Ce que ce membre a lu de l'administratrice. Elle seule le sait.
create function public.lus_par(avec uuid) returns table (sorte text, id bigint)
language sql stable security definer set search_path = ''
as $$
  select 'message', m.id from public.messages m
  where public.est_administratrice() and m.membre = avec and m.auteur = public.mon_id() and m.lu
  union all
  select 'commentaire', c.id from public.commentaires_lus l
  join public.commentaires c on c.id = l.commentaire_id
  join public.publications p on p.id = c.publication_id
  where public.est_administratrice() and p.auteur = avec and c.auteur = public.mon_id();
$$;

drop function public.conversation(uuid, integer);
create function public.conversation(avec uuid, nombre integer)
returns table (sorte text, id bigint, auteur uuid, texte text, images text[], quand timestamptz,
  publication_id bigint, publication_auteur uuid, publication_titre text,
  serie_fr text, serie_en text, saison integer, numero integer, modifie boolean, lu boolean)
language sql stable set search_path = ''
as $$
  with tout as (
    select 'message' as sorte, m.id, m.auteur, m.texte, m.images, m.cree_le as quand, m.publication_id,
      m.modifie_le is not null as modifie
    from public.messages m where m.membre = avec
    union all
    select 'publication', p.id, p.auteur, p.texte, p.images, p.creee_le, p.id, p.modifiee_le is not null
    from public.publications p where p.prive and p.auteur = avec
    union all
    select 'commentaire', c.id, c.auteur, c.texte, '{}', c.cree_le, c.publication_id, c.modifie_le is not null
    from public.commentaires c join public.publications p on p.id = c.publication_id
    where p.prive and p.auteur = avec
  ), derniers as (
    select * from tout order by tout.quand desc, tout.id desc limit least(nombre, 1000)
  )
  select d.sorte, d.id, d.auteur, d.texte, d.images, d.quand, p.id, p.auteur, p.titre,
    o.titre_fr, o.titre_en, e.saison, e.numero, d.modifie, l.id is not null
  from derniers d
  left join public.publications p on p.id = d.publication_id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  left join public.lus_par(avec) l on l.sorte = d.sorte and l.id = d.id
  order by d.quand, d.id;
$$;

revoke execute on function public.conversation(uuid, integer), public.lus_par(uuid),
  public.lire_messages(uuid, bigint, bigint), public.lire_commentaires(bigint, bigint) from public, anon;
grant execute on function public.conversation(uuid, integer), public.lus_par(uuid),
  public.lire_messages(uuid, bigint, bigint), public.lire_commentaires(bigint, bigint) to authenticated;

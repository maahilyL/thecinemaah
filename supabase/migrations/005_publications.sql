-- 005 : les pseudos, les publications, les commentaires et les images.
-- Appliqué au projet Supabase le 23 décembre 2026.

-- --- Les pseudos ---
-- Chaque membre reçoit un numéro : c'est lui qui signe les publications,
-- pour que personne ne voie l'adresse mail des autres.
alter table public.membres
  add column id uuid not null default gen_random_uuid() unique,
  add constraint pseudo_valide check (pseudo = btrim(pseudo) and char_length(pseudo) between 1 and 30);
create unique index membres_pseudo_unique on public.membres (lower(pseudo));

-- Le numéro de la personne connectée.
create function public.mon_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select id from public.membres where email = lower(auth.jwt() ->> 'email');
$$;

-- Choisir son pseudo, et rien d'autre dans sa ligne.
create function public.choisir_pseudo(nouveau text) returns void
language sql security definer set search_path = ''
as $$
  update public.membres set pseudo = btrim(nouveau)
  where email = lower(auth.jwt() ->> 'email');
$$;

-- Les pseudos de tout le monde, sans les adresses mail. Réservé aux membres.
create function public.les_pseudos() returns table (id uuid, pseudo text)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.pseudo from public.membres m
  where m.pseudo is not null and public.est_membre();
$$;

revoke execute on function public.mon_id(), public.choisir_pseudo(text), public.les_pseudos() from public, anon;
grant execute on function public.mon_id(), public.choisir_pseudo(text), public.les_pseudos() to authenticated;

-- --- Les publications ---
-- Deux niveaux : sur l'œuvre (episode_id vide) ou sur un épisode précis.
alter table public.episodes add unique (id, oeuvre_id);

create table public.publications (
  id           bigint generated always as identity primary key,
  auteur       uuid default public.mon_id() references public.membres (id) on delete set null,
  oeuvre_id    bigint not null references public.oeuvres (id) on delete cascade,
  episode_id   bigint,
  texte        text not null default '' check (char_length(texte) <= 5000),
  images       text[] not null default '{}' check (cardinality(images) <= 4),
  creee_le     timestamptz not null default now(),
  modifiee_le  timestamptz,
  -- l'épisode doit être un épisode de cette œuvre
  foreign key (episode_id, oeuvre_id) references public.episodes (id, oeuvre_id) on delete cascade,
  check (btrim(texte) <> '' or cardinality(images) > 0)
);
create index on public.publications (oeuvre_id, episode_id, id desc);

create table public.commentaires (
  id              bigint generated always as identity primary key,
  publication_id  bigint not null references public.publications (id) on delete cascade,
  auteur          uuid default public.mon_id() references public.membres (id) on delete set null,
  texte           text not null check (btrim(texte) <> '' and char_length(texte) <= 2000),
  cree_le         timestamptz not null default now(),
  modifie_le      timestamptz
);
create index on public.commentaires (publication_id, id);

create function public.noter_modification() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_table_name = 'publications' then new.modifiee_le := now();
  else new.modifie_le := now();
  end if;
  return new;
end;
$$;
create trigger publication_modifiee before update of texte on public.publications
  for each row execute function public.noter_modification();
create trigger commentaire_modifie before update of texte on public.commentaires
  for each row execute function public.noter_modification();

alter table public.publications enable row level security;
alter table public.commentaires enable row level security;
revoke all on public.publications, public.commentaires from anon, authenticated;

-- La colonne « auteur » n'est jamais donnée par l'appli : la base la remplit
-- elle-même, donc personne ne peut signer à la place d'un autre.
grant select, delete on public.publications, public.commentaires to authenticated;
grant insert (oeuvre_id, episode_id, texte, images), update (texte) on public.publications to authenticated;
grant insert (publication_id, texte), update (texte) on public.commentaires to authenticated;

create policy "membres : lire les publications des fiches visibles"
  on public.publications for select to authenticated
  using (exists (select 1 from public.oeuvres o where o.id = oeuvre_id));

-- Publier : en son nom, avec un pseudo, sur une fiche visible, avec ses propres images.
create policy "membres : publier"
  on public.publications for insert to authenticated
  with check (
    auteur = (select public.mon_id())
    and exists (select 1 from public.membres m where m.id = auteur and m.pseudo is not null)
    and exists (select 1 from public.oeuvres o where o.id = oeuvre_id)
    and not exists (
      select 1 from unnest(images) i
      where i not like (select public.mon_id())::text || '/%'
    )
  );

create policy "auteur : modifier sa publication"
  on public.publications for update to authenticated
  using (auteur = (select public.mon_id()))
  with check (auteur = (select public.mon_id()));

create policy "auteur ou administratrice : supprimer une publication"
  on public.publications for delete to authenticated
  using (auteur = (select public.mon_id()) or (select public.est_administratrice()));

create policy "membres : lire les commentaires des publications visibles"
  on public.commentaires for select to authenticated
  using (exists (select 1 from public.publications p where p.id = publication_id));

create policy "membres : commenter"
  on public.commentaires for insert to authenticated
  with check (
    auteur = (select public.mon_id())
    and exists (select 1 from public.membres m where m.id = auteur and m.pseudo is not null)
    and exists (select 1 from public.publications p where p.id = publication_id)
  );

create policy "auteur : modifier son commentaire"
  on public.commentaires for update to authenticated
  using (auteur = (select public.mon_id()))
  with check (auteur = (select public.mon_id()));

create policy "auteur ou administratrice : supprimer un commentaire"
  on public.commentaires for delete to authenticated
  using (auteur = (select public.mon_id()) or (select public.est_administratrice()));

-- Le nombre de publications de chaque épisode (affiché sans montrer le texte, contre les spoilers).
create function public.publications_par_episode(oeuvre bigint)
returns table (episode_id bigint, nombre bigint)
language sql stable set search_path = ''
as $$
  select p.episode_id, count(*) from public.publications p
  where p.oeuvre_id = oeuvre and p.episode_id is not null
  group by p.episode_id;
$$;
revoke execute on function public.publications_par_episode(bigint) from public, anon;
grant execute on function public.publications_par_episode(bigint) to authenticated;

-- --- Les images ---
-- Un rangement privé : 2 Mo par image au plus, déjà réduites par l'appli.
-- Chaque membre a son dossier, au nom de son numéro.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', false, 2097152, array['image/jpeg']);

create policy "images : les membres les voient"
  on storage.objects for select to authenticated
  using (bucket_id = 'images' and (select public.est_membre()));

create policy "images : chacun envoie dans son dossier"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'images' and (storage.foldername(name))[1] = (select public.mon_id())::text);

create policy "images : l'auteur ou l'administratrice supprime"
  on storage.objects for delete to authenticated
  using (bucket_id = 'images' and (
    (storage.foldername(name))[1] = (select public.mon_id())::text
    or (select public.est_administratrice())
  ));

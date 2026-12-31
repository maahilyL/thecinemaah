-- 046 : les vocaux.
-- Appliqué au projet Supabase le 31 décembre 2026.

begin;

-- Dans un post, un commentaire ou un message, un vocal peut accompagner le texte ou le remplacer.
-- « medias » contient les fichiers, rangés à part des images. Leur nom finit par leur durée : « …-83s.m4a ».
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('medias', 'medias', false, 4194304, array['audio/mp4', 'audio/webm']);

alter table public.publications
  add column medias text[] not null default '{}' check (cardinality(medias) <= 2),
  drop constraint publications_forme,
  add constraint publications_forme check (
    case when blocs is null
      then titre is null and (oeuvre_id is not null or episode_id is null)
        and (btrim(texte) <> '' or cardinality(images) > 0 or cardinality(medias) > 0)
      else oeuvre_id is null and episode_id is null
        and texte = '' and cardinality(images) = 0 and cardinality(medias) = 0
        and public.blocs_valides(blocs)
    end
  ),
  -- Pour recommander, il faut dire pourquoi : en l'écrivant, ou de vive voix.
  drop constraint recommandation_expliquee,
  add constraint recommandation_expliquee check (
    not recommandation or (oeuvre_id is not null and episode_id is null and (btrim(texte) <> '' or cardinality(medias) > 0))
  );

alter table public.commentaires
  add column medias text[] not null default '{}' check (cardinality(medias) <= 2),
  drop constraint commentaires_texte_check,
  add constraint commentaires_texte_check check (
    char_length(texte) <= 2000 and (btrim(texte) <> '' or cardinality(medias) > 0)
  );

alter table public.messages
  add column medias text[] not null default '{}' check (cardinality(medias) <= 2),
  drop constraint messages_texte_check,
  add constraint messages_texte_check check (
    char_length(texte) <= 5000 and (btrim(texte) <> '' or cardinality(images) > 0 or cardinality(medias) > 0)
  );

-- Choisis au moment d'écrire, ils ne changent plus ensuite.
grant insert (medias) on public.publications, public.commentaires, public.messages to authenticated;
grant select (medias) on public.messages to authenticated;

-- On ne joint que ses propres fichiers.
create function public.mes_medias(medias text[]) returns boolean
language sql stable set search_path = ''
as $$
  select not exists (select 1 from unnest(medias) m where m is null or split_part(m, '/', 1) is distinct from public.mon_id()::text)
$$;
revoke execute on function public.mes_medias(text[]) from public, anon;
grant execute on function public.mes_medias(text[]) to authenticated;

create policy "médias : chacun joint les siens" on public.publications as restrictive for insert to authenticated
  with check (cardinality(medias) = 0 or public.mes_medias(medias));
create policy "médias : chacun joint les siens" on public.commentaires as restrictive for insert to authenticated
  with check (cardinality(medias) = 0 or public.mes_medias(medias));
create policy "médias : chacun joint les siens" on public.messages as restrictive for insert to authenticated
  with check (cardinality(medias) = 0 or public.mes_medias(medias));

-- Dans la Waatchlist, un vocal est un bloc.
create or replace function public.blocs_valides(blocs jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(blocs) <> 'array' then false else
    jsonb_array_length(blocs) between 1 and 50
    and char_length(blocs::text) <= 400000
    and not exists (
      select 1 from jsonb_array_elements(blocs) b
      where coalesce(b ->> 'type', '') not in ('texte', 'carrousel', 'extrait', 'images', 'video', 'fiche', 'vocal')
        or (b ->> 'type' = 'fiche' and coalesce(jsonb_typeof(b -> 'oeuvre_id'), '') <> 'number')
        or (b ->> 'type' = 'vocal' and coalesce(jsonb_typeof(b -> 'vocal'), '') <> 'string')
    )
  end;
$$;

-- --- Qui peut écouter ---
-- Ceux qui peuvent lire le post, le commentaire ou le message où il est : cette fonction suit les règles
-- de lecture de chacun (privé, en attente, masqué). Et toujours son auteur, et l'administratrice.
create function public.media_lisible(nom text) returns boolean
language sql stable set search_path = ''
as $$
  select split_part(nom, '/', 1) = public.mon_id()::text or public.est_administratrice()
    or exists (select 1 from public.publications p where p.medias @> array[nom]
      or p.blocs @> jsonb_build_array(jsonb_build_object('type', 'vocal', 'vocal', nom)))
    or exists (select 1 from public.commentaires c where c.medias @> array[nom])
    or exists (select 1 from public.messages m where m.medias @> array[nom])
$$;
revoke execute on function public.media_lisible(text) from public, anon;
grant execute on function public.media_lisible(text) to authenticated;

create policy "médias : ceux qui peuvent lire le post"
  on storage.objects for select to authenticated
  using (bucket_id = 'medias' and (select public.est_membre()) and public.media_lisible(name));

create policy "médias : chacun envoie dans son dossier"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'medias' and (select public.est_membre())
    and (storage.foldername(name))[1] = (select public.mon_id())::text);

create policy "médias : l'auteur ou l'administratrice supprime"
  on storage.objects for delete to authenticated
  using (bucket_id = 'medias' and (
    (storage.foldername(name))[1] = (select public.mon_id())::text
    or (select public.est_administratrice())
  ));

-- Les fichiers qui ne servent plus à rien depuis une semaine (un commentaire parti avec le post au-dessus,
-- un envoi interrompu…) : l'appli de l'administratrice les efface, pour ne pas remplir la place.
create function public.medias_inutiles() returns setof text
language sql stable security definer set search_path = ''
as $$
  select o.name from storage.objects o
  where public.est_administratrice() and o.bucket_id = 'medias' and o.created_at < now() - interval '7 days'
    and not exists (select 1 from public.publications p where p.medias @> array[o.name]
      or p.blocs @> jsonb_build_array(jsonb_build_object('type', 'vocal', 'vocal', o.name)))
    and not exists (select 1 from public.commentaires c where c.medias @> array[o.name])
    and not exists (select 1 from public.messages m where m.medias @> array[o.name])
    and not exists (select 1 from public.brouillons b where b.cle like 'watchlist/%' and position(o.name in b.texte) > 0)
  limit 100
$$;
revoke execute on function public.medias_inutiles() from public, anon;
grant execute on function public.medias_inutiles() to authenticated;

-- --- La messagerie ---
drop function public.conversation(uuid, integer);
CREATE FUNCTION public.conversation(avec uuid, nombre integer)
 RETURNS TABLE(sorte text, id bigint, auteur uuid, texte text, images text[], medias text[], quand timestamp with time zone, publication_id bigint, publication_auteur uuid, publication_titre text, serie_fr text, serie_en text, saison integer, numero integer, modifie boolean, lu boolean, chit_chat boolean, sondage boolean)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with tout as (
    select 'message' as sorte, m.id, m.auteur, m.texte, m.images, m.medias, m.cree_le as quand, m.publication_id,
      m.modifie_le is not null as modifie
    from public.messages m where m.membre = avec
    union all
    select 'publication', p.id, p.auteur, p.texte, p.images, p.medias, p.creee_le, p.id, p.modifiee_le is not null
    from public.publications p where p.prive and p.auteur = avec
    union all
    select 'commentaire', c.id, c.auteur, c.texte, '{}', c.medias, c.cree_le, c.publication_id, c.modifie_le is not null
    from public.commentaires c join public.publications p on p.id = c.publication_id
    where p.prive and p.auteur = avec
  ), derniers as (
    select * from tout order by tout.quand desc, tout.id desc limit least(nombre, 1000)
  )
  select d.sorte, d.id, d.auteur, d.texte, d.images, d.medias, d.quand, p.id, p.auteur, p.titre,
    o.titre_fr, o.titre_en, e.saison, e.numero, d.modifie, l.id is not null,
    p.id is not null and p.oeuvre_id is null and p.blocs is null and p.choix is null,
    p.id is not null and p.choix is not null
  from derniers d
  left join public.publications p on p.id = d.publication_id
  left join public.oeuvres o on o.id = p.oeuvre_id
  left join public.episodes e on e.id = p.episode_id
  left join public.lus_par(avec) l on l.sorte = d.sorte and l.id = d.id
  order by d.quand, d.id;
$function$;
revoke execute on function public.conversation(uuid, integer) from public, anon;
grant execute on function public.conversation(uuid, integer) to authenticated;

notify pgrst, 'reload schema';
commit;

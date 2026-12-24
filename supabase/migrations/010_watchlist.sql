-- 010 : la Watchlist / Reco.
-- Appliqué au projet Supabase le 23 décembre 2026.

-- Une publication de la Watchlist est une publication sans œuvre, faite de blocs
-- empilés. Elle se commente, s'enregistre et passe dans le fil comme les autres.
--
-- Les cinq sortes de blocs :
--   { "type": "texte",     "texte" }
--   { "type": "carrousel", "titres": [{ "titre_fr", "titre_en", "affiche_fr", "affiche_en",
--                                       "annee", "image", "oeuvre_id" }] }
--        oeuvre_id est vide quand l'administratrice ne veut pas de lien vers la fiche
--   { "type": "extrait",   "texte", "source" }
--   { "type": "images",    "images": [chemins dans le rangement] }
--   { "type": "video",     "lien" }

create function public.blocs_valides(blocs jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(blocs) <> 'array' then false else
    jsonb_array_length(blocs) between 1 and 50
    and char_length(blocs::text) <= 400000
    and not exists (
      select 1 from jsonb_array_elements(blocs) b
      where coalesce(b ->> 'type', '') not in ('texte', 'carrousel', 'extrait', 'images', 'video')
    )
  end;
$$;

alter table public.publications
  alter column oeuvre_id drop not null,
  add column titre text check (btrim(titre) <> '' and char_length(titre) <= 200),
  add column blocs jsonb,
  drop constraint publications_check,
  add constraint publications_forme check (
    case when blocs is null
      then oeuvre_id is not null and titre is null
        and (btrim(texte) <> '' or cardinality(images) > 0)
      else oeuvre_id is null and episode_id is null
        and texte = '' and cardinality(images) = 0
        and public.blocs_valides(blocs)
    end
  );
create index on public.publications (id desc) where blocs is not null;

grant insert (titre, blocs), update (titre, blocs) on public.publications to authenticated;

drop trigger publication_modifiee on public.publications;
create trigger publication_modifiee before update of texte, titre, blocs on public.publications
  for each row execute function public.noter_modification();

drop policy "membres : lire les publications des fiches visibles" on public.publications;
create policy "membres : lire la Watchlist et les publications des fiches visibles"
  on public.publications for select to authenticated
  using (
    case when oeuvre_id is null then (select public.est_membre())
      else exists (select 1 from public.oeuvres o where o.id = oeuvre_id) end
  );

-- Dans la Watchlist, seule l'administratrice publie.
drop policy "membres : publier" on public.publications;
create policy "membres : publier"
  on public.publications for insert to authenticated
  with check (
    auteur = (select public.mon_id())
    and exists (select 1 from public.membres m where m.id = auteur and m.pseudo is not null)
    and case when oeuvre_id is null then (select public.est_administratrice())
      else exists (select 1 from public.oeuvres o where o.id = oeuvre_id) end
    and not exists (
      select 1 from unnest(images) i
      where i not like (select public.mon_id())::text || '/%'
    )
  );

-- Le brouillon d'un article peut être bien plus long que celui d'un message.
alter table public.brouillons
  drop constraint brouillons_texte_check,
  add constraint brouillons_texte_check check (
    char_length(texte) <= case when cle like 'watchlist/%' then 400000 else 5000 end
  );

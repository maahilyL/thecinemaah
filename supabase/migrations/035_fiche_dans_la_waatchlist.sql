-- 035 : afficher une fiche dans une publication de la Waatchlist.

-- Une sorte de bloc de plus :
--   { "type": "fiche", "oeuvre_id", "episode_id", "saison", "numero",
--     "titre_fr", "titre_en", "affiche_fr", "affiche_en", "photo" }
--        episode_id est vide pour un film, une entrée libre ou toute une série.
--        Le reste sert seulement si la fiche est retirée plus tard : son titre reste, sans lien.

create or replace function public.blocs_valides(blocs jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(blocs) <> 'array' then false else
    jsonb_array_length(blocs) between 1 and 50
    and char_length(blocs::text) <= 400000
    and not exists (
      select 1 from jsonb_array_elements(blocs) b
      where coalesce(b ->> 'type', '') not in ('texte', 'carrousel', 'extrait', 'images', 'video', 'fiche')
        or (b ->> 'type' = 'fiche' and coalesce(jsonb_typeof(b -> 'oeuvre_id'), '') <> 'number')
    )
  end;
$$;

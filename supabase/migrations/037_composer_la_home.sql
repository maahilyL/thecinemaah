-- 037 : l'administratrice compose Home, comme la page d'un magazine.
-- Appliqué au projet Supabase le 30 décembre 2026.

-- Home est une suite de blocs, dans l'ordre qu'elle a choisi :
--   bienvenue   la phrase d'accueil
--   une         ce qu'elle a mis à la une (table une)
--   selection   des fiches, des épisodes ou des posts choisis un par un : « oeuvre/3 », « episode/44 », « publication/12 »
--   watchlist   ses dernières publications de la Waatchlist
--   texte       un texte d'elle
--   posts       les derniers posts
-- Ce que chacun a le droit de lire ne change pas : un bloc donne seulement des numéros.
create function public.accueil_valide(blocs jsonb) returns boolean
language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(blocs) <> 'array' then false else
    jsonb_array_length(blocs) between 1 and 50
    and char_length(blocs::text) <= 200000
    and not exists (
      select 1 from jsonb_array_elements(blocs) b
      where case
        when jsonb_typeof(b) <> 'object' then true
        when char_length(coalesce(b ->> 'titre', '')) > 200 then true
        when b ->> 'type' in ('bienvenue', 'posts') then false
        when b ->> 'type' = 'texte' then btrim(coalesce(b ->> 'texte', '')) = '' or char_length(b ->> 'texte') > 5000
        when b ->> 'type' in ('une', 'watchlist', 'selection') then
          coalesce(b ->> 'forme', '') not in ('grand', 'deux', 'carrousel', 'liste')
          or (b ->> 'type' = 'selection' and case when jsonb_typeof(b -> 'choix') is distinct from 'array' then true else
            jsonb_array_length(b -> 'choix') = 0
            or exists (select 1 from jsonb_array_elements_text(b -> 'choix') c where c is null or c !~ '^(oeuvre|episode|publication)/[0-9]+$') end)
        else true end
    )
    -- Ces blocs-là montrent toujours la même chose : un seul de chaque.
    and not exists (
      select 1 from jsonb_array_elements(blocs) b
      where b ->> 'type' in ('bienvenue', 'une', 'watchlist', 'posts')
      group by b ->> 'type' having count(*) > 1
    )
  end;
$$;

-- Rien de composé : Home reste celle de départ (voir js/accueil.js).
alter table public.reglages add column accueil jsonb check (public.accueil_valide(accueil));

create function public.composer_accueil(les_blocs jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  if les_blocs is null then raise exception 'rien à montrer' using errcode = '22004'; end if;
  update public.reglages set accueil = les_blocs where seul;
end;
$$;
revoke execute on function public.composer_accueil(jsonb), public.accueil_valide(jsonb) from public, anon;
grant execute on function public.composer_accueil(jsonb) to authenticated;

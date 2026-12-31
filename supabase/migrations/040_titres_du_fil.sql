-- 040 : les titres qu'on peut choisir dans le filtre du fil.
-- Appliqué au projet Supabase le 30 décembre 2026.

-- Seulement ceux qui ont au moins un post dans le fil de la personne, le plus récent d'abord.
-- « avec_une » : Home n'a pas de bloc « À la une », ce qui y est reste donc dans le fil.
-- La fonction lit avec les droits de la personne : ce qu'elle ne peut pas lire ne compte pas.
create function public.titres_du_fil(avec_une boolean default false)
returns setof public.oeuvres
language sql stable security invoker set search_path = ''
as $$
  select o.* from public.oeuvres o
  join (
    select p.oeuvre_id, max(p.activite_le) as derniere
    from public.publications p
    where p.oeuvre_id is not null
      and (p.place is null or p.place <> 'ailleurs')
      and (avec_une or not exists (select 1 from public.une u where u.publication_id = p.id))
      and not (p.en_attente and (select public.est_administratrice()))
    group by p.oeuvre_id
  ) f on f.oeuvre_id = o.id
  order by f.derniere desc;
$$;
revoke execute on function public.titres_du_fil(boolean) from public, anon;
grant execute on function public.titres_du_fil(boolean) to authenticated;

-- 041 : une publication de la Waatchlist sort dans le filtre du fil pour chaque titre qu'elle cite.
-- Appliqué au projet Supabase le 30 décembre 2026.

-- « titres » : les fiches citées par ses blocs (carrousel ou fiche). Rempli par la base, jamais par l'appli.
alter table public.publications add column titres bigint[] not null default '{}';

create function public.noter_titres() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.titres := case when new.blocs is null then '{}' else coalesce((
    select array_agg(distinct (x ->> 'oeuvre_id')::bigint)
    from jsonb_array_elements(new.blocs) b,
      lateral jsonb_array_elements(case when b ->> 'type' = 'carrousel' then b -> 'titres' else jsonb_build_array(b) end) x
    where jsonb_typeof(x -> 'oeuvre_id') = 'number'), '{}') end;
  return new;
end;
$$;
revoke execute on function public.noter_titres() from public, anon, authenticated;
create trigger publication_titres before insert or update of blocs on public.publications
  for each row execute function public.noter_titres();

drop function public.titres_du_fil(boolean);
-- « avec_une » : Home n'a pas de bloc « À la une », ce qui y est reste donc dans le fil.
-- « sans_waatchlist » : le fil est réglé sans la Waatchlist, sauf ce qu'elle y a mis exprès.
-- La fonction lit avec les droits de la personne : ce qu'elle ne peut pas lire ne compte pas.
create function public.titres_du_fil(avec_une boolean default false, sans_waatchlist boolean default false)
returns setof public.oeuvres
language sql stable security invoker set search_path = ''
as $$
  select o.* from public.oeuvres o
  join (
    select x.oeuvre, max(p.activite_le) as derniere
    from public.publications p, lateral unnest(p.titres || p.oeuvre_id) x (oeuvre)
    where x.oeuvre is not null
      and (p.place is null or p.place <> 'ailleurs')
      and (not sans_waatchlist or p.blocs is null or p.place in ('fil', 'une'))
      and (avec_une or not exists (select 1 from public.une u where u.publication_id = p.id))
      and not (p.en_attente and (select public.est_administratrice()))
    group by x.oeuvre
  ) f on f.oeuvre = o.id
  order by f.derniere desc;
$$;
revoke execute on function public.titres_du_fil(boolean, boolean) from public, anon;
grant execute on function public.titres_du_fil(boolean, boolean) to authenticated;

-- Celles d'avant : la même liste, sans rien changer d'autre.
update public.publications set blocs = blocs where blocs is not null;

-- 039 : en composant Home, l'administratrice choisit aussi ce qui est à la une.
-- Appliqué au projet Supabase le 30 décembre 2026.

-- « la_une » : « oeuvre/3 », « publication/12 », dans l'ordre voulu. Rien : la une ne change pas.
-- La dernière mise à la une est la première montrée : on les range donc à l'envers.
drop function public.composer_accueil(jsonb);
create function public.composer_accueil(les_blocs jsonb, la_une text[] default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  if les_blocs is null then raise exception 'rien à montrer' using errcode = '22004'; end if;
  update public.reglages set accueil = les_blocs where seul;
  if la_une is null then return; end if;
  if exists (select 1 from unnest(la_une) c where c is null or c !~ '^(oeuvre|publication)/[0-9]+$') then
    raise exception 'choix inconnu' using errcode = '22023';
  end if;
  delete from public.une where true;
  -- Ce qui a été supprimé entre-temps est laissé de côté.
  insert into public.une (oeuvre_id, publication_id)
  select o.id, p.id
  from unnest(la_une) with ordinality c (cle, rang)
  left join public.oeuvres o on c.cle = 'oeuvre/' || o.id
  left join public.publications p on c.cle = 'publication/' || p.id and not p.prive
  where o.id is not null or p.id is not null
  order by c.rang desc
  on conflict do nothing;
end;
$$;
revoke execute on function public.composer_accueil(jsonb, text[]) from public, anon;
grant execute on function public.composer_accueil(jsonb, text[]) to authenticated;

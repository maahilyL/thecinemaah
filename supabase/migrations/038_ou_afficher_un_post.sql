-- 038 : l'administratrice choisit où un de ses posts s'affiche dans Home.
-- Appliqué au projet Supabase le 30 décembre 2026.

--   fil       avec les autres, dans les derniers posts
--   une       à la une, au lieu du fil ; retiré de la une, il va dans le fil
--   ailleurs  pas dans Home : seulement sur sa fiche, ou dans la Waatchlist
-- Rien : un post d'un membre, ou d'avant cette règle. Il est dans le fil.
alter table public.publications add column place text check (place in ('fil', 'une', 'ailleurs'));
grant insert (place) on public.publications to authenticated;

create or replace function public.noter_attente() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.prive := new.prive and not public.est_administratrice();
  new.en_attente := exists (select 1 from public.oeuvres where id = new.oeuvre_id and etat = 'en_attente')
    or (new.oeuvre_id is null and new.blocs is null and not new.prive and not public.est_administratrice());
  -- Seule l'administratrice choisit.
  if not public.est_administratrice() then new.place := null; end if;
  return new;
end;
$$;

create function public.mettre_a_la_une() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.une (publication_id) values (new.id) on conflict (publication_id) do nothing;
  return null;
end;
$$;
create trigger publication_a_la_une after insert on public.publications
  for each row when (new.place = 'une') execute function public.mettre_a_la_une();

-- Mettre quelque chose à la une alors que Home n'a pas ce bloc : il y revient, tout en haut.
create function public.montrer_la_une() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.reglages set accueil = '[{"type": "une", "forme": "grand"}]'::jsonb || accueil
  where accueil is not null and jsonb_array_length(accueil) < 50
    and not accueil @> '[{"type": "une"}]'::jsonb;
  return null;
end;
$$;
create trigger une_montree after insert on public.une
  for each row execute function public.montrer_la_une();

-- Changer d'avis après avoir publié, pour ses propres posts.
create function public.placer_publication(laquelle bigint, ou text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  if ou is null then raise exception 'où ?' using errcode = '22004'; end if;
  update public.publications set place = ou where id = laquelle and auteur = public.mon_id();
  if not found then raise exception 'publication introuvable' using errcode = 'P0002'; end if;
  if ou = 'une' then
    insert into public.une (publication_id) values (laquelle) on conflict (publication_id) do nothing;
  else
    delete from public.une where publication_id = laquelle;
  end if;
end;
$$;

revoke execute on function public.placer_publication(bigint, text), public.mettre_a_la_une(), public.montrer_la_une() from public, anon, authenticated;
grant execute on function public.placer_publication(bigint, text) to authenticated;

-- 011 : les entrées libres (« Autre »), le pseudo de l'administratrice, le retrait d'un invité.
-- Appliqué au projet Supabase le 24 décembre 2026.

-- --- Les entrées libres ---
-- Un livre, une expo, un podcast… : une fiche écrite par l'administratrice, sans TMDB.
insert into public.categories (cle, nom_fr, nom_en, ordre) values ('autre', 'Autre', 'Other', 3);
update public.categories set ordre = case cle when 'series' then 1 when 'films' then 2 else ordre end;

alter table public.oeuvres
  add column genre text check (btrim(genre) <> '' and char_length(genre) <= 40), -- « Livre », « Expo »…
  add column image text; -- son image, dans le rangement « images »

-- « L'Étranger » devient « l-etranger », puis « l-etranger-2 » si c'est déjà pris.
create function public.adresse_libre(titre text) returns text
language plpgsql stable security definer set search_path = ''
as $$
declare
  debut text := btrim(left(btrim(regexp_replace(
    replace(replace(regexp_replace(lower(normalize(titre, NFD)), '[\u0300-\u036f]', '', 'g'), 'œ', 'oe'), 'æ', 'ae'),
    '[^a-z0-9]+', '-', 'g'), '-'), 80), '-');
  essai text;
  n integer := 1;
begin
  if debut = '' then debut := 'autre'; end if;
  essai := debut;
  while exists (select 1 from public.oeuvres where adresse = essai) loop
    n := n + 1;
    essai := debut || '-' || n;
  end loop;
  return essai;
end;
$$;
revoke execute on function public.adresse_libre(text) from public, anon, authenticated;

-- Le titre et la description sont écrits une fois : les mêmes en français et en anglais.
create function public.creer_fiche_libre(le_titre text, le_genre text, la_description text, l_image text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  nouvelle text;
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  if coalesce(btrim(le_titre), '') = '' or char_length(le_titre) > 200 or char_length(la_description) > 5000
    or l_image not like public.mon_id()::text || '/%' then
    raise exception 'fiche invalide' using errcode = '23514';
  end if;
  nouvelle := public.adresse_libre(le_titre);
  insert into public.oeuvres (adresse, categorie, origine, titre_fr, titre_en, genre, description_fr, description_en, image)
  values (nouvelle, 'autre', 'main', btrim(le_titre), btrim(le_titre), nullif(btrim(le_genre), ''),
    nullif(btrim(la_description), ''), nullif(btrim(la_description), ''), l_image);
  return nouvelle;
end;
$$;

-- L'adresse ne change pas, pour que les liens déjà partagés marchent toujours.
create function public.modifier_fiche_libre(fiche bigint, le_titre text, le_genre text, la_description text, l_image text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  if coalesce(btrim(le_titre), '') = '' or char_length(le_titre) > 200 or char_length(la_description) > 5000
    or l_image not like public.mon_id()::text || '/%' then
    raise exception 'fiche invalide' using errcode = '23514';
  end if;
  update public.oeuvres set
    titre_fr = btrim(le_titre), titre_en = btrim(le_titre), genre = nullif(btrim(le_genre), ''),
    description_fr = nullif(btrim(la_description), ''), description_en = nullif(btrim(la_description), ''),
    image = l_image, mise_a_jour_le = now()
  where id = fiche and origine = 'main';
  if not found then raise exception 'fiche introuvable' using errcode = 'P0002'; end if;
end;
$$;

-- --- Les pseudos ---
-- Un membre choisit le sien une seule fois ; l'administratrice change le sien quand elle veut.
-- (Elle corrige celui d'un membre en modifiant sa ligne : c'est permis depuis 001.)
create or replace function public.choisir_pseudo(nouveau text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.membres set pseudo = btrim(nouveau)
  where email = lower(auth.jwt() ->> 'email') and (pseudo is null or role = 'administratrice');
  if not found then
    raise exception 'pseudo déjà choisi';
  end if;
end;
$$;

-- --- Les invités ---
-- Retirer quelqu'un enlève son adresse de la liste ET son compte de connexion.
-- Ce qu'il a écrit reste, signé « Ancien membre ». Une administratrice ne peut pas être retirée.
create function public.retirer_membre(qui uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  adresse text;
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  delete from public.membres where id = qui and role = 'membre' returning email into adresse;
  if adresse is null then raise exception 'membre introuvable' using errcode = 'P0002'; end if;
  delete from auth.users where lower(email) = adresse;
end;
$$;

revoke execute on function public.creer_fiche_libre(text, text, text, text),
  public.modifier_fiche_libre(bigint, text, text, text, text), public.retirer_membre(uuid) from public, anon;
grant execute on function public.creer_fiche_libre(text, text, text, text),
  public.modifier_fiche_libre(bigint, text, text, text, text), public.retirer_membre(uuid) to authenticated;

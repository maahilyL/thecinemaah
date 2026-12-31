-- L'aperçu d'un lien collé dans un texte : le titre et l'image de la page.
-- La fonction « liens » va les chercher une fois, et les range ici pour tout le monde.

begin;

create table public.apercus (
  lien   text primary key check (char_length(lien) <= 2000),
  site   text,
  titre  text, -- vide : la page n'a rien voulu donner
  image  text, -- une adresse https, ou « apercus/… » dans le rangement des images
  quand  timestamptz not null default now()
);
alter table public.apercus enable row level security;
revoke all on public.apercus from public, anon, authenticated;
grant select, insert, update on public.apercus to service_role;

-- On ne peut pas lire la liste : elle contient aussi les liens des messages privés.
-- Il faut déjà connaître un lien pour avoir son aperçu. Une page qui a refusé est réessayée le lendemain.
create function public.lire_apercus(liens text[]) returns table (lien text, site text, titre text, image text)
language sql stable security definer set search_path = ''
as $$
  select a.lien, a.site, a.titre, a.image from public.apercus a
  where public.est_membre() and a.lien = any (liens[1:100])
    and (a.titre is not null or a.quand > now() - interval '1 day');
$$;
revoke execute on function public.lire_apercus(text[]) from public, anon;
grant execute on function public.lire_apercus(text[]) to authenticated;

notify pgrst, 'reload schema';
commit;

-- 002 : la langue choisie par chaque membre (français ou anglais).
-- Appliqué au projet Supabase le 23 décembre 2026.

-- Vide = la personne n'a rien choisi : l'appli suit la langue de son téléphone.
alter table public.membres
  add column langue text check (langue in ('fr', 'en'));

-- Un membre n'a pas le droit de modifier sa ligne (il pourrait changer son rôle).
-- Cette fonction lui permet de changer sa langue, et rien d'autre.
create function public.choisir_langue(nouvelle text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if nouvelle is null or nouvelle not in ('fr', 'en') then
    raise exception 'langue inconnue';
  end if;
  update public.membres
    set langue = nouvelle
    where email = lower(auth.jwt() ->> 'email');
end;
$$;

revoke execute on function public.choisir_langue(text) from public, anon;
grant execute on function public.choisir_langue(text) to authenticated;

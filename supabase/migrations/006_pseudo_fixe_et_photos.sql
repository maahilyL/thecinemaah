-- 006 : le pseudo est choisi une seule fois ; les photos des œuvres et des épisodes.
-- Appliqué au projet Supabase le 23 décembre 2026.

-- Décidé par M : un membre ne change pas de pseudo, pour qu'on sache toujours qui a écrit quoi.
-- (L'administratrice garde le droit de modifier la ligne d'un membre.)
create or replace function public.choisir_pseudo(nouveau text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.membres set pseudo = btrim(nouveau)
  where email = lower(auth.jwt() ->> 'email') and pseudo is null;
  if not found then
    raise exception 'pseudo déjà choisi';
  end if;
end;
$$;

alter table public.oeuvres  add column photo text;
alter table public.episodes add column photo text;

-- 001 : la liste des membres, qui sert aussi de liste des adresses autorisées.
-- Appliqué au projet Supabase le 17 décembre 2026.
-- Aucune adresse mail réelle dans ce fichier : le dépôt est public.
-- Les adresses sont ajoutées directement dans la base.

-- La table des membres : une ligne par adresse invitée par M.
-- Ajouter une ligne, c'est inviter quelqu'un.
create table public.membres (
  email     text primary key check (email = lower(email)),
  role      text not null default 'membre' check (role in ('administratrice', 'membre')),
  pseudo    text,
  ajoute_le timestamptz not null default now()
);

alter table public.membres enable row level security;

-- Deux petites fonctions pour les règles de sécurité :
-- « la personne connectée est-elle membre ? » et « est-elle l'administratrice ? ».
create function public.est_membre() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membres
    where email = lower(auth.jwt() ->> 'email')
  );
$$;

create function public.est_administratrice() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.membres
    where email = lower(auth.jwt() ->> 'email') and role = 'administratrice'
  );
$$;

revoke execute on function public.est_membre() from public, anon;
revoke execute on function public.est_administratrice() from public, anon;
grant execute on function public.est_membre() to authenticated;
grant execute on function public.est_administratrice() to authenticated;

-- Règles de sécurité de la table :
-- chaque membre voit sa propre ligne ; l'administratrice voit et gère toutes les lignes.
-- Supabase donne par défaut des droits techniques aux visiteurs : on les retire.
revoke all on public.membres from anon, authenticated;
grant select, insert, update, delete on public.membres to authenticated;

create policy "membre : voir sa ligne, administratrice : tout voir"
  on public.membres for select to authenticated
  using (email = lower(auth.jwt() ->> 'email') or public.est_administratrice());

create policy "administratrice : inviter"
  on public.membres for insert to authenticated
  with check (public.est_administratrice());

create policy "administratrice : modifier"
  on public.membres for update to authenticated
  using (public.est_administratrice())
  with check (public.est_administratrice());

create policy "administratrice : retirer"
  on public.membres for delete to authenticated
  using (public.est_administratrice());

-- Le contrôle des invitations : Supabase appelle cette fonction juste avant
-- de créer un nouveau compte. Si l'adresse n'est pas dans la table, la création est refusée.
create function public.verifier_invitation(event jsonb) returns jsonb
language plpgsql
as $$
begin
  if exists (
    select 1 from public.membres
    where email = lower(event -> 'user' ->> 'email')
  ) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object(
    'error', jsonb_build_object(
      'http_code', 403,
      'message', 'Cette adresse n''est pas invitée.'
    )
  );
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.verifier_invitation(jsonb) to supabase_auth_admin;
revoke execute on function public.verifier_invitation(jsonb) from authenticated, anon, public;
grant select on public.membres to supabase_auth_admin;

create policy "service de connexion : lire la liste"
  on public.membres for select to supabase_auth_admin
  using (true);

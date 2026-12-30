-- 034 : les liens d'invitation. L'administratrice crée un lien et l'envoie elle-même ; la personne
-- l'ouvre, tape sa propre adresse, et cette adresse s'ajoute à la liste des membres.
-- Un lien ne fait entrer qu'une personne. Tant qu'elle ne s'est jamais connectée, elle peut rouvrir
-- son lien pour corriger une adresse mal tapée ; après sa première connexion, il ne sert plus.
-- Appliqué au projet Supabase le 30 décembre 2026.

create table public.invitations (
  id           bigint generated always as identity primary key,
  jeton        text not null unique default replace(gen_random_uuid()::text, '-', ''), -- la fin du lien, impossible à deviner
  creee_le     timestamptz not null default now(),
  utilisee_le  timestamptz,
  membre       uuid references public.membres (id) on delete set null
);
create index on public.invitations (membre);

alter table public.invitations enable row level security;
revoke all on public.invitations from anon, authenticated;
grant select, delete on public.invitations to authenticated;
create policy "administratrice : voir les liens"
  on public.invitations for select to authenticated using ((select public.est_administratrice()));
create policy "administratrice : supprimer un lien"
  on public.invitations for delete to authenticated using ((select public.est_administratrice()));

create function public.creer_invitation() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  nouveau text;
begin
  if not public.est_administratrice() then raise exception 'interdit' using errcode = '42501'; end if;
  insert into public.invitations default values returning jeton into nouveau;
  return nouveau;
end;
$$;

-- Ce lien peut-il encore servir ? Pas encore utilisé, ou utilisé par quelqu'un qui ne s'est jamais connecté.
create function public.invitation_valable(le_jeton text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.invitations i left join public.membres m on m.id = i.membre
    where i.jeton = le_jeton and (i.utilisee_le is null or (m.id is not null and not exists (
      select 1 from auth.users u where lower(u.email) = m.email and u.last_sign_in_at is not null)))
  );
$$;

-- Répond true si l'adresse est sur la liste, false si le lien ne peut plus servir.
create function public.accepter_invitation(le_jeton text, l_adresse text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  invitation public.invitations;
  adresse text := lower(btrim(l_adresse));
  ancienne text;
  arrivee uuid;
begin
  if adresse is null or char_length(adresse) > 254 or adresse !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'adresse invalide' using errcode = '23514';
  end if;
  -- « for update » : deux personnes ne peuvent pas prendre le même lien au même moment.
  select * into invitation from public.invitations where jeton = le_jeton for update;
  if not found or not public.invitation_valable(le_jeton) then return false; end if;
  -- Déjà sur la liste : elle peut entrer, et le lien n'est pas dépensé.
  if exists (select 1 from public.membres where email = adresse) then return true; end if;

  if invitation.membre is not null then
    select email into ancienne from public.membres where id = invitation.membre;
    update public.membres set email = adresse where id = invitation.membre;
    delete from auth.users where lower(email) = ancienne and last_sign_in_at is null;
  else
    insert into public.membres (email) values (adresse) returning id into arrivee;
    update public.invitations set utilisee_le = now(), membre = arrivee where id = invitation.id;
  end if;
  return true;
end;
$$;

revoke execute on function public.creer_invitation(), public.invitation_valable(text),
  public.accepter_invitation(text, text) from public, anon, authenticated;
grant execute on function public.creer_invitation() to authenticated;
-- Ces deux-là servent avant la connexion.
grant execute on function public.invitation_valable(text), public.accepter_invitation(text, text) to anon, authenticated;

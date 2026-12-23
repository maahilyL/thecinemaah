-- 008 : les téléphones qui ont accepté les notifications.
-- Appliqué au projet Supabase le 23 décembre 2026.

create table public.abonnements (
  -- L'adresse donnée par Apple, Google, Mozilla ou Microsoft pour joindre ce téléphone.
  -- On n'accepte que ces services, pour que la fonction d'envoi n'écrive jamais ailleurs.
  endpoint  text primary key check (
    char_length(endpoint) < 2000
    and endpoint ~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)/'
  ),
  membre    uuid not null references public.membres (id) on delete cascade,
  p256dh    text not null check (char_length(p256dh) between 80 and 100),
  auth      text not null check (char_length(auth) between 16 and 40),
  cree_le   timestamptz not null default now()
);
create index on public.abonnements (membre);

alter table public.abonnements enable row level security;
revoke all on public.abonnements from anon, authenticated;
grant select, delete on public.abonnements to authenticated;

create policy "abonnements : voir les siens"
  on public.abonnements for select to authenticated using (membre = (select public.mon_id()));
create policy "abonnements : retirer les siens"
  on public.abonnements for delete to authenticated using (membre = (select public.mon_id()));

-- Un téléphone n'appartient qu'à une personne : la dernière qui s'y est abonnée.
create function public.abonner(adresse text, cle text, secret text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if public.mon_id() is null then raise exception 'réservé aux membres'; end if;
  insert into public.abonnements (endpoint, membre, p256dh, auth)
  values (adresse, public.mon_id(), cle, secret)
  on conflict (endpoint) do update
    set membre = excluded.membre, p256dh = excluded.p256dh, auth = excluded.auth;
end;
$$;
revoke execute on function public.abonner(text, text, text) from public, anon;
grant execute on function public.abonner(text, text, text) to authenticated;

-- Ce dont la fonction d'envoi « notifier » a besoin, côté serveur.
grant select, delete on public.abonnements to service_role;
grant select on public.favoris, public.publications, public.commentaires to service_role;
grant select (id, role, pseudo, langue) on public.membres to service_role;

-- 003 : les rubriques, les fiches d'œuvres et les épisodes.
-- Appliqué au projet Supabase le 23 décembre 2026.

-- Les rubriques (Films, Séries, plus tard Livres et celles que M ajoutera).
create table public.categories (
  cle    text primary key check (cle ~ '^[a-z0-9-]+$'),
  nom_fr text not null,
  nom_en text not null,
  ordre  integer not null default 0
);

insert into public.categories (cle, nom_fr, nom_en, ordre) values
  ('films',  'Films',  'Films',  1),
  ('series', 'Séries', 'Series', 2);

-- Une ligne par œuvre. « adresse » sert à l'adresse de l'écran : the-bear.
create table public.oeuvres (
  id              bigint generated always as identity primary key,
  adresse         text not null unique check (adresse ~ '^[a-z0-9-]+$'),
  categorie       text not null references public.categories (cle),
  origine         text not null default 'tmdb' check (origine in ('tmdb', 'main')),
  tmdb_id         integer,
  titre_fr        text not null,
  titre_en        text not null,
  titre_original  text,
  description_fr  text,
  description_en  text,
  affiche_fr      text,
  affiche_en      text,
  date_sortie     date,
  statut          text,
  etat            text not null default 'validee' check (etat in ('en_attente', 'validee')),
  creee_le        timestamptz not null default now(),
  mise_a_jour_le  timestamptz not null default now(),
  unique (categorie, tmdb_id),
  check (origine = 'main' or tmdb_id is not null)
);

create table public.episodes (
  id              bigint generated always as identity primary key,
  oeuvre_id       bigint not null references public.oeuvres (id) on delete cascade,
  saison          integer not null,
  numero          integer not null,
  titre_fr        text,
  titre_en        text,
  date_diffusion  date,
  unique (oeuvre_id, saison, numero)
);

alter table public.categories enable row level security;
alter table public.oeuvres    enable row level security;
alter table public.episodes   enable row level security;

revoke all on public.categories, public.oeuvres, public.episodes from anon, authenticated;
grant select on public.categories, public.episodes to authenticated;
grant select, delete on public.oeuvres to authenticated;

-- Les fiches sont écrites uniquement par la fonction « tmdb », côté serveur.
grant select on public.categories to service_role;
grant select, insert, update on public.oeuvres, public.episodes to service_role;

create policy "membres : voir les rubriques"
  on public.categories for select to authenticated
  using ((select public.est_membre()));

create policy "membres : voir les fiches validées, administratrice : toutes"
  on public.oeuvres for select to authenticated
  using (
    (etat = 'validee' and (select public.est_membre()))
    or (select public.est_administratrice())
  );

create policy "administratrice : retirer une fiche"
  on public.oeuvres for delete to authenticated
  using ((select public.est_administratrice()));

-- Un épisode est visible si la fiche de sa série l'est.
create policy "membres : voir les épisodes des fiches visibles"
  on public.episodes for select to authenticated
  using (exists (select 1 from public.oeuvres o where o.id = oeuvre_id));

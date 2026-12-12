-- Esquema del Fondo 111. Todos los datos financieros viven aquí, protegidos con RLS.
create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated;

create table public.miembros (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  nombre text,
  rol text not null default 'lector' check (rol in ('admin','editor','lector')),
  creado_en timestamptz not null default now()
);

create or replace function privado.es_miembro() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros where user_id = (select auth.uid()))
$$;
create or replace function privado.puede_editar() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros where user_id = (select auth.uid()) and rol in ('admin','editor'))
$$;
create or replace function privado.es_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.miembros where user_id = (select auth.uid()) and rol = 'admin')
$$;

create table public.configuracion (
  id int primary key default 1 check (id = 1),
  corte date not null, fuente text not null, mes_inicio text not null, n_meses int not null, carpeta_raiz text
);
create table public.centros (
  id text primary key, nombre text not null, nivel text not null,
  region text, empresa text, sector text, etapa text, responsable text, tesis text,
  activos numeric not null default 0, pasivos numeric not null default 0, posicion_neta numeric not null default 0,
  cobertura numeric, semaforo text, flujo_12m numeric default 0, rol text, orden int not null default 0, carpeta text
);
-- escenario: 'proyectado' (Matriz) o 'real' (cierres mensuales)
create table public.flujos (
  centro_id text not null references public.centros(id) on delete cascade,
  periodo date not null,
  escenario text not null check (escenario in ('proyectado','real')),
  concepto text not null,
  valor numeric not null default 0,
  actualizado_en timestamptz not null default now(),
  primary key (centro_id, periodo, escenario, concepto)
);
create table public.lineas_ingreso (
  centro_id text not null references public.centros(id) on delete cascade,
  concepto text not null, periodo date not null, valor numeric not null default 0,
  primary key (centro_id, concepto, periodo)
);
create table public.balance (
  centro_id text not null references public.centros(id) on delete cascade,
  concepto text not null, valor numeric not null, orden int not null default 0,
  primary key (centro_id, concepto)
);
create table public.deudas (
  pk bigint generated always as identity primary key,
  id text, centro_id text not null references public.centros(id) on delete cascade,
  tipo text, acreedor text not null, monto numeric not null, saldo numeric not null,
  tasa_mensual numeric, fecha_inicio date, plazo int, notas text
);
create index on public.deudas (centro_id);
-- Mapa del fondo: nodos y relaciones
create table public.entidades (
  id text primary key, nombre text not null,
  tipo text not null check (tipo in ('fondo','vehiculo','socio','tercero','proyecto','acreedor','contraparte')),
  col int not null, "row" int not null, nota text,
  centro text references public.centros(id) on delete set null, monto numeric
);
create table public.relaciones (
  pk bigint generated always as identity primary key,
  origen text not null references public.entidades(id) on delete cascade,
  destino text not null references public.entidades(id) on delete cascade,
  tipo text not null check (tipo in ('propiedad','gestion','deuda','especie','caja','aporte','prestamo')),
  monto numeric, descripcion text, estado text default 'confirmado'
);
create index on public.relaciones (origen);
create index on public.relaciones (destino);

do $$
declare t text;
begin
  foreach t in array array['configuracion','centros','flujos','lineas_ingreso','balance','deudas','entidades','relaciones'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "miembros leen" on public.%I for select to authenticated using ((select privado.es_miembro()))', t);
    execute format('create policy "editores insertan" on public.%I for insert to authenticated with check ((select privado.puede_editar()))', t);
    execute format('create policy "editores actualizan" on public.%I for update to authenticated using ((select privado.puede_editar())) with check ((select privado.puede_editar()))', t);
    execute format('create policy "editores borran" on public.%I for delete to authenticated using ((select privado.puede_editar()))', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

alter table public.miembros enable row level security;
create policy "cada uno ve su fila o admin ve todas" on public.miembros for select to authenticated using (user_id = (select auth.uid()) or (select privado.es_admin()));
create policy "admin gestiona miembros" on public.miembros for all to authenticated using ((select privado.es_admin())) with check ((select privado.es_admin()));
revoke all on public.miembros from anon;

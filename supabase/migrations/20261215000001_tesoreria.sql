-- Tesorería: empresas, cuentas, saldos semanales, programación de pagos y aprobaciones.
-- Los datos (empresas, cuentas, aprobadores y pagos) se cargan en Supabase, no en el repositorio.

create table public.empresas (
  id text primary key,
  nombre text not null,
  sigla text not null,
  orden int not null default 0
);
create table public.cuentas (
  id text primary key,
  empresa_id text not null references public.empresas(id) on delete cascade,
  banco text not null,
  numero text,
  activa boolean not null default true,
  principal boolean not null default false,
  orden int not null default 0
);
create table public.aprobadores (
  empresa_id text not null references public.empresas(id) on delete cascade,
  email text not null,
  nombre text,
  primary key (empresa_id, email)
);
-- Saldo real de cada cuenta al inicio de una semana (lunes)
create table public.saldos (
  cuenta_id text not null references public.cuentas(id) on delete cascade,
  semana date not null check (extract(isodow from semana) = 1),
  saldo numeric not null,
  nota text,
  registrado_por text default (auth.jwt() ->> 'email'),
  registrado_en timestamptz not null default now(),
  primary key (cuenta_id, semana)
);
create table public.recurrentes (
  id bigint generated always as identity primary key,
  empresa_id text not null references public.empresas(id),
  cuenta_id text references public.cuentas(id),
  tipo text not null default 'egreso' check (tipo in ('egreso','ingreso')),
  detalle text not null,
  centro_costo text,
  concepto text,
  valor numeric not null,
  frecuencia text not null check (frecuencia in ('semanal','mensual')),
  dia int not null, -- semanal: 1=lunes..7=domingo; mensual: día del mes
  desde date not null default current_date,
  hasta date,
  activo boolean not null default true
);
create table public.movimientos (
  id bigint generated always as identity primary key,
  empresa_id text not null references public.empresas(id),
  cuenta_id text references public.cuentas(id),
  tipo text not null default 'egreso' check (tipo in ('egreso','ingreso')),
  fecha date not null,
  detalle text not null,
  centro_costo text,
  concepto text,
  valor numeric not null check (valor >= 0),
  estado text not null default 'pendiente' check (estado in ('pendiente','aprobado','pagado','aplazado','rechazado')),
  observacion text,
  origen text not null default 'manual',
  recurrente_id bigint references public.recurrentes(id) on delete set null,
  decidido_por text,
  decidido_en timestamptz,
  pagado_en date,
  creado_por text default (auth.jwt() ->> 'email'),
  creado_en timestamptz not null default now(),
  unique (recurrente_id, fecha)
);
create index on public.movimientos (fecha);
create index on public.movimientos (empresa_id, estado);
-- Lo ejecutado según el archivo diario (se cruza con movimientos)
create table public.ejecutados (
  id bigint generated always as identity primary key,
  cuenta_id text not null references public.cuentas(id),
  fecha date not null,
  descripcion text,
  valor numeric not null, -- negativo = salida, positivo = entrada
  referencia text,
  movimiento_id bigint references public.movimientos(id) on delete set null,
  cargado_en timestamptz not null default now()
);
create index on public.ejecutados (cuenta_id, fecha);

create or replace function privado.es_aprobador(p_empresa text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.aprobadores a where a.empresa_id = p_empresa and lower(a.email) = lower(auth.jwt() ->> 'email'))
$$;

-- Solo el aprobador de la empresa puede aprobar o rechazar; un cambio de valor, fecha o cuenta en un pago aprobado lo devuelve a pendiente
create or replace function privado.control_aprobacion() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.estado = 'aprobado' and old.estado = 'aprobado'
     and (new.valor is distinct from old.valor or new.fecha is distinct from old.fecha or new.cuenta_id is distinct from old.cuenta_id or new.empresa_id is distinct from old.empresa_id)
     and not privado.es_aprobador(new.empresa_id) then
    new.estado := 'pendiente'; new.decidido_por := null; new.decidido_en := null;
  end if;
  if new.estado in ('aprobado','rechazado') and (tg_op = 'INSERT' or old.estado is distinct from new.estado) then
    if auth.uid() is not null and not privado.es_aprobador(new.empresa_id) then
      raise exception 'Solo el aprobador de esta empresa puede aprobar o rechazar pagos';
    end if;
    new.decidido_por := coalesce(auth.jwt() ->> 'email', new.decidido_por);
    new.decidido_en := now();
  end if;
  if new.estado = 'pagado' and new.pagado_en is null then new.pagado_en := current_date; end if;
  return new;
end $$;
create trigger control_aprobacion before insert or update on public.movimientos for each row execute function privado.control_aprobacion();

-- Genera las ocurrencias de los pagos recurrentes hasta una fecha (no duplica)
create or replace function public.generar_recurrentes(p_hasta date) returns int
language plpgsql security invoker set search_path = '' as $$
declare r public.recurrentes; d date; n int := 0; k int;
begin
  for r in select * from public.recurrentes where activo loop
    d := greatest(r.desde, date_trunc('week', current_date)::date - 28);
    while d <= least(p_hasta, coalesce(r.hasta, p_hasta)) loop
      if (r.frecuencia = 'semanal' and extract(isodow from d) = r.dia)
         or (r.frecuencia = 'mensual' and extract(day from d) = least(r.dia, extract(day from (date_trunc('month', d) + interval '1 month - 1 day'))::int)) then
        insert into public.movimientos (empresa_id, cuenta_id, tipo, fecha, detalle, centro_costo, concepto, valor, origen, recurrente_id)
        values (r.empresa_id, r.cuenta_id, r.tipo, d, r.detalle, r.centro_costo, r.concepto, r.valor, 'recurrente', r.id)
        on conflict (recurrente_id, fecha) do nothing;
        get diagnostics k = row_count; n := n + k;
      end if;
      d := d + 1;
    end loop;
  end loop;
  return n;
end $$;
revoke execute on function public.generar_recurrentes(date) from public, anon;
grant execute on function public.generar_recurrentes(date) to authenticated;

do $$
declare t text;
begin
  foreach t in array array['empresas','cuentas','aprobadores','saldos','recurrentes','movimientos','ejecutados'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "miembros leen" on public.%I for select to authenticated using ((select privado.es_miembro()))', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
  foreach t in array array['saldos','recurrentes','movimientos','ejecutados'] loop
    execute format('create policy "editores insertan" on public.%I for insert to authenticated with check ((select privado.puede_editar()))', t);
    execute format('create policy "editores actualizan" on public.%I for update to authenticated using ((select privado.puede_editar())) with check ((select privado.puede_editar()))', t);
    execute format('create policy "editores borran" on public.%I for delete to authenticated using ((select privado.puede_editar()))', t);
  end loop;
  foreach t in array array['empresas','cuentas','aprobadores'] loop
    execute format('create policy "admin gestiona" on public.%I for all to authenticated using ((select privado.es_admin())) with check ((select privado.es_admin()))', t);
  end loop;
end $$;
-- Los aprobadores también pueden cambiar el estado de los pagos de su empresa aunque no sean editores
create policy "aprobadores deciden" on public.movimientos for update to authenticated
  using ((select privado.es_aprobador(empresa_id))) with check ((select privado.es_aprobador(empresa_id)));

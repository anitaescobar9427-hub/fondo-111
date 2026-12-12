-- Solo entran correos invitados: al crear el usuario en Auth, se vuelve miembro con el rol de su invitación.
create table public.invitaciones (
  email text primary key, nombre text,
  rol text not null default 'lector' check (rol in ('admin','editor','lector')),
  creado_en timestamptz not null default now()
);
alter table public.invitaciones enable row level security;
create policy "admin gestiona invitaciones" on public.invitaciones for all to authenticated using ((select privado.es_admin())) with check ((select privado.es_admin()));
revoke all on public.invitaciones from anon;

create or replace function privado.alta_miembro_invitado() returns trigger
language plpgsql security definer set search_path = '' as $$
declare inv public.invitaciones;
begin
  select * into inv from public.invitaciones where lower(email) = lower(new.email);
  if found then
    insert into public.miembros (user_id, email, nombre, rol) values (new.id, new.email, inv.nombre, inv.rol)
    on conflict (user_id) do update set rol = excluded.rol;
  end if;
  return new;
end $$;
revoke execute on function privado.alta_miembro_invitado() from public, anon, authenticated;
create trigger al_crear_usuario after insert on auth.users for each row execute function privado.alta_miembro_invitado();
-- Las invitaciones (correos) se cargan aparte, no se guardan en el repositorio.

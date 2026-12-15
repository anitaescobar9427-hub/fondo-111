-- Lo ejecutado (archivo diario de pagos de cada empresa) y su cruce con lo programado.
alter table public.empresas add column activa boolean not null default true;
alter table public.cuentas add column alias text[] not null default '{}'; -- cómo aparece el banco en el archivo de ejecutado
alter table public.ejecutados alter column cuenta_id drop not null;
alter table public.ejecutados
  add column empresa_id text references public.empresas(id),
  add column centro_costo text,
  add column concepto text,
  add column banco_texto text,
  add column nota text,
  add column origen text;
create index on public.ejecutados (empresa_id, fecha);
create index on public.ejecutados (movimiento_id);

-- Cruza lo ejecutado con los pagos programados abiertos: misma empresa y tipo, mismo valor (±1 peso),
-- fecha entre 30 días antes y 45 días después del vencimiento. El pago queda "pagado" y enlazado.
create or replace function public.conciliar_ejecutados() returns int
language plpgsql security invoker set search_path = '' as $$
declare e record; mid bigint; n int := 0;
begin
  for e in select x.* from public.ejecutados x where x.movimiento_id is null and x.empresa_id is not null order by x.fecha, x.id loop
    select m.id into mid from public.movimientos m
     where m.empresa_id = e.empresa_id
       and m.estado in ('pendiente','aprobado','aplazado')
       and m.tipo = case when e.valor < 0 then 'egreso' else 'ingreso' end
       and abs(m.valor - abs(e.valor)) < 1
       and e.fecha between m.fecha - 30 and m.fecha + 45
       and not exists (select 1 from public.ejecutados y where y.movimiento_id = m.id)
     order by abs(e.fecha - m.fecha), m.id limit 1;
    if mid is not null then
      update public.ejecutados set movimiento_id = mid where id = e.id;
      update public.movimientos set estado = 'pagado', pagado_en = e.fecha,
        cuenta_id = coalesce(e.cuenta_id, cuenta_id),
        observacion = concat_ws(' · ', observacion, 'Conciliado con lo ejecutado del ' || to_char(e.fecha, 'DD/MM/YYYY'))
       where id = mid;
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.conciliar_ejecutados() from public, anon;
grant execute on function public.conciliar_ejecutados() to authenticated;

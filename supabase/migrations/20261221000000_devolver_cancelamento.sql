-- Devolução automática quando uma reserva paga é cancelada.
-- Regra (escolha do Valente, 15/12/2026):
--   * o profissional cancelou            -> devolve tudo
--   * o cliente cancelou com antecedência -> devolve tudo (antecedência = prazo de remarcação do profissional, rem_horas)
--   * o cliente cancelou depois disso     -> o valor fica com o profissional
-- O banco só marca "devolver"; quem devolve de fato é o site (/api/mp/devolver), pelo Mercado Pago do profissional.

alter table public.reservas add column if not exists devolver boolean not null default false;
alter table public.reservas add column if not exists devolvido_em timestamptz;

create or replace function public._marcar_devolucao() returns trigger
language plpgsql security definer set search_path = public as $$
declare horas int;
begin
  if new.status = 'cancelada' and old.status is distinct from 'cancelada' and coalesce(new.pago, 0) > 0 then
    if new.cancelado_por = 'fornecedor' then
      new.devolver := true;
    else
      select rem_horas into horas from public.fornecedores where id = new.fornecedor_id;
      new.devolver := (new.data + new.hora::time) - public._agora_br() >= make_interval(hours => coalesce(horas, 24));
    end if;
  end if;
  return new;
end $$;

drop trigger if exists reservas_marcar_devolucao on public.reservas;
create trigger reservas_marcar_devolucao before update of status on public.reservas
  for each row execute function public._marcar_devolucao();

-- 15/12/2026: quando o profissional cobra sinal, o cliente escolhe na hora de pagar: só o sinal ou o valor todo.
-- Muda o valor a pagar (exigido) do agendamento ainda não pago. O Pix/cartão é gerado de novo com o valor novo.
create or replace function public.escolher_pagamento(p_reserva uuid, p_integral boolean)
returns public.reservas
language plpgsql security definer set search_path = public as $$
declare r public.reservas; f public.fornecedores; sinal numeric;
begin
  select * into r from public.reservas where id = p_reserva for update;
  if r.id is null or r.cliente_id is distinct from auth.uid() then raise exception 'Agendamento não encontrado.'; end if;
  if r.status <> 'pendente' or r.pago > 0 then raise exception 'Este agendamento não está aguardando pagamento.'; end if;
  if r.exigido <= 0 then raise exception 'Este agendamento não tem pagamento antecipado.'; end if;
  select * into f from public.fornecedores where id = r.fornecedor_id;
  sinal := public._exigido(f, r.preco);
  update public.reservas set exigido = case when p_integral then r.preco else least(r.preco, sinal) end
   where id = r.id returning * into r;
  return r;
end $$;
revoke all on function public.escolher_pagamento(uuid, boolean) from public, anon;
grant execute on function public.escolher_pagamento(uuid, boolean) to authenticated;

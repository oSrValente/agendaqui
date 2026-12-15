-- O profissional pode repassar as taxas (Mercado Pago + AgendAqui) ao cliente (15/12/2026).
-- O site soma as taxas ao valor cobrado online; o profissional recebe o valor cheio do serviço.
alter table public.fornecedores add column if not exists repassa_taxas boolean not null default false;
grant select (repassa_taxas) on public.fornecedores to anon;

-- taxas do Mercado Pago usadas na conta (em %): Pix e cartão de crédito (recebimento na hora)
insert into public.config (chave, valor) values ('taxa_mp_pix', '0.99'), ('taxa_mp_cartao', '4.98')
on conflict (chave) do nothing;

-- pix_pago: o que conta como "pago" é o valor do serviço, sem as taxas repassadas
create or replace function public.pix_pago(p_cobranca text) returns text
language plpgsql security definer set search_path = public as $$
declare c public.cobrancas; r public.reservas; f public.fornecedores; v numeric;
begin
  select * into c from public.cobrancas where id = p_cobranca for update;
  if c.id is null then raise exception 'Cobrança não encontrada.'; end if;
  if c.status = 'paga' then return 'ja'; end if;
  if c.status = 'devolvida' then return 'ja'; end if;
  select * into r from public.reservas where id = c.reserva_id;
  perform pg_advisory_xact_lock(hashtextextended(r.fornecedor_id::text, 0));
  perform public._expirar();
  select * into r from public.reservas where id = c.reserva_id;
  select * into f from public.fornecedores where id = r.fornecedor_id;
  v := least(c.valor, greatest(r.exigido - r.pago, 0));

  if r.status = 'pendente' then
    update public.reservas set status = 'ativa', pago = least(preco, pago + v) where id = r.id;
  elsif r.status = 'expirada' and public._validar_horario(f, r.data, r.hora, r.duracao, r.id) is null then
    -- pagou depois do prazo, mas o horário ainda está livre: confirma mesmo assim
    update public.reservas set status = 'ativa', pago = least(preco, pago + v), expira_em = null where id = r.id;
  elsif r.status = 'ativa' and r.pago < r.exigido then
    update public.reservas set pago = least(preco, pago + v) where id = r.id;
  else
    update public.cobrancas set status = 'devolvida', pago_em = now() where id = c.id;
    return 'devolver';
  end if;
  update public.cobrancas set status = 'paga', pago_em = now() where id = c.id;
  return 'ok';
end $$;
revoke execute on function public.pix_pago(text) from public, anon, authenticated;
grant execute on function public.pix_pago(text) to service_role;

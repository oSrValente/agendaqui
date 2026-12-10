-- Pagamentos pausados (05/12/2026, CNPJ em regularização).
-- Interruptor único no banco: config 'pagamentos_ativos'. Desligado, nenhum agendamento
-- exige pagamento antecipado, então todos são confirmados na hora (o "a combinar" continua igual).
-- As regras de cada profissional (pag_modo, pag_percentual, pix) ficam guardadas.
-- Para religar: update public.config set valor = 'true' where chave = 'pagamentos_ativos';
-- (e PAGAMENTOS_ATIVOS = true em src/config/pagamentos.ts)

insert into public.config (chave, valor) values ('pagamentos_ativos', 'false'::jsonb)
on conflict (chave) do update set valor = excluded.valor;

create or replace function public._exigido(f public.fornecedores, preco numeric) returns numeric
language sql stable as $$
  select case when not coalesce((select (valor::text)::boolean from public.config where chave = 'pagamentos_ativos'), true) then 0
              when f.pag_modo = 'integral' then preco
              when f.pag_modo = 'parcial' then round(preco * f.pag_percentual / 100.0, 2)
              else 0 end
$$;

-- 15/12/2026: a busca sem conta pedia fornecedores.recebe_pix e o banco recusava (a coluna não estava liberada
-- para quem não entrou), então nenhum profissional aparecia. "Recebe on-line" não é dado sensível.
grant select (recebe_pix) on public.fornecedores to anon;

# AgendAqui

Site de agendamento que liga clientes a profissionais (salões, clínicas, aulas, pet, fotografia…).

- **Next.js 15** (App Router, TypeScript) — telas
- **Supabase** (região São Paulo) — login, banco Postgres com regras de acesso (RLS) e fotos (Storage)
- **Vercel** — hospedagem

## Trocar o nome do app

Mude `src/config/marca.ts` ou defina a variável `NEXT_PUBLIC_APP_NOME` na Vercel (ex.: `Marcaí`).
O logotipo divide o nome em duas partes automaticamente.

## O que já funciona (etapa 1)

- Busca por estado e cidade (5.571 municípios do IBGE), tipo de serviço, dia e período
- Página pública do profissional (`/f/nome-do-negocio`) com capa, foto, portfólio por categoria, serviços em barras, calendário e WhatsApp / Como chegar
- Conta por e-mail e senha, com e-mail, telefone e CPF únicos; recuperação de senha
- Agenda do cliente com calendário semanal que abre o mês e pode ser arrastado
- Painel do profissional: Agenda, Clientes, Serviços e preços, Dias e horários (pausa e dias bloqueados), Regras e pagamento (sinal ou integral, prazo de 30 min, remarcação com prazo), Fotos e portfólio, Perfil
- Reserva para cliente sem cadastro (passa a aparecer para a pessoa se ela criar conta com o mesmo telefone)
- Tema claro/escuro/automático salvo no perfil; o profissional alterna entre “usar como cliente” e “usar como profissional”
- As regras de horário são conferidas no banco (função `criar_reserva`), então dois clientes não conseguem pegar o mesmo horário

## Preparado para a etapa 2 (ainda não ligado)

| Integração | Onde entra |
|---|---|
| Login com Google / Apple | Configurar o provedor no Supabase (Authentication → Providers) e pôr `NEXT_PUBLIC_LOGIN_GOOGLE=1` / `NEXT_PUBLIC_LOGIN_APPLE=1`. A tela de completar cadastro já existe (`/entrar?completar=1`, função `completar_cadastro`). |
| Pix | Hoje o pagamento é simulado (`config.pagamento_simulado = true`). Gerar a cobrança em `src/components/ModalPagar.tsx` e confirmar por um webhook que muda a reserva para `ativa`. Depois, desligar `pagamento_simulado`. |
| Google Agenda / Google Empresas | Cartões “Em breve” em `src/components/ui.tsx`; tabela `integracoes` e colunas `gcal_cliente` / `gcal_fornecedor` já existem. |
| SMS para confirmar telefone | Supabase Auth → Phone. |

## Rodar no computador

```bash
npm install
npx supabase start          # precisa do Docker
npx supabase db reset       # cria as tabelas e os dados de exemplo (senha 123456)
cp .env.example .env.local  # use a URL e a anon key que o comando acima mostrou
npm run dev
```

Contas de exemplo: `maria@exemplo.com` (cliente) e `ana@studioanalima.com` (profissional), senha `123456`.

## Publicar

1. **Supabase**: crie um projeto na região *South America (São Paulo)* e rode o conteúdo de
   `supabase/migrations/20261201000000_inicial.sql` no SQL Editor (ou `npx supabase db push`).
   Em Authentication → URL Configuration, coloque o endereço do site em *Site URL* e
   `https://SEU-SITE/auth/callback` em *Redirect URLs*.
2. **Vercel**: importe este repositório e preencha `NEXT_PUBLIC_SUPABASE_URL` e
   `NEXT_PUBLIC_SUPABASE_ANON_KEY` (Supabase → Project Settings → API).

Os dados de exemplo (`supabase/seed.sql`) são só para testes; não rode no site de verdade.

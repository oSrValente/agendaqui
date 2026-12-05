# AgendAqui

Site de agendamento que liga clientes a profissionais. Next.js 15 + Supabase (São Paulo) + Vercel. Escreva em português.

## Pastas

- `src/app/` — páginas e rotas: `/` busca, `/agenda`, `/painel`, `/perfil`, `/entrar`, `/f/[slug]` (página do profissional), `/privacidade`, `/termos`, `api/google/*` (Google Agenda)
- `src/components/` — telas e modais (`App.tsx`, `ModalAgendar`, `ModalPagar`, `painel/Abas.tsx`…)
- `src/lib/` — regras, datas, tipos, acesso a dados; `src/lib/supabase/` cria o cliente do Supabase (navegador e servidor)
- `src/config/marca.ts` — nome do app (ou env `NEXT_PUBLIC_APP_NOME`)
- `supabase/migrations/` — mudanças no banco, uma por assunto com data no nome; `supabase/seed.sql` só para teste local
- `public/cidades.json` — municípios do IBGE; `scripts/gerar_seed.py` gera o seed

## Comandos

- `npm run dev` — roda no computador (copie `.env.example` para `.env.local`)
- `npm run build` — build de produção; `npm run lint` — checa os tipos (`tsc --noEmit`)
- `npm run db:local` / `npm run db:reset` — banco local com Docker e dados de exemplo (senha 123456)
- Deploy: push na `main` publica sozinho na Vercel (agendaqui.me). Migrações vão para o banco real pelo SQL Editor ou MCP, não rode `db push` sem `migration repair` antes

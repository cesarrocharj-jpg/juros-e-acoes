# CLAUDE.md

Orientações para o Claude Code neste repositório.

## O que é
**Juros & Ações**: app web (PWA) de acompanhamento de ações (B3 e EUA) e calculadora de juros compostos. Acesso liberado pelo administrador. Prioridade de experiência: mobile primeiro.

## Stack
React 19 + TypeScript + Vite + Tailwind 4 · Supabase (Auth, Postgres com RLS) · Vercel (SPA + funções em `api/`) · testes com Vitest.

## Comandos
`npm run dev` · `npm run build` (tsc + vite) · `npm run lint` · `npm test` · `npm run qa`

## Estrutura
- `src/lib/calc.ts`: motor da calculadora (puro, testado em `tests/unit/calc.test.ts`)
- `src/features/{auth,market,calc,admin}`: telas
- `api/quote.ts`, `api/search.ts`: proxy de cotações; `_auth.ts` valida login e status `active` no Supabase; `_yahoo.ts` é a fonte de dados
- `supabase/migrations/`: schema, RLS e funções. Toda mudança de banco vira uma migration nova
- `vite.config.ts`: plugin que serve `/api` no `npm run dev`

## Regras
- Nunca colocar chaves secretas em variáveis `VITE_*` nem no Git. Só a chave publishable vai no frontend.
- O admin não deve ver listas nem simulações dos usuários (RLS: só `user_id = auth.uid()`).
- Cobrança/planos pagos ficam para depois, quando o app for vendido.

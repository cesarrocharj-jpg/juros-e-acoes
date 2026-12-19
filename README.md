# Juros & Ações

App web (PWA) para acompanhar ações da B3 e dos EUA em tempo quase real e simular investimentos de longo prazo com juros compostos.

**Stack:** React + TypeScript + Vite + Tailwind · Supabase (login, banco, RLS) · Vercel (hospedagem + funções em `api/`) · GitHub.

## Funcionalidades
- Mercado: lista de ativos salva por usuário, cotação a cada 30 s, minigráfico, selo de tendência (médias de 50 e 200 dias), gráfico de 1D a 5A.
- Calculadora: aportes mensais, reajuste do aporte, dividendos (com ou sem reinvestimento), inflação, imposto, meta de patrimônio (quanto aportar e em quantos anos), simulações salvas.
- Acesso: cadastro com e-mail e senha; a conta só entra depois que o administrador libera. Painel Admin mostra só contas e acesso, nunca os dados dos usuários.

## Rodar localmente
```bash
npm install
cp .env.example .env.local   # preencha com a URL e a chave publishable do Supabase
npm run dev
```
Outros comandos: `npm test`, `npm run lint`, `npm run build`, `npm run qa` (lint + testes + build).

## Colocar no ar
1. **Supabase:** crie o projeto e rode `supabase/migrations/0001_init.sql` (SQL Editor). Em Authentication, confirme se a confirmação de e-mail está como você quer. Troque o e-mail do administrador no SQL se for outro.
2. **GitHub:** repositório com este código.
3. **Vercel:** importe o repositório e configure as variáveis de `.env.example` (as `VITE_*` e as `SUPABASE_*`). Preset: Vite.
4. Crie sua conta pelo app com o e-mail de administrador: ela já nasce liberada.

## Observações
- Cotações: API pública (não oficial) do Yahoo Finance, chamada pelas funções `api/quote.ts` e `api/search.ts`, que só respondem a usuários logados e liberados. B3 tem atraso de ~15 min. Para tempo real de verdade, troque `api/_yahoo.ts` por uma fonte paga (brapi.dev, Finnhub).
- A tendência é informativa e não é recomendação de investimento.

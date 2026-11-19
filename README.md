# DocFlow PWA (`docflow-pwa`)

Frontend Progressive Web App (PWA) e SPA independente do **DocFlow** (extraído da versão `2.0.1`), preservando integralmente a identidade visual **Luminous Liquid Glass** (modos Claro e Escuro) e conectado à API externa **`docflow-api`** via JWT.

## Configuração da API (`docflow-api`)

1. Abra [`js/config.js`](js/config.js) e substitua `'https://SUA-API.vercel.app'` pela URL real da sua `docflow-api` em produção na Vercel.
2. Em desenvolvimento local (`localhost` / `127.0.0.1`), caso a URL ainda esteja com o placeholder, o cliente aponta automaticamente para `http://localhost:3000`.
3. Opcionalmente, é possível sobrescrever a URL em tempo de execução via `localStorage.setItem('docflow_api_url', 'https://sua-api.vercel.app')`.

## Executar Localmente

```bash
npm run dev
```

Acesse `http://localhost:5173` com a `docflow-api` rodando na porta `3000`.

## Deploy Estático / SPA na Vercel

1. Suba o repositório na Vercel (Output Directory: `.` — raiz estática).
2. O arquivo [`vercel.json`](vercel.json) já realiza o rewrite das rotas SPA para `/index.html` e configura os cabeçalhos do `service-worker.js` e `manifest.json`.
3. Na `docflow-api`, defina `FRONTEND_URL` e `BASE_URL` com a URL final deste frontend na Vercel.
# Datalou

Property search for real estate agents, built from the listings in their WhatsApp groups.
React 19, Vite and Tailwind CSS 4.

## Run it

```
npm install
npm run dev
```

Create `.env.local` with the server address. The app shows a setup message without it.

```
VITE_SCRAPPER_URL=http://localhost:3000
```

## Deploy

Vercel deploys the `main` branch. Set `VITE_SCRAPPER_URL` in the Vercel project settings first.

## Design system

- Colours, type and radii: `src/styles/tokens.css`
- Shared components: `src/components/ui`
- Motion settings: `src/lib/motion.js`

# VERDICT Frontend (`client/`)

Enterprise SaaS frontend for **VERDICT**, built with React 19, Vite, Tailwind CSS v4, React Router, Axios, Recharts, and Lucide React.

## Environment Variables

Copy `.env.example` to `.env`:

```env
VITE_API_URL=http://localhost:4000
```

Do **not** place `DATABASE_URL`, `JWT_*`, or `GROQ_API_KEY` in frontend environment variables. All AI calls and database access execute exclusively on the backend.

## Local Development

```bash
cd client
npm install
npm run dev
```

## Production Build

```bash
npm run build
```

Deploy `client/` to **Vercel Hobby** with:
- Framework Preset: `Vite`
- Root Directory: `client`
- Build Command: `npm run build`
- Output Directory: `dist`
- Environment Variable: `VITE_API_URL=https://<your-render-service>.onrender.com`

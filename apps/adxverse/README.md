# ADXverse v2.0 — Corporate Website

**Tagline:** Building Businesses. Creating Technology. Scaling Innovation.

A Next.js App Router + TypeScript + Tailwind CSS corporate digital flagship for **ADXverse**, featuring an interactive Three.js / React Three Fiber 3D architectural ecosystem, alternating light/dark editorial design rhythm, five distinct equal-priority division experiences, full industry/blueprint/insight route hierarchies, SEO/AEO/GEO structured data, lead intake API, and grounded ADX Bot architecture.

## Routes

- `/` — Editorial flagship with hero + progressive 3D orbital overlay, brand operating model, interactive 3D architectural ecosystem explorer, five equal divisions, blueprints, industries, philosophy, insights & FAQs
- `/about` — Brand narrative, mission/vision, operating model, philosophy & future exploratory opportunities note
- `/businesses` — Interactive 3D ecosystem explorer + five-division comparison directory
- `/businesses/adx-ai` — Neural Systems Lab archetype + system topology + capability tier matrix
- `/businesses/adx-growth` — Editorial Strategy Monograph archetype + SEO/AEO/GEO discipline matrix
- `/businesses/adx-digital` — Engineering Blueprint archetype + stack schematic + solution comparison matrix
- `/businesses/adx-nexus` — Fabrication & Material Studio archetype + signage elevation + substrate matrix
- `/businesses/adx-studios` — Spatial Gallery Exhibition archetype + spatial triad
- `/industries` & `/industries/[slug]` — 8 tailored sector pages (Manufacturing, Retail, Hospitality, Real Estate, Healthcare, Education, Corporate & Commercial, Startups & MSMEs)
- `/projects` & `/projects/[slug]` — Filterable delivery blueprint archive with CMS-ready media slots (no fabricated case studies)
- `/insights` & `/insights/[slug]` — Searchable/filterable editorial guides with `Article` JSON-LD
- `/locations/kolkata` — Regional entity page with `ProfessionalService` JSON-LD
- `/contact` — Enquiry form with dynamic division/service selector, validation, honeypot & rate limiting + `ContactPage` JSON-LD
- `/privacy-policy`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev       # http://localhost:3002
npm run typecheck
npm run lint
npm run build
```

## Environment Configuration

See `.env.example` for all required and optional variables:
- `NEXT_PUBLIC_SITE_URL` — canonical production origin
- `NEXT_PUBLIC_GA_MEASUREMENT_ID`, `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, `NEXT_PUBLIC_BING_SITE_VERIFICATION` — optional analytics/verification
- `NEXT_PUBLIC_LINKEDIN_URL`, `NEXT_PUBLIC_INSTAGRAM_URL`, `NEXT_PUBLIC_YOUTUBE_URL`, `NEXT_PUBLIC_GBP_URL` — optional verified social URLs
- `ADX_BOT_PROVIDER` (`auto` | `gemini` | `openai` | `local`), `GEMINI_API_KEY`, `GEMINI_MODEL`, `OPENAI_API_KEY`, `OPENAI_MODEL` — server-side only ADX Bot LLM integration (gracefully falls back to transparent deterministic grounded knowledge mode when keys are blank)
- `ADX_LEAD_WEBHOOK_URL` — optional HTTPS webhook for routing enquiries & ADX Bot handoffs into CRM / email automation

## Pushing to a New GitHub Repository (`ADXverse-v2.0`)

GitHub repository names cannot contain spaces, so use `ADXverse-v2.0`:

```bash
# After creating an empty repo named ADXverse-v2.0 on GitHub:
git remote add origin https://github.com/<your-account>/ADXverse-v2.0.git
git push -u origin main
git push -u origin feat/adxverse-v2
```

## Deployment Readiness

1. Set `NEXT_PUBLIC_SITE_URL` and any verified analytics/LLM/webhook secrets in your hosting provider (Vercel, Cloudflare Workers/OpenNext, or Node server).
2. Run `npm run typecheck && npm run lint && npm run build`.
3. Replace CMS-ready blueprint media slots in `content/projects/index.ts` once verified client photographs and signed permissions are available.

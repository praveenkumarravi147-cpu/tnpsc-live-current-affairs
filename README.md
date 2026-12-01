# TNPSC LIVE – Tamil Nadu & India Current Affairs Portal

## Architecture (Phase 1, working)
GitHub Actions cron (every 5 min) → `scripts/ingest.mjs` (RSS → dedupe → categorise → bilingual TNPSC analysis via Anthropic API) → `data/news.json` committed → GitHub Pages serves `index.html`, which re-fetches `data/news.json` every 5 min.
API key lives only in the repo secret `ANTHROPIC_API_KEY`. If a feed fails, old articles are kept and "last successful update" stays truthful.

## Deploy
1. Push to a GitHub repo (branch `main`). 2. Settings → Pages → Source: GitHub Actions. 3. Settings → Secrets → add `ANTHROPIC_API_KEY`. 4. Actions → run `ingest-and-deploy` once.
Env: `ANTHROPIC_MODEL` (optional), `MAX_NEW` (new articles enriched per run, default 8 – controls cost).

## Before going live
- Verify every feed URL/terms in `config/sources.json`; add official TN feeds (tn.gov.in / TNDIPR) you confirm.
- AI output is labelled `ai_draft`. Human review of Tamil and facts is strongly advised for exam use.

## Phase 2 (not built yet)
Supabase (`supabase/schema.sql`), admin CMS with auth, approval workflow, PDF compilations, full React/Vite/Tailwind port, quiz history sync, full-text search API.

# Signal
**Agentic Outbound Pipeline with Human-in-the-Loop Trust Design**

*UC Berkeley · UX for AI · Aigerim Kurmanbekova · 2026*

---

Signal is a browser-based agentic pipeline for B2B outbound sales. Upload a CSV of prospect firms, set your ICP parameters, and a Claude-powered agent autonomously runs a four-stage pipeline — cleaning data, scoring prospects, checking CRM, enriching top leads, and drafting personalized emails — pausing at three checkpoints to surface decisions for human review before taking irreversible actions.

The central design question is not *can the agent do this?* but *should the human trust this output?* Every agent decision surfaces its reasoning, confidence level, and the data behind it.

---

## Architecture

```
synthetic_dataset.csv  →  M1: Clean & Score  →  M2: CRM Check  →  M3: Enrich  →  M4: Email Draft
                                    ↓                   ↓                              ↓
                                  CP1                  CP2                            CP3
                              (knockout review)   (CRM write approval)        (email review)
```

**Three-panel UI:**
- **Activity Feed** — live agent reasoning stream, grouped by pipeline stage
- **Data Panel** — ranked prospect table, score breakdowns, email cards
- **Checkpoint Panel** — human review interface; activates at each pause point

**Agent loop** (`app/agent/agentLoop.js`) — direct Anthropic API calls with tool use. The agent decides which firms to enrich, handles 500 errors with exponential backoff, determines deal type from enrichment signals, and explains every non-trivial decision in plain language.

---

## Pipeline Stages

| Stage | What the agent does |
|-------|-------------------|
| **M1 · Clean & Score** | Deduplicates records, normalizes AUM/state/phone formats, applies ICP filters, runs pre-enrichment scoring |
| **M2 · CRM Check** | Checks each top firm against CRM — skips existing prospects and customers, flags conflicts |
| **M3 · Enrich** | Fetches tech stack, hiring signals, compliance status, growth trend; re-scores with full model; determines consolidation vs. wedge deal type |
| **M4 · Email Draft** | Generates personalized cold emails — consolidation pitch names specific competitor tools, wedge pitch leads with time savings |

**Scoring model** (100 pts max):

| Dimension | Max | Source |
|-----------|-----|--------|
| Revenue Potential | 25 | CSV — seat count × ACV tier ($125 fee-only, $50 others) |
| Fee Model | 20 | Enrichment → CSV fallback |
| AI Competitor Signal | 20 | Enrichment — AI tool in stack = consolidation deal |
| Growth & Hiring | 15 | Enrichment — growth trend + hiring signals |
| Compliance | 10 | Enrichment — under_review = automatic knockout |
| Reachability | 10 | CSV + Enrichment — email + LinkedIn + conference signals |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18 + Vite |
| Styling | Tailwind CSS |
| Agent | Anthropic API — claude-sonnet-4-6, tool use loop |
| Mock API | Flask — enrichment + CRM endpoints |
| CSV parsing | PapaParse (browser) |
| Animations | Framer Motion |

---

## Setup

**1. Install dependencies**
```bash
# Python (mock server)
pip install flask

# React app
cd app && npm install
```

**2. Add your Anthropic API key**
```bash
# app/.env
VITE_ANTHROPIC_API_KEY=sk-ant-...
VITE_MOCK_SERVER_URL=http://localhost:5001
```

**3. Start both servers** (two terminals)
```bash
# Terminal 1 — mock API server
python mock_server.py

# Terminal 2 — React app
cd app && npm run dev
```

**4. Open** `http://localhost:5173`, upload `synthetic_dataset.csv`, configure ICP parameters, and click **Run Pipeline**.

---

## Mock Server

`mock_server.py` simulates two APIs on `localhost:5001`:

- `GET /api/v1/enrich?firm_id=` — returns tech stack, hiring signals, compliance status, growth data. ~5% 500 errors to simulate upstream flakiness.
- `GET /api/v1/crm/contacts/search?firm_id=` — checks CRM status
- `POST /api/v1/crm/contacts` — writes new prospect to CRM

Pre-seeded with 10 existing CRM contacts to trigger conflict and existing-prospect states.

**Auth tokens:**
- Enrichment: `Bearer enrich_key_signal_2026`
- CRM: `Bearer crm_key_signal_2026`

---

## File Structure

```
Signal/
├── mock_server.py          # Flask mock API
├── synthetic_dataset.csv   # 151 B2B prospect firm records
└── app/
    ├── agent/
    │   ├── agentLoop.js    # Core tool-use loop
    │   ├── tools.js        # Tool schemas + handlers
    │   └── prompts.js      # System prompt + message builders
    ├── pipeline/
    │   ├── cleaner.js      # CSV dedup, normalization
    │   ├── scorer.js       # Two-pass ICP scoring model
    │   ├── enricher.js     # Enrichment API + exponential backoff
    │   └── crm.js          # CRM search + write
    ├── components/
    │   ├── ActivityFeed.jsx
    │   ├── DataPanel.jsx
    │   ├── CheckpointPanel.jsx
    │   ├── ScoreBreakdown.jsx
    │   ├── EmailCard.jsx
    │   └── ConfirmModal.jsx
    └── App.jsx             # Root — useReducer pipeline state
```

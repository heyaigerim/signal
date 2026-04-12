# Hazel AI — GTM Pipeline Take-Home
**Aigerim Kurmanbekova · April 2026**

---

## What This Is

A Jupyter Notebook pipeline that transforms a raw 150-record advisor CSV into a prioritized, enriched outbound list with personalized cold email drafts for the top 5 net-new prospects.

**Four milestones:**
- **M1** — Data cleaning & quality audit
- **M2** — ICP-aligned scoring model (100-pt) with knockout rules
- **M3** — CRM deduplication + AdvizorPro enrichment via live APIs
- **M4** — Claude-generated personalized outreach emails (top 5)

---

## Files

| File | Description |
|------|-------------|
| `hazel_pipeline.ipynb` | Main deliverable — fully executed notebook with all outputs |
| `advisors_raw_dataset (1).csv` | Raw input data (150 advisor records) |
| `mock_server (1).py` | Mock API server (AdvizorPro enrichment + Hazel CRM) |

---

## Setup

### 1. Install dependencies

```bash
pip install pandas numpy requests tenacity anthropic flask jupyter
```

### 2. Start the mock server

```bash
python 'mock_server (1).py'
```

Confirm it's live: `GET http://localhost:5001/health`

### 3. Set your Anthropic API key

```bash
export ANTHROPIC_API_KEY=sk-ant-...
```

### 4. Run the notebook

```bash
jupyter nbconvert --to notebook --execute --inplace \
  --ExecutePreprocessor.timeout=300 hazel_pipeline.ipynb
```

Or open interactively:

```bash
jupyter notebook hazel_pipeline.ipynb
```

> **Note:** M3 takes ~3 minutes due to rate limiting (18 enrichment calls/min, 28 CRM search calls/min). This is intentional — the rate limiter sleeps automatically to stay within API limits.

---

## Pipeline Results (as executed)

### M1 — Data Quality Found
- 13 duplicate rows removed (firm_crd duplicates: 178234, 203891, 198234, 312456, 334012)
- 7 records with missing email (flagged, knocked out before scoring)
- 1 AUM with string format (`$520M` → normalized to 520.0M)
- 1 negative AUM (flagged as anomaly)
- 6 states as full names (`California`, `Texas`, etc. → normalized to 2-letter codes)
- 2 invalid/zero firm_crd records (A132, A150 — test/junk rows)

### M2 — Scoring Model
100-point model across 6 dimensions:

| Dimension | Weight | Signal |
|-----------|--------|--------|
| Revenue Potential | 25 pts | Seat count × ACV tier ($125 fee-only, $50 others) |
| Fee Model | 20 pts | fee_only=20, fee_based=12, commission=4 |
| AI Competitor Signal | 20 pts | Jump/Zocks/Holistiplan = proven AI buyer |
| Growth & Hiring | 15 pts | Growing AUM trend + active job postings |
| Compliance Status | 10 pts | clean=10, minor_disclosure=4, pending=knockout |
| Reachability | 10 pts | Valid email + LinkedIn followers + conference appearances |

**Knockout rules:** no email, invalid CRD, zero advisors, >20 advisors (enterprise), pending compliance.

### M3 — CRM + Enrichment
- **26 net-new leads** identified
- **3 existing prospects** found in CRM (skipped — already being worked)
- **1 existing customer** found (skipped entirely)
- **0 enrichment failures** (26/26 successful)
- Rate limiter triggered twice — slept automatically, no 429s hit

### M4 — Top 5 Emails Generated

| Rank | Firm | Advisor | Score | Deal Type |
|------|------|---------|-------|-----------|
| 1 | Empire State Advisors | Rodney Bhatt | 83/100 | consolidation_deal |
| 2 | Grandview Advisory | Amy Richardson | 76/100 | consolidation_deal |
| 3 | Lake Michigan Wealth | Ralph Schneider | 67/100 | wedge_deal |
| 4 | Great Lakes Wealth | Clarence Muller | 66/100 | consolidation_deal |
| 5 | Hudson Valley Wealth | Benjamin Kozlov | 66/100 | wedge_deal |

---

## Key Design Decisions

**CRM before enrichment** — The enrichment API is rate-limited to 20/min. Checking CRM first avoids wasting calls on firms already in the pipeline.

**Scoring from CSV, re-scoring after enrichment** — M2 uses `firm_type` as a fee model proxy (RIA → fee_only). M3 overrides with real enrichment values. Scores shift meaningfully — Empire State jumped from 48 to 83 once enrichment confirmed Holistiplan + Zocks usage.

**`tenacity` for 500 retries, manual sleep for 429s** — The mock server returns `retry_after_seconds` in 429 responses. The pipeline respects this explicitly rather than guessing a sleep duration.

**Enterprise watch list** — Firms with 15–20 advisors are flagged separately and excluded from the Monday outbound batch. They need an AE-led motion, not a cold sequence.

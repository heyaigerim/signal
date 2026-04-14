# Hazel AI GTM Engineer Take-Home
**Aigerim Kurmanbekova · April 2026**

This repo contains a fully executed pipeline that transforms a 150-record raw advisor CSV into a scored, enriched outbound list with personalized email drafts for the top 5 net-new prospects.

**Notebook:** [`hazel_pipeline.ipynb`](./hazel_pipeline.ipynb)

---

## What This Builds

The pipeline ingests raw AdvizorPro export data, applies an ICP-aligned scoring model, cross-references the Hazel CRM to filter out firms already in pipeline, enriches net-new leads via the AdvizorPro API, and generates personalized cold emails tailored to each firm's tech stack and deal type. The output is a rank-ordered prospect list and five copy-paste-ready emails, segmented by consolidation vs. wedge pitch angle, ready for sequencing Monday morning.

---

## Results

### Data Cleaning
150 records in → **139 records retained** after removing 11 firm_crd duplicates. 9 records knocked out before scoring: 7 missing email, 1 invalid firm_crd (junk row, CRD = 0), 1 zero advisors. Additionally flagged: 1 AUM in string format (`$520M`, normalized), 1 negative AUM (treated as null), 7 states as full names (normalized to 2-letter codes), 1 lowercase state code.

### Scoring
130 records eligible for scoring after knockouts. The model runs on CSV data first, then re-scores after enrichment — scores shift materially once tech stack and hiring signals are known.

### CRM + Enrichment
Of the top 30 scored prospects checked against the CRM: **3 existing prospects** found (already being worked — skipped), **1 existing customer** found (skipped entirely), **26 net-new leads** passed to enrichment. Enrichment success rate: **26/26 (100%)**, zero failures.

### Top 5 — Monday Outbound Batch

| # | Firm | Score | Deal Type | Rationale |
|---|------|-------|-----------|-----------|
| 1 | Empire State Advisors | **83/100** | Consolidation | Fee-only, 7 advisors, $420M AUM. Using Holistiplan + Zocks separately. Hiring an advisor — stack about to get stretched. |
| 2 | Grandview Advisory | **76/100** | Consolidation | Fee-only, 6 advisors, $295M AUM. Running Zocks alongside YCharts and Morningstar — fragmented, paying for overlap. |
| 3 | Lake Michigan Wealth | **67/100** | Wedge | Fee-based, 5 advisors, $245M AUM. Actively hiring. No AI platform yet — time savings angle, admin AI first. |
| 4 | Great Lakes Wealth | **66/100** | Consolidation | Fee-only, 5 advisors, $275M AUM. Running Holistiplan + Redtail — consolidation pitch maps directly to workflow. |
| 5 | Hudson Valley Wealth | **66/100** | Wedge | Fee-based, 6 advisors, $315M AUM. Using Zocks but no unified platform. Solid reachability signals. |

---

## Key Design Decisions

**CRM before enrichment.** The enrichment API allows 20 calls per minute. Running CRM checks first removed 4 firms from the enrichment queue — saving calls and keeping the pipeline within rate limits without needing to sleep unnecessarily. In a production pipeline touching hundreds of records, this sequencing is the difference between a 10-minute run and a 90-minute one.

**Two-tier scoring.** The pipeline scores twice: once from CSV data, once after enrichment. This matters because CSV data alone can't reveal tech stack or hiring signals — the two dimensions that move scores most. Empire State Advisors scored 47.7 from CSV data (fee-only RIA, 7 advisors, good reachability) and jumped to 83 after enrichment confirmed Holistiplan + Zocks usage and an active advisor hire. Scoring once would have ranked them 3rd and potentially left them off the email batch.

**Deal type drives the pitch, not just the score.** Every prospect is tagged `consolidation_deal` or `wedge_deal` based on whether enrichment confirms active AI tool usage. That tag directly controls the email prompt angle: consolidation emails name the specific tools by name and lead with cost and context consolidation; wedge emails lead with hours-per-week time savings and position tax planning as a later upsell. A generic email to either firm would underperform both.

**Tenacity for 500s, explicit sleep for 429s.** The enrichment API returns ~5% 500 errors due to upstream flakiness — these are transient and retry-safe, so `tenacity` exponential backoff handles them automatically. Rate limit 429 responses, however, include a `retry_after_seconds` field that reflects actual server-side state. Guessing a sleep duration there risks either hammering the API again too soon or wasting time. The pipeline reads and respects the field directly.

**Enterprise firms stay in — but get routed differently.** Firms with 20+ advisors aren't knocked out of the pipeline. If a 25-advisor firm replies to a cold email, that reply is a stronger signal than almost anything else in this dataset. So they stay in scoring, they get an email, but it's flagged `manual_send` — meaning an AE reviews before it goes out rather than auto-enrolling it in a sequence. The pitch angle shifts too: instead of a 15-minute call, the CTA suggests getting the right people in a room for 30 minutes. Enterprise firms that don't rank in the top 5 are surfaced in a separate `[ENTERPRISE]`-labelled table for AE handoff.

---

## Scoring Model

Hazel's ICP is a fee-only RIA already paying for point-solution AI tools who hasn't consolidated onto a single platform. Fee model weight is high because fee-only advisors sell on advice quality — Hazel is their revenue justification tool, not a cost center. They bill at the $125/seat tier vs. $50 for Admin AI-only, which roughly 2.5x's the ACV for the same seat count.

| Dimension | Weight | Signal |
|-----------|--------|--------|
| Revenue Potential | 25 pts | Seat count × ACV tier. Sweet spot: 3–15 advisors. Fee-only = $125/seat, others = $50/seat. |
| Fee Model | 20 pts | fee_only = 20, fee_based = 12, commission_hybrid = 4 |
| AI Competitor Signal | 20 pts | Jump, Zocks, or Holistiplan in tech stack = proven AI buyer, consolidation pitch |
| Growth & Hiring | 15 pts | Growing AUM trend + active job postings = budget signal. Ops role posting = direct displacement. |
| Compliance Status | 10 pts | clean = 10, minor_disclosure = 4, pending_review = knockout |
| Reachability | 10 pts | Valid email = 6 pts. LinkedIn followers + conference appearances = up to 4 pts. |

---

## Setup

```bash
pip install pandas numpy requests tenacity anthropic flask jupyter
```

Start the mock API server (AdvizorPro enrichment + Hazel CRM):
```bash
python mock_server.py
```

Set your Anthropic API key and run the notebook:
```bash
export ANTHROPIC_API_KEY=sk-ant-...
jupyter nbconvert --to notebook --execute --inplace --ExecutePreprocessor.timeout=300 hazel_pipeline.ipynb
```

M3 takes approximately 3 minutes — the rate limiter sleeps between batches to stay within the 20 enrichment calls/minute and 30 CRM search calls/minute limits. This is expected behavior.

---

## What I'd improve?

## What's Next

**1. Add a CRM write step for new leads.**
Right now the pipeline identifies net-new leads but doesn't write them back to CRM. In production, I'd batch-write the top 20 with `status=prospect, stage=new_lead` before handing the list to the sales team. This prevents double-booking if two reps are working the same territory.

**2. Scoring improvement via closed-won data.**
The current weights (Revenue 25, Fee Model 20, AI Competitor 20, etc.) are directionally correct but unvalidated. With access to Hazel's historical closed-won deals, I'd run a logistic regression or gradient boost against `closed_won` as the label to find empirical weights. Even 20–30 historical deals would meaningfully improve precision on the AI competitor and hiring signal dimensions.

**3. Enterprise routing.**
Right now enterprise firms get flagged and emailed but it's still a manual step for the AE to pick them up. The cleaner version connects the `manual_send` flag directly to a separate Outreach sequence — longer spacing between touches, multi-stakeholder targeting, and the AE as sender rather than a generic GTM alias. Even 2–3 enterprise firms converting per quarter at $30K+ ARR changes the revenue math significantly.

**4. Multi-channel outreach.**
Email alone undersells the pipeline. The next layer is email + LinkedIn profile visit + LinkedIn post engagement running in parallel — three soft touches that make the cold email feel less cold when it lands.

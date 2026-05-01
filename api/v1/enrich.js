// Deterministic enrichment — same firm_id always returns same data (seeded RNG)

const TECH_TOOLS = [
  'Salesforce','HubSpot','Outreach','Apollo','Clay','ZoomInfo','Gong','Chorus',
  'Clari','Mixpanel','Segment','Amplitude','Looker','Tableau','dbt','Notion',
  'Confluence','Jira','Linear','Asana',
  'Amplemarket','Lavender','Regie','Persado','Writer',
];
const AI_TOOLS        = new Set(['Amplemarket','Lavender','Regie','Persado','Writer']);
const COMPLIANCE      = ['clean','clean','clean','clean','minor_issue','under_review'];
const GROWTH_TRENDS   = ['growing','growing','stable','stable','declining'];
const HIRING_SIGNALS  = ['none','none','none','posted_sales_role','posted_ops_role','posted_multiple_roles'];
const INDUSTRIES      = ['FinTech','HealthTech','EdTech','PropTech','InsurTech','LegalTech','HRTech','MarTech','RetailTech','CleanTech'];
const FEE_MODELS      = ['fee_only','fee_only','fee_based','commission_hybrid'];
const CERTIFICATIONS  = ['SOC2 Type II','ISO 27001','GDPR Compliant','CCPA Compliant','PCI DSS'];
const FUNDING_STAGES  = ['Bootstrapped','Seed','Series A','Series B','Series C','Public'];
const ACV_OPTIONS     = [8000,12000,18000,24000,36000,60000];

function rng(seed) {
  let s = (seed ^ 0xdeadbeef) >>> 0;
  return () => {
    s = Math.imul(s ^ (s >>> 15), s | 1);
    s ^= s + Math.imul(s ^ (s >>> 7), s | 61);
    return ((s ^ (s >>> 14)) >>> 0) / 4294967296;
  };
}

function hash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = (((h << 5) + h) ^ str.charCodeAt(i)) >>> 0;
  return h;
}

function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }
function pickN(r, arr, n) {
  const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i+1)); [a[i],a[j]] = [a[j],a[i]]; }
  return a.slice(0, n);
}
function ri(r, lo, hi) { return Math.floor(r() * (hi - lo + 1)) + lo; }

function buildEnrichment(firmId) {
  const r = rng(hash(firmId));
  const techStack = pickN(r, TECH_TOOLS, ri(r, 2, 6));
  const certCount = ri(r, 1, 3);
  return {
    firm_id: firmId, enriched: true,
    data: {
      tech_stack: techStack,
      has_ai_competitor: techStack.some(t => AI_TOOLS.has(t)),
      industry: pick(r, INDUSTRIES),
      certifications: pickN(r, CERTIFICATIONS, certCount),
      fee_model: pick(r, FEE_MODELS),
      compliance_status: pick(r, COMPLIANCE),
      yoy_arr_growth_pct: Math.round((r() * 50 - 5) * 10) / 10,
      growth_trend: pick(r, GROWTH_TRENDS),
      avg_contract_value: pick(r, ACV_OPTIONS),
      employee_count: ri(r, 10, 500),
      funding_stage: pick(r, FUNDING_STAGES),
      social_presence: {
        linkedin_followers: ri(r, 100, 20000),
        has_podcast: r() < 0.25,
        conference_appearances_12mo: ri(r, 0, 10),
      },
      firm_age_years: ri(r, 1, 20),
      hiring_signals: pick(r, HIRING_SIGNALS),
      last_funding_date: `202${ri(r,2,5)}-${String(ri(r,1,12)).padStart(2,'0')}-${String(ri(r,1,28)).padStart(2,'0')}`,
    },
  };
}

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });

  const auth = req.headers.authorization || '';
  if (!auth.includes('enrich_key_signal_2026')) return res.status(401).json({ error: 'unauthorized' });

  const firmId = (req.query.firm_id || '').trim();
  if (!firmId) return res.status(400).json({ error: 'bad_request', message: 'Missing firm_id' });
  if (!/^\d+$/.test(firmId)) return res.status(400).json({ error: 'bad_request', message: 'firm_id must be numeric' });
  if (firmId === '0') return res.json({ firm_id: firmId, enriched: false, data: null });

  if (Math.random() < 0.05) return res.status(500).json({ error: 'internal_error', message: 'Upstream temporarily unavailable' });

  return res.json(buildEnrichment(firmId));
}

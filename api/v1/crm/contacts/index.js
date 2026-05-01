const CRM_SEED_IDS = new Set(['214388','331205','178902','445521','267190','389034','512678','234891','301456','456123']);

// In-memory store — persists within a warm serverless instance (sufficient for demo)
const CRM_CREATED = {};

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });

  const auth = req.headers.authorization || '';
  if (!auth.includes('crm_key_signal_2026')) return res.status(401).json({ error: 'unauthorized' });

  const data = req.body;
  if (!data) return res.status(400).json({ error: 'bad_request', message: 'Body must be JSON' });

  const required = ['name', 'email', 'firm_name', 'firm_id'];
  const missing = required.filter(f => !data[f]);
  if (missing.length) return res.status(400).json({ error: 'bad_request', message: `Missing fields: ${missing.join(', ')}` });

  const firmId = String(data.firm_id);
  if (CRM_SEED_IDS.has(firmId)) {
    return res.status(409).json({
      error: 'conflict',
      message: `Contact already exists for firm_id ${firmId}`,
      suggestion: `Use PUT /api/v1/crm/contacts/${firmId} to update.`,
    });
  }

  const contact = {
    firm_id:   firmId,
    name:      data.name,
    email:     data.email,
    firm_name: data.firm_name,
    status:    data.status    || 'prospect',
    stage:     data.stage     || 'new_lead',
    owner:     data.owner     || 'unassigned',
    score:     data.score,
    notes:     data.notes     || '',
    tags:      data.tags      || [],
    created_at: new Date().toISOString(),
  };

  CRM_CREATED[firmId] = contact;
  return res.status(201).json({ success: true, contact, id: `crm_${firmId}` });
}

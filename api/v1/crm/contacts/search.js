const CRM_DB = {
  '214388': { firm_id:'214388', email:'sarah.kim@pacificgrowth.com',      name:'Sarah Kim',    status:'prospect',  stage:'demo_scheduled', owner:'alex.r@signal.io',  last_contacted:'2026-04-01', notes:'Interested in AI outreach automation.' },
  '331205': { firm_id:'331205', email:'james.wu@summitadvisors.com',      name:'James Wu',     status:'prospect',  stage:'qualified',      owner:'priya.m@signal.io', last_contacted:'2026-03-28', notes:'Large team. Evaluating vs Clay.' },
  '178902': { firm_id:'178902', email:'lisa.chen@horizoncapital.com',     name:'Lisa Chen',    status:'prospect',  stage:'cold_outreach',  owner:'alex.r@signal.io',  last_contacted:'2026-03-10', notes:'No response to first two touches.' },
  '445521': { firm_id:'445521', email:'david.park@keystonefg.com',        name:'David Park',   status:'customer',  stage:'active_customer',owner:'system',             last_contacted:'2026-04-10', notes:'Paying since Feb 2026. Power user.' },
  '267190': { firm_id:'267190', email:'nina.patel@blueridgepartners.com', name:'Nina Patel',   status:'prospect',  stage:'nurture',        owner:'priya.m@signal.io', last_contacted:'2026-02-14', notes:'Timing not right. Follow up Q3.' },
  '389034': { firm_id:'389034', email:'tom.ohara@goldengatecap.com',      name:"Tom O'Hara",   status:'prospect',  stage:'qualified',      owner:'alex.r@signal.io',  last_contacted:'2026-04-05', notes:'Warm intro. Very interested.' },
  '512678': { firm_id:'512678', email:'amy.zhou@vistafin.com',            name:'Amy Zhou',     status:'customer',  stage:'active_customer',owner:'system',             last_contacted:'2026-04-12', notes:'Using pipeline automation daily.' },
  '234891': { firm_id:'234891', email:'raj.sharma@lakefrontadv.com',      name:'Raj Sharma',   status:'prospect',  stage:'demo_completed', owner:'priya.m@signal.io', last_contacted:'2026-04-08', notes:'Demo went well. Needs legal review.' },
  '301456': { firm_id:'301456', email:'kate.russo@empirewm.com',          name:'Kate Russo',   status:'prospect',  stage:'cold_outreach',  owner:'alex.r@signal.io',  last_contacted:'2026-03-20', notes:'Sent initial sequence. Awaiting reply.' },
  '456123': { firm_id:'456123', email:'marcus.lee@pinnaclecg.com',        name:'Marcus Lee',   status:'prospect',  stage:'qualified',      owner:'priya.m@signal.io', last_contacted:'2026-03-31', notes:'380 employees. Interested in enterprise tier.' },
};

export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET') return res.status(405).json({ error: 'method_not_allowed' });

  const auth = req.headers.authorization || '';
  if (!auth.includes('crm_key_signal_2026')) return res.status(401).json({ error: 'unauthorized' });

  const firmId = (req.query.firm_id || '').trim();
  const email  = (req.query.email  || '').trim().toLowerCase();
  if (!firmId && !email) return res.status(400).json({ error: 'bad_request', message: 'Provide firm_id or email' });

  const results = [];
  if (firmId && CRM_DB[firmId]) results.push(CRM_DB[firmId]);
  if (email) {
    for (const c of Object.values(CRM_DB)) {
      if (c.email.toLowerCase() === email && !results.includes(c)) results.push(c);
    }
  }

  return res.json({ results, total: results.length });
}

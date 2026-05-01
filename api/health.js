export default function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.json({
    status: 'ok',
    version: '1.0.0',
    seeded_crm_contacts: 10,
    endpoints: [
      'GET  /api/v1/enrich?firm_id={id}',
      'GET  /api/v1/crm/contacts/search?firm_id={id}',
      'POST /api/v1/crm/contacts',
    ],
  });
}

// M3: CRM search + write + conflict handling

const CRM_TOKEN = 'crm_key_signal_2026';
const BASE_URL = import.meta.env.VITE_MOCK_SERVER_URL || 'http://localhost:5001';

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function crmRequest(method, path, body, onWaiting) {
  const headers = {
    'Authorization': `Bearer ${CRM_TOKEN}`,
    'Content-Type': 'application/json',
  };

  while (true) {
    const response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (response.status === 429) {
      const data = await response.json().catch(() => ({}));
      const waitSec = data.retry_after_seconds || 5;
      if (onWaiting) onWaiting(`waiting for API... (CRM rate limited, ${waitSec}s)`);
      await sleep(waitSec * 1000);
      continue;
    }

    return response;
  }
}

export async function checkCRM(firm_id, firm_name, onWaiting) {
  const response = await crmRequest('GET', `/api/v1/crm/contacts/search?firm_id=${encodeURIComponent(firm_id)}`, null, onWaiting);
  const data = await response.json();

  if (!response.ok) {
    return { firm_id, status: 'error', existing_contact: null, error: data.error };
  }

  const results = data.results || [];
  if (results.length === 0) {
    return { firm_id, status: 'net_new', existing_contact: null };
  }

  const contact = results[0];
  let status;
  if (contact.status === 'customer') {
    status = 'existing_customer';
  } else if (contact.firm_id !== firm_id) {
    status = 'conflict';
  } else {
    status = 'existing_prospect';
  }

  return { firm_id, status, existing_contact: contact };
}

export async function writeCRM(contactData, onWaiting) {
  const response = await crmRequest('POST', '/api/v1/crm/contacts', contactData, onWaiting);
  const data = await response.json();

  if (response.status === 409) {
    return { success: false, conflict: true, existing_contact: data.existing_contact, message: data.message };
  }

  if (!response.ok) {
    return { success: false, conflict: false, error: data.error || `HTTP ${response.status}` };
  }

  return { success: true, contact: data.contact, crm_id: data.id };
}

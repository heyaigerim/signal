// M1: CSV cleaning, deduplication, and normalization

const STATE_CODES = {
  'alabama': 'AL', 'alaska': 'AK', 'arizona': 'AZ', 'arkansas': 'AR',
  'california': 'CA', 'colorado': 'CO', 'connecticut': 'CT', 'delaware': 'DE',
  'florida': 'FL', 'georgia': 'GA', 'hawaii': 'HI', 'idaho': 'ID',
  'illinois': 'IL', 'indiana': 'IN', 'iowa': 'IA', 'kansas': 'KS',
  'kentucky': 'KY', 'louisiana': 'LA', 'maine': 'ME', 'maryland': 'MD',
  'massachusetts': 'MA', 'michigan': 'MI', 'minnesota': 'MN', 'mississippi': 'MS',
  'missouri': 'MO', 'montana': 'MT', 'nebraska': 'NE', 'nevada': 'NV',
  'new hampshire': 'NH', 'new jersey': 'NJ', 'new mexico': 'NM', 'new york': 'NY',
  'north carolina': 'NC', 'north dakota': 'ND', 'ohio': 'OH', 'oklahoma': 'OK',
  'oregon': 'OR', 'pennsylvania': 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', 'tennessee': 'TN', 'texas': 'TX', 'utah': 'UT',
  'vermont': 'VT', 'virginia': 'VA', 'washington': 'WA', 'west virginia': 'WV',
  'wisconsin': 'WI', 'wyoming': 'WY',
  'district of columbia': 'DC', 'dc': 'DC',
};

const VALID_STATE_CODES = new Set(Object.values(STATE_CODES));

export function normalizeAUM(raw) {
  if (!raw || raw === '' || raw === 'N/A') return null;
  const s = String(raw).trim().replace(/,/g, '');
  // "$1.2B" or "1.2B" → 1200
  const bMatch = s.match(/^\$?([\d.]+)\s*[Bb]/);
  if (bMatch) return parseFloat(bMatch[1]) * 1000;
  // "$378M" or "378M" → 378
  const mMatch = s.match(/^\$?([\d.]+)\s*[Mm]/);
  if (mMatch) return parseFloat(mMatch[1]);
  // "$378" or "378.5" → numeric as millions
  const numMatch = s.match(/^\$?([\d.]+)$/);
  if (numMatch) return parseFloat(numMatch[1]);
  return null;
}

export function normalizeState(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  // Already a 2-letter code (case-insensitive)
  if (s.length === 2) {
    const upper = s.toUpperCase();
    if (VALID_STATE_CODES.has(upper)) return upper;
  }
  // Full state name
  const lower = s.toLowerCase();
  if (STATE_CODES[lower]) return STATE_CODES[lower];
  // Try partial match
  for (const [name, code] of Object.entries(STATE_CODES)) {
    if (name.startsWith(lower) || lower.startsWith(name)) return code;
  }
  return s.toUpperCase().substring(0, 2); // fallback: uppercase first 2 chars
}

export function normalizePhone(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 10) return `(${digits.slice(0,3)}) ${digits.slice(3,6)}-${digits.slice(6)}`;
  if (digits.length === 11 && digits[0] === '1') return `(${digits.slice(1,4)}) ${digits.slice(4,7)}-${digits.slice(7)}`;
  return raw || null;
}

export function isValidEmail(email) {
  if (!email || String(email).trim() === '') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email).trim());
}

export function cleanCSV(rawRows) {
  const knockouts = [];
  const qualityFlags = [];
  const seenEmails = new Map();   // email → first firm_id
  const seenFirmIds = new Set();
  const cleanedFirms = [];

  for (const row of rawRows) {
    const firm_id = String(row.firm_id || '').trim();
    if (!firm_id) continue;

    // Dedup by firm_id
    if (seenFirmIds.has(firm_id)) {
      knockouts.push({
        firm_id,
        firm_name: row.firm_name || firm_id,
        reason: 'duplicate_firm_id',
        confidence: 'high',
      });
      continue;
    }
    seenFirmIds.add(firm_id);

    const firm_name = String(row.firm_name || '').trim();
    const contact_name = String(row.contact_name || '').trim();
    const raw_email = String(row.email || '').trim();
    const email = raw_email.toLowerCase();
    const raw_state = String(row.state || '').trim();
    const raw_aum = String(row.aum_millions || '').trim();
    const raw_phone = String(row.phone || '').trim();
    const fee_model_csv = String(row.fee_model_csv || '').trim().toLowerCase();
    const num_advisors = parseInt(row.num_advisors) || 0;

    // Dedup by email
    if (email && seenEmails.has(email)) {
      knockouts.push({
        firm_id,
        firm_name,
        reason: `duplicate_email:${email} (first seen: firm ${seenEmails.get(email)})`,
        confidence: 'high',
      });
      continue;
    }
    if (email) seenEmails.set(email, firm_id);

    // Missing email — flag but don't knock out yet (agent handles)
    const emailValid = isValidEmail(raw_email);

    // Normalize values
    const normalized_state = normalizeState(raw_state);
    const normalized_aum = normalizeAUM(raw_aum);
    const normalized_phone = normalizePhone(raw_phone);

    // Quality flags
    if (raw_state !== normalized_state && normalized_state) {
      qualityFlags.push({
        firm_id,
        issue: 'state_normalized',
        original: raw_state,
        fixed: normalized_state,
      });
    }

    if (raw_aum !== String(normalized_aum) && normalized_aum !== null) {
      const aumStr = String(normalized_aum);
      if (raw_aum !== aumStr) {
        qualityFlags.push({
          firm_id,
          issue: 'aum_normalized',
          original: raw_aum,
          fixed: aumStr,
        });
      }
    }

    if (!emailValid && raw_email === '') {
      qualityFlags.push({ firm_id, issue: 'missing_email', original: '', fixed: null });
    } else if (!emailValid && raw_email !== '') {
      qualityFlags.push({ firm_id, issue: 'invalid_email', original: raw_email, fixed: null });
    }

    if (raw_phone && normalized_phone && raw_phone !== normalized_phone) {
      qualityFlags.push({
        firm_id,
        issue: 'phone_normalized',
        original: raw_phone,
        fixed: normalized_phone,
      });
    }

    cleanedFirms.push({
      firm_id,
      firm_name,
      contact_name,
      email: emailValid ? email : null,
      email_raw: raw_email,
      phone: normalized_phone,
      num_advisors,
      aum_millions: normalized_aum,
      state: normalized_state,
      city: String(row.city || '').trim(),
      website: String(row.website || '').trim(),
      founded_year: parseInt(row.founded_year) || null,
      fee_model_csv: fee_model_csv || 'unknown',
      firm_type: String(row.firm_type || '').trim(),
    });
  }

  return { cleanedFirms, knockouts, qualityFlags };
}

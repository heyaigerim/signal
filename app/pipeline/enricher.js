// M3: Enrichment API calls with exponential backoff and rate-limit handling

const ENRICH_TOKEN = 'enrich_key_signal_2026';
const BASE_URL = import.meta.env.VITE_MOCK_SERVER_URL || 'http://localhost:5001';

async function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function enrichFirm(firm_id, firm_name, onWaiting) {
  const url = `${BASE_URL}/api/v1/enrich?firm_id=${encodeURIComponent(firm_id)}`;
  const headers = {
    'Authorization': `Bearer ${ENRICH_TOKEN}`,
    'Content-Type': 'application/json',
  };

  let attempt = 0;
  const backoffDelays = [1000, 2000, 4000];

  while (true) {
    let response;
    try {
      response = await fetch(url, { headers });
    } catch (networkErr) {
      if (attempt < backoffDelays.length) {
        if (onWaiting) onWaiting(`Network error enriching ${firm_name}, retrying...`);
        await sleep(backoffDelays[attempt]);
        attempt++;
        continue;
      }
      throw new Error(`Network error after ${attempt + 1} attempts: ${networkErr.message}`);
    }

    if (response.status === 500) {
      if (attempt < backoffDelays.length) {
        if (onWaiting) onWaiting(`API error enriching ${firm_name}, retrying in ${backoffDelays[attempt] / 1000}s...`);
        await sleep(backoffDelays[attempt]);
        attempt++;
        continue;
      }
      return { firm_id, enriched: false, error: 'upstream_unavailable', attempts: attempt + 1 };
    }

    if (response.status === 429) {
      const data = await response.json().catch(() => ({}));
      const waitSec = data.retry_after_seconds || 5;
      if (onWaiting) onWaiting(`waiting for API... (rate limited, ${waitSec}s)`);
      await sleep(waitSec * 1000);
      continue; // don't increment attempt for rate limits
    }

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      return { firm_id, enriched: false, error: data.error || `HTTP ${response.status}`, attempts: attempt + 1 };
    }

    const data = await response.json();
    return { ...data, attempts: attempt + 1 };
  }
}

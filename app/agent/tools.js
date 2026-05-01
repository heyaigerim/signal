import { cleanCSV, isValidEmail } from '../pipeline/cleaner.js';
import { preScore, postScore, applyIcpKnockouts } from '../pipeline/scorer.js';
import { enrichFirm } from '../pipeline/enricher.js';
import { checkCRM, writeCRM } from '../pipeline/crm.js';
import { EMAIL_SYSTEM_PROMPT } from './prompts.js';

export const TOOL_DEFINITIONS = [
  {
    name: 'clean_and_score',
    description: 'Load CSV, deduplicate, normalize AUM/phone/state formats, apply two-pass ICP scoring model. Returns ranked prospect list with quality flags and knockout log.',
    input_schema: {
      type: 'object',
      properties: {
        icp: {
          type: 'object',
          description: 'ICP parameters',
          properties: {
            target_fee_model: { type: 'string', enum: ['fee_only', 'fee_based', 'any'] },
            min_advisors: { type: 'number' },
            max_advisors: { type: 'number' },
            target_states: { type: 'array', items: { type: 'string' } },
          },
        },
      },
      required: [],
    },
  },
  {
    name: 'check_crm',
    description: 'Check CRM for existing contact by firm_id. Returns status: net_new | existing_prospect | existing_customer | conflict.',
    input_schema: {
      type: 'object',
      properties: {
        firm_id: { type: 'string', description: 'Firm ID to look up' },
        firm_name: { type: 'string', description: 'Firm name for logging' },
      },
      required: ['firm_id', 'firm_name'],
    },
  },
  {
    name: 'enrich_firm',
    description: 'Fetch enrichment data for a firm: tech stack, hiring signals, growth trend, compliance status, fee model. Handles retries.',
    input_schema: {
      type: 'object',
      properties: {
        firm_id: { type: 'string' },
        firm_name: { type: 'string' },
      },
      required: ['firm_id', 'firm_name'],
    },
  },
  {
    name: 'write_crm',
    description: 'Write a net-new prospect to CRM. IRREVERSIBLE. Only call after human approval at checkpoint. Returns CRM record ID.',
    input_schema: {
      type: 'object',
      properties: {
        firm_id: { type: 'string' },
        firm_name: { type: 'string' },
        name: { type: 'string', description: 'Contact name' },
        email: { type: 'string' },
        score: { type: 'number' },
        deal_type: { type: 'string', enum: ['consolidation', 'wedge'] },
        notes: { type: 'string' },
      },
      required: ['firm_id', 'firm_name', 'name', 'email'],
    },
  },
  {
    name: 'draft_email',
    description: 'Generate personalized outreach email. Consolidation pitch for firms with AI tools in stack. Wedge pitch for greenfield firms.',
    input_schema: {
      type: 'object',
      properties: {
        firm_id: { type: 'string' },
        firm_name: { type: 'string' },
        contact_name: { type: 'string' },
        num_advisors: { type: 'number' },
        aum_millions: { type: 'number' },
        fee_model: { type: 'string' },
        tech_stack: { type: 'array', items: { type: 'string' } },
        hiring_signals: { type: 'string' },
        deal_type: { type: 'string', enum: ['consolidation', 'wedge'] },
        post_score: { type: 'number' },
        is_enterprise: { type: 'boolean' },
      },
      required: ['firm_id', 'firm_name', 'contact_name', 'deal_type'],
    },
  },
];

export function createToolHandlers(csvData, icp, callbacks) {
  const {
    onScoredFirms,
    onKnockouts,
    onQualityFlags,
    onCrmResult,
    onEnrichment,
    onEmailDraft,
    onWaiting,
    initialScoredFirms,
  } = callbacks;

  // Persist scored firms across checkpoint boundaries
  let _scoredFirms = initialScoredFirms ? [...initialScoredFirms] : [];

  return {
    async clean_and_score({ icp: icpInput }) {
      const effectiveIcp = icpInput || icp;
      const { cleanedFirms, knockouts: cleanKnockouts, qualityFlags } = cleanCSV(csvData);

      // Apply ICP knockouts
      const { eligible, knockouts: icpKnockouts } = applyIcpKnockouts(cleanedFirms, effectiveIcp);
      const allKnockouts = [...cleanKnockouts, ...icpKnockouts];

      // Pre-score all eligible firms
      const scoredFirms = eligible.map(firm => {
        const { pre_score, score_breakdown } = preScore(firm, effectiveIcp);
        return { ...firm, pre_score, score_breakdown, post_score: null, crm_status: null };
      });

      // Sort by pre_score desc
      scoredFirms.sort((a, b) => b.pre_score - a.pre_score);

      _scoredFirms = scoredFirms;
      if (onKnockouts) onKnockouts(allKnockouts);
      if (onQualityFlags) onQualityFlags(qualityFlags);
      if (onScoredFirms) onScoredFirms(scoredFirms);

      return {
        total_in: csvData.length,
        total_clean: eligible.length,
        total_knocked_out: allKnockouts.length,
        knockouts: allKnockouts,
        quality_flags: qualityFlags,
        scored_firms: scoredFirms.slice(0, 30).map(f => ({
          firm_id: f.firm_id,
          firm_name: f.firm_name,
          email: f.email,
          num_advisors: f.num_advisors,
          aum_millions: f.aum_millions,
          state: f.state,
          fee_model_csv: f.fee_model_csv,
          pre_score: f.pre_score,
          score_breakdown: f.score_breakdown,
        })),
      };
    },

    async check_crm({ firm_id, firm_name }) {
      const result = await checkCRM(firm_id, firm_name, onWaiting);

      // Update the firm's CRM status in scoredFirms
      const firmIdx = _scoredFirms.findIndex(f => f.firm_id === firm_id);
      if (firmIdx !== -1) {
        _scoredFirms[firmIdx] = { ..._scoredFirms[firmIdx], crm_status: result.status };
        if (onScoredFirms) onScoredFirms([..._scoredFirms]);
      }
      if (onCrmResult) onCrmResult(firm_id, result);

      return result;
    },

    async enrich_firm({ firm_id, firm_name }) {
      const enrichResult = await enrichFirm(firm_id, firm_name, onWaiting);

      if (!enrichResult.enriched || enrichResult.error) {
        return { firm_id, enriched: false, error: enrichResult.error };
      }

      const enrichData = enrichResult.data;

      // Find the firm in scoredFirms
      const firm = _scoredFirms.find(f => f.firm_id === firm_id);
      if (!firm) {
        return { firm_id, enriched: true, data: enrichData, post_score: 0, score_delta: 0, deal_type: 'wedge' };
      }

      const postResult = postScore(firm, enrichData);

      if (postResult.knockout) {
        // Add to knockouts
        if (onKnockouts) {
          // Return knockout info so agent can handle it
        }
        const result = {
          firm_id,
          enriched: true,
          data: enrichData,
          post_score: 0,
          score_delta: -firm.pre_score,
          deal_type: null,
          knockout: true,
          knockout_reason: postResult.reason,
          score_breakdown: null,
        };
        if (onEnrichment) onEnrichment(firm_id, result);
        return result;
      }

      const score_delta = postResult.post_score - firm.pre_score;
      const enrichedResult = {
        firm_id,
        enriched: true,
        data: enrichData,
        post_score: postResult.post_score,
        score_delta,
        deal_type: postResult.deal_type,
        score_breakdown: {
          ...postResult.score_breakdown,
          total: postResult.post_score,
          pre_score: firm.pre_score,
          score_delta,
          deal_type: postResult.deal_type,
        },
      };

      // Update scoredFirms with post-enrichment data
      const firmIdx = _scoredFirms.findIndex(f => f.firm_id === firm_id);
      if (firmIdx !== -1) {
        _scoredFirms[firmIdx] = {
          ..._scoredFirms[firmIdx],
          post_score: postResult.post_score,
          score_delta,
          deal_type: postResult.deal_type,
          score_breakdown: enrichedResult.score_breakdown,
          enrichment_data: enrichData,
        };
        // Re-sort by post_score (falling back to pre_score)
        _scoredFirms.sort((a, b) => (b.post_score ?? b.pre_score) - (a.post_score ?? a.pre_score));
        if (onScoredFirms) onScoredFirms([..._scoredFirms]);
      }

      if (onEnrichment) onEnrichment(firm_id, enrichedResult);
      return enrichedResult;
    },

    async write_crm({ firm_id, firm_name, name, email, score, deal_type, notes }) {
      const contactData = {
        firm_id,
        firm_name,
        name: name || 'Unknown Contact',
        email: email || '',
        score,
        deal_type,
        notes: notes || '',
        status: 'prospect',
        stage: 'new_lead',
        tags: ['signal_pipeline', deal_type || 'unknown'],
      };
      const result = await writeCRM(contactData, onWaiting);
      return result;
    },

    async draft_email({ firm_id, firm_name, contact_name, num_advisors, aum_millions, fee_model, tech_stack, hiring_signals, deal_type, post_score, is_enterprise }) {
      const isEnterprise = is_enterprise ?? (num_advisors >= 20);

      const userMessage = `Generate a personalized cold outreach email for this prospect:

Firm: ${firm_name}
Contact: ${contact_name}
Advisors: ${num_advisors}
AUM: $${aum_millions}M
Fee model: ${fee_model}
Tech stack: ${(tech_stack || []).join(', ') || 'unknown'}
Hiring signals: ${hiring_signals || 'none'}
Deal type: ${deal_type} (${deal_type === 'consolidation' ? 'they use AI tools — replace/consolidate' : 'no AI tools — wedge with time savings'})
Score: ${post_score}/100
Enterprise: ${isEnterprise ? 'yes (30-min meeting CTA)' : 'no (15-min call CTA)'}`;

      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': import.meta.env.VITE_ANTHROPIC_API_KEY,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6',
          max_tokens: 1024,
          system: EMAIL_SYSTEM_PROMPT,
          messages: [{ role: 'user', content: userMessage }],
        }),
      });

      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(`Email generation failed: ${err.error?.message || response.status}`);
      }

      const data = await response.json();
      const text = data.content[0]?.text || '';

      // Parse JSON from response
      let parsed;
      try {
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        parsed = JSON.parse(jsonMatch ? jsonMatch[0] : text);
      } catch {
        parsed = {
          subject: `Quick question for ${firm_name}`,
          body: text,
          pitch_angle: deal_type,
          send_mode: isEnterprise ? 'manual_send' : 'auto',
          confidence: 'medium',
        };
      }

      const draft = {
        firm_id,
        firm_name,
        contact_name,
        subject: parsed.subject || '',
        body: parsed.body || '',
        pitch_angle: parsed.pitch_angle || deal_type,
        send_mode: isEnterprise ? 'manual_send' : (parsed.send_mode || 'auto'),
        confidence: parsed.confidence || 'medium',
        post_score,
        deal_type,
        approved: false,
      };

      if (onEmailDraft) onEmailDraft(draft);
      return draft;
    },
  };
}

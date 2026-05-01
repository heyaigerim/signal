// M2: Two-pass ICP scoring model

const AI_TOOLS = new Set(['Amplemarket', 'Lavender', 'Regie', 'Persado', 'Writer']);

function calcRevenuePotential(numAdvisors, feeModel) {
  const n = Math.max(0, parseInt(numAdvisors) || 0);
  const acv = feeModel === 'fee_only' ? 125 : feeModel === 'fee_based' ? 75 : 50;
  const arr = n * acv;
  const sweetSpot = n >= 3 && n <= 15;
  // Scale relative to 20 fee_only advisors = 2500 max ARR
  const base = Math.min(22, (arr / 2500) * 25);
  const score = sweetSpot ? Math.min(25, base + 3) : base;
  return Math.round(Math.max(0, score));
}

function calcFeeModel(feeModel) {
  switch (feeModel) {
    case 'fee_only': return 20;
    case 'fee_based': return 12;
    case 'commission_hybrid': return 4;
    default: return 2;
  }
}

function calcReachability(email, enrichmentData) {
  let score = email ? 6 : 0;
  if (enrichmentData) {
    const social = enrichmentData.social_presence || {};
    const followers = social.linkedin_followers || 0;
    if (followers > 5000) score += 4;
    else if (followers > 1000) score += 2;
    else if (followers > 100) score += 1;
    if ((social.conference_appearances_12mo || 0) > 3) score += 1;
  }
  return Math.min(10, score);
}

function calcAICompetitor(techStack) {
  if (!techStack || techStack.length === 0) return 0;
  return techStack.some(t => AI_TOOLS.has(t)) ? 20 : 0;
}

function calcGrowthHiring(enrichmentData) {
  if (!enrichmentData) return 0;
  let score = 0;
  if (enrichmentData.growth_trend === 'growing') score += 8;
  switch (enrichmentData.hiring_signals) {
    case 'posted_multiple_roles': score += 7; break;
    case 'posted_ops_role': score += 5; break;
    case 'posted_sales_role': score += 3; break;
    default: break;
  }
  return Math.min(15, score);
}

function calcCompliance(complianceStatus) {
  switch (complianceStatus) {
    case 'clean': return 10;
    case 'minor_issue': return 4;
    case 'under_review': return -999; // knockout sentinel
    default: return 0;
  }
}

export function preScore(firm, icp) {
  const feeModel = firm.fee_model_csv;
  const revenuePotential = calcRevenuePotential(firm.num_advisors, feeModel);
  const feeModelScore = calcFeeModel(feeModel);
  const reachability = calcReachability(firm.email, null);

  // ICP fit bonus: target states and fee model
  let icpBonus = 0;
  if (icp.target_states && icp.target_states.length > 0) {
    if (icp.target_states.includes(firm.state)) icpBonus += 2;
  }
  if (icp.target_fee_model && icp.target_fee_model !== 'any') {
    if (firm.fee_model_csv === icp.target_fee_model) icpBonus += 2;
  }
  if (firm.num_advisors >= (icp.min_advisors || 0) && firm.num_advisors <= (icp.max_advisors || 999)) {
    icpBonus += 1;
  }

  const score_breakdown = {
    revenue_potential: { score: revenuePotential, max: 25, source: 'csv' },
    fee_model: { score: feeModelScore, max: 20, source: 'csv' },
    ai_competitor: { score: 0, max: 20, source: 'enrichment' },
    growth_hiring: { score: 0, max: 15, source: 'enrichment' },
    compliance: { score: 0, max: 10, source: 'enrichment' },
    reachability: { score: reachability, max: 10, source: 'csv' },
  };

  const total = revenuePotential + feeModelScore + reachability + icpBonus;
  return { pre_score: total, score_breakdown };
}

export function postScore(firm, enrichmentData) {
  const feeModel = enrichmentData.fee_model || firm.fee_model_csv;
  const techStack = enrichmentData.tech_stack || [];
  const complianceStatus = enrichmentData.compliance_status || 'clean';

  const revenuePotential = calcRevenuePotential(firm.num_advisors, feeModel);
  const feeModelScore = calcFeeModel(feeModel);
  const aiCompetitor = calcAICompetitor(techStack);
  const growthHiring = calcGrowthHiring(enrichmentData);
  const complianceScore = calcCompliance(complianceStatus);
  const reachability = calcReachability(firm.email, enrichmentData);

  if (complianceScore === -999) {
    return { knockout: true, reason: 'compliance_under_review', post_score: 0, score_breakdown: null };
  }

  const score_breakdown = {
    revenue_potential: { score: revenuePotential, max: 25, source: 'csv' },
    fee_model: { score: feeModelScore, max: 20, source: 'enrichment' },
    ai_competitor: { score: aiCompetitor, max: 20, source: 'enrichment' },
    growth_hiring: { score: growthHiring, max: 15, source: 'enrichment' },
    compliance: { score: complianceScore, max: 10, source: 'enrichment' },
    reachability: { score: reachability, max: 10, source: 'csv+enrichment' },
  };

  const total = revenuePotential + feeModelScore + aiCompetitor + growthHiring + complianceScore + reachability;
  const deal_type = aiCompetitor > 0 ? 'consolidation' : 'wedge';

  return { knockout: false, post_score: total, score_breakdown, deal_type };
}

export function applyIcpKnockouts(firms, icp) {
  const knockouts = [];
  const eligible = [];

  for (const firm of firms) {
    const reasons = [];
    if (icp.min_advisors && firm.num_advisors < icp.min_advisors) {
      reasons.push(`advisors (${firm.num_advisors}) below minimum (${icp.min_advisors})`);
    }
    if (icp.max_advisors && firm.num_advisors > icp.max_advisors) {
      reasons.push(`advisors (${firm.num_advisors}) above maximum (${icp.max_advisors})`);
    }
    if (icp.target_fee_model && icp.target_fee_model !== 'any' && firm.fee_model_csv !== icp.target_fee_model) {
      reasons.push(`fee model mismatch (${firm.fee_model_csv} ≠ ${icp.target_fee_model})`);
    }

    if (reasons.length > 0) {
      knockouts.push({
        firm_id: firm.firm_id,
        firm_name: firm.firm_name,
        reason: `icp_mismatch: ${reasons.join('; ')}`,
        confidence: 'high',
      });
    } else {
      eligible.push(firm);
    }
  }

  return { eligible, knockouts };
}

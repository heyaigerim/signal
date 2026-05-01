import { useState } from 'react';

const DIMS = [
  { key: 'revenue_potential', label: 'Revenue Potential', max: 25 },
  { key: 'fee_model',         label: 'Fee Model',         max: 20 },
  { key: 'ai_competitor',     label: 'AI Competitor',     max: 20 },
  { key: 'growth_hiring',     label: 'Growth & Hiring',   max: 15 },
  { key: 'compliance',        label: 'Compliance',        max: 10 },
  { key: 'reachability',      label: 'Reachability',      max: 10 },
];

function barColor(score, max) {
  const p = score / max;
  if (p >= 0.8) return '#10b981';
  if (p >= 0.4) return '#f59e0b';
  return '#ef4444';
}

export default function ScoreBreakdown({ breakdown, preScore }) {
  const [weights, setWeights] = useState(Object.fromEntries(DIMS.map(d => [d.key, 1])));

  if (!breakdown) {
    return <div className="px-4 py-3 border-t border-gray-50 text-gray-300 text-[12px]">Enrichment pending.</div>;
  }

  const weightedTotal = DIMS.reduce((s, d) => {
    const dim = breakdown[d.key];
    return dim ? s + dim.score * weights[d.key] : s;
  }, 0);
  const hasCustom = Object.values(weights).some(w => w !== 1);
  const resetWeights = () => setWeights(Object.fromEntries(DIMS.map(d => [d.key, 1])));

  return (
    <div className="px-4 py-3 border-t border-gray-50 space-y-2.5 bg-gray-50/50">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-gray-400 font-medium">Score Breakdown</span>
        <div className="flex items-center gap-3">
          {preScore != null && breakdown.total != null && (
            <span className="text-[11px] text-gray-400">
              pre: {preScore} → post: <span className="font-semibold text-gray-700">{breakdown.total}</span>
              {breakdown.score_delta != null && (
                <span className={`ml-1 font-medium ${breakdown.score_delta >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                  ({breakdown.score_delta >= 0 ? '+' : ''}{breakdown.score_delta})
                </span>
              )}
            </span>
          )}
          {hasCustom && (
            <button onClick={resetWeights} className="text-[11px] text-blue-500 hover:text-blue-700">Reset</button>
          )}
        </div>
      </div>

      {DIMS.map(dim => {
        const d = breakdown[dim.key];
        if (!d) return null;
        const { score, max, source } = d;
        const pct = Math.min(100, (score / max) * 100);
        const color = barColor(score, max);
        const weighted = Math.round(score * weights[dim.key]);

        return (
          <div key={dim.key} className="space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-gray-500 w-32 flex-shrink-0">{dim.label}</span>
              <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
              </div>
              <span className="text-[11px] font-mono text-gray-600 w-10 text-right flex-shrink-0">
                {weights[dim.key] !== 1 ? weighted : score}/{max}
              </span>
              <span className={`badge text-[9px] flex-shrink-0 ${source?.includes('enrichment') ? 'badge-purple' : 'badge-blue'}`}>
                {source?.includes('enrichment') ? 'API' : 'CSV'}
              </span>
              <div className="flex items-center gap-1 flex-shrink-0">
                <span className="text-[9px] text-gray-300">×{weights[dim.key].toFixed(1)}</span>
                <input
                  type="range" min="0" max="2" step="0.1" value={weights[dim.key]}
                  onChange={e => setWeights(p => ({ ...p, [dim.key]: parseFloat(e.target.value) }))}
                  className="w-14 h-1 accent-blue-500"
                />
              </div>
            </div>
          </div>
        );
      })}

      {hasCustom && (
        <div className="pt-1.5 border-t border-gray-100 flex items-center justify-between">
          <span className="text-[11px] text-gray-400">Weighted total</span>
          <span className="text-[11px] font-semibold text-blue-600 font-mono">{Math.round(weightedTotal)} / 100</span>
        </div>
      )}
    </div>
  );
}

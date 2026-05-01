import { useState, useCallback } from 'react';
import Papa from 'papaparse';
import ScoreBreakdown from './ScoreBreakdown.jsx';
import EmailCard from './EmailCard.jsx';

// ── Config stage ──────────────────────────────────────────────────────────────

function ServerStatus({ healthy }) {
  if (healthy === null) return <span className="text-[11px] text-gray-400">Checking server…</span>;
  if (healthy) return (
    <span className="flex items-center gap-1.5 text-[11px] text-emerald-600 font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
      Mock server online
    </span>
  );
  return (
    <span className="flex items-center gap-1.5 text-[11px] text-red-500 font-medium">
      <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
      Mock server offline — run: python mock_server.py
    </span>
  );
}

function ConfigStage({ icp, onIcpChange, onCsvLoad, csvLoaded, serverHealthy, onRun, isRunning }) {
  const US_STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];

  const handleDrop = useCallback(e => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (!file?.name.endsWith('.csv')) return;
    Papa.parse(file, { header: true, skipEmptyLines: true, complete: r => onCsvLoad(r.data, file.name) });
  }, [onCsvLoad]);

  const handleFile = useCallback(e => {
    const file = e.target.files[0];
    if (!file) return;
    Papa.parse(file, { header: true, skipEmptyLines: true, complete: r => onCsvLoad(r.data, file.name) });
  }, [onCsvLoad]);

  const addState = code => {
    if (!icp.target_states.includes(code))
      onIcpChange({ ...icp, target_states: [...icp.target_states, code] });
  };
  const removeState = code => onIcpChange({ ...icp, target_states: icp.target_states.filter(s => s !== code) });

  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-5">

      {/* CSV Upload */}
      <div>
        <label className="text-[11px] text-gray-700 font-bold uppercase tracking-wider mb-2 block">Prospect CSV</label>
        <div
          onClick={() => document.getElementById('csv-input').click()}
          onDrop={handleDrop} onDragOver={e => e.preventDefault()}
          className="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center hover:border-blue-300 hover:bg-blue-50/30 transition-colors cursor-pointer"
        >
          {csvLoaded ? (
            <div className="flex items-center justify-center gap-2 text-emerald-600">
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-[13px] font-medium">{csvLoaded}</span>
            </div>
          ) : (
            <div>
              <svg className="w-7 h-7 mx-auto mb-2 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <p className="text-[13px] text-gray-500">Drop .csv here or <span className="text-blue-600 font-medium">browse</span></p>
            </div>
          )}
          <input id="csv-input" type="file" accept=".csv" className="hidden" onChange={handleFile} />
        </div>
      </div>

      {/* ICP Parameters */}
      <div className="space-y-4">
        <label className="text-[11px] text-gray-700 font-bold uppercase tracking-wider block">ICP Parameters</label>

        <div>
          <label className="text-[12px] text-gray-700 font-semibold mb-1.5 block">Fee Model Target</label>
          <select value={icp.target_fee_model} onChange={e => onIcpChange({ ...icp, target_fee_model: e.target.value })}
            className="input-light">
            <option value="fee_only">Fee Only</option>
            <option value="fee_based">Fee Based</option>
            <option value="any">Any</option>
          </select>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[12px] text-gray-700 font-semibold mb-1.5 block">Min Advisors</label>
            <input type="number" value={icp.min_advisors} min={1}
              onChange={e => onIcpChange({ ...icp, min_advisors: parseInt(e.target.value) || 1 })}
              className="input-light" />
          </div>
          <div>
            <label className="text-[12px] text-gray-700 font-semibold mb-1.5 block">Max Advisors</label>
            <input type="number" value={icp.max_advisors} min={1}
              onChange={e => onIcpChange({ ...icp, max_advisors: parseInt(e.target.value) || 100 })}
              className="input-light" />
          </div>
        </div>

        <div>
          <label className="text-[12px] text-gray-700 font-semibold mb-1.5 block">Target States (optional)</label>
          <select value="" onChange={e => { if (e.target.value) addState(e.target.value); e.target.value = ''; }}
            className="input-light mb-2">
            <option value="">Add state…</option>
            {US_STATES.filter(s => !icp.target_states.includes(s)).map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <div className="flex flex-wrap gap-1.5">
            {icp.target_states.map(s => (
              <span key={s} className="badge badge-blue">
                {s} <button onClick={() => removeState(s)} className="ml-1 hover:text-red-500">×</button>
              </span>
            ))}
            {icp.target_states.length === 0 && <span className="text-[11px] text-gray-300 italic">All states</span>}
          </div>
        </div>
      </div>

      {/* Run */}
      <div className="pt-2 border-t border-gray-200">
        <div className="mb-3"><ServerStatus healthy={serverHealthy} /></div>
        <button onClick={onRun} disabled={!csvLoaded || !serverHealthy || isRunning} className="btn-primary w-full py-3 text-[14px] font-semibold">
          {isRunning ? (
            <span className="flex items-center justify-center gap-2">
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              Pipeline Running…
            </span>
          ) : !csvLoaded ? 'Upload CSV to start'
            : !serverHealthy ? 'Start mock server first'
            : 'Run Pipeline'}
        </button>
      </div>
    </div>
  );
}

// ── Cleaning stage ─────────────────────────────────────────────────────────────

function CleaningStage({ knockouts, qualityFlags, total, onOverride }) {
  const retained = total - knockouts.filter(k => !k.overridden).length;
  return (
    <div className="flex-1 overflow-y-auto p-5 space-y-5">
      {/* Metric pills */}
      <div className="space-y-2">
        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-1">M1 — Data Cleaning</div>
        <div className="flex gap-2 flex-wrap">
          <span className="pill-m1">{retained} records retained</span>
        </div>
        <p className="text-[11px] text-gray-400">
          {knockouts.filter(k => !k.overridden).length} knocked out · {qualityFlags.length} quality flags applied
        </p>
      </div>

      {/* Quality flags */}
      {qualityFlags.length > 0 && (
        <div>
          <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">Quality Flags</h3>
          <div className="space-y-1">
            {qualityFlags.slice(0, 12).map((f, i) => (
              <div key={i} className="flex items-center gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-100 text-[11px]">
                <span className="badge badge-amber text-[9px] flex-shrink-0">{f.issue.replace(/_/g, ' ')}</span>
                {f.original && <span className="text-gray-400 line-through truncate max-w-[100px]">{f.original}</span>}
                {f.fixed && <span className="text-amber-700 font-medium">→ {f.fixed}</span>}
              </div>
            ))}
            {qualityFlags.length > 12 && <p className="text-[11px] text-gray-300 pl-2">+{qualityFlags.length - 12} more</p>}
          </div>
        </div>
      )}

      {/* Knockout log */}
      {knockouts.length > 0 && (
        <div>
          <h3 className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider mb-2">Knockout Log</h3>
          <div className="space-y-1">
            {knockouts.map((ko, i) => (
              <div key={i} className="flex items-start gap-2 px-3 py-2 rounded-lg border border-gray-100 bg-white text-[11px]">
                <div className="flex-1 min-w-0">
                  <div className={`font-medium truncate ${ko.overridden ? 'line-through text-gray-300' : 'text-gray-700'}`}>{ko.firm_name || ko.firm_id}</div>
                  <div className="text-gray-400 text-[10px] mt-0.5 leading-snug">{ko.reason?.replace('icp_mismatch: ', '')}</div>
                </div>
                {ko.overridden
                  ? <span className="text-emerald-500 flex-shrink-0 text-[10px]">restored</span>
                  : <button onClick={() => onOverride(ko.firm_id)}
                      className="text-blue-500 hover:text-blue-700 flex-shrink-0 border border-blue-100 rounded px-1.5 py-0.5 text-[10px] hover:bg-blue-50">
                      restore
                    </button>
                }
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Scoring + Enrichment stage ─────────────────────────────────────────────────

function ScoringStage({ scoredFirms }) {
  const [expandedId, setExpandedId] = useState(null);
  const toggle = id => setExpandedId(p => p === id ? null : id);

  const enriched = scoredFirms.filter(f => f.post_score != null).length;
  const netNew   = scoredFirms.filter(f => f.crm_status === 'net_new').length;

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Metric bar */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3 flex-wrap">
        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mr-1">M2/M3</div>
        {enriched > 0 && <span className="pill-m2">{enriched} enriched</span>}
        {netNew > 0   && <span className="pill-m3">{netNew} net-new</span>}
        <span className="text-[11px] text-gray-400 ml-auto">{scoredFirms.length} firms</span>
      </div>

      {/* Table */}
      <div className="flex-1 overflow-y-auto">
        <table className="w-full text-[11px]">
          <thead className="sticky top-0 bg-white border-b border-gray-100">
            <tr>
              {['#', 'Firm', 'Score', 'Δ', 'Type', 'CRM', 'State', 'Adv', 'AUM'].map(h => (
                <th key={h} className="px-3 py-2.5 text-left text-[10px] text-gray-400 font-semibold uppercase tracking-wider whitespace-nowrap">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {scoredFirms.map((firm, idx) => {
              const expanded = expandedId === firm.firm_id;
              const score  = firm.post_score ?? firm.pre_score;
              const delta  = firm.score_delta;

              return [
                <tr key={firm.firm_id} onClick={() => toggle(firm.firm_id)}
                  className={`border-b border-gray-50 hover:bg-blue-50/30 cursor-pointer transition-colors ${expanded ? 'bg-blue-50/20' : ''}`}>
                  <td className="px-3 py-2.5 text-gray-300">{idx + 1}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-gray-800 truncate max-w-[130px]">{firm.firm_name}</div>
                    <div className="text-[10px] text-gray-300 truncate">{firm.email || '—'}</div>
                  </td>
                  <td className="px-3 py-2.5">
                    {firm.post_score != null ? (
                      <div className="flex items-baseline gap-1">
                        <span className="font-bold text-gray-900">{firm.post_score}</span>
                        {firm.pre_score !== firm.post_score && (
                          <span className="text-gray-300 line-through text-[10px]">{firm.pre_score}</span>
                        )}
                      </div>
                    ) : <span className="text-gray-500">{firm.pre_score}</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    {delta != null
                      ? <span className={`font-semibold ${delta >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>{delta >= 0 ? '+' : ''}{delta}</span>
                      : <span className="text-gray-200">—</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    {firm.deal_type === 'consolidation' && <span className="badge badge-blue text-[9px]">Consol.</span>}
                    {firm.deal_type === 'wedge'         && <span className="badge badge-purple text-[9px]">Wedge</span>}
                    {!firm.deal_type                   && <span className="text-gray-200">—</span>}
                  </td>
                  <td className="px-3 py-2.5">
                    {firm.crm_status === 'net_new'            && <span className="badge badge-green text-[9px]">Net-New</span>}
                    {firm.crm_status === 'existing_prospect'  && <span className="badge badge-gray text-[9px]">Prospect</span>}
                    {firm.crm_status === 'existing_customer'  && <span className="badge badge-gray text-[9px]">Customer</span>}
                    {firm.crm_status === 'conflict'           && <span className="badge badge-amber text-[9px]">Conflict</span>}
                    {!firm.crm_status                         && <span className="text-gray-200">—</span>}
                  </td>
                  <td className="px-3 py-2.5 text-gray-500">{firm.state || '—'}</td>
                  <td className="px-3 py-2.5 text-gray-500">{firm.num_advisors}</td>
                  <td className="px-3 py-2.5 text-gray-500">{firm.aum_millions != null ? `$${Math.round(firm.aum_millions)}M` : '—'}</td>
                </tr>,
                expanded && (
                  <tr key={`${firm.firm_id}-bd`}>
                    <td colSpan={9} className="p-0">
                      <ScoreBreakdown breakdown={firm.score_breakdown} preScore={firm.pre_score} />
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Email stage ────────────────────────────────────────────────────────────────

function EmailStage({ emailDrafts, onApprove, onSkip, onRegenerate }) {
  const approved = emailDrafts.filter(d => d.approved).length;
  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="px-5 py-4 border-b border-gray-100 flex items-center gap-3">
        <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mr-1">M4</div>
        {emailDrafts.length > 0 && <span className="pill-m4">{emailDrafts.length} emails drafted</span>}
        {approved > 0 && <span className="badge badge-green ml-auto">{approved} queued</span>}
      </div>
      <div className="flex-1 overflow-y-auto p-5 space-y-3">
        {emailDrafts.map(d => (
          <EmailCard key={d.firm_id} draft={d} onApprove={onApprove} onSkip={onSkip} onRegenerate={onRegenerate} />
        ))}
      </div>
    </div>
  );
}

// ── Done stage ─────────────────────────────────────────────────────────────────

function DoneStage({ scoredFirms, emailDrafts }) {
  const sent      = emailDrafts.filter(d => d.approved).length;
  const skipped   = emailDrafts.filter(d => d.skipped).length;
  const crmWrites = scoredFirms.filter(f => f.crm_status === 'net_new').length;

  return (
    <div className="flex-1 flex items-center justify-center p-8">
      <div className="text-center space-y-5">
        <div className="w-14 h-14 rounded-full bg-emerald-50 border-2 border-emerald-200 flex items-center justify-center mx-auto">
          <svg className="w-7 h-7 text-emerald-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
        <div>
          <h2 className="text-[17px] font-bold text-gray-900">Pipeline Complete</h2>
          <p className="text-[13px] text-gray-400 mt-1">Signal has processed your prospect list.</p>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div className="p-4 rounded-xl border border-gray-100 bg-white shadow-sm text-center">
            <div className="text-[24px] font-bold text-gray-900">{crmWrites}</div>
            <div className="text-[11px] text-gray-400 mt-0.5">CRM Entries</div>
          </div>
          <div className="p-4 rounded-xl border border-emerald-100 bg-emerald-50 text-center">
            <div className="text-[24px] font-bold text-emerald-600">{sent}</div>
            <div className="text-[11px] text-emerald-500 mt-0.5">Emails Queued</div>
          </div>
          <div className="p-4 rounded-xl border border-gray-100 bg-white shadow-sm text-center">
            <div className="text-[24px] font-bold text-gray-400">{skipped}</div>
            <div className="text-[11px] text-gray-400 mt-0.5">Skipped</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main DataPanel ─────────────────────────────────────────────────────────────

export default function DataPanel({
  stage, icp, onIcpChange, onCsvLoad, csvFileName, serverHealthy, onRun, isRunning,
  knockouts, qualityFlags, scoredFirms, emailDrafts,
  onApproveEmail, onSkipEmail, onRegenerateEmail, onOverrideKnockout,
}) {
  const stageLabel = {
    config:    'Configuration',
    cleaning:  'M1 — Clean & Score',
    scoring:   'M2 — Score & Enrich',
    enriching: 'M3 — Enriching',
    email:     'M4 — Email Review',
    done:      'Complete',
  }[stage] || stage;

  return (
    <div className="panel h-full">
      <div className="panel-header">
        <span className="panel-title">{stageLabel}</span>
        {stage === 'config' && serverHealthy && csvFileName && (
          <span className="badge badge-green text-[10px]">ready</span>
        )}
        {(stage === 'scoring' || stage === 'enriching') && scoredFirms.length > 0 && (
          <span className="text-[11px] text-gray-400">{scoredFirms.length} firms ranked</span>
        )}
      </div>

      {stage === 'config'    && <ConfigStage icp={icp} onIcpChange={onIcpChange} onCsvLoad={onCsvLoad} csvLoaded={csvFileName} serverHealthy={serverHealthy} onRun={onRun} isRunning={isRunning} />}
      {stage === 'cleaning'  && <CleaningStage knockouts={knockouts} qualityFlags={qualityFlags} total={151} onOverride={onOverrideKnockout} />}
      {(stage === 'scoring' || stage === 'enriching') && <ScoringStage scoredFirms={scoredFirms} />}
      {stage === 'email'     && <EmailStage emailDrafts={emailDrafts} onApprove={onApproveEmail} onSkip={onSkipEmail} onRegenerate={onRegenerateEmail} />}
      {stage === 'done'      && <DoneStage scoredFirms={scoredFirms} emailDrafts={emailDrafts} />}
    </div>
  );
}

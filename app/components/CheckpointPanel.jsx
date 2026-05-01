import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const CP_META = {
  cp1: { label: 'M1', accent: '#4f7ef4', bg: 'rgba(79,126,244,0.07)',  border: 'rgba(79,126,244,0.20)' },
  cp2: { label: 'M2', accent: '#8b5cf6', bg: 'rgba(139,92,246,0.07)', border: 'rgba(139,92,246,0.20)' },
  cp3: { label: 'M3', accent: '#f59e0b', bg: 'rgba(245,158,11,0.07)', border: 'rgba(245,158,11,0.20)' },
};

function ConfidenceBadge({ level }) {
  const map = { high: 'badge-green', medium: 'badge-amber', low: 'badge-red' };
  return <span className={`badge ${map[level] || 'badge-gray'} capitalize`}>{level}</span>;
}

// ── CP1 ──────────────────────────────────────────────────────────────────────
function CP1Content({ knockouts, onOverride }) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[12px] text-gray-500">{knockouts.filter(k => !k.overridden).length} firms excluded</span>
        {knockouts.some(k => k.overridden) && (
          <span className="text-[11px] text-emerald-600">{knockouts.filter(k => k.overridden).length} restored</span>
        )}
      </div>
      <div className="space-y-1 max-h-64 overflow-y-auto">
        {knockouts.map(ko => (
          <div key={ko.firm_id} className={`flex items-start gap-2 px-3 py-2 rounded-lg border text-[12px] ${
            ko.overridden ? 'border-emerald-100 bg-emerald-50/60' : 'border-gray-100 bg-gray-50/60'
          }`}>
            <div className="flex-1 min-w-0">
              <div className={`font-medium truncate ${ko.overridden ? 'text-emerald-600 line-through' : 'text-gray-800'}`}>
                {ko.firm_name || ko.firm_id}
              </div>
              <div className="text-[10px] text-gray-400 mt-0.5 leading-snug">
                {ko.reason?.replace('icp_mismatch: ', '')}
              </div>
            </div>
            {ko.overridden
              ? <span className="text-[10px] text-emerald-500 flex-shrink-0 mt-0.5">restored</span>
              : <button onClick={() => onOverride(ko.firm_id)}
                  className="text-[10px] text-blue-500 hover:text-blue-700 flex-shrink-0 mt-0.5 border border-blue-200 rounded px-1.5 py-0.5 hover:bg-blue-50">
                  restore
                </button>
            }
          </div>
        ))}
      </div>
    </div>
  );
}

// ── CP2 ──────────────────────────────────────────────────────────────────────
function CP2Content({ firms, excluded, onToggle }) {
  const netNew = firms.filter(f => f.crm_status === 'net_new');
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[12px] text-gray-500">{netNew.length} net-new firms</span>
        <span className="text-[11px] text-purple-600">{netNew.length - excluded.size} selected</span>
      </div>
      <div className="space-y-1 max-h-64 overflow-y-auto">
        {netNew.map(firm => {
          const out = excluded.has(firm.firm_id);
          return (
            <label key={firm.firm_id} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
              out ? 'border-gray-100 bg-gray-50/40 opacity-50' : 'border-gray-100 bg-white/80 hover:bg-blue-50/40'
            }`}>
              <input type="checkbox" checked={!out} onChange={() => onToggle(firm.firm_id)} className="accent-blue-500 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className={`text-[12px] font-medium truncate ${out ? 'line-through text-gray-400' : 'text-gray-800'}`}>
                  {firm.firm_name}
                </div>
                <div className="text-[10px] text-gray-400 mt-0.5">
                  {firm.state} · {firm.num_advisors} adv · score {firm.post_score ?? firm.pre_score}
                </div>
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}

// ── CP3 email cards ───────────────────────────────────────────────────────────
function EmailCard({ draft, onApprove, onSkip }) {
  if (draft.approved) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-100">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0" />
        <span className="text-[12px] font-medium text-emerald-700 flex-1 truncate">{draft.firm_name}</span>
        <span className="text-[10px] text-emerald-500">queued</span>
      </div>
    );
  }
  if (draft.skipped) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-gray-50 border border-gray-100 opacity-50">
        <span className="text-[12px] text-gray-400 line-through flex-1 truncate">{draft.firm_name}</span>
        <span className="text-[10px] text-gray-400">skipped</span>
      </div>
    );
  }

  const dealColor = draft.deal_type === 'consolidation' ? '#4f7ef4' : '#8b5cf6';
  const dealLabel = draft.deal_type === 'consolidation' ? 'consolidation' : 'wedge';
  const sendColor = draft.send_mode === 'manual_send' ? '#f59e0b' : '#10b981';
  const sendLabel = draft.send_mode === 'manual_send' ? 'manual' : 'auto';

  return (
    <div className="rounded-xl border border-gray-100 bg-white/90 overflow-hidden shadow-sm">
      <div className="px-3 pt-3 pb-2">
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-gray-900 truncate">{draft.firm_name}</div>
            <div className="text-[10px] text-gray-400 mt-0.5">{draft.contact_name}</div>
          </div>
          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            <span className="text-[13px] font-bold text-gray-700">{draft.post_score}</span>
            {draft.confidence && (
              <span className={`badge ${
                draft.confidence === 'high' ? 'badge-green' :
                draft.confidence === 'low'  ? 'badge-red' : 'badge-amber'
              } capitalize`}>{draft.confidence}</span>
            )}
          </div>
        </div>
        <div className="flex gap-1.5">
          <span className="badge" style={{ color: dealColor, background: `${dealColor}12`, boxShadow: `0 0 0 1px ${dealColor}22` }}>
            {dealLabel}
          </span>
          <span className="badge" style={{ color: sendColor, background: `${sendColor}12`, boxShadow: `0 0 0 1px ${sendColor}22` }}>
            {sendLabel}
          </span>
        </div>
      </div>

      {draft.subject && (
        <div className="px-3 py-1.5 border-t border-gray-50">
          <p className="text-[11px] text-gray-500 truncate">"{draft.subject}"</p>
        </div>
      )}

      <div className="px-3 py-2 border-t border-gray-50 flex gap-1.5">
        <button onClick={() => onSkip(draft.firm_id)} className="btn-ghost text-[11px] px-2 py-1">
          Skip
        </button>
        <button onClick={() => onApprove(draft)} className="btn-primary text-[11px] px-3 py-1 flex-1">
          Approve & Queue
        </button>
      </div>
    </div>
  );
}

function CP3Content({ emailDrafts, onApproveEmail, onSkipEmail }) {
  const approved = emailDrafts.filter(d => d.approved).length;
  const pending  = emailDrafts.filter(d => !d.approved && !d.skipped).length;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between mb-1">
        <span className="text-[12px] text-gray-500">{emailDrafts.length} emails ready</span>
        <div className="flex gap-2">
          {approved > 0 && <span className="text-[11px] text-emerald-600">{approved} queued</span>}
          {pending  > 0 && <span className="text-[11px] text-gray-400">{pending} pending</span>}
        </div>
      </div>
      <div className="space-y-2 max-h-[360px] overflow-y-auto">
        {emailDrafts.map(d => (
          <EmailCard key={d.firm_id} draft={d} onApprove={onApproveEmail} onSkip={onSkipEmail} />
        ))}
      </div>
    </div>
  );
}

// ── Main panel ────────────────────────────────────────────────────────────────
export default function CheckpointPanel({
  checkpoint, knockouts, scoredFirms, emailDrafts,
  onApprove, onModifyApprove, onOverrideKnockout,
  onApproveEmail, onSkipEmail,
}) {
  const [excluded,   setExcluded]   = useState(new Set());
  const [notes,      setNotes]      = useState('');
  const [modifyMode, setModifyMode] = useState(false);

  const toggleExclude = id => setExcluded(prev => {
    const s = new Set(prev);
    s.has(id) ? s.delete(id) : s.add(id);
    return s;
  });

  const handleApprove = () => {
    let mods = null;
    if (checkpoint?.id === 'cp2' && excluded.size > 0)
      mods = `Exclude from CRM write: ${[...excluded].join(', ')}`;
    else if (modifyMode && notes.trim())
      mods = notes;
    mods ? onModifyApprove(checkpoint.id, mods, notes) : onApprove(checkpoint.id, null);
  };

  // ── Inactive ──
  if (!checkpoint) {
    return (
      <div className="panel h-full">
        <div className="panel-header">
          <span className="panel-title">Review</span>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center p-6 gap-3">
          <div className="w-9 h-9 rounded-full border border-gray-100 bg-gray-50 flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="text-[12px] text-gray-600 text-center leading-relaxed">
            Inactive until the agent pauses for review
          </p>
        </div>
      </div>
    );
  }

  const meta  = CP_META[checkpoint.id] || CP_META.cp1;
  const cpNum = checkpoint.id?.replace('cp', 'CP') || 'CP';
  const netNewCount = scoredFirms.filter(f => f.crm_status === 'net_new').length;

  const approveLabel =
    checkpoint.id === 'cp2' ? `Add ${netNewCount - excluded.size} to CRM` :
    checkpoint.id === 'cp3' ? 'Continue' : 'Approve & Continue';

  return (
    <AnimatePresence>
      <motion.div
        className="panel h-full"
        style={{ borderColor: meta.border }}
        initial={{ x: 16, opacity: 0 }}
        animate={{ x: 0,  opacity: 1 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
      >
        {/* Header */}
        <div className="panel-header" style={{ background: meta.bg, borderColor: meta.border }}>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold px-1.5 py-0.5 rounded" style={{ color: meta.accent, background: `${meta.accent}16` }}>
              {cpNum}
            </span>
            <span className="text-[12px] font-medium text-gray-600">Review Required</span>
          </div>
          {checkpoint.confidence && <ConfidenceBadge level={checkpoint.confidence} />}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0">

          {/* Reversibility notice */}
          {checkpoint.id === 'cp3' && (
            <div className="flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-100 rounded-lg">
              <svg className="w-3.5 h-3.5 text-red-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-[11px] text-red-500">Emails cannot be unsent</span>
            </div>
          )}
          {checkpoint.id === 'cp2' && (
            <div className="flex items-center gap-2 px-3 py-2 bg-amber-50 border border-amber-100 rounded-lg">
              <svg className="w-3.5 h-3.5 text-amber-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-[11px] text-amber-600">CRM writes can be removed manually</span>
            </div>
          )}

          {checkpoint.id === 'cp1' && <CP1Content knockouts={knockouts} onOverride={onOverrideKnockout} />}
          {checkpoint.id === 'cp2' && <CP2Content firms={scoredFirms} excluded={excluded} onToggle={toggleExclude} />}
          {checkpoint.id === 'cp3' && <CP3Content emailDrafts={emailDrafts} onApproveEmail={onApproveEmail} onSkipEmail={onSkipEmail} />}

          {checkpoint.id !== 'cp3' && (
            <div className="space-y-1.5 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={modifyMode} onChange={e => setModifyMode(e.target.checked)} className="accent-blue-500" />
                <span className="text-[11px] text-gray-400">Add notes for agent</span>
              </label>
              {modifyMode && (
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
                  placeholder="Additional instructions..."
                  className="input-light resize-none text-[11px]"
                />
              )}
            </div>
          )}
        </div>

        {/* Approve */}
        <div className="p-3 border-t border-gray-100">
          <button onClick={handleApprove} className="btn-primary w-full py-2 text-[13px] font-semibold">
            {approveLabel}
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

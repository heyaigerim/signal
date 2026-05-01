import { useState } from 'react';
import ConfirmModal from './ConfirmModal.jsx';

export default function EmailCard({ draft, onApprove, onSkip, onRegenerate }) {
  const [editing,    setEditing]    = useState(false);
  const [body,       setBody]       = useState(draft.body);
  const [subject,    setSubject]    = useState(draft.subject);
  const [showModal,  setShowModal]  = useState(false);
  const [regen,      setRegen]      = useState(false);

  if (draft.approved) return (
    <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-emerald-100 bg-emerald-50">
      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 flex-shrink-0" />
      <span className="text-[13px] font-medium text-emerald-700 flex-1 truncate">{draft.firm_name}</span>
      <span className="text-[11px] text-emerald-500">queued for send</span>
    </div>
  );

  if (draft.skipped) return (
    <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-gray-100 bg-gray-50 opacity-50">
      <span className="text-[13px] text-gray-400 line-through flex-1">{draft.firm_name}</span>
      <span className="text-[11px] text-gray-400">skipped</span>
    </div>
  );

  const dealColor = draft.deal_type === 'consolidation' ? '#4f7ef4' : '#8b5cf6';
  const sendColor = draft.send_mode === 'manual_send'   ? '#f59e0b' : '#10b981';

  return (
    <>
      <div className="rounded-xl border border-gray-100 bg-white shadow-sm overflow-hidden">
        {/* Header */}
        <div className="px-4 pt-4 pb-3 border-b border-gray-50">
          <div className="flex items-start justify-between gap-3 mb-2.5">
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-gray-900 truncate">{draft.firm_name}</div>
              <div className="text-[11px] text-gray-400 mt-0.5">{draft.contact_name}</div>
            </div>
            <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
              <span className="text-[15px] font-bold text-gray-700">{draft.post_score}</span>
              {draft.confidence && (
                <span className={`badge ${
                  draft.confidence === 'high' ? 'badge-green' :
                  draft.confidence === 'low'  ? 'badge-red' : 'badge-amber'
                } capitalize text-[10px]`}>{draft.confidence}</span>
              )}
            </div>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            <span className="badge text-[10px]" style={{ color: dealColor, background: `${dealColor}12`, boxShadow: `0 0 0 1px ${dealColor}22` }}>
              {draft.deal_type || 'unknown'}
            </span>
            <span className="badge text-[10px]" style={{ color: sendColor, background: `${sendColor}12`, boxShadow: `0 0 0 1px ${sendColor}22` }}>
              {draft.send_mode === 'manual_send' ? 'manual review' : 'auto send'}
            </span>
          </div>
        </div>

        {/* Subject */}
        <div className="px-4 py-2.5 border-b border-gray-50">
          <div className="text-[10px] text-gray-300 uppercase tracking-wider mb-1 font-medium">Subject</div>
          {editing
            ? <input type="text" value={subject} onChange={e => setSubject(e.target.value)} className="input-light text-[13px]" />
            : <p className="text-[13px] text-gray-700">{subject}</p>
          }
        </div>

        {/* Body */}
        <div className="px-4 py-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[10px] text-gray-300 uppercase tracking-wider font-medium">Body</span>
            <button onClick={() => setEditing(!editing)} className="text-[11px] text-blue-500 hover:text-blue-700">
              {editing ? 'Preview' : 'Edit'}
            </button>
          </div>
          {editing
            ? <textarea value={body} onChange={e => setBody(e.target.value)} rows={5}
                className="input-light resize-none text-[12px] leading-relaxed" />
            : <p className="text-[12px] text-gray-600 leading-relaxed whitespace-pre-wrap">{body}</p>
          }
        </div>

        {/* Actions */}
        <div className="px-4 py-3 border-t border-gray-50 flex gap-2 items-center">
          <button onClick={async () => { setRegen(true); try { await onRegenerate(draft.firm_id); } finally { setRegen(false); } }}
            disabled={regen} className="btn-ghost text-[11px] px-2 py-1.5">
            {regen ? 'Regenerating…' : 'Regenerate'}
          </button>
          <button onClick={() => onSkip(draft.firm_id)} className="btn-secondary text-[11px] px-3 py-1.5">
            Skip
          </button>
          <button onClick={() => setShowModal(true)} className="btn-primary text-[11px] px-3 py-1.5 flex-1">
            {draft.send_mode === 'manual_send' ? 'Approve for Send' : 'Approve & Queue'}
          </button>
        </div>
      </div>

      <ConfirmModal isOpen={showModal} firmName={draft.firm_name} contactName={draft.contact_name}
        onConfirm={() => { setShowModal(false); onApprove({ ...draft, subject, body }); }}
        onCancel={() => setShowModal(false)}
      />
    </>
  );
}

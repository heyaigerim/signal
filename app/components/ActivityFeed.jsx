import { useEffect, useRef, useState } from 'react';

function stripMarkdown(text) {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/gs, '$1')
    .replace(/\*(.+?)\*/gs, '$1')
    .replace(/`{1,3}([^`]+)`{1,3}/gs, '$1')
    .replace(/^[-*]\s+/gm, '• ')
    .replace(/^>\s*/gm, '')
    .replace(/---+/g, '')
    .replace(/\|[^\n]+\|/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[✅✋⚠️💡📊🚫📈]/g, '')
    .trim();
}

function firstLine(text, max = 110) {
  const cleaned = stripMarkdown(text || '');
  const line = cleaned.split('\n')[0].trim();
  if (line.length <= max) return line;
  return line.slice(0, max).replace(/\s\S+$/, '') + '…';
}

function formatElapsed(startTime, ts) {
  const d = Math.floor((ts - startTime) / 1000);
  return d < 60 ? `${d}s` : `${Math.floor(d / 60)}m${d % 60}s`;
}

const TOOL_META = {
  clean_and_score: { label: 'clean',     color: '#4f7ef4', stage: 'M1' },
  check_crm:       { label: 'crm check', color: '#8b5cf6', stage: 'M2' },
  enrich_firm:     { label: 'enrich',    color: '#10b981', stage: 'M3' },
  write_crm:       { label: 'crm write', color: '#8b5cf6', stage: 'M2' },
  draft_email:     { label: 'email',     color: '#f59e0b', stage: 'M3' },
};

function TypeChip({ type, toolName }) {
  const meta = TOOL_META[toolName];
  const color = meta?.color || '#9ca3af';
  const label = type === 'action' ? (meta?.label || toolName) :
                type === 'result' ? (meta?.label || 'done') :
                type === 'thought' ? 'thinking' :
                type === 'checkpoint' ? 'checkpoint' :
                type === 'waiting'  ? 'waiting' : 'system';
  return (
    <span
      className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold flex-shrink-0"
      style={{ color, background: `${color}14`, letterSpacing: '0.02em' }}
    >
      {label}
    </span>
  );
}

function EntryRow({ entry, startTime }) {
  const [expanded, setExpanded] = useState(false);
  const elapsed = startTime ? formatElapsed(startTime, entry.timestamp) : '';
  const cleaned = stripMarkdown(entry.text || '');
  const preview = firstLine(entry.text || '');
  const isLong  = cleaned.length > 110 || cleaned.includes('\n');

  if (entry.type === 'checkpoint') {
    return (
      <div className="mx-3 my-2 px-3 py-2.5 rounded-xl border" style={{ background: 'rgba(79,126,244,0.06)', borderColor: 'rgba(79,126,244,0.18)' }}>
        <div className="flex items-center gap-2 mb-1">
          <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#4f7ef4' }} />
          <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: '#4f7ef4' }}>Checkpoint</span>
          <span className="text-[10px] text-gray-400 ml-auto">{elapsed}</span>
        </div>
        <p className="text-[12px] leading-snug text-gray-600">{firstLine(cleaned, 160)}</p>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2.5 px-4 py-1.5 hover:bg-black/[0.02] rounded-lg mx-1 group">
      <span className="text-[10px] text-gray-400 mt-0.5 w-7 flex-shrink-0 font-mono tabular-nums">{elapsed}</span>
      <TypeChip type={entry.type} toolName={entry.toolName} />
      <div className="flex-1 min-w-0">
        <span className={`text-[12px] leading-snug ${
          entry.type === 'result' && entry.status === 'error' ? 'text-red-500' :
          entry.type === 'thought' ? 'text-gray-600' : 'text-gray-800'
        }`}>
          {expanded ? cleaned : preview}
        </span>
        {isLong && (
          <button onClick={() => setExpanded(!expanded)} className="text-[10px] text-gray-300 hover:text-gray-500 ml-1.5">
            {expanded ? '↑' : '↓'}
          </button>
        )}
      </div>
    </div>
  );
}

// Group entries by the tool stage they belong to
function groupEntries(entries) {
  const STAGE_LABELS = {
    clean_and_score: { label: 'M1 — Clean & Score', color: '#4f7ef4' },
    check_crm:       { label: 'M2 — CRM Check',     color: '#8b5cf6' },
    enrich_firm:     { label: 'M3 — Enrich',         color: '#10b981' },
    write_crm:       { label: 'M2 — CRM Write',      color: '#8b5cf6' },
    draft_email:     { label: 'M4 — Email Draft',    color: '#f59e0b' },
  };

  const groups = [];
  let currentKey = '__init__';

  for (const entry of entries) {
    const key = entry.toolName || currentKey;
    const label = STAGE_LABELS[key];

    if (entry.toolName && entry.type === 'action' && entry.toolName !== currentKey) {
      currentKey = entry.toolName;
      groups.push({ key: currentKey, label: label?.label, color: label?.color, entries: [] });
    }
    if (groups.length === 0) groups.push({ key: '__init__', label: null, color: null, entries: [] });
    groups[groups.length - 1].entries.push(entry);
  }
  return groups;
}

export default function ActivityFeed({ entries, isRunning, startTime }) {
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [entries.length]);

  const groups = groupEntries(entries);

  return (
    <div className="panel h-full">
      <div className="panel-header">
        <span className="panel-title">Activity</span>
        {isRunning && (
          <div className="flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 pulse-dot" />
            <span className="text-[11px] text-emerald-600 font-medium">running</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        {entries.length === 0 ? (
          <div className="flex items-center justify-center h-full px-6">
            <p className="text-[12px] text-gray-600 text-center leading-relaxed">
              Agent activity streams here once the pipeline starts.
            </p>
          </div>
        ) : (
          <>
            {groups.map((group, gi) => (
              <div key={gi}>
                {group.label && (
                  <div className="flex items-center gap-2 px-4 py-2 mt-0.5">
                    <div className="h-px flex-1" style={{ background: 'var(--border)' }} />
                    <span className="text-[10px] font-bold uppercase tracking-wider flex-shrink-0" style={{ color: group.color }}>
                      {group.label}
                    </span>
                    <div className="h-px flex-1" style={{ background: 'var(--border)' }} />
                  </div>
                )}
                {group.entries.map(entry => (
                  <EntryRow key={entry.id} entry={entry} startTime={startTime} />
                ))}
              </div>
            ))}
            <div ref={bottomRef} className="h-2" />
          </>
        )}
      </div>
    </div>
  );
}

import { useReducer, useRef, useEffect, useCallback, useState } from 'react';
import { runAgentLoop } from './agent/agentLoop.js';
import { buildGoalMessage, buildApprovalMessage } from './agent/prompts.js';
import { createToolHandlers } from './agent/tools.js';
import ActivityFeed from './components/ActivityFeed.jsx';
import DataPanel from './components/DataPanel.jsx';
import CheckpointPanel from './components/CheckpointPanel.jsx';

// ─── State shape ──────────────────────────────────────────────────────────────

const initialState = {
  stage: 'config',
  csvData: null,
  csvFileName: null,
  icp: {
    target_fee_model: 'fee_only',
    min_advisors: 3,
    max_advisors: 20,
    target_states: [],
  },
  agentMessages: [],
  activityFeed: [],
  knockouts: [],
  qualityFlags: [],
  scoredFirms: [],
  crmResults: {},
  enrichmentResults: {},
  emailDrafts: [],
  checkpoint: null,
  isRunning: false,
  error: null,
  pipelineStartTime: null,
  checkpointCount: 0,
};

let feedIdCounter = 0;

function reducer(state, action) {
  switch (action.type) {
    case 'SET_CSV':
      return { ...state, csvData: action.payload.data, csvFileName: action.payload.name };
    case 'SET_ICP':
      return { ...state, icp: action.payload };
    case 'SET_STAGE':
      return { ...state, stage: action.payload };
    case 'SET_RUNNING':
      return {
        ...state,
        isRunning: action.payload,
        pipelineStartTime: action.payload && !state.pipelineStartTime ? Date.now() : state.pipelineStartTime,
      };
    case 'ADD_ACTIVITY':
      return {
        ...state,
        activityFeed: [...state.activityFeed, { ...action.payload, id: ++feedIdCounter, timestamp: Date.now() }],
      };
    case 'SET_KNOCKOUTS':
      return { ...state, knockouts: action.payload };
    case 'SET_QUALITY_FLAGS':
      return { ...state, qualityFlags: action.payload };
    case 'SET_SCORED_FIRMS':
      return { ...state, scoredFirms: action.payload };
    case 'SET_CRM_RESULT':
      return {
        ...state,
        crmResults: { ...state.crmResults, [action.payload.firmId]: action.payload.result },
      };
    case 'SET_ENRICHMENT':
      return {
        ...state,
        enrichmentResults: { ...state.enrichmentResults, [action.payload.firmId]: action.payload.result },
      };
    case 'ADD_EMAIL_DRAFT':
      return {
        ...state,
        emailDrafts: [...state.emailDrafts.filter(d => d.firm_id !== action.payload.firm_id), action.payload],
      };
    case 'UPDATE_EMAIL_DRAFT':
      return {
        ...state,
        emailDrafts: state.emailDrafts.map(d =>
          d.firm_id === action.payload.firm_id ? { ...d, ...action.payload } : d
        ),
      };
    case 'SET_CHECKPOINT':
      return { ...state, checkpoint: action.payload, checkpointCount: state.checkpointCount + 1 };
    case 'CLEAR_CHECKPOINT':
      return { ...state, checkpoint: null };
    case 'OVERRIDE_KNOCKOUT':
      return {
        ...state,
        knockouts: state.knockouts.map(ko =>
          ko.firm_id === action.payload ? { ...ko, overridden: true } : ko
        ),
      };
    case 'SET_ERROR':
      return { ...state, error: action.payload, isRunning: false };
    default:
      return state;
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseCheckpointText(text, count) {
  const cpId = count === 1 ? 'cp1' : count === 2 ? 'cp2' : 'cp3';
  const summary = text.replace(/^CHECKPOINT:\s*/i, '').trim();
  const confidenceMatch = summary.match(/\b(high|medium|low)\b/i);
  const confidence = confidenceMatch ? confidenceMatch[1].toLowerCase() : 'medium';
  return { id: cpId, summary, confidence };
}

function summarizeToolResult(toolName, result) {
  if (!result) return 'completed';
  if (result.error) return `Error: ${result.error}`;
  switch (toolName) {
    case 'clean_and_score':
      return `Cleaned ${result.total_clean} firms, knocked out ${result.total_knocked_out}, quality flags: ${result.quality_flags?.length || 0}`;
    case 'check_crm':
      return `${result.firm_id}: ${result.status}`;
    case 'enrich_firm':
      return result.enriched
        ? `Enriched — post score: ${result.post_score}, deal type: ${result.deal_type || 'unknown'}`
        : `Not enriched: ${result.error || 'unknown error'}`;
    case 'write_crm':
      return result.success ? `Written to CRM: ${result.crm_id}` : `CRM write failed: ${result.error || 'conflict'}`;
    case 'draft_email':
      return `Email drafted: "${result.subject}" (${result.pitch_angle})`;
    default:
      return 'completed';
  }
}

// ─── Stage progression ────────────────────────────────────────────────────────

function stageFromToolName(toolName) {
  switch (toolName) {
    case 'clean_and_score': return 'cleaning';
    case 'check_crm':
    case 'enrich_firm': return 'enriching';
    case 'write_crm': return 'enriching';
    case 'draft_email': return 'email';
    default: return null;
  }
}

// ─── Server health check ──────────────────────────────────────────────────────

async function checkServerHealth() {
  try {
    const base = import.meta.env.VITE_MOCK_SERVER_URL || 'http://localhost:5001';
    const res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(5000) });
    return res.ok;
  } catch {
    return false;
  }
}

// ─── Main App ─────────────────────────────────────────────────────────────────

const STAGES = ['config', 'cleaning', 'scoring', 'enriching', 'email', 'done'];
const STAGE_LABELS = { config: 'Configure', cleaning: 'Cleaning', scoring: 'Scoring', enriching: 'Enriching', email: 'Email Draft', done: 'Done' };

export default function App() {
  const [state, dispatch] = useReducer(reducer, initialState);
  const [serverHealthy, setServerHealthy] = useState(null);
  const messagesRef = useRef([]);
  const checkpointCountRef = useRef(0);
  const runningRef = useRef(false);

  // Server health check on mount + polling
  useEffect(() => {
    const check = async () => setServerHealthy(await checkServerHealth());
    check();
    const interval = setInterval(check, 10000);
    return () => clearInterval(interval);
  }, []);

  // ── Agent callback builders ──

  const addActivity = useCallback((type, text, toolName, status) => {
    dispatch({ type: 'ADD_ACTIVITY', payload: { type, text, toolName, status } });
  }, []);

  const buildCallbacks = useCallback((csvData, icp, scoredFirms = []) => ({
    goal: buildGoalMessage({ total: csvData.length }, icp),
    csvData,
    icp,
    initialScoredFirms: scoredFirms,
    onThought: (text) => addActivity('thought', text),
    onAction: (toolName, input) => {
      const stg = stageFromToolName(toolName);
      if (stg) dispatch({ type: 'SET_STAGE', payload: stg });
      addActivity('action', `→ ${toolName}(${JSON.stringify(input).slice(0, 80)}...)`, toolName);
    },
    onResult: (toolName, result, status) => {
      addActivity('result', summarizeToolResult(toolName, result), toolName, status);
    },
    onCheckpoint: async (text) => {
      checkpointCountRef.current += 1;
      const checkpoint = parseCheckpointText(text, checkpointCountRef.current);
      dispatch({ type: 'SET_CHECKPOINT', payload: checkpoint });
      addActivity('checkpoint', checkpoint.summary, null);
      dispatch({ type: 'SET_RUNNING', payload: false });
    },
    onScoredFirms: (firms) => dispatch({ type: 'SET_SCORED_FIRMS', payload: firms }),
    onKnockouts: (knockouts) => dispatch({ type: 'SET_KNOCKOUTS', payload: knockouts }),
    onQualityFlags: (flags) => dispatch({ type: 'SET_QUALITY_FLAGS', payload: flags }),
    onCrmResult: (firmId, result) => dispatch({ type: 'SET_CRM_RESULT', payload: { firmId, result } }),
    onEnrichment: (firmId, result) => dispatch({ type: 'SET_ENRICHMENT', payload: { firmId, result } }),
    onEmailDraft: (draft) => {
      dispatch({ type: 'ADD_EMAIL_DRAFT', payload: draft });
      dispatch({ type: 'SET_STAGE', payload: 'email' });
    },
    onWaiting: (msg) => addActivity('waiting', msg),
  }), [addActivity]);

  // ── Start pipeline ──

  const handleRun = useCallback(async () => {
    if (!state.csvData || runningRef.current) return;
    runningRef.current = true;
    checkpointCountRef.current = 0;
    messagesRef.current = [];
    dispatch({ type: 'SET_RUNNING', payload: true });
    dispatch({ type: 'SET_STAGE', payload: 'cleaning' });
    addActivity('system', 'Pipeline started — agent initializing...');

    const callbacks = buildCallbacks(state.csvData, state.icp, []);

    try {
      const result = await runAgentLoop({ ...callbacks, messages: [] });
      messagesRef.current = result.messages;
      if (!result.paused) {
        dispatch({ type: 'SET_RUNNING', payload: false });
        dispatch({ type: 'SET_STAGE', payload: 'done' });
        addActivity('system', 'Pipeline complete.');
      }
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message });
      addActivity('result', `Fatal error: ${err.message}`, null, 'error');
    } finally {
      runningRef.current = false;
    }
  }, [state.csvData, state.icp, buildCallbacks, addActivity]);

  // ── Approve checkpoint ──

  const handleApprove = useCallback(async (checkpointId, modifications) => {
    if (runningRef.current) return;
    runningRef.current = true;

    dispatch({ type: 'CLEAR_CHECKPOINT' });
    dispatch({ type: 'SET_RUNNING', payload: true });

    const approvalMsg = buildApprovalMessage(checkpointId, modifications);
    addActivity('system', `Checkpoint approved — resuming agent...`);

    const existingMessages = [
      ...messagesRef.current,
      { role: 'user', content: approvalMsg },
    ];

    const callbacks = buildCallbacks(state.csvData, state.icp, state.scoredFirms);

    try {
      const result = await runAgentLoop({ ...callbacks, messages: existingMessages });
      messagesRef.current = result.messages;
      if (!result.paused) {
        dispatch({ type: 'SET_RUNNING', payload: false });
        dispatch({ type: 'SET_STAGE', payload: 'done' });
        addActivity('system', 'Pipeline complete.');
      }
    } catch (err) {
      dispatch({ type: 'SET_ERROR', payload: err.message });
      addActivity('result', `Fatal error: ${err.message}`, null, 'error');
    } finally {
      runningRef.current = false;
    }
  }, [state.csvData, state.icp, buildCallbacks, addActivity]);

  const handleModifyApprove = useCallback((checkpointId, modifications, notes) => {
    handleApprove(checkpointId, modifications || notes);
  }, [handleApprove]);

  // ── Email actions ──

  const handleApproveEmail = useCallback((updatedDraft) => {
    dispatch({ type: 'UPDATE_EMAIL_DRAFT', payload: { ...updatedDraft, approved: true } });
  }, []);

  const handleSkipEmail = useCallback((firmId) => {
    dispatch({ type: 'UPDATE_EMAIL_DRAFT', payload: { firm_id: firmId, skipped: true } });
  }, []);

  const handleRegenerateEmail = useCallback(async (firmId) => {
    const draft = state.emailDrafts.find(d => d.firm_id === firmId);
    if (!draft) return;
    // Re-call draft_email via a quick agent invocation
    addActivity('action', `Regenerating email for ${draft.firm_name}...`, 'draft_email');
    // We'll trigger a mini agent loop just for this firm
    const enrichData = state.enrichmentResults[firmId]?.data || {};
    const firm = state.scoredFirms.find(f => f.firm_id === firmId);
    const handlers = createToolHandlers(state.csvData, state.icp, {
      onEmailDraft: (d) => dispatch({ type: 'UPDATE_EMAIL_DRAFT', payload: d }),
      onWaiting: (msg) => addActivity('waiting', msg),
    });
    try {
      const result = await handlers.draft_email({
        firm_id: firmId,
        firm_name: draft.firm_name,
        contact_name: draft.contact_name,
        num_advisors: firm?.num_advisors,
        aum_millions: firm?.aum_millions,
        fee_model: enrichData.fee_model || firm?.fee_model_csv,
        tech_stack: enrichData.tech_stack || [],
        hiring_signals: enrichData.hiring_signals || 'none',
        deal_type: draft.deal_type,
        post_score: draft.post_score,
        is_enterprise: (firm?.num_advisors || 0) >= 20,
      });
      addActivity('result', `Email regenerated for ${draft.firm_name}`, 'draft_email', 'success');
    } catch (err) {
      addActivity('result', `Regeneration failed: ${err.message}`, 'draft_email', 'error');
    }
  }, [state.emailDrafts, state.enrichmentResults, state.scoredFirms, state.csvData, state.icp, addActivity]);

  // ── Stage indicator ──

  const stageOrder = ['config', 'cleaning', 'scoring', 'email', 'done'];
  const enrichingIdx = stageOrder.indexOf('scoring');
  const currentStageIdx = stageOrder.indexOf(
    state.stage === 'enriching' ? 'scoring' : state.stage
  );

  return (
    <div className="flex flex-col h-screen" style={{ background: 'var(--bg-base)' }}>
      {/* Top bar */}
      <header className="flex-shrink-0 px-6 flex items-center gap-8" style={{ height: 48 }}>
        {/* Wordmark — white on gradient */}
        <div className="flex-shrink-0">
          <span className="text-[15px] font-semibold tracking-tight text-white/90">Signal</span>
        </div>

        {/* Stage pills — white translucent on gradient */}
        <div className="flex items-center gap-1 flex-1">
          {stageOrder.map((s, i) => {
            const isDone   = i < currentStageIdx;
            const isActive = i === currentStageIdx;
            const label = { config: 'Configure', cleaning: 'M1 · Clean', scoring: 'M2 · Score', email: 'M3 · Emails', done: 'Done' }[s];
            return (
              <div key={s} className="flex items-center">
                <div
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-[11px] font-medium transition-all duration-200 ${
                    isActive ? 'stage-active text-white' :
                    isDone   ? 'text-white/80' :
                               'text-white/50'
                  }`}
                >
                  {isDone ? <span className="text-[9px] opacity-80">✓</span>
                    : isActive && state.isRunning
                    ? <span className="w-1 h-1 rounded-full bg-white pulse-dot" />
                    : null}
                  {label}
                </div>
                {i < stageOrder.length - 1 && (
                  <span className="text-white/20 text-[10px] px-0.5">›</span>
                )}
              </div>
            );
          })}
        </div>

        {state.error && (
          <div className="flex items-center gap-1.5 text-red-200 text-[11px] max-w-xs truncate flex-shrink-0 bg-red-500/20 rounded-lg px-2 py-1">
            {state.error}
          </div>
        )}
      </header>

      {/* Three-panel layout */}
      <div className="flex-1 flex gap-2.5 p-2.5 min-h-0">
        {/* Left: Activity Feed — 30% */}
        <div className="w-[28%] flex-shrink-0 min-h-0">
          <ActivityFeed
            entries={state.activityFeed}
            isRunning={state.isRunning}
            startTime={state.pipelineStartTime}
          />
        </div>

        {/* Center: Data Panel — 45% */}
        <div className="flex-1 min-h-0">
          <DataPanel
            stage={state.stage}
            icp={state.icp}
            onIcpChange={(icp) => dispatch({ type: 'SET_ICP', payload: icp })}
            onCsvLoad={(data, name) => dispatch({ type: 'SET_CSV', payload: { data, name } })}
            csvFileName={state.csvFileName}
            serverHealthy={serverHealthy}
            onRun={handleRun}
            isRunning={state.isRunning}
            knockouts={state.knockouts}
            qualityFlags={state.qualityFlags}
            scoredFirms={state.scoredFirms}
            emailDrafts={state.emailDrafts}
            onApproveEmail={handleApproveEmail}
            onSkipEmail={handleSkipEmail}
            onRegenerateEmail={handleRegenerateEmail}
            onOverrideKnockout={(id) => dispatch({ type: 'OVERRIDE_KNOCKOUT', payload: id })}
          />
        </div>

        {/* Right: Checkpoint Panel — 25% */}
        <div className="w-[24%] flex-shrink-0 min-h-0">
          <CheckpointPanel
            checkpoint={state.checkpoint}
            knockouts={state.knockouts}
            scoredFirms={state.scoredFirms}
            emailDrafts={state.emailDrafts}
            onApprove={handleApprove}
            onModifyApprove={handleModifyApprove}
            onOverrideKnockout={(id) => dispatch({ type: 'OVERRIDE_KNOCKOUT', payload: id })}
            onApproveEmail={handleApproveEmail}
            onSkipEmail={handleSkipEmail}
          />
        </div>
      </div>
    </div>
  );
}

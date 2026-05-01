import { SYSTEM_PROMPT } from './prompts.js';
import { TOOL_DEFINITIONS, createToolHandlers } from './tools.js';

async function callAnthropicAPI(messages) {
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
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools: TOOL_DEFINITIONS,
      messages,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `API error ${response.status}`);
  }

  return response.json();
}

export async function runAgentLoop({
  goal,
  csvData,
  icp,
  initialScoredFirms,
  messages: initialMessages,
  onThought,
  onAction,
  onResult,
  onCheckpoint,
  onScoredFirms,
  onKnockouts,
  onQualityFlags,
  onCrmResult,
  onEnrichment,
  onEmailDraft,
  onWaiting,
}) {
  const messages = (initialMessages && initialMessages.length > 0)
    ? [...initialMessages]
    : [{ role: 'user', content: goal }];

  const handlers = createToolHandlers(csvData, icp, {
    onScoredFirms,
    onKnockouts,
    onQualityFlags,
    onCrmResult,
    onEnrichment,
    onEmailDraft,
    onWaiting,
    initialScoredFirms,
  });

  while (true) {
    const response = await callAnthropicAPI(messages);

    // Process text blocks — detect checkpoint
    // Primary: text starts with "CHECKPOINT:" per system prompt instructions
    // Fallback: agent buried the keyword in a markdown response
    let checkpointText = null;
    for (const block of response.content) {
      if (block.type === 'text') {
        const text = block.text.trim();
        if (!text) continue;
        const isCheckpoint =
          text.startsWith('CHECKPOINT:') ||
          /^CHECKPOINT\s*\d/i.test(text) ||
          /CHECKPOINT\s*\d+/i.test(text) ||
          /awaiting your approval/i.test(text) ||
          /waiting for your (go-ahead|approval|review)/i.test(text) ||
          (response.stop_reason === 'end_turn' && /\bcheckpoint\b/i.test(text));
        if (isCheckpoint) {
          checkpointText = text;
        } else {
          if (onThought) onThought(text);
        }
      }
    }

    // Always push assistant message into history
    messages.push({ role: 'assistant', content: response.content });

    // Pause at checkpoint — agent resumes on approval
    if (checkpointText) {
      if (onCheckpoint) await onCheckpoint(checkpointText);
      return { messages, paused: true };
    }

    // Done
    if (response.stop_reason === 'end_turn') {
      break;
    }

    // Execute tool calls and collect results
    const toolResults = [];
    for (const block of response.content) {
      if (block.type !== 'tool_use') continue;

      if (onAction) onAction(block.name, block.input);

      let resultContent;
      try {
        const handler = handlers[block.name];
        if (!handler) throw new Error(`Unknown tool: ${block.name}`);
        const result = await handler(block.input);
        if (onResult) onResult(block.name, result, 'success');
        resultContent = JSON.stringify(result);
      } catch (err) {
        const errorResult = { error: err.message };
        if (onResult) onResult(block.name, errorResult, 'error');
        resultContent = JSON.stringify(errorResult);
      }

      toolResults.push({
        type: 'tool_result',
        tool_use_id: block.id,
        content: resultContent,
      });
    }

    if (toolResults.length > 0) {
      messages.push({ role: 'user', content: toolResults });
    }
  }

  return { messages, paused: false };
}

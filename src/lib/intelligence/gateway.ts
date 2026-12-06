/**
 * Optional model gateway for Ask TerraField narratives (WS8).
 *
 * Deliberately opt-in: it activates only when BOTH TERRAFIELD_MODEL_GATEWAY=1
 * and OPENAI_API_KEY are present, so CI/prod without explicit provisioning
 * keep the deterministic planner behavior byte-for-byte. The model receives
 * only sanitized evidence summaries (no coordinates, emails, owner ids or
 * raw records) and is contractually barred from inventing observations,
 * confidence scores, yields, or consequential recommendations. Any gateway
 * failure is surfaced by the caller and never fails the deterministic run.
 */

export const MODEL_PROMPT_VERSION = 'terrafield-ask/v1';

export interface ModelGatewayConfig {
  enabled: boolean;
  apiKey: string | null;
  model: string;
  baseUrl: string;
}

export interface ModelNarrative {
  narrative: string;
  model: string;
  provider: 'openai-compatible';
  promptVersion: string;
  latencyMs: number;
}

export class ModelGatewayError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ModelGatewayError';
  }
}

export function modelGatewayConfig(env: Record<string, string | undefined> = process.env): ModelGatewayConfig {
  const enabled = env.TERRAFIELD_MODEL_GATEWAY === '1' && Boolean(env.OPENAI_API_KEY?.trim());
  return {
    enabled,
    apiKey: enabled ? env.OPENAI_API_KEY!.trim() : null,
    model: env.OPENAI_MODEL?.trim() || 'gpt-4o-mini',
    baseUrl: (env.OPENAI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/+$/, ''),
  };
}

const FORBIDDEN_KEYS: Record<string, true> = {
  lat: true, latitude: true, lon: true, longitude: true, farmid: true,
  ownerid: true, email: true, userid: true, organizationid: true,
  repositoryref: true, storageref: true, apikey: true,
};

/** Recursively strip locating/identity fields and cap size before anything leaves the server. */
export function sanitizeForModel(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[truncated]';
  if (typeof value === 'string') return value.length > 300 ? `${value.slice(0, 300)}…` : value;
  if (typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
  if (Array.isArray(value)) {
    const sliced = value.slice(0, 20).map((item) => sanitizeForModel(item, depth + 1));
    return value.length > 20 ? [...sliced, `[+${value.length - 20} more]`] : sliced;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS[key.toLowerCase().replace(/[^a-z]/g, '')]) continue;
      out[key] = sanitizeForModel(child, depth + 1);
    }
    return out;
  }
  return undefined;
}

export function buildModelPrompt(input: {
  intent: string;
  method: string;
  datasets: string[];
  limitations: string[];
  evidenceContract: unknown;
  resultsSummary: unknown;
}): { system: string; user: string } {
  const system = [
    'You are the TerraField Atlas evidence narrator.',
    'Summarize ONLY the evidence supplied by the user payload.',
    'Never invent observations, dates, values, citations, confidence scores, yields, profits, or eligibility.',
    'Never present modeled/reanalysis data as measured field data.',
    'If evidence is missing or stale, say so explicitly.',
    'Keep the summary factual, short (at most 220 words), and end with the recommended next step from the evidence contract.',
    `Prompt version: ${MODEL_PROMPT_VERSION}.`,
  ].join(' ');
  const user = JSON.stringify(sanitizeForModel({
    intent: input.intent,
    method: input.method,
    datasets: input.datasets,
    limitations: input.limitations,
    evidenceContract: input.evidenceContract,
    resultsSummary: input.resultsSummary,
  }));
  if (user.length > 12_000) throw new ModelGatewayError('sanitized model payload exceeds 12000 characters');
  return { system, user };
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export async function summarizeWithModel(
  input: Parameters<typeof buildModelPrompt>[0],
  options: { config?: ModelGatewayConfig; fetchImpl?: FetchLike; timeoutMs?: number } = {},
): Promise<ModelNarrative> {
  const config = options.config ?? modelGatewayConfig();
  if (!config.enabled || !config.apiKey) throw new ModelGatewayError('model gateway is not configured');
  const fetchImpl = options.fetchImpl ?? fetch;
  const { system, user } = buildModelPrompt(input);
  const startedAt = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 30_000);
  let response: Response;
  try {
    response = await fetchImpl(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
  } catch (error) {
    throw new ModelGatewayError(`model request failed: ${error instanceof Error ? error.message : 'network error'}`);
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new ModelGatewayError(`model provider answered HTTP ${response.status}`);
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ModelGatewayError('model provider returned invalid JSON');
  }
  const content = (data as { choices?: Array<{ message?: { content?: unknown } }> })?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) throw new ModelGatewayError('model provider returned no narrative content');
  const narrative = content.trim();
  if (narrative.length > 4_000) throw new ModelGatewayError('model narrative exceeds 4000 characters');
  return {
    narrative,
    model: config.model,
    provider: 'openai-compatible',
    promptVersion: MODEL_PROMPT_VERSION,
    latencyMs: Date.now() - startedAt,
  };
}

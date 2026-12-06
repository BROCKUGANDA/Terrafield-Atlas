import { describe, expect, test } from 'bun:test';
import {
  buildModelPrompt, modelGatewayConfig, sanitizeForModel, summarizeWithModel, ModelGatewayError,
} from '@/lib/intelligence/gateway';

const input = {
  intent: 'climate.trend',
  method: 'Stored-observation seasonal Mann-Kendall',
  datasets: ['NASA POWER daily observations'],
  limitations: ['POWER is MERRA-2 reanalysis, not farm microclimate.'],
  evidenceContract: { freshness: { state: 'not_reported' } },
  resultsSummary: {
    'climate.trend': {
      jobId: 'job-1',
      lat: -0.28,
      lon: 36.07,
      farmId: 'farm-secret',
      owner: { email: 'farmer@example.test', name: 'Farmer A' },
      trend: { slope: 0.12 },
    },
  },
};

describe('model gateway configuration', () => {
  test('stays disabled without explicit opt-in even when a key exists', () => {
    expect(modelGatewayConfig({ OPENAI_API_KEY: 'sk-test' }).enabled).toBe(false);
    expect(modelGatewayConfig({ TERRAFIELD_MODEL_GATEWAY: '1' }).enabled).toBe(false);
    const on = modelGatewayConfig({ TERRAFIELD_MODEL_GATEWAY: '1', OPENAI_API_KEY: ' sk-test ', OPENAI_MODEL: 'custom-model' });
    expect(on).toMatchObject({ enabled: true, apiKey: 'sk-test', model: 'custom-model' });
    expect(on.baseUrl).toBe('https://api.openai.com/v1');
  });
});

describe('model payload sanitization', () => {
  test('strips coordinates, identity and storage references recursively', () => {
    const sanitized = JSON.stringify(sanitizeForModel(input.resultsSummary));
    expect(sanitized).not.toContain('-0.28');
    expect(sanitized).not.toContain('36.07');
    expect(sanitized).not.toContain('farm-secret');
    expect(sanitized).not.toContain('farmer@example.test');
    expect(sanitized).toContain('job-1');
    expect(sanitized).toContain('0.12');
  });

  test('prompt forbids invented values and carries the prompt version', () => {
    const { system, user } = buildModelPrompt(input);
    expect(system).toContain('Never invent observations');
    expect(system).toContain('terrafield-ask/v1');
    expect(user).not.toContain('farmer@example.test');
  });
});

describe('model narrative calls', () => {
  test('posts sanitized evidence and parses the narrative', async () => {
    let seenAuth = '';
    let seenBody = '';
    const narrative = await summarizeWithModel(input, {
      config: { enabled: true, apiKey: 'sk-test', model: 'm1', baseUrl: 'https://provider.example/v1' },
      fetchImpl: async (_url, init) => {
        seenAuth = new Headers(init?.headers).get('authorization') ?? '';
        seenBody = String(init?.body ?? '');
        return Response.json({ choices: [{ message: { content: 'Rainfall trend is stable within stored observations.' } }] });
      },
    });
    expect(seenAuth).toBe('Bearer sk-test');
    expect(seenBody).not.toContain('farmer@example.test');
    expect(narrative).toMatchObject({ model: 'm1', provider: 'openai-compatible', promptVersion: 'terrafield-ask/v1' });
    expect(narrative.narrative).toContain('Rainfall trend is stable');
    expect(narrative.latencyMs).toBeGreaterThanOrEqual(0);
  });

  test('provider failures surface as typed gateway errors', async () => {
    await expect(summarizeWithModel(input, {
      config: { enabled: true, apiKey: 'sk-test', model: 'm1', baseUrl: 'https://provider.example/v1' },
      fetchImpl: async () => new Response('no', { status: 503 }),
    })).rejects.toBeInstanceOf(ModelGatewayError);
    await expect(summarizeWithModel(input, {
      config: { enabled: false, apiKey: null, model: 'm1', baseUrl: 'https://provider.example/v1' },
      fetchImpl: async () => Response.json({}),
    })).rejects.toThrow('not configured');
  });
});

import type { ConfigService } from '@nestjs/config';
import {
  OpenAiResponsesClient,
  parseResponse,
} from './openai-responses.client';

describe('parseResponse (OpenAI Responses API)', () => {
  it('saca el texto de los mensajes y el uso con caché y razonamiento', () => {
    const r = parseResponse({
      id: 'resp_1',
      output: [
        { type: 'reasoning' },
        { type: 'message', content: [{ type: 'output_text', text: 'Hola' }] },
      ],
      usage: {
        input_tokens: 120,
        output_tokens: 40,
        input_tokens_details: { cached_tokens: 20 },
        output_tokens_details: { reasoning_tokens: 10 },
      },
    });
    expect(r).toEqual({
      id: 'resp_1',
      text: 'Hola',
      functionCalls: [],
      output: [
        { type: 'reasoning' },
        { type: 'message', content: [{ type: 'output_text', text: 'Hola' }] },
      ],
      usage: {
        inputTokens: 120,
        cachedInputTokens: 20,
        outputTokens: 40,
        reasoningTokens: 10,
      },
    });
  });

  it('saca las llamadas a funciones', () => {
    const r = parseResponse({
      id: 'resp_2',
      output: [
        {
          type: 'function_call',
          call_id: 'call_1',
          name: 'app_get_day',
          arguments: '{}',
        },
      ],
    });
    expect(r.functionCalls).toEqual([
      { callId: 'call_1', name: 'app_get_day', arguments: '{}' },
    ]);
    expect(r.usage.inputTokens).toBe(0);
  });
});

describe('OpenAiResponsesClient', () => {
  it('pide que no se guarde nada y reenvía la salida anterior tal cual', async () => {
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ id: 'r', output: [] })));
    const config = {
      get: (k: string) => (k === 'OPENAI_API_KEY' ? 'clave-de-prueba' : ''),
    } as unknown as ConfigService;
    const previous = [
      { type: 'reasoning', id: 'rs_1', encrypted_content: 'x' },
      { type: 'function_call', call_id: 'k1', name: 'get_day' },
    ];
    await new OpenAiResponsesClient(config).respond({
      model: 'm',
      instructions: 'i',
      tools: [],
      effort: 'low',
      maxOutputTokens: 10,
      input: [
        { role: 'user', content: 'hola' },
        { type: 'previous_output', items: previous },
        { type: 'function_call_output', callId: 'k1', output: '{}' },
      ],
    });
    const body = JSON.parse(
      fetchMock.mock.calls[0][1]?.body as string,
    ) as Record<string, unknown>;
    fetchMock.mockRestore();
    expect(body.store).toBe(false);
    expect(body).not.toHaveProperty('previous_response_id');
    expect(body.input).toEqual([
      { role: 'user', content: 'hola' },
      ...previous,
      { type: 'function_call_output', call_id: 'k1', output: '{}' },
    ]);
  });
});

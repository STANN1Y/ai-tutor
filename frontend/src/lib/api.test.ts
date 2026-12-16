import { describe, it, expect, vi, afterEach } from 'vitest';
import { api } from './api';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('api error parsing', () => {
  it('surfaces FastAPI `detail` strings', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ detail: 'Course not found' }, 404))
    );
    await expect(api.courses.get('missing')).rejects.toThrow('Course not found');
  });

  it('joins validation error arrays', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse(
          { detail: [{ msg: 'field required' }, { msg: 'not a valid id' }] },
          422
        )
      )
    );
    await expect(api.courses.get('bad')).rejects.toThrow('field required; not a valid id');
  });

  it('falls back to raw text for non-JSON errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('boom', { status: 500 }))
    );
    await expect(api.courses.get('x')).rejects.toThrow('boom');
  });

  it('uses a generic message when the body is empty', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 502 })));
    await expect(api.courses.get('x')).rejects.toThrow('Request failed (HTTP 502)');
  });
});

describe('api.turns.stream', () => {
  it('parses SSE frames into typed events', async () => {
    const frames =
      'data: {"type":"status","phase":"reading"}\n\n' +
      'data: {"type":"done","turnId":"t1","outcome":"correct"}\n\n';
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(frames));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stream, { status: 200 })));

    const events: unknown[] = [];
    for await (const event of api.turns.stream('s1', 't1', new AbortController().signal)) {
      events.push(event);
    }
    expect(events).toEqual([
      { type: 'status', phase: 'reading' },
      { type: 'done', turnId: 't1', outcome: 'correct' },
    ]);
  });

  it('cancels the reader when the consumer stops early', async () => {
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"type":"note","text":"hi"}\n\n'));
        // Never close: the consumer must cancel.
      },
      cancel() {
        cancelled = true;
      },
    });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(stream, { status: 200 })));

    const iterator = api.turns.stream('s1', 't1', new AbortController().signal);
    const first = await iterator.next();
    expect(first.value).toEqual({ type: 'note', text: 'hi' });
    await iterator.return?.(undefined);
    expect(cancelled).toBe(true);
  });

  it('throws on a non-OK stream response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(jsonResponse({ detail: 'Turn not found' }, 404))
    );
    const iterator = api.turns.stream('s1', 't1', new AbortController().signal);
    await expect(iterator.next()).rejects.toThrow('Turn not found');
  });
});

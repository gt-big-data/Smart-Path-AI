import { describe, expect, it, vi } from 'vitest';
import { readPdfProcessStream } from '../pdfUploadStream';

const sse = (...events: object[]) => new Response(events.map(e => `data: ${JSON.stringify(e)}\n\n`).join(''), {
  status: 200, headers: { 'Content-Type': 'text/event-stream' },
});

describe('readPdfProcessStream', () => {
  it('reports progress and resolves with the complete payload', async () => {
    const onProgress = vi.fn();
    const result = await readPdfProcessStream(sse(
      { type: 'progress', percent: 40, message: 'Extracting' },
      { type: 'complete', data: { graph_id: 'g1' } },
    ), onProgress);
    expect(result.graph_id).toBe('g1');
    expect(onProgress).toHaveBeenCalledWith(40, 'Extracting');
  });

  it('asks the user to log in again on a 401 instead of "No response data"', async () => {
    const response = new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 });
    await expect(readPdfProcessStream(response, vi.fn())).rejects.toThrow(/log in again/i);
  });

  it('explains a 429 rate limit', async () => {
    await expect(readPdfProcessStream(new Response('{}', { status: 429 }), vi.fn())).rejects.toThrow(/too many uploads/i);
  });

  it('names the status for other rejections such as a blocked origin', async () => {
    await expect(readPdfProcessStream(new Response('{}', { status: 403 }), vi.fn())).rejects.toThrow(/HTTP 403/);
  });

  it('still surfaces error events from a successful stream', async () => {
    await expect(readPdfProcessStream(sse({ type: 'error', error: 'Bad PDF' }), vi.fn())).rejects.toThrow('Bad PDF');
  });
});

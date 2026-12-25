import { Readable } from 'node:stream';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { asciiFileName, encodeRfc8187, sendFile } from './send-file.js';

describe('asciiFileName', () => {
  it('strips Vietnamese marks and the letter đ', () => {
    expect(asciiFileName('Đề cương.pdf')).toBe('De cuong.pdf');
  });

  it('replaces quotes and other non-ASCII characters', () => {
    expect(asciiFileName('a"b\\c漢.pdf')).toBe('a_b_c_.pdf');
  });
});

describe('sendFile', () => {
  it('sets an attachment header with both the ASCII and the UTF-8 name', () => {
    const set = vi.fn();

    sendFile(
      { set } as unknown as Response,
      Uint8Array.from([1]),
      'Đề cương.pdf',
      'application/pdf',
    );

    expect(set).toHaveBeenCalledWith({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="De cuong.pdf"; filename*=UTF-8''${encodeURIComponent('Đề cương.pdf')}`,
    });
  });

  it("encodes RFC 8187 reserved characters ', (, ), * in filename* (P2-02)", () => {
    const encoded = encodeRfc8187("Đề cương (1) *O'Brien*.pdf");
    expect(encoded).toContain('%281%29');
    expect(encoded).toContain('%2A');
    expect(encoded).toContain('%27');
    expect(encoded).not.toMatch(/['()*]/);
  });

  it('attaches a stream error listener and returns a generic error without leaking paths or CUIDs (P0-05)', () => {
    const set = vi.fn();
    const stream = Readable.from(['hello']);
    const streamable = sendFile(
      { set } as unknown as Response,
      stream,
      'test.pdf',
      'application/pdf',
    );
    expect(stream.listenerCount('error')).toBeGreaterThanOrEqual(1);

    const send = vi.fn();
    const removeHeader = vi.fn();
    const setHeader = vi.fn();
    const fakeRes = {
      destroyed: false,
      headersSent: false,
      statusCode: 200,
      send,
      end: vi.fn(),
      removeHeader,
      setHeader,
    };
    streamable.errorHandler(
      new Error('ENOENT: /var/ctdt/files/syllabi/clxyz12345/secret.pdf'),
      fakeRes as never,
    );
    expect(fakeRes.statusCode).toBe(500);
    expect(send).toHaveBeenCalledTimes(1);
    const payload = String(send.mock.calls[0][0]);
    expect(payload).toContain('FILE_READ_FAILED');
    expect(payload).not.toContain('/var/ctdt');
    expect(payload).not.toContain('clxyz12345');
  });
});

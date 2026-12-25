import type { Readable } from 'node:stream';
import { HttpStatus, Logger, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { FILE_ERRORS } from './file.errors.js';

const NON_ASCII = /[^\x20-\x7e]|["\\]/g;
const ASCII_FALLBACK_CHAR = '_';
const logger = new Logger('SendFile');

// RFC 8187 attr-char excludes ', (, ), * beyond what encodeURIComponent leaves unencoded.
export function encodeRfc8187(fileName: string): string {
  return encodeURIComponent(fileName).replace(
    /['()*]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

// RFC 8187 so Vietnamese file names survive the header; the ASCII name is for old clients.
export function sendFile(
  res: Response,
  body: Uint8Array | Readable,
  fileName: string,
  mime: string,
): StreamableFile {
  const disposition = `attachment; filename="${asciiFileName(fileName)}"; filename*=UTF-8''${encodeRfc8187(fileName)}`;
  res.set({
    'Content-Type': mime,
    'Content-Disposition': disposition,
  });
  const streamable =
    body instanceof Uint8Array
      ? new StreamableFile(body, { type: mime, disposition })
      : new StreamableFile(body, { type: mime, disposition });

  const stream = streamable.getStream();
  stream.on('error', (err) => {
    logger.error(
      `File stream error: ${err instanceof Error ? err.message : String(err)}`,
    );
  });

  streamable.setErrorHandler((err, response) => {
    logger.error(
      `StreamableFile error: ${err instanceof Error ? err.message : String(err)}`,
    );
    if (response.destroyed) {
      return;
    }
    if (response.headersSent) {
      response.end();
      return;
    }
    const expressRes = response as unknown as Partial<Response>;
    expressRes.removeHeader?.('Content-Disposition');
    expressRes.setHeader?.('Content-Type', 'application/json; charset=utf-8');
    response.statusCode = HttpStatus.INTERNAL_SERVER_ERROR;
    response.send(
      JSON.stringify({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        code: FILE_ERRORS.FILE_READ_FAILED.code,
        message: FILE_ERRORS.FILE_READ_FAILED.message,
      }),
    );
  });

  return streamable;
}

export function asciiFileName(fileName: string): string {
  return fileName
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[đĐ]/g, (letter) => (letter === 'đ' ? 'd' : 'D'))
    .replace(NON_ASCII, ASCII_FALLBACK_CHAR);
}

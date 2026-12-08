import { INestApplication } from '@nestjs/common';
import http from 'node:http';
import { Duplex } from 'node:stream';

class MemorySocket extends Duplex {
  public readonly chunks: Buffer[] = [];
  public remoteAddress = '127.0.0.1';
  public writable = true;

  override _read(): void {
    // pushed explicitly by harness
  }

  override _write(
    chunk: Buffer | string,
    encoding: BufferEncoding,
    callback: (error?: Error | null) => void
  ): void {
    this.chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, encoding) : chunk);
    callback();
  }

  setTimeout(): this {
    return this;
  }
  setNoDelay(): this {
    return this;
  }
  setKeepAlive(): this {
    return this;
  }
  cork(): void {}
  uncork(): void {}
  override destroy(): this {
    return this;
  }
}

export interface InProcessHttpResponse {
  status: number;
  headers: Record<string, string | string[] | undefined>;
  bodyBuffer: Buffer;
  json<T = unknown>(): Promise<T>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

/**
 * Executes a real HTTP request through NestJS's Express pipeline (AuthContextGuard,
 * ZodValidationPipe, DomainExceptionFilter, controllers, and PostgreSQL transactions)
 * without requiring OS TCP loopback port binding inside restricted sandboxes.
 */
export async function invokeNestHttp(
  app: INestApplication,
  urlPath: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
  }
): Promise<InProcessHttpResponse> {
  const expressApp = app.getHttpAdapter().getInstance() as (
    req: http.IncomingMessage,
    res: http.ServerResponse
  ) => void;

  const socket = new MemorySocket();
  const req = new http.IncomingMessage(socket as never);
  req.method = (init?.method ?? 'GET').toUpperCase();
  req.url = urlPath;

  const normalizedHeaders: Record<string, string> = {};
  if (init?.headers) {
    for (const [k, v] of Object.entries(init.headers)) {
      normalizedHeaders[k.toLowerCase()] = v;
    }
  }
  const bodyBuf = init?.body ? Buffer.from(init.body, 'utf8') : Buffer.alloc(0);
  if (init?.body && !normalizedHeaders['content-length']) {
    normalizedHeaders['content-length'] = String(bodyBuf.length);
  }
  req.headers = normalizedHeaders;

  const res = new http.ServerResponse(req);
  const bodyChunks: Buffer[] = [];

  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);

  res.write = ((chunk: unknown, ...args: unknown[]) => {
    if (chunk !== undefined && chunk !== null) {
      bodyChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
    }
    return origWrite(chunk as never, ...(args as []));
  }) as typeof res.write;

  const done = new Promise<InProcessHttpResponse>((resolve) => {
    res.end = ((chunk?: unknown, ...args: unknown[]) => {
      if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
        bodyChunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const result = origEnd(chunk as never, ...(args as []));
      const rawBuf = Buffer.concat(bodyChunks);
      resolve({
        status: res.statusCode,
        headers: res.getHeaders() as Record<string, string | string[] | undefined>,
        bodyBuffer: rawBuf,
        async json<T>() {
          return JSON.parse(rawBuf.toString('utf8')) as T;
        },
        async arrayBuffer() {
          return rawBuf.buffer.slice(rawBuf.byteOffset, rawBuf.byteOffset + rawBuf.byteLength);
        }
      });
      return result;
    }) as typeof res.end;
  });

  expressApp(req, res);

  if (bodyBuf.length > 0) {
    req.push(bodyBuf);
  }
  req.push(null);

  return done;
}

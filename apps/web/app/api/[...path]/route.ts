import { NextRequest, NextResponse } from 'next/server';

const API = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:3001';
const HOP = new Set(['host', 'connection', 'content-length', 'content-encoding', 'transfer-encoding']);

async function proxy(request: NextRequest, path: string[]): Promise<NextResponse> {
  const url = new URL(`${API}/${path.join('/')}`);
  url.search = request.nextUrl.search;
  const headers = new Headers(request.headers);
  for (const name of HOP) headers.delete(name);
  const hasBody = !['GET', 'HEAD'].includes(request.method);
  const upstream = await fetch(url, {
    method: request.method,
    headers,
    body: hasBody ? await request.arrayBuffer() : undefined,
    redirect: 'manual',
  });

  const responseHeaders = new Headers();
  upstream.headers.forEach((value, key) => {
    if (key.toLowerCase() === 'set-cookie' || HOP.has(key.toLowerCase())) return;
    responseHeaders.set(key, value);
  });
  const response = new NextResponse(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
  const cookies =
    typeof upstream.headers.getSetCookie === 'function' ? upstream.headers.getSetCookie() : [];
  for (const cookie of cookies) response.headers.append('set-cookie', cookie);
  return response;
}

type Context = { params: Promise<{ path: string[] }> };

async function handle(request: NextRequest, context: Context) {
  const { path } = await context.params;
  return proxy(request, path);
}

export const GET = handle;
export const POST = handle;
export const PATCH = handle;
export const PUT = handle;
export const DELETE = handle;

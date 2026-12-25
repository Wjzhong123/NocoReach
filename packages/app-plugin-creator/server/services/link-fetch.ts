import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

export interface FetchedLink {
  url: string;
  title: string;
  text: string;
}

const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 300_000;
const MAX_TEXT_CHARS = 24_000;
const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
]);

export function isPrivateIp(address: string): boolean {
  const ip = address.toLowerCase().replace(/^::ffff:/, '');
  const family = isIP(ip);
  if (family === 4) {
    const [a, b] = ip.split('.').map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 198 && (b === 18 || b === 19))
    );
  }
  if (family === 6) {
    const normalized = ip.startsWith('::') ? ip : ip;
    return (
      normalized === '::' ||
      normalized === '::1' ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd') ||
      normalized.startsWith('fe8') ||
      normalized.startsWith('fe9') ||
      normalized.startsWith('fea') ||
      normalized.startsWith('feb') ||
      normalized.startsWith('ff') ||
      normalized.startsWith('::ffff:')
    );
  }
  return true;
}

export async function assertPublicLinkUrl(rawUrl: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('INVALID_URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('INVALID_URL');
  }
  if (url.username || url.password) {
    throw new Error('INVALID_URL');
  }
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_HOSTNAMES.has(hostname) || hostname.endsWith('.localhost')) {
    throw new Error('PRIVATE_URL');
  }
  if (isIP(hostname)) {
    if (isPrivateIp(hostname)) throw new Error('PRIVATE_URL');
    return url;
  }
  const addresses = await lookup(hostname, { all: true, verbatim: true });
  if (addresses.length === 0 || addresses.some((a) => isPrivateIp(a.address))) {
    throw new Error('PRIVATE_URL');
  }
  return url;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(Number(dec)),
    );
}

function extractHtmlContent(html: string): { title: string; text: string } {
  const title =
    decodeEntities(
      html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '',
    ).trim() ||
    decodeEntities(
      html.match(
        /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i,
      )?.[1] ?? '',
    ).trim();
  const cleaned = html
    .replace(
      /<(script|style|noscript|svg|template|iframe)\b[^>]*>[\s\S]*?<\/\1>/gi,
      ' ',
    )
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<br\s*\/?>|<\/(p|div|li|h[1-6]|section|article|tr)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ');
  const text = decodeEntities(cleaned)
    .replace(/[ \t\r\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()
    .slice(0, MAX_TEXT_CHARS);
  return { title, text };
}

async function readCapped(response: Response): Promise<string> {
  const declared = Number(response.headers.get('content-length') ?? '0');
  if (declared > MAX_RESPONSE_BYTES * 2) {
    throw new Error('RESPONSE_TOO_LARGE');
  }
  if (!response.body) return '';
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = '';
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) throw new Error('RESPONSE_TOO_LARGE');
      result += decoder.decode(value, { stream: true });
    }
    result += decoder.decode();
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return result;
}

export async function fetchPublicLink(rawUrl: string): Promise<FetchedLink> {
  let current = await assertPublicLinkUrl(rawUrl);
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
    const response = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
      headers: {
        'user-agent': 'NocoReachCreatorWorkbench/1.0 (+link-analysis)',
        accept: 'text/html,text/plain,application/json;q=0.9,*/*;q=0.5',
      },
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) throw new Error('LINK_REDIRECT_INVALID');
      current = await assertPublicLinkUrl(
        new URL(location, current).toString(),
      );
      continue;
    }
    if (!response.ok) throw new Error('LINK_UNREACHABLE');
    const contentType = (
      response.headers.get('content-type') ?? ''
    ).toLowerCase();
    if (
      contentType &&
      !/text\/html|application\/xhtml|text\/plain|application\/json/.test(
        contentType,
      )
    ) {
      throw new Error('LINK_UNSUPPORTED_TYPE');
    }
    const body = await readCapped(response);
    if (
      /text\/html|application\/xhtml/.test(contentType) ||
      /<html[\s>]/i.test(body)
    ) {
      const { title, text } = extractHtmlContent(body);
      return { url: current.toString(), title, text };
    }
    return {
      url: current.toString(),
      title: '',
      text: body.trim().slice(0, MAX_TEXT_CHARS),
    };
  }
  throw new Error('LINK_REDIRECT_LIMIT');
}

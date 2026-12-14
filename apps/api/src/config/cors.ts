import type { IncomingHttpHeaders } from 'node:http';

const TRUSTED_HOST_SUFFIXES = [
  '.run.app',
  '.usercontent.goog',
  '.googleusercontent.com',
  '.web.app',
  '.firebaseapp.com',
];

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

function normalizeHostHeader(rawHost: string): string {
  const firstEntry = rawHost.split(',')[0]?.trim().toLowerCase() ?? '';
  // Strip default HTTP/HTTPS ports if proxies include :80 or :443 while URL.host omits them
  return firstEntry.replace(/:(80|443)$/, '');
}

function extractHostnameWithoutPort(normalizedHost: string): string {
  if (!normalizedHost) return '';
  if (normalizedHost.startsWith('[')) {
    const endBracket = normalizedHost.indexOf(']');
    return endBracket >= 0 ? normalizedHost.slice(0, endBracket + 1) : normalizedHost;
  }
  const colonIdx = normalizedHost.lastIndexOf(':');
  return colonIdx > 0 ? normalizedHost.slice(0, colonIdx) : normalizedHost;
}

export function isAllowedRequestOrigin(
  origin: string | undefined,
  headers: IncomingHttpHeaders,
  allowedOrigins: string[]
): boolean {
  // Requests with no Origin (e.g. same-origin GETs, server health probes, curl) pass
  if (!origin) {
    return true;
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return false;
  }

  if (parsedOrigin.protocol !== 'http:' && parsedOrigin.protocol !== 'https:') {
    return false;
  }

  const normalizedOrigin = parsedOrigin.origin.toLowerCase();
  if (allowedOrigins.some((allowed) => allowed.toLowerCase() === normalizedOrigin)) {
    return true;
  }

  const originHost = parsedOrigin.host.toLowerCase();
  const originHostname = parsedOrigin.hostname.toLowerCase();

  // Same-origin check against reverse-proxy headers (Cloud Run / AI Studio / Nginx) and Host
  const forwardedHostRaw = headers['x-forwarded-host'];
  const hostRaw = headers.host;
  const candidateHosts: string[] = [];

  if (typeof forwardedHostRaw === 'string' && forwardedHostRaw.trim()) {
    candidateHosts.push(normalizeHostHeader(forwardedHostRaw));
  } else if (Array.isArray(forwardedHostRaw) && forwardedHostRaw[0]) {
    candidateHosts.push(normalizeHostHeader(forwardedHostRaw[0]));
  }

  if (typeof hostRaw === 'string' && hostRaw.trim()) {
    candidateHosts.push(normalizeHostHeader(hostRaw));
  }

  for (const candidateHost of candidateHosts) {
    if (!candidateHost) continue;
    if (originHost === candidateHost) {
      return true;
    }
    // Reverse proxies commonly terminate TLS on 443 and forward to local :3000 without rewriting Host
    if (
      typeof forwardedHostRaw === 'string' &&
      originHostname === extractHostnameWithoutPort(candidateHost)
    ) {
      return true;
    }
  }

  if (LOCAL_HOSTNAMES.has(originHostname)) {
    return true;
  }

  return TRUSTED_HOST_SUFFIXES.some((suffix) => originHostname.endsWith(suffix));
}

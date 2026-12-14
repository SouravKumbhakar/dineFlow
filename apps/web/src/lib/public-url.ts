const PUBLIC_QR_ORIGIN_STORAGE_KEY = 'dineflow_public_qr_origin';

export function normalizeAppOrigin(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

export function loadSavedPublicQrOrigin(): string {
  try {
    return localStorage.getItem(PUBLIC_QR_ORIGIN_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function savePublicQrOrigin(origin: string): void {
  try {
    const normalized = normalizeAppOrigin(origin);
    if (normalized) {
      localStorage.setItem(PUBLIC_QR_ORIGIN_STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(PUBLIC_QR_ORIGIN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability
  }
}

/**
 * Resolves the public customer-facing origin for scannable QR codes.
 * When accessed from AI Studio's private dev preview host (`ais-dev-*`),
 * automatically maps to the public published counterpart (`ais-pre-*`)
 * so customer phone scans never hit private workspace authentication.
 */
export function getPublicAppOrigin(overrideOrigin?: string): string {
  if (overrideOrigin) {
    const normalized = normalizeAppOrigin(overrideOrigin);
    if (normalized) return normalized;
  }

  const saved = loadSavedPublicQrOrigin();
  if (saved) {
    const normalizedSaved = normalizeAppOrigin(saved);
    if (normalizedSaved) return normalizedSaved;
  }

  if (typeof window === 'undefined') return '';

  const { protocol, host, origin } = window.location;
  if (host.startsWith('ais-dev-')) {
    return `${protocol}//${host.replace(/^ais-dev-/, 'ais-pre-')}`;
  }

  return origin;
}

export function isPrivateDevPreviewOrigin(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.startsWith('ais-dev-');
}

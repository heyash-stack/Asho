/**
 * Centralized input validation, XSS sanitization, and image upload guards.
 */

const ALLOWED_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
export const MAX_MENU_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB strict limit

/**
 * Strips HTML tags, control chars, and trims/caps text length to prevent XSS & payload bloat.
 */
export function sanitizeText(value: string, maxLength = 120): string {
  return value
    .replace(/<[^>]*>/g, '') // remove any HTML/script tags
    .replace(/[\u0000-\u001F\u007F]/g, '') // remove ASCII control characters
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength);
}

/**
 * Extracts strictly 10 Indian mobile digits.
 */
export function sanitizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length > 10) return digits.slice(-10);
  return digits;
}

export function isValidIndianPhone(value: string): boolean {
  return /^[6-9]\d{9}$/.test(value) || /^\d{10}$/.test(value);
}

/**
 * Sanitizes UPI Transaction / UTR reference to safe alphanumeric tokens.
 */
export function sanitizeUpiRef(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40);
}

/**
 * Validates and bounds integer prices in INR.
 */
export function sanitizePrice(value: string | number, min = 1, max = 50000): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < min || rounded > max) return null;
  return rounded;
}

/**
 * Validates star ratings strictly in [1, 5].
 */
export function sanitizeRating(value: number): number {
  const rounded = Math.round(value);
  return Math.min(5, Math.max(1, Number.isFinite(rounded) ? rounded : 5));
}

/**
 * Guards image URLs so `javascript:` or `data:text/html` payloads can never be rendered.
 */
export function sanitizeSafeImageUrl(url?: string | null): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://')) return trimmed;
  if (trimmed.startsWith('data:image/jpeg;base64,') || trimmed.startsWith('data:image/png;base64,') || trimmed.startsWith('data:image/webp;base64,')) {
    return trimmed;
  }
  return undefined;
}

/**
 * Strict client-side guard matching Supabase Storage `menu-images` bucket policy:
 * Only JPG, PNG, WEBP and max 2 MB.
 */
export function validateMenuImageFile(file: File): { valid: boolean; error?: string } {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type) || !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      error: 'Only JPG, PNG, or WEBP images are allowed.',
    };
  }
  if (file.size > MAX_MENU_IMAGE_BYTES) {
    return {
      valid: false,
      error: 'Image size must be 2 MB or less.',
    };
  }
  if (file.size === 0) {
    return { valid: false, error: 'Selected image file is empty.' };
  }
  return { valid: true };
}

/**
 * Input sanitisation for free-text fields. Output is always rendered through
 * React's escaping (no dangerouslySetInnerHTML anywhere), so this is defence in depth:
 * strips control characters, HTML tags and normalises whitespace.
 */
export function sanitizeText(value: unknown, { multiline = false }: { multiline?: boolean } = {}): string {
  if (typeof value !== 'string') return '';
  let out = value.normalize('NFKC');
  // Remove control characters except tab/newline (when multiline)
  out = multiline
    ? out.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    : out.replace(/[\u0000-\u001F\u007F]/g, ' ');
  // Strip HTML / script tags
  out = out.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  out = multiline ? out.replace(/\r\n?/g, '\n').replace(/\n{4,}/g, '\n\n\n') : out.replace(/\s+/g, ' ');
  return out.trim();
}

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizeStaffId(value: string): string {
  return value.trim().toUpperCase().replace(/\s+/g, '');
}


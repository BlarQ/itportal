import { REFERENCE_TIMEZONE } from './constants';

const TICKET_REFERENCE_REGEX = /^(IT[-]?\d{4}[-]?\d{4,6}|IT\d{14}\d{3,}|[A-Z0-9-]{6,30})$/i;

export function isValidTicketReference(reference: string): boolean {
  return TICKET_REFERENCE_REGEX.test(reference.trim());
}

/**
 * Formats a Date into YYYYMMDDHHMMSS in the Africa/Lagos timezone.
 */
export function getLagosTimestampParts(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: REFERENCE_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      map[part.type] = part.value;
    }
  }

  const year = map.year || '2026';
  const month = (map.month || '01').padStart(2, '0');
  const day = (map.day || '01').padStart(2, '0');
  const hour = (map.hour === '24' ? '00' : map.hour || '00').padStart(2, '0');
  const minute = (map.minute || '00').padStart(2, '0');
  const second = (map.second || '00').padStart(2, '0');

  return `${year}${month}${day}${hour}${minute}${second}`;
}

/**
 * Generates a distinct, unique ticket reference in the format:
 * IT-YYYY-NNNNN
 * Ensures log IDs are completely distinct, memorable, and never look similar.
 * Example: IT-2026-48201
 */
export function buildTicketReference(serialNumber: number, existingRefs: Set<string>, now: Date = new Date()): {
  reference: string;
  nextSerial: number;
} {
  const year = now.getFullYear();
  let candidate = '';
  let attempts = 0;

  // Generate distinct, high-contrast 5-digit number so each Log ID is visually distinct
  // and does not share a long, repetitive string of identical timestamp characters
  do {
    const distinctNumber = Math.floor(10000 + Math.random() * 90000);
    candidate = `IT-${year}-${distinctNumber}`;
    attempts++;
  } while (existingRefs.has(candidate) && attempts < 100);

  if (existingRefs.has(candidate)) {
    candidate = `IT-${year}-${Date.now().toString().slice(-5)}`;
  }

  return {
    reference: candidate,
    nextSerial: (serialNumber || 1) + 1,
  };
}


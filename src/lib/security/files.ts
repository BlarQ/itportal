import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const UPLOAD_LIMITS = {
  maxFiles: 5,
  maxFileBytes: 10 * 1024 * 1024, // 10 MB per file
  maxTotalBytes: 25 * 1024 * 1024, // 25 MB per submission
} as const;

type Sniffer = (buf: Buffer) => boolean;

interface AllowedType {
  mime: string;
  kind: 'image' | 'document';
  declared: string[]; // acceptable browser-declared MIME types
  sniff: Sniffer;
}

const startsWith = (sig: number[], offset = 0): Sniffer => (buf) =>
  buf.length >= offset + sig.length && sig.every((b, i) => buf[offset + i] === b);

const isZip = startsWith([0x50, 0x4b, 0x03, 0x04]);
const isOle = startsWith([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const zipContaining = (marker: string): Sniffer => (buf) => isZip(buf) && buf.includes(Buffer.from(marker));

const isPlainText: Sniffer = (buf) => {
  const sample = buf.subarray(0, 64 * 1024);
  if (sample.includes(0)) return false;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(sample.subarray(0, Math.max(0, sample.length - 4)));
    return true;
  } catch {
    return false;
  }
};

const OFFICE_XML = 'application/vnd.openxmlformats-officedocument';

export const ALLOWED_FILE_TYPES: Record<string, AllowedType> = {
  png: { mime: 'image/png', kind: 'image', declared: ['image/png'], sniff: startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
  jpg: { mime: 'image/jpeg', kind: 'image', declared: ['image/jpeg', 'image/pjpeg'], sniff: startsWith([0xff, 0xd8, 0xff]) },
  jpeg: { mime: 'image/jpeg', kind: 'image', declared: ['image/jpeg', 'image/pjpeg'], sniff: startsWith([0xff, 0xd8, 0xff]) },
  gif: { mime: 'image/gif', kind: 'image', declared: ['image/gif'], sniff: startsWith([0x47, 0x49, 0x46, 0x38]) },
  webp: {
    mime: 'image/webp',
    kind: 'image',
    declared: ['image/webp'],
    sniff: (b) => startsWith([0x52, 0x49, 0x46, 0x46])(b) && startsWith([0x57, 0x45, 0x42, 0x50], 8)(b),
  },
  pdf: { mime: 'application/pdf', kind: 'document', declared: ['application/pdf'], sniff: startsWith([0x25, 0x50, 0x44, 0x46, 0x2d]) },
  docx: { mime: `${OFFICE_XML}.wordprocessingml.document`, kind: 'document', declared: [`${OFFICE_XML}.wordprocessingml.document`], sniff: zipContaining('word/') },
  xlsx: { mime: `${OFFICE_XML}.spreadsheetml.sheet`, kind: 'document', declared: [`${OFFICE_XML}.spreadsheetml.sheet`], sniff: zipContaining('xl/') },
  pptx: { mime: `${OFFICE_XML}.presentationml.presentation`, kind: 'document', declared: [`${OFFICE_XML}.presentationml.presentation`], sniff: zipContaining('ppt/') },
  doc: { mime: 'application/msword', kind: 'document', declared: ['application/msword'], sniff: isOle },
  xls: { mime: 'application/vnd.ms-excel', kind: 'document', declared: ['application/vnd.ms-excel'], sniff: isOle },
  txt: { mime: 'text/plain', kind: 'document', declared: ['text/plain'], sniff: isPlainText },
  csv: { mime: 'text/csv', kind: 'document', declared: ['text/csv', 'application/vnd.ms-excel', 'text/plain'], sniff: isPlainText },
  log: { mime: 'text/plain', kind: 'document', declared: ['text/plain'], sniff: isPlainText },
};

export const ACCEPT_ATTRIBUTE = Object.keys(ALLOWED_FILE_TYPES).map((e) => `.${e}`).join(',');

export interface ValidatedFile {
  originalName: string;
  extension: string;
  mime: string;
  size: number;
  buffer: Buffer;
}

export function sanitizeFileName(name: string): string {
  const base = path.basename(name).normalize('NFKC');
  const cleaned = base.replace(/[^\w.\- ()]+/g, '_').replace(/\.{2,}/g, '.').replace(/^\.+/, '');
  return (cleaned || 'attachment').slice(0, 120);
}

/** Validates extension whitelist, declared MIME, size and actual file signature. */
export async function validateUpload(file: File): Promise<{ ok: true; file: ValidatedFile } | { ok: false; error: string }> {
  const originalName = sanitizeFileName(file.name || 'attachment');
  const parts = originalName.toLowerCase().split('.');
  const extension = parts.length > 1 ? parts.pop()! : '';
  const allowed = ALLOWED_FILE_TYPES[extension];

  if (!allowed) {
    return { ok: false, error: `"${originalName}" is not an approved file type.` };
  }
  if (file.size <= 0) {
    return { ok: false, error: `"${originalName}" is empty.` };
  }
  if (file.size > UPLOAD_LIMITS.maxFileBytes) {
    return { ok: false, error: `"${originalName}" exceeds the 10 MB per-file limit.` };
  }
  const declared = (file.type || '').toLowerCase();
  if (declared && declared !== 'application/octet-stream' && !allowed.declared.includes(declared)) {
    return { ok: false, error: `"${originalName}" has a file type that does not match its extension.` };
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!allowed.sniff(buffer)) {
    return { ok: false, error: `"${originalName}" content does not match a valid .${extension} file.` };
  }

  return { ok: true, file: { originalName, extension, mime: allowed.mime, size: buffer.length, buffer } };
}

const UPLOAD_ROOT = path.join(process.cwd(), '.data', 'uploads');

/** Stores the file outside the public web root under a random name. */
export function storeUpload(ticketId: string, file: ValidatedFile): string {
  const safeTicketDir = ticketId.replace(/[^\w-]/g, '');
  const dir = path.join(UPLOAD_ROOT, safeTicketDir);
  fs.mkdirSync(dir, { recursive: true });
  const storageName = `${crypto.randomUUID()}.${file.extension}`;
  fs.writeFileSync(path.join(dir, storageName), file.buffer, { mode: 0o600 });
  return `${safeTicketDir}/${storageName}`;
}

export function readStoredUpload(storageName: string): Buffer | null {
  const resolved = path.resolve(UPLOAD_ROOT, storageName);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) return null; // path traversal guard
  if (!fs.existsSync(resolved)) return null;
  return fs.readFileSync(resolved);
}

export function deleteStoredUpload(storageName: string): void {
  const resolved = path.resolve(UPLOAD_ROOT, storageName);
  if (resolved.startsWith(UPLOAD_ROOT + path.sep) && fs.existsSync(resolved)) fs.unlinkSync(resolved);
}


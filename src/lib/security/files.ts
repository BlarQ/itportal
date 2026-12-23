import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { getSupabaseAdmin, isSupabaseNetworkError, markSupabaseUnreachable } from '@/lib/supabase/admin';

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
const SUPABASE_ATTACHMENTS_BUCKET = process.env.SUPABASE_ATTACHMENTS_BUCKET || 'ticket-attachments';

/** Stores the file outside the public web root under a random name. */
export function storeUpload(ticketId: string, file: ValidatedFile): string {
  const safeTicketDir = ticketId.replace(/[^\w-]/g, '');
  const storageName = `${safeTicketDir}/${crypto.randomUUID()}.${file.extension}`;
  try {
    const dir = path.join(UPLOAD_ROOT, safeTicketDir);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(UPLOAD_ROOT, storageName), file.buffer, { mode: 0o600 });
  } catch (err) {
    // Allow serverless read-only environments to continue if Supabase Storage sync is configured
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code !== 'EROFS' && code !== 'EACCES') {
      throw err;
    }
    console.warn('[Files] Local upload disk is read-only; relying on Supabase Storage sync.');
  }
  return storageName;
}

/** Best-effort upload sync to private Supabase Storage bucket for cloud/serverless deployments. */
export async function syncUploadToSupabaseStorage(
  storageName: string,
  file: ValidatedFile
): Promise<boolean> {
  const admin = getSupabaseAdmin();
  if (!admin) return false;

  try {
    const { error } = await admin.storage
      .from(SUPABASE_ATTACHMENTS_BUCKET)
      .upload(storageName, file.buffer, {
        contentType: file.mime,
        upsert: true,
      });

    if (error) {
      if (isSupabaseNetworkError(error)) {
        markSupabaseUnreachable();
      } else {
        console.warn('[Files] Supabase Storage upload skipped:', error.message);
      }
      return false;
    }
    return true;
  } catch (err) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUnreachable();
    } else {
      console.warn('[Files] Supabase Storage upload exception:', err);
    }
    return false;
  }
}

export function readStoredUpload(storageName: string): Buffer | null {
  const resolved = path.resolve(UPLOAD_ROOT, storageName);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) return null; // path traversal guard
  if (!fs.existsSync(resolved)) return null;
  return fs.readFileSync(resolved);
}

/** Reads attachment bytes from local disk first, falling back to Supabase Storage when configured. */
export async function readStoredUploadAsync(storageName: string): Promise<Buffer | null> {
  const local = readStoredUpload(storageName);
  if (local) return local;

  const admin = getSupabaseAdmin();
  if (!admin) return null;

  try {
    const { data, error } = await admin.storage
      .from(SUPABASE_ATTACHMENTS_BUCKET)
      .download(storageName);

    if (error || !data) {
      if (error && isSupabaseNetworkError(error)) markSupabaseUnreachable();
      return null;
    }
    return Buffer.from(await data.arrayBuffer());
  } catch (err) {
    if (isSupabaseNetworkError(err)) markSupabaseUnreachable();
    return null;
  }
}

export function deleteStoredUpload(storageName: string): { deleted: boolean; bytesFreed: number } {
  const resolved = path.resolve(UPLOAD_ROOT, storageName);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep) || !fs.existsSync(resolved)) {
    return { deleted: false, bytesFreed: 0 };
  }
  let bytesFreed = 0;
  try {
    bytesFreed = fs.statSync(resolved).size;
  } catch {
    bytesFreed = 0;
  }
  fs.unlinkSync(resolved);

  // Remove empty parent ticket directory cleanly (never UPLOAD_ROOT itself)
  const parentDir = path.dirname(resolved);
  if (parentDir !== UPLOAD_ROOT && parentDir.startsWith(UPLOAD_ROOT + path.sep)) {
    try {
      const remaining = fs.readdirSync(parentDir);
      if (remaining.length === 0) {
        fs.rmdirSync(parentDir);
      }
    } catch {
      // Ignore cleanup race conditions
    }
  }

  return { deleted: true, bytesFreed };
}

/** Batch-deletes attachment objects from private Supabase Storage bucket when configured. */
export async function deleteUploadsFromSupabaseStorage(storageNames: string[]): Promise<boolean> {
  const uniqueNames = Array.from(new Set(storageNames.map((n) => n.trim()).filter(Boolean)));
  if (uniqueNames.length === 0) return true;

  const admin = getSupabaseAdmin();
  if (!admin) return false;

  try {
    // Supabase Storage remove() accepts batches of paths; chunk by 100 for safety
    for (let i = 0; i < uniqueNames.length; i += 100) {
      const chunk = uniqueNames.slice(i, i + 100);
      const { error } = await admin.storage.from(SUPABASE_ATTACHMENTS_BUCKET).remove(chunk);
      if (error) {
        if (isSupabaseNetworkError(error)) {
          markSupabaseUnreachable();
          return false;
        }
        console.warn('[Files] Supabase Storage delete warning:', error.message);
      }
    }
    return true;
  } catch (err) {
    if (isSupabaseNetworkError(err)) {
      markSupabaseUnreachable();
    } else {
      console.warn('[Files] Supabase Storage delete exception:', err);
    }
    return false;
  }
}

export interface DiskUploadEntry {
  storageName: string;
  size: number;
  modifiedAt: string;
}

export interface LocalUploadDiskStats {
  totalFiles: number;
  totalBytes: number;
  orphanFiles: DiskUploadEntry[];
  orphanBytes: number;
}

/** Scans local `.data/uploads` to compute real disk footprint and detect unreferenced orphan files. */
export function scanLocalUploadsDisk(referencedStorageNames: Set<string>): LocalUploadDiskStats {
  const stats: LocalUploadDiskStats = {
    totalFiles: 0,
    totalBytes: 0,
    orphanFiles: [],
    orphanBytes: 0,
  };

  if (!fs.existsSync(UPLOAD_ROOT)) return stats;

  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        try {
          const fileStat = fs.statSync(fullPath);
          const relName = path.relative(UPLOAD_ROOT, fullPath).split(path.sep).join('/');
          stats.totalFiles += 1;
          stats.totalBytes += fileStat.size;
          if (!referencedStorageNames.has(relName)) {
            stats.orphanFiles.push({
              storageName: relName,
              size: fileStat.size,
              modifiedAt: fileStat.mtime.toISOString(),
            });
            stats.orphanBytes += fileStat.size;
          }
        } catch {
          // Skip unreadable entries
        }
      }
    }
  };

  walk(UPLOAD_ROOT);
  return stats;
}

/** Returns local database file size in bytes (0 if not yet present). */
export function getLocalDatabaseFileSize(): number {
  const dbPath = path.join(process.cwd(), '.data', 'joehan-service-desk.db.json');
  try {
    if (fs.existsSync(dbPath)) {
      return fs.statSync(dbPath).size;
    }
  } catch {
    // Ignore stat errors
  }
  return 0;
}


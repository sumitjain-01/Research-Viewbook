import { NextResponse } from 'next/server';
import { v2 as cloudinary } from 'cloudinary';
import { chartStorage } from '@/lib/storage';
import { ALLOWED_IMAGE_EXT, validateUpload } from '@/lib/validation';

// Configure Cloudinary from the CLOUDINARY_URL env var (set in Vercel dashboard)
if (process.env.CLOUDINARY_URL) {
  cloudinary.config({ secure: true });
}

export const runtime = 'nodejs';

/**
 * Chart upload endpoint.
 *
 * Validates type and size, re-checks the magic bytes rather than trusting the
 * declared MIME type, and lets the storage layer generate the filename so a
 * hostile name can never escape the upload directory.
 */

const MAGIC: Array<{ mime: string; bytes: number[]; offset?: number }> = [
  { mime: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { mime: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { mime: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38] },
  { mime: 'image/webp', bytes: [0x57, 0x45, 0x42, 0x50], offset: 8 },
];

function sniff(buf: Buffer): string | null {
  for (const sig of MAGIC) {
    const offset = sig.offset ?? 0;
    if (buf.length < offset + sig.bytes.length) continue;
    if (sig.bytes.every((b, i) => buf[offset + i] === b)) return sig.mime;
  }
  return null;
}

export async function POST(request: Request) {
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'No file supplied' }, { status: 400 });
    }

    const check = validateUpload({ type: file.type, size: file.size });
    if (!check.ok) return NextResponse.json({ error: check.error }, { status: 400 });

    const data = Buffer.from(await file.arrayBuffer());
    const sniffed = sniff(data);
    if (!sniffed) {
      return NextResponse.json({ error: 'That file is not a valid image' }, { status: 400 });
    }

    const stored = await chartStorage.save({
      data,
      originalName: file.name || 'chart',
      mimeType: sniffed,
      ext: ALLOWED_IMAGE_EXT[sniffed] ?? '.png',
    });

    return NextResponse.json(stored);
  } catch {
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}

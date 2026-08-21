import { promises as fs } from 'fs';
import path from 'path';
import crypto from 'crypto';

/**
 * Chart storage abstraction.
 *
 * MVP writes to public/uploads/charts and stores the public path in the
 * database. To move to S3/Cloudinary later, implement the same two methods and
 * swap the export — callers only ever see `{ filePath, fileName }`.
 */

export const UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'charts');
export const PUBLIC_PREFIX = '/uploads/charts';

export interface StoredFile {
  fileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
}

export interface ChartStorage {
  save(input: { data: Buffer; originalName: string; mimeType: string; ext: string }): Promise<StoredFile>;
  remove(filePath: string): Promise<void>;
}

/** Strips anything that could escape the upload directory. */
function safeBaseName(name: string) {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 60) || 'chart';
}

export const localChartStorage: ChartStorage = {
  async save({ data, originalName, mimeType, ext }) {
    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
    const stem = safeBaseName(originalName).replace(/\.[^.]+$/, '');
    const fileName = `${unique}-${stem}${ext}`;
    const absolute = path.join(UPLOAD_DIR, fileName);

    // Defence in depth: never write outside the upload directory.
    if (!absolute.startsWith(UPLOAD_DIR + path.sep)) {
      throw new Error('Invalid upload path');
    }

    await fs.writeFile(absolute, data);
    return {
      fileName: safeBaseName(originalName),
      filePath: `${PUBLIC_PREFIX}/${fileName}`,
      mimeType,
      fileSize: data.byteLength,
    };
  },

  async remove(filePath) {
    if (!filePath.startsWith(PUBLIC_PREFIX + '/')) return;
    const absolute = path.join(UPLOAD_DIR, path.basename(filePath));
    if (!absolute.startsWith(UPLOAD_DIR + path.sep)) return;
    await fs.rm(absolute, { force: true });
  },
};

export const chartStorage = localChartStorage;

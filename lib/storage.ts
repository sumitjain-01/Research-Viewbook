import crypto from 'crypto';
import { v2 as cloudinary } from 'cloudinary';

/**
 * Chart storage — uses Cloudinary in production (Vercel filesystem is read-only).
 * Set CLOUDINARY_URL=cloudinary://api_key:api_secret@cloud_name in env vars.
 */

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

function safeBaseName(name: string) {
  const base = crypto.createHash('md5').update(name).digest('hex').slice(0, 8);
  return base;
}

export const cloudinaryStorage: ChartStorage = {
  async save({ data, originalName, mimeType }) {
    const publicId = `viewbook/charts/${Date.now()}-${safeBaseName(originalName)}`;

    const result = await new Promise<{ secure_url: string; public_id: string; bytes: number }>(
      (resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          { public_id: publicId, resource_type: 'image', overwrite: false },
          (err, res) => {
            if (err || !res) reject(err ?? new Error('Cloudinary upload failed'));
            else resolve(res as { secure_url: string; public_id: string; bytes: number });
          },
        );
        stream.end(data);
      },
    );

    return {
      fileName: originalName || 'chart',
      filePath: result.secure_url,
      mimeType,
      fileSize: result.bytes,
    };
  },

  async remove(filePath) {
    // filePath is the Cloudinary secure_url — extract public_id (without extension) and delete
    try {
      const match = filePath.match(/\/v\d+\/(viewbook\/charts\/[^.]+)/);
      if (match) {
        await cloudinary.uploader.destroy(match[1], { resource_type: 'image' });
      }
    } catch {
      // best-effort delete
    }
  },
};

export const chartStorage = cloudinaryStorage;

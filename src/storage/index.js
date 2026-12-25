import fs from 'node:fs';
import path from 'node:path';
import { createS3Storage } from './s3.js';

export const KEY_PATTERN = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

/** Photograph storage. Local disk under DATA_DIR unless S3 settings are present. */
export function createStorage({ dataDir, s3 }) {
  if (s3) return createS3Storage(s3);
  const dir = path.join(dataDir, 'media');
  fs.mkdirSync(dir, { recursive: true });
  const file = key => {
    if (!KEY_PATTERN.test(key)) throw new Error('Invalid storage key');
    return path.join(dir, key);
  };
  return {
    type: 'local',
    put: (key, buffer) => fs.promises.writeFile(file(key), buffer),
    delete: key => fs.promises.rm(file(key), { force: true }),
    url: key => `/media/${key}`,
    path: file
  };
}

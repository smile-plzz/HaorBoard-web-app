import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const S3_KEYS = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY', 'S3_PUBLIC_URL'];

export function loadConfig(env = process.env) {
  const isProduction = env.NODE_ENV === 'production';
  if (isProduction && !env.SESSION_SECRET) {
    throw new Error('Missing environment variable SESSION_SECRET. Add it in the service environment settings and redeploy.');
  }
  const present = S3_KEYS.filter(key => env[key]);
  if (present.length && present.length !== S3_KEYS.length) {
    throw new Error('Incomplete object storage settings. Set all of ' + S3_KEYS.join(', ') + ' or none of them.');
  }
  return {
    isProduction,
    port: Number(env.PORT) || 3000,
    dataDir: env.DATA_DIR || path.join(ROOT, 'data'),
    publicDir: path.join(ROOT, 'public'),
    sessionSecret: env.SESSION_SECRET || 'local-development-only-secret',
    adminPhone: env.ADMIN_PHONE || '',
    adminPassword: env.ADMIN_PASSWORD || '',
    // Demonstration listings are on by default for development, off by default in production.
    seedDemo: env.SEED_DEMO_DATA === 'true' || (!isProduction && env.SEED_DEMO_DATA !== 'false'),
    publicBaseUrl: (env.PUBLIC_BASE_URL || '').replace(/\/+$/, ''),
    s3: present.length ? {
      endpoint: env.S3_ENDPOINT.replace(/\/+$/, ''),
      bucket: env.S3_BUCKET,
      region: env.S3_REGION || 'auto',
      accessKeyId: env.S3_ACCESS_KEY_ID,
      secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      publicUrl: env.S3_PUBLIC_URL.replace(/\/+$/, '')
    } : null
  };
}

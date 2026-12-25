// S3-compatible storage (Cloudflare R2, AWS S3, MinIO) signed with AWS Signature V4.
import crypto from 'node:crypto';

const sha256 = data => crypto.createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const encodeSegment = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());

/** Returns the headers to send, including Authorization. The URL must have no query string. */
export function signRequest({ method, url, headers = {}, body = '', region, accessKeyId, secretAccessKey, date = new Date() }) {
  const target = new URL(url);
  const amzDate = date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256(body);
  const all = { ...headers, host: target.host, 'x-amz-content-sha256': payloadHash, 'x-amz-date': amzDate };
  const names = Object.keys(all).map(n => n.toLowerCase()).sort();
  const lower = Object.fromEntries(Object.entries(all).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
  const canonicalPath = target.pathname.split('/').map(s => encodeSegment(decodeURIComponent(s))).join('/');
  const canonical = [method, canonicalPath, '', names.map(n => `${n}:${lower[n]}\n`).join(''), names.join(';'), payloadHash].join('\n');
  const scope = `${day}/${region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');
  const key = hmac(hmac(hmac(hmac('AWS4' + secretAccessKey, day), region), 's3'), 'aws4_request');
  const signature = hmac(key, toSign).toString('hex');
  return {
    ...lower,
    authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope},SignedHeaders=${names.join(';')},Signature=${signature}`
  };
}

export function createS3Storage(settings, fetcher = fetch) {
  const objectUrl = key => `${settings.endpoint}/${encodeSegment(settings.bucket)}/${encodeSegment(key)}`;
  async function send(method, key, body, headers) {
    const url = objectUrl(key);
    const signed = signRequest({ method, url, headers, body: body || '', ...settings });
    delete signed.host; // fetch sets Host itself, with the same value
    const response = await fetcher(url, { method, headers: signed, body, signal: AbortSignal.timeout(30000) });
    if (!response.ok && !(method === 'DELETE' && response.status === 404)) {
      throw new Error(`Object storage ${method} failed with status ${response.status}`);
    }
  }
  return {
    type: 's3',
    put: (key, buffer, contentType) => send('PUT', key, buffer, { 'content-type': contentType }),
    delete: key => send('DELETE', key),
    url: key => `${settings.publicUrl}/${encodeSegment(key)}`
  };
}

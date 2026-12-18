import crypto from 'node:crypto';

export function sha256(value) {
  const normalized = typeof value === 'string' ? value : canonicalJson(value);
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

export function canonicalJson(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const keys = Object.keys(value).sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`);
  return `{${entries.join(',')}}`;
}

export function hashIp(ip) {
  if (!ip) return null;
  return sha256(String(ip)).slice(0, 16);
}

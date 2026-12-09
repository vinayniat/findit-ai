import crypto from 'node:crypto';

export function generateShortId(prefix) {
  const token = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${token}`;
}

export function generateHandoffCode() {
  const num = crypto.randomInt(100000, 999999);
  return `PKP-${num}`;
}

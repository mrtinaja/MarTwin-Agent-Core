import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
function key() {
  const value = process.env.CREDENTIAL_ENCRYPTION_KEY;
  if (!value || value.length < 32) throw new Error('CREDENTIAL_ENCRYPTION_KEY debe contener al menos 32 caracteres aleatorios.');
  return createHash('sha256').update(value).digest();
}
export function encrypt(value: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  return [iv.toString('base64'), cipher.update(value, 'utf8', 'base64') + cipher.final('base64'), cipher.getAuthTag().toString('base64')].join('.');
}
export function decrypt(value: string) {
  const [iv, data, tag] = value.split('.');
  const cipher = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
  cipher.setAuthTag(Buffer.from(tag, 'base64'));
  return cipher.update(data, 'base64', 'utf8') + cipher.final('utf8');
}

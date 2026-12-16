import { hashSeedString } from './dailyGenerator';

/**
 * Lightweight deterministic hex obfuscation for the #1 optimal entity ID
 * stored in static public/daily/YYYY-MM.json files (prevents casual JSON spoilers).
 */
export function encodeOptimalToken(promptId: string, entityId: string): string {
  const seed = hashSeedString(`sweet-spot-token:${promptId}`);
  const bytes = new TextEncoder().encode(entityId);
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    const mask = ((seed >>> ((i % 4) * 8)) ^ ((i * 31 + 17) & 0xff)) & 0xff;
    hex += (bytes[i] ^ mask).toString(16).padStart(2, '0');
  }
  return hex;
}

export function decodeOptimalToken(promptId: string, token: string): string {
  const seed = hashSeedString(`sweet-spot-token:${promptId}`);
  const clean = token.trim();
  if (clean.length === 0 || clean.length % 2 !== 0) return '';
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    const byte = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(byte)) return '';
    const mask = ((seed >>> ((i % 4) * 8)) ^ ((i * 31 + 17) & 0xff)) & 0xff;
    bytes[i] = byte ^ mask;
  }
  return new TextDecoder().decode(bytes);
}

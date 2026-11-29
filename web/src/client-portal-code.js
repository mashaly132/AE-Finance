// Use browser/WebCrypto secure randomness and never store or log plaintext codes.
export const CLIENT_PORTAL_CODE_PATTERN=/^AF-[0-9A-F]{32}$/;
export function generateClientPortalCode(randomBytes=crypto.getRandomValues(new Uint8Array(16))) {
  if(!(randomBytes instanceof Uint8Array)||randomBytes.length!==16)
    throw new Error('بيانات الكود غير صالحة');
  return 'AF-'+Array.from(randomBytes,b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
}
export async function hashClientPortalCode(code) {
  const normalized=String(code||'').trim().toUpperCase();
  if(!CLIENT_PORTAL_CODE_PATTERN.test(normalized))
    throw new Error('كود العميل غير صالح');
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(normalized));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
}

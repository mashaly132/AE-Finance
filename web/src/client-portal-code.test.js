import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { generateClientPortalCode,hashClientPortalCode,CLIENT_PORTAL_CODE_PATTERN } from './client-portal-code.js';
if(!globalThis.crypto)globalThis.crypto=webcrypto;
test('customer access code uses 128 bits of CSPRNG entropy in canonical format',()=>{
 const code=generateClientPortalCode();
 assert.match(code,CLIENT_PORTAL_CODE_PATTERN);
 assert.equal(code.length,35);
 const different=generateClientPortalCode();
 assert.notEqual(code,different);
});
test('different clients get unique code hashes',async()=>{
 const a=generateClientPortalCode(new Uint8Array(16).fill(1));
 const b=generateClientPortalCode(new Uint8Array(16).fill(2));
 assert.notEqual(a,b);
 assert.notEqual(await hashClientPortalCode(a),await hashClientPortalCode(b));
});
test('SHA-256 hashes are opaque and consistent regardless of letter casing',async()=>{
 const raw='AF-abcdefabcdefabcdefabcdefabcdefab';
 const digest=await hashClientPortalCode(raw);
 assert.match(digest,/^[a-f0-9]{64}$/);
 assert.equal(digest,await hashClientPortalCode(raw.toUpperCase()));
 assert.ok(!digest.includes(raw));
});
test('invalid short or malformed codes fail closed',async()=>{
 await assert.rejects(hashClientPortalCode('1234'));
 await assert.rejects(hashClientPortalCode('AF-AAAA'));
 assert.throws(()=>generateClientPortalCode(new Uint8Array(8)));
});

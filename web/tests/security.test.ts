import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encrypt, decrypt } from '../lib/crypto.ts';
import { seed, workspaceSchema } from '../lib/domain.ts';
test('Las credenciales usan cifrado autenticado con nonce único', () => {
  process.env.CREDENTIAL_ENCRYPTION_KEY = 'ab'.repeat(32);
  const a = encrypt('test-key-only'); const b = encrypt('test-key-only');
  assert.notEqual(a,b); assert.equal(decrypt(a),'test-key-only'); assert.ok(!a.includes('test-key-only'));
  const parts = a.split('.'); const tag = Buffer.from(parts[2],'base64'); tag[0] ^= 1; parts[2] = tag.toString('base64');
  assert.throws(()=>decrypt(parts.join('.')));
});
test('El cifrado rechaza una clave de despliegue incorrecta', () => {
  process.env.CREDENTIAL_ENCRYPTION_KEY = 'invalid'; assert.throws(()=>encrypt('test'));
});
test('Los documentos aceptan los ejemplos y limitan tamaño y estados', () => {
  assert.equal(workspaceSchema.safeParse(seed).success,true);
  const oversized = structuredClone(seed); oversized.documents[0].content = 'a'.repeat(20001);
  assert.equal(workspaceSchema.safeParse(oversized).success,false);
  assert.equal(workspaceSchema.safeParse({documents:[],tasks:[{id:seed.tasks[0].id,title:'test',status:'arbitrary'}]}).success,false);
});

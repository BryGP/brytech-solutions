// Pruebas del normalizador de la llave privada de Google (formas en que se pega en Vercel).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createSign } from 'node:crypto';
import { normalizePrivateKey } from '../api/_lib/sheets.js';

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });

function signs(key) {
  const s = createSign('RSA-SHA256');
  s.update('x');
  return s.sign(normalizePrivateKey(key)).length > 0;
}

test('PEM con saltos reales', () => assert.ok(signs(pem)));
test('PEM con \\n literales', () => assert.ok(signs(pem.replace(/\n/g, '\\n'))));
test('PEM entre comillas y con coma final (copiado del JSON)', () =>
  assert.ok(signs(`"${pem.replace(/\n/g, '\\n')}",`)));
test('PEM en una sola línea con espacios', () => assert.ok(signs(pem.replace(/\n/g, ' '))));
test('PEM con \\r\\n de Windows', () => assert.ok(signs(pem.replace(/\n/g, '\r\n'))));
test('JSON completo de la cuenta de servicio', () =>
  assert.ok(signs(JSON.stringify({ type: 'service_account', private_key: pem }))));
test('vacío', () => assert.equal(normalizePrivateKey(undefined), ''));
test('solo el cuerpo base64, sin encabezados', () =>
  assert.ok(signs(pem.replace(/-----[A-Z ]+-----/g, '').replace(/\n/g, ''))));

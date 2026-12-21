/* ============================================================
   api/_lib/sheets.js -- BryTech Solutions
   ------------------------------------------------------------
   Guarda cada lead como una fila nueva en Google Sheets, directo
   desde Vercel (sin Make). Usa una Service Account de Google:
   firmamos un JWT con su llave privada, lo cambiamos por un
   access token y llamamos a la API de Sheets. Sin dependencias.

   Variables de entorno:
     GOOGLE_SERVICE_ACCOUNT_EMAIL — campo "client_email" del JSON.
     GOOGLE_PRIVATE_KEY           — campo "private_key" del JSON.
     GOOGLE_SHEET_ID              — ID de la hoja (está en su URL).
     GOOGLE_SHEET_RANGE           — (opcional) por defecto "A:N"
                                    = primera pestaña, columnas A..N.

   La hoja debe estar compartida con el email de la Service
   Account como Editor. Se escribe con valueInputOption=RAW, así
   que un texto como "=IMPORTXML(...)" se guarda como texto y
   nunca se ejecuta como fórmula.
   ============================================================ */

import { env } from './env.js';
import { createSign } from 'node:crypto';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets';

let cachedToken = null; // { token, exp }

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}

/**
 * Acepta la llave privada como venga pegada en Vercel: con "\n" literales,
 * con saltos reales, entre comillas, en una sola línea con espacios, o incluso
 * el JSON completo de la cuenta de servicio. Devuelve un PEM válido.
 */
export function normalizePrivateKey(raw) {
  let k = String(raw ?? '').trim();
  if (!k) return '';
  if (k.startsWith('{')) {
    try { k = String(JSON.parse(k).private_key ?? ''); } catch { /* no era JSON */ }
  }
  k = k.replace(/^["']+|["',]+$/g, '').trim();
  k = k.replace(/\\r/g, '').replace(/\\n/g, '\n').replace(/\r/g, '');
  const m = k.match(/-----BEGIN ([A-Z ]+)-----([\s\S]*?)-----END \1-----/);
  if (!m) {
    // Solo pegaron el cuerpo base64, sin encabezados: lo envolvemos.
    const bare = k.replace(/\s+/g, '');
    if (/^[A-Za-z0-9+/=]{100,}$/.test(bare)) {
      return `-----BEGIN PRIVATE KEY-----\n${bare.match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----\n`;
    }
    return k;
  }
  const body = m[2].replace(/[^A-Za-z0-9+/=]/g, '');
  const lines = body.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${m[1]}-----\n${lines.join('\n')}\n-----END ${m[1]}-----\n`;
}

async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;

  const email = env('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const key = normalizePrivateKey(env('GOOGLE_PRIVATE_KEY'));
  if (!email || !key) throw new Error('Credenciales de Google no configuradas');

  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({
    iss: email,
    scope: SCOPE,
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600,
  }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  let signature;
  try {
    signature = signer.sign(key).toString('base64url');
  } catch (err) {
    // Pista para depurar sin revelar la llave: solo forma, nunca contenido.
    const raw = String(env('GOOGLE_PRIVATE_KEY') ?? '');
    throw new Error(`GOOGLE_PRIVATE_KEY inválida (${err.message}; largo ${raw.length}, `
      + `encabezado ${raw.includes('BEGIN') ? 'sí' : 'no'}, termina en END ${raw.trim().endsWith('-----') ? 'sí' : 'no'})`);
  }
  const jwt = `${header}.${claims}.${signature}`;

  const r = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`Google OAuth respondió ${r.status}`);

  const data = await r.json();
  cachedToken = { token: data.access_token, exp: now + (data.expires_in ?? 3600) };
  return cachedToken.token;
}

/**
 * Agrega una fila a la hoja.
 * @param {Array<string|number>} row
 */
export async function appendRow(row) {
  const sheetId = env('GOOGLE_SHEET_ID');
  if (!sheetId) throw new Error('GOOGLE_SHEET_ID no configurado');

  const range = env('GOOGLE_SHEET_RANGE') || 'A:N';
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}`
    + `/values/${encodeURIComponent(range)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;

  const token = await getAccessToken();
  const r = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ values: [row] }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error(`Google Sheets respondió ${r.status}`);
}

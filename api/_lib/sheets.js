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

async function getAccessToken() {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;

  const email = env('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  // Vercel guarda los saltos de línea como "\n" literales: los restauramos.
  const key = (env('GOOGLE_PRIVATE_KEY') ?? '').replace(/\\n/g, '\n');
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
  const jwt = `${header}.${claims}.${signer.sign(key).toString('base64url')}`;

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

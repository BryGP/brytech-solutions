/* ============================================================
   tests/test-lead.js -- BryTech Solutions
   ------------------------------------------------------------
   Pruebas de /api/lead SIN servidor y SIN gastar nada:
   se simulan OpenAI, Turnstile, Google y EmailJS con un fetch
   falso, y se revisa que cada candado haga su trabajo.

   Correr:  npm test
   ============================================================ */

import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';

/* ── Entorno simulado ───────────────────────────────────────── */

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });

Object.assign(process.env, {
  VERCEL_ENV: 'production',
  OPENAI_API_KEY: 'test-openai',
  TURNSTILE_SECRET_KEY: 'test-turnstile',
  GOOGLE_SERVICE_ACCOUNT_EMAIL: 'bot@test.iam.gserviceaccount.com',
  GOOGLE_PRIVATE_KEY: privateKey.export({ type: 'pkcs8', format: 'pem' }).replace(/\n/g, '\\n'),
  GOOGLE_SHEET_ID: 'sheet123',
  EMAILJS_PUBLIC_KEY: 'pub',
  EMAILJS_PRIVATE_KEY: 'priv',
  EMAILJS_SERVICE_ID: 'svc',
  EMAILJS_CLIENT_TEMPLATE_ID: 'tpl_client',
  EMAILJS_OWNER_TEMPLATE_ID: 'tpl_owner',
});

// waitUntil de Vercel: guardamos las promesas para esperarlas en la prueba.
let pending = [];
globalThis[Symbol.for('@vercel/request-context')] = {
  get: () => ({ waitUntil: (p) => pending.push(p) }),
};

let calls = [];
let turnstileOk = true;

globalThis.fetch = async (url, opts = {}) => {
  const u = String(url);
  calls.push({ url: u, body: opts.body });
  const json = (data, status = 200) => new Response(JSON.stringify(data), { status });

  if (u.includes('turnstile')) return json({ success: turnstileOk });
  if (u.includes('api.openai.com')) {
    return json({
      choices: [{
        message: {
          content: JSON.stringify({
            projectType: 'web_system',
            features: ['authentication', 'database', 'crud'],
            futureFeatures: [],
            undecidedFeatures: [],
            knownInformation: ['3 usuarios'],
            complexity: 'medium',
            summary: 'Sistema de inventario con login.',
            missingInformation: ['¿Necesita reportes?'],
          }),
        },
      }],
    });
  }
  if (u.includes('oauth2.googleapis.com')) return json({ access_token: 'tok', expires_in: 3600 });
  if (u.includes('sheets.googleapis.com')) return json({});
  if (u.includes('api.emailjs.com')) return new Response('OK', { status: 200 });
  throw new Error(`fetch inesperado: ${u}`);
};

const { default: handler } = await import('../api/lead.js');

/* ── Helpers ────────────────────────────────────────────────── */

let ipCounter = 0;

function makeReq(body, { origin = 'https://brygp-solutions.vercel.app', method = 'POST', ip, contentType = 'application/json' } = {}) {
  return {
    method,
    headers: {
      origin,
      'content-type': contentType,
      'x-real-ip': ip ?? `10.0.0.${++ipCounter}`,
    },
    body,
  };
}

function makeRes() {
  const res = { statusCode: 200, headers: {}, payload: undefined };
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (p) => { res.payload = p; return res; };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  return res;
}

let emailCounter = 0;
const validBody = () => ({
  nombre: 'Cliente Prueba',
  email: `cliente${++emailCounter}@example.com`,
  telefono: '442 123 4567',
  servicio: 'Desarrollo de Software',
  descripcion: 'Necesito un sistema de inventario con login para 3 usuarios.',
  website: '',
  turnstileToken: 'token-ok',
});

async function send(body, opts) {
  const res = makeRes();
  await handler(makeReq(body, opts), res);
  await Promise.all(pending);
  return res;
}

beforeEach(() => {
  calls = [];
  pending = [];
  turnstileOk = true;
});

/* ── Pruebas ────────────────────────────────────────────────── */

test('flujo feliz: analiza, guarda en Sheets y manda 2 correos', async () => {
  const res = await send(validBody());
  assert.equal(res.statusCode, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');

  const urls = calls.map((c) => c.url);
  assert.ok(urls.some((u) => u.includes('api.openai.com')));
  assert.ok(urls.some((u) => u.includes('sheets.googleapis.com') && u.includes('valueInputOption=RAW')));
  const emails = calls.filter((c) => c.url.includes('api.emailjs.com')).map((c) => JSON.parse(c.body));
  assert.equal(emails.length, 2);
  assert.ok(emails.every((e) => e.accessToken === 'priv'));

  const client = emails.find((e) => e.template_id === 'tpl_client');
  assert.match(client.template_params.estimate_text, /rango preliminar/);
  assert.equal(client.template_params.to_email.startsWith('cliente'), true);
});

test('servicio que no es software: sin OpenAI ni estimado al cliente', async () => {
  const res = await send({ ...validBody(), servicio: 'Armado de PCs & Workstations' });
  assert.equal(res.statusCode, 200);
  assert.ok(!calls.some((c) => c.url.includes('api.openai.com')));
  const client = calls
    .filter((c) => c.url.includes('api.emailjs.com'))
    .map((c) => JSON.parse(c.body))
    .find((e) => e.template_id === 'tpl_client');
  assert.doesNotMatch(client.template_params.estimate_text, /\$/);
});

test('rechaza métodos distintos de POST', async () => {
  const res = await send(validBody(), { method: 'GET' });
  assert.equal(res.statusCode, 405);
});

test('rechaza Content-Type que no es JSON', async () => {
  const res = await send(validBody(), { contentType: 'text/plain' });
  assert.equal(res.statusCode, 415);
});

test('rechaza otros orígenes y peticiones sin Origin', async () => {
  assert.equal((await send(validBody(), { origin: 'https://evil.example' })).statusCode, 403);
  assert.equal((await send(validBody(), { origin: '' })).statusCode, 403);
  assert.equal(calls.length, 0, 'no debe gastar ninguna API');
});

test('honeypot: finge éxito y no gasta nada', async () => {
  const res = await send({ ...validBody(), website: 'http://spam.example' });
  assert.equal(res.statusCode, 200);
  assert.equal(calls.length, 0);
});

test('Turnstile fallido bloquea antes de OpenAI', async () => {
  turnstileOk = false;
  const res = await send(validBody());
  assert.equal(res.statusCode, 403);
  assert.ok(!calls.some((c) => c.url.includes('api.openai.com')));
});

test('sin TURNSTILE_SECRET_KEY en producción falla cerrado', async () => {
  const saved = process.env.TURNSTILE_SECRET_KEY;
  delete process.env.TURNSTILE_SECRET_KEY;
  try {
    const res = await send(validBody());
    assert.equal(res.statusCode, 503);
  } finally {
    process.env.TURNSTILE_SECRET_KEY = saved;
  }
});

test('validación: campos vacíos, tipos raros, email temporal, servicio inventado', async () => {
  const cases = [
    { descripcion: '' },
    { descripcion: 'corto' },
    { email: 'no-es-email' },
    { email: 'x@mailinator.com' },
    { servicio: 'Hackear la NASA' },
    { nombre: { $gt: '' } },
    { descripcion: 'x'.repeat(2001) },
    { descripcion: 'hola <script>alert(1)</script> quiero una web' },
    { descripcion: 'ver http://a.com http://b.com http://c.com por favor' },
    { telefono: 'abc' },
  ];
  for (const override of cases) {
    const res = await send({ ...validBody(), ...override });
    assert.equal(res.statusCode, 400, `debió rechazar ${JSON.stringify(override).slice(0, 60)}`);
  }
  assert.ok(!calls.some((c) => c.url.includes('api.openai.com')));
});

test('rate limit por IP: el 4º envío en 10 min se bloquea', async () => {
  const ip = '203.0.113.7';
  for (let i = 0; i < 3; i++) {
    assert.equal((await send(validBody(), { ip })).statusCode, 200);
  }
  assert.equal((await send(validBody(), { ip })).statusCode, 429);
});

test('rate limit por email: el 3er envío del mismo correo se bloquea', async () => {
  const body = validBody();
  assert.equal((await send(body)).statusCode, 200);
  assert.equal((await send(body)).statusCode, 200);
  assert.equal((await send(body)).statusCode, 429);
});

test('si OpenAI falla, el lead igual se guarda y se avisa', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('api.openai.com')) return new Response('{}', { status: 500 });
    return realFetch(url, opts);
  };
  try {
    const res = await send(validBody());
    assert.equal(res.statusCode, 200);
    const sheet = calls.find((c) => c.url.includes('sheets.googleapis.com'));
    assert.ok(sheet);
    const row = JSON.parse(sheet.body).values[0];
    assert.equal(row.length, 9);                 // versión compacta A..I
    assert.equal(row[6], '—');                   // sin IA no hay estimado
    assert.equal(row[8], 'Nuevo');
    assert.equal(calls.filter((c) => c.url.includes('api.emailjs.com')).length, 2);
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('acepta variables con sufijo 2 (p. ej. TURNSTILE_SECRET_KEY2)', async () => {
  const saved = process.env.TURNSTILE_SECRET_KEY;
  delete process.env.TURNSTILE_SECRET_KEY;
  process.env.TURNSTILE_SECRET_KEY2 = saved;
  try {
    const res = await send(validBody());
    assert.equal(res.statusCode, 200);
    assert.ok(calls.some((c) => c.url.includes('turnstile') && String(c.body).includes(saved)));
  } finally {
    process.env.TURNSTILE_SECRET_KEY = saved;
    delete process.env.TURNSTILE_SECRET_KEY2;
  }
});

test('VITE_TURNSTILE_DISABLED=1 omite Turnstile (interruptor temporal)', async () => {
  turnstileOk = false;
  process.env.VITE_TURNSTILE_DISABLED = '1';
  try {
    const res = await send(validBody());
    assert.equal(res.statusCode, 200);
    assert.ok(!calls.some((c) => c.url.includes('turnstile')));
  } finally {
    delete process.env.VITE_TURNSTILE_DISABLED;
  }
});

test('usa gpt-6-luna con razonamiento bajo y sin temperature', async () => {
  await send(validBody());
  const ai = JSON.parse(calls.find((c) => c.url.includes('api.openai.com')).body);
  assert.equal(ai.model, 'gpt-6-luna');
  assert.equal(ai.reasoning_effort, 'low');
  assert.equal(ai.temperature, undefined);
  assert.equal(ai.max_tokens, undefined);
  assert.deepEqual(ai.response_format, { type: 'json_object' });
});

test('si el modelo nuevo no está disponible, usa gpt-4o-mini de respaldo', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('api.openai.com') && JSON.parse(opts.body).model === 'gpt-6-luna') {
      calls.push({ url: String(url), body: opts.body });
      return new Response(JSON.stringify({ error: { message: 'model not found' } }), { status: 404 });
    }
    return realFetch(url, opts);
  };
  try {
    const res = await send(validBody());
    assert.equal(res.statusCode, 200);
    const models = calls.filter((c) => c.url.includes('api.openai.com')).map((c) => JSON.parse(c.body).model);
    assert.deepEqual(models, ['gpt-6-luna', 'gpt-4o-mini']);
    const sheet = JSON.parse(calls.find((c) => c.url.includes('sheets.googleapis.com')).body).values[0];
    assert.notEqual(sheet[6], '—'); // hubo estimado gracias al respaldo
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('reintenta una vez si Gmail da un error pasajero', async () => {
  const realFetch = globalThis.fetch;
  let failed = false;
  globalThis.fetch = async (url, opts) => {
    if (String(url).includes('api.emailjs.com') && !failed) {
      failed = true;
      calls.push({ url: String(url), body: opts.body });
      return new Response('Gmail_API: Internal error encountered.', { status: 412 });
    }
    return realFetch(url, opts);
  };
  try {
    const res = await send(validBody());
    assert.equal(res.statusCode, 200);
    assert.equal(calls.filter((c) => c.url.includes('api.emailjs.com')).length, 3);
  } finally {
    globalThis.fetch = realFetch;
  }
});

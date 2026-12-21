/* ============================================================
   api/_lib/security.js -- BryTech Solutions
   ------------------------------------------------------------
   Candados compartidos por los endpoints públicos.

   1. Origen:      solo el dominio del sitio (y previews de Vercel)
                   puede llamar la API desde un navegador.
   2. Turnstile:   prueba anti-bot de Cloudflare verificada en el
                   servidor (el token no se puede falsificar).
   3. Rate limit:  límite por IP en memoria. Es "mejor esfuerzo"
                   (cada instancia tiene su propia memoria); el
                   límite real va en Vercel Firewall (ver docs).
   4. Validación:  tipos, longitudes, email, dominios temporales,
                   contenido sospechoso y honeypot.

   Variables de entorno:
     TURNSTILE_SECRET_KEY — Secret Key del widget de Turnstile.
     ALLOWED_ORIGINS      — (opcional) orígenes extra separados por coma,
                            p. ej. un dominio propio futuro.
   ============================================================ */

import { env } from './env.js';

/* ── 1. Origen ──────────────────────────────────────────────── */

const DEFAULT_ORIGINS = [
  'https://brygp-solutions.vercel.app',
];

function allowedOrigins() {
  const list = new Set(DEFAULT_ORIGINS);

  for (const o of (env('ALLOWED_ORIGINS') ?? '').split(',')) {
    if (o.trim()) list.add(o.trim().replace(/\/$/, ''));
  }

  // Deploys de preview: Vercel expone su propia URL en estas variables.
  if (process.env.VERCEL_ENV !== 'production') {
    for (const v of [process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]) {
      if (v) list.add(`https://${v}`);
    }
  }

  // Desarrollo local (vercel dev).
  if (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === 'development') {
    list.add('http://localhost:3000');
  }

  return list;
}

/**
 * true si la petición viene de un origen permitido.
 * Sin header Origin (curl, scripts) se rechaza.
 */
export function isAllowedOrigin(req) {
  const origin = req.headers?.origin;
  if (!origin) return false;
  return allowedOrigins().has(origin);
}

/** IP del cliente según los headers que pone Vercel. */
export function clientIp(req) {
  const real = req.headers?.['x-real-ip'];
  if (real) return String(real);
  const fwd = req.headers?.['x-forwarded-for'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return 'unknown';
}

/* ── 2. Turnstile ───────────────────────────────────────────── */

/**
 * Verifica el token de Turnstile con Cloudflare.
 * @returns {Promise<{ok: boolean, reason?: string}>}
 */
export async function verifyTurnstile(token, ip) {
  // Interruptor temporal: VITE_TURNSTILE_DISABLED=1 apaga la verificación
  // (el frontend lee la misma variable y deja de mostrar el widget).
  if (['1', 'true'].includes(String(process.env.VITE_TURNSTILE_DISABLED ?? '').toLowerCase())) {
    console.warn('[security] Turnstile desactivado por VITE_TURNSTILE_DISABLED.');
    return { ok: true, reason: 'disabled' };
  }

  const secret = env('TURNSTILE_SECRET_KEY');

  if (!secret) {
    // En producción fallamos cerrados: sin llave no entra nadie.
    if (process.env.VERCEL_ENV === 'production') {
      return { ok: false, reason: 'turnstile_not_configured' };
    }
    console.warn('[security] TURNSTILE_SECRET_KEY no configurada; se omite en desarrollo/preview.');
    return { ok: true, reason: 'skipped_dev' };
  }

  if (!token || typeof token !== 'string' || token.length > 2048) {
    return { ok: false, reason: 'missing_token' };
  }

  try {
    const body = new URLSearchParams({ secret, response: token });
    if (ip && ip !== 'unknown') body.set('remoteip', ip);

    const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(8_000),
    });
    const data = await r.json();
    return data.success ? { ok: true } : { ok: false, reason: 'turnstile_failed' };
  } catch {
    return { ok: false, reason: 'turnstile_unreachable' };
  }
}

/* ── 3. Rate limit en memoria ───────────────────────────────── */

const buckets = new Map();

/**
 * Permite `max` peticiones por `windowMs` para una llave (IP, email...).
 * @returns {boolean} true si todavía está dentro del límite
 */
export function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);

  if (hits.length >= max) {
    buckets.set(key, hits);
    return false;
  }

  hits.push(now);
  buckets.set(key, hits);

  // Limpieza para que el Map no crezca sin fin.
  if (buckets.size > 5_000) {
    for (const [k, v] of buckets) {
      if (!v.some((t) => now - t < windowMs)) buckets.delete(k);
    }
  }
  return true;
}

/* ── 4. Validación ──────────────────────────────────────────── */

export const LIMITS = {
  nombre: 100,
  email: 254,
  telefono: 20,
  servicio: 60,
  descripcion: 2000,
};

const BLOCKED_DOMAINS = new Set([
  'tempmail.com', 'throwaway.email', 'guerrillamail.com',
  'mailinator.com', 'yopmail.com', 'dispostable.com',
  'sharklasers.com', 'grr.la', 'guerrillamailblock.com',
  'tempail.com', 'fakeinbox.com', 'temp-mail.org',
  '10minutemail.com', 'trashmail.com', 'getnada.com',
]);

/** Servicios válidos: deben coincidir con el <select> del formulario. */
export const SERVICES = new Set([
  'Desarrollo de Software',
  'Infraestructura en la Nube',
  'Seguridad Informática & Redes',
  'Respaldo y Recuperación',
  'Armado de PCs & Workstations',
  'Despliegue de Software',
  'Soporte Técnico Especializado',
  'Mantenimiento Preventivo',
  'Mantenimiento Correctivo',
  'Consultoría & Capacitación TI',
  'Otro',
]);

const EMAIL_RE = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/;

const SUSPICIOUS = [
  /<script[\s>]/i,
  /javascript:/i,
  /\bon\w+\s*=/i,
  /<iframe/i,
  /<object/i,
  /<embed/i,
  /\[url[=\]]/i,
];

function looksSuspicious(text) {
  const t = String(text ?? '');
  if (SUSPICIOUS.some((re) => re.test(t))) return true;
  return (t.match(/https?:\/\//gi) ?? []).length >= 3; // 3+ enlaces = spam
}

/** Quita etiquetas HTML y caracteres de control; normaliza espacios. */
export function clean(value, max) {
  return String(value ?? '')
    .replace(/<[^>]*>/g, '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, max);
}

/**
 * Valida y limpia el cuerpo de /api/lead.
 * @returns {{ ok: true, data: Object } | { ok: false, error: string }}
 */
export function validateLead(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Solicitud inválida.' };
  }

  // Campos de texto deben ser strings (evita objetos/arrays inyectados).
  for (const f of ['nombre', 'email', 'telefono', 'servicio', 'descripcion']) {
    if (body[f] !== undefined && typeof body[f] !== 'string') {
      return { ok: false, error: 'Solicitud inválida.' };
    }
  }

  // Rechazar antes de limpiar si algo viene demasiado largo.
  for (const [f, max] of Object.entries(LIMITS)) {
    if ((body[f] ?? '').length > max) {
      return { ok: false, error: `El campo "${f}" es demasiado largo.` };
    }
  }

  const data = {
    nombre: clean(body.nombre, LIMITS.nombre),
    email: clean(body.email, LIMITS.email).toLowerCase(),
    telefono: clean(body.telefono, LIMITS.telefono),
    servicio: clean(body.servicio, LIMITS.servicio),
    descripcion: clean(body.descripcion, LIMITS.descripcion),
  };

  if (data.nombre.length < 2) return { ok: false, error: 'Escribe tu nombre.' };
  if (!EMAIL_RE.test(data.email)) return { ok: false, error: 'Correo electrónico inválido.' };
  if (BLOCKED_DOMAINS.has(data.email.split('@')[1])) {
    return { ok: false, error: 'Usa un correo real, no temporal.' };
  }
  if (data.telefono && !/^\d{7,15}$/.test(data.telefono.replace(/[\s\-()+]/g, ''))) {
    return { ok: false, error: 'Teléfono inválido.' };
  }
  if (!SERVICES.has(data.servicio)) return { ok: false, error: 'Selecciona un tipo de servicio.' };
  if (data.descripcion.length < 10) {
    return { ok: false, error: 'Cuéntame un poco más de tu proyecto (mínimo 10 caracteres).' };
  }
  if (looksSuspicious(body.descripcion) || looksSuspicious(body.nombre)) {
    return { ok: false, error: 'El mensaje contiene contenido no permitido.' };
  }

  if (!data.telefono) data.telefono = 'No proporcionado';
  return { ok: true, data };
}

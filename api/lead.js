/* ============================================================
   api/lead.js -- BryTech Solutions
   ------------------------------------------------------------
   Único endpoint público del formulario de contacto (v2.1).

   FLUJO (ya sin Make.com):
     Navegador ── POST /api/lead ──▶ candados (ver abajo)
                                       │ responde 200 de inmediato
                                       ▼ en segundo plano (waitUntil)
                             OpenAI analiza la descripción (+ Pricing Engine)
                                       ├─▶ Google Sheets: fila nueva
                                       ├─▶ EmailJS: aviso para Bryan con el análisis
                                       └─▶ EmailJS: confirmación al cliente
                                                    (con rango preliminar si aplica)

   CANDADOS, en orden (el más barato primero):
     1. Solo POST con Content-Type JSON.
     2. Origen permitido (solo el dominio del sitio).
     3. Honeypot: si un bot llena el campo oculto, fingimos éxito.
     4. Rate limit por IP y global (memoria de la instancia).
     5. Validación estricta de campos.
     6. Rate limit por email.
     7. Cloudflare Turnstile verificado en el servidor.
     Solo si pasa todo se gasta OpenAI / Sheets / EmailJS.

   Body:
     { nombre, email, telefono?, servicio, descripcion,
       website (honeypot, debe ir vacío), turnstileToken }

   Respuestas: 200 ok · 400 datos · 403 origen/anti-bot ·
               405 método · 415 tipo · 429 límite · 503 sin configurar
   ============================================================ */

import { env } from './_lib/env.js';
import { waitUntil } from '@vercel/functions';
import {
  isAllowedOrigin, clientIp, verifyTurnstile, rateLimit, validateLead,
} from './_lib/security.js';
import { analyzeRequirement } from './_lib/analyze.js';
import { appendRow } from './_lib/sheets.js';
import { sendTemplate } from './_lib/email.js';
import { projectTypeEs, featuresEs } from './_lib/labels.js';

/** Servicios en los que se analiza con IA. */
const AI_SERVICES = new Set(['Desarrollo de Software', 'Otro']);
/** Servicios en los que el cliente recibe un rango preliminar. */
const ESTIMATE_SERVICES = new Set(['Desarrollo de Software']);

const COMPLEXITY_ES = { simple: 'baja', medium: 'media', complex: 'alta' };

const fmt = (n) => Number(n).toLocaleString('es-MX', { maximumFractionDigits: 0 });

function deny(res, status, message) {
  return res.status(status).json({ status: 'error', message });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // 1. Método y tipo de contenido
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return deny(res, 405, 'Método no permitido.');
  }
  if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
    return deny(res, 415, 'Content-Type debe ser application/json.');
  }

  // 2. Origen
  if (!isAllowedOrigin(req)) {
    return deny(res, 403, 'Origen no permitido.');
  }

  const body = req.body ?? {};
  const ip = clientIp(req);

  // 3. Honeypot: éxito falso para que el bot no reintente
  if (typeof body.website === 'string' && body.website.trim() !== '') {
    return res.status(200).json({ status: 'success' });
  }

  // 4. Límites por IP y global
  if (!rateLimit(`ip:${ip}`, 3, 10 * 60_000) || !rateLimit('global', 40, 60 * 60_000)) {
    return deny(res, 429, 'Demasiadas solicitudes. Intenta de nuevo más tarde.');
  }

  // 5. Validación
  const v = validateLead(body);
  if (!v.ok) return deny(res, 400, v.error);
  const lead = v.data;

  // 6. Límite por email
  if (!rateLimit(`email:${lead.email}`, 2, 60 * 60_000)) {
    return deny(res, 429, 'Ya recibí tu solicitud. Te contactaré pronto.');
  }

  // 7. Turnstile
  const ts = await verifyTurnstile(body.turnstileToken, ip);
  if (!ts.ok) {
    if (ts.reason === 'turnstile_not_configured') {
      console.error('[lead] TURNSTILE_SECRET_KEY no configurada en producción.');
      return deny(res, 503, 'El formulario no está disponible por el momento.');
    }
    return deny(res, 403, 'No pudimos verificar que eres humano. Recarga la página e intenta de nuevo.');
  }

  // Todo lo caro se hace después de responder, para que el cliente no espere.
  waitUntil(processLead(lead));
  return res.status(200).json({ status: 'success' });
}

/* ── Procesamiento en segundo plano ─────────────────────────── */

async function processLead(lead) {
  const fecha = new Date().toISOString();

  let analysis = null;
  if (AI_SERVICES.has(lead.servicio)) {
    try {
      analysis = await analyzeRequirement(lead.descripcion);
    } catch (err) {
      console.error('[lead] Análisis IA falló:', err.message);
    }
  }

  const i = analysis?.interpretation;
  const e = analysis?.estimate;
  const missing = (i?.missingInformation ?? []).slice(0, 3);

  const giveEstimate = Boolean(e) && ESTIMATE_SERVICES.has(lead.servicio);
  const estimateText = giveEstimate
    ? `Con base en lo que me contaste, un rango preliminar para tu proyecto es de `
      + `$${fmt(e.estimatedMin)} a $${fmt(e.estimatedMax)} MXN. `
      + `Es solo una referencia: la cotización final la reviso personalmente contigo `
      + `una vez que aclaremos los detalles.`
    : 'Revisaré tu solicitud personalmente y te enviaré una propuesta a la medida.';

  const common = {
    user_name: lead.nombre,
    user_email: lead.email,
    user_phone: lead.telefono,
    service_type: lead.servicio,
    message: lead.descripcion,
    reply_to: lead.email,
    fecha: new Date(fecha).toLocaleString('es-MX', {
      timeZone: 'America/Mexico_City', dateStyle: 'medium', timeStyle: 'short',
    }),
  };

  const tasks = [
    appendRow([
      fecha,
      lead.nombre,
      lead.email,
      lead.telefono,
      projectTypeEs(i?.projectType),
      i?.complexity ?? '',
      e?.estimatedMin ?? '',
      e?.estimatedMax ?? '',
      lead.servicio,
      lead.descripcion,
      i?.summary ?? '',
      featuresEs(i?.features),
      missing.join(' | '),
      'Nuevo',
    ]),
    sendTemplate(env('EMAILJS_OWNER_TEMPLATE_ID'), {
      ...common,
      ai_summary: i?.summary ?? 'Sin análisis de IA (servicio no aplica o el análisis falló).',
      project_type: projectTypeEs(i?.projectType) || '—',
      complexity: COMPLEXITY_ES[i?.complexity] ?? i?.complexity ?? '—',
      features: featuresEs(i?.features) || '—',
      future_features: featuresEs(i?.futureFeatures) || '—',
      undecided_features: featuresEs(i?.undecidedFeatures) || '—',
      known_info: (i?.knownInformation ?? []).join(' · ') || '—',
      missing_questions: missing.join(' · ') || '—',
      estimate_range: e ? `$${fmt(e.estimatedMin)} – $${fmt(e.estimatedMax)} MXN` : '—',
      estimate_hours: e ? `${e.estimatedHoursMin}–${e.estimatedHoursMax} h` : '—',
      client_got_estimate: giveEstimate ? 'Sí' : 'No',
    }),
    sendTemplate(env('EMAILJS_CLIENT_TEMPLATE_ID'), {
      ...common,
      to_email: lead.email,
      estimate_text: estimateText,
      missing_questions: giveEstimate && missing.length
        ? `Para afinar la cotización me ayudaría saber: ${missing.join(' · ')}`
        : '',
    }),
  ];

  const names = ['sheets', 'email_bryan', 'email_cliente'];
  const results = await Promise.allSettled(tasks);
  results.forEach((r, idx) => {
    if (r.status === 'rejected') console.error(`[lead] ${names[idx]} falló:`, r.reason?.message);
  });
}

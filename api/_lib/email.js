/* ============================================================
   api/_lib/email.js -- BryTech Solutions
   ------------------------------------------------------------
   Envía correos con la API REST de EmailJS desde el servidor,
   firmados con la Private Key. Así las llaves ya no viven en el
   JavaScript del navegador y nadie puede usar tu cuenta de
   EmailJS para mandar spam.

   Requisitos en EmailJS (Account → Security):
     ✓ "Allow EmailJS API for non-browser applications"
     ✓ "Use Private Key"

   Variables de entorno:
     EMAILJS_PUBLIC_KEY         — Public Key (Account → API keys)
     EMAILJS_PRIVATE_KEY        — Private Key (Account → API keys)
     EMAILJS_SERVICE_ID         — ID del servicio de correo
     EMAILJS_CLIENT_TEMPLATE_ID — Template de confirmación al cliente
     EMAILJS_OWNER_TEMPLATE_ID  — Template de aviso de lead para Bryan
   ============================================================ */

import { env } from './env.js';

const SEND_URL = 'https://api.emailjs.com/api/v1.0/email/send';

/**
 * Envía un correo con un template de EmailJS.
 * Las variables {{...}} del template se llenan con `params`.
 * EmailJS escapa el HTML de {{var}}, así que el texto del cliente
 * no puede inyectar HTML en el correo.
 */
export async function sendTemplate(templateId, params) {
  const EMAILJS_PUBLIC_KEY = env('EMAILJS_PUBLIC_KEY');
  const EMAILJS_PRIVATE_KEY = env('EMAILJS_PRIVATE_KEY');
  const EMAILJS_SERVICE_ID = env('EMAILJS_SERVICE_ID');
  if (!EMAILJS_PUBLIC_KEY || !EMAILJS_PRIVATE_KEY || !EMAILJS_SERVICE_ID || !templateId) {
    throw new Error('EmailJS no configurado');
  }

  const r = await fetch(SEND_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      service_id: EMAILJS_SERVICE_ID,
      template_id: templateId,
      user_id: EMAILJS_PUBLIC_KEY,
      accessToken: EMAILJS_PRIVATE_KEY,
      template_params: params,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) {
    const text = await r.text().catch(() => '');
    throw new Error(`EmailJS respondió ${r.status}: ${text.slice(0, 200)}`);
  }
}

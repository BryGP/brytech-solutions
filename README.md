# BryTech Solutions

Sitio web oficial y plataforma de servicios de **BryTech Solutions** — ingeniería de software y tecnología profesional con base en Querétaro, México.

Producción: [brygp-solutions.vercel.app](https://brygp-solutions.vercel.app)

---

## Descripción

Aplicación full-stack que funciona como presencia digital principal de BryTech Solutions: catálogo de servicios, portal de contacto y API backend que analiza cada solicitud con IA, calcula un rango de precio, guarda el lead en Google Sheets y envía los correos, todo desde el servidor.

---

## Tech Stack

| Capa | Tecnología |
|---|---|
| Frontend | HTML5, CSS3, JavaScript ES6+ |
| Build Tool | Vite 6 |
| Backend | Vercel Serverless Functions (Node.js 20+) |
| IA | OpenAI GPT-4o-mini |
| Datos | Google Sheets API (Service Account) |
| Email | EmailJS REST API con Private Key (servidor) |
| Anti-bot | Cloudflare Turnstile |
| Deployment | Vercel (CI/CD automático desde `main`) |

---

## Arquitectura

```
[Formulario Web] ── Cloudflare Turnstile
      │
      ▼  POST /api/lead   (origen, honeypot, rate limit, validación, Turnstile)
[Vercel Serverless] ── responde 200 y sigue en segundo plano (waitUntil)
      ├──▶ OpenAI GPT-4o-mini → Pricing Engine   (api/_lib/analyze.js)
      ├──▶ Google Sheets     → fila del lead       (api/_lib/sheets.js)
      ├──▶ EmailJS           → aviso a Bryan con el análisis
      └──▶ EmailJS           → confirmación al cliente con rango preliminar
```

Detalle de seguridad y configuración: `docs/paso-7-seguridad-sin-make.txt`.

---

## Estructura del Proyecto

```
brytech-solutions/
│
├── api/                          # BACKEND — Vercel Serverless Functions
│   ├── lead.js                   # Único endpoint del formulario (candados + flujo)
│   ├── health.js                 # Health check
│   └── _lib/                     # Módulos internos (no son rutas públicas)
│       ├── analyze.js            # OpenAI + guards deterministas
│       ├── pricing.js            # Pricing Engine
│       ├── security.js           # Origen, Turnstile, rate limit, validación
│       ├── sheets.js             # Google Sheets (Service Account, sin dependencias)
│       └── email.js              # EmailJS REST con Private Key
│
├── src/                          # FRONTEND
│   ├── style.css
│   ├── main.js
│   ├── contact.js                # Formulario → POST /api/lead
│   └── particles.js
│
├── integrations/whatsapp/        # Webhook de WhatsApp (desactivado, ver README)
├── tests/test-lead.js            # npm test — pruebas sin gastar APIs
├── docs/                         # Documentación técnica por paso
├── index.html
├── vite.config.js
└── vercel.json                   # Headers de seguridad, CSP, rewrites SPA
```

---

## API Endpoints

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `POST` | `/api/lead` | Recibe el formulario, verifica candados y procesa el lead |

`/api/chat`, `/api/quote`, `/api/send-email` y los webhooks de WhatsApp se retiraron como
endpoints públicos en v2.1.0 para que nadie pueda gastar las APIs llamándolos directo.

---

## Guards Deterministas en `/api/chat`

El sistema aplica reglas de validación en backend para prevenir alucinaciones del modelo:

| Guard | Feature | Comportamiento |
|---|---|---|
| 1 | `two_factor_auth` | Solo si el usuario menciona 2FA / MFA explícitamente |
| 2 | `file_upload` | Solo si el usuario menciona subir/adjuntar/cargar archivos |
| 3 | `api_integration` | Pasa a `undecidedFeatures` si el usuario expresa duda |
| 4 | `authentication` | Se agrega automáticamente si `roles_permissions` está presente |
| 5 | `notifications` | Pasa a `undecidedFeatures` si el usuario expresa duda |

---

## Variables de Entorno

Configuradas en Vercel → **Project Settings → Environment Variables** (Production y Preview).
Lista completa y dónde obtener cada una: `docs/paso-7-seguridad-sin-make.txt`.

`OPENAI_API_KEY`, `TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`,
`GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `GOOGLE_SHEET_ID`,
`EMAILJS_PUBLIC_KEY`, `EMAILJS_PRIVATE_KEY`, `EMAILJS_SERVICE_ID`,
`EMAILJS_CLIENT_TEMPLATE_ID`, `EMAILJS_OWNER_TEMPLATE_ID`. Opcional: `OPENAI_MODEL` (por defecto `gpt-6-luna`).

---

## Deployment

Cualquier push a `main` dispara un build y deploy automático en Vercel.

```
main → Vercel CI/CD → brygp-solutions.vercel.app
```

---

## Changelog

| Versión | Descripción |
|---|---|
| `2.1.0` | Seguridad: Turnstile, validación de origen, rate limit, validación en servidor, CSP estricta, HSTS. Leads directo a Google Sheets y correos desde el servidor (sin Make.com). El cliente recibe un rango preliminar. Endpoints sin uso retirados. |
| `2.0.0` | Arquitectura full-stack. API layer completa: chatbot IA, Pricing Engine, cotización automática, proxy Make.com, webhook WhatsApp. Guards deterministas. Automatización Make.com → Sheets → Gmail. |
| `1.2.0` | Contenido enfocado en ingeniería: servicios, tech stack, branding y logo integrados. |
| `1.1.0` | Seguridad: HTTP headers, CSP, rate limiting, enlaces LinkedIn/GitHub. |
| `1.0.0` | Release inicial: SPA estática con formulario de contacto vía EmailJS. |

---

© 2026 BryTech Solutions · Desarrollado por [Bryan Alejandro Gonzalez Peñaloza](https://github.com/BryGP)

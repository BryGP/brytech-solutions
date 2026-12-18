# WhatsApp Business (pendiente)

Estos archivos estaban en `api/` y se movieron aquí en v2.1.0 para que **no se publiquen
como endpoints**. Aceptaban `POST` de cualquiera sin verificar la firma de Meta
(`X-Hub-Signature-256`) y reenviaban el texto a OpenAI, lo que permitía gastar tu saldo.

Para reactivarlos cuando Meta apruebe la cuenta:

1. Moverlos de vuelta a `api/`.
2. Verificar `X-Hub-Signature-256` con el App Secret de Meta antes de procesar el body.
3. Llamar a `analyzeRequirement()` de `api/_lib/analyze.js` en lugar de `fetch('/api/chat')`
   (ese endpoint ya no existe).

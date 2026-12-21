/* ============================================================
   api/_lib/env.js -- BryTech Solutions
   ------------------------------------------------------------
   Lee una variable de entorno y, si no existe, su versión con
   sufijo "2" (p. ej. TURNSTILE_SECRET_KEY2). Vercel no deja
   reutilizar un nombre que ya existe como variable "Sensitive"
   en otro entorno, así que algunas se crearon con ese sufijo.
   ============================================================ */

export function env(name) {
  const v = process.env[name];
  if (v !== undefined && v !== '') return v;
  const alt = process.env[`${name}2`];
  return alt !== undefined && alt !== '' ? alt : undefined;
}

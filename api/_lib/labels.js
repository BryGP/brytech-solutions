/* Nombres en español para mostrar en correos y en Sheets. */

export const PROJECT_TYPE_ES = {
  landing_page: 'Landing page',
  corporate_site: 'Sitio corporativo',
  web_system: 'Sistema web',
  api_rest: 'API REST',
  ecommerce: 'Tienda en línea',
  automation: 'Automatización',
  data_dashboard: 'Dashboard de datos',
  consulting: 'Consultoría',
  maintenance: 'Mantenimiento',
};

export const FEATURE_ES = {
  authentication: 'inicio de sesión',
  roles_permissions: 'roles y permisos',
  social_login: 'login con Google/Facebook',
  database: 'base de datos',
  crud: 'altas, bajas y cambios',
  migrations: 'migraciones de BD',
  reports: 'reportes',
  dashboard: 'panel con gráficas',
  data_export: 'exportar datos',
  api_integration: 'integración con APIs',
  payment_gateway: 'pagos en línea',
  whatsapp: 'WhatsApp',
  email_service: 'envío de correos',
  maps: 'mapas',
  ai_chatbot: 'chatbot con IA',
  ai_classification: 'análisis con IA',
  ai_generation: 'generación con IA',
  deployment: 'despliegue',
  hosting_setup: 'hosting',
  ssl_domain: 'dominio y SSL',
  docker: 'Docker',
  notifications: 'notificaciones',
  calendar_booking: 'agenda de citas',
  file_upload: 'carga de archivos',
  search: 'búsqueda y filtros',
  multi_language: 'varios idiomas',
  two_factor_auth: 'verificación en dos pasos',
  audit_log: 'bitácora de actividad',
  rate_limiting: 'protección anti-spam',
};

export const projectTypeEs = (t) => (t ? PROJECT_TYPE_ES[t] ?? t : '');
export const featuresEs = (list) => (list ?? []).map((f) => FEATURE_ES[f] ?? f).join(', ');

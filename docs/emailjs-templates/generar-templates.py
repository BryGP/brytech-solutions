# Genera los templates de EmailJS (variante B elegida). Uso: python3 generar-templates.py <carpeta_salida>
import re, sys, os
OUT=sys.argv[1]
SANS="-apple-system,BlinkMacSystemFont,'Segoe UI','Helvetica Neue',Helvetica,Arial,sans-serif"
SERIF="Georgia,'Times New Roman',serif"
MONO="'SFMono-Regular',Menlo,Consolas,'Liberation Mono','Courier New',monospace"
VARIANTS={
 'A':dict(name='Sans (todo en una sola letra)',title=SANS,body=SANS,label=SANS,num=SANS,tw='600',lt='1.2px',lsz='11px'),
 'B':dict(big=True,name='Serif en títulos + Sans en texto (editorial)',title=SERIF,body=SANS,label=SANS,num=SERIF,tw='400',lt='1.2px',lsz='11px'),
 'C':dict(name='Sans + Mono en etiquetas y números (técnico)',title=SANS,body=SANS,label=MONO,num=MONO,tw='600',lt='0.5px',lsz='11px'),
}
BG='#0a0a0b'; CARD='#111113'; BORDER='#232327'; LINE='#1c1c20'; TXT='#ececee'; MUTED='#8b8b94'; DIM='#5c5c66'; ACC='#22d3ee'
MARK='https://brygp-solutions.vercel.app/branding/brytech-mark.png'

def header(v,right=''):
    r=f'<td align="right" style="font-family:{v["label"]};font-size:{v["lsz"]};letter-spacing:{v["lt"]};text-transform:uppercase;color:{DIM};">{right}</td>' if right else ''
    return f'''<tr><td style="padding:22px 36px;border-bottom:1px solid {LINE};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td>
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;line-height:0;"><img src="{MARK}" width="18" height="21" alt="" style="display:block;border:0;width:18px;height:21px;"></td>
<td style="padding-left:12px;vertical-align:middle;font-family:{v["title"]};font-size:17px;color:{TXT};font-weight:{"700" if v["title"]!=SERIF else "400"};letter-spacing:0.2px;">BryTech <span style="color:{MUTED};font-weight:400;">Solutions</span></td>
</tr></table></td>{r}</tr></table></td></tr>'''

def label(v,t):
    if v["title"]==SERIF and v.get("big"):
        return f'<p style="margin:0 0 12px 0;font-family:{SERIF};font-size:19px;color:{TXT};">{t}</p>'
    return f'<p style="margin:0 0 10px 0;font-family:{v["label"]};font-size:{v["lsz"]};letter-spacing:{v["lt"]};text-transform:uppercase;color:{DIM};">{t}</p>'

def wrap(v,inner,footer,width=560):
    return f'''<!-- BryTech Solutions · variante {v["key"]}: {v["name"]} -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:{BG};">
<tr><td align="center" style="padding:40px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:{width}px;background-color:{CARD};border:1px solid {BORDER};border-radius:10px;">
{header(v, v.get("right",""))}
{inner}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:{width}px;"><tr>
<td style="padding:18px 8px 0 8px;font-family:{v["body"]};font-size:12px;line-height:1.6;color:{DIM};text-align:center;">{footer}</td></tr></table>
</td></tr></table>
'''

def client(v):
    B=f'font-family:{v["body"]};font-size:15px;line-height:1.7;color:{TXT};'
    inner=f'''<tr><td style="padding:40px 36px 0 36px;">
<p style="margin:0 0 22px 0;font-family:{v["title"]};font-size:{"34px" if v["title"]==SERIF else "28px"};font-weight:{v["tw"]};line-height:1.25;color:{TXT};letter-spacing:{"-0.2px" if v["title"]==SERIF else "-0.4px"};">Hola {{{{user_name}}}},</p>
<p style="margin:0 0 16px 0;{B}">Gracias por escribirme. Recibí tu solicitud sobre <span style="color:{TXT};font-weight:600;">{{{{service_type}}}}</span> y ya la estoy revisando con calma.</p>
</td></tr>
<tr><td style="padding:12px 36px 0 36px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-left:2px solid {ACC};">
<tr><td style="padding:4px 0 4px 18px;">
{label(v,"Primer vistazo a tu proyecto")}
<p style="margin:0;{B}">{{{{estimate_text}}}}</p>
{{{{#missing_questions}}}}<p style="margin:14px 0 0 0;font-family:{v["body"]};font-size:14px;line-height:1.65;color:{MUTED};">{{{{missing_questions}}}}</p>{{{{/missing_questions}}}}
</td></tr></table>
</td></tr>
<tr><td style="padding:28px 36px 0 36px;">
<p style="margin:0 0 16px 0;{B}">Te escribo en cuanto termine de revisarlo para platicar los detalles. Si es urgente, puedes responder a este correo o escribirme por <a href="https://wa.me/525555068830" style="color:{TXT};text-decoration:underline;">WhatsApp al 55 5506 8830</a>.</p>
<p style="margin:0;{B}">Saludos,</p>
</td></tr>
<tr><td style="padding:20px 36px 36px 36px;">
<p style="margin:0;font-family:{v["title"]};font-size:{"21px" if v["title"]==SERIF else "16px"};font-weight:{"400" if v["title"]==SERIF else "600"};color:{TXT};">Bryan Gonzalez</p>
<p style="margin:4px 0 0 0;font-family:{v["label"]};font-size:12px;color:{MUTED};">Ingeniero en Sistemas · BryTech Solutions</p>
<p style="margin:2px 0 0 0;font-family:{v["label"]};font-size:12px;"><a href="https://brygp-solutions.vercel.app" style="color:{MUTED};text-decoration:none;">brygp-solutions.vercel.app</a></p>
</td></tr>'''
    return wrap(v,inner,'Recibes este correo porque enviaste el formulario de contacto de BryTech Solutions.<br>Santiago de Querétaro, México')

def owner(v):
    v=dict(v,right='Nuevo lead')
    def row(k,val,last=False,strong=False):
        bb=f'border-bottom:1px solid {LINE};' if last else ''
        return f'<tr><td width="130" style="padding:9px 0;border-top:1px solid {LINE};{bb}font-family:{v["label"]};font-size:12px;color:{MUTED};vertical-align:top;">{k}</td><td style="padding:9px 0;border-top:1px solid {LINE};{bb}font-family:{v["body"]};font-size:14px;line-height:1.5;color:{TXT};{"font-weight:500;" if strong else ""}">{val}</td></tr>'
    def stat(k,val,w,br=True):
        return f'<td width="{w}" style="padding:16px 18px;{f"border-right:1px solid {BORDER};" if br else ""}">{label(dict(v,big=False),k).replace("margin:0 0 10px 0","margin:0 0 6px 0")}<p style="margin:0;font-family:{v["num"]};font-size:{"23px" if br and w=="50%" else "17px"};font-weight:{"600" if v["num"]==SANS else "400"};color:{TXT};">{val}</p></td>'
    inner=f'''<tr><td style="padding:32px 36px 0 36px;">
<p style="margin:0;font-family:{v["title"]};font-size:{"32px" if v["title"]==SERIF else "26px"};font-weight:{v["tw"]};color:{TXT};letter-spacing:{"-0.2px" if v["title"]==SERIF else "-0.3px"};">{{{{user_name}}}}</p>
<p style="margin:6px 0 0 0;font-family:{v["body"]};font-size:14px;color:{MUTED};">{{{{service_type}}}} · {{{{fecha}}}}</p>
</td></tr>
<tr><td style="padding:24px 36px 0 36px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid {BORDER};border-radius:8px;"><tr>
{stat("Estimado","{{estimate_range}}","50%")}{stat("Horas","{{estimate_hours}}","25%")}{stat("Complejidad","{{complexity}}","25%",False)}
</tr></table>
<p style="margin:10px 0 0 0;font-family:{v["label"]};font-size:12px;color:{DIM};">Rango enviado al cliente: {{{{client_got_estimate}}}}</p>
</td></tr>
<tr><td style="padding:32px 36px 0 36px;">{label(v,"Contacto")}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
{row("Correo",'<a href="mailto:{{user_email}}" style="color:'+TXT+';text-decoration:underline;">{{user_email}}</a>')}
{row("Teléfono","{{user_phone}}",True)}
</table></td></tr>
<tr><td style="padding:32px 36px 0 36px;">{label(v,"Mensaje")}
<p style="margin:0;padding:2px 0 2px 16px;border-left:2px solid {BORDER};font-family:{v["body"]};font-size:14px;line-height:1.7;color:#c9c9cf;white-space:pre-wrap;">{{{{message}}}}</p>
</td></tr>
<tr><td style="padding:32px 36px 0 36px;">{label(v,"Análisis automático")}
<p style="margin:0 0 14px 0;font-family:{v["body"]};font-size:14px;line-height:1.65;color:{TXT};">{{{{ai_summary}}}}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
{row("Tipo","{{project_type}}")}{row("Incluye","{{features}}")}{row("Para después","{{future_features}}")}{row("Por decidir","{{undecided_features}}")}{row("Datos conocidos","{{known_info}}")}{row("Preguntar","{{missing_questions}}",True,True)}
</table></td></tr>
<tr><td style="padding:32px 36px 36px 36px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background-color:{TXT};border-radius:6px;">
<a href="mailto:{{{{user_email}}}}?subject=Tu%20solicitud%20en%20BryTech%20Solutions" style="display:inline-block;padding:11px 22px;font-family:{v["body"]};font-size:14px;font-weight:600;color:{BG};text-decoration:none;">Responder a {{{{user_name}}}}</a>
</td></tr></table></td></tr>'''
    return wrap(v,inner,'Recibido desde brygp-solutions.vercel.app · también quedó registrado en Google Sheets.',600)

S=dict(user_name='Laura Méndez',user_email='laura@ejemplo.com',user_phone='442 123 4567',service_type='Desarrollo de Software',
 message='Necesito un sistema para mi consultorio donde mis 3 recepcionistas registren pacientes y citas, con login para cada una.',
 estimate_text='Con base en lo que me contaste, un rango preliminar para tu proyecto es de $35,900 a $50,700 MXN. Es solo una referencia: la cotización final la reviso personalmente contigo una vez que aclaremos los detalles.',
 estimate_range='$35,900 – $50,700',estimate_hours='68–127 h',complexity='media',client_got_estimate='Sí',
 ai_summary='Sistema web para consultorio con registro de pacientes y agenda de citas para 3 usuarias.',project_type='web_system',
 features='authentication, database, crud, calendar_booking',future_features='—',undecided_features='notifications',known_info='3 recepcionistas · consultorio',fecha='21 dic 2026, 9:02 a.m.')
def render(t,mq):
    d=dict(S,missing_questions=mq)
    t=re.sub(r'\{\{#(\w+)\}\}(.*?)\{\{/\1\}\}',lambda m:m.group(2) if d.get(m.group(1)) else '',t,flags=re.S)
    return re.sub(r'\{\{(\w+)\}\}',lambda m:d.get(m.group(1),''),t)
os.makedirs(OUT,exist_ok=True)
for k,v in VARIANTS.items():
    v=dict(v,key=k); c=client(v); o=owner(v)
    open(f'{OUT}/cliente-{k}.html','w').write(c); open(f'{OUT}/aviso-{k}.html','w').write(o)
    a=render(c,'Para afinar la cotización me ayudaría saber: ¿Necesitas recordatorios por WhatsApp? · ¿Lo usarán desde celular?')
    b=render(o,'¿Necesitas recordatorios por WhatsApp? · ¿Lo usarán desde celular?')
    open(f'{OUT}/preview-{k}.html','w').write(f'<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{{margin:0;background:#050506;font-family:system-ui;color:#888}}h2{{font-weight:500;font-size:15px;text-align:center;margin:22px 0 0}}.w{{display:flex;gap:10px;justify-content:center;align-items:flex-start}}.c{{flex:0 0 680px}}</style></head><body><h2>Variante {k}: {v["name"]}</h2><div class="w"><div class="c">{a}</div><div class="c">{b}</div></div></body></html>')

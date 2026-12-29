import nodemailer from 'nodemailer';

interface AlertEmailRequestBody {
  to?: string;
  cc?: string | string[];
  replyTo?: string;
  subject?: string;
  institutionName?: string;
  studentName?: string;
  sectionCode?: string;
  subjectName?: string;
  teacherName?: string;
  categoryLabel?: string;
  title?: string;
  message?: string;
}

const escapeHtml = (value: string): string =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isValidEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

function buildBrandedHtml(payload: Required<Pick<AlertEmailRequestBody, 'institutionName' | 'title' | 'message'>> & AlertEmailRequestBody, ccText: string): string {
  const inst = escapeHtml(payload.institutionName);
  const title = escapeHtml(payload.title);
  const cat = escapeHtml(payload.categoryLabel || 'Notificación Oficial');
  const student = escapeHtml(payload.studentName || 'Estudiante');
  const section = escapeHtml(payload.sectionCode || '—');
  const subjectName = payload.subjectName ? escapeHtml(payload.subjectName) : '';
  const teacher = escapeHtml(payload.teacherName || 'Docente');
  const replyTo = payload.replyTo ? escapeHtml(payload.replyTo) : '';
  const bodyHtml = escapeHtml(payload.message).replace(/\n/g, '<br/>');

  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
  </head>
  <body style="margin:0;padding:24px 12px;background:#f1f5f9;font-family:'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #cbd5e1;box-shadow:0 8px 24px rgba(15,23,42,0.08);">
      <tr>
        <td style="background:linear-gradient(135deg,#1e293b 0%,#312e81 100%);padding:20px 24px;color:#ffffff;">
          <div style="font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.85;">
            Notificación Oficial al Hogar • ALL-IN
          </div>
          <div style="font-size:20px;font-weight:900;margin-top:4px;">${inst}</div>
          <div style="display:inline-block;margin-top:10px;background:#e0e7ff;color:#312e81;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:800;">
            ${cat}
          </div>
        </td>
      </tr>
      <tr>
        <td style="background:#f8fafc;padding:14px 24px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="3">
            <tr>
              <td><strong>Estudiante:</strong> ${student}</td>
              <td><strong>Sección:</strong> ${section}</td>
            </tr>
            <tr>
              <td><strong>Docente:</strong> ${teacher}</td>
              <td>${subjectName ? `<strong>Asignatura:</strong> ${subjectName}` : ''}</td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:22px 24px;">
          <h2 style="margin:0 0 12px 0;font-size:17px;font-weight:800;color:#0f172a;">${title}</h2>
          <div style="font-size:14px;line-height:1.65;color:#1e293b;">
            ${bodyHtml}
          </div>
        </td>
      </tr>
      <tr>
        <td style="background:#f8fafc;padding:14px 24px;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
          <div>Enviado desde <strong>${inst}</strong> mediante la plataforma educativa <strong>ALL-IN</strong>.</div>
          ${replyTo ? `<div style="margin-top:4px;">Responder al docente: <a href="mailto:${replyTo}" style="color:#4f46e5;">${replyTo}</a></div>` : ''}
          ${ccText ? `<div style="margin-top:4px;">Copia institucional (CC): ${escapeHtml(ccText)}</div>` : ''}
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'Método no permitido. Usá POST.' });
    return;
  }

  try {
    const body: AlertEmailRequestBody = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const to = (body.to || '').trim();
    const institutionName = (body.institutionName || 'ALL-IN').trim();
    const title = (body.title || 'Comunicado Oficial').trim();
    const message = (body.message || '').trim();
    const subject = (body.subject || `[${institutionName}] ${title}`).trim();
    const replyTo = body.replyTo && isValidEmail(body.replyTo) ? body.replyTo.trim() : undefined;

    if (!to || !isValidEmail(to)) {
      res.status(400).json({ ok: false, error: 'El correo del padre o encargado no es válido o está vacío.' });
      return;
    }
    if (!message) {
      res.status(400).json({ ok: false, error: 'El mensaje de la alerta no puede estar vacío.' });
      return;
    }

    const rawCc = Array.isArray(body.cc)
      ? body.cc
      : typeof body.cc === 'string'
      ? body.cc.split(',')
      : [];
    const ccList = Array.from(
      new Set(
        rawCc
          .map(e => e.trim())
          .filter(e => isValidEmail(e))
      )
    );
    const ccForHeader = ccList.filter(e => e.toLowerCase() !== to.toLowerCase());
    const html = buildBrandedHtml(
      { ...body, institutionName, title, message },
      ccList.join(', ')
    );

    const gmailUser = (process.env.GMAIL_USER || '').trim();
    const gmailPass = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
    const resendKey = (process.env.RESEND_API_KEY || '').trim();
    const emailFrom = (process.env.EMAIL_FROM || '').trim();

    // Opción 1: Gmail SMTP con Contraseña de Aplicación (envía a cualquier destinatario gratis)
    if (gmailUser && gmailPass) {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: gmailUser,
          pass: gmailPass
        }
      });

      const displayFromName = body.teacherName
        ? `${body.teacherName} • ${institutionName}`
        : institutionName;

      const info = await transporter.sendMail({
        from: `"${displayFromName.replace(/"/g, '')}" <${gmailUser}>`,
        to,
        cc: ccForHeader.length > 0 ? ccForHeader : undefined,
        replyTo: replyTo || gmailUser,
        subject,
        text: message,
        html
      });

      res.status(200).json({
        ok: true,
        configured: true,
        provider: 'gmail',
        id: info.messageId,
        to,
        cc: ccList
      });
      return;
    }

    // Opción 2: Resend API (3,000 correos/mes gratis)
    if (resendKey) {
      const fromAddress = emailFrom || `${institutionName} <onboarding@resend.dev>`;
      const resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          from: fromAddress,
          to: [to],
          cc: ccForHeader.length > 0 ? ccForHeader : undefined,
          reply_to: replyTo,
          subject,
          text: message,
          html
        })
      });

      const data = await resendRes.json().catch(() => ({}));
      if (!resendRes.ok) {
        res.status(resendRes.status).json({
          ok: false,
          configured: true,
          provider: 'resend',
          error: data?.message || data?.error || 'Resend rechazó el envío del correo.'
        });
        return;
      }

      res.status(200).json({
        ok: true,
        configured: true,
        provider: 'resend',
        id: data?.id,
        to,
        cc: ccList
      });
      return;
    }

    res.status(503).json({
      ok: false,
      configured: false,
      error: 'El servidor aún no tiene credenciales de correo configuradas (agregá GMAIL_USER + GMAIL_APP_PASSWORD o RESEND_API_KEY en Vercel).'
    });
  } catch (err: any) {
    console.error('[send-alert-email] Error:', err);
    res.status(500).json({
      ok: false,
      configured: true,
      error: err?.message || 'Error interno al enviar el correo.'
    });
  }
}

export interface SendAlertEmailParams {
  to: string;
  cc?: string[];
  replyTo?: string;
  subject: string;
  institutionName: string;
  studentName: string;
  sectionCode: string;
  subjectName?: string;
  teacherName: string;
  categoryLabel: string;
  title: string;
  message: string;
}

export interface SendAlertEmailResult {
  ok: boolean;
  configured: boolean;
  provider?: 'gmail' | 'resend';
  id?: string;
  error?: string;
}

export async function sendAlertEmailViaServer(params: SendAlertEmailParams): Promise<SendAlertEmailResult> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      configured: true,
      error: 'Sin conexión a internet. Conectate para enviar correos reales.'
    };
  }

  try {
    const res = await fetch('/api/send-alert-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        configured: false,
        error: 'El endpoint de envío de correo (/api/send-alert-email) solo responde en Vercel o con vercel dev.'
      };
    }

    const data = await res.json();
    if (res.ok && data?.ok) {
      return {
        ok: true,
        configured: true,
        provider: data.provider,
        id: data.id
      };
    }

    return {
      ok: false,
      configured: Boolean(data?.configured),
      provider: data?.provider,
      error: data?.error || 'No se pudo enviar el correo.'
    };
  } catch (err: any) {
    return {
      ok: false,
      configured: false,
      error: err?.message || 'No se pudo contactar el servicio de envío de correos.'
    };
  }
}

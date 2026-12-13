function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.RESEND_API_KEY.trim().length > 0);
}

export async function sendPasswordResetEmail(params: {
  to: string;
  nombre: string;
  code: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return false;
  }

  const from = process.env.EMAIL_FROM?.trim() || 'Mi Portal <onboarding@resend.dev>';
  const safeName = escapeHtml(params.nombre);
  const safeCode = escapeHtml(params.code);

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [params.to],
      subject: 'Código de recuperación de contraseña — Mi Portal',
      text: `Hola ${params.nombre},\n\nTu código de recuperación para Mi Portal es: ${params.code}\n\nEste código es válido durante 15 minutos y solo puede usarse una vez. Si no solicitaste este cambio, ignora este mensaje.`,
      html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#0f172a;">
        <h2 style="margin:0 0 12px;font-size:20px;">Recuperación de contraseña</h2>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#334155;">Hola ${safeName}, usa el siguiente código para restablecer tu contraseña en Mi Portal:</p>
        <p style="margin:0 0 16px;font-size:28px;font-weight:700;letter-spacing:6px;font-family:monospace;color:#1d4ed8;">${safeCode}</p>
        <p style="margin:0;font-size:12px;color:#64748b;">Válido durante 15 minutos y de un solo uso. Si no solicitaste este cambio, ignora este correo.</p>
      </div>`,
    }),
  });

  if (!response.ok) {
    throw new Error(`RESEND_FAILED_${response.status}`);
  }
  return true;
}

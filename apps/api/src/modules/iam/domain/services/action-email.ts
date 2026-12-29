// Email transaccional sencillo con un botón (enlace de acceso, invitación…).
// HTML inline y sin dependencias para que lo lea bien cualquier cliente de
// correo. Los textos llegan del código, no del usuario, pero se escapan igual.

export interface ActionEmail {
  title: string;
  intro: string;
  cta: string;
  url: string;
  /** Lo que sigue al botón, si el texto no acaba en él. */
  outro?: string;
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function renderActionEmail(email: ActionEmail): string {
  const title = escapeHtml(email.title);
  // Los saltos de línea del texto se respetan.
  const intro = escapeHtml(email.intro).replaceAll('\n', '<br />');
  const outro = email.outro
    ? `<p style="margin:0 0 28px;font-size:15px;line-height:1.6;color:#3D3734">${escapeHtml(email.outro).replaceAll('\n', '<br />')}</p>`
    : '';
  const cta = escapeHtml(email.cta);
  const url = escapeHtml(email.url);
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title}</title>
</head>
<body style="margin:0;padding:0;background:#F7F5F2;font-family:Nunito,Arial,sans-serif;color:#1F1B1A">
  <div style="max-width:560px;margin:40px auto;background:#FFFFFF;border:1px solid #E7E2DC;border-radius:18px;padding:36px">
    <h1 style="margin:0 0 12px;font-size:24px;font-weight:800;letter-spacing:-0.02em">${title}</h1>
    <p style="margin:0;font-size:15px;line-height:1.6;color:#3D3734">${intro}</p>
    <a href="${url}" style="display:inline-block;margin:28px 0;padding:14px 26px;background:#8C3B55;color:#FFFFFF;text-decoration:none;border-radius:10px;font-weight:700;font-size:15px">${cta}</a>
    ${outro}<p style="margin:0;font-size:13px;line-height:1.5;color:#6B635E">Si el botón no funciona, copia este enlace en el navegador:</p>
    <p style="margin:6px 0 0;font-size:13px;word-break:break-all;color:#8C3B55">${url}</p>
    <p style="margin:28px 0 0;font-size:12px;color:#6B635E">Si no esperabas este email, puedes ignorarlo.</p>
  </div>
</body>
</html>`;
}

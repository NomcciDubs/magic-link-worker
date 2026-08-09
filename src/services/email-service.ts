import type { User } from "../models";

export async function sendMagicLinkEmail(env: Env, user: User, magicLink: string, appName: string): Promise<void> {
  await env.EMAIL.send({
    to: user.email,
    from: {
      email: env.EMAIL_FROM,
      name: env.EMAIL_FROM_NAME,
    },
    subject: `Tu enlace de acceso / Your login link - ${appName}`,
    html: magicLinkHtml(appName, magicLink),
    text: magicLinkText(appName, magicLink),
  });
}

function magicLinkText(appName: string, magicLink: string): string {
  return [
    `Accede a ${appName}`,
    "Abre este enlace para iniciar sesion:",
    magicLink,
    "Este enlace expira pronto y solo se puede usar una vez.",
    "",
    `Sign in to ${appName}`,
    "Open this link to sign in:",
    magicLink,
    "This link expires soon and can only be used once.",
  ].join("\n");
}

function magicLinkHtml(appName: string, magicLink: string): string {
  const safeAppName = escapeHtml(appName);
  const safeMagicLink = escapeHtml(magicLink);

  return `<!doctype html>
<html lang="es">
  <body style="font-family: Arial, sans-serif; line-height: 1.5; color: #111827;">
    <h1>Accede a ${safeAppName}</h1>
    <p>Abre este enlace para iniciar sesion:</p>
    <p><a href="${safeMagicLink}">${safeMagicLink}</a></p>
    <p>Este enlace expira pronto y solo se puede usar una vez.</p>
    <hr>
    <h2>Sign in to ${safeAppName}</h2>
    <p>Open this link to sign in:</p>
    <p><a href="${safeMagicLink}">${safeMagicLink}</a></p>
    <p>This link expires soon and can only be used once.</p>
  </body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

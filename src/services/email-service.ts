import type { EmailLanguage, User } from "../models";

export async function sendMagicLinkEmail(
  env: Env,
  user: User,
  magicLink: string,
  appName: string,
  language: EmailLanguage,
): Promise<void> {
  const content = magicLinkContent(appName, magicLink, language);

  await env.EMAIL.send({
    to: user.email,
    from: {
      email: env.EMAIL_FROM,
      name: env.EMAIL_FROM_NAME,
    },
    subject: content.subject,
    html: content.html,
    text: content.text,
  });
}

function magicLinkContent(appName: string, magicLink: string, language: EmailLanguage) {
  const safeAppName = escapeHtml(appName);
  const safeMagicLink = escapeHtml(magicLink);

  if (language === "en") {
    return {
      subject: `Your login link - ${appName}`,
      text: [`Sign in to ${appName}`, "Open this link to sign in:", magicLink, "This link expires soon and can only be used once."].join("\n"),
      html: `<!doctype html>
<html lang="en">
  <body style="font-family: Arial, sans-serif; line-height: 1.5; color: #111827;">
    <h1>Sign in to ${safeAppName}</h1>
    <p>Open this link to sign in:</p>
    <p><a href="${safeMagicLink}">${safeMagicLink}</a></p>
    <p>This link expires soon and can only be used once.</p>
  </body>
</html>`,
    };
  }

  return {
    subject: `Tu enlace de acceso - ${appName}`,
    text: [`Accede a ${appName}`, "Abre este enlace para iniciar sesion:", magicLink, "Este enlace expira pronto y solo se puede usar una vez."].join("\n"),
    html: `<!doctype html>
<html lang="es">
  <body style="font-family: Arial, sans-serif; line-height: 1.5; color: #111827;">
    <h1>Accede a ${safeAppName}</h1>
    <p>Abre este enlace para iniciar sesion:</p>
    <p><a href="${safeMagicLink}">${safeMagicLink}</a></p>
    <p>Este enlace expira pronto y solo se puede usar una vez.</p>
  </body>
</html>`,
  };
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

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
      html: renderEmail({
        lang: "en",
        appName: safeAppName,
        magicLink: safeMagicLink,
        eyebrow: "Secure access",
        title: `Sign in to ${safeAppName}`,
        intro: "Use this private magic link to continue. It expires soon and can only be used once.",
        button: "Open secure session",
        fallback: "If the button does not work, copy and paste this link into your browser:",
        footer: "If you did not request this email, you can safely ignore it.",
      }),
    };
  }

  return {
    subject: `Tu enlace de acceso - ${appName}`,
    text: [`Accede a ${appName}`, "Abre este enlace para iniciar sesion:", magicLink, "Este enlace expira pronto y solo se puede usar una vez."].join("\n"),
    html: renderEmail({
      lang: "es",
      appName: safeAppName,
      magicLink: safeMagicLink,
      eyebrow: "Acceso seguro",
      title: `Accede a ${safeAppName}`,
      intro: "Usa este magic link privado para continuar. Expira pronto y solo se puede usar una vez.",
      button: "Abrir sesion segura",
      fallback: "Si el boton no funciona, copia y pega este enlace en tu navegador:",
      footer: "Si no solicitaste este correo, puedes ignorarlo sin problema.",
    }),
  };
}

function renderEmail(input: {
  lang: EmailLanguage;
  appName: string;
  magicLink: string;
  eyebrow: string;
  title: string;
  intro: string;
  button: string;
  fallback: string;
  footer: string;
}): string {
  return `<!doctype html>
<html lang="${input.lang}">
  <body style="margin:0;background:#07111f;color:#e5eefb;font-family:Inter,Segoe UI,Arial,sans-serif;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:linear-gradient(135deg,#030712,#07111f 55%,#0f766e);padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background:#0f172a;border:1px solid rgba(148,163,184,.28);border-radius:28px;overflow:hidden;box-shadow:0 24px 80px rgba(0,0,0,.34);">
            <tr>
              <td style="padding:34px 34px 18px;">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="width:62px;height:62px;border-radius:18px;background:#0e7490;text-align:center;vertical-align:middle;">
                      ${nomcciLogoSvg()}
                    </td>
                    <td style="padding-left:16px;">
                      <div style="color:#a7f3d0;font-size:12px;font-weight:800;letter-spacing:2.2px;text-transform:uppercase;">${input.eyebrow}</div>
                      <div style="color:#f8fafc;font-size:20px;font-weight:900;line-height:1.2;">Nomcci</div>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:8px 34px 34px;">
                <h1 style="margin:0 0 14px;color:#f8fafc;font-size:34px;line-height:1.05;letter-spacing:-1.4px;">${input.title}</h1>
                <p style="margin:0 0 26px;color:#cbd5e1;font-size:16px;line-height:1.6;">${input.intro}</p>
                <a href="${input.magicLink}" style="display:inline-block;background:linear-gradient(135deg,#06b6d4,#10b981);color:#02111d;text-decoration:none;font-weight:900;border-radius:999px;padding:15px 22px;">${input.button}</a>
                <p style="margin:28px 0 10px;color:#94a3b8;font-size:13px;line-height:1.5;">${input.fallback}</p>
                <p style="margin:0;word-break:break-all;color:#67e8f9;font-size:13px;line-height:1.5;"><a href="${input.magicLink}" style="color:#67e8f9;">${input.magicLink}</a></p>
              </td>
            </tr>
            <tr>
              <td style="padding:20px 34px;background:#020617;border-top:1px solid rgba(148,163,184,.18);">
                <p style="margin:0;color:#94a3b8;font-size:12px;line-height:1.5;">${input.footer}</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function nomcciLogoSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="38" height="46" viewBox="250 180 760 850" fill="none" aria-hidden="true">
    <g fill="#ecfeff">
      <polygon points="293,228 293,368 961,983 962,781 837,663 831,712" />
      <polygon points="293,419 293,987 421,872 421,534" />
      <polygon points="961,242 837,364 837,619 961,739" />
      <polygon points="455,565 461,652 819,985 907,986" />
    </g>
  </svg>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

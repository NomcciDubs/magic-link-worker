const args = parseArgs(process.argv.slice(2));
const email = args.email?.trim().toLowerCase();
const page = args.page?.trim();
const pageName = args.pageName?.trim();
const role = args.role?.trim().toUpperCase();
const nickname = args.nickname?.trim();
const authUrl = args.local ? "http://localhost:8787" : "https://auth.nomcci.com";
const token = process.env.ADMIN_API_TOKEN;

if (!email || !isValidEmail(email) || !page || !role || !token) {
  throw new Error("Usage: ADMIN_API_TOKEN=... npm run admin:member -- --page app-slug --email user@example.com --role ROLE [--page-name AppName] [--nickname Name] [--local]");
}

const response = await fetch(`${authUrl}/admin/page-memberships`, {
  method: "POST",
  headers: {
    authorization: `Bearer ${token}`,
    "content-type": "application/json",
  },
  body: JSON.stringify({ page, pageName, email, role, nickname }),
});

if (!response.ok) {
  throw new Error(`Admin request failed ${response.status}: ${await response.text()}`);
}

console.log(await response.text());

function parseArgs(values: string[]): { email?: string; nickname?: string; page?: string; pageName?: string; role?: string; local: boolean } {
  const parsed: { email?: string; nickname?: string; page?: string; pageName?: string; role?: string; local: boolean } = { local: false };

  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (value === "--email") {
      parsed.email = values[index + 1];
      index += 1;
    } else if (value === "--nickname") {
      parsed.nickname = values[index + 1];
      index += 1;
    } else if (value === "--page") {
      parsed.page = values[index + 1];
      index += 1;
    } else if (value === "--page-name") {
      parsed.pageName = values[index + 1];
      index += 1;
    } else if (value === "--role") {
      parsed.role = values[index + 1];
      index += 1;
    } else if (value === "--local") {
      parsed.local = true;
    }
  }

  return parsed;
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

export {};

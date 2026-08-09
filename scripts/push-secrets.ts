import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";

const SECRET_NAMES = ["APP_NAME", "EMAIL_FROM", "EMAIL_FROM_NAME"] as const;
const args = parseArgs(process.argv.slice(2));
const envPath = args.file ?? ".env";
const values = parseEnv(await readFile(envPath, "utf8"));

for (const name of SECRET_NAMES) {
  const value = values.get(name);

  if (!value) {
    throw new Error(`Missing ${name} in ${envPath}`);
  }

  await putSecret(name, value);
}

function parseArgs(values: string[]): { file?: string } {
  const parsed: { file?: string } = {};

  for (let index = 0; index < values.length; index += 1) {
    if (values[index] === "--file") {
      parsed.file = values[index + 1];
      index += 1;
    }
  }

  return parsed;
}

function parseEnv(content: string): Map<string, string> {
  const values = new Map<string, string>();

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separator = trimmed.indexOf("=");

    if (separator === -1) {
      continue;
    }

    const key = trimmed.slice(0, separator).trim();
    const rawValue = trimmed.slice(separator + 1).trim();

    values.set(key, stripQuotes(rawValue));
  }

  return values;
}

function stripQuotes(value: string): string {
  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
    return value.slice(1, -1);
  }

  return value;
}

function putSecret(name: string, value: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["node_modules/wrangler/bin/wrangler.js", "secret", "put", name], {
      stdio: ["pipe", "inherit", "inherit"],
    });

    child.stdin.end(`${value}\n`);

    child.on("exit", (code) => {
      code === 0 ? resolve() : reject(new Error(`wrangler secret put ${name} exited with code ${code}`));
    });

    child.on("error", reject);
  });
}

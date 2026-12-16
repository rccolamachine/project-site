// Mints a new SPOTIFY_REFRESH_TOKEN via the Authorization Code flow and
// writes it into .env.local. Run: npm run spotify:refresh-token
//
// Requires the redirect URI below to be registered in the Spotify app's
// dashboard settings (https://developer.spotify.com/dashboard).
import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";

const PORT = 8888;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/callback`;
const SCOPES = ["playlist-read-private", "playlist-read-collaborative"];
const ENV_FILE = path.join(process.cwd(), ".env.local");

function stripWrappingQuotes(value) {
  const raw = String(value || "").trim();
  if (
    raw.length >= 2 &&
    ((raw.startsWith('"') && raw.endsWith('"')) ||
      (raw.startsWith("'") && raw.endsWith("'")))
  ) {
    return raw.slice(1, -1);
  }
  return raw;
}

function readEnvValue(text, key) {
  const match = text.match(new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=(.*)$`, "m"));
  return match ? stripWrappingQuotes(match[1]) : "";
}

function upsertEnvValue(text, key, value) {
  const line = `${key}=${value}`;
  const pattern = new RegExp(`^\\s*(?:export\\s+)?${key}\\s*=.*$`, "m");
  if (pattern.test(text)) return text.replace(pattern, line);
  return `${text.replace(/\s*$/, "")}\n${line}\n`;
}

async function exchangeCode({ code, clientId, clientSecret }) {
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
    }),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.refresh_token) {
    throw new Error(
      `Token exchange failed (${res.status}): ${json.error_description || json.error || "no refresh_token"}`,
    );
  }
  return json;
}

async function main() {
  const envText = await fs.readFile(ENV_FILE, "utf8").catch(() => "");
  const clientId = process.env.SPOTIFY_CLIENT_ID || readEnvValue(envText, "SPOTIFY_CLIENT_ID");
  const clientSecret =
    process.env.SPOTIFY_CLIENT_SECRET || readEnvValue(envText, "SPOTIFY_CLIENT_SECRET");
  if (!clientId || !clientSecret) {
    throw new Error("Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env.local first.");
  }

  const state = crypto.randomBytes(12).toString("hex");
  const authorizeUrl = new URL("https://accounts.spotify.com/authorize");
  authorizeUrl.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SCOPES.join(" "),
    redirect_uri: REDIRECT_URI,
    state,
    show_dialog: "true",
  }).toString();

  const code = await new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, REDIRECT_URI);
      if (url.pathname !== "/callback") {
        res.writeHead(404).end();
        return;
      }
      const error = url.searchParams.get("error");
      const returnedCode = url.searchParams.get("code");
      const ok = !error && returnedCode && url.searchParams.get("state") === state;
      res.writeHead(ok ? 200 : 400, { "Content-Type": "text/plain" });
      res.end(ok ? "Spotify authorized. You can close this tab." : `Authorization failed: ${error || "bad state"}`);
      server.close();
      if (ok) resolve(returnedCode);
      else reject(new Error(`Authorization failed: ${error || "state mismatch"}`));
    });
    server.listen(PORT, "127.0.0.1", () => {
      console.log(`\nRedirect URI (must be registered in the Spotify dashboard):\n  ${REDIRECT_URI}\n`);
      console.log(`Open this URL and approve access:\n  ${authorizeUrl}\n`);
    });
  });

  const token = await exchangeCode({ code, clientId, clientSecret });
  const nextEnv = upsertEnvValue(envText, "SPOTIFY_REFRESH_TOKEN", token.refresh_token);
  await fs.writeFile(ENV_FILE, nextEnv, "utf8");

  console.log(`Granted scopes: ${token.scope}`);
  console.log("Updated SPOTIFY_REFRESH_TOKEN in .env.local.");
  console.log("\nAlso set it in production (e.g. Vercel env vars), then redeploy:\n");
  console.log(`  SPOTIFY_REFRESH_TOKEN=${token.refresh_token}\n`);
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});

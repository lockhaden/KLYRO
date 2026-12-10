// Prints where the local servers are once `pnpm dev` has them up.
// Runs next to `turbo run dev`; exits quietly if they don't come up in time.

// Same .env the API reads, so a changed API_PORT shows up here too.
try {
  process.loadEnvFile('.env');
} catch {
  // No .env: defaults.
}
const apiPort = process.env.API_PORT ?? '4000';
const servers = [
  { name: 'Web app', url: 'http://localhost:3000', check: 'http://localhost:3000' },
  {
    name: 'API',
    url: `http://localhost:${apiPort}/v1`,
    check: `http://localhost:${apiPort}/v1/health`,
  },
  {
    name: 'Mailpit (emails)',
    url: 'http://localhost:8025',
    check: 'http://localhost:8025',
    optional: true,
  },
];

const TIMEOUT_MS = 3 * 60_000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function up(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2000) });
    return res.status < 500;
  } catch {
    return false;
  }
}

const started = Date.now();
let status = [];
while (Date.now() - started < TIMEOUT_MS) {
  status = await Promise.all(servers.map((s) => up(s.check)));
  if (servers.every((s, i) => s.optional || status[i])) break;
  await sleep(1000);
}
if (!servers.every((s, i) => s.optional || status[i])) process.exit(0);

// Let the servers' own startup logs finish first, so these lines land last.
await sleep(1500);
const green = (text) => (process.stdout.isTTY ? `\x1b[32m${text}\x1b[0m` : text);
const [web, api, mail] = servers;
const mailPart = status[2] ? `  ·  ${mail.name} ${mail.url}` : '  ·  Mailpit off (run pnpm db:up)';
console.log(`\n${green('➜')} ${web.name.padEnd(8)} ${web.url}`);
console.log(`${green('➜')} ${api.name.padEnd(8)} ${api.url}${mailPart}\n`);

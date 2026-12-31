import { createHmac } from 'node:crypto';

const day = 86400;
type Relay = { apiKey?: string; username?: string; password?: string };
const pending = new Map<string, Promise<Relay>>();

function settings() {
  const { METERED_APP: app, METERED_SECRET_KEY: secret } = process.env;
  if (!app || !secret || !/^[a-z0-9][a-z0-9-]{0,61}$/i.test(app)) throw Error('Missing TURN configuration');
  return { base: 'https://' + app + '.metered.live/api/', secret };
}

const options = () => ({ cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(4000) } as const);

function labelFor(bucket: number) {
  return 'taxmate-' + createHmac('sha256', settings().secret).update('relay-day:' + bucket).digest('hex').slice(0,24);
}

async function lookup(label: string): Promise<Relay | undefined> {
  const {base, secret} = settings();
  const params = new URLSearchParams({secretKey:secret, label});
  const response = await fetch(base + 'v2/turn/credentials?' + params, options());
  if (!response.ok) throw Error('TURN lookup failed');
  const {data} = await response.json();
  if (!Array.isArray(data)) throw Error('Invalid TURN response');
  // v2 omits expired records unless all=true is requested. Some records
  // omit the flag itself. Prefer the oldest matching, propagated credential.
  const matches = data.filter(row => row.label === label && !row.expired);
  if (!matches.length && data.length) throw Error('Unmatched relay label');
  const row = matches.at(-1);
  if (!row) return;
  if (typeof row.apiKey === 'string' && row.apiKey) return {apiKey: row.apiKey};
  if (typeof row.username === 'string' && row.username && typeof row.password === 'string' && row.password) {
    return {username:row.username,password:row.password};
  }
  throw Error('Invalid relay record');
}

async function provision(label: string) {
  const {base, secret} = settings();
  const existing = await lookup(label);
  if (existing) return existing;
  const response = await fetch(base + 'v1/turn/credential?secretKey=' + encodeURIComponent(secret), {
    ...options(), method:'POST', headers:{'Content-Type':'application/json'},
    body:JSON.stringify({expiryInSeconds:day*2, label}),
  });
  if (!response.ok) {
    console.warn('TURN credential request declined', response.status);
    throw Error('TURN rotation failed');
  }
  const {apiKey} = await response.json();
  if (!apiKey || typeof apiKey !== 'string') throw Error('Missing TURN credential');
  return {apiKey};
}

// One overlapping 48-hour credential per UTC day. Never return the API key
// itself to a browser. Metered can take two minutes to replicate a new key.
export async function rotateRelay(bucket = Math.floor(Date.now()/1000/day)) {
  const label = labelFor(bucket);
  const current = pending.get(label);
  if (current) return current;
  const promise = provision(label).finally(() => pending.delete(label));
  pending.set(label, promise);
  return promise;
}

export async function meteredIce() {
  const {base} = settings();
  const now = Date.now()/1000;
  const bucket = Math.floor(now/day);
  // Prefer yesterday's propagated credential while the daily cron runs.
  // Avoid a credential close to expiry even if today's rotation failed.
  const previous = () => now % day < day - 3*3600 ? lookup(labelFor(bucket-1)) : undefined;
  const fresh = () => lookup(labelFor(bucket));
  const relay = (now % day < 7200
    ? await previous() || await fresh()
    : await fresh() || await previous()) || await rotateRelay(bucket);
  if (!relay.apiKey) {
    // Account's global relay pool. This is the TURN password, never the
    // Metered workspace secret. Used for v2 listings without an API key.
    return [{username:relay.username, credential:relay.password, urls:[
      'turn:global.relay.metered.ca:80','turn:global.relay.metered.ca:80?transport=tcp',
      'turn:global.relay.metered.ca:443','turns:global.relay.metered.ca:443?transport=tcp'
    ]}];
  }
  const response = await fetch(base + 'v1/turn/credentials?apiKey=' + encodeURIComponent(relay.apiKey), options());
  if (!response.ok) throw Error('TURN list unavailable');
  return response.json();
}

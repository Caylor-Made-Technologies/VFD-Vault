// Shared helpers for the VFD Vault license server (Supabase Edge Functions, Deno).
// Keys, device activations and the signing key live in tables only the service role can read.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

let client: SupabaseClient | null = null;
export function db(): SupabaseClient {
  client ??= createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
  return client;
}

// Crockford base32: no I, L, O or U, so a key read off a screen or a receipt can't be mistyped as a look-alike.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const KEY_RE = /^VFDV(-[0-9A-HJKMNP-TV-Z]{4}){4}$/;

/** A new key: VFDV- and 16 random characters (80 bits), in groups of four. */
export function newKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const chars = [...bytes].map((b) => ALPHABET[b & 31]).join('');
  return 'VFDV-' + chars.match(/.{4}/g)!.join('-');
}

/** What someone typed or pasted, read the forgiving way: any case, any dashes or spaces, O for 0, I or L for 1. */
export function normalizeKey(input: unknown): string | null {
  if (typeof input !== 'string' || input.length > 80) return null;
  let s = input.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.startsWith('VFDV')) s = s.slice(4);
  if (s.length !== 16 || /U/.test(s)) return null;
  const key = 'VFDV-' + s.match(/.{4}/g)!.join('-');
  return KEY_RE.test(key) ? key : null;
}

export const DEVICE_RE = /^[A-Za-z0-9_-]{16,64}$/;

// ---------- signed unlock tokens ----------
// The app keeps a token signed with this server's private key and checks it with the public key built
// into the app, so an unlocked phone works with no signal. The private key is made here the first time
// it's needed and never leaves the database.
type Keys = { priv: CryptoKey; pub: JsonWebKey };
let keys: Keys | null = null;
const ALG = { name: 'ECDSA', namedCurve: 'P-256' } as const;

async function loadKeys(): Promise<Keys> {
  if (keys) return keys;
  let { data } = await db().from('signing_keys').select('private_jwk, public_jwk').eq('id', 1).maybeSingle();
  if (!data) {
    const pair = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']) as CryptoKeyPair;
    const private_jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
    const public_jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
    // Two first calls at once: only one insert wins, and both then read the winner.
    await db().from('signing_keys').upsert({ id: 1, private_jwk, public_jwk }, { onConflict: 'id', ignoreDuplicates: true });
    ({ data } = await db().from('signing_keys').select('private_jwk, public_jwk').eq('id', 1).single());
  }
  const priv = await crypto.subtle.importKey('jwk', data!.private_jwk, ALG, false, ['sign']);
  const { kty, crv, x, y } = data!.public_jwk as JsonWebKey;
  keys = { priv, pub: { kty, crv, x, y } };
  return keys;
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function publicKey(): Promise<JsonWebKey> { return (await loadKeys()).pub; }

/** payload.signature, both base64url. The signature is raw P-256 (r || s), which browsers verify directly. */
export async function signToken(payload: Record<string, unknown>): Promise<string> {
  const { priv } = await loadKeys();
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, new TextEncoder().encode(body)));
  return body + '.' + b64url(sig);
}

export async function logEvent(kind: string, license_id: string | null, detail: Record<string, unknown> = {}) {
  await db().from('events').insert({ kind, license_id, detail });
}

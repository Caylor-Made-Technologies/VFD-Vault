// Polar sends a signed note here when an order is paid or refunded.
// order.paid      -> make a key for that order (once, however many times Polar retries)
// order.refunded  -> a full refund turns the key off
// Needs two secrets: POLAR_WEBHOOK_SECRET (from Polar's webhook settings) and POLAR_PRODUCT_ID (the VFD
// Vault product). Orders for any other product never make a key; with either missing, nothing is done
// and Polar keeps retrying until it is set.
import { CORS, json, db, newKey, logEvent } from '../_shared/lib.ts';

const TOLERANCE_S = 5 * 60;
const enc = new TextEncoder();

function b64ToBytes(s: string): Uint8Array | null {
  try { return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); } catch { return null; }
}
function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a[i] ^ b[i];
  return x === 0;
}

/**
 * Standard Webhooks check. Polar has used two ways of turning the secret into the HMAC key: newer secrets
 * are standard (base64 after "whsec_"), older ones use the secret's own text. Both are tried.
 */
async function verify(secret: string, id: string, ts: string, sigHeader: string, body: string): Promise<boolean> {
  const t = Number(ts);
  if (!id || !Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > TOLERANCE_S) return false;
  const candidates: Uint8Array[] = [enc.encode(secret)];
  const std = b64ToBytes(secret.replace(/^whsec_/, ''));
  if (std?.length) candidates.push(std);
  const signed = enc.encode(`${id}.${ts}.${body}`);
  const given = sigHeader.split(' ').map((p) => p.split(',')).filter(([v]) => v === 'v1').map(([, s]) => b64ToBytes(s)).filter(Boolean) as Uint8Array[];
  for (const raw of candidates) {
    const k = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, signed));
    if (given.some((g) => sameBytes(g, mac))) return true;
  }
  return false;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false }, 405);
  const secret = Deno.env.get('POLAR_WEBHOOK_SECRET');
  const product = Deno.env.get('POLAR_PRODUCT_ID');
  if (!secret || !product) return json({ ok: false, error: 'not set up' }, 503);
  const body = await req.text();
  if (body.length > 256 * 1024) return json({ ok: false }, 413);
  const ok = await verify(secret, req.headers.get('webhook-id') || '', req.headers.get('webhook-timestamp') || '', req.headers.get('webhook-signature') || '', body);
  if (!ok) return json({ ok: false }, 401);

  let event: { type?: string; data?: Record<string, any> };
  try { event = JSON.parse(body); } catch { return json({ ok: false }, 400); }
  const o = event.data || {};
  if (o.product_id !== product) return json({ ok: true, ignored: 'other product' });

  try {
    if (event.type === 'order.paid' && o.id) {
      const { data: have } = await db().from('licenses').select('id').eq('polar_order_id', o.id).maybeSingle();
      if (have) return json({ ok: true, already: true });
      for (let tries = 0; tries < 3; tries++) {
        const { data, error } = await db().from('licenses').insert({
          key: newKey(), source: 'sale', email: typeof o.customer?.email === 'string' ? o.customer.email.slice(0, 320) : null,
          polar_order_id: String(o.id).slice(0, 80), checkout_id: typeof o.checkout_id === 'string' ? o.checkout_id.slice(0, 80) : null,
          // Before tax: the sales tax Polar collects is Polar's to send on, not income.
          amount_cents: Number.isInteger(o.net_amount) ? o.net_amount : Number.isInteger(o.total_amount) ? o.total_amount - (Number.isInteger(o.tax_amount) ? o.tax_amount : 0) : null, currency: typeof o.currency === 'string' ? o.currency.slice(0, 8) : null,
        }).select('id').single();
        if (!error) { await logEvent('sale', data.id, { order: o.id }); return json({ ok: true }); }
        // The same order delivered twice at once: the other delivery made the key.
        if (error.code === '23505' && /polar_order_id|checkout_id/.test(error.message)) return json({ ok: true, already: true });
        if (error.code !== '23505') throw error; // anything else: let Polar retry later
      }
      throw new Error('could not make a unique key');
    }
    if (event.type === 'order.refunded' && o.id) {
      // refunded_amount leaves out tax, so a full refund of a taxed order is the order's own status, or the
      // refund plus its tax reaching the total.
      const refunded = (Number.isInteger(o.refunded_amount) ? o.refunded_amount : 0) + (Number.isInteger(o.refunded_tax_amount) ? o.refunded_tax_amount : 0);
      const full = o.status === 'refunded' || (Number.isInteger(o.total_amount) && o.total_amount > 0 && refunded >= o.total_amount);
      const { data: lic } = await db().from('licenses').select('id').eq('polar_order_id', o.id).maybeSingle();
      if (lic && full) {
        await db().from('licenses').update({ status: 'refunded', updated_at: new Date().toISOString() }).eq('id', lic.id);
        await logEvent('refunded', lic.id, { order: o.id });
      } else if (lic) await logEvent('partial_refund', lic.id, { order: o.id, refunded: o.refunded_amount });
      return json({ ok: true });
    }
    return json({ ok: true, ignored: event.type });
  } catch (e) {
    console.error(e);
    return json({ ok: false }, 500);
  }
});

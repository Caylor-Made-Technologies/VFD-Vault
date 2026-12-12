// Public license endpoint for the VFD Vault app.
// POST { action, ... }:
//   activate { key, device, label? }   unlock this phone with a key (counts toward the key's phone limit)
//   check    { key, device }           quiet recheck now and then; never adds a phone
//   claim    { checkout: <id>, device, label? }  right after paying: find the key the sale made and unlock
//   ping                               keeps the free database awake (called once a day by the repo's workflow)
// Every answer is { ok, status, ... }. Nothing here needs an account.
import { CORS, json, db, normalizeKey, DEVICE_RE, signToken, publicKey, logEvent } from '../_shared/lib.ts';

const cleanLabel = (s: unknown) => (typeof s === 'string' ? s.replace(/[^\w .,()+-]/g, '').slice(0, 60) : null);
const CHECKOUT_RE = /^[A-Za-z0-9_-]{8,80}$/;

type License = { id: string; key: string; status: string; max_devices: number };

async function unlock(lic: License, device: string, label: string | null, mayAdd: boolean) {
  if (lic.status !== 'active') return json({ ok: false, status: lic.status === 'refunded' ? 'refunded' : 'disabled' });
  // One database step with the key locked, so phones unlocking at the same moment can't pass the limit.
  const { data: result, error } = await db().rpc('activate_device', { p_license: lic.id, p_device: device, p_label: label, p_may_add: mayAdd });
  if (error) throw error;
  if (result === 'device_limit') return json({ ok: false, status: 'device_limit', limit: lic.max_devices });
  if (result === 'refunded' || result === 'disabled' || result === 'device_removed' || result === 'not_found') return json({ ok: false, status: result });
  if (result === 'added') await logEvent('activated', lic.id, { label });
  const token = await signToken({ v: 1, l: lic.id, d: device, k: lic.key.slice(-4), t: Math.floor(Date.now() / 1000) });
  return json({ ok: true, status: 'active', key: lic.key, token, devices: lic.max_devices });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false, status: 'bad_request' }, 405);
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ ok: false, status: 'bad_request' }, 400); }
  if (!body || typeof body !== 'object') return json({ ok: false, status: 'bad_request' }, 400);
  try {
    const action = body.action;
    if (action === 'ping') {
      const { error } = await db().from('licenses').select('id', { head: true, count: 'exact' }).limit(1);
      return json({ ok: !error, status: error ? 'error' : 'awake' });
    }
    if (action === 'public-key') return json({ ok: true, status: 'ok', key: await publicKey() });

    const device = typeof body.device === 'string' && DEVICE_RE.test(body.device) ? body.device : null;
    if (!device) return json({ ok: false, status: 'bad_request' }, 400);
    const label = cleanLabel(body.label);

    if (action === 'claim') {
      const checkout = typeof body.checkout === 'string' && CHECKOUT_RE.test(body.checkout) ? body.checkout : null;
      if (!checkout) return json({ ok: false, status: 'bad_request' }, 400);
      const { data: lic } = await db().from('licenses').select('id, key, status, max_devices').eq('checkout_id', checkout).maybeSingle();
      // The payment's note from the checkout can arrive a few seconds after the buyer does: the app asks again.
      if (!lic) return json({ ok: false, status: 'pending' });
      return await unlock(lic, device, label, true);
    }
    if (action === 'activate' || action === 'check') {
      const key = normalizeKey(body.key);
      if (!key) return json({ ok: false, status: 'not_found' });
      const { data: lic } = await db().from('licenses').select('id, key, status, max_devices').eq('key', key).maybeSingle();
      if (!lic) return json({ ok: false, status: 'not_found' });
      return await unlock(lic, device, label, action === 'activate');
    }
    return json({ ok: false, status: 'bad_request' }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, status: 'error' }, 500);
  }
});

// Owner-only key management, used by the admin page. The caller signs in with Supabase Auth and must be
// listed in the admins table; everyone else gets 403.
// POST { action, ... }:
//   whoami                                   is this sign-in an admin?
//   list { q?, status?, limit?, offset? }    keys, newest first, with their phones
//   create { count?, note?, email?, max_devices? }   make 1-50 keys
//   update { id, status?, note?, email?, max_devices? }  turn a key off or on, edit its note
//   remove_device { activation_id }          free one phone slot
//   reset_devices { id }                     free every phone slot on a key
//   stats                                    totals for the top of the page
import { CORS, json, db, newKey, logEvent } from '../_shared/lib.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) || null : null);
const int = (v: unknown, lo: number, hi: number, dflt: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? v as number : dflt);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  if (req.method !== 'POST') return json({ ok: false }, 405);
  const jwt = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return json({ ok: false, error: 'sign in' }, 401);
  const { data: who, error: authErr } = await db().auth.getUser(jwt);
  if (authErr || !who?.user) return json({ ok: false, error: 'sign in' }, 401);
  const { data: admin } = await db().from('admins').select('user_id').eq('user_id', who.user.id).maybeSingle();

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ ok: false, error: 'bad request' }, 400); }
  if (body?.action === 'whoami') return json({ ok: true, admin: !!admin, email: who.user.email });
  if (!admin) return json({ ok: false, error: 'not an admin' }, 403);

  try {
    switch (body.action) {
      case 'stats': {
        const { data } = await db().from('licenses').select('status, source, amount_cents');
        const rows = data || [];
        return json({ ok: true, stats: {
          total: rows.length,
          sales: rows.filter((r) => r.source === 'sale').length,
          made: rows.filter((r) => r.source === 'admin').length,
          active: rows.filter((r) => r.status === 'active').length,
          off: rows.filter((r) => r.status !== 'active').length,
          revenue_cents: rows.filter((r) => r.source === 'sale' && r.status !== 'refunded').reduce((n, r) => n + (r.amount_cents || 0), 0),
        } });
      }
      case 'list': {
        const limit = int(body.limit, 1, 200, 50), offset = int(body.offset, 0, 100000, 0);
        let q = db().from('licenses').select('id, key, status, source, email, note, max_devices, amount_cents, currency, created_at, activations(id, label, first_seen, last_seen)', { count: 'exact' })
          .order('created_at', { ascending: false }).range(offset, offset + limit - 1);
        const status = str(body.status, 20);
        if (status && ['active', 'disabled', 'refunded'].includes(status)) q = q.eq('status', status);
        const term = str(body.q, 100)?.replace(/[%_,()\\"'*]/g, '');
        if (term) q = q.or(`key.ilike.%${term}%,email.ilike.%${term}%,note.ilike.%${term}%`);
        const { data, error, count } = await q;
        if (error) throw error;
        return json({ ok: true, licenses: data, count });
      }
      case 'create': {
        const count = int(body.count, 1, 50, 1);
        const rows = Array.from({ length: count }, () => ({ key: newKey(), source: 'admin', note: str(body.note, 500), email: str(body.email, 320), max_devices: int(body.max_devices, 1, 50, 3) }));
        const { data, error } = await db().from('licenses').insert(rows).select('id, key, status, source, email, note, max_devices, created_at');
        if (error) throw error;
        for (const r of data!) await logEvent('made', r.id, { by: who.user.id });
        return json({ ok: true, licenses: data });
      }
      case 'update': {
        if (typeof body.id !== 'string' || !UUID.test(body.id)) return json({ ok: false, error: 'bad id' }, 400);
        const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
        if (body.status === 'active' || body.status === 'disabled') patch.status = body.status;
        if ('note' in body) patch.note = str(body.note, 500);
        if ('email' in body) patch.email = str(body.email, 320);
        if ('max_devices' in body) patch.max_devices = int(body.max_devices, 1, 50, 3);
        const { data, error } = await db().from('licenses').update(patch).eq('id', body.id).select('id, status, note, email, max_devices').single();
        if (error) throw error;
        await logEvent('updated', body.id, { by: who.user.id, ...('status' in patch ? { status: patch.status } : {}) });
        return json({ ok: true, license: data });
      }
      case 'remove_device': {
        if (typeof body.activation_id !== 'string' || !UUID.test(body.activation_id)) return json({ ok: false, error: 'bad id' }, 400);
        const { data } = await db().from('activations').delete().eq('id', body.activation_id).select('license_id').maybeSingle();
        if (data) await logEvent('phone_removed', data.license_id, { by: who.user.id });
        return json({ ok: true });
      }
      case 'reset_devices': {
        if (typeof body.id !== 'string' || !UUID.test(body.id)) return json({ ok: false, error: 'bad id' }, 400);
        await db().from('activations').delete().eq('license_id', body.id);
        await logEvent('phones_reset', body.id, { by: who.user.id });
        return json({ ok: true });
      }
    }
    return json({ ok: false, error: 'bad request' }, 400);
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: 'server error' }, 500);
  }
});

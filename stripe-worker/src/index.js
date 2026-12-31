/**
 * Miss Behavior — Stripe Checkout worker (Cloudflare Workers, free tier)
 *
 * GitHub Pages can't run server code or keep secrets, so this tiny worker
 * holds your Stripe secret key and turns the shopping bag into a
 * Stripe-hosted Checkout page.
 *
 *   POST /checkout   { items: [{ id: "glitch-tee", size: "M", qty: 1 }, ...] }
 *   → 200 { url: "https://checkout.stripe.com/..." }
 *
 * Prices come from PRICE_MAP (wrangler.toml), never from the browser,
 * so nobody can change what they pay.
 */
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || '',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    };
    const json = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors });

    const { pathname } = new URL(request.url);
    if (request.method !== 'POST' || pathname !== '/checkout') return json({ error: 'Not found' }, 404);
    if (!allowed.includes(origin)) return json({ error: 'Origin not allowed' }, 403);
    if (!env.STRIPE_SECRET_KEY) return json({ error: 'Store is not configured yet.' }, 500);

    let body;
    try { body = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }

    let prices;
    try { prices = JSON.parse(env.PRICE_MAP || '{}'); } catch { return json({ error: 'PRICE_MAP is not valid JSON' }, 500); }

    // group identical product + size lines
    const items = Array.isArray(body.items) ? body.items.slice(0, 50) : [];
    const lines = new Map();
    for (const it of items) {
      const id = String(it.id || '');
      const price = prices[id];
      if (!price || !price.startsWith('price_')) return json({ error: `Item not available: ${id}` }, 400);
      const size = String(it.size || '').replace(/[^\w-]/g, '').slice(0, 6);
      const qty = Math.max(1, Math.min(10, parseInt(it.qty, 10) || 1));
      const key = `${id}|${size}`;
      lines.set(key, Math.min(20, (lines.get(key) || 0) + qty));
    }
    if (!lines.size) return json({ error: 'Your bag is empty.' }, 400);

    const site = (env.SITE_URL || '').replace(/\/$/, '');
    const form = new URLSearchParams();
    form.append('mode', 'payment');
    form.append('success_url', `${site}/success.html?session_id={CHECKOUT_SESSION_ID}`);
    form.append('cancel_url', `${site}/store.html?canceled=1`);
    (env.SHIP_COUNTRIES || 'US').split(',').map(c => c.trim()).filter(Boolean)
      .forEach((c, i) => form.append(`shipping_address_collection[allowed_countries][${i}]`, c));
    if (env.SHIPPING_RATE) form.append('shipping_options[0][shipping_rate]', env.SHIPPING_RATE);

    const summary = [];
    let i = 0;
    for (const [key, qty] of lines) {
      const [id, size] = key.split('|');
      form.append(`line_items[${i}][price]`, prices[id]);
      form.append(`line_items[${i}][quantity]`, String(qty));
      summary.push(`${id}${size ? ` (${size})` : ''} x${qty}`);
      i++;
    }
    // sizes show up on the payment in your Stripe dashboard
    const order = summary.join(', ');
    form.append('metadata[order]', order.slice(0, 500));
    form.append('payment_intent_data[description]', `Miss Behavior merch: ${order}`.slice(0, 1000));

    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form,
    });
    const data = await res.json();
    if (!res.ok) return json({ error: (data.error && data.error.message) || 'Payment provider error' }, 502);
    return json({ url: data.url });
  },
};

/* =========================================================
   MISS BEHAVIOR — shared site script
   - logo-style doodles (hearts / bolts / sparkles) for canvases
   - mobile nav, floating decor background, toast
   - store cart + contact form helpers
   ========================================================= */
window.MB = (() => {
  'use strict';

  /* ---------- doodle shapes (unit size s, centered on 0,0) ---------- */
  function heartPath(c, s) {
    c.beginPath();
    c.moveTo(0, -0.15 * s);
    c.bezierCurveTo(0, -0.45 * s, -0.5 * s, -0.45 * s, -0.5 * s, -0.1 * s);
    c.bezierCurveTo(-0.5 * s, 0.2 * s, -0.1 * s, 0.3 * s, 0, 0.5 * s);
    c.bezierCurveTo(0.1 * s, 0.3 * s, 0.5 * s, 0.2 * s, 0.5 * s, -0.1 * s);
    c.bezierCurveTo(0.5 * s, -0.45 * s, 0, -0.45 * s, 0, -0.15 * s);
    c.closePath();
  }
  const BOLT = [[-0.05, -0.5], [0.3, -0.5], [0.08, -0.1], [0.3, -0.1], [-0.2, 0.5], [-0.02, 0.02], [-0.25, 0.02]];
  function boltPath(c, s) {
    c.beginPath();
    BOLT.forEach(([x, y], i) => (i ? c.lineTo(x * s, y * s) : c.moveTo(x * s, y * s)));
    c.closePath();
  }
  function sparklePath(c, s) {
    c.beginPath();
    const r = s * 0.5;
    c.moveTo(0, -r);
    c.quadraticCurveTo(0, 0, r, 0);
    c.quadraticCurveTo(0, 0, 0, r);
    c.quadraticCurveTo(0, 0, -r, 0);
    c.quadraticCurveTo(0, 0, 0, -r);
    c.closePath();
  }

  /** Draw a doodle in the logo's style: white fill, black outline,
   *  cyan / red chromatic offsets and light sketch hatching. */
  function drawDecor(c, type, x, y, s, rot = 0) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    if (type === 'sparkle') {
      c.fillStyle = '#ffe500';
      c.shadowColor = 'rgba(255,229,0,.6)';
      c.shadowBlur = s * 0.4;
      sparklePath(c, s);
      c.fill();
      c.restore();
      return;
    }
    const path = type === 'heart' ? heartPath : boltPath;
    const o = s * 0.055;
    c.save(); c.translate(-o, -o * 0.5); path(c, s); c.fillStyle = '#19f0ff'; c.fill(); c.restore();
    c.save(); c.translate(o, o * 0.5); path(c, s); c.fillStyle = '#ff2b3a'; c.fill(); c.restore();
    path(c, s);
    c.fillStyle = '#f2f2f2';
    c.fill();
    c.lineWidth = Math.max(1, s * 0.02);
    c.strokeStyle = '#000';
    c.stroke();
    // sketchy hatching
    c.save();
    path(c, s);
    c.clip();
    c.strokeStyle = 'rgba(0,0,0,.16)';
    c.lineWidth = Math.max(0.6, s * 0.008);
    c.beginPath();
    for (let i = -s; i < s; i += s * 0.07) {
      c.moveTo(i, s * 0.05);
      c.lineTo(i + s * 0.5, s * 0.6);
    }
    c.stroke();
    c.restore();
    c.restore();
  }

  /** Scatter doodles so none of them overlap.
   *  Returns [{type,x,y,s,rot,r}] where r is the bounding radius.
   *  opts: { rand, count, wrapY (treat top/bottom as touching), avoid(x,y,r) → bool } */
  function scatter(W, H, opts = {}) {
    const rand = opts.rand || Math.random;
    const minDim = Math.min(W, H);
    const placed = [];
    const radius = (type, s) => (type === 'sparkle' ? s * 0.55 : s * 0.62);
    const gap = opts.gap ?? 14;
    let tries = 0;
    while (placed.length < opts.count && tries < opts.count * 60) {
      tries++;
      const roll = rand();
      const type = roll < 0.42 ? 'sparkle' : roll < 0.72 ? 'heart' : 'bolt';
      const s = type === 'sparkle'
        ? 10 + rand() * 18
        : Math.max(26, Math.min(90, minDim * (0.05 + rand() * 0.08)));
      const r = radius(type, s);
      const x = r + rand() * (W - 2 * r);
      const y = opts.wrapY ? rand() * H : r + rand() * (H - 2 * r);
      if (opts.avoid && opts.avoid(x, y, r)) continue;
      const hit = placed.some(p => {
        let dy = Math.abs(p.y - y);
        if (opts.wrapY) dy = Math.min(dy, H - dy);
        return Math.hypot(p.x - x, dy) < p.r + r + gap;
      });
      if (hit) continue;
      placed.push({ type, x, y, s, r, rot: (rand() - 0.5) * 0.9 });
    }
    return placed;
  }

  /* ---------- toast ---------- */
  let toastEl, toastTimer;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2800);
  }

  /* ---------- mobile nav ---------- */
  const toggle = document.querySelector('.nav-toggle');
  if (toggle) {
    const closeNav = (returnFocus = false) => {
      document.body.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
      if (returnFocus) toggle.focus();
    };
    toggle.addEventListener('click', () => {
      const open = document.body.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.querySelectorAll('.nav-links a').forEach(a =>
      a.addEventListener('click', () => closeNav(false)));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && document.body.classList.contains('nav-open')) closeNav(true);
    });
  }

  /* ---------- year ---------- */
  document.querySelectorAll('[data-year]').forEach(el => (el.textContent = new Date().getFullYear()));

  /* ---------- floating decor background (sub pages) ---------- */
  const bg = document.querySelector('canvas.decor-bg');
  if (bg) {
    const c = bg.getContext('2d');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Everything drifts up together as one rigid layer (spinning in place),
    // laid out on a loop taller than the screen, so nothing ever overlaps.
    const PAD = 70;
    let W, H, L, items = [], offset = 0;
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      W = innerWidth; H = innerHeight; L = H + PAD * 2;
      bg.width = W * dpr; bg.height = H * dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      items = scatter(W, L, { count: Math.round((W * L) / 50000) + 6, wrapY: true, gap: 24 })
        .map(it => ({ ...it, vr: (Math.random() - 0.5) * 0.004 }));
    };
    const draw = () => {
      c.clearRect(0, 0, W, H);
      if (!reduce) offset = (offset + 0.25) % L;
      for (const it of items) {
        if (!reduce) it.rot += it.vr;
        const y = ((it.y - offset) % L + L) % L - PAD;
        drawDecor(c, it.type, it.x, y, it.s, it.rot);
      }
      if (!reduce) requestAnimationFrame(draw);
    };
    resize();
    addEventListener('resize', () => { resize(); if (reduce) draw(); });
    draw();
  }

  /* ---------- store cart ---------- */
  const cartKey = 'mb-cart';
  const getCart = () => {
    try { return (JSON.parse(localStorage.getItem(cartKey)) || []).filter(i => i && i.id); } catch { return []; }
  };
  const setCart = cart => { localStorage.setItem(cartKey, JSON.stringify(cart)); renderCart(); };
  function renderCart() {
    const cart = getCart();
    document.querySelectorAll('.nav-cart .count').forEach(el => {
      el.textContent = cart.length;
      el.hidden = cart.length === 0;
    });
    const list = document.querySelector('.cart-items');
    if (!list) return;
    list.innerHTML = '';
    if (!cart.length) list.innerHTML = '<li class="cart-empty">Your bag is empty. Go misbehave.</li>';
    cart.forEach((item, i) => {
      const li = document.createElement('li');
      li.innerHTML = `<div><strong></strong><br><small></small></div><div style="text-align:right">$${item.price.toFixed(2)}<br><button class="rm" data-i="${i}">remove</button></div>`;
      li.querySelector('strong').textContent = item.name;
      li.querySelector('small').textContent = item.size ? `Size ${item.size}` : '';
      list.appendChild(li);
    });
    const total = cart.reduce((t, i) => t + i.price, 0);
    const totalEl = document.querySelector('.cart-total span:last-child');
    if (totalEl) totalEl.textContent = `$${total.toFixed(2)}`;
  }
  document.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) {
      const card = add.closest('.product');
      const sizeSel = card.querySelector('.size-select');
      const cart = getCart();
      cart.push({ id: card.dataset.id, name: card.dataset.name, price: parseFloat(card.dataset.price), size: sizeSel ? sizeSel.value : '' });
      setCart(cart);
      toast(`${card.dataset.name} added to your bag ⚡`);
    }
    const rm = e.target.closest('.cart-items .rm');
    if (rm) { const cart = getCart(); cart.splice(+rm.dataset.i, 1); setCart(cart); }
    if (e.target.closest('[data-cart-open]')) { e.preventDefault(); document.body.classList.add('cart-open'); document.querySelector('.cart-close')?.focus(); }
    if (e.target.closest('[data-cart-close]')) document.body.classList.remove('cart-open');
    const co = e.target.closest('[data-checkout]');
    if (co) checkout(co);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && document.body.classList.contains('cart-open')) {
      document.body.classList.remove('cart-open');
      document.querySelector('[data-cart-open]')?.focus();
    }
  });
  renderCart();

  /* ---------- Stripe checkout (via Cloudflare Worker, see /stripe-worker) ---------- */
  async function checkout(btn) {
    const cart = getCart();
    if (!cart.length) return toast('Add something first ♥');
    const url = window.MB_CONFIG && window.MB_CONFIG.checkoutUrl;
    if (!url) return toast('Checkout is coming soon!');
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Loading…';
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: cart.map(i => ({ id: i.id, size: i.size, qty: 1 })) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || 'Checkout failed — please try again.');
      window.location.href = data.url; // Stripe-hosted checkout page
    } catch (err) {
      toast(err.message);
      btn.disabled = false;
      btn.textContent = label;
    }
  }
  if (new URLSearchParams(location.search).has('canceled')) toast('Checkout canceled — your bag is still here.');
  if (document.body.dataset.clearCart !== undefined) { localStorage.removeItem(cartKey); renderCart(); }

  /* ---------- contact form → mailto ---------- */
  const form = document.querySelector('#booking-form');
  if (form) {
    form.addEventListener('submit', e => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      const d = Object.fromEntries(new FormData(form));
      const subject = `${d.type || 'Inquiry'} — ${d.name}${d.date ? ' — ' + d.date : ''}`;
      const body = [
        `Name: ${d.name}`,
        `Email: ${d.email}`,
        `Inquiry: ${d.type}`,
        d.date && `Event date: ${d.date}`,
        d.venue && `Venue / city: ${d.venue}`,
        '',
        d.message,
      ].filter(v => v !== undefined && v !== '').join('\n');
      window.location.href = `mailto:${form.dataset.to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
      toast('Opening your email app… talk soon ♥');
    });
  }

  return { heartPath, boltPath, sparklePath, drawDecor, scatter, toast };
})();

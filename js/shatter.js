/* =========================================================
   MISS BEHAVIOR — scroll-driven glass shatter (home page)

   The first screen is a pane of glass rendered to a canvas
   (logo + doodles). Scrolling through the tall .stage section:
     1. intro text fades out
     2. cracks race outward from the point of impact
     3. small shards tumble away slowly, falling with gravity
     4. three large shards drift, spin and settle into place
     5. they frost over and turn into links: Music / Store / Contact
   Everything is a pure function of scroll progress, so scrolling
   back up reassembles the glass.
   ========================================================= */
(() => {
  'use strict';

  const stage = document.querySelector('.stage');
  const sticky = stage.querySelector('.stage-sticky');
  const canvas = document.getElementById('shatter-canvas');
  const ctx = canvas.getContext('2d');
  const intro = document.querySelector('.intro');
  const finale = document.querySelector('.finale');
  const links = [...document.querySelectorAll('.shard-link')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* timeline, as fractions of total stage scroll */
  const PH = {
    introOut: [0.02, 0.10],
    crack: [0.08, 0.24],
    fly: 0.24,
    majors: [0.28, 0.68],
    reveal: [0.66, 0.78],
    finale: [0.64, 0.78],
  };

  /* ---------- small helpers ---------- */
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  function rng(seed) {
    return () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- state ---------- */
  let W = 0, H = 0, DPR = 1;
  let pane = null;
  let shards = [];   // small falling pieces (drawn on canvas)
  let majors = [];   // big pieces (DOM links)
  let segs = [];     // crack segments
  let impact = { x: 0, y: 0 }, maxR = 1;
  let target = 0, prog = 0, lastDrawn = -1;

  const logo = new Image();
  logo.src = 'assets/logo.webp';

  /* equalizer bars behind the glass */
  const eq = document.querySelector('.behind-eq');
  if (eq) {
    const n = innerWidth < 700 ? 24 : 56;
    for (let i = 0; i < n; i++) {
      const b = document.createElement('i');
      const center = 1 - Math.abs(i / (n - 1) - 0.5) * 1.4;
      b.style.setProperty('--hi', (0.35 + Math.random() * 0.6 * center + 0.1).toFixed(2));
      b.style.setProperty('--lo', (0.05 + Math.random() * 0.15).toFixed(2));
      b.style.animationDelay = `${(-Math.random() * 0.968).toFixed(3)}s`;
      eq.appendChild(b);
    }
  }

  /* =========================================================
     Pane artwork
     ========================================================= */
  function glow(c, x, y, r, col) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }

  function renderPane() {
    pane = document.createElement('canvas');
    pane.width = Math.round(W * DPR);
    pane.height = Math.round(H * DPR);
    const c = pane.getContext('2d');
    c.setTransform(DPR, 0, 0, DPR, 0, 0);

    c.fillStyle = '#050507';
    c.fillRect(0, 0, W, H);
    glow(c, W * 0.1, H * 0.15, Math.max(W, H) * 0.55, 'rgba(255,43,58,.22)');
    glow(c, W * 0.9, H * 0.85, Math.max(W, H) * 0.55, 'rgba(25,240,255,.18)');
    glow(c, W * 0.5, H * 0.42, Math.min(W, H) * 0.6, 'rgba(255,229,0,.07)');

    // scattered doodles, like the logo artwork — spaced so none overlap
    // each other or the logo
    const S = Math.min(W * 0.92, H * 0.72);
    const lx = W / 2, ly = H * 0.42, ra = S * 0.5, rb = S * 0.38;
    const avoid = (x, y, rad) => {
      const dx = (x - lx) / (ra + rad), dy = (y - ly) / (rb + rad);
      return dx * dx + dy * dy < 1;
    };
    MB.scatter(W, H, { rand: rng(7), count: Math.round((W * H) / 28000) + 8, avoid, gap: 18 })
      .forEach(d => MB.drawDecor(c, d.type, d.x, d.y, d.s, d.rot));

    // logo
    c.save();
    c.shadowColor = 'rgba(0,0,0,.8)';
    c.shadowBlur = 40;
    c.drawImage(logo, W / 2 - S / 2, H * 0.42 - S / 2, S, S);
    c.restore();

    // darken the bottom for the intro copy
    const fade = c.createLinearGradient(0, H * 0.6, 0, H);
    fade.addColorStop(0, 'rgba(5,5,7,0)');
    fade.addColorStop(1, 'rgba(5,5,7,.88)');
    c.fillStyle = fade;
    c.fillRect(0, 0, W, H);

    // glass sheen streaks
    const g = c.createLinearGradient(0, 0, W, H);
    [[0, 0], [0.3, 0], [0.34, 0.07], [0.37, 0], [0.56, 0], [0.585, 0.045], [0.6, 0], [1, 0]]
      .forEach(([o, a]) => g.addColorStop(o, `rgba(255,255,255,${a})`));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }

  /* =========================================================
     Geometry — radial "spider-web" fracture
     ========================================================= */
  function clipAxis(poly, axis, v, keepGreater) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const ina = keepGreater ? a[axis] >= v : a[axis] <= v;
      const inb = keepGreater ? b[axis] >= v : b[axis] <= v;
      if (ina) out.push(a);
      if (ina !== inb) {
        const t = (v - a[axis]) / (b[axis] - a[axis]);
        out.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
      }
    }
    return out;
  }
  const clipToView = poly => {
    let p = poly;
    p = clipAxis(p, 'x', 0, true);  if (p.length < 3) return p;
    p = clipAxis(p, 'x', W, false); if (p.length < 3) return p;
    p = clipAxis(p, 'y', 0, true);  if (p.length < 3) return p;
    return clipAxis(p, 'y', H, false);
  };
  function centroid(poly) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i], q = poly[(i + 1) % poly.length];
      const f = p.x * q.y - q.x * p.y;
      a += f; cx += (p.x + q.x) * f; cy += (p.y + q.y) * f;
    }
    a *= 0.5;
    if (Math.abs(a) < 1e-6) {
      const s = poly.reduce((m, p) => ({ x: m.x + p.x, y: m.y + p.y }), { x: 0, y: 0 });
      return { x: s.x / poly.length, y: s.y / poly.length, area: 0 };
    }
    return { x: cx / (6 * a), y: cy / (6 * a), area: Math.abs(a) };
  }
  const onBorder = (a, b) => {
    const e = 0.6;
    return (Math.abs(a.x) < e && Math.abs(b.x) < e) || (Math.abs(a.x - W) < e && Math.abs(b.x - W) < e) ||
           (Math.abs(a.y) < e && Math.abs(b.y) < e) || (Math.abs(a.y - H) < e && Math.abs(b.y - H) < e);
  };
  const tracePath = (c, poly) => {
    c.beginPath();
    poly.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
  };

  /** Cut a polygon out of the pane into its own small canvas. */
  function bake(poly) {
    const xs = poly.map(p => p.x), ys = poly.map(p => p.y);
    const bx = Math.max(0, Math.floor(Math.min(...xs)) - 2);
    const by = Math.max(0, Math.floor(Math.min(...ys)) - 2);
    const bw = Math.min(W, Math.ceil(Math.max(...xs)) + 2) - bx;
    const bh = Math.min(H, Math.ceil(Math.max(...ys)) + 2) - by;
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(bw * DPR));
    cv.height = Math.max(1, Math.ceil(bh * DPR));
    const c = cv.getContext('2d');
    c.setTransform(DPR, 0, 0, DPR, -bx * DPR, -by * DPR);
    tracePath(c, poly);
    c.save();
    c.clip();
    c.drawImage(pane, 0, 0, W, H);
    const g = c.createLinearGradient(bx, by, bx + bw, by + bh);
    g.addColorStop(0, 'rgba(255,255,255,.10)');
    g.addColorStop(0.5, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(25,240,255,.07)');
    c.fillStyle = g;
    c.fillRect(bx, by, bw, bh);
    c.restore();
    // bright fractured edges
    c.lineWidth = 1.3;
    c.strokeStyle = 'rgba(255,255,255,.75)';
    c.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      if (onBorder(a, b)) continue;
      c.moveTo(a.x, a.y);
      c.lineTo(b.x, b.y);
    }
    c.stroke();
    return { cv, bx, by, bw, bh };
  }

  function build() {
    W = sticky.clientWidth;
    H = sticky.clientHeight;
    DPR = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    renderPane();

    const r = rng(1337);
    impact = { x: W * 0.5, y: H * 0.42 };
    maxR = Math.max(
      Math.hypot(impact.x, impact.y), Math.hypot(W - impact.x, impact.y),
      Math.hypot(impact.x, H - impact.y), Math.hypot(W - impact.x, H - impact.y));

    const n = W < 700 ? 12 : 15;
    const ringsF = [0, 0.07, 0.22, 0.44, 0.64, 0.84, 1.6];
    const K = ringsF.length;
    const step = (Math.PI * 2) / n;
    const rot0 = -Math.PI / 2 - step * 1.5 + (r() - 0.5) * step * 0.3;
    const angles = Array.from({ length: n }, (_, i) => rot0 + i * step + (r() - 0.5) * step * 0.5);
    const P = angles.map(a => ringsF.map((f, k) => {
      if (k === 0) return { x: impact.x, y: impact.y };
      const last = k === K - 1;
      const jr = last ? 1 : 1 + (r() - 0.5) * 0.24;
      const ja = a + (last ? 0 : (r() - 0.5) * step * 0.25);
      return { x: impact.x + Math.cos(ja) * f * maxR * jr, y: impact.y + Math.sin(ja) * f * maxR * jr };
    }));

    // --- the three big pieces: 2 rays wide x 2 rings deep ---
    const taken = new Set();
    const majorPolys = [0, Math.floor(n / 3), Math.floor((2 * n) / 3)].map(i0 => {
      const i1 = (i0 + 1) % n, i2 = (i0 + 2) % n;
      [i0, i1].forEach(i => [1, 2].forEach(k => taken.add(`${i},${k}`)));
      return [P[i0][1], P[i1][1], P[i2][1], P[i2][2], P[i2][3], P[i1][3], P[i0][3], P[i0][2]];
    });
    const isTaken = (i, k) => taken.has(`${(i + n) % n},${k}`);

    // --- small pieces + crack segments ---
    const smallPolys = [];
    segs = [];
    const addSeg = (a, b) => {
      const da = Math.hypot(a.x - impact.x, a.y - impact.y);
      const db = Math.hypot(b.x - impact.x, b.y - impact.y);
      segs.push(da <= db ? { a, b, d0: da, d1: db } : { a: b, b: a, d0: db, d1: da });
    };
    for (let k = 0; k < K - 1; k++) {
      for (let i = 0; i < n; i++) {
        const i1 = (i + 1) % n;
        const a = P[i][k], b = P[i1][k], c = P[i1][k + 1], d = P[i][k + 1];
        // ray edge P[i][k] → P[i][k+1] sits between cells (i-1,k) and (i,k)
        if (!(isTaken(i - 1, k) && isTaken(i, k))) addSeg(a, d);
        // ring edge P[i][k] → P[i+1][k] sits between cells (i,k-1) and (i,k)
        if (k > 0 && !(isTaken(i, k - 1) && isTaken(i, k))) addSeg(a, b);
        if (isTaken(i, k)) continue;
        if (k === 0) smallPolys.push([a, c, d]);
        else if (k >= 2 && r() < 0.45) {
          if (r() < 0.5) { smallPolys.push([a, b, c], [a, c, d]); addSeg(a, c); }
          else { smallPolys.push([a, b, d], [b, c, d]); addSeg(b, d); }
        } else smallPolys.push([a, b, c, d]);
      }
    }

    // --- bake small shards ---
    shards = [];
    for (const raw of smallPolys) {
      const poly = clipToView(raw);
      if (poly.length < 3) continue;
      const cen = centroid(poly);
      if (cen.area < 6) continue;
      const piece = bake(poly);
      const dx = cen.x - impact.x, dy = cen.y - impact.y;
      const d = Math.hypot(dx, dy) || 1;
      shards.push({
        ...piece,
        cx: cen.x, cy: cen.y,
        dir: { x: dx / d, y: dy / d },
        start: PH.fly + (d / maxR) * 0.1 + r() * 0.05,
        dur: 0.22 + r() * 0.14,
        speed: (0.15 + r() * 0.45) * Math.max(W, H),
        grav: (0.6 + r() * 0.9) * H * 1.3,
        rv: (r() - 0.5) * Math.PI * 2.4,
        tv: (r() - 0.5) * Math.PI * 5,
        zv: (r() - 0.35) * 1.3,
      });
    }
    shards.sort((a, b) => a.zv - b.zv);

    // --- big shards → DOM links ---
    const portrait = W / H < 0.85;
    const slots = portrait
      ? [{ x: W * 0.5, y: H * 0.36 }, { x: W * 0.5, y: H * 0.6 }, { x: W * 0.5, y: H * 0.84 }]
      : [{ x: W * 0.2, y: H * 0.6 }, { x: W * 0.5, y: H * 0.6 }, { x: W * 0.8, y: H * 0.6 }];
    const box = portrait ? { w: W * 0.8, h: H * 0.2 } : { w: W * 0.27, h: H * 0.5 };

    let m = majorPolys.map(raw => {
      const poly = clipToView(raw);
      const cen = centroid(poly);
      return { poly, cen, ...bake(poly) };
    });
    m.sort((a, b) => (portrait ? a.cen.y - b.cen.y : a.cen.x - b.cen.x));

    const finalRot = [-6, 3.5, -3];
    const spin = [28, -24, 20];
    const tilt = [[35, -25], [-28, 30], [30, -20]];

    majors = m.map((mj, i) => {
      const link = links[i];
      const s = Math.min(box.w / mj.bw, box.h / mj.bh);
      const ox = mj.cen.x - mj.bx, oy = mj.cen.y - mj.by;
      link.style.left = `${mj.bx}px`;
      link.style.top = `${mj.by}px`;
      link.style.width = `${mj.bw}px`;
      link.style.height = `${mj.bh}px`;
      link.style.setProperty('--ox', `${ox}px`);
      link.style.setProperty('--oy', `${oy}px`);
      link.style.setProperty('--cx', `${ox}px`);
      link.style.setProperty('--cy', `${oy}px`);
      link.style.setProperty('--crot', `${-finalRot[i]}deg`);
      link.style.setProperty('--inv', (1 / s).toFixed(4));
      link.style.setProperty('--delay', `${-i * 1.7}s`);
      const fsScreen = clamp(Math.min(mj.bw, mj.bh) * s * 0.2, 28, 64);
      link.style.setProperty('--fs', `${(fsScreen / s).toFixed(2)}px`);

      const local = mj.poly.map(p => `${(p.x - mj.bx).toFixed(1)}px ${(p.y - mj.by).toFixed(1)}px`).join(',');
      const clip = link.querySelector('.shard-clip');
      clip.style.clipPath = `polygon(${local})`;
      clip.style.webkitClipPath = `polygon(${local})`;
      clip.querySelector('canvas')?.remove();
      mj.cv.setAttribute('aria-hidden', 'true');
      clip.prepend(mj.cv);

      const svg = link.querySelector('.shard-edge');
      svg.setAttribute('viewBox', `0 0 ${mj.bw} ${mj.bh}`);
      const pg = svg.querySelector('polygon');
      pg.setAttribute('points', mj.poly.map(p => `${(p.x - mj.bx).toFixed(1)},${(p.y - mj.by).toFixed(1)}`).join(' '));
      pg.setAttribute('stroke-width', (2.2 / s).toFixed(2));

      return {
        link, s,
        tx: slots[i].x - mj.cen.x,
        ty: slots[i].y - mj.cen.y,
        rf: finalRot[i], spin: spin[i], rx: tilt[i][0], ry: tilt[i][1],
      };
    });

    lastDrawn = -1;
  }

  /* =========================================================
     Drawing
     ========================================================= */
  function drawCracks(cp) {
    const R = cp * maxR * 1.05;
    ctx.lineCap = 'round';
    const passes = [
      [-1.3, -0.4, 'rgba(25,240,255,.55)', 1.4],
      [1.3, 0.4, 'rgba(255,43,58,.55)', 1.4],
      [0, 0, 'rgba(255,255,255,.92)', 1.3],
    ];
    for (const [ox, oy, col, lw] of passes) {
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (const s of segs) {
        if (s.d0 > R) continue;
        const span = s.d1 - s.d0;
        const f = span < 1 ? 1 : clamp((R - s.d0) / span);
        ctx.moveTo(s.a.x + ox, s.a.y + oy);
        ctx.lineTo(lerp(s.a.x, s.b.x, f) + ox, lerp(s.a.y, s.b.y, f) + oy);
      }
      ctx.stroke();
    }
  }

  function draw(p, now) {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    // --- intro copy ---
    const io = 1 - smooth(PH.introOut[0], PH.introOut[1], p);
    intro.style.opacity = io;
    intro.style.filter = io < 1 ? `blur(${((1 - io) * 6).toFixed(2)}px)` : '';
    intro.style.visibility = io < 0.01 ? 'hidden' : '';
    if (io < 1) intro.style.animation = 'none';
    intro.style.transform = `translate(-50%, ${(-(1 - io) * 40).toFixed(1)}px)`;

    const cp = easeOut(clamp((p - PH.crack[0]) / (PH.crack[1] - PH.crack[0])));

    if (p < PH.fly) {
      // intact pane, gently pulsing to a 124bpm kick, then cracking
      ctx.save();
      let scale = 1;
      if (!reduce) {
        const beat = ((now / 1000) * (124 / 60)) % 1;
        scale += Math.exp(-beat * 7) * 0.007 * (1 - smooth(0, PH.crack[0], p));
      }
      const amp = cp > 0 && cp < 1 && !reduce ? (1 - cp) * 5 : 0;
      ctx.translate(W / 2 + Math.sin(p * 950) * amp, H / 2 + Math.cos(p * 1130) * amp);
      ctx.scale(scale + amp * 0.003, scale + amp * 0.003);
      ctx.translate(-W / 2, -H / 2);
      ctx.drawImage(pane, 0, 0, W, H);
      if (cp > 0) {
        drawCracks(cp);
        // impact flash
        const fl = Math.pow(1 - cp, 2) * 0.7;
        const g = ctx.createRadialGradient(impact.x, impact.y, 0, impact.x, impact.y, 60 + cp * 260);
        g.addColorStop(0, `rgba(255,255,255,${fl})`);
        g.addColorStop(0.4, `rgba(25,240,255,${fl * 0.3})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();
    } else {
      // small shards fall away
      for (const s of shards) {
        const t = clamp((p - s.start) / s.dur);
        if (t >= 1) continue;
        let x = s.cx, y = s.cy, a = 1, rot = 0, sx = 1, sc = 1;
        if (t <= 0) {
          // hairline gap opening before it lets go
          const pre = clamp((p - PH.fly) / Math.max(0.001, s.start - PH.fly)) * 3;
          x += s.dir.x * pre; y += s.dir.y * pre;
        } else {
          const out = s.speed * t + 3;
          x += s.dir.x * out;
          y += s.dir.y * out + s.grav * t * t;
          rot = s.rv * t;
          sx = Math.cos(s.tv * t);
          sc = Math.max(0.05, 1 + s.zv * t);
          a = 1 - smooth(0.55, 1, t);
        }
        ctx.globalAlpha = a;
        ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.scale(sc * sx, sc);
        ctx.drawImage(s.cv, s.bx - s.cx, s.by - s.cy, s.bw, s.bh);
      }
      ctx.globalAlpha = 1;
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    }

    // --- the big three ---
    const live = p >= PH.fly;
    const e = easeInOut(clamp((p - PH.majors[0]) / (PH.majors[1] - PH.majors[0])));
    const arc = Math.sin(Math.PI * e);
    const rev = smooth(PH.reveal[0], PH.reveal[1], p);
    for (const m of majors) {
      m.link.classList.toggle('live', live);
      m.link.classList.toggle('clickable', rev > 0.6);
      m.link.classList.toggle('settled', p >= PH.reveal[1]);
      m.link.tabIndex = rev > 0.6 ? 0 : -1;
      const x = m.tx * e;
      const y = m.ty * e - arc * H * 0.06;
      const rot = m.rf * e + arc * m.spin;
      const sc = lerp(1, m.s, e);
      m.link.style.transform =
        `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) ` +
        `rotateX(${(arc * m.rx).toFixed(2)}deg) rotateY(${(arc * m.ry).toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      m.link.style.setProperty('--reveal', rev.toFixed(3));
    }

    // --- headline behind the glass ---
    const fo = smooth(PH.finale[0], PH.finale[1], p);
    finale.style.opacity = fo;
    finale.style.transform = `translateY(${((1 - fo) * 24).toFixed(1)}px)`;
  }

  /* =========================================================
     Loop + scroll
     ========================================================= */
  function onScroll() {
    const total = stage.offsetHeight - sticky.clientHeight;
    target = clamp(-stage.getBoundingClientRect().top / Math.max(1, total));
  }

  function loop(now) {
    const diff = target - prog;
    prog += diff * (reduce ? 1 : 0.09);
    if (Math.abs(diff) < 0.0002) prog = target;
    const pulsing = !reduce && prog < PH.crack[0];
    if (prog !== lastDrawn || pulsing) {
      draw(prog, now);
      lastDrawn = prog;
    }
    requestAnimationFrame(loop);
  }

  let lastW = 0, lastH = 0, rt;
  function onResize() {
    clearTimeout(rt);
    rt = setTimeout(() => {
      const w = sticky.clientWidth, h = sticky.clientHeight;
      // ignore tiny height changes from mobile URL bars
      if (w === lastW && Math.abs(h - lastH) < 120) return;
      lastW = w; lastH = h;
      build();
      onScroll();
    }, 150);
  }

  document.querySelector('[data-skip]')?.addEventListener('click', () => {
    const total = stage.offsetHeight - sticky.clientHeight;
    scrollTo({ top: stage.offsetTop + total * 0.86, behavior: reduce ? 'auto' : 'smooth' });
    setTimeout(() => {
      if (links[0]) { links[0].tabIndex = 0; links[0].focus({ preventScroll: true }); }
    }, reduce ? 50 : 650);
  });

  const start = () => {
    lastW = sticky.clientWidth; lastH = sticky.clientHeight;
    build();
    onScroll();
    prog = target;
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onResize);
    requestAnimationFrame(loop);
  };
  (logo.decode ? logo.decode() : new Promise(r => (logo.onload = r))).then(start, start);
})();

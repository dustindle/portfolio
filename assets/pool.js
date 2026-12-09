/* Hidden 8-ball table (found by clicking the loader). Looks: Figma 1014:2075.
   A top-down table in #999 outlines on black: yellow and red balls, the 8 black with
   a #999 outline (like the loader's 8 ball), the cue ball white with its red mark.
   Drag back from the cue ball to aim, pull further for more power, let go to shoot.
   Clear the yellow and red balls, then sink the 8.
   Everything is measured in the design's px at 1440 wide (playing surface 929 x 499)
   and scaled to the screen; on tall screens the table is drawn turned a quarter. */
(function () {
  if (window.Pool) return;

  const W = 929, H = 499;            // playing surface, inside the cushion line
  const R = 20;                      // ball radius (40px balls)
  const RAIL = 44;                   // cushion line to the outer edge of the frame (38, then 15% wider)
  const PR = 27, PIN = 8;            // pockets: 54px circles (10% under the 60px design), centred 8px in from the cushion line
  const FRICTION = 275, DRAG = 0.45; // rolling slow-down: constant (px/s²) + proportional to speed
  const E_BALL = 0.95, E_RAIL = 0.78;
  const VMAX = 2500;                 // full-power shot (px/s)
  const PULL = 275;                  // pointer distance for full power (px)
  const STEP = 1 / 600;
  const SLIDE = 900;                 // sliding friction (px/s²): turns spin into motion until the ball rolls

  const POCKETS = [
    { x: PIN, y: PIN }, { x: W / 2, y: PIN }, { x: W - PIN, y: PIN },
    { x: PIN, y: H - PIN }, { x: W / 2, y: H - PIN }, { x: W - PIN, y: H - PIN },
  ];
  let LINE = '#999', LT = false;   // LT: light mode (the site's Dark | Light toggle), read every frame (2026-12-08)
  const YELLOW = '#ffbf00', RED_BALL = '#fa1d19', RED = '#f00';
  // the cue ball's red mark, as in the logo: centre (10, -9.09) from the ball's centre on a 40px ball, tilted -28.39°
  const MARK_A = Math.atan2(-9.0917, 9.9999), MARK_D = Math.hypot(9.9999, 9.0917) / 20, MARK_TILT = -28.3858 * Math.PI / 180;

  let root, canvas, ctx, hint, endBox;
  let sunk = 0, balls = [], cue, eight, moving = false, aiming = null, raf = 0, last = 0, shot = false;
  let view = { s: 1, ox: 0, oy: 0, portrait: false }, dpr = 1;
  let fly = null;   // opening from the loader: its cue ball and 8 ball shrink into their places on the table
  const ECHO = '#0d0d0d';
  const FLY = 1100, BOUNCE = 480;   // a squash-and-pop on the click (with echoes off the balls), then the trip
  let english = 0, spinUI, spinDot;   // where the tip meets the cue ball: -1 low (draw) .. 1 high (follow)

  // ---------- setup ----------
  function build() {
    const css = document.createElement('style');
    css.textContent = `
      .pool { position: fixed; inset: 0; z-index: 1000; background: #000; opacity: 0; transition: opacity .4s ease;
        font-family: "Inter", "Helvetica Neue", Helvetica, Arial, sans-serif;
        touch-action: none; user-select: none; -webkit-user-select: none; }
      .pool.on { opacity: 1; }
      .pool.flying { transition: none; }   /* black on black over the loader: no fade needed */
      .pool-x, .pool-spin, .pool-text, .pool-title, .pool-score { transition: opacity .6s ease, color .2s; }
      .pool.flying .pool-x, .pool.flying .pool-spin, .pool.flying .pool-text, .pool.flying .pool-title, .pool.flying .pool-score { opacity: 0; pointer-events: none; }
      /* title: the same type as the case study titles, centred over the instructions (JS sets top) */
      .pool-title { position: absolute; left: 0; right: 0; text-align: center; margin: 0; color: var(--gray, #e2e2e2); pointer-events: none;
        font-weight: 500; font-size: clamp(38.7px, 12.96vw, 89.6px); line-height: calc(68 / 83); letter-spacing: -0.04em; text-box: trim-both cap alphabetic; white-space: nowrap; }   /* case study title size + 20%, then 10% smaller */
      .pool-title, .pool-text { transform-origin: 50% 0; scale: 1 1.8; }   /* stretched tall, more than the About page text (the layout below counts the extra height) */
      @media (max-width: 900px) { .pool-title { font-size: clamp(32.1px, 10.73vw, 74.2px); } }   /* phones: 10% smaller, 20% smaller, then 15% bigger */
      /* scoreboard: Yellow in the bottom left corner, Red in the bottom right; the title's type at 30%, stretched the same (upward),
         with that colour's pocketed balls lining up beside the word, toward the middle (JS sets the size) */
      .pool-score { position: absolute; bottom: 25px; display: flex; align-items: flex-end; gap: 12px; color: var(--gray, #e2e2e2); pointer-events: none; }
      .pool-score.yellow { left: 36px; }
      .pool-score.red { right: 36px; flex-direction: row-reverse; }
      .ps-name { display: block; font-weight: 500; line-height: .754; letter-spacing: -0.04em; white-space: nowrap; text-box: trim-both cap alphabetic;
        transform-origin: 0 100%; scale: 1 1.8; }
      .pool-score.red .ps-name { transform-origin: 100% 100%; }
      .ps-balls { display: flex; gap: 4px; }
      .pool-score.red .ps-balls { flex-direction: row-reverse; }
      .ps-balls i { width: var(--bd); height: var(--bd); border-radius: 50%; box-shadow: 0 0 0 1.5px #000; }
      @media (max-width: 900px) { .pool-score { bottom: 27px; } .pool-score.yellow { left: 28px; } .pool-score.red { right: 28px; }
        /* phones: the balls stack upward above the word instead of along the bottom */
        .pool-score, .pool-score.red { flex-direction: column-reverse; gap: 10px; }
        .pool-score.yellow { align-items: flex-start; } .pool-score.red { align-items: flex-end; }
        .ps-balls, .pool-score.red .ps-balls { flex-direction: column-reverse; }
        .ps-balls i { box-shadow: 0 0 0 1px #000; } }
      .pool canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
      /* close: a 30px X (2px lines), #999, white on hover, 36px from the right */
      .pool-x { position: absolute; right: 36px; top: 25px; width: 30px; height: 30px; padding: 0; border: 0; background: none;
        cursor: pointer; color: var(--gray, #e2e2e2); transition: color .2s; }   /* 2px strokes in the dropdown button's color, so it reads as the same weight */
      .pool-x svg { display: block; width: 100%; height: 100%; }
      .pool-x::after { content: ''; position: absolute; inset: -12px; }   /* a bigger target for fingers */
      .pool-x:hover, .pool-x:focus-visible { color: #999; outline: none; }   /* hover dims, like the rest of the site */
      /* instructions: the same type as Close, 40px under the table (JS sets top) */
      .pool-text { position: absolute; left: 16px; right: 16px; text-align: center; color: var(--gray, #e2e2e2); pointer-events: none;
        font-weight: 500; font-size: 21px; line-height: .8; letter-spacing: -0.04em; white-space: nowrap; }
      .pool-text div { text-box: trim-both cap alphabetic; }
      .pool-text { display: none !important; }   /* no instructions line: the resting cue shows what to do */
      .pool-tap { display: none; }
      .pool-br { display: none; }
      .pool-spin { display: none !important; }   /* spin controls removed (code kept; spin stays at centre) */
      @media (max-width: 900px) { .pool-br { display: inline; } .pool-sp { display: none; } }   /* phones: the win message on two lines */
      @media (max-width: 900px) { .pool-desk { display: none; } .pool-tap { display: inline; } }   /* phones: no clicking */
      .pool-end { position: absolute; inset: 0; display: none; place-items: center; text-align: center; pointer-events: none; }
      .pool-end.on { display: grid; }
      .pool-end p { display: none !important; }   /* game over: just the Rack again button, no message */
      .pool-end p { color: #fff; font-size: 21px; font-weight: 500; letter-spacing: -0.04em; margin: 0 0 20px; }
      .pool-end button { pointer-events: auto; font: inherit; font-size: 21px; letter-spacing: -0.04em; color: var(--gray, #e2e2e2); background: #000;
        border: 2px solid var(--gray, #e2e2e2); border-radius: 500px; padding: 12px 24px; cursor: pointer; transition: border-color .2s, color .2s; }
      .pool-end button:hover, .pool-end button:focus-visible { border-color: #999; color: #999; outline: none; }   /* like the dropdown button: light gray, dims on hover */
      @media (max-width: 900px) { .pool-x { right: 28px; top: 27px; } }
      /* spin: the face of the cue ball; drag the dot down for draw, up for follow (JS places it left of the table) */
      .pool-spin { position: absolute; width: 103px; height: 103px; margin: -51.5px 0 0 -51.5px; border: 2px solid #999; border-radius: 50%;
        box-sizing: border-box; cursor: ns-resize; touch-action: none; }
      .pool-spin::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; border-left: 2px dashed #3c3c3c; margin-left: -1px; }
      .pool-spin i { position: absolute; left: 50%; top: 50%; width: 20.5px; height: 20.5px; margin: -10.25px 0 0 -10.25px; border-radius: 50%; background: #f00; }
      .pool-spin b { position: absolute; left: 50%; top: calc(100% + 14px); transform: translateX(-50%); white-space: nowrap; font-weight: 500;
        font-size: 21px; line-height: .8; letter-spacing: -0.04em; color: #999; text-box: trim-both cap alphabetic; }   /* same type as the instructions */
      /* desktop: "Spin Controls" over the control, in the instructions' type (phones: beside it) */
      .pool-spin b { display: none; }
      .spin-h, .spin-help { position: absolute; left: 50%; transform: translateX(-50%); pointer-events: none; text-align: center; color: #999;
        font-weight: 500; font-size: 21px; line-height: .8; letter-spacing: -0.04em; text-box: trim-both cap alphabetic; }
      .spin-h { bottom: calc(100% + 26.4px); white-space: nowrap; }
      .spin-help { top: calc(100% + 26.4px); white-space: nowrap; }
      @media (max-width: 900px) { .pool-spin b { display: block; } .spin-h, .spin-help { display: none; } }
      @media (max-width: 900px) { .pool-spin { width: 80px; height: 80px; margin: -40px 0 0 -40px; }
        .pool-spin::before { border-left: 0; width: 2px; background: repeating-linear-gradient(#3c3c3c 0 3px, transparent 3px 6px); }   /* finer dashes, rim to rim */
        .pool-spin b { left: calc(100% + 12px); top: 50%; transform: translateY(-50%); } }   /* phones: beside the ball */
    `;
    document.head.appendChild(css);

    root = document.createElement('div');
    root.className = 'pool';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Pool');
    root.innerHTML = `
      <canvas></canvas>
      <h2 class="pool-title">Secret 8&#8209;Ball</h2>
      <div class="pool-score yellow" aria-label="Yellow balls pocketed"><b class="ps-name">Yellow</b><div class="ps-balls"></div></div>
      <div class="pool-score red" aria-label="Red balls pocketed"><b class="ps-name">Red</b><div class="ps-balls"></div></div>
      <button class="pool-x" aria-label="Close"><svg viewBox="0 0 30 30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l21 21M25.5 4.5l-21 21"/></svg></button>
      <div class="pool-spin" role="slider" aria-label="Spin: down for draw, up for follow" aria-valuemin="-1" aria-valuemax="1" aria-valuenow="0" tabindex="0"><i></i><b>Spin Controls</b><span class="spin-h">Spin Controls</span></div>
      <div class="pool-text"><div class="pool-rules">Drag to shoot</div></div>
      <div class="pool-end"><div><p>Great game!<br class="pool-br"><span class="pool-sp"> </span>You&rsquo;re a shark.</p><button class="pool-again">Rack again</button></div></div>`;
    canvas = root.querySelector('canvas');
    ctx = canvas.getContext('2d');
    hint = document.createElement('div');   // (the old fading how-to line; the one line of instructions now stays)
    endBox = root.querySelector('.pool-end');
    root.querySelector('.pool-x').addEventListener('click', close);
    root.querySelector('.pool-again').addEventListener('click', rack);
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', () => { aiming = null; });
    spinUI = root.querySelector('.pool-spin'); spinDot = spinUI.querySelector('i');
    const setSpin = e => {
      const r = spinUI.getBoundingClientRect(), lim = r.height * 0.32;
      setEnglish(-Math.max(-lim, Math.min(lim, e.clientY - (r.top + r.height / 2))) / lim);
    };
    spinUI.addEventListener('pointerdown', e => { try { spinUI.setPointerCapture(e.pointerId); } catch (_) {} setSpin(e); spinUI.dragging = true; });
    spinUI.addEventListener('pointermove', e => { if (spinUI.dragging) setSpin(e); });
    spinUI.addEventListener('pointerup', () => { spinUI.dragging = false; });
    spinUI.addEventListener('dblclick', () => setEnglish(0));
    spinUI.addEventListener('keydown', e => {
      if (e.key === 'ArrowUp') { setEnglish(Math.min(1, english + 0.25)); e.preventDefault(); }
      if (e.key === 'ArrowDown') { setEnglish(Math.max(-1, english - 0.25)); e.preventDefault(); }
    });
  }
  function setEnglish(v) {
    english = Math.abs(v) < 0.08 ? 0 : v;   // a little snap to centre
    const r = spinUI.getBoundingClientRect();
    spinDot.style.transform = `translateY(${-english * r.height * 0.32}px)`;
    spinUI.setAttribute('aria-valuenow', english.toFixed(2));
  }

  function ball(x, y, color) { return { x, y, vx: 0, vy: 0, wx: 0, wy: 0, color, in: false, spin: 0 }; }   // w: the ball's spin, as the speed of its bottom
  function rack() {
    cue = ball(W * 0.25, H / 2, '#fff');
    balls = [cue];
    // 8-ball triangle: apex on the foot spot, the 8 in the middle of the third row,
    // yellows (1-7) and reds (9-15) mixed, one of each in the back corners
    const order = [1, 9, 2, 10, 8, 3, 11, 7, 14, 4, 5, 13, 15, 6, 12];
    const fx = W * 0.75, gap = 2 * R + 1, dx = gap * Math.sqrt(3) / 2;
    let k = 0;
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i <= row; i++) {
        const n = order[k++];
        const b = ball(fx + row * dx, H / 2 + (i - row / 2) * gap, n === 8 ? '#000' : n < 8 ? YELLOW : RED_BALL);
        if (n === 8) { b.ring = true; eight = b; }
        balls.push(b);
      }
    }
    moving = false; aiming = null; shot = false; sunk = 0;
    endBox.classList.remove('on');
    score();
    hint.style.opacity = 1;
  }

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vw = innerWidth, vh = innerHeight;
    canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
    view.portrait = vh > vw;
    const tw = W + 2 * 38, th = H + 2 * 38;   // sized as the original 1005 x 575 frame, so the wider rail grows outward and the playing area keeps its size
    // the table sits centred; leave room under it for the instructions (40px gap + two lines) and Close above
    view.s = view.portrait
      ? Math.min((vw - 32) / th, (vh - 220) / tw)
      : Math.min(vw * 0.698 / tw, vh * 0.661 / th, (vw - 72) / tw, (vh - 220) / th);   // at 1440 x 867 this is exactly the design
    view.s = Math.max(0.05, view.s * (view.portrait ? 0.736 : 0.81));   // desktop matches Figma 1019:2200 (an 814px frame at 1440)   // the whole table smaller than that on every screen (20% smaller twice, then 15% bigger)
    const sw = (view.portrait ? H : W) * view.s, sh = (view.portrait ? W : H) * view.s;
    view.ox = (vw - sw) / 2; view.oy = (vh - sh) / 2 + (view.portrait ? 24 : 0);   // phones: the table sits 24px below centre
    const fl = view.ox - RAIL * view.s, ft = view.oy - RAIL * view.s, fb = view.oy + sh + RAIL * view.s;
    const text = root.querySelector('.pool-text'), K = 1.8;   // K: the type's vertical stretch
    const endP = endBox.querySelector('p'), endB = endBox.querySelector('button');
    if (view.portrait) {
      // phones: "Secret 8-Ball" centred above the table, "Drag to shoot" centred below it, each two lines, 24px from the table; the three are centred on the screen as a group
      const title = root.querySelector('.pool-title'), M = 28;
      for (const el of [title, text]) { el.style.fontSize = ''; el.style.lineHeight = '.754'; el.style.left = '0'; el.style.right = 'auto'; }   // left 0 first, so the width is measured unsqueezed
      big(title);
      title.style.textAlign = text.style.textAlign = 'center';   // centred lines, centred on the page
      const sbH = placeScore(K) + 27 + 16;   // the table stays clear of the scoreboard
      const th2 = title.offsetHeight * K, frameH = sh + 2 * RAIL * view.s;
      const G = 24;   // title to table
      const total = th2 + G + frameH;
      const top = Math.max(72, Math.min((vh - total) / 2, vh - sbH - total));
      // the table in the middle of the screen, unless that would run it into the title
      const tTop = 27 + 30 + 32;
      view.oy = Math.max((vh - sh) / 2, tTop + th2 + G + RAIL * view.s);
      const ft2 = view.oy - RAIL * view.s, fb2 = view.oy + sh + RAIL * view.s;
      title.style.left = (vw - title.offsetWidth) / 2 + 'px'; title.style.top = tTop + 'px';   // up top, 32px under Close
      // win message: Rack again level with the side pockets, the words centred between them and the top pockets
      const ys = POCKETS.map(p => toS(p.x, p.y)[1]), ptop = Math.min(...ys), mid = toS(W / 2, H / 2)[1];
      endP.style.cssText = `position:absolute;left:16px;right:16px;margin:0;top:${(ptop + mid) / 2}px;transform:translateY(-50%)`;
      endB.style.cssText = `position:absolute;left:50%;top:${mid}px;transform:translate(-50%,-50%)`;
    } else {
      // desktop: "Secret 8-Ball" centred above the table and "Drag to shoot" centred below it (like phones), each two lines,
      // 40px from the table, the group centred on screen; the type scales with the table (71px on an 814px frame)
      endP.style.cssText = '';
      const title = root.querySelector('.pool-title'), G = 40;
      const setType = () => {
        const fs = 71.28 * (W + 2 * RAIL) * view.s / 814;
        for (const el of [title, text]) { el.style.fontSize = fs + 'px'; el.style.lineHeight = '.754'; el.style.left = '0'; el.style.right = 'auto'; el.style.textAlign = 'center'; }
      };
      // the title 1.3x its old size, then 15% smaller (never wider than the screen)
      const setBig = () => { setType(); big(title); title.style.fontSize = Math.min(parseFloat(title.style.fontSize) * 1.3 * .85, parseFloat(title.style.fontSize) * (vw - 32) / title.offsetWidth) + 'px'; };
      setBig();
      // the table sits in the middle of the window and the title sits near the top;
      // short windows: shrink the table until the title fits up there with 24px above and below it
      let frameH = (H + 2 * RAIL) * view.s;
      if ((vh - frameH) / 2 < title.offsetHeight * K + 48) {
        view.s = Math.max(0.05, (vh - 2 * (title.offsetHeight * K + 48)) / (H + 2 * RAIL)); setBig();
      }
      const sw2 = W * view.s, sh2 = H * view.s, th2 = title.offsetHeight * K;
      view.ox = (vw - sw2) / 2; view.oy = (vh - sh2) / 2;
      const ftop = view.oy - RAIL * view.s;
      title.style.left = (vw - title.offsetWidth) / 2 + 'px'; title.style.top = '45px';   // near the top, a little below Close
      placeScore(K);
      // game over: Rack again in the middle of the table
      const [mx, my] = toS(W / 2, H / 2);
      endB.style.cssText = `position:absolute;left:${mx}px;top:${my}px;transform:translate(-50%,-50%)`;
    }
    setEnglish(english);
  }

  // one line each, 1.4x the size, never wider than the screen (16px margins), and both the same size (the smaller of the two)
  function big(...els) {
    const room = innerWidth - 32;
    const sizes = els.map(el => {
      el.style.fontSize = parseFloat(getComputedStyle(el).fontSize) * 1.4 + 'px';
      return Math.min(parseFloat(el.style.fontSize), parseFloat(el.style.fontSize) * room / el.offsetWidth);
    });
    const fs = Math.min(...sizes) * .85;   // then 15% smaller
    els.forEach(el => el.style.fontSize = fs + 'px');
  }

  // design px -> screen px (portrait: turned a quarter, the rack at the top)
  function toS(x, y) {
    return view.portrait ? [view.ox + y * view.s, view.oy + (W - x) * view.s] : [view.ox + x * view.s, view.oy + y * view.s];
  }
  function toT(px, py) {
    return view.portrait ? [W - (py - view.oy) / view.s, (px - view.ox) / view.s] : [(px - view.ox) / view.s, (py - view.oy) / view.s];
  }

  // ---------- input ----------
  function ptr(e) { const r = canvas.getBoundingClientRect(); return toT(e.clientX - r.left, e.clientY - r.top); }
  function down(e) {
    if (moving || fly || endBox.classList.contains('on')) return;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    aiming = ptr(e);
    hint.style.opacity = 0;
  }
  function move(e) { if (aiming) aiming = ptr(e); }
  function up() {
    if (!aiming) return;
    const a = aim(); aiming = null;
    if (!a || a.p < 0.04) { if (!shot) hint.style.opacity = 1; return; }
    const pw = (a.p + 2 * a.p * a.p * a.p) * VMAX;   // full power hits twice as hard as before (3x VMAX); soft shots barely change
    cue.vx = a.dx * pw; cue.vy = a.dy * pw;
    // tip off centre by up to half the radius: spin up to 1.25x the speed (a centre hit just slides at first)
    cue.wx = cue.vx * 1.25 * english; cue.wy = cue.vy * 1.25 * english;
    moving = true; shot = true;
  }
  // pull back from the cue ball: shoot away from the pointer, harder the further it is
  function aim() {
    const dx = cue.x - aiming[0], dy = cue.y - aiming[1], d = Math.hypot(dx, dy);
    if (d < 1) return null;
    return { dx: dx / d, dy: dy / d, p: Math.max(0, Math.min(1, (d - 1.5 * R) / PULL)) };
  }

  // ---------- physics ----------
  function step(dt) {
    const live = balls.filter(b => !b.in);
    for (const b of live) {
      // sliding (spin and motion don't match): friction trades one for the other until the ball rolls;
      // that's what pulls a draw shot back after the cue ball stops on the object ball
      const ux = b.vx - b.wx, uy = b.vy - b.wy, u = Math.hypot(ux, uy);
      if (u > 3) {
        const k = Math.min(SLIDE * dt, u / 3.5) / u;
        b.vx -= ux * k; b.vy -= uy * k; b.wx += ux * k * 2.5; b.wy += uy * k * 2.5;
      } else {
        const v = Math.hypot(b.vx, b.vy);
        if (v > 0) {
          const nv = Math.max(0, v - (FRICTION + DRAG * v) * dt);
          b.vx *= nv / v; b.vy *= nv / v;
        }
        b.wx = b.vx; b.wy = b.vy;
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.spin += Math.hypot(b.wx, b.wy) * dt / R;
      let pd = Infinity;
      for (const p of POCKETS) pd = Math.min(pd, Math.hypot(b.x - p.x, b.y - p.y));
      if (pd < PR - 6) { sink(b); continue; }
      if (pd > PR + R * 0.5) {   // cushions, open at the pocket mouths
        if (b.x < R) { b.x = R; b.vx = -b.vx * E_RAIL; b.wx = -b.wx * E_RAIL; }
        if (b.x > W - R) { b.x = W - R; b.vx = -b.vx * E_RAIL; b.wx = -b.wx * E_RAIL; }
        if (b.y < R) { b.y = R; b.vy = -b.vy * E_RAIL; b.wy = -b.wy * E_RAIL; }
        if (b.y > H - R) { b.y = H - R; b.vy = -b.vy * E_RAIL; b.wy = -b.wy * E_RAIL; }
      }
      if (b.x < -R || b.x > W + R || b.y < -R || b.y > H + R) sink(b);
    }
    for (let i = 0; i < live.length; i++) {
      const a = live[i]; if (a.in) continue;
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j]; if (b.in) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
        if (d2 >= 4 * R * R || d2 === 0) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, over = 2 * R - d;
        a.x -= nx * over / 2; a.y -= ny * over / 2; b.x += nx * over / 2; b.y += ny * over / 2;
        const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (rel <= 0) continue;
        const k = rel * (1 + E_BALL) / 2;
        a.vx -= k * nx; a.vy -= k * ny; b.vx += k * nx; b.vy += k * ny;
      }
    }
  }
  function sink(b) { b.in = true; b.vx = b.vy = b.wx = b.wy = 0; b.order = ++sunk; score(); }
  // the scoreboard: each colour's pocketed balls, in the order they went down
  function score() {
    if (!root) return;
    for (const [c, sel] of [[RED_BALL, '.red'], [YELLOW, '.yellow']]) {
      const box = root.querySelector(`.pool-score${sel} .ps-balls`);
      const got = balls.filter(b => b.color === c && b.in).sort((a, b) => a.order - b.order);
      if (box.childElementCount !== got.length) box.innerHTML = got.map(() => `<i style="background:${c}"></i>`).join('');
    }
  }
  // scoreboard type: the title's size x .3, stretched like the title; the balls sit beside the word. Returns its height.
  function placeScore(K) {
    const fs = parseFloat(root.querySelector('.pool-title').style.fontSize) * (innerWidth <= 900 ? .6 : .6 / (1.3 * .85));   // desktop: the title's size changed, the labels didn't
    let bottom = 0, nameW = 0;
    for (const box of root.querySelectorAll('.pool-score')) {
      const name = box.querySelector('.ps-name');
      name.style.fontSize = fs + 'px';
      name.style.marginTop = innerWidth <= 900 ? (name.offsetHeight * (K - 1)) + 'px' : '';   // phones: room for the upward stretch under the stacked balls
      nameW = Math.max(nameW, name.offsetWidth);
      bottom = Math.max(bottom, name.offsetHeight * K);
    }
    // the table's ball size; along the bottom (desktop) small enough that seven a side never meet in the middle (12px apart at least);
    // on phones they stack upward, so only the word's height counts
    const phone = innerWidth <= 900, room = innerWidth / 2 - 36 - nameW - 12 - 6;
    const bd = phone ? Math.max(10, 2 * R * view.s) : Math.max(8, Math.min(Math.max(12, 2 * R * view.s), (room - 6 * 4) / 7));
    root.style.setProperty('--bd', bd.toFixed(1) + 'px');
    return phone ? bottom : Math.max(bottom, bd);
  }
  // put a ball back on a spot, moved along until it's clear of the others
  function spot(b, x, y) {
    b.in = false; b.vx = b.vy = b.wx = b.wy = 0; b.x = -999;
    const clear = () => !balls.some(o => o !== b && !o.in && Math.hypot(o.x - x, o.y - y) < 2 * R + 1);
    for (let k = 0; k < 40 && !clear(); k++) { x += 2 * R + 1; if (x > W - R) { x = W * 0.5; y = R + ((y + 2 * R + 1) % (H - 2 * R)); } }
    b.x = x; b.y = y;
  }
  function settle() {
    moving = false;
    // the 8 wins once either colour is cleared; before that it went down early and comes back to the foot spot
    const cleared = c => !balls.some(b => b.color === c && !b.in);
    if (eight.in && !cleared(YELLOW) && !cleared(RED_BALL)) spot(eight, W * 0.75, H / 2);
    if (cue.in) spot(cue, W * 0.25, H / 2);               // scratch: back to the head spot
    if (eight.in) endBox.classList.add('on');
  }

  // ---------- drawing ----------
  function rr(x, y, w, h, r) {
    r = Math.max(0, r);   // a tiny or not-yet-sized window can't throw
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function draw() {
    const s = view.s, lw = innerWidth <= 900 ? 1.5 : 2, half = lw / 2;   // table lines: 2px on desktop, 1.5px on phones, at any size
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    // the fly-in: the two balls travel from the loader (eased), the rest of the table fades in around them
    let fp = 1, fe = 1, pop = 1;
    if (fly) {
      const t = performance.now() - fly.t0;
      if (t < BOUNCE) {   // the click lands: the balls dip a touch, then spring back a little past full size
        const u = t / BOUNCE;
        pop = u < .35 ? 1 - .2 * Math.sin(Math.PI * u / .35) : 1 + .12 * Math.sin(Math.PI * (u - .35) / .65) * (1 - (u - .35) / .65 * .3);
      }
      fp = Math.max(0, Math.min(1, (t - BOUNCE) / FLY));
      fe = fp < .5 ? 4 * fp * fp * fp : 1 - Math.pow(-2 * fp + 2, 3) / 2;
      if (fp >= 1) { fly = null; root.classList.remove('flying'); }
    }
    const fadeIn = Math.max(0, Math.min(1, (fp - .35) / .65));
    ctx.globalAlpha = fadeIn;
    LT = document.documentElement.getAttribute('data-theme') === 'light'; LINE = LT ? '#8a8a8a' : '#999';   // light mode: gray lines on white
    ctx.lineWidth = lw; ctx.strokeStyle = LINE; ctx.lineCap = 'butt';

    // frame and cushion line: 2px #999, 24px corners, each stroke just outside its edge (like a CSS border)
    const [ax, ay] = toS(0, 0), [bx, by] = toS(W, H);
    const L = Math.min(ax, bx), T = Math.min(ay, by), Wd = Math.abs(bx - ax), Ht = Math.abs(by - ay);
    rr(L - RAIL * s + half, T - RAIL * s + half, Wd + 2 * RAIL * s - lw, Ht + 2 * RAIL * s - lw, 24 * s - half); ctx.stroke();
    rr(L - half, T - half, Wd + lw, Ht + lw, 24 * s - half); ctx.stroke();
    // head string: dashed, 481.5px long, centred
    ctx.setLineDash([6 * s, 6 * s]);
    const [h0x, h0y] = toS(W * 0.25, (H - 481.5) / 2), [h1x, h1y] = toS(W * 0.25, (H + 481.5) / 2);
    ctx.lineWidth = 1; ctx.strokeStyle = LT ? '#c4c4c4' : '#5c5c5c';   // the head string: thinner and darker than the table lines
    ctx.beginPath(); ctx.moveTo(h0x, h0y); ctx.lineTo(h1x, h1y); ctx.stroke();
    ctx.setLineDash([]); ctx.lineWidth = lw; ctx.strokeStyle = LINE;
    // pockets: black discs over the cushion line, outlined
    for (const p of POCKETS) {
      const [px, py] = toS(p.x, p.y);
      ctx.fillStyle = LT ? '#fff' : '#000'; ctx.beginPath(); ctx.arc(px, py, PR * s - half, 0, 7); ctx.fill(); ctx.stroke();
    }

    // aim guide: dashed path to where the cue ball meets the first ball, and that ball's direction
    let a = null;
    if (aiming && !moving) {
      a = aim();
      if (a) {
        const hit = cast(a.dx, a.dy);
        const [cx, cy] = toS(cue.x, cue.y), [gx, gy] = toS(hit.x, hit.y);
        ctx.strokeStyle = LT ? 'rgba(0,0,0,.35)' : 'rgba(255,255,255,.4)'; ctx.lineWidth = Math.max(1, 1.5 * s);
        ctx.setLineDash([6 * s, 6 * s]);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(gx, gy); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(gx, gy, R * s, 0, 7); ctx.stroke();
        if (hit.ball) {
          const nx = hit.ball.x - hit.x, ny = hit.ball.y - hit.y, nd = Math.hypot(nx, ny);
          const [qx, qy] = toS(hit.ball.x, hit.ball.y), [ex, ey] = toS(hit.ball.x + nx / nd * 180, hit.ball.y + ny / nd * 180);
          ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(ex, ey); ctx.stroke();
        }
      }
    }

    // echo: one solid near-black circle swells out from behind each ball as the click lands, then fades
    if (fly) {
      const t = performance.now() - fly.t0;
      ctx.fillStyle = LT ? '#f2f2f2' : ECHO; ctx.globalCompositeOperation = LT ? 'darken' : 'lighten';   // where the two meet they don't stack
      for (const f of [fly.from.cue, fly.from.eight]) {
        const e = t / 440;   // one quick pulse, over before the balls start to shrink
        if (e <= 0 || e >= 1) continue;
        const k = 1 - Math.pow(1 - e, 3);
        ctx.globalAlpha = 1 - e * e;
        ctx.beginPath(); ctx.arc(f.x, f.y, fly.from.cue.r * (1 + 1.4 * k), 0, 7); ctx.fill();   // both the cue ball's size, so they match
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    }

    // balls
    for (const b of balls) {
      if (b.in) continue;
      let [x, y] = toS(b.x, b.y), r = R * s;
      const f = fly && (b === cue ? fly.from.cue : b === eight ? fly.from.eight : null);
      if (f) { x = f.x + (x - f.x) * fe; y = f.y + (y - f.y) * fe; r = (f.r + (r - f.r) * fe) * pop; }
      ctx.globalAlpha = f || b === cue || b === eight ? 1 : fadeIn;
      if (!b.ring) {   // a thin black outline, as on the balls in the About page's intro, so touching balls stay apart
        const ow = innerWidth <= 900 ? 1 : Math.max(1.5, r * 2 * .012);   // phones: a thinner outline
        ctx.strokeStyle = '#000'; ctx.lineWidth = ow;   /* black in both themes (light mode was white, 2026-12-08) */ ctx.beginPath(); ctx.arc(x, y, r + ow / 2, 0, 7); ctx.stroke();
      }
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(x, y, b.ring ? r - Math.max(1, s) / 2 : r, 0, 7); ctx.fill();
      if (b.ring && !LT) { ctx.strokeStyle = LINE; ctx.lineWidth = Math.max(1, s); ctx.stroke(); }   // (light mode: no outline, black on white reads)
      if (b === cue && LT) { ctx.strokeStyle = '#000'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); }   // light mode: the cue ball gets the site's even black outline, as on the loader   // the 8: black, 1px #999 outline
      if (b.ring) {   // and its white spot, as on the loader's 8 ball (centre (4, -7), radius 6 on a 17.5 ball), turning as it rolls
        const t = Math.atan2(-7, 4) + b.spin, d = Math.hypot(4, 7) / 17.5;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + Math.cos(t) * r * d, y + Math.sin(t) * r * d, r * 6 / 17.5, 0, 7); ctx.fill();
      }
      if (b === cue && f && fly.from.glow && fly.from.glow.alpha > 0) {
        // the loader's green shimmer (same gradient, same turn), fading out as the ball shrinks onto the table
        const g = fly.from.glow, ca = Math.cos(g.angle), sa = Math.sin(g.angle);
        const ox = .36 * r, oy = -.56 * r;   // gradient centre (0.68, 0.22) of the ball's box
        const gx = x + ox * ca - oy * sa, gy = y + ox * sa + oy * ca;
        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 1.9 * r);
        grad.addColorStop(0, '#fff'); grad.addColorStop(.42, '#fff'); grad.addColorStop(.54, '#f0faf2'); grad.addColorStop(1, '#b5d9be');
        ctx.globalAlpha = g.alpha * (1 - fe);
        ctx.fillStyle = grad; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
        ctx.globalAlpha = 1;
      }
      if (b === cue) {   // the red mark turns as the ball rolls
        const t = MARK_A + b.spin;
        ctx.fillStyle = RED; ctx.beginPath();
        ctx.ellipse(x + Math.cos(t) * r * MARK_D, y + Math.sin(t) * r * MARK_D, r * 0.1364, r * 0.1818, MARK_TILT + b.spin, 0, 7);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // before the first shot the stick rests behind the cue ball, pointed at the rack, so it's clear what to do
    let rest = null;
    if (!a && !aiming && !moving && !shot && !endBox.classList.contains('on')) {
      const left = balls.filter(b => b !== cue && !b.in);
      if (left.length) {
        const mx = left.reduce((t, b) => t + b.x, 0) / left.length - cue.x, my = left.reduce((t, b) => t + b.y, 0) / left.length - cue.y, md = Math.hypot(mx, my);
        if (md > 1) rest = { dx: mx / md, dy: my / md, p: 0 };
      }
    }
    // stick: pulled back behind the ball by the shot's power, drawn over everything
    const st = a || rest;
    if (st) {
      const a = st;
      if (rest) ctx.globalAlpha = fadeIn;
      const back = R * 1.6 + a.p * 110;
      const len = 450;   // at rest it's drawn exactly as when aiming, just not pulled back
      const [s0x, s0y] = toS(cue.x - a.dx * back, cue.y - a.dy * back), [s1x, s1y] = toS(cue.x - a.dx * (back + len), cue.y - a.dy * (back + len));
      ctx.lineCap = 'round';
      ctx.strokeStyle = LINE; ctx.lineWidth = 8 * s + lw; ctx.beginPath(); ctx.moveTo(s0x, s0y); ctx.lineTo(s1x, s1y); ctx.stroke();
      ctx.strokeStyle = LT ? '#fff' : '#000'; ctx.lineWidth = 8 * s - lw; ctx.stroke();
      // power meter inside the stick: fills from the tip toward the butt, green (weak) to red (strong)
      if (a.p > 0) {
        const fx = s0x + (s1x - s0x) * a.p, fy = s0y + (s1y - s0y) * a.p;
        ctx.strokeStyle = `hsl(${Math.round(120 * (1 - a.p))}, 100%, 50%)`;
        ctx.lineWidth = Math.max(1, 8 * s - 2 * lw);
        ctx.beginPath(); ctx.moveTo(s0x, s0y); ctx.lineTo(fx, fy); ctx.stroke();
      }
      ctx.lineCap = 'butt'; ctx.globalAlpha = 1;
    }
  }
  // first thing the cue ball meets along (dx, dy): a ball (ghost-ball position) or a cushion
  function cast(dx, dy) {
    let best = Infinity, hitBall = null;
    for (const b of balls) {
      if (b === cue || b.in) continue;
      const fx = b.x - cue.x, fy = b.y - cue.y, t = fx * dx + fy * dy;
      if (t <= 0) continue;
      const d2 = fx * fx + fy * fy - t * t, r2 = 4 * R * R;
      if (d2 > r2) continue;
      const tt = t - Math.sqrt(r2 - d2);
      if (tt < best) { best = tt; hitBall = b; }
    }
    const tx = dx > 0 ? (W - R - cue.x) / dx : dx < 0 ? (R - cue.x) / dx : Infinity;
    const ty = dy > 0 ? (H - R - cue.y) / dy : dy < 0 ? (R - cue.y) / dy : Infinity;
    const wall = Math.min(tx, ty);
    if (wall < best) { best = wall; hitBall = null; }
    return { x: cue.x + dx * best, y: cue.y + dy * best, ball: hitBall };
  }

  // ---------- loop ----------
  function frame(now) {
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    if (moving) {
      for (let t = 0; t < dt; t += STEP) step(STEP);
      if (balls.every(b => b.in || (b.vx === 0 && b.vy === 0 && b.wx === 0 && b.wy === 0))) settle();
    }
    draw();
    raf = requestAnimationFrame(frame);
  }

  function key(e) { if (e.key === 'Escape') close(); }
  // from: { cue: {x, y, r}, eight: {x, y, r} } on screen, when opened from the loader
  function open(from) {
    if (!root) build();
    if (root.isConnected) return;
    rack();
    const flyIn = from && from.cue && from.eight && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (flyIn) root.classList.add('flying');   // before it's on the page, so the instructions and controls never show and fade out
    document.body.appendChild(root);
    document.documentElement.style.overflow = 'hidden';
    layout();
    addEventListener('resize', layout); addEventListener('keydown', key);
    last = 0;
    if (flyIn) {
      fly = { t0: performance.now(), from };
      root.classList.add('on');
      draw();   // first frame right away, balls exactly where the loader had them
    } else requestAnimationFrame(() => root.classList.add('on'));
    raf = requestAnimationFrame(frame);
  }
  function close() {
    if (!root || !root.isConnected) return;
    root.classList.remove('on');
    removeEventListener('resize', layout); removeEventListener('keydown', key);
    setTimeout(() => { cancelAnimationFrame(raf); root.remove(); document.documentElement.style.overflow = ''; }, 400);
  }

  // where the cue ball sits on screen (for the About page's reveal, which shrinks onto it)
  function cueSpot() { if (!cue) return null; const [x, y] = toS(cue.x, cue.y); return { x, y, r: R * view.s }; }
  window.Pool = { open, close, cueSpot };
})();

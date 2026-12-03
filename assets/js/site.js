// Project-page behaviour: nav menu, hero video, school flythrough, tabbed stages,
// school explorer, FAQ expand-all, scroll reveal.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const PAUSE = 'M4 2.5h3.4v13H4zM10.6 2.5H14v13h-3.4z';
  const PLAY = 'M5 2.8v12.4L15 9z';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- Explore menu
  const exBtn = $('#exploreBtn'), exMenu = $('#exploreMenu');
  const setMenu = open => { exMenu.hidden = !open; exBtn.setAttribute('aria-expanded', open); };
  exBtn.addEventListener('click', e => { e.stopPropagation(); setMenu(exMenu.hidden); });
  exMenu.addEventListener('click', () => setMenu(false));
  document.addEventListener('click', e => { if (!exMenu.contains(e.target)) setMenu(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });

  // ---- Hero video: phone source, play/pause button
  const hv = $('#heroV'), hb = $('#heroBtn');
  if (hv) {
    if (matchMedia('(max-width:734px)').matches && hv.dataset.srcSm) hv.src = hv.dataset.srcSm;
    if (reduced) hv.removeAttribute('autoplay'), hv.pause();
    const sync = () => {
      hb.querySelector('path').setAttribute('d', hv.paused ? PLAY : PAUSE);
      hb.setAttribute('aria-label', hv.paused ? 'Play the video' : 'Pause the video');
    };
    hb.addEventListener('click', () => (hv.paused ? hv.play() : hv.pause()));
    hv.addEventListener('play', sync); hv.addEventListener('pause', sync); sync();
  }

  // ---- School + mission: scroll progress drives each .scrub video across its data-range,
  // text beats fade in by progress, and the mission video fades in over the school.
  const fly = $('#school'), flyBar = $('#flyProg');
  if (fly) {
    const beats = $$('.beat', fly);
    const vids = $$('video.scrub', fly).map(v => {
      const [a, b] = v.dataset.range.split(' ').map(Number);
      return { v, a, b, want: 0 };
    });
    let pending = false;
    const progress = () => {
      const r = fly.getBoundingClientRect(), span = fly.offsetHeight - innerHeight;
      return Math.min(1, Math.max(0, -r.top / span));
    };
    const render = () => {
      pending = false;
      const p = progress();
      beats.forEach(b => b.classList.toggle('on', p >= +b.dataset.from && p < +b.dataset.to));
      flyBar.style.transform = `scaleX(${p})`;
      // the mission clip cross-fades in with the scroll across its data-fade range
      const m = vids.find(x => x.v.classList.contains('fly-m'));
      if (m) {
        const [f0, f1] = (m.v.dataset.fade || `${m.a} ${m.a}`).split(' ').map(Number);
        const o = f1 > f0 ? Math.min(1, Math.max(0, (p - f0) / (f1 - f0))) : +(p >= f0);
        m.v.style.opacity = o;
        // keep the camera "moving forward" through the dissolve: the school pushes in while
        // the rescue shot settles from a slight zoom, so the two read as one continuous move
        if (!reduced) {
          vids.forEach(x => { if (x !== m) x.v.style.transform = `scale(${1 + 0.1 * o})`; });
          m.v.style.transform = `scale(${1.06 - 0.06 * o})`;
        }
        fly.classList.toggle('mission', o > 0.5);
      }
      if (reduced) return;
      vids.forEach(x => {
        if (!x.v.duration) return;
        x.want = Math.min(1, Math.max(0, (p - x.a) / (x.b - x.a))) * (x.v.duration - 0.05);
        if (!x.v.seeking && Math.abs(x.v.currentTime - x.want) > 0.02) x.v.currentTime = x.want;
      });
    };
    vids.forEach(x => {
      // a seek that lands late catches up with the newest scroll position
      x.v.addEventListener('seeked', () => { if (Math.abs(x.v.currentTime - x.want) > 0.05) x.v.currentTime = x.want; });
      x.v.addEventListener('loadedmetadata', render);
    });
    const onScroll = () => { if (!pending) { pending = true; requestAnimationFrame(render); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    // Fetch each clip as a blob shortly before the section arrives: a blob is always
    // seekable, even on static servers that ignore HTTP range requests.
    const load = v => {
      const src = v.dataset.src, use = u => { v.src = u; v.load(); };
      fetch(src).then(r => (r.ok ? r.blob() : Promise.reject())).then(b => use(URL.createObjectURL(b))).catch(() => use(src));
    };
    if (!reduced) {
      const near = new IntersectionObserver(([e]) => { if (e.isIntersecting) { near.disconnect(); vids.forEach(x => load(x.v)); } }, { rootMargin: '150% 0px' });
      near.observe(fly);
    }
    render();
  }

  // ---- Tabbed stages: one video per block; each tab swaps the clip and its caption.
  // When a clip ends the next tab plays, so the block tells its story on its own.
  $$('[data-tabs]').forEach(block => {
    const btns = $$('.seg button', block), v = $('.stage video', block);
    let inView = false;
    const show = (b, play) => {
      btns.forEach(x => x.setAttribute('aria-pressed', x === b));
      $$('[data-cap]', block).forEach(c => (c.hidden = c.id !== b.dataset.for));
      if (b.dataset.ar) v.parentElement.style.aspectRatio = b.dataset.ar;  // stage takes the clip's shape
      if (v.getAttribute('src') !== b.dataset.src) { v.poster = b.dataset.poster || ''; v.src = b.dataset.src; }
      else v.currentTime = 0;
      if (play) v.play().catch(() => {});
    };
    $('.seg', block).addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(b, true); });
    v.addEventListener('ended', () => {
      const i = btns.findIndex(b => b.getAttribute('aria-pressed') === 'true');
      show(btns[(i + 1) % btns.length], inView && !reduced);
    });
    new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      inView && !reduced ? v.play().catch(() => {}) : v.pause();
    }, { threshold: .4 }).observe(v);
  });

  // ---- Inline clips play only while on screen
  const vio = new IntersectionObserver(es => es.forEach(e => (e.isIntersecting && !reduced ? e.target.play().catch(() => {}) : e.target.pause())), { threshold: .35 });
  $$('video[data-inview]').forEach(v => vio.observe(v));

  // ---- Explore the school: each button is one run of one robot (data-robot); clips live in
  // media/explore/. The list shows only the selected robot's runs; its first run opens.
  const ex = $('#explorer');
  if (ex) {
    const v = $('#exV'), cap = $('#exCap'), box = $('.ex-video', ex), items = $$('.ex-item', ex), robots = $$('.ex-robot button', ex);
    const NAME = { g1: 'Unitree G1 with GEAR-SONIC', spot: 'Spot with ReLIC' };
    let robot = 'g1', cur = null, inView = false;
    const show = it => {
      cur = it;
      const d = it.dataset;
      items.forEach(x => x.setAttribute('aria-pressed', x === it));
      box.style.aspectRatio = d.ar || '16/9';
      v.poster = `media/explore/${d.id}.jpg`;
      v.src = `media/explore/${d.id}.mp4`;
      v.setAttribute('aria-label', `${d.title}, ${NAME[d.robot]} plus BOLT. Modes chosen: ${d.modes}.`);
      cap.innerHTML = `<p><b>${d.title}.</b> ${d.detail}.${d.note ? ` <span class="ex-note">${d.note}</span>` : ''}</p>` +
        `<p class="ex-modes"><span>BOLT chose</span> ${d.modes}</p>`;
      if (inView && !reduced) v.play().catch(() => {});
    };
    const setRobot = r => {
      robot = r;
      robots.forEach(b => b.setAttribute('aria-pressed', b.dataset.robot === r));
      items.forEach(it => (it.hidden = it.dataset.robot !== r));
      $$('.ex-group', ex).forEach(g => (g.hidden = !g.querySelector('.ex-item:not([hidden])')));
      show(items.find(it => it.dataset.robot === r));
    };
    items.forEach(it => it.addEventListener('click', () => show(it)));
    robots.forEach(b => b.addEventListener('click', () => setRobot(b.dataset.robot)));
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; inView && !reduced ? v.play().catch(() => {}) : v.pause(); }, { threshold: .35 }).observe(v);
    setRobot(robot);
  }

  // ---- FAQ expand all
  const all = $('#faqAll');
  if (all) all.addEventListener('click', () => {
    const open = all.getAttribute('aria-expanded') !== 'true';
    $$('.faq details').forEach(d => (d.open = open));
    all.setAttribute('aria-expanded', open); all.textContent = open ? 'Collapse all' : 'Expand all';
  });

  // ---- BibTeX copy
  const bc = document.getElementById('bibCopy');
  if (bc) bc.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(document.getElementById('bibText').textContent); bc.textContent = 'Copied'; }
    catch { bc.textContent = 'Select & copy'; }
    setTimeout(() => (bc.textContent = 'Copy'), 1800);
  });

  // ---- Scroll reveal
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.rv').forEach(el => io.observe(el));
})();

(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const getToken = () => {
    try {
      const s = sessionStorage.getItem('ursamu.webAdmin.token') || localStorage.getItem('ursamu.webAdmin.token') || '';
      if (s) return s;
      const m = /(?:^|;\s*)ed_token=([^;]+)/.exec(document.cookie || '');
      return m ? decodeURIComponent(m[1]) : '';
    } catch { return ''; }
  };
  const setToken = (tok) => {
    try {
      if (tok) {
        sessionStorage.setItem('ursamu.webAdmin.token', tok);
        localStorage.setItem('ursamu.webAdmin.token', tok);
        document.cookie = 'ed_token=' + encodeURIComponent(tok) + '; Path=/; SameSite=Lax; Max-Age=604800';
      } else {
        sessionStorage.removeItem('ursamu.webAdmin.token');
        localStorage.removeItem('ursamu.webAdmin.token');
        document.cookie = 'ed_token=; Path=/; Max-Age=0';
      }
    } catch {}
  };
  const toast = (msg) => {
    const el = $('#toast');
    if (!el || !msg) return;
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('on'), 2800);
  };
  async function api(url, opts = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    const tok = getToken();
    if (tok) headers.Authorization = 'Bearer ' + tok;
    try {
      const res = await fetch(url, Object.assign({}, opts, { headers }));
      const data = await res.json().catch(() => ({}));
      return { ok: res.ok, status: res.status, data };
    } catch {
      return { ok: false, status: 0, data: { error: 'Network error' } };
    }
  }

  // Minimal ANSI SGR -> safe HTML spans
  const ANSI_COLORS = {
    30: '#2d3548', 31: '#ff2a6d', 32: '#5dff9a', 33: '#fcee0a',
    34: '#4ea1ff', 35: '#c87cff', 36: '#00f0ff', 37: '#d9e6f2',
    90: '#6f7f94', 91: '#ff5c8d', 92: '#7dffb0', 93: '#fff566',
    94: '#7abaff', 95: '#dba6ff', 96: '#66f6ff', 97: '#ffffff',
  };
  function mushToHtml(raw) {
    const tokens = String(raw || '').split(/(%c[a-zA-Z]|<#?[0-9a-fA-F]{6}>|\x1b\[[0-9;]*m)/);
    let cls = '', hilite = false, out = '';
    const map = { r: 'r', g: 'g', y: 'y', b: 'b', m: 'm', c: 'c', w: 'w', x: 'x' };
    for (const tok of tokens) {
      if (/^%c([a-zA-Z])$/.test(tok)) {
        const ch = tok[2].toLowerCase();
        if (ch === 'n') { cls = ''; hilite = false; }
        else if (ch === 'h') { hilite = true; }
        else if (map[ch]) { cls = map[ch]; }
        continue;
      }
      if (/^<#[0-9a-fA-F]{6}>$/.test(tok)) {
        continue;
      }
      if (tok.startsWith('\x1b[')) {
        const code = parseInt(tok.slice(2, -1).split(';').pop() || '0', 10);
        if (code === 0) { cls = ''; hilite = false; }
        else if (code === 1) hilite = true;
        else if (code === 31 || code === 91) cls = 'r';
        else if (code === 32 || code === 92) cls = 'g';
        else if (code === 33 || code === 93) cls = 'y';
        else if (code === 34 || code === 94) cls = 'b';
        else if (code === 35 || code === 95) cls = 'm';
        else if (code === 36 || code === 96) cls = 'c';
        else if (code === 37 || code === 97) cls = 'w';
        else if (code === 30 || code === 90) cls = 'x';
        continue;
      }
      if (!tok) continue;
      const safe = esc(tok);
      if (cls || hilite) {
        const classes = [];
        if (cls) classes.push(`mc-${cls}`);
        if (hilite) classes.push('mc-h');
        out += `<span class="${classes.join(' ')}">${safe}</span>`;
      } else {
        out += safe;
      }
    }
    return out;
  }

  function ansiToHtml(raw) {
    const parts = String(raw || '').split(/(\x1b\[[0-9;]*m)/);
    let color = '', bold = false, out = '';
    for (const part of parts) {
      if (part.startsWith('\x1b[')) {
        const codes = part.slice(2, -1).split(';').map((n) => parseInt(n || '0', 10));
        for (const c of codes) {
          if (c === 0) { color = ''; bold = false; }
          else if (c === 1) bold = true;
          else if (c === 22) bold = false;
          else if (c === 39) color = '';
          else if (ANSI_COLORS[c]) color = ANSI_COLORS[c];
        }
        continue;
      }
      if (!part) continue;
      const safe = esc(part);
      if (color || bold) {
        out += `<span style="${color ? 'color:' + color + ';' : ''}${bold ? 'font-weight:700;' : ''}">${safe}</span>`;
      } else {
        out += safe;
      }
    }
    return out;
  }

  // ---- Boot Intro (only fallback if edgerunners-gl.js is not loaded) ----
  function initBoot() {
    if (document.querySelector('script[src*="edgerunners-gl.js"]')) return;
    document.body.classList.add('nogl');
    const boot = $('#boot');
    if (!boot) return;
    let alreadyBooted = false;
    try { alreadyBooted = !!sessionStorage.getItem('edgerunners_booted'); } catch {}
    const finish = () => {
      try { sessionStorage.setItem('edgerunners_booted', '1'); } catch {}
      boot.style.transition = 'opacity .3s ease';
      boot.style.opacity = '0';
      boot.style.pointerEvents = 'none';
      setTimeout(() => { boot.style.display = 'none'; }, 320);
    };
    if (alreadyBooted) {
      boot.style.display = 'none';
      return;
    }
    const skip = $('#skip');
    if (skip) skip.addEventListener('click', finish);
    const bar = $('#bar'), pct = $('#pct'), bytes = $('#bytes');
    let p = 0;
    const iv = setInterval(() => {
      p = Math.min(100, p + 12);
      if (bar) bar.style.width = p + '%';
      if (pct) pct.textContent = p + '%';
      if (bytes) bytes.textContent = Math.round(p * 7.8) + ' KB';
      if (p >= 100) {
        clearInterval(iv);
        setTimeout(finish, 180);
      }
    }, 80);
  }

  // ---- Auth (Login / Register) ----
  function initAuth() {
    const form = $('#ed-auth-form');
    if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('#ed-auth-err');
      if (errEl) errEl.textContent = '';
      const mode = form.dataset.mode || 'login';
      const rawNext = form.dataset.next || '/play';
      const next = (rawNext.startsWith('/') && !rawNext.startsWith('//') && !rawNext.includes('\\')) ? rawNext : '/play';
      const fd = new FormData(form);
      const username = String(fd.get('username') || '').trim();
      const password = String(fd.get('password') || '');
      const email = String(fd.get('email') || '').trim();
      const endpoint = mode === 'register' ? '/api/v1/register' : '/api/v1/login';
      const payload = mode === 'register' ? { username, email, password } : { username, password };
      const r = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
      if (!r.ok || !r.data.token) {
        if (errEl) errEl.textContent = r.data.error || r.data.message || 'Authentication failed.';
        return;
      }
      setToken(r.data.token);
      location.href = next;
    });
  }

  // ---- Character Sheet (Gear Arm/Wear + Staff Unapprove + Portrait URL) ----
  function initSheet() {
    const prof = $('.char-profile');
    if (!prof) return;
    const ctl = $('.char-portrait-ctl', prof);
    if (ctl) {
      const box = $('#ed-av-box'), inp = $('#ed-av-in'), msg = $('#ed-av-msg'), port = $('#char-portrait'), fileInp = $('#ed-av-file');
      const handle = ctl.dataset.portraitHandle || '';
      const setMsg = (t) => { if (msg) msg.textContent = t; };
      $('#ed-av-upload')?.addEventListener('click', () => fileInp?.click());
      fileInp?.addEventListener('change', async () => {
        const f = fileInp.files?.[0];
        if (!f) return;
        setMsg('Uploading...');
        try {
          const fd = new FormData();
          fd.append('handle', handle);
          fd.append('file', f);
          const headers = {};
          const t = getToken();
          if (t) headers.Authorization = 'Bearer ' + t;
          const res = await fetch('/api/edgerunners/avatar/upload', { method: 'POST', headers, body: fd });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.ok) return setMsg(data.msg || 'Upload failed.');
          if (port) port.innerHTML = `<img src="${esc(data.avatar)}" alt="${esc(handle)}">`;
          if (inp) inp.value = data.avatar || '';
          if (box) box.hidden = true;
          setMsg('Portrait uploaded.');
        } catch {
          setMsg('Upload failed.');
        } finally {
          fileInp.value = '';
        }
      });
      $('#ed-av-toggle')?.addEventListener('click', () => { if (box) { box.hidden = !box.hidden; if (!box.hidden) inp?.focus(); } });
      $('#ed-av-go')?.addEventListener('click', async () => {
        const avatar = (inp?.value || '').trim();
        setMsg('Saving...');
        const r = await api('/api/edgerunners/avatar', { method: 'POST', body: JSON.stringify({ handle, avatar }) });
        if (!r.ok) return setMsg(r.data.msg || 'Failed.');
        if (port) port.innerHTML = avatar ? `<img src="${esc(avatar)}" alt="${esc(handle)}">` : `<div class="char-portrait-empty"><span>NETWATCH // NO SIGNAL</span><b>@${esc(handle)}</b></div>`;
        if (box) box.hidden = true;
        setMsg('Portrait updated.');
      });
      $('#ed-av-clr')?.addEventListener('click', async () => {
        setMsg('Clearing...');
        const r = await api('/api/edgerunners/avatar', { method: 'POST', body: JSON.stringify({ handle, avatar: '' }) });
        if (!r.ok) return setMsg(r.data.msg || 'Failed.');
        if (port) port.innerHTML = `<div class="char-portrait-empty"><span>NETWATCH // NO SIGNAL</span><b>@${esc(handle)}</b></div>`;
        if (inp) inp.value = '';
        setMsg('Portrait cleared.');
      });
    }
    prof.addEventListener('click', async (e) => {
      const gb = e.target.closest('[data-ed-gear], [data-ed-thing]');
      if (gb) {
        gb.disabled = true; gb.textContent = '...';
        const r = await api('/api/edgerunners/gear', {
          method: 'POST',
          body: JSON.stringify({
            handle: gb.dataset.edHandle,
            thingId: gb.dataset.edThing || undefined,
            index: gb.dataset.edGear != null ? Number(gb.dataset.edGear) : undefined,
            action: gb.dataset.edAct,
          }),
        });
        if (r.ok) location.reload();
        else { gb.disabled = false; gb.textContent = 'ERR'; toast(r.data.msg || 'Action failed'); }
        return;
      }
      const ub = e.target.closest('#ed-unapprove-btn');
      if (ub) {
        const h = ub.dataset.handle || 'character';
        if (!confirm('Unapprove ' + h + ' and return them to chargen?')) return;
        ub.disabled = true; ub.textContent = '...';
        const r = await api('/api/edgerunners/unapprove', {
          method: 'POST',
          body: JSON.stringify({ handle: h }),
        });
        if (r.ok) location.reload();
        else { ub.disabled = false; ub.textContent = 'Unapprove'; toast(r.data.msg || 'Failed'); }
      }
    });
  }

  // ---- Play Screen (UrsaMU WebSocket + Edgerunners MUX 1:1 parity) ----
  function initPlay() {
    const pv = $('#playview');
    if (!pv) return;
    const feed = $('#pl-feed');
    const form = $('#pl-form');
    const inp = $('#pl-in');
    const newPill = $('#pl-latest');
    const modeBtn = $('#pl-mode');
    const acUl = $('#pl-ac');

    const mk = (tag, cls, txt) => {
      const e = document.createElement(tag);
      if (cls) e.className = cls;
      if (txt != null) e.textContent = txt;
      return e;
    };

    const stripAnsi = (s) => String(s || '').replace(/\x1b\[[0-9;]*m/g, '');
    const stripMush = (s) => stripAnsi(s).replace(/%c[a-zA-Z]|%x[a-zA-Z]|<#[0-9a-fA-F]{6}>|%[nrtbR]/g, '').trim();
    const nowHM = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    let chr = {};
    try { chr = JSON.parse(pv.dataset.char || '{}'); } catch {}
    const meHandle = () => chr.handle || pv.dataset.handle || 'Runner';

    const AV_MAP = new Map();
    const avSet = (name, url) => {
      const k = stripMush(name).toLowerCase();
      if (k && url) AV_MAP.set(k, String(url));
    };
    const avGet = (name) => AV_MAP.get(stripMush(name).toLowerCase()) || '';
    if (chr.avatar) avSet(meHandle(), chr.avatar);

    const mkAv = (name) => {
      const av = mk('span', 'er-cav');
      av.setAttribute('aria-hidden', 'true');
      const initials = stripMush(name || '??').replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'ER';
      const url = avGet(name);
      if (/^(\/|https?:\/\/)/i.test(url)) {
        av.classList.add('has-img');
        const im = document.createElement('img');
        im.src = url; im.alt = ''; im.loading = 'lazy';
        im.onerror = () => {
          av.classList.remove('has-img');
          im.remove();
          av.append(mk('span', '', initials));
        };
        av.append(im);
      } else {
        av.append(mk('span', '', initials));
      }
      return av;
    };

    const netSigEl = (n) => {
      const s = mk('span', 'sig s' + Math.max(1, Math.min(4, +n || 4)));
      s.setAttribute('aria-hidden', 'true');
      s.append(mk('i'), mk('i'), mk('i'), mk('i'));
      return s;
    };

    const ROOM = { id: '', name: 'Night City', area: 'Night City', avatar: '', here: [], exits: [] };
    const PL = {
      mode: 'say',
      cur: 'room',
      editChans: false,
      availChans: [],
      ch: [{ k: 'room', label: 'Room', kind: 'room', alias: '', feed: [], unread: 0 }],
      hist: [],
      hi: 0,
      lastPageFrom: '',
      unreadFeed: 0,
      live: false,
      mail: [],
    };

    const FEED_KEY = () => 'er_play_feeds_' + String(meHandle() || 'runner').toLowerCase();
    let feedSaveTimer = 0;
    const flushPlayFeeds = () => {
      clearTimeout(feedSaveTimer);
      try {
        const payload = {
          cur: PL.cur,
          ch: PL.ch.map((c) => ({
            k: c.k,
            label: c.label,
            kind: c.kind,
            alias: c.alias || '',
            feed: Array.isArray(c.feed) ? c.feed.slice(-120) : [],
          })),
        };
        sessionStorage.setItem(FEED_KEY(), JSON.stringify(payload));
      } catch {}
    };
    const savePlayFeeds = () => {
      clearTimeout(feedSaveTimer);
      feedSaveTimer = setTimeout(flushPlayFeeds, 150);
    };
    const restorePlayFeeds = () => {
      try {
        const raw = sessionStorage.getItem(FEED_KEY());
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (!parsed || !Array.isArray(parsed.ch) || !parsed.ch.length) return;
        const restored = parsed.ch
          .filter((c) => c && typeof c.k === 'string' && Array.isArray(c.feed))
          .map((c) => ({
            k: c.k,
            label: String(c.label || c.k),
            kind: c.kind === 'chan' ? 'chan' : 'room',
            alias: String(c.alias || ''),
            feed: c.feed.slice(-120),
            unread: 0,
          }));
        if (!restored.some((c) => c.k === 'room')) {
          restored.unshift({ k: 'room', label: 'Room', kind: 'room', alias: '', feed: [], unread: 0 });
        }
        PL.ch = restored;
        if (typeof parsed.cur === 'string' && PL.ch.some((c) => c.k === parsed.cur)) {
          PL.cur = parsed.cur;
        }
      } catch {}
    };
    addEventListener('pagehide', flushPlayFeeds);
    addEventListener('beforeunload', flushPlayFeeds);

    const erDecorate = (el) => {
      if (!el || el.nodeType !== 1) return el;
      const d = el.dataset;
      const from = d.from || '';
      const plainFrom = stripMush(from);
      const mine = el.classList.contains('mine') || (!!plainFrom && plainFrom.toLowerCase() === meHandle().toLowerCase());
      if (el.matches('.er-say, .er-msg')) {
        el.classList.toggle('mine', mine);
        const nodes = [...el.childNodes];
        el.textContent = '';
        const who = mk('span', 'er-who');
        who.innerHTML = mine ? 'You' : mushToHtml(from);
        if (d.time) who.append(mk('small', '', d.time));
        el.append(mkAv(mine ? meHandle() : from), who);
        const b = mk('div', 'er-b'), bt = mk('div', 'er-bt');
        bt.append(...nodes); b.append(bt); el.append(b);
      } else if (el.matches('.er-pose')) {
        el.classList.toggle('mine', mine);
        const first = el.firstChild;
        if (first && first.nodeType === 3 && from) {
          if (first.textContent.startsWith(from)) {
            first.textContent = first.textContent.slice(from.length);
          } else if (plainFrom && first.textContent.startsWith(plainFrom)) {
            first.textContent = first.textContent.slice(plainFrom.length);
          }
        }
        const pb = mk('div', 'er-pb');
        if (from) {
          const pn = mk('span', 'er-pn');
          pn.innerHTML = mushToHtml(from);
          pb.append(pn);
        }
        pb.append(...el.childNodes);
        el.append(mkAv(mine ? meHandle() : from), pb);
      } else if (el.matches('.er-room')) {
        const isPlayer = el.classList.contains('er-player-card');
        const h = mk('div', 'er-rh');
        h.append(mk('b', '', d.name || 'Somewhere'));
        if (d.area) h.append(mk('span', '', d.area));
        if (isPlayer) {
          const body = mk('div', 'er-pbody');
          body.append(h, ...el.childNodes);
          el.append(body);
        } else {
          el.prepend(h);
        }
        const imgUrl = d.img || '';
        if (/^(\/|https?:\/\/)/i.test(imgUrl)) {
          const fig = mk('figure', 'er-rimg'), im = document.createElement('img');
          im.src = imgUrl; im.alt = d.name || (isPlayer ? 'Runner' : 'Location'); im.loading = 'lazy';
          const badge = isPlayer
            ? 'SCAN // RUNNER'
            : ('CAM ' + String((d.name || '').length % 9 + 1).padStart(2, '0') + ' \u25CF LIVE');
          fig.append(im, mk('span', 'er-cam', badge));
          el.prepend(fig);
          el.classList.add('has-img');
        }
      } else if (el.matches('.er-ooc')) {
        if (from) el.prepend(mk('b', '', from + ' '));
      } else if (el.classList.contains('er-sys')) {
        const body = mk('span', '');
        body.append(...el.childNodes);
        el.append(mk('span', 'er-tag', (d.tag || 'SYS').toUpperCase()), body);
      } else if (el.classList.contains('er-roll')) {
        const r = (d.result || '').toLowerCase();
        if (r === 'success') el.classList.add('ok');
        if (r === 'fail') el.classList.add('fail');
        if (r === 'crit') el.classList.add('crit');
        const body = mk('span', 'd');
        body.append(...el.childNodes);
        const h = mk('span', 'h');
        h.append(
          mk('b', '', d.who || ''),
          document.createTextNode(` // ${d.skill || 'roll'}${d.dv ? ' vs DV ' + d.dv : ''}`)
        );
        el.append(
          mk('span', 't', d.total || '?'),
          h,
          mk('span', 'r', r === 'crit' ? 'CRITICAL' : r === 'fail' ? 'FAILED' : r ? 'SUCCESS' : 'ROLL'),
          body
        );
      } else if (el.classList.contains('er-net-msg')) {
        const isMail = d.kind === 'mail';
        el.classList.add('er-net');
        if (isMail) el.classList.add('is-mail');
        if (mine) el.classList.add('mine');
        const h = mk('div', 'nh');
        h.append(
          mk('span', 'ntag', isMail ? '@MAIL' : '@PAGE'),
          mk('b', 'nname', mine && d.name ? ('YOU > @' + d.name) : (from || 'UNKNOWN')),
          netSigEl(d.sig || 4)
        );
        if (d.time) h.append(mk('small', 'ntime', d.time));
        const body = mk('div', 'nb');
        body.append(...el.childNodes);
        el.append(h);
        if (d.subj) el.append(mk('div', 'nsubj', 'RE // ' + d.subj));
        el.append(body);
        if (!mine && from) {
          const b = mk('button', 'nrep', 'Reply');
          b.type = 'button';
          b.dataset.netreply = from;
          el.append(b);
        }
      }
      return el;
    };

    const isAtBottom = (tol = 48) => !feed || (feed.scrollHeight - feed.scrollTop - feed.clientHeight <= tol);
    const clearUnread = () => {
      PL.unreadFeed = 0;
      if (newPill) newPill.hidden = true;
    };
    const bumpUnread = (n = 1) => {
      PL.unreadFeed += n;
      if (newPill) {
        newPill.innerHTML = `<span>&#9660; NEW SIGNAL</span><b>${PL.unreadFeed}</b>`;
        newPill.hidden = false;
      }
    };
    feed?.addEventListener('scroll', () => { if (isAtBottom()) clearUnread(); });
    newPill?.addEventListener('click', () => {
      if (feed) feed.scrollTop = feed.scrollHeight;
      clearUnread();
    });

    function sanitizeWsHtml(raw) {
      const doc = new DOMParser().parseFromString(String(raw || ''), 'text/html');
      doc.querySelectorAll('script,iframe,object,embed,style,link,meta').forEach((el) => el.remove());
      doc.querySelectorAll('*').forEach((el) => {
        for (const attr of [...el.attributes]) {
          const nm = attr.name.toLowerCase();
          const val = String(attr.value || '').trim().toLowerCase();
          if (nm.startsWith('on') || ((nm === 'href' || nm === 'src' || nm === 'action') && (val.startsWith('javascript:') || val.startsWith('data:text/html')))) {
            el.removeAttribute(attr.name);
          }
        }
      });
      return doc.body.innerHTML;
    }

    const renderFeed = () => {
      if (!feed) return;
      const ch = PL.ch.find((c) => c.k === PL.cur) || PL.ch[0];
      ch.unread = 0;
      feed.innerHTML = '';
      const tpl = document.createElement('template');
      tpl.innerHTML = sanitizeWsHtml(ch.feed.join(''));
      [...tpl.content.children].forEach(erDecorate);
      feed.append(tpl.content);
      feed.scrollTop = feed.scrollHeight;
      clearUnread();
      const c1 = $('#pl-c1'), c2 = $('#pl-c2');
      if (c1) c1.textContent = ch.kind === 'room' ? 'Room' : 'Channel';
      if (c2) c2.textContent = ch.kind === 'room' ? (ROOM.name + (ROOM.id ? `(#${ROOM.id})` : '')) : ch.label;
      renderChans();
      savePlayFeeds();
    };

    const plPush = (k, html) => {
      let ch = PL.ch.find((c) => c.k.toLowerCase() === String(k).toLowerCase());
      if (!ch) ch = PL.ch[0];
      ch.feed.push(html);
      if (ch.feed.length > 300) ch.feed.shift();
      savePlayFeeds();
      if (feed && PL.cur.toLowerCase() === ch.k.toLowerCase()) {
        const atBot = isAtBottom();
        const tpl = document.createElement('template');
        tpl.innerHTML = sanitizeWsHtml(html);
        [...tpl.content.children].forEach(erDecorate);
        feed.append(tpl.content);
        if (atBot) {
          feed.scrollTop = feed.scrollHeight;
          clearUnread();
        } else {
          bumpUnread(1);
        }
      } else if (ch.k !== PL.cur) {
        ch.unread = (ch.unread || 0) + 1;
        renderChans();
      }
    };

    const renderMeCard = () => {
      const box = $('#pl-me');
      if (!box) return;
      const me = meHandle();
      const ini = me.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'ER';
      const avHtml = /^(\/|https?:\/\/)/i.test(chr.avatar || '')
        ? `<img src="${esc(chr.avatar)}" alt="${esc(me)}">`
        : esc(ini);
      const g = (lbl, max, cur, cls) => {
        const pct = Math.max(0, Math.min(100, Math.round((cur / Math.max(1, max)) * 100)));
        return `<div class="pl-g ${cls}"><span>${lbl}</span><span class="bar"><i data-pct="${pct}"></i></span><span class="v">${max}${cur !== max ? `<em>(${cur})</em>` : ''}</span></div>`;
      };
      const maxHp = chr.max_hp ?? 40;
      const curHp = chr.hp ?? maxHp;
      const maxEmp = chr.max_emp ?? chr.emp ?? 6;
      const curEmp = chr.emp ?? maxEmp;
      box.innerHTML = `<div><div class="top"><span class="av" aria-hidden="true">${avHtml}</span><span><span class="nm">${esc(me)}</span><span class="rl">${esc(chr.role || 'Edgerunner')} // ${esc(chr.ability || 'Interface')} ${chr.rank || 0}</span></span></div>${g('HP', maxHp, curHp, 'pl-g-hp')}${g('EMP', maxEmp, curEmp, 'pl-g-emp')}<div class="eb"><span>Eddies</span><b>${Number(chr.eb || 0).toLocaleString('en-US')} eb</b></div><a class="sh" href="${esc(pv.dataset.sheetUrl || '/characters')}">Full sheet &rsaquo;</a></div>`;
      box.querySelectorAll('.pl-g .bar i[data-pct]').forEach((el) => { el.style.width = el.dataset.pct + '%'; });
    };

    const renderMailCard = () => {
      const mc = $('#pl-mc');
      if (!mc) return;
      const unread = PL.mail.filter((m) => !m.read).length;
      const lm = PL.mail[0];
      mc.innerHTML = `<div><h2 class="pl-h">Messages</h2><a href="/messages"><span>Mail</span><b class="${unread ? '' : 'z'}" id="pl-mail-cnt">${unread}</b></a>${lm ? `<p class="last" title="${esc(lm.subject || '')}"><b>${esc(lm.from || 'System')}:</b> ${esc(lm.subject || '(no subject)')}</p>` : ''}</div>`;
      const nb = $('#nav-mail-badge');
      if (nb) { nb.textContent = String(unread); nb.hidden = unread === 0; }
    };

    const renderChans = () => {
      const ul = $('#pl-chans');
      if (!ul) return;
      const edBtn = $('#pl-ched');
      if (edBtn) edBtn.setAttribute('aria-expanded', String(!!PL.editChans));
      if (PL.editChans) {
        const joinedMap = new Map(PL.ch.filter((c) => c.kind === 'chan').map((c) => [c.label.toLowerCase(), c]));
        const names = [...new Set([...PL.availChans, ...PL.ch.filter((c) => c.kind === 'chan').map((c) => c.label)])].sort();
        if (!names.length) {
          ul.innerHTML = '<li><p class="pl-pnote">No channels available yet.</p></li>';
          return;
        }
        ul.innerHTML = names.map((nm) => {
          const j = joinedMap.get(nm.toLowerCase());
          const alias = j ? j.alias : nm.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 8) || 'ch';
          return `<li><label class="pl-pick"><input type="checkbox" data-ch-tog="${esc(nm)}" data-ch-alias="${esc(alias)}"${j ? ' checked' : ''}><span>${esc(nm)}</span><small>${esc(alias)}</small></label></li>`;
        }).join('') + '<li><p class="pl-pnote">Toggle channels to join or leave.</p></li>';
        return;
      }
      ul.innerHTML = PL.ch.map((c) => `<li><button type="button" class="pl-ch" data-ch="${esc(c.k)}" aria-current="${PL.cur === c.k}"><span class="k">${esc(c.kind)}</span><span class="n">${esc(c.label)}</span>${c.unread ? `<span class="u">${c.unread}</span>` : ''}</button></li>`).join('');
    };

    const renderLocCard = () => {
      const loc = $('#pl-loc');
      if (!loc) return;
      const rLabel = (ROOM.name || 'Night City') + (ROOM.id ? `(#${ROOM.id})` : '');
      loc.innerHTML = `<div><span class="dist">${esc(ROOM.area || 'Night City')}</span><span class="rn" id="pl-room-name">${esc(rLabel)}</span><div class="row"><span class="pl-pill">AR</span><span class="pl-pill link${PL.live ? ' live' : ''}" id="pl-ws-state">${PL.live ? 'LIVE' : 'OFFLINE'}</span></div><span class="clk" id="pl-clk"></span></div>`;
      const clk = $('#pl-clk');
      if (clk) clk.textContent = 'NC TIME ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    };

    const renderRightRail = () => {
      renderLocCard();
      const hereEl = $('#pl-here');
      if (hereEl) {
        const meLc = meHandle().toLowerCase();
        hereEl.innerHTML = ROOM.here.length
          ? ROOM.here.map((p) => {
              const isMe = p.name.toLowerCase() === meLc;
              const av = /^(\/|https?:\/\/)/i.test(p.avatar || '') ? `<img class="av" src="${esc(p.avatar)}" alt="">` : '';
              const labelHtml = p.moniker ? mushToHtml(p.moniker) : esc(p.name);
              const dbrefHtml = p.dbref ? `<span class="pl-dbref">(${esc(p.dbref)})</span>` : '';
              return `<li><button type="button" class="pl-pp${isMe ? ' me' : ''}" data-pl-cmd="look ${esc(p.name)}"><b>${av}<span class="pl-pname">${labelHtml}${dbrefHtml}</span></b><em>${esc(p.idle || '0s')}</em></button></li>`;
            }).join('')
          : '<li><span class="pl-pnote">Nobody else here.</span></li>';
      }
      const exEl = $('#pl-exits');
      if (exEl) {
        exEl.innerHTML = ROOM.exits.length
          ? ROOM.exits.map((ex) => `<button type="button" data-pl-cmd="${esc(ex.alias || ex.name)}">${esc(ex.name)}</button>`).join('')
          : '<span class="pl-pnote">No obvious exits.</span>';
      }
    };

    renderMeCard();
    renderChans();
    renderRightRail();
    setInterval(() => {
      const clk = $('#pl-clk');
      if (clk) clk.textContent = 'NC TIME ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    }, 1000);

    async function syncChannels() {
      const [rCh, rMe] = await Promise.all([
        api('/api/v1/channels'),
        api('/api/edgerunners/me'),
      ]);
      const list = Array.isArray(rCh.data) ? rCh.data : (Array.isArray(rCh.data?.channels) ? rCh.data.channels : []);
      const joined = Array.isArray(rMe.data?.user?.channels) ? rMe.data.user.channels : null;
      const isStaff = Boolean(rMe.data?.user?.isStaff);
      if (rMe.data?.user?.id) PL.myId = String(rMe.data.user.id);

      const visibleAvail = list.filter((c) => {
        const lock = String(c.lock || '').toLowerCase();
        if (lock.includes('admin') && !isStaff) return false;
        return true;
      });
      PL.availChans = visibleAvail.map((c) => String(c.name || c.id || '')).filter(Boolean);

      const oldByKey = new Map(PL.ch.map((c) => [c.k.toLowerCase(), c]));
      const roomTab = oldByKey.get('room') || PL.ch[0];
      const next = [roomTab];

      const metaByName = new Map(
        visibleAvail.map((c) => [String(c.name || '').toLowerCase(), c]),
      );

      if (joined) {
        for (const jc of joined) {
          if (jc.active === false) continue;
          const name = String(jc.channel || jc.name || '');
          if (!name) continue;
          const meta = metaByName.get(name.toLowerCase());
          const alias = String(jc.alias || meta?.alias || name.toLowerCase().slice(0, 8));
          const header = String(meta?.header || `[${name.toUpperCase()}]`);
          const k = 'chan:' + name;
          const prev = oldByKey.get(k.toLowerCase());
          next.push({
            k,
            label: name,
            kind: 'chan',
            alias,
            header,
            feed: prev ? prev.feed : [],
            unread: prev ? prev.unread : 0,
          });
        }
      } else {
        for (const c of visibleAvail) {
          const name = String(c.name || '');
          if (!name) continue;
          const alias = String(c.alias || name.toLowerCase().slice(0, 8));
          const header = String(c.header || `[${name.toUpperCase()}]`);
          const k = 'chan:' + name;
          const prev = oldByKey.get(k.toLowerCase());
          next.push({
            k,
            label: name,
            kind: 'chan',
            alias,
            header,
            feed: prev ? prev.feed : [],
            unread: prev ? prev.unread : 0,
          });
        }
      }

      PL.ch = next;
      if (PL.cur !== 'room' && !PL.ch.some((c) => c.k.toLowerCase() === PL.cur.toLowerCase())) {
        PL.cur = 'room';
        renderFeed();
      } else {
        renderChans();
      }
    }

    async function syncRoom() {
      const r = await api('/api/edgerunners/room');
      if (!r.ok || !r.data.ok) return;
      const rm = r.data.room || {};
      ROOM.id = String(rm.id || '');
      ROOM.name = String(rm.name || 'Night City');
      ROOM.area = String(rm.area || 'Night City');
      ROOM.avatar = String(rm.avatar || '');
      ROOM.description = String(rm.description || '');
      ROOM.here = Array.isArray(r.data.people) ? r.data.people : [];
      ROOM.exits = Array.isArray(r.data.exits) ? r.data.exits : [];
      ROOM.here.forEach((p) => {
        if (p.avatar) {
          avSet(p.name, p.avatar);
          if (p.moniker) avSet(p.moniker, p.avatar);
        }
      });
      if (r.data.avatars && typeof r.data.avatars === 'object') {
        Object.entries(r.data.avatars).forEach(([nm, av]) => {
          if (nm && av) avSet(nm, av);
        });
      }
      if (r.data.char) {
        Object.assign(chr, r.data.char);
        if (chr.avatar) avSet(meHandle(), chr.avatar);
        renderMeCard();
      }
      const roomTab = PL.ch.find((c) => c.k === 'room');
      if (roomTab) roomTab.label = ROOM.name || 'Room';
      if (PL.cur === 'room') {
        const c2 = $('#pl-c2');
        if (c2) c2.textContent = ROOM.name + (ROOM.id ? `(#${ROOM.id})` : '');
      }
      renderChans();
      renderRightRail();
    }

    async function syncMail() {
      const r = await api('/api/v1/mail');
      PL.mail = Array.isArray(r.data) ? r.data : [];
      renderMailCard();
    }

    syncRoom();
    syncChannels();
    syncMail();

    const parseRollHtml = (clean, lines) => {
      // 1. Weapon / Brawl damage: Name :: Label damage Nd6 (r1, r2) = Total [CRITICAL INJURY! +5 HP]
      const dmgM = /^(.+?)\s*::\s*(.+?)\s+damage\s+(\d+d6)\s*\(([^)]+)\)\s*=\s*(-?\d+)(.*)$/i.exec(clean);
      if (dmgM) {
        const [, who, label, dice, rolls, total, tail] = dmgM;
        const crit = /CRITICAL INJURY/i.test(tail);
        const how = `${dice} (${rolls})${crit ? '. Critical Injury, plus 5 straight to HP.' : ''}`;
        return `<div class="er-roll" data-who="${esc(who.trim())}" data-skill="${esc(label.trim())} damage" data-total="${esc(total)}"${crit ? ' data-result="crit"' : ''}>${esc(how)}</div>`;
      }

      // 2. Skill / Stat check: Name :: STAT(v) [+ Skill(v)] ... = Total [vs DV15 ->|→ [::] SUCCESS|FAILURE]
      const skM = /^(.+?)\s*::\s*(.+?)\s+=\s+(-?\d+)(?:\s+vs\s+DV\s*(\d+)\s*(?:->|\u2192)\s*(?:::\s*)?(SUCCESS|FAILURE))?\s*$/i.exec(clean);
      if (skM) {
        const [, who, expr, total, dv, outcome] = skM;
        const isCrit = /\[CRIT!\]/i.test(expr);
        const isFail = /\[FUMBLE!\]/i.test(expr);
        const cleanExpr = expr.replace(/\s*\[(CRIT|FUMBLE)!\]/gi, '').trim();
        const partTokens = cleanExpr.split(/\s*\+\s*/);
        let skillName = '';
        for (const tok of partTokens) {
          const m = /^([^(]+)\((-?\d+)\)$/.exec(tok.trim());
          if (m && m[1].trim() !== '1d10') {
            skillName = m[1].trim();
          }
        }
        const res = outcome
          ? (outcome.toUpperCase() === 'SUCCESS' ? 'success' : 'fail')
          : isCrit
          ? 'crit'
          : isFail
          ? 'fail'
          : '';
        return `<div class="er-roll" data-who="${esc(who.trim())}" data-skill="${esc(skillName || 'Check')}"${dv ? ` data-dv="${esc(dv)}"` : ''}${res ? ` data-result="${res}"` : ''} data-total="${esc(total)}">${esc(cleanExpr)}</div>`;
      }

      // 3. Plain dice roll: Name rolls 1d10 -> ... = Total | Name rolls 3d6 -> [4, 2, 6] = 12
      const plM = /^(.+?)\s+rolls\s+(\S+)\s*->\s*(.+?)\s*=\s*(-?\d+)\s*$/i.exec(clean);
      if (plM) {
        const [, who, label, howRaw, total] = plM;
        const isCrit = /\(crit!\)/i.test(howRaw) ||
          (/^\d*d6/i.test(label) && (howRaw.match(/\b6\b/g) || []).length > 1);
        const isFumble = /\(fumble!\)/i.test(howRaw);
        const res = isCrit ? 'crit' : isFumble ? 'fail' : '';
        const how = `${label} (${howRaw.replace(/^\[|\]$/g, '').replace(/\s*\((?:crit|fumble)!\)/gi, '')})`;
        return `<div class="er-roll" data-who="${esc(who.trim())}" data-skill="${esc(label)}"${res ? ` data-result="${res}"` : ''} data-total="${esc(total)}">${esc(how)}</div>`;
      }

      // 4. Initiative (single-line updates or COMBAT INITIATED block)
      const initUpd = /^Initiative updated to\s+(-?\d+)\.?$/i.exec(clean);
      if (initUpd) {
        return `<div class="er-roll" data-who="${esc(meHandle())}" data-skill="Initiative" data-total="${esc(initUpd[1])}">Initiative updated</div>`;
      }
      const initJoin = /^(.+?)\s+joins combat\s*--\s*initiative\s+(-?\d+)\.?$/i.exec(clean);
      if (initJoin) {
        return `<div class="er-roll" data-who="${esc(initJoin[1].trim())}" data-skill="Initiative" data-total="${esc(initJoin[2])}">Joined combat queue</div>`;
      }
      if (/COMBAT INITIATED/i.test(clean)) {
        const whoM = /COMBATANT\s+(.+)/i.exec(clean);
        const valM = /INITIATIVE\s+(-?\d+)\s*(?:\(([^)]+)\))?/i.exec(clean);
        if (whoM && valM) {
          return `<div class="er-roll" data-who="${esc(whoM[1].trim())}" data-skill="Initiative" data-total="${esc(valM[1])}">${esc(valM[2] || 'Combat initiated')}</div>`;
        }
      }

      // 5. Death Save block
      if (/DEATH SAVE/i.test(clean)) {
        const whoM = /MEAT\s+(.+)/i.exec(clean);
        const rollM = /ROLL\s+(-?\d+)/i.exec(clean);
        const thrM = /THRESHOLD\s+(-?\d+)/i.exec(clean);
        const survived = /SURVIVED!/i.test(clean);
        if (whoM && rollM) {
          const need = thrM ? thrM[1] : '?';
          const how = `1d10 (${rollM[1]}), needs <= ${need}. ${survived ? 'You live another turn.' : 'You flatline.'}`;
          return `<div class="er-roll" data-who="${esc(whoM[1].trim())}" data-skill="Death save" data-total="${esc(rollM[1])}" data-result="${survived ? 'success' : 'fail'}">${esc(how)}</div>`;
        }
      }

      // 6. Attack / Called Shot block
      const atkHdr = /ATTACK\s+(.+?)\s*(?:->|\u2192)\s*(.+?)(?:\s+\[|$)/im.exec(clean);
      if (atkHdr) {
        const d10M = /\bD10\s+(-?\d+)/i.exec(clean);
        const totM = /\bTOTAL\s+(-?\d+)/i.exec(clean);
        const defM = /\bDEF\s+(-?\d+)/i.exec(clean);
        const netM = /\bNET\s+(-?\d+)/i.exec(clean);
        const rawM = /\bRAW\s+(-?\d+)/i.exec(clean);
        const hit = /\bHIT!/i.test(clean);
        const crit = /\[CRIT!\]/i.test(clean);
        const res = hit ? (crit ? 'crit' : 'success') : 'fail';
        if (totM) {
          const bits = [];
          if (d10M) bits.push(`1d10 (${d10M[1]})`);
          if (rawM && netM) bits.push(`DMG ${rawM[1]} (NET ${netM[1]})`);
          else if (!hit) bits.push('Missed');
          return `<div class="er-roll" data-who="${esc(atkHdr[1].trim())}" data-skill="Attack -> ${esc(atkHdr[2].trim())}"${defM ? ` data-dv="${esc(defM[1])}"` : ''} data-total="${esc(totM[1])}" data-result="${res}">${esc(bits.join(' · ') || 'Attack roll')}</div>`;
        }
      }

      // 7. Facedown block
      const fdHdr = /FACEDOWN\s+(.+?)\s+vs\s+(.+)/im.exec(clean);
      if (fdHdr && lines.length > 2) {
        const winM = /Result:\s*(.+?)\s+wins the facedown!/i.exec(clean);
        const tie = /Result:\s*TIE/i.test(clean);
        const totals = [...clean.matchAll(/=\s*(-?\d+)/g)].map((m) => m[1]);
        const res = tie ? '' : winM && winM[1].trim().toLowerCase() === fdHdr[1].trim().toLowerCase() ? 'success' : 'fail';
        return `<div class="er-roll" data-who="${esc(fdHdr[1].trim())}" data-skill="Facedown vs ${esc(fdHdr[2].trim())}" data-total="${esc(totals[0] || '?')}"${res ? ` data-result="${res}"` : ''}>${esc(tie ? 'Facedown tied' : winM ? `${winM[1].trim()} wins the facedown` : 'Facedown')}</div>`;
      }

      return null;
    };

    const formatGameMessage = (rawMsg) => {
      const text = String(rawMsg || '').replace(/\r\n/g, '\n').trim();
      if (!text) return;
      if (/^<div\s+class="[^"]*\ber-roll\b/i.test(text)) {
        plPush(PL.cur, text);
        return;
      }
      const clean = stripAnsi(text).trim();
      if (!clean) return;
      const now = nowHM();

      // Structured room look output (UrsaMU "=====\n==== [ Room Name ] ====\n=====" or plain "Room Name(#id)")
      const lines = clean.split('\n');
      const rollHtml = parseRollHtml(clean, lines);
      if (rollHtml) {
        plPush(PL.cur, rollHtml);
        return;
      }
      let hdrIdx = 0;
      while (hdrIdx < lines.length && /^[=\-─═\s]*$/.test(lines[hdrIdx])) hdrIdx++;
      const firstLine = (lines[hdrIdx] || '').trim();
      const firstBare = firstLine.replace(/^[/=\-─═[\]\s]+|[/=\-─═[\]\s]+$/g, '').trim();
      const roomNameLc = (ROOM.name || '').toLowerCase();
      const firstLc = firstBare.toLowerCase();
      const roomNameMatch = !!roomNameLc && (
        firstLc === roomNameLc ||
        firstLc.startsWith(roomNameLc + '(#') ||
        firstLc.startsWith(roomNameLc + ' (#')
      );
      if (roomNameMatch && lines.length >= hdrIdx + 2) {
        let startIdx = hdrIdx + 1;
        while (startIdx < lines.length && /^[=\-─═\s]*$/.test(lines[startIdx])) startIdx++;
        const descParas = [];
        let curPara = [];
        for (let i = startIdx; i < lines.length; i++) {
          const ln = lines[i].trim();
          if (/^[-─]{6,}$/.test(ln) || /^={6,}$/.test(ln) || /^--\[\s*[A-Z &]+\s*\]-+/.test(ln) || /^\/\/=+\/\/$/.test(ln)) break;
          const bare = ln.replace(/^[=\-─═\s]+|[=\-─═\s]+$/g, '').trim();
          if (/^(Occupants|Contents|Players|Characters|Objects|Obvious Exits|Exits|Views Available):?$/i.test(bare) ||
              /^(Occupants|Contents|Players|Characters|Objects|Obvious Exits|Exits):/i.test(ln)) {
            break;
          }
          if (!bare) {
            if (curPara.length) { descParas.push(curPara.join(' ')); curPara = []; }
            continue;
          }
          curPara.push(ln);
        }
        if (curPara.length) descParas.push(curPara.join(' '));
        const descHtml = descParas.length
          ? descParas.map((p) => `<p>${esc(p)}</p>`).join('')
          : (ROOM.description ? `<p>${esc(ROOM.description)}</p>` : '');
        const imgAttr = /^(\/|https?:\/\/)/i.test(ROOM.avatar) ? ` data-img="${esc(ROOM.avatar)}"` : '';
        const exHtml = ROOM.exits.length
          ? `<div class="er-exits">${ROOM.exits.map((ex) => `<button type="button" data-pl-cmd="${esc(ex.alias || ex.name)}">${esc(ex.name)}</button>`).join('')}</div>`
          : '';
        plPush('room', `<div class="er-room" data-name="${esc(ROOM.name + (ROOM.id ? '(#' + ROOM.id + ')' : ''))}" data-area="${esc(ROOM.area || 'Night City')}"${imgAttr}>${descHtml}${exHtml}</div>`);
        return;
      }

      // Channel broadcast: [ChanName] Sender says, "..." or [ChanName] Sender ...
      const chM = /^\[([^\]]+)\]\s+([\s\S]+)$/.exec(clean);
      if (chM) {
        const chTag = chM[1].trim();
        const body = chM[2].trim();
        const existing = PL.ch.find((c) =>
          c.kind === 'chan' && (
            c.label.toLowerCase() === chTag.toLowerCase() ||
            String(c.header || '').replace(/^\[|\]$/g, '').toLowerCase() === chTag.toLowerCase()
          )
        );
        const chName = existing ? existing.label : chTag;
        const k = existing ? existing.k : ('chan:' + chName);
        if (!existing) {
          PL.ch.push({ k, label: chName, kind: 'chan', alias: chName.toLowerCase().slice(0, 8), feed: [], unread: 0 });
          renderChans();
        }
        const sayC = /^([^:\n]+?)\s+says,?\s*["\u201c]([\s\S]*)["\u201d]$/i.exec(body);
        if (sayC) {
          const who = sayC[1].trim();
          plPush(k, `<div class="er-say${stripMush(who).toLowerCase() === meHandle().toLowerCase() ? ' mine' : ''}" data-from="${esc(who)}" data-time="${now}">${esc(sayC[2])}</div>`);
        } else {
          const sp = body.indexOf(' ');
          const who = sp > 0 ? body.slice(0, sp) : chName;
          plPush(k, `<div class="er-pose${stripMush(who).toLowerCase() === meHandle().toLowerCase() ? ' mine' : ''}" data-from="${esc(who)}">${esc(body)}</div>`);
        }
        return;
      }

      // Say (self & others)
      const mySay = /^You say,?\s*["\u201c]([\s\S]*)["\u201d]$/i.exec(clean);
      if (mySay) {
        plPush('room', `<div class="er-say mine" data-from="${esc(meHandle())}" data-time="${now}">${esc(mySay[1])}</div>`);
        return;
      }
      const otherSay = /^([^<:\n]+?)\s+says,?\s*["\u201c]([\s\S]*)["\u201d]$/i.exec(clean);
      if (otherSay) {
        plPush('room', `<div class="er-say" data-from="${esc(otherSay[1].trim())}" data-time="${now}">${esc(otherSay[2])}</div>`);
        return;
      }

      // Page (incoming & outgoing — UrsaMU: "Name pages you: msg" / "You paged Name with: msg")
      const pgIn = /^(?:To\s+[^,]+,\s+)?([^:\n]+?)\s+pages(?:\s+you)?(?::|,)\s*["\u201c]?([\s\S]*?)["\u201d]?$/i.exec(clean);
      if (pgIn) {
        const from = pgIn[1].trim();
        PL.lastPageFrom = from.replace(/\s*\([^)]*\)\s*$/, '').trim() || from;
        toast(`@PAGE from ${from}`);
        plPush(PL.cur, `<div class="er-net-msg" data-from="${esc(from)}" data-sig="4" data-time="${now}">${esc(pgIn[2])}</div>`);
        return;
      }
      const pgOut = /^You (?:paged|page)\s+(.+?)\s+(?:with:\s*|with\s+['\u2018"]|:\s*["\u201c]?)([\s\S]*?)['\u2019"\u201d]?$/i.exec(clean);
      if (pgOut) {
        plPush(PL.cur, `<div class="er-net-msg mine" data-from="${esc(meHandle())}" data-name="${esc(pgOut[1].trim())}" data-sig="4" data-time="${now}">${esc(pgOut[2])}</div>`);
        return;
      }

      // OOC
      const oocM = /^<OOC>\s+(\S+)\s+([\s\S]+)$/i.exec(clean);
      if (oocM) {
        plPush('room', `<div class="er-ooc" data-from="${esc(oocM[1])}">${esc(oocM[2])}</div>`);
        return;
      }

      // Pose (matches your handle or someone in the room)
      if (lines.length === 1) {
        const me = meHandle();
        const whoHere = [me, ...ROOM.here.map((p) => p.name)].filter(Boolean);
        for (const nm of whoHere) {
          if (clean.startsWith(nm + ' ') || clean.startsWith(nm + "'s ")) {
            const mine = nm.toLowerCase() === me.toLowerCase();
            plPush('room', `<div class="er-pose${mine ? ' mine' : ''}" data-from="${esc(nm)}">${esc(clean)}</div>`);
            return;
          }
        }
      }

      // Multi-line formatted output (+sheet, who, etc.) vs single-line system notice
      if (lines.length > 2) {
        plPush(PL.cur, `<div class="er-line" style="white-space:pre-wrap">${ansiToHtml(text)}</div>`);
      } else {
        plPush(PL.cur, `<div class="er-sys" data-tag="SYS">${ansiToHtml(text)}</div>`);
      }
    };

    const wsPort = Number(pv.dataset.wsPort || 4202);
    const wsUrl = location.protocol === 'https:'
      ? `wss://${location.host}/ws`
      : `ws://${location.hostname}:${wsPort}/`;
    let sock = null;
    let reconnectTimer = 0;
    let reconnectAttempts = 0;
    let reconnecting = false;
    let hasConnectedOnce = false;
    let unloading = false;
    addEventListener('pagehide', () => { unloading = true; clearTimeout(reconnectTimer); });
    const renderPlayerLook = (p) => {
      const desc = (p.description || '').trim();
      const paras = desc
        ? desc.split(/\n{2,}/).map((para) => `<p>${esc(para.trim())}</p>`).join('')
        : '<p>You see nothing special.</p>';
      const rows = [];
      if (Array.isArray(p.worn) && p.worn.length) {
        rows.push(`<div class="er-inv-row"><b>Worn</b><span>${p.worn.map(esc).join(', ')}</span></div>`);
      }
      if (Array.isArray(p.equipped) && p.equipped.length) {
        rows.push(`<div class="er-inv-row"><b>Equipped</b><span>${p.equipped.map(esc).join(', ')}</span></div>`);
      }
      if (Array.isArray(p.carried) && p.carried.length) {
        rows.push(`<div class="er-inv-row"><b>Carried</b><span>${p.carried.map(esc).join(', ')}</span></div>`);
      }
      const invHtml = rows.length ? `<div class="er-inv-list">${rows.join('')}</div>` : '';
      const imgAttr = /^(\/|https?:\/\/)/i.test(p.avatar || '') ? ` data-img="${esc(p.avatar)}"` : '';
      plPush('room', `<div class="er-room er-player-card" data-name="${esc(p.name)}" data-area="${esc(p.role || 'Edgerunner')}"${imgAttr}>${paras}${invHtml}</div>`);
    };

    const renderInlineSheet = (uData) => {
      const cpr = uData?.cpr || {};
      const stats = cpr.stats || {};
      const getStat = (k) => Number(stats[k] ?? stats[k.toUpperCase()] ?? 0);
      const baseEmp = Number(stats.empBase ?? stats.EMP ?? stats.emp ?? getStat('emp'));
      const hl = cpr.humanityLoss != null ? Number(cpr.humanityLoss) : (cpr.hl != null ? Number(cpr.hl) : null);
      const humMax = Number(cpr.humanity?.max ?? Math.max(10, baseEmp * 10));
      const humCur = hl != null
        ? Math.max(0, humMax - hl)
        : Number(cpr.humanity?.current ?? cpr.hum ?? humMax);
      const curEmp = Number.isFinite(Number(stats.emp)) && hl == null
        ? Number(stats.emp)
        : Math.floor(Math.max(0, humCur) / 10);
      const hpObj = (cpr.hp && typeof cpr.hp === 'object') ? cpr.hp : null;
      const maxHp = Math.max(1, Number(hpObj?.max ?? cpr.maxHp ?? cpr.max_hp ?? 40));
      const curHp = Math.max(0, Number(hpObj?.current ?? (typeof cpr.hp === 'number' ? cpr.hp : maxHp)));
      const luckMax = getStat('luck');
      const luckCur = Number(cpr.luckPool?.current ?? cpr.luck ?? luckMax);
      const bodyVal = getStat('body');
      const eb = Number(cpr.eb ?? cpr.eddies ?? 0);
      const role = String(cpr.role || chr.role || 'Edgerunner');
      const ability = String(cpr.roleAbility || cpr.role_ability || chr.ability || 'Interface');
      const rank = Number(cpr.roleRank ?? cpr.role_rank ?? chr.rank ?? 0);
      const armor = cpr.armor || {};
      const spHead = Number(armor.head ?? 0);
      const spBody = Number(armor.body ?? 0);

      const statKeys = ['int', 'ref', 'dex', 'tech', 'cool', 'will', 'luck', 'move', 'body', 'emp'];
      const statCells = statKeys.map((k) => {
        const v = k === 'emp' ? curEmp : getStat(k);
        return `<div class="er-sh-st"><span>${k.toUpperCase()}</span><b>${esc(v)}</b></div>`;
      }).join('');

      const eqGear = (Array.isArray(cpr.gear) ? cpr.gear : [])
        .filter((g) => g && g.equipped && g.name)
        .map((g) => esc(g.name));

      const activeSkills = Object.entries(cpr.skills || {})
        .map(([k, v]) => ({
          name: k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
          rank: Number(v || 0),
        }))
        .filter((s) => s.rank > 0)
        .sort((a, b) => b.rank - a.rank || a.name.localeCompare(b.name));

      const skillsHtml = activeSkills.length
        ? `<div class="er-sh-label">Active Skills</div><div class="er-sh-skills">${activeSkills.map((s) => `<div class="er-sh-st"><span>${esc(s.name)}</span><b>${esc(s.rank)}</b></div>`).join('')}</div>`
        : '';

      const sheetHref = `/characters/${encodeURIComponent(uData?.name || meHandle())}`;
      const wounded = curHp <= Math.floor(maxHp / 2) ? ' (WOUNDED)' : '';
      const html = `
        <div class="er-room er-sheet-card" data-name="${esc(uData?.name || meHandle())}" data-area="${esc(`${role} // ${ability} ${rank}`)}">
          <div class="er-sh-vitals">
            <div class="er-sh-v"><span>HP</span><b>${curHp}/${maxHp}${wounded}</b></div>
            <div class="er-sh-v"><span>HUM</span><b>${humCur}/${humMax} (EMP ${curEmp})</b></div>
            <div class="er-sh-v"><span>LUCK</span><b>${luckCur}/${luckMax}</b></div>
            <div class="er-sh-v"><span>SP</span><b>H:${spHead} / B:${spBody}</b></div>
            <div class="er-sh-v"><span>DEATH</span><b>&lt; ${bodyVal}</b></div>
            <div class="er-sh-v"><span>EDDIES</span><b>${eb} eb</b></div>
          </div>
          <div class="er-sh-stats">${statCells}</div>
          ${skillsHtml}
          ${eqGear.length ? `<div class="er-inv-list"><div class="er-inv-row"><b>Equipped</b><span>${eqGear.join(', ')}</span></div></div>` : ''}
          <div class="er-sh-foot"><a class="er-sh-link" href="${sheetHref}">Open Full +sheet &rarr;</a></div>
        </div>
      `;
      plPush(PL.cur, html);
    };

    const sendCmd = (cmd) => {
      const trimmed = String(cmd || '').trim();
      if (/^\+sheet$/i.test(trimmed)) {
        api('/api/edgerunners/me').then((r) => {
          if (r.ok && r.data?.user) {
            renderInlineSheet(r.data.user);
          } else {
            toast('Could not load +sheet.');
          }
        });
        return;
      }
      const lookM = /^(?:l|look)\s+([^=]+)$/i.exec(trimmed);
      if (lookM && !lookM[1].includes('/')) {
        api('/api/edgerunners/look?target=' + encodeURIComponent(lookM[1].trim())).then((r) => {
          if (r.ok && r.data?.found && r.data.player) {
            renderPlayerLook(r.data.player);
          } else if (sock && sock.readyState === 1) {
            sock.send(JSON.stringify({ msg: cmd }));
            setTimeout(syncRoom, 350);
          } else {
            toast('WebSocket offline — reconnecting...');
            if (!sock || sock.readyState > 1) connectWs();
          }
        });
        return;
      }
      if (sock && sock.readyState === 1) {
        sock.send(JSON.stringify({ msg: cmd }));
        setTimeout(syncRoom, 350);
      } else {
        toast('WebSocket offline — reconnecting...');
        if (!sock || sock.readyState > 1) connectWs();
      }
    };

    const connectWs = () => {
      if (unloading) return;
      if (sock && (sock.readyState === 0 || sock.readyState === 1)) return;
      clearTimeout(reconnectTimer);
      const ws = new WebSocket(wsUrl);
      sock = ws;

      ws.onopen = () => {
        if (sock !== ws) return;
        const wasFirst = !hasConnectedOnce;
        hasConnectedOnce = true;
        reconnectAttempts = 0;
        reconnecting = false;
        PL.live = true;
        renderLocCard();
        const tok = getToken();
        if (tok) ws.send(JSON.stringify({ type: 'auth', token: tok }));
        plPush('room', `<div class="er-sys ok" data-tag="UPLINK">NEURAL LINK ONLINE // @${esc(meHandle())} · NIGHT CITY GRID</div>`);
        setTimeout(() => {
          if (sock === ws && ws.readyState === 1) {
            syncRoom().then(() => {
              if (wasFirst && sock === ws && ws.readyState === 1) {
                ws.send(JSON.stringify({ msg: 'look' }));
              }
            });
          }
        }, 250);
      };

      ws.onmessage = (ev) => {
        if (sock !== ws) return;
        let msg = ev.data;
        try {
          const j = JSON.parse(ev.data);
          const ui = j?.data?.ui;
          if (ui && ui.type === 'chat') {
            const from = String(ui.name || 'Someone');
            const text = String(ui.text || '');
            const rawKind = String(ui.kind || 'say');
            const kind = rawKind === 'channel' ? String(ui.channelMode || 'say') : rawKind;
            if (ui.avatar && !/^\/avatars\//i.test(ui.avatar)) {
              avSet(from, ui.avatar);
            }
            const plainFrom = stripMush(from);
            const mine = (PL.myId && ui.actorId && String(ui.actorId) === PL.myId) ||
              plainFrom.toLowerCase() === meHandle().toLowerCase();
            const t = ui.at
              ? new Date(ui.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
              : nowHM();
            let targetTab = 'room';
            if (ui.channel) {
              const chName = String(ui.channel).trim();
              const existing = PL.ch.find((c) =>
                c.kind === 'chan' && (
                  c.label.toLowerCase() === chName.toLowerCase() ||
                  String(c.header || '').replace(/^\[|\]$/g, '').toLowerCase() === chName.toLowerCase()
                )
              );
              targetTab = existing ? existing.k : ('chan:' + chName);
              if (!existing) {
                PL.ch.push({ k: targetTab, label: chName, kind: 'chan', alias: chName.toLowerCase().slice(0, 8), feed: [], unread: 0 });
                renderChans();
              }
            }
            if (kind === 'say') {
              plPush(targetTab, `<div class="er-say${mine ? ' mine' : ''}" data-from="${esc(from)}" data-time="${t}">${esc(text)}</div>`);
            } else {
              const full = kind === 'semi' ? `${from}${text}` : `${from} ${text}`;
              plPush(targetTab, `<div class="er-pose${mine ? ' mine' : ''}" data-from="${esc(from)}">${esc(full)}</div>`);
            }
            return;
          }
          if (typeof j.msg === 'string') msg = j.msg;
          else if (typeof j.data === 'string') msg = j.data;
          else return;
        } catch {}
        if (typeof msg === 'string' && msg.trim()) {
          formatGameMessage(msg);
        }
      };

      ws.onerror = () => {
        if (sock !== ws) return;
        PL.live = false;
        renderLocCard();
      };

      ws.onclose = () => {
        if (sock !== ws) return;
        PL.live = false;
        renderLocCard();
        if (!unloading) {
          if (!reconnecting) {
            reconnecting = true;
            plPush(PL.cur, '<div class="er-sys" data-tag="UPLINK">UPLINK DISCONNECTED — RECONNECTING...</div>');
          }
          const delay = Math.min(10000, 1500 * Math.pow(1.6, Math.min(reconnectAttempts, 5)));
          reconnectAttempts += 1;
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(connectWs, delay);
        }
      };
    };

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && (!sock || sock.readyState > 1)) {
        reconnectAttempts = 0;
        connectWs();
      }
    });
    connectWs();

    const MODES = ['say', 'pose', 'ooc', 'cmd', 'page'];
    const PLACEHOLDERS = () => ({
      say: 'Say something to the room (or @handle to page)...',
      pose: 'Pose an action...',
      ooc: 'Out-of-character chat...',
      cmd: 'Raw command (e.g. look, who, +sheet)...',
      page: PL.lastPageFrom ? `Quick-reply page to ${PL.lastPageFrom} (or @handle msg)...` : 'Page someone (@handle message)...',
    });

    const setMode = (m) => {
      PL.mode = m;
      if (modeBtn) {
        modeBtn.textContent = m.toUpperCase();
        modeBtn.dataset.m = m;
        modeBtn.setAttribute('aria-label', `Input mode: ${m}. Press to change.`);
      }
      if (inp) inp.placeholder = PLACEHOLDERS()[m];
    };
    setMode('say');

    modeBtn?.addEventListener('click', () => {
      setMode(MODES[(MODES.indexOf(PL.mode) + 1) % MODES.length]);
      inp?.focus();
    });

    const plGrow = () => {
      if (!inp) return;
      const atBot = isAtBottom();
      const minH = window.innerWidth <= 1180 ? 64 : 48;
      const maxH = window.innerWidth <= 1180 ? 160 : 96;
      inp.style.height = minH + 'px';
      inp.style.height = Math.min(maxH, Math.max(minH, inp.scrollHeight)) + 'px';
      if (atBot && feed) feed.scrollTop = feed.scrollHeight;
    };

    const SLASH_CMDS = [
      ['/roll ', 'Roll a skill, stat, stat+skill, or NdX (/roll perception vs 13)'],
      ['/damage ', 'Roll weapon or brawl damage (/damage [brawl])'],
      ['/init', 'Roll combat initiative (REF + 1d10)'],
      ['/attack ', 'Attack a target (/attack <target>)'],
      ['/brawl/', 'Brawl maneuver (/brawl/grab|throw|disarm|pin|choke <target>)'],
      ['/facedown ', 'Roll COOL + Reputation facedown (/facedown <target>)'],
      ['/deathsave', 'Roll a death save (BODY vs 1d10)'],
      ['/luck ', 'Spend LUCK points (/luck <n>)'],
      ['/stabilize ', 'Stabilize a wounded runner (/stabilize <target>)'],
      ['/firstaid ', 'Apply first aid (/firstaid <target>)'],
      ['/r ', 'Quick-reply to last incoming page'],
      ['/page ', 'Page a runner (/page handle=msg)'],
      ['/cmd ', 'Send raw game command'],
      ['/look', 'Look at the current room'],
      ['/who', 'List connected runners'],
      ['/sheet', 'View your +sheet'],
    ];

    const updateAc = () => {
      if (!acUl || !inp) return;
      const v = inp.value;
      let items = [];
      if (/^@[^\s=]*$/.test(v)) {
        const needle = v.slice(1).toLowerCase();
        items = ROOM.here
          .map((p) => p.name)
          .filter((nm) => nm.toLowerCase().includes(needle))
          .slice(0, 8)
          .map((nm) => ({ val: `@${nm} `, label: `@${nm}`, desc: 'Page runner' }));
      } else if (/^\/[^\s]*$/.test(v)) {
        const needle = v.toLowerCase();
        items = SLASH_CMDS
          .filter(([c]) => c.startsWith(needle))
          .map(([c, d]) => ({ val: c, label: c.trim(), desc: d }));
      }
      if (!items.length) {
        acUl.hidden = true;
        inp.setAttribute('aria-expanded', 'false');
        return;
      }
      acUl.innerHTML = items.map((it) => `<li role="option" data-ac="${esc(it.val)}"><b>${esc(it.label)}</b><span>${esc(it.desc)}</span></li>`).join('');
      acUl.hidden = false;
      inp.setAttribute('aria-expanded', 'true');
    };

    acUl?.addEventListener('mousedown', (e) => {
      const li = e.target.closest('li[data-ac]');
      if (!li || !inp) return;
      e.preventDefault();
      inp.value = li.dataset.ac;
      acUl.hidden = true;
      inp.setAttribute('aria-expanded', 'false');
      inp.focus();
    });

    const submitLine = () => {
      const raw = (inp?.value || '').trim();
      if (!raw) return;
      PL.hist.push(raw);
      PL.hi = PL.hist.length;
      inp.value = '';
      plGrow();
      if (acUl) acUl.hidden = true;

      const muxAtRe = /^@(mail|set|pemit|emit|create|tel|trigger|search|dig|open|link|destroy|dbck|halt|restart|shutdown|stats|find|entrances|boot|newpassword|chzone|chown|lock|unlock|desc|name|switch|wait|dolist|force|avatar)\b/i;
      if (/^@([^\s=/]+)(?:\s+|=)([\s\S]+)$/.test(raw) && !muxAtRe.test(raw)) {
        const m = /^@([^\s=/]+)(?:\s+|=)([\s\S]+)$/.exec(raw);
        sendCmd(`page ${m[1]}=${m[2]}`);
      } else if (/^\/(?:r|reply)\s+([\s\S]+)$/i.test(raw)) {
        const msg = /^\/(?:r|reply)\s+([\s\S]+)$/i.exec(raw)[1].trim();
        if (!PL.lastPageFrom) {
          plPush(PL.cur, '<div class="er-sys" data-tag="PAGE">No recent incoming page to reply to. Use @handle message.</div>');
        } else {
          sendCmd(`page ${PL.lastPageFrom}=${msg}`);
        }
      } else if (/^\/page\s+([\s\S]+)$/i.test(raw)) {
        sendCmd('page ' + /^\/page\s+([\s\S]+)$/i.exec(raw)[1].trim());
      } else if (/^\/cmd\s+([\s\S]+)$/i.test(raw)) {
        const c = /^\/cmd\s+([\s\S]+)$/i.exec(raw)[1].trim();
        plPush(PL.cur, `<div class="er-cmd">${esc(c)}</div>`);
        sendCmd(c);
      } else if (raw.startsWith('!')) {
        const c = raw.slice(1).trim();
        if (c) { plPush(PL.cur, `<div class="er-cmd">${esc(c)}</div>`); sendCmd(c); }
      } else if (raw.startsWith('/')) {
        const rest = raw.slice(1).trim();
        if (!rest) return;
        const PLUS_SHORTCUTS = /^(roll|damage|init|attack|brawl|facedown|deathsave|luck|stabilize|firstaid|sheet|shortdesc)\b/i;
        const cmd = (rest.startsWith('@') || rest.startsWith('+'))
          ? rest
          : (PLUS_SHORTCUTS.test(rest) ? '+' + rest : rest);
        plPush(PL.cur, `<div class="er-cmd">${esc(raw)}</div>`);
        sendCmd(cmd);
      } else if (raw.startsWith('+') || raw.startsWith('@')) {
        plPush(PL.cur, `<div class="er-cmd">${esc(raw)}</div>`);
        sendCmd(raw);
      } else if (PL.cur !== 'room' && (raw.startsWith(':') || raw.startsWith(';'))) {
        const curCh = PL.ch.find((c) => c.k === PL.cur);
        if (curCh && curCh.alias) {
          sendCmd(`${curCh.alias} ${raw}`);
        } else {
          sendCmd('pose ' + raw.slice(1).trim());
        }
      } else if (raw.startsWith(':')) {
        sendCmd('pose ' + raw.slice(1).trim());
      } else if (raw.startsWith('"')) {
        const curCh = PL.cur !== 'room' ? PL.ch.find((c) => c.k === PL.cur) : null;
        if (curCh && curCh.alias) {
          sendCmd(`${curCh.alias} ${raw.slice(1).trim()}`);
        } else {
          sendCmd('say ' + raw.slice(1).trim());
        }
      } else if (PL.mode === 'page') {
        if (!PL.lastPageFrom) {
          plPush(PL.cur, '<div class="er-sys" data-tag="PAGE">No recent incoming page. Type @handle message.</div>');
        } else {
          sendCmd(`page ${PL.lastPageFrom}=${raw}`);
        }
      } else if (PL.mode === 'cmd') {
        plPush(PL.cur, `<div class="er-cmd">${esc(raw)}</div>`);
        sendCmd(raw);
      } else if (PL.cur !== 'room') {
        const curCh = PL.ch.find((c) => c.k === PL.cur);
        if (curCh && curCh.alias) {
          sendCmd(`${curCh.alias} ${PL.mode === 'pose' ? ':' : ''}${raw}`);
        } else {
          sendCmd('say ' + raw);
        }
      } else if (PL.mode === 'pose') {
        sendCmd('pose ' + raw);
      } else if (PL.mode === 'ooc') {
        sendCmd('ooc ' + raw);
      } else {
        sendCmd('say ' + raw);
      }
    };

    if (form && inp) {
      inp.addEventListener('input', () => { plGrow(); updateAc(); });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          submitLine();
        } else if (e.key === 'Escape') {
          inp.value = ''; plGrow();
          if (acUl) acUl.hidden = true;
        } else if (e.key === 'ArrowUp' && PL.hist.length) {
          e.preventDefault();
          PL.hi = Math.max(0, PL.hi - 1);
          inp.value = PL.hist[PL.hi] || '';
          plGrow();
        } else if (e.key === 'ArrowDown' && PL.hist.length) {
          e.preventDefault();
          PL.hi = Math.min(PL.hist.length, PL.hi + 1);
          inp.value = PL.hist[PL.hi] || '';
          plGrow();
        }
      });
      form.addEventListener('submit', (e) => { e.preventDefault(); submitLine(); });
    }

    pv.addEventListener('click', (e) => {
      const rep = e.target.closest('[data-netreply]');
      if (rep && inp) {
        const targetName = String(rep.dataset.netreply || '').replace(/\s*\([^)]*\)\s*$/, '').trim();
        inp.value = `@${targetName} `;
        inp.focus();
        return;
      }
      const chBtn = e.target.closest('.pl-ch[data-ch]');
      if (chBtn) {
        PL.cur = chBtn.dataset.ch;
        renderFeed();
        return;
      }
      if (e.target.closest('#pl-ched')) {
        PL.editChans = !PL.editChans;
        renderChans();
        return;
      }
      const dBtn = e.target.closest('.pl-dbtn');
      if (dBtn) {
        const s = dBtn.dataset.drawer;
        if (DR.open === s) plDrClose();
        else plDrOpen(s);
        return;
      }
      if (e.target.closest('.pl-dx') || e.target.id === 'pl-scrim') {
        plDrClose();
        return;
      }
      if (DR.open && e.target.closest('#pl-dl [data-ch], #pl-dl a, #pl-dr [data-who], #pl-dr [data-cmd], #pl-dr [data-pl-cmd]')) {
        plDrClose(false);
      }
      const b = e.target.closest('[data-pl-cmd]');
      if (b) sendCmd(b.dataset.plCmd);
    });

    // ---- Phone & tablet drawers (1:1 parity with erm) ----
    const PL_MQ = matchMedia('(max-width:900px)');
    const PL_MQR = matchMedia('(max-width:1180px)');
    const plDrOn = (s) => (s === 'r' ? PL_MQR : PL_MQ).matches;
    const DR = { open: null, ret: null, zt: 0 };
    const plDr = (s) => $(s === 'l' ? '#pl-dl' : '#pl-dr');
    let SW = null;
    function plDrSync() {
      const o = DR.open && plDrOn(DR.open) ? DR.open : null;
      ['l', 'r'].forEach((s) => {
        const el = plDr(s);
        if (!el) return;
        el.classList.toggle('open', o === s);
        el.inert = plDrOn(s) && o !== s;
        const b = $(`[data-drawer="${s}"]`);
        if (b) b.setAttribute('aria-expanded', String(o === s));
      });
      const sc = $('#pl-scrim');
      if (sc) sc.classList.toggle('on', !!o);
      if (o && !plDrOn('l') && plDr('l')) plDr('l').inert = true;
      const ctr = $('.pl-center');
      if (ctr) ctr.inert = !!o;
      const hd = $('header');
      if (hd) hd.inert = !!o;
      const de = document.documentElement;
      de.classList.toggle('pl-lock', !!o);
      clearTimeout(DR.zt);
      if (o) de.classList.add('pl-dz');
      else DR.zt = setTimeout(() => { if (!DR.open && !SW) de.classList.remove('pl-dz'); }, 340);
    }
    function plDrOpen(s) {
      if (!plDrOn(s)) return;
      if (!DR.open) DR.ret = document.activeElement;
      DR.open = s;
      plDrSync();
      const x = plDr(s)?.querySelector('.pl-dx');
      if (x) x.focus({ preventScroll: true });
    }
    function plDrClose(back = true) {
      if (!DR.open) return;
      const s = DR.open;
      DR.open = null;
      plDrSync();
      if (back) {
        const b = $(`[data-drawer="${s}"]`);
        if (b) b.focus({ preventScroll: true });
      }
    }
    restorePlayFeeds();
    renderFeed();
    [PL_MQ, PL_MQR].forEach((q) => q.addEventListener('change', () => { DR.open = null; plDrSync(); }));
    addEventListener('keydown', (e) => {
      if (!DR.open) return;
      if (e.key === 'Escape') { e.preventDefault(); plDrClose(); return; }
      if (e.key === 'Tab') {
        const el = plDr(DR.open);
        if (!el) return;
        const f = [...el.querySelectorAll('button, a[href], input, [tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent);
        if (!f.length) return;
        const a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    });
    pv.addEventListener('touchstart', (e) => {
      if (!PL_MQR.matches || e.touches.length !== 1) return;
      const t = e.touches[0], x = t.clientX;
      let s = null, mode = 'open';
      if (DR.open) {
        if (plDr(DR.open)?.contains(e.target) || e.target.id === 'pl-scrim') { s = DR.open; mode = 'close'; }
      } else if (x < 28) s = 'l';
      else if (x > innerWidth - 28) s = 'r';
      if (!s || !plDrOn(s)) return;
      SW = { s, mode, x0: x, y0: t.clientY, t0: performance.now(), dir: 0, dx: 0, p: mode === 'open' ? 0 : 1, w: Math.min(innerWidth * 0.88, 360) };
    }, { passive: true });
    pv.addEventListener('touchmove', (e) => {
      if (!SW) return;
      const t = e.touches[0], dx = t.clientX - SW.x0, dy = t.clientY - SW.y0;
      if (!SW.dir) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        if (Math.abs(dy) > Math.abs(dx)) { SW = null; return; }
        SW.dir = 1;
        plDr(SW.s)?.classList.add('drag');
        clearTimeout(DR.zt);
        document.documentElement.classList.add('pl-dz');
        SW.t0 = performance.now();
        SW.x0 = t.clientX;
      }
      e.preventDefault();
      const d = t.clientX - SW.x0, toward = SW.s === 'l' ? d : -d;
      const p = Math.max(0, Math.min(1, (SW.mode === 'open' ? 0 : 1) + toward / SW.w));
      SW.p = p; SW.dx = toward;
      const el = plDr(SW.s);
      if (el) el.style.transform = `translateX(${(SW.s === 'l' ? -1 : 1) * (1 - p) * 100}%)`;
      const sc = $('#pl-scrim');
      if (sc) { sc.style.opacity = String(p); sc.style.pointerEvents = 'none'; }
    }, { passive: false });
    function plSwEnd() {
      if (!SW) return;
      const w = SW; SW = null;
      if (!w.dir) return;
      const el = plDr(w.s), sc = $('#pl-scrim');
      if (el) { el.classList.remove('drag'); el.style.transform = ''; }
      if (sc) { sc.style.opacity = ''; sc.style.pointerEvents = ''; }
      const v = w.dx / Math.max(1, performance.now() - w.t0);
      const open = w.mode === 'open' ? (w.p > 0.35 || v > 0.45) : !(w.p < 0.65 || v < -0.45);
      if (open) { if (DR.open === w.s) plDrSync(); else plDrOpen(w.s); }
      else if (DR.open) plDrClose(false);
      else plDrSync();
    }
    pv.addEventListener('touchend', plSwEnd);
    pv.addEventListener('touchcancel', plSwEnd);
    plDrSync();

    pv.addEventListener('change', (e) => {
      const tog = e.target.closest('input[data-ch-tog]');
      if (!tog) return;
      const nm = tog.dataset.chTog;
      const alias = tog.dataset.chAlias || nm.toLowerCase().slice(0, 8);
      if (tog.checked) sendCmd(`addcom ${alias}=${nm}`);
      else sendCmd(`delcom ${alias}`);
      setTimeout(syncChannels, 400);
    });
  }

  // ---- Cyberdeck (1:1 erm UI) ----
  const DKI = {
    eraser: ['Eraser', 'boost', 1, 20, 0, 0, 7, '+2 Cloak', 'Adds +2 to Cloak checks while running.'],
    seeya: ['See Ya', 'boost', 1, 20, 0, 0, 7, '+2 Pathfinder', 'Adds +2 to Pathfinder checks while running.'],
    speedy: ['Speedy Gonzalvez', 'boost', 1, 100, 0, 0, 7, '+2 Speed', 'Adds +2 to Speed while running.'],
    worm: ['Worm', 'boost', 1, 50, 0, 0, 7, '+2 Backdoor', 'Adds +2 to Backdoor checks while running.'],
    armor: ['Armor', 'def', 1, 50, 0, 0, 7, '-4 ICE dmg', 'Reduces incoming brain damage by 4 while running.'],
    flak: ['Flak', 'def', 1, 50, 0, 0, 7, 'Non-Black ATK -> 0', 'Drops non-Black ICE ATK to 0 while running.'],
    shield: ['Shield', 'def', 1, 20, 0, 0, 7, 'Soaks 1st hit', 'Stops the first non-Black ICE hit.'],
    banhammer: ['Banhammer', 'atk', 1, 50, 1, 0, 0, '3d6 vs non-Black', '3d6 vs non-Black ICE, 2d6 vs Black ICE.'],
    sword: ['Sword', 'atk', 1, 50, 1, 0, 0, '3d6 vs Black ICE', '3d6 vs Black ICE, 2d6 vs non-Black ICE.'],
    deckkrash: ['DeckKRASH', 'atk', 1, 100, 0, 0, 0, 'Forced Jack Out', 'Forces target Netrunner to Jack Out unsafely.'],
    hellbolt: ['Hellbolt', 'atk', 1, 100, 2, 0, 0, '2d6 meat dmg', '2d6 direct damage + ignites gear.'],
    vrizzbolt: ['Vrizzbolt', 'atk', 1, 50, 1, 0, 0, '1d6 + -1 ACT', '1d6 direct damage and -1 NET action next turn.'],
    asp: ['Asp', 'black', 2, 100, 2, 2, 15, 'Destroys program', 'Destroys a single program on target deck.'],
    hellhound: ['Hellhound', 'black', 2, 500, 6, 2, 20, '2d6 + ignite', '2d6 direct meat damage + ignites gear.'],
    backup: ['Backup Drive', 'hw', 2, 100, 0, 0, 0, 'Saves 1 program', 'Absorbs destruction of 1 derezzed program.'],
    krash: ['KRASH Barrier', 'hw', 2, 100, 0, 0, 0, 'No forced out', 'Blocks forced Jack Out effects.'],
    insulated: ['Insulated Wiring', 'hw', 1, 100, 0, 0, 0, 'Halves burn dmg', 'Halves fire/burn damage from Hellbolt/Hellhound.'],
    standard: ['Standard', 'deck', 7, 500, 0, 0, 0, '7 slots', 'Standard quality cyberdeck (7 slots).'],
    excellent: ['Excellent', 'deck', 9, 1000, 0, 0, 0, '9 slots', 'Excellent quality cyberdeck (9 slots).']
  };
  const DKC = { boost: ['Booster', 'Boosters'], def: ['Defender', 'Defenders'], atk: ['Attacker', 'Attackers'], black: ['Black ICE', 'Black ICE'], hw: ['Hardware', 'Hardware'], deck: ['Cyberdeck', 'Decks'] };
  function dkSig(name) {
    let h = 2166136261;
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
    const cells = [];
    for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) {
      const bit = (h >>> ((y * 3 + x) % 24)) & 1;
      cells.push([x, y, bit]);
      if (x < 2) cells.push([4 - x, y, bit]);
    }
    return `<svg class="dk-sg" viewBox="0 0 5 5" aria-hidden="true">${cells.filter(([, , b]) => b).map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1"/>`).join('')}</svg>`;
  }
  function initDeck() {
    const dv = $('#deckview');
    if (!dv) return;
    let meta = {};
    try { meta = JSON.parse(dv.dataset.char || '{}'); } catch {}
    const DK = {
      quality: meta.deck_quality || 'standard',
      installed: (meta.deck_installed || []).map((id, i) => ({ u: i + 1, id })),
      stash: meta.deck_stash || [],
      inv: meta.deck_inv || [],
      tab: 'stash',
      filter: 'all',
      sel: 1,
    };
    const dkMax = () => DK.quality === 'excellent' ? 9 : DK.quality === 'poor' ? 5 : 7;
    const dkUsed = () => DK.installed.reduce((a, x) => a + ((DKI[x.id] && DKI[x.id][2]) || 1), 0);
    const dkFree = () => Math.max(0, dkMax() - dkUsed());
    const dkIface = () => String(meta.role || '').toLowerCase() === 'netrunner' ? Number(meta.rank || 0) : 0;
    const dkActs = () => { const r = dkIface(); return r <= 0 ? 0 : r >= 10 ? 5 : r >= 7 ? 4 : r >= 4 ? 3 : 2; };
    const dkEb = () => Number(meta.eb || 0);
    const fmtEb = (n) => Number(n || 0).toLocaleString('en-US') + ' eb';

    const dkSegs = () => {
      const f = DK.installed.flatMap((x) => { const d = DKI[x.id]; return d ? Array(d[2]).fill(d[1] === 'black' ? 'ice' : d[1]) : []; });
      return `<span class="dk-segs" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<i class="${i >= dkMax() ? 'x' : f[i] ? 'f k-' + f[i] : ''}"></i>`).join('')}</span>`;
    };
    const trace = () => {
      const s = $('#dk-tr'), core = $('.dk-chip'); if (!s || !core) return;
      const b = s.getBoundingClientRect(), c = core.getBoundingClientRect(), rows = new Map();
      if (!b.width) return;
      document.querySelectorAll('#dk-bays .dk-bay').forEach((e) => {
        const r = e.getBoundingClientRect(), k = Math.round(r.top);
        const o = rows.get(k) || { l: 1e9, r: 0, y: r.top + r.height / 2 - b.top };
        o.l = Math.min(o.l, r.left - b.left); o.r = Math.max(o.r, r.right - b.left);
        rows.set(k, o);
      });
      const R = [...rows.values()]; if (!R.length) return;
      const side = c.right - b.left < R[0].l, cy = c.top + c.height / 2 - b.top, x0 = c.right - b.left + 10, y0 = c.bottom - b.top + 10;
      s.innerHTML = R.map((o, i) => {
        const xm = side ? x0 + (o.l - x0) / 2 : (o.l + o.r) / 2;
        return `<path d="${side ? `M${x0} ${cy + (i - (R.length - 1) / 2) * 12}H${xm + (i - 1) * 5}V${o.y}H${o.r - 8}` : `M${c.left + c.width / 2 - b.left} ${y0}V${y0 + 8}H${xm}V${o.y}M${o.l + 8} ${o.y}H${o.r - 8}`}"/>`;
      }).join('');
    };

    const render = () => {
      const app = $('#dk-app'); if (!app) return;
      if ($('#dk-eb')) $('#dk-eb').innerHTML = `Eddies <b>${fmtEb(dkEb())}</b>`;
      const qLabel = DK.quality[0].toUpperCase() + DK.quality.slice(1);
      const buy = DK.tab === 'buy';
      const bays = []; let n = 0; const no = (i) => String(i).padStart(2, '0');
      DK.installed.forEach((x) => {
        const d = DKI[x.id]; if (!d) return;
        const ck = d[1] === 'black' ? 'ice' : d[1]; n++;
        bays.push(`<li><button type="button" class="dk-bay k-${ck}" data-dkbay="${x.u}" aria-pressed="${DK.sel === x.u}">${dkSig(d[0])}<span class="bt"><span class="bn">${esc(d[0])}</span><span class="bs">${esc(d[7])}</span></span><span class="bx"><span>${no(n)} ${DKC[d[1]][0].toUpperCase()}</span><em>LOADED</em></span></button></li>`);
        for (let k = 1; k < d[2]; k++) { n++; bays.push(`<li><button type="button" class="dk-bay link k-${ck}" data-dkbay="${x.u}" tabindex="-1"><span>${esc(d[0])}<br>Slot ${k + 1} of ${d[2]}</span></button></li>`); }
      });
      while (n < 9) {
        n++;
        bays.push(n <= dkMax()
          ? `<li><button type="button" class="dk-bay empty" data-dkgo="stash"><span>${no(n)} EMPTY<small>Install from stash</small></span></button></li>`
          : `<li><button type="button" class="dk-bay off" data-dkgo="deck"><span>${no(n)} NO SLOT<small>Needs ${n <= 7 ? 'Standard' : 'Excellent'} deck</small></span></button></li>`);
      }
      const selX = DK.installed.find((y) => y.u === DK.sel) || DK.installed[0];
      const detHtml = selX && DKI[selX.id]
        ? (() => {
            const d = DKI[selX.id], c = d[1], ck = c === 'black' ? 'ice' : c;
            const st = c === 'hw' ? [['Slots', d[2]]] : [['ATK', d[4]], ['DEF', d[5]], ['REZ', d[6]]];
            return `<div class="dk-det k-${ck}"><div class="dt">${dkSig(d[0])}<div><span class="ntag">${DKC[c][0]}</span><h2>${esc(d[0])}</h2></div></div><dl class="dk-st">${st.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p>${esc(d[8])}</p><button type="button" class="jb-btn pk" data-dkeject="${esc(selX.id)}">Eject to stash</button></div>`;
          })()
        : '<div class="dk-det k-hw"><h2>Empty deck</h2><p>Select a program from Stash or Market to load it.</p></div>';
      const kinds = buy ? ['boost', 'def', 'atk', 'black', 'hw', 'deck'] : [...new Set(DK.stash.map((i) => DKI[i] && DKI[i][1]).filter(Boolean))];
      if (DK.filter !== 'all' && !kinds.includes(DK.filter)) DK.filter = 'all';
      const cnt = {}; DK.stash.forEach((i) => { cnt[i] = (cnt[i] || 0) + 1; });
      const ids = (buy ? Object.keys(DKI) : Object.keys(DKI).filter((i) => cnt[i])).filter((i) => DK.filter === 'all' || DKI[i][1] === DK.filter);
      const rows = ids.map((id) => {
        const d = DKI[id], c = d[1], ck = c === 'black' ? 'ice' : c;
        const b = buy
          ? `<b>${fmtEb(d[3])}</b><button type="button" class="jb-btn yl" data-dkbuy="${id}"${d[3] > dkEb() ? ' disabled' : ''}>Buy</button>`
          : `<button type="button" class="jb-btn" data-dkinst="${id}"${d[2] > dkFree() ? ' disabled' : ''}>Install</button><button type="button" class="jb-btn pk" data-dkunstash="${id}">To Inv</button>`;
        return `<li class="dk-row k-${ck}">${dkSig(d[0])}<div><h3>${esc(d[0])}${cnt[id] > 1 && !buy ? ' x' + cnt[id] : ''}</h3><span class="ntag">${DKC[c][0]}</span><p class="mt">${esc(d[7])} // ${d[2]} slot(s)</p><p class="ef">${esc(d[8])}</p></div><div class="bu">${b}</div></li>`;
      }).join('');
      const invRows = !buy ? DK.inv.map((it) => `<li class="dk-row k-boost">${dkSig(it.prog)}<div><h3>${esc(it.prog)}</h3><span class="ntag">INVENTORY</span><p class="ef">Carried in inventory. Stash into deck to install.</p></div><div class="bu"><button type="button" class="jb-btn yl" data-dkstash="${it.index}">Stash</button></div></li>`).join('') : '';
      const filHtml = ['all'].concat(kinds).map((k) => `<button type="button" class="${k === 'all' ? '' : 'k-' + (k === 'black' ? 'ice' : k)}" data-dkfil="${k}" aria-pressed="${DK.filter === k}">${k === 'all' ? 'All' : DKC[k][1]}</button>`).join('');
      app.innerHTML = `<div class="dk-top"><div class="dk-fr"><div><div class="dk-hd"><span class="ntag">Deck</span><b>${esc(qLabel)}</b><span>${dkUsed()} of ${dkMax()} slots</span>${dkSegs()}</div><div class="dk-body"><svg class="dk-tr" id="dk-tr"></svg><div class="dk-core"><div class="dk-chip"><div><b>${dkIface()}</b><small>INTERFACE</small></div></div><div class="dk-act"><span>${Array.from({ length: dkActs() }, () => '<i class="on"></i>').join('')}</span>${dkActs()} NET ACTIONS<br>PER TURN</div></div><ul class="dk-bays" id="dk-bays">${bays.join('')}</ul></div></div></div><div class="dk-fr"><div id="dk-det">${detHtml}</div></div></div>` +
        `<div class="dk-bar" id="dk-bar"><button type="button" class="tb" data-dktab="stash" aria-pressed="${!buy}">Stash (${DK.stash.length}${DK.inv.length ? ' + ' + DK.inv.length + ' Inv' : ''})</button><button type="button" class="tb" data-dktab="buy" aria-pressed="${buy}">Market</button><div class="dk-fil">${filHtml}</div></div>` +
        `<ul class="dk-list">${(rows + invRows) || '<li class="dk-none">No programs in stash or inventory.</li>'}</ul>`;
      trace();
    };

    dv.addEventListener('click', async (e) => {
      const q = (a) => e.target.closest(`[data-${a}]`);
      let b;
      if ((b = q('dkbay'))) { DK.sel = +b.dataset.dkbay; render(); return; }
      if ((b = q('dktab'))) { DK.tab = b.dataset.dktab; DK.filter = 'all'; render(); return; }
      if ((b = q('dkfil'))) { DK.filter = b.dataset.dkfil; render(); return; }
      if ((b = q('dkgo'))) { DK.tab = b.dataset.dkgo === 'deck' ? 'buy' : 'stash'; DK.filter = b.dataset.dkgo === 'deck' ? 'deck' : 'all'; render(); return; }
      const post = async (payload) => {
        const r = await api('/api/edgerunners/deck', { method: 'POST', body: JSON.stringify(payload) });
        if (r.ok) location.reload();
        else toast(r.data.msg || 'Deck action failed');
      };
      if ((b = q('dkbuy'))) { b.disabled = true; await post({ action: 'buy', item: b.dataset.dkbuy }); }
      else if ((b = q('dkinst'))) { b.disabled = true; await post({ action: 'install', item: b.dataset.dkinst }); }
      else if ((b = q('dkeject'))) { b.disabled = true; await post({ action: 'eject', item: b.dataset.dkeject }); }
      else if ((b = q('dkstash'))) { b.disabled = true; await post({ action: 'stash', index: Number(b.dataset.dkstash) }); }
      else if ((b = q('dkunstash'))) { b.disabled = true; await post({ action: 'unstash', item: b.dataset.dkunstash }); }
    });
    render();
    addEventListener('resize', trace);
  }

  // ---- Chargen Wizard (/api/v1/cpr/chargen/*) ----
  async function initChargen() {
    const cg = $('#cgview');
    if (!cg) return;
    const app = $('#cg-app');
    const stEl = $('#cg-state');
    const ROLES = ['Rockerboy', 'Solo', 'Netrunner', 'Tech', 'Medtech', 'Media', 'Exec', 'Lawman', 'Fixer', 'Nomad'];
    const METHODS = [['streetrat', 'Streetrat', 'Fast template row + fixed skills'], ['edgerunner', 'Edgerunner', 'Rolled stats + role skills'], ['complete', 'Complete', 'Full 62-pt buy + 86 skill pts']];
    const STATS = ['INT', 'REF', 'DEX', 'TECH', 'COOL', 'WILL', 'LUCK', 'MOVE', 'BODY', 'EMP'];
    const LANGS = ['Japanese', 'Spanish', 'Mandarin', 'Cantonese', 'Russian', 'Korean', 'German', 'French', 'Arabic', 'Polish', 'Tagalog', 'Vietnamese', 'Portuguese', 'Italian', 'Creole', 'Yoruba'];
    const STEPS = [
      ['bio', '01 // Bio & Lang'],
      ['stats', '02 // Stats'],
      ['skills', '03 // Skills'],
      ['chrome', '04 // Chrome'],
      ['gear', '05 // Equipment'],
      ['bg', '06 // BG & Lifepath'],
    ];
    const LP_STAGES = [
      ['lifepath_cultural', 'Cultural Origin', 'culturalOrigin'],
      ['lifepath_personality', 'Personality', 'personality'],
      ['lifepath_motivations', 'Values & Goals', 'whatYouValue'],
      ['lifepath_family', 'Family Background', 'familyBackground'],
      ['lifepath_friends', 'Friends', 'friendHow'],
      ['lifepath_enemies', 'Enemies', 'enemies'],
      ['lifepath_events', 'Life Events', 'lifeEvents'],
      ['lifepath_role', 'Role Lifepath', 'roleEvents'],
    ];

    const withArticle = (s) => {
      const t = String(s || '').trim();
      if (!t) return '';
      if (/^(your|someone|an?\s)/i.test(t)) return t.charAt(0).toLowerCase() + t.slice(1);
      return (/^[aeiou]/i.test(t) ? 'an ' : 'a ') + t.charAt(0).toLowerCase() + t.slice(1);
    };
    const fmtFriend = (s) => {
      const t = String(s || '').trim();
      if (!t) return '';
      if (/^like\s/i.test(t)) return `You have a close friend who is ${t.charAt(0).toLowerCase() + t.slice(1)}`;
      if (/^someone\s/i.test(t)) return `You're close with ${t.charAt(0).toLowerCase() + t.slice(1)}`;
      return `You have a friend who is ${t.charAt(0).toLowerCase() + t.slice(1)}`;
    };
    const fmtEnemy = (x) => {
      if (!x || typeof x !== 'object') return String(x ?? '');
      if (x.description) {
        const who = withArticle(x.description);
        const cause = String(x.causeOfEnmity || '').trim();
        const res = String(x.whatTheyHave || '').replace(/\s*Threat:\s*[^.]+\.?/gi, '').trim();
        return [`You made an enemy of ${who}.`, cause, res ? `Their reach: ${res}` : ''].filter(Boolean).join(' ');
      }
      return String(x.name || x.who || Object.values(x).filter((v) => v != null && v !== '').join(' — ') || '');
    };
    const fmtLpVal = (lpObj, lpKey) => {
      if (lpKey === 'culturalOrigin') {
        if (!lpObj.culturalOrigin) return '';
        return lpObj.language
          ? `From ${lpObj.culturalOrigin} (native tongue: ${lpObj.language}).`
          : `From ${lpObj.culturalOrigin}.`;
      }
      if (lpKey === 'personality') {
        if (!lpObj.personality) return '';
        const style = [lpObj.clothingStyle, lpObj.hairstyle].filter(Boolean).join(', ');
        return style ? `${lpObj.personality} Style: ${style}.` : String(lpObj.personality);
      }
      if (lpKey === 'whatYouValue') {
        const parts = [];
        if (lpObj.lifeGoal) parts.push(`Goal: ${lpObj.lifeGoal}`);
        if (lpObj.whatYouValue) parts.push(`Values ${String(lpObj.whatYouValue).toLowerCase()} above all.`);
        const prized = [lpObj.mostValuableThing, lpObj.mostValuablePerson].filter(Boolean).map((s) => String(s).toLowerCase());
        if (prized.length) parts.push(`Most prized: ${prized.join(' and ')}.`);
        if (lpObj.feelingAboutPeople) parts.push(`Outlook: ${lpObj.feelingAboutPeople}`);
        return parts.join(' ');
      }
      if (lpKey === 'familyBackground') {
        if (!lpObj.familyBackground) return '';
        const base = lpObj.childhoodEnvironment
          ? `${lpObj.familyBackground} — ${lpObj.childhoodEnvironment}`
          : String(lpObj.familyBackground);
        return lpObj.familyCrisis ? `${base} ${lpObj.familyCrisis}` : base;
      }
      const val = lpKey === 'friendHow' ? (lpObj.friendHow || lpObj.friends) : lpObj[lpKey];
      if (!val || (Array.isArray(val) && !val.length)) return '';
      if (lpKey === 'friendHow') {
        return Array.isArray(val) ? val.map(fmtFriend).filter(Boolean).join('\n') : fmtFriend(val);
      }
      if (lpKey === 'enemies' && Array.isArray(val)) {
        return val.map(fmtEnemy).filter(Boolean).join('\n');
      }
      if ((lpKey === 'lifeEvents' || lpKey === 'roleEvents') && Array.isArray(val)) {
        return val.filter(Boolean).join('\n');
      }
      if (Array.isArray(val)) return val.map(fmtEnemy).filter(Boolean).join('; ');
      if (typeof val === 'object') return fmtEnemy(val);
      return String(val);
    };

    let curStep = 'bio';
    let skillFilter = '';
    let chromeCat = 'all';
    let chromeCatalog = null;
    let gearCatalog = null;

    async function ensureCatalogs() {
      if (!chromeCatalog) {
        const cr = await api('/api/v1/cpr/chargen/options?topic=chrome');
        if (cr.ok && Array.isArray(cr.data?.items)) chromeCatalog = cr.data.items;
      }
      const gr = await api('/api/v1/cpr/chargen/gear');
      if (gr.ok && gr.data) gearCatalog = gr.data;
    }

    const methodPickerHtml = () => `<div class="ed-hud-panel cg-panel"><h2 class="char-sec-title">CHOOSE GENERATION METHOD</h2><div class="cg-method-grid">${METHODS.map(([k, l, desc]) => `<button type="button" class="cg-method-card" data-cg-start="${k}"><b>${l.toUpperCase()}</b><span>${desc}</span></button>`).join('')}</div></div>`;

    async function renderCg() {
      const r = await api('/api/v1/cpr/chargen');
      if (!r.ok || !r.data || (!r.data.draft && !r.data.sheet && !r.data.role && !r.data.method)) {
        if (stEl) stEl.textContent = 'START';
        if (app) app.innerHTML = methodPickerHtml();
        return;
      }
      const d = r.data.draft || r.data.sheet || r.data;
      const method = String(d.chargenMethod || d.method || '').toLowerCase();
      const status = String(d.chargenStatus || d.status || 'draft').toLowerCase();
      const approved = Boolean(r.data.approved || d.chargenComplete || status === 'approved');
      const pending = status === 'pending';
      const eb = Number(d.eurodollars ?? d.eb ?? d.eddies ?? 0);
      const empBase = Number(d.stats?.empBase ?? d.stats?.emp ?? 5);
      const humMax = Number(d.humanity?.max ?? Math.max(10, empBase * 10));
      const hlVal = d.humanityLoss != null ? Number(d.humanityLoss) : (d.hl != null ? Number(d.hl) : null);
      const hum = hlVal != null ? Math.max(0, humMax - hlVal) : Number(d.humanity?.current ?? d.hum ?? humMax);
      if (stEl) stEl.textContent = approved ? 'APPROVED' : (pending ? 'PENDING' : curStep.toUpperCase());

      if (!method) {
        if (app) app.innerHTML = methodPickerHtml();
        return;
      }

      if (curStep === 'chrome' || curStep === 'gear') {
        await ensureCatalogs();
      }

      const stepIdx = STEPS.findIndex(([k]) => k === curStep);
      const prevStep = stepIdx > 0 ? STEPS[stepIdx - 1][0] : '';
      const nextStep = stepIdx >= 0 && stepIdx < STEPS.length - 1 ? STEPS[stepIdx + 1][0] : '';

      const stepperHtml = `<div class="cg-steps" role="tablist" aria-label="Chargen steps">${STEPS.map(([k, lbl]) => `<button type="button" role="tab" class="cg-step${k === curStep ? ' on' : ''}" aria-selected="${k === curStep}" data-cg-step="${k}">${lbl}</button>`).join('')}</div>`;

      const topBar = `<div class="ed-hud-panel cg-panel">
        <div class="cg-panel-head tight">
          <div class="cg-meta-bar"><span>METHOD <b>${esc(method.toUpperCase())}</b></span><span>ROLE <b>${esc(String(d.role || 'UNSET').toUpperCase())}</b></span><span>EB <b>${eb.toLocaleString()} eb</b></span><span>HUM <b>${hum}/${humMax}</b></span></div>
          <div class="cg-top-actions">
            <button type="button" class="jb-btn pk" data-cg-submit="1"${approved || pending ? ' disabled' : ''}>${pending ? 'Pending Review' : 'Submit for Approval'}</button>
            <button type="button" class="jb-btn pk" data-cg-reset="1"${approved ? ' disabled' : ''}>Restart</button>
          </div>
        </div>
      </div>`;

      let bodyHtml = '';
      if (curStep === 'bio') {
        const roleCards = ROLES.map((nm) => `<button type="button" class="jb-btn${String(d.role || '').toLowerCase() === nm.toLowerCase() ? ' yl' : ''}" data-cg-role="${nm}"${approved || pending ? ' disabled' : ''}>${nm}</button>`).join('');
        bodyHtml = `<div class="ed-hud-panel cg-panel">
          <h2 class="char-sec-title">01 // ROLE SELECTION</h2>
          <div class="cg-role-grid">${roleCards}</div>
        </div>
        <div class="ed-hud-panel cg-panel">
          <h2 class="char-sec-title">02 // NATIVE LANGUAGE</h2>
          <input type="text" id="cg-lang-in" class="cg-input cg-input-full" value="${esc(d.nativeLanguage || '')}" placeholder="e.g. English, Japanese, Spanish (not Streetslang)">
          <div class="cg-btn-row">
            <button type="button" class="jb-btn yl" id="cg-lang-roll"${approved || pending ? ' disabled' : ''}>Random Roll</button>
            <button type="button" class="jb-btn" id="cg-lang-save"${approved || pending ? ' disabled' : ''}>Save Language</button>
          </div>
        </div>`;
      } else if (curStep === 'stats') {
        const stats = d.stats || {};
        const canEditStats = method === 'complete' && !approved && !pending;
        const statCards = STATS.map((s) => {
          const v = Number(stats[s] ?? stats[s.toLowerCase()] ?? 5);
          const btns = canEditStats
            ? `<div style="display:flex;gap:4px;justify-content:center;margin-top:6px"><button type="button" class="ed-gear-btn" style="margin:0" data-cg-stat="${s}" data-cg-val="${Math.max(2, v - 1)}">-</button><button type="button" class="ed-gear-btn" style="margin:0" data-cg-stat="${s}" data-cg-val="${Math.min(8, v + 1)}">+</button></div>`
            : '';
          return `<div class="ed-stat-tile"><span>${s}</span><b>${v}</b>${btns}</div>`;
        }).join('');
        bodyHtml = `<div class="ed-hud-panel cg-panel">
          <div class="cg-panel-head">
            <h2 class="char-sec-title">CORE ATTRIBUTES ${method === 'complete' ? `(POOL: ${Number(d.chargenStatPool ?? 0)} PTS)` : ''}</h2>
          </div>
          ${method !== 'complete' ? `<button type="button" class="jb-btn yl cg-btn-full" data-cg-roll="${esc(d.role || 'solo')}"${approved || pending ? ' disabled' : ''}>Roll Stats</button>` : ''}
          <div class="ed-stat-grid">${statCards}</div>
        </div>`;
      } else if (curStep === 'skills') {
        const skills = d.skills || {};
        const canEditSkills = !approved && !pending && method === 'complete';
        const entries = Object.entries(skills)
          .filter(([k]) => !skillFilter || k.toLowerCase().includes(skillFilter.toLowerCase()))
          .sort(([a], [b]) => a.localeCompare(b));
        bodyHtml = `<div class="ed-hud-panel cg-panel">
          <div class="cg-panel-head">
            <h2 class="char-sec-title">SKILLS ${canEditSkills ? `(POOL: ${Number(d.chargenSkillPool ?? 0)} PTS)` : '(ROLE TEMPLATE)'}</h2>
            <input type="search" id="cg-skill-filter" class="cg-input cg-input-sm" value="${esc(skillFilter)}" placeholder="Filter skills...">
          </div>
          <div class="ed-skill-grid">${entries.map(([k, v]) => {
            const rk = Number(v);
            const btns = canEditSkills
              ? ` <button type="button" class="ed-gear-btn" style="margin:0" data-cg-skill="${esc(k)}" data-cg-sval="${Math.max(0, rk - 1)}">-</button><button type="button" class="ed-gear-btn" style="margin:0" data-cg-skill="${esc(k)}" data-cg-sval="${Math.min(6, rk + 1)}">+</button>`
              : '';
            return `<div class="ed-skill-row"><span>${esc(k.replace(/_/g, ' '))}</span><b>${rk}${btns}</b></div>`;
          }).join('')}</div>
        </div>`;
      } else if (curStep === 'chrome') {
        const installed = Array.isArray(d.cyberware) ? d.cyberware : [];
        const cats = ['all', 'fashionware', 'neuralware', 'chipware', 'cyberoptics', 'cyberaudio', 'internal', 'external', 'cyberlimb', 'borgware'];
        const items = (chromeCatalog || []).filter((c) => chromeCat === 'all' || c.category === chromeCat);
        const norm = (s) => String(s || '').toLowerCase().replace(/_/g, ' ').trim();
        const subParent = {
          sandevistan: 'neural link',
          kerenzikov: 'neural link',
          'interface plugs': 'neural link',
          'chipware socket': 'neural link',
          'audio recorder': 'cyberaudio suite',
          'internal agent': 'cyberaudio suite',
          'amplified hearing': 'cyberaudio suite',
          'voice stress analyzer': 'cyberaudio suite',
          microoptics: 'cybereye',
          teleoptics: 'cybereye',
        };
        const byParent = new Map();
        const roots = [];
        for (const c of installed) {
          const nm = norm(c.name || c.id);
          const pk = norm(c.parent || c.requiresFoundation || subParent[nm] || '');
          const hasP = pk && installed.some((p) => norm(p.name || p.id) === pk);
          if (hasP) {
            const arr = byParent.get(pk) || [];
            arr.push(c);
            byParent.set(pk, arr);
          } else {
            roots.push(c);
          }
        }
        const PRICE_EB = { cheap: 10, everyday: 50, costly: 100, premium: 500, expensive: 1000, very_expensive: 5000, luxury: 10000, super_luxury: 50000 };
        const chromePrice = (c) => Number(c.costEb ?? c.eb ?? PRICE_EB[String(c.priceCategory || '').toLowerCase()] ?? 0);
        const renderInstalled = (c) => {
          const nm = String(c.name || c.id).replace(/_/g, ' ');
          const kids = byParent.get(norm(nm)) || [];
          const maxSlots = Number(c.optionSlots || c.slots || (norm(nm) === 'neural link' ? 5 : 0));
          const slotsBadge = maxSlots > 0 ? ` <span class="ed-chip-slots">[${kids.length}/${maxSlots} SLOTS]</span>` : '';
          const costTag = (k) => k.kit ? '<b>KIT</b>' : `<b>${chromePrice(k).toLocaleString()} eb</b>`;
          const subHtml = kids.length
            ? `<ul class="ed-chip-sub">${kids.map((k) => `<li class="ed-chip-node ed-chip-depth-1"><div class="ed-chip-row"><span class="ed-chip-name">${esc(String(k.name || k.id).replace(/_/g, ' '))}</span><span class="ed-chip-meta">${esc(String(k.category || 'chrome').toUpperCase())} ${costTag(k)} <b>-${Number(k.hl ?? k.hl_cost ?? 0)} HL</b> <button type="button" class="ed-gear-btn" data-cg-chrome="remove" data-cg-item="${esc(k.name || k.id)}"${approved || pending ? ' disabled' : ''}>Remove</button></span></div></li>`).join('')}</ul>`
            : '';
          return `<li class="ed-chip-node"><div class="ed-chip-row"><span class="ed-chip-name">${esc(nm)}${slotsBadge}</span><span class="ed-chip-meta">${esc(String(c.category || 'chrome').toUpperCase())} ${costTag(c)} <b>-${Number(c.hl ?? c.hl_cost ?? 0)} HL</b> <button type="button" class="ed-gear-btn" data-cg-chrome="remove" data-cg-item="${esc(c.name || c.id)}"${approved || pending ? ' disabled' : ''}>Remove</button></span></div>${subHtml}</li>`;
        };
        bodyHtml = `<div class="ed-hud-panel" style="padding:18px;margin-bottom:14px">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px">
            <h2 class="char-sec-title" style="margin:0">INSTALLED CYBERWARE (${installed.length})</h2>
            <button type="button" class="ed-gear-btn" data-cg-reset-stage="chrome"${approved || pending ? ' disabled' : ''}>Reset Chrome</button>
          </div>
          ${roots.length
            ? `<ul class="ed-chip-list ed-chip-tree">${roots.map(renderInstalled).join('')}</ul>`
            : '<p class="ed-sheet-empty">NO CHROME INSTALLED</p>'}
        </div>
        <div class="ed-hud-panel cg-panel">
          <div class="cg-panel-head">
            <h2 class="char-sec-title">CYBERWARE CATALOG</h2>
            <select id="cg-chrome-cat" class="cg-select">${cats.map((c) => `<option value="${c}"${c === chromeCat ? ' selected' : ''}>${c.toUpperCase()}</option>`).join('')}</select>
          </div>
          <ul class="ed-chip-list cg-cat-list">${items.slice(0, 40).map((c) => `<li><div class="ed-chip-row"><span class="ed-chip-name">${esc(c.name.replace(/_/g, ' '))}</span><span class="ed-chip-meta">${esc(String(c.category || '').toUpperCase())} <b>${chromePrice(c).toLocaleString()} eb</b> <b>${Number(c.hl || 0)} HL</b> <button type="button" class="ed-gear-btn" data-cg-chrome="install" data-cg-item="${esc(c.name)}"${approved || pending ? ' disabled' : ''}>Install</button></span></div></li>`).join('')}</ul>
        </div>`;
      } else if (curStep === 'gear') {
        const loadout = Array.isArray(d.roleData?.startingGear) ? d.roleData.startingGear : [];
        const weapons = Array.isArray(gearCatalog?.weapons) ? gearCatalog.weapons : [];
        const armor = Array.isArray(gearCatalog?.armor) ? gearCatalog.armor : [];
        const allCatalog = [...weapons, ...armor];
        bodyHtml = `<div class="ed-hud-panel" style="padding:18px;margin-bottom:14px">
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px">
            <h2 class="char-sec-title" style="margin:0">CURRENT LOADOUT (${loadout.length}) · BUDGET: ${eb.toLocaleString()} eb</h2>
            <button type="button" class="ed-gear-btn" data-cg-reset-stage="gear"${approved || pending ? ' disabled' : ''}>Reset Gear</button>
          </div>
          ${loadout.length
            ? `<ul class="ed-chip-list">${loadout.map((nm) => `<li><div class="ed-chip-row"><span class="ed-chip-name">${esc(String(nm).replace(/_/g, ' '))}</span><span class="ed-chip-meta"><button type="button" class="ed-gear-btn" data-cg-gear="remove" data-cg-item="${esc(nm)}"${approved || pending ? ' disabled' : ''}>Remove</button></span></div></li>`).join('')}</ul>`
            : '<p class="ed-sheet-empty">NO EQUIPMENT ADDED YET</p>'}
        </div>
        <div class="ed-hud-panel" style="padding:18px">
          <h2 class="char-sec-title">WEAPONS &amp; ARMOR CATALOG</h2>
          <ul class="ed-chip-list cg-cat-list">${allCatalog.slice(0, 40).map((it) => `<li><div class="ed-chip-row"><span class="ed-chip-name">${esc(String(it.name).replace(/_/g, ' '))}</span><span class="ed-chip-meta">${esc(String(it.kind || '').toUpperCase())} ${it.damage ? esc(it.damage) : (it.sp ? `SP ${it.sp}` : '')} <b>${Number(it.costEb || 0)} eb</b> <button type="button" class="ed-gear-btn" data-cg-gear="add" data-cg-item="${esc(it.name)}"${approved || pending ? ' disabled' : ''}>Add</button></span></div></li>`).join('')}</ul>
        </div>`;
      } else if (curStep === 'bg') {
        const lp = d.lifepath || {};
        const bgVal = d.conceptNotes || d.bg || '';
        const lpRows = LP_STAGES.map(([stKey, label, lpKey]) => {
          const text = fmtLpVal(lp, lpKey);
          const body = text
            ? text.split('\n').filter(Boolean).map((line) => `<p class="cg-lp-body">${esc(line)}</p>`).join('')
            : '<p class="cg-lp-body cg-lp-empty">Not rolled yet — click Roll to generate.</p>';
          const addBtn = (stKey === 'lifepath_enemies' || stKey === 'lifepath_events') && text
            ? `<button type="button" class="ed-gear-btn" data-cg-lproll="${stKey}" data-cg-lpadd="1"${approved || pending ? ' disabled' : ''}>+ Add</button>`
            : '';
          return `<div class="cg-lp-item"><div class="cg-lp-head"><span class="cg-lp-title">${esc(label)}</span><span>${addBtn}<button type="button" class="ed-gear-btn" data-cg-lproll="${stKey}"${approved || pending ? ' disabled' : ''}>Roll</button></span></div>${body}</div>`;
        }).join('');
        bodyHtml = `<div class="ed-hud-panel cg-panel">
          <div class="cg-panel-head">
            <h2 class="char-sec-title">LIFEPATH TOOL (OPTIONAL)</h2>
          </div>
          <div class="cg-btn-stack">
            <button type="button" class="jb-btn yl" id="cg-lp-all"${approved || pending ? ' disabled' : ''}>Roll All Lifepath</button>
            <button type="button" class="jb-btn pk" id="cg-lp-clear"${approved || pending ? ' disabled' : ''}>Clear</button>
          </div>
          <div class="cg-lp-list">${lpRows}</div>
        </div>
        <div class="ed-hud-panel cg-panel">
          <div class="cg-panel-head">
            <h2 class="char-sec-title">BACKGROUND (+BG)</h2>
            <span id="cg-bg-cnt" class="cg-bg-cnt">${bgVal.trim().length} / 80 MIN</span>
          </div>
          <textarea id="cg-bg-in" class="cg-textarea" rows="5" minlength="80" placeholder="Write your runner's background (minimum 80 characters) before submitting...">${esc(bgVal)}</textarea>
          <div class="cg-btn-row cg-btn-mt">
            <button type="button" class="jb-btn yl" id="cg-bg-save"${approved || pending ? ' disabled' : ''}>Save Background</button>
            <button type="button" class="jb-btn pk" data-cg-submit="1"${approved || pending ? ' disabled' : ''}>${pending ? 'Pending Review' : 'Submit for Approval'}</button>
          </div>
        </div>`;
      }

      const navFooter = `<div class="cg-nav-row">
        ${prevStep ? `<button type="button" class="jb-btn" data-cg-step="${prevStep}">&lsaquo; Previous Step</button>` : '<span></span>'}
        ${nextStep ? `<button type="button" class="jb-btn yl" data-cg-step="${nextStep}">Next Step &rsaquo;</button>` : '<span></span>'}
      </div>`;

      if (app) {
        app.innerHTML = `${topBar}${stepperHtml}${bodyHtml}${navFooter}`;
      }
    }

    cg.addEventListener('input', (e) => {
      if (e.target.id === 'cg-skill-filter') {
        skillFilter = e.target.value;
        const pos = e.target.selectionStart || skillFilter.length;
        renderCg().then(() => {
          const el = $('#cg-skill-filter');
          if (el) { el.focus(); el.setSelectionRange(pos, pos); }
        });
      } else if (e.target.id === 'cg-bg-in') {
        const cnt = $('#cg-bg-cnt');
        if (cnt) cnt.textContent = `${e.target.value.trim().length} / 80 MIN`;
      }
    });

    cg.addEventListener('change', (e) => {
      if (e.target.id === 'cg-chrome-cat') {
        chromeCat = e.target.value;
        renderCg();
      }
    });

    cg.addEventListener('click', async (e) => {
      const stepBtn = e.target.closest('[data-cg-step]');
      if (stepBtn) {
        curStep = stepBtn.dataset.cgStep;
        const stageMap = { bio: 'role_select', stats: 'stats', skills: 'skills', chrome: 'cyberware', gear: 'equipment', bg: 'review' };
        if (stageMap[curStep]) {
          await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'stage', value: stageMap[curStep] }) });
        }
        return renderCg();
      }
      const s = e.target.closest('[data-cg-start]');
      if (s) {
        const m = s.dataset.cgStart;
        const r1 = await api('/api/v1/cpr/chargen/start', { method: 'POST', body: '{}' });
        if (!r1.ok && r1.status !== 409) {
          toast(r1.data?.error || 'Could not start chargen');
          return renderCg();
        }
        const r2 = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'method', value: m }) });
        if (!r2.ok) toast(r2.data?.error || 'Could not set method');
        curStep = 'bio';
        return renderCg();
      }
      const rl = e.target.closest('[data-cg-role]');
      if (rl) {
        const r = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'role', value: rl.dataset.cgRole }) });
        if (!r.ok) toast(r.data?.error || 'Could not set role');
        else await api('/api/edgerunners/chargen/apply-kit', { method: 'POST', body: '{}' });
        return renderCg();
      }
      if (e.target.closest('#cg-lang-roll')) {
        const pick = LANGS[Math.floor(Math.random() * LANGS.length)];
        const inp = $('#cg-lang-in');
        if (inp) inp.value = pick;
        const r = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'language', value: pick }) });
        toast(r.ok ? `Rolled & saved: ${pick}` : (r.data?.error || 'Save failed'));
        return renderCg();
      }
      if (e.target.closest('#cg-lang-save')) {
        const lang = ($('#cg-lang-in')?.value || '').trim();
        if (!lang) { toast('Enter a native language (not Streetslang).'); return; }
        const r = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'language', value: lang }) });
        toast(r.ok ? 'Language saved.' : (r.data?.error || 'Save failed'));
        return renderCg();
      }
      const st = e.target.closest('[data-cg-stat]');
      if (st) {
        const r = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'stat', stat: st.dataset.cgStat, value: Number(st.dataset.cgVal) }) });
        if (!r.ok) toast(r.data?.error || 'Stat update rejected');
        return renderCg();
      }
      const rollBtn = e.target.closest('[data-cg-roll]');
      if (rollBtn) {
        const role = rollBtn.dataset.cgRoll || 'solo';
        const r = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'role', value: role }) });
        if (r.ok) await api('/api/edgerunners/chargen/apply-kit', { method: 'POST', body: '{}' });
        toast(r.ok ? 'Stats & kit rolled.' : (r.data?.error || 'Roll failed'));
        return renderCg();
      }
      const skBtn = e.target.closest('[data-cg-skill]');
      if (skBtn) {
        const r = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'skill', skill: skBtn.dataset.cgSkill, value: Number(skBtn.dataset.cgSval) }) });
        if (!r.ok) toast(r.data?.error || 'Skill update rejected');
        return renderCg();
      }
      const chBtn = e.target.closest('[data-cg-chrome]');
      if (chBtn) {
        const r = await api('/api/edgerunners/chargen/chrome', { method: 'POST', body: JSON.stringify({ action: chBtn.dataset.cgChrome, value: chBtn.dataset.cgItem }) });
        toast(r.ok ? 'Cyberware updated.' : (r.data?.error || r.data?.msg || 'Chrome action failed'));
        return renderCg();
      }
      const rsBtn = e.target.closest('[data-cg-reset-stage]');
      if (rsBtn) {
        const st = rsBtn.dataset.cgResetStage;
        if (!confirm(`Reset ${st === 'chrome' ? 'cyberware' : 'equipment'} stage?`)) return;
        const r = await api('/api/edgerunners/chargen/reset-stage', { method: 'POST', body: JSON.stringify({ stage: st }) });
        toast(r.ok ? `${st === 'chrome' ? 'Cyberware' : 'Equipment'} reset.` : (r.data?.error || r.data?.msg || 'Reset failed'));
        return renderCg();
      }
      const grBtn = e.target.closest('[data-cg-gear]');
      if (grBtn) {
        await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'stage', value: 'equipment' }) });
        const r = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'gear', action: grBtn.dataset.cgGear, value: grBtn.dataset.cgItem }) });
        toast(r.ok ? 'Equipment updated.' : (r.data?.error || 'Equipment action failed'));
        return renderCg();
      }
      const lpBtn = e.target.closest('[data-cg-lproll]');
      if (lpBtn) {
        const append = lpBtn.dataset.cgLpadd === '1';
        const r = await api('/api/edgerunners/chargen/lifepath', { method: 'POST', body: JSON.stringify({ action: 'roll', stage: lpBtn.dataset.cgLproll, append }) });
        toast(r.ok ? 'Lifepath rolled.' : (r.data?.error || 'Lifepath roll failed'));
        return renderCg();
      }
      const lpAllBtn = e.target.closest('#cg-lp-all');
      if (lpAllBtn) {
        lpAllBtn.disabled = true;
        lpAllBtn.textContent = 'Rolling...';
        for (const [stKey] of LP_STAGES) {
          await api('/api/edgerunners/chargen/lifepath', { method: 'POST', body: JSON.stringify({ action: 'roll', stage: stKey, append: false }) });
        }
        toast('Full lifepath rolled.');
        return renderCg();
      }
      if (e.target.closest('#cg-lp-clear')) {
        const r = await api('/api/edgerunners/chargen/lifepath', { method: 'POST', body: JSON.stringify({ action: 'clear' }) });
        toast(r.ok ? 'Lifepath cleared.' : (r.data?.error || 'Clear failed'));
        return renderCg();
      }
      if (e.target.closest('#cg-bg-save')) {
        const text = ($('#cg-bg-in')?.value || '').trim();
        const r = await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'notes', value: text }) });
        toast(r.ok ? 'Background saved.' : (r.data?.error || 'Save failed'));
        return;
      }
      if (e.target.closest('[data-cg-submit]')) {
        const lang = ($('#cg-lang-in')?.value || '').trim();
        if (lang) {
          await api('/api/v1/cpr/chargen/set', { method: 'POST', body: JSON.stringify({ field: 'language', value: lang }) });
        }
        const notes = ($('#cg-bg-in')?.value || '').trim();
        const r = await api('/api/v1/cpr/chargen/submit', { method: 'POST', body: JSON.stringify({ notes }) });
        toast(r.ok ? 'Submitted for staff approval!' : (r.data?.error || 'Submit failed'));
        return renderCg();
      }
      if (e.target.closest('[data-cg-reset]')) {
        if (!confirm('Restart runner creation? This wipes your current chargen draft.')) return;
        const r = await api('/api/edgerunners/chargen/reset', { method: 'POST', body: '{}' });
        curStep = 'bio';
        toast(r.ok ? 'Chargen reset.' : (r.data?.msg || 'Reset failed'));
        return renderCg();
      }
    });
    renderCg();
  }

  // ---- Messages (2-pane threaded view, /api/v1/mail/*) ----
  async function initMessages() {
    const mv = $('#msgview');
    if (!mv) return;
    const groupsEl = $('#mg-groups');
    const paneEl = $('#mg-pane');
    const cntEl = $('#mg-count');
    let folder = 'inbox';
    let list = [];

    async function load() {
      const endpoint = folder === 'sent' ? '/api/v1/mail/sent' : '/api/v1/mail?folder=inbox';
      const r = await api(endpoint);
      list = Array.isArray(r.data) ? r.data : [];
      const unread = folder === 'inbox' ? list.filter((m) => !m.read).length : 0;
      if (cntEl) cntEl.textContent = folder === 'sent' ? `${list.length} SENT` : (unread ? `${unread} UNREAD` : 'ALL READ');
      if (groupsEl) {
        groupsEl.innerHTML = list.length
          ? `<ul class="mg-rows" style="list-style:none;padding:0;margin:0;display:grid;gap:6px">${list.map((m, i) => `<li><button type="button" class="mg-row${!m.read && folder === 'inbox' ? ' unread' : ''}" data-mg-idx="${i}" style="width:100%;text-align:left;padding:10px;background:#070c18;border:1px solid rgba(0,240,255,.28);color:#fff;cursor:pointer"><div style="display:flex;justify-content:space-between;font:600 11px var(--mono);color:var(--c)"><span>${esc(folder === 'sent' ? (Array.isArray(m.to) ? m.to.join(', ') : m.to) : (m.fromName || m.from || 'Unknown'))}</span><span>${!m.read && folder === 'inbox' ? 'NEW' : ''}</span></div><div style="font:600 13px var(--hd);margin-top:3px">${esc(m.subject || '(no subject)')}</div></button></li>`).join('')}</ul>`
          : '<p class="ed-sheet-empty">No messages.</p>';
      }
    }

    function openCompose(to = '', subj = '') {
      if (!paneEl) return;
      paneEl.innerHTML = `<h2 class="char-sec-title">NEW MESSAGE</h2>
        <form id="mg-comp-form" style="display:grid;gap:10px">
          <input name="to" value="${esc(to)}" placeholder="Recipient handle" required style="padding:9px 11px;background:#05040a;border:1px solid rgba(0,240,255,.4);color:#fff;font:13px var(--mono)">
          <input name="subject" value="${esc(subj)}" placeholder="Subject" required style="padding:9px 11px;background:#05040a;border:1px solid rgba(0,240,255,.4);color:#fff;font:13px var(--mono)">
          <textarea name="body" rows="6" placeholder="Message body..." required style="padding:9px 11px;background:#05040a;border:1px solid rgba(0,240,255,.4);color:#fff;font:13px var(--mono)"></textarea>
          <div><button type="submit" class="jb-btn yl">Send Mail</button></div>
        </form>`;
    }

    mv.addEventListener('click', async (e) => {
      const f = e.target.closest('[data-mg-folder]');
      if (f) { folder = f.dataset.mgFolder; return load(); }
      if (e.target.closest('#mg-new-btn')) return openCompose();
      const row = e.target.closest('[data-mg-idx]');
      if (row) {
        const m = list[Number(row.dataset.mgIdx)];
        if (!m || !paneEl) return;
        const sender = m.fromName || m.from || 'Unknown';
        paneEl.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;border-bottom:1px solid rgba(0,240,255,.25);padding-bottom:10px;margin-bottom:14px">
          <div><h2 class="char-sec-title" style="margin:0;border:0;padding:0">${esc(m.subject || '(no subject)')}</h2><div style="font:12px var(--mono);color:var(--c)">From: ${esc(sender)}</div></div>
          <div style="display:flex;gap:8px">
            <button type="button" class="jb-btn yl" data-mg-reply="${esc(sender)}" data-mg-subj="${esc('Re: ' + (m.subject || ''))}">Reply</button>
            <button type="button" class="jb-btn pk" data-mg-del="${esc(m.id)}">Delete</button>
          </div>
        </div>
        <div style="white-space:pre-wrap;font:13.5px/1.6 var(--mono);color:var(--ink)">${esc(m.body || m.message || '')}</div>`;
        if (folder === 'inbox' && !m.read && m.id) {
          await api('/api/v1/mail/' + encodeURIComponent(m.id), { method: 'PATCH', body: JSON.stringify({ read: true }) });
          m.read = true;
        }
        return;
      }
      const rep = e.target.closest('[data-mg-reply]');
      if (rep) return openCompose(rep.dataset.mgReply, rep.dataset.mgSubj);
      const del = e.target.closest('[data-mg-del]');
      if (del) {
        await api('/api/v1/mail/' + encodeURIComponent(del.dataset.mgDel), { method: 'DELETE' });
        toast('Message deleted.');
        if (paneEl) paneEl.innerHTML = '<p class="ed-sheet-empty">Select a conversation.</p>';
        return load();
      }
    });
    mv.addEventListener('submit', async (e) => {
      const f = e.target.closest('#mg-comp-form');
      if (!f) return;
      e.preventDefault();
      const fd = new FormData(f);
      const r = await api('/api/v1/mail', {
        method: 'POST',
        body: JSON.stringify({ to: [String(fd.get('to') || '').trim()], subject: String(fd.get('subject') || ''), body: String(fd.get('body') || '') }),
      });
      toast(r.ok ? 'Mail sent.' : (r.data.error || 'Failed to send mail.'));
      if (r.ok && paneEl) paneEl.innerHTML = '<p class="ed-sheet-empty">Message transmitted.</p>';
      load();
    });
    load();
  }

  // ---- Player Requests (/api/v1/jobs/*, +requests) ----
  async function initJobs() {
    const jv = $('#jobsview');
    if (!jv) return;
    const app = $('#jb-app');
    const cnt = $('#jb-count');
    const myId = jv.dataset.userId || '';
    let statusFilter = 'open';
    let showNew = false;
    let selectedId = '';
    let requests = [];

    function renderDetail(j) {
      const det = $('#jb-detail');
      if (!det || !j) return;
      const comments = (j.comments || []).map((c) => `<div class="jb-comment"><div class="jb-comment-author">${esc(c.authorName || c.author || 'Staff')}</div><div class="jb-comment-body">${esc(c.text || c.body || '')}</div></div>`).join('');
      det.innerHTML = `<div class="ed-hud-panel jb-panel">
        <h2 class="char-sec-title">#${esc(j.number ?? j.id)} — ${esc(j.title || '')}</h2>
        <p class="jb-desc">${esc(j.description || '')}</p>
        <div class="jb-comments">${comments || '<p class="ed-sheet-empty">No comments yet.</p>'}</div>
        <form id="jb-comment-form" class="jb-comment-form" data-jb-id="${esc(j.number ?? j.id)}">
          <input name="text" class="jb-field jb-comment-in" placeholder="Add a reply..." required>
          <button type="submit" class="jb-btn yl">Reply</button>
        </form>
      </div>`;
    }

    function renderList() {
      if (!app) return;
      const isClosed = (s) => s === 'closed' || s === 'resolved';
      const filtered = requests.filter((j) => {
        const st = String(j.status || 'new').toLowerCase();
        if (statusFilter === 'open') return !isClosed(st);
        if (statusFilter === 'closed') return isClosed(st);
        return true;
      });
      if (cnt) cnt.textContent = `${filtered.length} ${statusFilter.toUpperCase()}`;
      const filters = ['open', 'closed', 'all'].map((k) => `<button type="button" class="jb-btn${statusFilter === k ? ' yl' : ''}" data-jb-status="${k}">${k.toUpperCase()}</button>`).join('');
      const newForm = showNew
        ? `<div class="ed-hud-panel jb-panel" style="margin-bottom:14px">
            <h2 class="char-sec-title">SUBMIT +REQUEST</h2>
            <form id="jb-new-form" class="jb-form">
              <input name="title" class="jb-field" placeholder="Request title..." required>
              <select name="category" class="jb-field">
                <option value="request">GENERAL REQUEST</option>
                <option value="chargen">CHARGEN / SHEET</option>
                <option value="scene">SCENE / PLOT</option>
                <option value="bug">BUG REPORT</option>
                <option value="other">OTHER</option>
              </select>
              <textarea name="description" class="jb-field" rows="4" placeholder="Describe what you need..." required></textarea>
              <div class="jb-filters">
                <button type="submit" class="jb-btn yl">Submit Request</button>
                <button type="button" class="jb-btn pk" id="jb-new-cancel">Cancel</button>
              </div>
            </form>
          </div>`
        : '';
      const rows = filtered.map((j) => `<li><div class="ed-chip-row jb-row-click" data-jb-open="${esc(j.number ?? j.id)}"><span class="ed-chip-name">#${esc(j.number ?? j.id)} ${esc(j.title || '')}</span><span class="ed-chip-meta">${esc(String(j.category || j.bucket || 'request').toUpperCase())} <b>${esc(String(j.status || 'NEW').toUpperCase())}</b></span></div></li>`).join('');
      app.innerHTML = `<div class="jb-toolbar"><div class="jb-filters">${filters}</div><button type="button" class="jb-btn yl" id="jb-new-toggle">+ New Request</button></div>${newForm}<div class="ed-hud-panel jb-panel">${rows ? `<ul class="ed-chip-list">${rows}</ul>` : '<p class="ed-sheet-empty">No requests found.</p>'}</div><div id="jb-detail" class="jb-detail"></div>`;
    }

    async function load() {
      const q = myId ? '?submittedBy=' + encodeURIComponent(myId) : '';
      const r = await api('/api/v1/jobs' + q);
      requests = Array.isArray(r.data) ? r.data : [];
      renderList();
      if (selectedId) {
        const cur = await api('/api/v1/jobs/' + encodeURIComponent(selectedId));
        if (cur.ok && cur.data) renderDetail(cur.data);
      }
    }

    jv.addEventListener('click', async (e) => {
      const sf = e.target.closest('[data-jb-status]');
      if (sf) { statusFilter = sf.dataset.jbStatus; renderList(); return; }
      if (e.target.closest('#jb-new-toggle')) { showNew = !showNew; renderList(); return; }
      if (e.target.closest('#jb-new-cancel')) { showNew = false; renderList(); return; }
      const op = e.target.closest('[data-jb-open]');
      if (op) {
        selectedId = op.dataset.jbOpen;
        const r = await api('/api/v1/jobs/' + encodeURIComponent(selectedId));
        if (r.ok && r.data) renderDetail(r.data);
      }
    });
    jv.addEventListener('submit', async (e) => {
      const nf = e.target.closest('#jb-new-form');
      if (nf) {
        e.preventDefault();
        const fd = new FormData(nf);
        const r = await api('/api/v1/jobs', {
          method: 'POST',
          body: JSON.stringify({
            title: String(fd.get('title') || '').trim(),
            category: String(fd.get('category') || 'request'),
            description: String(fd.get('description') || '').trim(),
          }),
        });
        toast(r.ok ? 'Request submitted.' : (r.data.error || 'Failed to submit request.'));
        if (r.ok) {
          showNew = false;
          selectedId = String(r.data?.number ?? r.data?.id ?? '');
          await load();
        }
        return;
      }
      const f = e.target.closest('#jb-comment-form');
      if (!f) return;
      e.preventDefault();
      const text = String(new FormData(f).get('text') || '').trim();
      const r = await api('/api/v1/jobs/' + encodeURIComponent(f.dataset.jbId) + '/comment', { method: 'POST', body: JSON.stringify({ text }) });
      toast(r.ok ? 'Reply added.' : (r.data.error || 'Failed'));
      if (r.ok) { f.reset(); load(); }
    });
    load();
  }

  function boot() {
    initBoot();
    initAuth();
    initSheet();
    initPlay();
    initDeck();
    initChargen();
    initMessages();
    initJobs();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

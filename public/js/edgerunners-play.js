/* Edgerunners MediaWiki Play Client, Matrix AR Overlay, Netrun, Cyberdeck & Messages (1:1 erm parity) */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const WS_URL = (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws';
  const NET_NAME = 'Matrix';

  // ---- Sanitizer (erClean) ----
  const ER_TAGS = new Set(['DIV', 'SPAN', 'P', 'B', 'I', 'EM', 'STRONG', 'SMALL', 'BR', 'UL', 'OL', 'LI', 'A', 'BUTTON', 'CODE', 'PRE', 'KBD', 'H3', 'H4', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'HR']);
  const ER_DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'SVG', 'MATH', 'NOSCRIPT', 'LINK', 'META', 'TITLE', 'FORM', 'INPUT', 'TEXTAREA', 'SELECT', 'IMG', 'VIDEO', 'AUDIO']);
  const ER_DATA = new Set(['from', 'cmd', 'name', 'area', 'tag', 'skill', 'dv', 'total', 'result', 'who', 'time', 'img', 'sig', 'enc', 'ice', 'atk', 'def', 'dmg', 'hp', 'black', 'arch', 'floor', 'kind', 'subj', 'access', 'opt', 'label', 'hint', 'node', 'off', 'idx', 'turn', 'actions', 'armor', 'shield', 'flak', 'cleared', 'slid', 'cargo', 'floors']);
  const ER_CLS = /^(er-[a-z0-9-]+|mine|ok|info|fail|crit|used|picked)$/;

  function erClean(html) {
    const src = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html').body;
    const out = document.createDocumentFragment();
    const walk = (from, to) => {
      for (const n of [...from.childNodes]) {
        if (n.nodeType === 3) { to.append(n.textContent); continue; }
        if (n.nodeType !== 1) continue;
        const t = n.tagName;
        if (!ER_TAGS.has(t)) { if (!ER_DROP.has(t)) walk(n, to); continue; }
        const el = document.createElement(t.toLowerCase());
        for (const a of [...n.attributes]) {
          const k = a.name.toLowerCase(), v = a.value;
          if (k === 'class') { const c = v.split(/\s+/).filter((x) => ER_CLS.test(x)); if (c.length) el.className = c.join(' '); }
          else if (k.startsWith('data-') && ER_DATA.has(k.slice(5))) el.setAttribute(k, v.slice(0, 500));
          else if (k === 'title' || k === 'colspan' || k === 'rowspan') el.setAttribute(k, v.slice(0, 200));
          else if (k === 'href' && t === 'A' && /^(https?:\/\/|#[a-z0-9-]+$|\/)/i.test(v.trim())) el.setAttribute('href', v.trim());
        }
        if (t === 'BUTTON') el.type = 'button';
        walk(n, el);
        to.append(el);
      }
    };
    walk(src, out);
    return out;
  }

  function netSigEl(n) {
    const q = Math.max(1, Math.min(4, parseInt(n, 10) || 4));
    const s = mk('span', 'sig s' + q);
    s.setAttribute('aria-label', 'Signal ' + q + ' of 4');
    for (let i = 0; i < 4; i++) s.append(mk('i', ''));
    return s;
  }

  const AVATARS = new Map();
  function avSet(name, url) {
    if (!name) return;
    const valid = /^(\/images\/|https?:\/\/)/i.test(String(url || ''));
    if (valid) AVATARS.set(String(name).toLowerCase(), String(url));
    if (String(name).toLowerCase() === plMe().toLowerCase()) {
      const ini = String(name).slice(0, 2).toUpperCase();
      document.querySelectorAll('#ubtn .ava, #udrop .uhead .ava').forEach((el) => {
        el.innerHTML = valid ? `<img src="${esc(url)}" alt="">` : `<i class="ava-i">${esc(ini)}</i>`;
      });
    }
  }
  function avGet(name) {
    const k = String(name || '').toLowerCase();
    if (!k) return '';
    if (AVATARS.has(k)) return AVATARS.get(k);
    if (k === plMe().toLowerCase() && /^(\/images\/|https?:\/\/)/i.test(CHR.avatar || '')) return CHR.avatar;
    return '';
  }
  function mkAv(name) {
    const av = mk('div', 'er-cav');
    av.setAttribute('aria-hidden', 'true');
    const url = avGet(name);
    if (url) {
      av.classList.add('has-img');
      const im = document.createElement('img');
      im.src = url; im.alt = ''; im.loading = 'lazy';
      av.append(im);
    } else {
      av.append(mk('span', '', String(name || '??').slice(0, 2).toUpperCase()));
    }
    return av;
  }

  function erDecorate(el) {
    if (el.nodeType !== 1) return el;
    const d = el.dataset;
    const from = d.from || '';
    const mine = el.classList.contains('mine') || (!!from && from.toLowerCase() === plMe().toLowerCase());
    if (el.matches('.er-say, .er-msg')) {
      el.classList.toggle('mine', mine);
      const parts = [...el.children].filter((c) => c.tagName === 'P');
      const groups = parts.length ? parts.map((p) => [...p.childNodes]) : [[...el.childNodes]];
      el.textContent = '';
      const who = mk('span', 'er-who', mine ? 'You' : from);
      if (d.time) who.append(mk('small', '', d.time));
      el.append(mkAv(mine ? plMe() : from), who);
      groups.forEach((g) => {
        const b = mk('div', 'er-b'), bt = mk('div', 'er-bt');
        bt.append(...g); b.append(bt); el.append(b);
      });
    } else if (el.matches('.er-pose')) {
      el.classList.toggle('mine', mine);
      const first = el.firstChild;
      if (first && first.nodeType === 3 && from && first.textContent.startsWith(from)) {
        first.textContent = first.textContent.slice(from.length);
      }
      const pb = mk('div', 'er-pb');
      if (from) pb.append(mk('span', 'er-pn', from));
      pb.append(...el.childNodes);
      el.append(mkAv(mine ? plMe() : from), pb);
    } else if (el.matches('.er-room')) {
      const h = mk('div', 'er-rh');
      h.append(mk('b', '', d.name || 'Somewhere'));
      if (d.area) h.append(mk('span', '', d.area));
      el.prepend(h);
      const imgUrl = d.img || '';
      if (/^(\/images\/|https?:\/\/)/i.test(imgUrl)) {
        const fig = mk('figure', 'er-rimg'), im = document.createElement('img');
        im.src = imgUrl; im.alt = d.name || 'Location'; im.loading = 'lazy';
        fig.append(im);
        const cam = mk('span', 'er-cam', 'CAM ' + String((d.name || '').length % 9 + 1).padStart(2, '0') + ' \u25CF LIVE');
        fig.append(cam);
        el.prepend(fig);
        el.classList.add('has-img');
      }
    } else if (el.matches('.er-ooc')) {
      if (from) el.prepend(mk('b', '', from + ' '));
    } else if (el.classList.contains('er-sys')) {
      const body = mk('span', ''); body.append(...el.childNodes);
      el.append(mk('span', 'er-tag', (d.tag || 'SYS').toUpperCase()), body);
    } else if (el.classList.contains('er-roll')) {
      const h = mk('div', 'er-rh');
      h.append(mk('b', '', d.who || 'Roll'), mk('span', '', (d.skill || '') + (d.dv ? ' vs DV ' + d.dv : '')), mk('strong', d.result || '', (d.total || '') + (d.result ? ' · ' + d.result.toUpperCase() : '')));
      el.prepend(h);
    } else if (el.classList.contains('er-net-msg')) {
      const isMail = d.kind === 'mail';
      el.classList.add('er-net');
      if (isMail) el.classList.add('is-mail');
      const mine = el.classList.contains('mine') || (!!d.from && d.from.toLowerCase() === plMe().toLowerCase());
      if (mine) el.classList.add('mine');
      const h = mk('div', 'nh');
      h.append(mk('span', 'ntag', isMail ? '@MAIL' : '@PAGE'), mk('b', 'nname', mine && d.name ? ('YOU > @' + d.name) : (d.from || 'UNKNOWN')), netSigEl(d.sig || 4));
      if (d.enc) h.append(mk('span', 'nenc', d.enc === 'open' ? 'UNSIGNED' : 'ENCRYPTED'));
      if (d.time) h.append(mk('small', 'ntime', d.time));
      const body = mk('div', 'nb'); body.append(...el.childNodes);
      el.append(h);
      if (d.subj) el.append(mk('div', 'nsubj', 'RE // ' + d.subj));
      el.append(body);
      if (!mine && d.from) {
        const b = mk('button', 'nrep', 'Reply'); b.type = 'button'; b.dataset.netreply = d.from;
        if (isMail) b.dataset.netmail = d.subj || '';
        el.append(b);
      }
    } else if (el.classList.contains('er-net-ice')) {
      const black = d.black === '1', hit = d.result === 'bad';
      if (black) el.classList.add('black');
      if (hit) el.classList.add('hit');
      const h = mk('div', 'nh');
      h.append(mk('span', 'ntag', black ? 'BLACK ICE' : 'ICE'), mk('b', 'nname', d.ice || 'ICE'), mk('small', '', (hit ? 'HIT ' + (d.dmg || 0) + ' DMG' : 'MISS') + (d.hp ? ' · HP ' + d.hp : '')));
      const body = mk('div', 'nb'); body.append(...el.childNodes);
      el.append(h, body);
    } else if (el.classList.contains('er-net-act')) {
      const h = mk('div', 'nh');
      h.append(mk('span', 'ntag', (d.skill || 'NET').toUpperCase()), mk('b', 'nname', d.area || ''), mk('small', d.result || '', `${d.total || ''} vs DV ${d.dv || ''} · ${(d.result || '').toUpperCase()}`));
      const body = mk('div', 'nb'); body.append(...el.childNodes);
      el.append(h, body);
    } else if (el.classList.contains('er-net-sys')) {
      const body = mk('span', ''); body.append(...el.childNodes);
      el.append(mk('span', 'ntag', (d.tag || NET_NAME).toUpperCase()), body);
    } else if (el.classList.contains('er-net-list')) {
      const lis = [...el.querySelectorAll('li')];
      const h = mk('div', 'nh');
      h.append(mk('span', 'ntag', NET_NAME.toUpperCase()), mk('b', 'nname', 'NETWORKS'), mk('span', 'nsub', d.area || ''), mk('small', '', lis.length + ' IN RANGE'));
      el.prepend(h);
      lis.forEach((li) => {
        const ld = li.dataset, nm = ld.name || '', acc = ld.access || 'public';
        const note = li.textContent.trim(); li.textContent = '';
        const info = mk('div', 'nli');
        info.append(mk('b', 'nname', nm), mk('span', 'nacc ' + acc, acc.toUpperCase()), netSigEl(ld.sig || 3));
        if (ld.dv) info.append(mk('small', '', 'DV ' + ld.dv + (ld.floor ? ' · ' + ld.floor + ' floors' : '')));
        if (note) info.append(mk('p', '', note));
        const acts = mk('div', 'nlb');
        if (acc === 'password') {
          const b1 = mk('button', '', 'Enter key'); b1.type = 'button'; b1.dataset.netkey = nm;
          const b2 = mk('button', 'hk', 'Hack in'); b2.type = 'button'; b2.dataset.nethack = nm;
          acts.append(b1, b2);
        } else {
          const b = mk('button', '', acc === 'public' ? 'Join' : 'Jack in'); b.type = 'button'; b.dataset.netjoin = nm; b.dataset.netacc = acc;
          acts.append(b);
        }
        li.append(info, acts);
      });
    } else if (el.classList.contains('er-net-scan')) {
      const lis = [...el.querySelectorAll('li')];
      const h = mk('div', 'nh');
      h.append(mk('span', 'ntag', NET_NAME.toUpperCase()), mk('b', 'nname', 'SCAN'), mk('span', 'nsub', d.area || ''), mk('small', '', lis.length + ' SIGNALS'));
      el.prepend(h);
      lis.forEach((li) => {
        const txt = li.textContent.trim(), tag = li.dataset.tag || 'NODE', dv = li.dataset.dv || '';
        li.dataset.netlook = txt.split('(')[0].trim(); li.tabIndex = 0;
        li.innerHTML = `<span class="ntag">${esc(tag)}</span><b>${esc(txt)}</b>${dv ? `<small>DV ${esc(dv)}</small>` : ''}`;
      });
    } else if (el.classList.contains('er-net-node')) {
      const h = mk('div', 'nh');
      h.append(mk('span', 'ntag', (d.kind || 'NODE').toUpperCase()), mk('b', 'nname', d.node || 'Device'));
      el.prepend(h);
      const opts = el.querySelector('ul');
      if (opts) {
        const wrap = mk('div', 'nopts');
        [...opts.querySelectorAll('li')].forEach((li, i) => {
          const b = mk('button', 'nopt'); b.type = 'button';
          if (li.dataset.opt === 'none') b.disabled = true;
          b.dataset.netopt = li.dataset.opt || ''; b.dataset.node = d.node || '';
          b.innerHTML = `<i>${i + 1}</i><span><b>${esc(li.dataset.label || li.textContent)}</b><small>${esc(li.dataset.hint || '')}</small></span>`;
          wrap.append(b);
        });
        opts.replaceWith(wrap);
      }
    }
    return el;
  }

  // ---- State ----
  const PL = { sock: null, authed: false, lastPageFrom: '', editChans: false, availChans: [], cur: 'room', mode: 'say', hist: [], hi: -1, ch: [{ k: 'room', label: 'Room', kind: 'room', alias: '', feed: [], unread: 0 }] };
  const CHR = { handle: 'Runner', role: 'Edgerunner', ability: 'Interface', rank: 4, hp: 40, max_hp: 40, eb: 0, emp: 6, max_emp: 6, avatar: '' };
  const NET = { on: false, net: '', mail: 0 };
  const ROOM = { name: 'Night City', dbref: '', area: 'Night City', avatar: '', here: [], exits: [], parsing: '' };
  let NR = null;
  const MAIL = [];
  let MG_SEL = '';

  const PL_CMDS = [
    ['cmd', '<raw mux command>', 'Send a base game or staff command directly'],
    ['r', '<text>', 'Quick-reply to last incoming page'],
    ['page', '<handle>=<text>', 'Send a quick page (or type @handle text)'],
    ['avatar', '[<target>=]<url|File:name|clear>', 'Set avatar image on yourself, room, exit, or object'],
    ['sheet', '', 'Your character sheet'], ['roll', '<skill> [vs <dv>]', 'Roll a skill or stat'],
    ['deck', '', 'Open your cyberdeck'], ['deck/buy', '<item>', 'Buy a program, hardware or deck'],
    ['deck/install', '<program>', 'Install program from stash'], ['deck/eject', '<program>', 'Eject program to stash'], ['deck/repair', '<program>', 'Repair derezzed program'],
    ['matrix/on', '', 'Link Matrix AR overlay'], ['matrix/off', '', 'Unlink Matrix AR overlay'],
    ['matrix/nets', '', 'List networks in range'], ['matrix/scan', '', 'Scan nearby nodes (free)'],
    ['matrix/look', '<node>', 'Inspect a node (free)'], ['matrix/join', '<network>', 'Join a network'],
    ['matrix/key', '<network>=<key>', 'Enter network password'], ['matrix/hack', '<network>', 'Crack network via Backdoor'],
    ['matrix/msg', '<handle>=<text>', 'Send AR Matrix message'], ['matrix/leave', '', 'Leave current network'],
    ['netrun/jack', '<network>', 'Jack into architecture'], ['netrun/status', '', 'Netrun status'],
    ['netrun/move', '<floor #>', 'Move to linked floor'], ['netrun/action', '<ability|program>', 'Use Interface ability or program'],
    ['netrun/endturn', '', 'End NET turn'], ['netrun/jack_out', '', 'Jack out safely'],
    ['shards', '', 'List physical data shards'], ['shard/price', '<#>=<eb>', 'Set markup price on shard'], ['sell', '', 'Sell shards to Johnson'],
    ['bbread', '', 'Read bulletin boards'], ['bbnext', '', 'Next unread board post']
  ];

  // Core-book Cyberdeck catalog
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
    nervescrub: ['Nervescrub', 'atk', 1, 100, 0, 0, 0, '-2 INT/REF/DEX', 'Lowers target INT, REF, and DEX by 2.'],
    poisonflatline: ['Poison Flatline', 'atk', 1, 100, 0, 0, 0, 'Destroys program', 'Destroys a random non-Black ICE program.'],
    superglue: ['Superglue', 'atk', 1, 100, 2, 0, 0, 'Target stuck', 'Target cannot progress deeper for 1d6 turns.'],
    vrizzbolt: ['Vrizzbolt', 'atk', 1, 50, 1, 0, 0, '1d6 + -1 ACT', '1d6 direct damage and -1 NET action next turn.'],
    asp: ['Asp', 'black', 2, 100, 2, 2, 15, 'Destroys program', 'Destroys a single program on target deck.'],
    giant: ['Giant', 'black', 2, 1000, 8, 4, 25, '3d6 + Jack Out', '3d6 meat dmg and forces unsafe Jack Out.'],
    hellhound: ['Hellhound', 'black', 2, 500, 6, 2, 20, '2d6 + ignite', '2d6 direct meat damage + ignites gear.'],
    kraken: ['Kraken', 'black', 2, 1000, 8, 4, 30, '3d6 + trapped', '3d6 meat dmg and traps runner on floor.'],
    liche: ['Liche', 'black', 2, 500, 6, 2, 25, '-1d6 INT/REF/DEX', 'Reduces INT, REF, and DEX by 1d6.'],
    raven: ['Raven', 'black', 2, 100, 4, 2, 15, 'Derezzes Defender', 'Derezzes a Defender and deals 1d6 meat dmg.'],
    scorpion: ['Scorpion', 'black', 2, 100, 2, 2, 15, '-1d6 MOVE', 'Reduces target MOVE by 1d6.'],
    skunk: ['Skunk', 'black', 2, 500, 4, 2, 10, '-2 Slide', 'Applies -2 penalty to Slide checks.'],
    wisp: ['Wisp', 'black', 2, 50, 4, 2, 15, '1d6 + -1 ACT', '1d6 meat dmg and -1 NET action next turn.'],
    backup: ['Backup Drive', 'hw', 2, 100, 0, 0, 0, 'Saves 1 program', 'Absorbs destruction of 1 derezzed program.'],
    dnalock: ['DNA Lock', 'hw', 2, 100, 0, 0, 0, 'Biometric lock', 'Locks cyberdeck to your biometrics.'],
    insulated: ['Insulated Wiring', 'hw', 1, 100, 0, 0, 0, 'Halves burn dmg', 'Halves fire/burn damage from Hellbolt/Hellhound.'],
    krash: ['KRASH Barrier', 'hw', 2, 100, 0, 0, 0, 'No forced out', 'Blocks forced Jack Out effects.'],
    range: ['Range Upgrade', 'hw', 1, 100, 0, 0, 0, 'Extends to 8m', 'Extends wireless access point range to 8m.'],
    selfdestruct: ['Self Destruct', 'hw', 2, 100, 0, 0, 0, 'Melts deck', 'Melts deck if tampered with by unauthorized user.'],
    standard: ['Standard', 'deck', 7, 500, 0, 0, 0, '7 slots', 'Standard quality cyberdeck (7 slots).'],
    excellent: ['Excellent', 'deck', 9, 1000, 0, 0, 0, '9 slots', 'Excellent quality cyberdeck (9 slots).']
  };
  const DK = { quality: 'standard', installed: [], stash: [], inv: [], filter: 'all', sel: 0, tab: 'stash', n: 0 };
  const DKC = {
    boost: ['Booster', 'Boosters'],
    def: ['Defender', 'Defenders'],
    atk: ['Attacker', 'Attackers'],
    black: ['Black ICE', 'Black ICE'],
    hw: ['Hardware', 'Hardware'],
    deck: ['Cyberdeck', 'Decks']
  };

  function renderChans() {
    const ul = $('#pl-chans'); if (!ul) return;
    const btn = $('#pl-ched');
    if (btn) btn.setAttribute('aria-expanded', String(!!PL.editChans));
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
      }).join('') + '<li><p class="pl-pnote">Toggle channels to join or leave via Comsys.</p></li>';
      return;
    }
    ul.innerHTML = PL.ch.map((c) => `<li><button type="button" class="pl-ch" data-ch="${esc(c.k)}" aria-current="${PL.cur === c.k}"><span class="k">${esc(c.kind)}</span><span class="n">${esc(c.label)}</span>${c.unread ? `<span class="u">${c.unread}</span>` : ''}</button></li>`).join('');
  }

  function plMe() {
    return CHR.handle || $('#playview')?.dataset.handle || (window.mw && window.mw.config && window.mw.config.get('wgUserName')) || 'Runner';
  }

  function plWire(cmd) {
    ROOM.parsing = '';
    if (PL.sock && PL.sock.readyState === 1) PL.sock.send(String(cmd).replace(/\r?\n/g, '%r') + '\n');
  }

  function plRenderSide() {
    const pv = $('#playview'); if (!pv) return;
    const me = plMe(), ini = me.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'ER';
    const live = !!(PL.sock && PL.sock.readyState === 1);
    const g = (l, max, cur, col) => `<div class="pl-g" style="--gc:${col}"><span>${l}</span><span class="bar"><i style="width:${Math.round(cur / Math.max(1, max) * 100)}%"></i></span><span class="v">${max}${cur !== max ? `<em>(${cur})</em>` : ''}</span></div>`;
    if ($('#pl-me')) {
      const avHtml = /^(\/images\/|https?:\/\/)/i.test(CHR.avatar || '') ? `<img src="${esc(CHR.avatar)}" alt="${esc(me)}">` : esc(ini);
      $('#pl-me').innerHTML = `<div><div class="top"><span class="av" aria-hidden="true">${avHtml}</span><span><span class="nm">${esc(me)}</span><span class="rl">${esc(CHR.role)} // ${esc(CHR.ability)} ${CHR.rank}</span></span></div>${g('HP', CHR.max_hp, CHR.hp, 'var(--g)')}${g('EMP', CHR.max_emp || CHR.emp, CHR.emp, 'var(--v)')}<div class="eb"><span>Eddies</span><b>${Number(CHR.eb || 0).toLocaleString('en-US')} eb</b></div><a class="sh" href="${esc(pv.dataset.sheetUrl || '#')}">Full sheet &rsaquo;</a></div>`;
    }
    if ($('#pl-mc')) {
      const mu = mgUnread();
      const lm = MAIL.filter((m) => m.dir !== 'out').sort((x, y) => y.at - x.at)[0];
      $('#pl-mc').innerHTML = `<div><h2 class="pl-h">Messages</h2><a href="${esc(pv.dataset.msgUrl || '#')}" data-open="mail"><span>Mail</span><b class="${mu ? '' : 'z'}">${mu}</b></a>${lm ? `<p class="last" title="${esc(lm.subject)}"><b>${esc(lm.from)}:</b> ${esc(lm.subject)}</p>` : ''}</div>`;
    }
    if ($('#pl-loc')) {
      const rLabel = (ROOM.name || $('#pl-c2')?.textContent || 'The Street') + (ROOM.dbref ? `(${ROOM.dbref})` : '');
      $('#pl-loc').innerHTML = `<div><span class="dist">${esc(ROOM.area || 'Night City')}</span><span class="rn">${esc(rLabel)}</span><div class="row"><span class="pl-pill">AR</span><span class="pl-pill link">${live ? 'LIVE' : 'OFFLINE'}</span></div><span class="clk" id="pl-clk"></span></div>`;
    }
    const clk = $('#pl-clk');
    if (clk) clk.textContent = 'NC TIME ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function syncRoomCardToFeed(lastRoom) {
    const roomTab = PL.ch.find((c) => c.k === 'room');
    if (!roomTab || !lastRoom) return;
    const clone = lastRoom.cloneNode(true);
    clone.querySelector('.er-rimg')?.remove();
    clone.querySelector('.er-rh')?.remove();
    clone.classList.remove('has-img');
    if (/^(\/images\/|https?:\/\/)/i.test(ROOM.avatar || '')) {
      clone.dataset.img = ROOM.avatar;
    }
    const html = clone.outerHTML;
    for (let i = roomTab.feed.length - 1; i >= 0; i--) {
      if (/class="[^"]*\ber-room\b/.test(roomTab.feed[i])) {
        roomTab.feed[i] = html;
        return;
      }
    }
  }

  function plRenderRoomExits(lastRoom) {
    if (!lastRoom) return;
    let exBox = lastRoom.querySelector('.er-exits');
    if (!ROOM.exits.length) {
      if (exBox) exBox.remove();
      syncRoomCardToFeed(lastRoom);
      return;
    }
    if (!exBox) {
      exBox = mk('div', 'er-exits');
      lastRoom.append(exBox);
    }
    exBox.innerHTML = ROOM.exits.map((ex) => `<button type="button" data-cmd="${esc(ex.cmd || ex.name)}">${esc(ex.name)}</button>`).join('');
    syncRoomCardToFeed(lastRoom);
  }

  function plRenderRoom() {
    if ($('#pl-c2')) $('#pl-c2').textContent = (ROOM.name || 'Night City') + (ROOM.dbref ? `(${ROOM.dbref})` : '');
    const roomTab = PL.ch.find((c) => c.k === 'room');
    if (roomTab) {
      const nextLabel = ROOM.name || 'Room';
      if (roomTab.label !== nextLabel) {
        roomTab.label = nextLabel;
        renderChans();
      }
    }
    const rooms = $('#pl-feed')?.querySelectorAll('.er-room');
    const lastRoom = rooms && rooms.length ? rooms[rooms.length - 1] : null;
    if (lastRoom && ROOM.name && (lastRoom.dataset.name || '').toLowerCase().startsWith(ROOM.name.toLowerCase())) {
      plRenderRoomExits(lastRoom);
    }
    plRenderSide();
    const hereEl = $('#pl-here');
    if (hereEl) {
      if (!ROOM.here.length) {
        hereEl.innerHTML = '<li><span class="pl-pnote">Nothing listed here.</span></li>';
      } else {
        const meLc = plMe().toLowerCase();
        hereEl.innerHTML = ROOM.here.map((item) => {
          const isMe = item.name.toLowerCase() === meLc;
          const av = /^(\/images\/|https?:\/\/)/i.test(item.avatar || '') ? `<img class="av" src="${esc(item.avatar)}" alt="">` : '';
          return `<li><button type="button" class="pl-pp${isMe ? ' me' : ''}" data-look="${esc(item.cmd || ('look ' + item.name))}"><b>${av}${esc(item.name)}</b>${item.dbref ? `<em>${esc(item.dbref)}</em>` : ''}</button></li>`;
        }).join('');
      }
    }
    const exEl = $('#pl-exits');
    if (exEl) {
      if (!ROOM.exits.length) {
        exEl.innerHTML = '<span class="pl-pnote">No obvious exits.</span>';
      } else {
        exEl.innerHTML = ROOM.exits.map((ex) => `<button type="button" data-exit="${esc(ex.cmd || ex.name)}">${esc(ex.name + (ex.dbref ? `(${ex.dbref})` : ''))}</button>`).join('');
      }
    }
  }

  function plFit() {
    const f = $('#pl-feed'), form = $('#pl-form'), pv = $('#playview');
    if (!f || !form || !pv) return;
    const keys = $('.pl-keys');
    const endEl = keys && keys.offsetParent ? keys : form;
    const fr = f.getBoundingClientRect();
    const below = endEl.getBoundingClientRect().bottom - fr.bottom;
    f.style.height = Math.max(120, Math.round(innerHeight - 20 - fr.top - below)) + 'px';
  }

  function updateBadges() {
    const b1 = $('#nav-mail-badge'), b3 = $('#ar-mail');
    if (b1) { b1.hidden = !NET.mail; b1.textContent = String(NET.mail); }
    if (b3) { b3.hidden = !NET.mail; b3.textContent = '@mail ' + NET.mail; }
    plRenderSide();
  }

  function netDecode(el, text) {
    if (reduce || !window.gsap || !window.ScrambleTextPlugin) { el.textContent = text; return; }
    window.gsap.registerPlugin(window.ScrambleTextPlugin);
    window.gsap.to(el, { duration: 0.9, ease: 'none', scrambleText: { text, chars: '01<>/\\[]{}=+*#', revealDelay: 0.12, speed: 0.9 } });
  }

  function showToast(cls, tag, title, body, isMail, subj = '') {
    const fw = $('.pl-feedwrap');
    const box = $('#ar-toasts');
    if (!box || !fw) {
      const fb = $('#toast');
      if (fb) {
        fb.textContent = `${tag} ${title}: ${body}`;
        fb.classList.add('on');
        clearTimeout(fb._t);
        fb._t = setTimeout(() => fb.classList.remove('on'), 5000);
      }
      return;
    }
    fw.classList.add('ar');
    if (!NET.on) {
      NET.on = true;
      const strip = $('#ar-strip');
      if (strip && strip.hidden) {
        strip.hidden = false;
        $('#ar-name').innerHTML = '// <b>MATRIX</b> AR';
        $('#ar-node').textContent = NET.net || 'AR LINK';
        $('#ar-state').textContent = NR ? 'IN NETRUN' : 'AGENT ONLINE';
        plFit();
      }
    }
    const mail = !!isMail || cls === 'mail';
    const open = cls === 'warn' || cls === 'offline' || cls === 'away';
    const first = String(mail ? (subj || body || 'New mail') : (body || '')).slice(0, 140);
    const t = mk('div', 'ar-t' + (open ? ' warn' : '') + (mail ? ' mail' : ''));
    const h = mk('div', 'h');
    const badge = cls === 'offline' ? 'OFFLINE' : (cls === 'away' ? 'AWAY' : (open ? 'UNSIGNED' : 'ENCRYPTED'));
    h.append(
      mk('span', 'at', mail ? '@MAIL' : '@'),
      mk('b', '', title || 'unknown'),
      netSigEl(cls === 'offline' || cls === 'away' ? 1 : 4),
      mk('span', 'e', badge)
    );
    const x = mk('button', 'x', '\u00D7');
    x.type = 'button'; x.tabIndex = -1; x.dataset.artx = '1'; x.setAttribute('aria-label', 'Dismiss');
    x.onclick = () => t.remove();
    h.append(x);
    const p = mk('p', '');
    const acts = mk('div', 'acts');
    const rb = mk('button', '', 'Reply');
    rb.type = 'button'; rb.tabIndex = -1;
    rb.dataset.netreply = title || '';
    if (mail) rb.dataset.netmail = subj || '';
    rb.onclick = () => {
      t.remove();
      if (mail) {
        MG.compose = '';
        MG.sel = 'm:' + (title || '') + '|' + mgBase(subj).toLowerCase();
        const mu = $('#playview')?.dataset.msgUrl || '/index.php/Special:Messages';
        pjaxGo(mu);
      } else if ($('#pl-in')) {
        $('#pl-in').value = '@' + (title || '') + ' ';
        $('#pl-in').focus();
      }
    };
    acts.append(rb);
    t.append(h, p, acts, mk('i', 'bar'));
    box.prepend(t);
    while (box.children.length > 3) {
      const old = [...box.children].reverse().find((c) => !c.classList.contains('mail')) || box.lastChild;
      old.remove();
    }
    netDecode(p, first);
    let to = 0;
    const arm = (ms) => { clearTimeout(to); to = setTimeout(() => { if (t.isConnected) t.remove(); }, ms); };
    arm(8000);
    t.addEventListener('mouseenter', () => clearTimeout(to));
    t.addEventListener('mouseleave', () => arm(3000));
  }

  function nrRender() {
    const pn = $('#nr');
    if (!pn || !NR) return;
    pn.hidden = false;
    const curF = NR.floors.find((f) => f.idx === NR.cur);
    const maxCol = Math.max(1, ...NR.floors.map((f) => f.col || 1));
    const maxRow = Math.max(1, ...NR.floors.map((f) => f.row || 1));
    const posOf = (f) => ({ x: Math.round(((f.col - 0.5) / maxCol) * 100), y: Math.round(((f.row - 0.5) / maxRow) * 100) });

    let linesSvg = '';
    NR.floors.forEach((f) => {
      const a = posOf(f);
      (f.links || []).forEach((toIdx) => {
        if (toIdx <= f.idx) return;
        const t = NR.floors.find((x) => x.idx === toIdx);
        if (!t) return;
        const b = posOf(t);
        linesSvg += `<line x1="${a.x}%" y1="${a.y}%" x2="${b.x}%" y2="${b.y}%" stroke="rgba(0,240,255,.45)" stroke-width="2"/>`;
      });
    });

    const nodesHtml = NR.floors.map((f) => {
      const p = posOf(f);
      const cls = (f.idx === NR.cur ? ' cur' : '') + (NR.cleared.has(f.idx) ? ' clr' : '') + (f.ice && f.ice.hp > 0 ? ' ice' : '');
      const kind = String(f.kind || 'node').toUpperCase();
      return `<button type="button" class="mn${cls}" style="left:${p.x}%;top:${p.y}%" data-nrmove="${f.idx}"><i>${f.idx}</i><b>${esc(f.name || ('Floor ' + f.idx))}</b><small>${esc(kind)} DV${f.dv || 0}${f.ice ? ` · ${esc(f.ice.name)} ${f.ice.hp}` : ''}</small></button>`;
    }).join('');

    const exitsHtml = (curF ? (curF.links || []) : []).map((idx) => {
      const t = NR.floors.find((f) => f.idx === idx);
      return `<button type="button" data-nrmove="${idx}">Move to ${idx}${t ? ': ' + esc(t.name) : ''}</button>`;
    }).join('');

    const actsHtml = ['Scanner', 'Pathfinder', 'Backdoor', 'Slide', 'Control', 'Eye-Dee', 'Cloak', 'Virus', 'Zap', 'Armor', 'Shield', 'Flak', 'Sword', 'Banhammer'].map((a) => `<button type="button" class="nb-a" data-nract="${esc(a)}">${esc(a)}</button>`).join('');
    pn.innerHTML = `<div class="nr-h"><b>NETRUN // ${esc(NR.name)}</b><span>TURN ${NR.turn}</span><span>${NR.act} ACT</span><span class="nr-cg">CARGO ${NR.cargo}</span><button type="button" id="nr-tog" aria-label="Toggle Netrun">▾</button></div>` +
      `<div class="nr-b"><div class="nr-mapw" style="min-height:${Math.max(110, maxRow * 58)}px"><svg class="nr-svg" aria-hidden="true">${linesSvg}</svg>${nodesHtml}</div><div class="nr-t">${curF ? `<b>Floor ${curF.idx}: ${esc(curF.name || '')}</b> — ${esc(String(curF.kind || 'node').toUpperCase())} DV ${curF.dv || 0}${curF.ice ? ` // ICE: ${esc(curF.ice.name)} (${curF.ice.hp} REZ)` : ''}` : ''}</div><div class="nr-ex">${exitsHtml}</div><div class="nr-ab all">${actsHtml}</div><div class="nr-ft"><button type="button" id="nr-end">End turn</button><button type="button" class="out" id="nr-out">Jack out</button></div></div>`;
    plFit();
  }

  function plHydrateNetrun(el) {
    const d = el.dataset;
    const floors = (d.floors || '').split('|').filter(Boolean).map((raw) => {
      const [idx, kind, dv, links, col, row, name, ice, hp, black] = raw.split(':');
      return { idx: +idx, kind, dv: +dv, links: (links || '').split(',').filter(Boolean).map(Number), col: +col || 1, row: +row || 1, name, ice: ice ? { name: ice, hp: +hp || 0, black: black === '1' } : null };
    });
    NR = { name: d.arch || 'Architecture', cur: +d.floor || 1, turn: +d.turn || 1, act: +d.actions || 0, cleared: new Set((d.cleared || '').split(/\s+/).filter(Boolean).map(Number)), cargo: +(d.cargo || 0), floors };
    const strip = $('#ar-strip');
    if (strip) { strip.hidden = false; $('#ar-name').innerHTML = '// <b>MATRIX</b> AR'; $('#ar-node').textContent = NR.name; $('#ar-state').textContent = 'IN NETRUN'; }
    nrRender();
  }

  function plAtBottom(feed, tol = 28) {
    return !feed || (feed.scrollHeight - feed.scrollTop - feed.clientHeight <= tol);
  }
  function plClearUnread() {
    PL.unreadFeed = 0;
    const btn = $('#pl-latest');
    if (btn) btn.hidden = true;
  }
  function plBumpUnread(n = 1) {
    PL.unreadFeed = (PL.unreadFeed || 0) + n;
    const btn = $('#pl-latest');
    if (btn) {
      btn.innerHTML = `<span>&#9660; NEW SIGNAL</span><b>${PL.unreadFeed}</b>`;
      btn.hidden = false;
    }
  }

  function plPush(k, html) {
    const ch = PL.ch.find((c) => c.k === k) || PL.ch[0];
    ch.feed.push(html);
    if (ch.feed.length > 300) ch.feed.shift();
    const feed = $('#pl-feed');
    if (feed && PL.cur === ch.k) {
      const wasAtBottom = plAtBottom(feed);
      const frag = erClean(html);
      [...frag.children].forEach(erDecorate);
      feed.append(frag);
      if (wasAtBottom) {
        feed.scrollTop = feed.scrollHeight;
        plClearUnread();
      } else {
        plBumpUnread(1);
      }
    }
  }

  function plOnGmcp(pkg, json) {
    let data = null; try { data = json ? JSON.parse(json) : null; } catch (e) {}
    if (pkg === 'Mail.New' && data) {
      const nextId = MAIL.length ? Math.max(...MAIL.map((m) => m.id || 0)) + 1 : 1;
      const nextNum = MAIL.filter((m) => m.dir !== 'out').length + 1;
      MAIL.push({
        id: nextId,
        num: nextNum,
        from: data.from || 'System',
        dir: 'in',
        to: '',
        subject: data.subj || 'New Mail',
        at: Math.floor(Date.now() / 1000),
        read: 0,
        body: String(data.text || '').split(/\n+/)
      });
      mgBadges();
      if ($('#msgview')) { mgList(); mgPane(); }
      showToast('mail', '@MAIL', data.from || 'System', `${data.subj || ''}: ${data.text || ''}`, true, data.subj || '');
    } else if (pkg === 'Comm.Channels' && data) {
      PL.availChans = Array.isArray(data.available) ? data.available.map(String) : [];
      const joined = Array.isArray(data.joined) ? data.joined : [];
      const oldByKey = new Map(PL.ch.map((c) => [c.k, c]));
      const roomTab = oldByKey.get('room') || { k: 'room', label: ROOM.name || 'Room', kind: 'room', alias: '', feed: [], unread: 0 };
      roomTab.label = ROOM.name || roomTab.label || 'Room';
      const next = [roomTab];
      const seenNames = new Set();
      joined.forEach((j) => {
        const name = String(j.name || '');
        if (!name || seenNames.has(name.toLowerCase())) return;
        seenNames.add(name.toLowerCase());
        const k = 'chan:' + name;
        const prev = oldByKey.get(k);
        next.push({
          k,
          label: name,
          kind: 'chan',
          alias: String(j.alias || name.toLowerCase()),
          on: j.on !== false,
          feed: prev ? prev.feed : [],
          unread: prev ? prev.unread : 0
        });
      });
      PL.ch = next;
      if (!PL.ch.some((c) => c.k === PL.cur)) PL.cur = 'room';
      renderChans();
    } else if (pkg === 'Comm.Channel' && data) {
      const chName = String(data.channel || '');
      const from = String(data.from || '');
      const rawText = decodeEntities(String(data.text || '').replace(/[\uE000-\uF8FF]/g, '').replace(/\x1b\[[0-9;]*m/g, '')).replace(/%r/gi, '\n');
      const k = 'chan:' + chName;
      let tab = PL.ch.find((c) => c.k.toLowerCase() === k.toLowerCase());
      if (!tab) {
        tab = { k, label: chName, kind: 'chan', alias: chName.toLowerCase(), on: true, feed: [], unread: 0 };
        PL.ch.push(tab);
      }
      PL._lastChanAt = Date.now();
      PL._lastChanName = chName;
      const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      const stripped = rawText.replace(new RegExp('^\\[' + chName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\]\\s*', 'i'), '');
      const sayM = /^(.+?)\s+says,\s*["\u201c]([\s\S]*)["\u201d]$/i.exec(stripped);
      if (sayM) {
        const who = sayM[1].trim();
        plPush(tab.k, `<div class="er-say${who.toLowerCase() === plMe().toLowerCase() ? ' mine' : ''}" data-from="${esc(who)}" data-time="${now}">${esc(sayM[2])}</div>`);
      } else {
        plPush(tab.k, `<div class="er-pose${from.toLowerCase() === plMe().toLowerCase() ? ' mine' : ''}" data-from="${esc(from)}">${esc(stripped)}</div>`);
      }
      if (PL.cur !== tab.k) {
        tab.unread = (tab.unread || 0) + 1;
        renderChans();
      }
    } else if (pkg === 'Comm.Page' && data) {
      if (Date.now() - (PL._lastPageInAt || 0) < 800) return;
      const from = String(data.from || 'Page');
      const text = String(data.text || '');
      if (PL._suppressMailReadUntil && Date.now() < PL._suppressMailReadUntil) {
      if (/^(?:-{5,}|From:|Subject:|Date:|Status:|Message #\d+|MAIL:|You have \d+)/i.test(cleanText) || !cleanText.trim()) return;
    }
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      PL.lastPageFrom = from;
      PL._lastPageInAt = Date.now();
      showToast('page', '@PAGE', from, text, false);
      plPush(PL.cur, `<div class="er-net-msg" data-from="${esc(from)}" data-sig="4" data-time="${now}">${esc(text)}</div>`);
    } else if (pkg === 'Comm.Page.Sent' && data) {
      if (Date.now() - (PL._lastPageOutAt || 0) < 800) return;
      const to = String(data.to || '');
      const text = String(data.text || '');
      if (PL._suppressMailReadUntil && Date.now() < PL._suppressMailReadUntil) {
      if (/^(?:-{5,}|From:|Subject:|Date:|Status:|Message #\d+|MAIL:|You have \d+)/i.test(cleanText) || !cleanText.trim()) return;
    }
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      PL._lastPageOutAt = Date.now();
      plPush(PL.cur, `<div class="er-net-msg mine" data-from="${esc(plMe())}" data-name="${esc(to)}" data-sig="4" data-time="${now}">${esc(text)}</div>`);
    } else if (pkg === 'Comm.Page.Away' && data) {
      const to = String(data.to || 'Runner');
      const status = String(data.status || 'offline');
      const text = String(data.text || (status === 'away' ? 'Away' : 'User is offline.'));
      const body = status === 'away' ? text : 'User is offline.';
      const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      PL._lastPageAwayAt = Date.now();
      showToast(status === 'away' ? 'away' : 'offline', '@PAGE', to, body, false);
      plPush(PL.cur, `<div class="er-net-msg mine" data-from="${esc(plMe())}" data-name="${esc(to)}" data-sig="1" data-time="${now}">${esc(status === 'away' ? ('@AWAY: ' + text) : 'User is offline.')}</div>`);
    } else if (pkg === 'Matrix.Ice' && data) {
      showToast('ice', 'ICE', data.ice || 'ICE', data.text || '', false);
      const fw = $('.pl-feedwrap'); if (fw && data.result === 'bad') { fw.classList.add('ar-hit'); setTimeout(() => fw.classList.remove('ar-hit'), 380); }
    } else if (pkg === 'Auth.Failed' && data) {
      const uc = $('#pl-uplink-card'); if (uc) uc.hidden = false;
      const err = $('#pl-mux-err'); if (err) err.textContent = data.reason || 'MUX authentication failed.';
      if (data.code === 'bad_credentials') { try { sessionStorage.removeItem('er_mux_pass'); } catch (e) {} }
      showToast('ice', 'AUTH', 'Uplink Failed', data.reason || 'MUX authentication failed.', false);
    } else if (pkg === 'Char.Vitals' && data) {
      if (data.hp != null) CHR.hp = +data.hp;
      if (data.max_hp != null) CHR.max_hp = +data.max_hp;
      if (data.eb != null) CHR.eb = +data.eb;
      if (data.emp != null) CHR.emp = +data.emp;
      if (data.avatar != null) { CHR.avatar = String(data.avatar); avSet(plMe(), CHR.avatar); }
      plRenderSide();
    } else if (pkg === 'Matrix.Link' && data) {
      NET.on = !!data.on;
      NET.net = data.net || '';
      const strip = $('#ar-strip');
      if (strip) {
        strip.hidden = !NET.on;
        $('.pl-feedwrap')?.classList.toggle('ar', NET.on);
        if (NET.on) {
          $('#ar-name').innerHTML = '// <b>MATRIX</b> AR';
          $('#ar-node').textContent = NET.net || 'LINKED';
          $('#ar-state').textContent = data.state || 'AGENT ONLINE';
        }
      }
      plFit();
    } else if (pkg === 'Matrix.State' && data) {
      if (data.active === false) {
        NR = null;
        const pn = $('#nr'); if (pn) pn.hidden = true;
        if ($('#ar-state')) $('#ar-state').textContent = 'AGENT ONLINE';
        plFit();
      } else if (Array.isArray(data.floors)) {
        NR = {
          name: data.arch || 'Architecture',
          cur: +data.floor || 1,
          turn: +data.turn || 1,
          act: +data.actions || 0,
          cleared: new Set((data.cleared || []).map(Number)),
          cargo: +(data.cargo || 0),
          floors: data.floors
        };
        const strip = $('#ar-strip');
        if (strip) { strip.hidden = false; $('.pl-feedwrap')?.classList.add('ar'); $('#ar-name').innerHTML = '// <b>MATRIX</b> AR'; $('#ar-node').textContent = NR.name; $('#ar-state').textContent = 'IN NETRUN'; }
        nrRender();
      }
    } else if (pkg === 'Room.Info' && data) {
      PL.authed = true;
      if (data.name) ROOM.name = data.name;
      ROOM.dbref = data.dbref ? String(data.dbref) : '';
      if (data.area) ROOM.area = data.area;
      if (data.avatar != null) {
        ROOM.avatar = String(data.avatar);
        const rooms = $('#pl-feed')?.querySelectorAll('.er-room');
        const lastRoom = rooms && rooms.length ? rooms[rooms.length - 1] : null;
        if (lastRoom) {
          const feed = $('#pl-feed');
          const wasAtBottom = plAtBottom(feed);
          const oldFig = lastRoom.querySelector('.er-rimg');
          if (oldFig) { oldFig.remove(); lastRoom.classList.remove('has-img'); }
          if (/^(\/images\/|https?:\/\/)/i.test(ROOM.avatar)) {
            const fig = mk('figure', 'er-rimg'), im = document.createElement('img');
            im.src = ROOM.avatar; im.alt = ROOM.name || 'Location'; im.loading = 'lazy';
            if (wasAtBottom && feed) {
              im.addEventListener('load', () => { if (plAtBottom(feed, 260)) feed.scrollTop = feed.scrollHeight; });
            }
            fig.append(im, mk('span', 'er-cam', 'CAM ' + String((ROOM.name || '').length % 9 + 1).padStart(2, '0') + ' \u25CF LIVE'));
            lastRoom.prepend(fig);
            lastRoom.classList.add('has-img');
            syncRoomCardToFeed(lastRoom);
            if (wasAtBottom && feed) feed.scrollTop = feed.scrollHeight;
          } else {
            syncRoomCardToFeed(lastRoom);
          }
        } else {
          const roomTab = PL.ch.find((c) => c.k === 'room');
          if (roomTab) {
            for (let i = roomTab.feed.length - 1; i >= 0; i--) {
              if (/class="[^"]*\ber-room\b/.test(roomTab.feed[i])) {
                const tmp = document.createElement('div');
                tmp.innerHTML = roomTab.feed[i];
                const rEl = tmp.querySelector('.er-room');
                if (rEl) {
                  if (/^(\/images\/|https?:\/\/)/i.test(ROOM.avatar)) rEl.dataset.img = ROOM.avatar;
                  else delete rEl.dataset.img;
                  roomTab.feed[i] = rEl.outerHTML;
                }
                break;
              }
            }
          }
        }
      }
      if (Array.isArray(data.objects || data.here)) {
        ROOM.here = (data.objects || data.here).map((o) => {
          const item = typeof o === 'string' ? { name: o, cmd: 'look ' + o, dbref: '', avatar: '' } : { name: o.name || String(o), cmd: o.cmd || ('look ' + (o.name || '')), dbref: o.dbref || '', avatar: o.avatar || '' };
          if (item.avatar) avSet(item.name, item.avatar);
          return item;
        });
      }
      if (Array.isArray(data.exits)) {
        ROOM.exits = data.exits.map((e) => typeof e === 'string' ? { name: e, cmd: e, dbref: '', avatar: '' } : { name: e.name || String(e), cmd: e.cmd || e.name || '', dbref: e.dbref || '', avatar: e.avatar || '' });
      }
      plRenderRoom();
    }
  }

  function decodeEntities(s) {
    if (!s || s.indexOf('&') === -1) return s;
    let out = String(s).replace(/&quote;/gi, '"');
    const ta = document.createElement('textarea');
    for (let i = 0; i < 2 && out.indexOf('&') !== -1; i++) {
      ta.innerHTML = out;
      if (ta.value === out) break;
      out = ta.value.replace(/&quote;/gi, '"');
    }
    return out;
  }

  function splitObjLabel(label) {
    const m = /^(.+?)\((#\d+[A-Za-z]*)\)$/.exec(label.trim());
    return m ? { name: m[1].trim(), dbref: m[2] } : { name: label.trim(), dbref: '' };
  }

  function plOnLine(raw) {
    let line = raw.replace(/\r$/, '');
    if (!line.trim()) { ROOM.parsing = ''; return; }
    // Strip Pueblo mode control directives & wrapper/ANSI-span tags
    line = line.replace(/<\/?xch_mudtext>/gi, '').replace(/<img\s+xch_[^>]*\/?>/gi, '').replace(/<xch_page[^>]*\/?>/gi, '').replace(/<\/?pre>/gi, '').replace(/<\/h3><\/div>/gi, '').replace(/<\/?span(?:\s+style="[^"]*")?>/gi, '');
    if (!line.trim()) return;

    if (/^(Either that player does not exist|Too many failed login attempts|Guest logins are disabled)/i.test(line)) {
      return;
    }

    // Mark connected on first post-login banner or room line; drop pre-login connect.txt screen
    if (/^(Last connect|MAIL:|<div[^>]*><h3>|.+?\(#\d+)/i.test(line)) {
      PL.authed = true;
      if (Array.isArray(PL._pendingMailRead) && PL._pendingMailRead.length) {
        PL._suppressMailReadUntil = Date.now() + 1500;
        PL._pendingMailRead.splice(0).forEach((n) => plWire('@mail/read ' + n));
      }
      const st = $('#pl-ws-state'); if (st) { st.textContent = 'LIVE'; st.classList.add('live'); }
      const uc = $('#pl-uplink-card'); if (uc) uc.hidden = true;
      const err = $('#pl-mux-err'); if (err) err.textContent = '';
    } else if (!PL.authed) {
      return;
    }

    // Pueblo room header may split "<div style=\"text-align:center\"><h3>" and "Room Name(#dbref)" across lines
    if (/<div[^>]*><h3>\s*$/i.test(line.trim())) {
      ROOM._expectHeader = true;
      return;
    }

    // Pueblo room header: <div style="text-align:center"><h3>Room Name(#dbref) or buffered from previous <h3>
    const pRoom = /<h3>([^<]+)/i.exec(line);
    if (pRoom || ROOM._expectHeader) {
      const hdrText = pRoom ? pRoom[1] : line;
      ROOM._expectHeader = false;
      const parsed = splitObjLabel(decodeEntities(hdrText));
      const sameRoom = ROOM.name && ROOM.name.toLowerCase() === parsed.name.toLowerCase();
      ROOM.name = parsed.name;
      ROOM.dbref = parsed.dbref ? (parsed.dbref.match(/^#\d+/)?.[0] || '') : '';
      if (!sameRoom) ROOM.avatar = '';
      ROOM.here = [];
      ROOM.exits = [];
      ROOM.parsing = 'desc';
      plRenderRoom();
      const imgAttr = sameRoom && /^(\/images\/|https?:\/\/)/i.test(ROOM.avatar || '') ? ` data-img="${esc(ROOM.avatar)}"` : '';
      plPush(PL.cur, `<div class="er-room" data-name="${esc(ROOM.name + (ROOM.dbref ? '(' + ROOM.dbref + ')' : ''))}" data-area="${esc(ROOM.area || 'Night City')}"${imgAttr}></div>`);
      return;
    }

    // Plain-text room header fallback (only when not inside Contents:)
    if (ROOM.parsing !== 'here' && !/^</.test(line.trim())) {
      const rm = /^(.+?)\(#\d+[A-Za-z]*\)$/.exec(line.trim());
      if (rm) {
        ROOM.name = decodeEntities(rm[1]).trim();
        ROOM.here = [];
        ROOM.exits = [];
        ROOM.parsing = '';
        plRenderRoom();
      }
    }

    // Contents: header (may be preceded by </h3></div>)
    if (/^(?:<\/h3><\/div>)?Contents:\s*$/i.test(line.trim())) {
      ROOM.parsing = 'here';
      ROOM.here = [];
      plRenderRoom();
      return;
    }

    // Obvious exits: header (may contain inline Pueblo <a xch_cmd="..."> links)
    const exMatch = /^Obvious exits:\s*(.*)$/i.exec(line.trim());
    if (exMatch) {
      ROOM.parsing = 'exits';
      ROOM.exits = [];
      const rest = exMatch[1];
      const linkRe = /<a\s+xch_cmd="([^"]+)"[^>]*>([^<]+)<\/a>/gi;
      let m;
      while ((m = linkRe.exec(rest)) !== null) {
        ROOM.exits.push({ cmd: decodeEntities(m[1]).trim(), name: decodeEntities(m[2]).trim() });
      }
      if (!ROOM.exits.length && rest.trim()) {
        rest.trim().split(/\s{2,}/).filter(Boolean).forEach((n) => ROOM.exits.push({ cmd: n.trim(), name: n.trim() }));
      }
      plRenderRoom();
      return;
    }

    // Pueblo <a xch_cmd="..."> line inside Contents: or Obvious exits:
    if (/<a\s+xch_cmd=/i.test(line)) {
      const linkRe = /<a\s+xch_cmd="([^"]+)"[^>]*>([^<]+)<\/a>/gi;
      let m, matched = false;
      while ((m = linkRe.exec(line)) !== null) {
        matched = true;
        const cmd = decodeEntities(m[1]).trim();
        const text = decodeEntities(m[2]).trim();
        if (ROOM.parsing === 'exits' || !/^look\s+/i.test(cmd)) {
          ROOM.exits.push({ cmd, name: text });
        } else {
          const parsed = splitObjLabel(text);
          ROOM.here.push({ name: parsed.name, dbref: parsed.dbref, cmd, pueblo: true });
        }
      }
      if (matched) { plRenderRoom(); return; }
    }

    // Plain-text Contents: line fallback (only if we haven't received Pueblo <a> links)
    if (ROOM.parsing === 'here') {
      if (!/^</.test(line.trim()) && !ROOM.here.some((x) => x.pueblo)) {
        const parsed = splitObjLabel(decodeEntities(line));
        if (parsed.name) {
          ROOM.here.push({ name: parsed.name, dbref: parsed.dbref, cmd: 'look ' + parsed.name });
          plRenderRoom();
          return;
        }
      }
      ROOM.parsing = '';
    }

    // Structured er-net-state (Netrun SVG map hydration)
    if (/^<div\s+class="[^"]*\ber-net-state\b/i.test(line)) {
      ROOM.parsing = '';
      const el = erClean(line).querySelector('.er-net-state');
      if (el) plHydrateNetrun(el);
      return;
    }
    // Structured er-net-* Matrix cards
    if (/^<(div|ul)\s+class="[^"]*\ber-net-/i.test(line)) {
      ROOM.parsing = '';
      const el = erClean(line).querySelector('[class*="er-net-"]');
      if (el && el.classList.contains('er-net-msg')) showToast(el.dataset.kind === 'mail' ? 'mail' : 'page', el.dataset.kind === 'mail' ? '@MAIL' : '@PAGE', el.dataset.from || 'Matrix', el.textContent, el.dataset.kind === 'mail');
      if (el && el.classList.contains('er-net-ice')) { showToast('ice', 'ICE', el.dataset.ice || 'ICE', el.textContent, false); if (el.dataset.result === 'bad') { const fw = $('.pl-feedwrap'); if (fw) { fw.classList.add('ar-hit'); setTimeout(() => fw.classList.remove('ar-hit'), 380); } } }
      plPush(PL.cur, line);
      return;
    }
    if (/^<(div|ul)\s+class="[^"]*\ber-/i.test(line)) { ROOM.parsing = ''; plPush(PL.cur, line); return; }
    if (/^(CARGO LOST|FLATLINE|Jacked out)/i.test(line) && NR) { NR = null; const pn = $('#nr'); if (pn) pn.hidden = true; plFit(); }
    const cleanText = decodeEntities(line.replace(/\x1b\[[0-9;]*m/g, '')).replace(/<\/?span(?:\s+style="[^"]*")?>/gi, '').replace(/[\uE000-\uF8FF]/g, '');
    if ($('#dk-raw')) $('#dk-raw').textContent = ($('#dk-raw').textContent + '\n' + cleanText).trim().slice(-4000);
    if (PL._suppressMailReadUntil && Date.now() < PL._suppressMailReadUntil) {
      if (/^(?:-{5,}|From:|Subject:|Date:|Status:|Message #\d+|MAIL:|You have \d+)/i.test(cleanText) || !cleanText.trim()) return;
    }
    // Skip duplicate plain-text channel echo if Comm.Channel GMCP just handled it
    if (PL._lastChanName && Date.now() - (PL._lastChanAt || 0) < 800 && cleanText.startsWith('[' + PL._lastChanName + ']')) {
      return;
    }
    if (PL._suppressMailReadUntil && Date.now() < PL._suppressMailReadUntil) {
      if (/^(?:-{5,}|From:|Subject:|Date:|Status:|Message #\d+|MAIL:|You have \d+)/i.test(cleanText) || !cleanText.trim()) return;
    }
    const now = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

    // Append room description lines directly into the latest .er-room card
    if (ROOM.parsing === 'desc') {
      const rooms = $('#pl-feed')?.querySelectorAll('.er-room');
      const lastRoom = rooms && rooms.length ? rooms[rooms.length - 1] : null;
      if (lastRoom && !/^(You say,|.+ says,|<OOC>|MAIL:|Last connect|Player Name)/i.test(cleanText)) {
        const f = $('#pl-feed');
        const wasAtBottom = plAtBottom(f);
        const exBox = lastRoom.querySelector('.er-exits');
        const pEl = mk('p', '', cleanText);
        if (exBox) lastRoom.insertBefore(pEl, exBox);
        else lastRoom.append(pEl);
        syncRoomCardToFeed(lastRoom);
        if (f) {
          if (wasAtBottom) f.scrollTop = f.scrollHeight;
          else plBumpUnread(1);
        }
        return;
      }
      ROOM.parsing = '';
    }

    // Speech: You say, "..." / <Name> says, "..."
    const mySay = /^You say,\s*"([\s\S]*)"$/i.exec(cleanText);
    if (mySay) {
      plPush(PL.cur, `<div class="er-say mine" data-from="${esc(plMe())}" data-time="${now}">${esc(mySay[1])}</div>`);
      return;
    }
    const otherSay = /^([^<:\n]+?)\s+says,\s*"([\s\S]*)"$/i.exec(cleanText);
    if (otherSay) {
      plPush(PL.cur, `<div class="er-say" data-from="${esc(otherSay[1].trim())}" data-time="${now}">${esc(otherSay[2])}</div>`);
      return;
    }

    // OOC: <OOC> Name ...
    const oocM = /^<OOC>\s+(\S+)\s+([\s\S]+)$/i.exec(cleanText);
    if (oocM) {
      plPush(PL.cur, `<div class="er-ooc" data-from="${esc(oocM[1])}">${esc(oocM[2])}</div>`);
      return;
    }

    if (/^From afar,\s+/i.test(cleanText) && Date.now() - (PL._lastPageInAt || 0) < 800) return;
    if (/^Long distance to\s+/i.test(cleanText) && Date.now() - (PL._lastPageOutAt || 0) < 800) return;
    if (Date.now() - (PL._lastPageAwayAt || 0) < 800 && (/^Sorry,\s+.+?\s+is not connected\.?$/i.test(cleanText) || /^Away message from\s+/i.test(cleanText) || /^No one to page\.?$/i.test(cleanText))) return;
    const pgIn = /^(?:To\s+[^,]+,\s+)?([^:\n]+?)\s+pages:\s*([\s\S]+)$/i.exec(cleanText);
    if (pgIn) {
      if (Date.now() - (PL._lastPageInAt || 0) < 800) return;
      PL._lastPageInAt = Date.now();
      const from = pgIn[1].trim();
      PL.lastPageFrom = from;
      showToast('page', '@PAGE', from, pgIn[2], false);
      plPush(PL.cur, `<div class="er-net-msg" data-from="${esc(from)}" data-sig="4" data-time="${now}">${esc(pgIn[2])}</div>`);
      return;
    }
    const pgOut = /^You paged\s+(.+?)\s+with\s+['\u2018]([\s\S]*)['\u2019]\.?$/i.exec(cleanText);
    if (pgOut) {
      if (Date.now() - (PL._lastPageOutAt || 0) < 800) return;
      PL._lastPageOutAt = Date.now();
      plPush(PL.cur, `<div class="er-net-msg mine" data-from="${esc(plMe())}" data-name="${esc(pgOut[1].trim())}" data-sig="4" data-time="${now}">${esc(pgOut[2])}</div>`);
      return;
    }

    // Pose: starts with your handle (excluding WHO table rows like "Name   0:00   0s")
    const me = plMe();
    if (me && cleanText.startsWith(me + ' ') && !/\s+\d+:\d+\s+\d+s\s+#\d+/.test(cleanText)) {
      plPush(PL.cur, `<div class="er-pose mine" data-from="${esc(me)}">${esc(cleanText)}</div>`);
      return;
    }

    // Connect / Mail banners -> cyberpunk UPLINK & COMMS style
    const lastConn = /^Last connect was from\s+(\S+)\s+on\s+(.+?)\.?$/i.exec(cleanText);
    if (lastConn) {
      const ts = lastConn[2].replace(/\.\d+(?=\s+\d{4})/, '');
      plPush(PL.cur, `<div class="er-sys ok" data-tag="UPLINK">NEURAL LINK ONLINE // @${esc(plMe())} · LAST TRACE ${esc(lastConn[1])} (${esc(ts)})</div>`);
      return;
    }
    if (/^MAIL:/i.test(cleanText)) {
      const isUnread = /\b(\d+)\s+unread\b/i.exec(cleanText);
      if (isUnread) {
        NET.mail = Math.max(NET.mail, +isUnread[1]);
        updateBadges();
      }
      if (/You sent your message/i.test(cleanText)) {
        plPush(PL.cur, `<div class="er-sys ok" data-tag="MAIL">${esc(cleanText.replace(/^MAIL:\s*/i, ''))}</div>`);
      } else if (/You cannot send mail|no valid|already in progress|Too much @mail/i.test(cleanText)) {
        plPush(PL.cur, `<div class="er-sys" data-tag="MAIL">${esc(cleanText.replace(/^MAIL:\s*/i, ''))}</div>`);
      }
      return;
    }
    plPush(PL.cur, `<div class="er-sys" data-tag="SYS">${esc(cleanText)}</div>`);
  }

  function plConnect(handle, pass) {
    if (!handle || !pass) return;
    CHR.handle = handle;
    try { sessionStorage.setItem('er_mux_user', handle); sessionStorage.setItem('er_mux_pass', pass); } catch (e) {}
    if (PL.sock) { try { PL.sock.close(); } catch (e) {} }
    const sock = new WebSocket(WS_URL);
    sock.binaryType = 'arraybuffer';
    PL.sock = sock;
    PL.authed = false;
    let buf = '', telState = 0, sbOpt = 0, sbBuf = [];
    sock.addEventListener('open', () => {
      sock.send('PUEBLOCLIENT 2.50\n');
      setTimeout(() => {
        if (sock.readyState === 1) sock.send(`connect ${handle} ${pass}\n`);
      }, 150);
      plRenderSide();
    });
    sock.addEventListener('message', (ev) => {
      // Binary WebSocket frames carry out-of-band GMCP (IAC SB GMCP pkg json IAC SE)
      if (ev.data instanceof ArrayBuffer) {
        const bytes = new Uint8Array(ev.data);
        for (let i = 0; i < bytes.length; i++) {
          const b = bytes[i];
          if (telState === 0) { if (b === 255) telState = 1; }
          else if (telState === 1) {
            if (b === 250) { telState = 3; sbOpt = -1; sbBuf = []; }
            else if (b >= 251 && b <= 254) telState = 2;
            else telState = 0;
          } else if (telState === 2) telState = 0;
          else if (telState === 3) { if (sbOpt < 0) sbOpt = b; else if (b === 255) telState = 4; else sbBuf.push(b); }
          else if (telState === 4) {
            if (b === 240) {
              if (sbOpt === 201) {
                const s = new TextDecoder().decode(new Uint8Array(sbBuf));
                const sp = s.indexOf(' ');
                plOnGmcp(sp < 0 ? s : s.slice(0, sp), sp < 0 ? '' : s.slice(sp + 1));
              }
              telState = 0;
            } else { sbBuf.push(255, b); telState = 3; }
          }
        }
        return;
      }
      // Text WebSocket frames carry UTF-8 game output
      buf += String(ev.data || '');
      const rawParts = buf.split('\n'); buf = rawParts.pop() || '';
      for (let i = 0; i < rawParts.length; i++) {
        const line = rawParts[i];
        if (PL._pendingSay != null) {
          PL._pendingSay += '\n' + line;
          const clean = decodeEntities(PL._pendingSay.replace(/<[^>]+>/g, '').replace(/\r/g, ''));
          if (/["\u201d]\s*$/.test(clean)) {
            const full = PL._pendingSay;
            PL._pendingSay = null;
            plOnLine(full);
          }
          continue;
        }
        const cleanLine = decodeEntities(line.replace(/<[^>]+>/g, '').replace(/\r/g, ''));
        if (/^(?:You say,|.+?\s+says,)\s*["\u201c][^"\u201d]*$/i.test(cleanLine)) {
          PL._pendingSay = line;
          continue;
        }
        plOnLine(line);
      }
    });
    sock.addEventListener('error', () => {
      const err = $('#pl-mux-err'); if (err) err.textContent = 'Could not reach ' + WS_URL;
    });
    sock.addEventListener('close', () => {
      if (PL.sock === sock) PL.sock = null;
      const st = $('#pl-ws-state'); if (st) { st.textContent = 'OFFLINE'; st.classList.remove('live'); }
      plRenderSide();
    });
  }

  // ---- Cyberdeck (1:1 erm layout) ----
  const dkMax = () => DK.quality === 'excellent' ? 9 : DK.quality === 'poor' ? 5 : 7;
  const dkUsed = () => DK.installed.reduce((a, x) => a + ((DKI[x.id] && DKI[x.id][2]) || 1), 0);
  const dkFree = () => Math.max(0, dkMax() - dkUsed());
  const dkIface = () => String(CHR.role || '').toLowerCase() === 'netrunner' ? Number(CHR.rank || 0) : 0;
  const dkActs = () => { const r = dkIface(); return r <= 0 ? 0 : r >= 10 ? 5 : r >= 7 ? 4 : r >= 4 ? 3 : 2; };
  const dkEb = () => Number(CHR.eb || 0);
  const dkFmtEb = (n) => Number(n || 0).toLocaleString('en-US') + ' eb';
  function dkIdFromCanon(raw) {
    const clean = String(raw || '').replace(/^Program:\s*/i, '').replace(/[_\s-]+/g, '').toLowerCase();
    for (const [id, d] of Object.entries(DKI)) {
      if (d[0].replace(/[_\s-]+/g, '').toLowerCase() === clean) return id;
    }
    return '';
  }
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
  const dkSegs = () => {
    const f = DK.installed.flatMap((x) => {
      const d = DKI[x.id];
      return d ? Array(d[2]).fill(d[1] === 'black' ? 'ice' : d[1]) : [];
    });
    return `<span class="dk-segs" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<i class="${i >= dkMax() ? 'x' : f[i] ? 'f k-' + f[i] : ''}"></i>`).join('')}</span>`;
  };
  function dkCard() {
    const c = $('#pl-deckb'); if (!c) return;
    const n = $('#pl-deckn'); if (n) n.textContent = `${dkUsed()}/${dkMax()}`;
    const label = `Open your cyberdeck. ${DK.quality[0].toUpperCase() + DK.quality.slice(1)}, ${dkUsed()} of ${dkMax()} slots used.`;
    c.setAttribute('aria-label', label); c.title = label;
  }
  function dkStat(x) {
    const d = DKI[x.id]; if (!d) return ['LOADED', ''];
    if (d[1] === 'hw') return ['ACTIVE', ''];
    return ['LOADED', ''];
  }
  function dkBays() {
    const out = []; let n = 0; const no = (i) => String(i).padStart(2, '0');
    DK.installed.forEach((x) => {
      const d = DKI[x.id]; if (!d) return;
      const ck = d[1] === 'black' ? 'ice' : d[1];
      const [st, cl] = dkStat(x), sel = DK.sel === x.u; n++;
      out.push(`<li><button type="button" class="dk-bay k-${ck} ${cl}" data-dkbay="${x.u}" aria-pressed="${sel}" aria-label="Slot ${n}: ${esc(d[0])}, ${DKC[d[1]][0]}, ${esc(d[7])}, ${st.toLowerCase()}">${dkSig(d[0])}<span class="bt"><span class="bn">${esc(d[0])}</span><span class="bs">${esc(d[7])}</span></span><span class="bx"><span>${no(n)} ${DKC[d[1]][0].toUpperCase()}</span><em>${st}</em></span></button></li>`);
      for (let k = 1; k < d[2]; k++) { n++; out.push(`<li><button type="button" class="dk-bay link k-${ck} ${cl}" data-dkbay="${x.u}" tabindex="-1" aria-hidden="true"><span>${esc(d[0])}<br>Slot ${k + 1} of ${d[2]}</span></button></li>`); }
    });
    while (n < 9) {
      n++;
      out.push(n <= dkMax()
        ? `<li><button type="button" class="dk-bay empty" data-dkgo="stash"><span>${no(n)} EMPTY<small>Install from stash</small></span></button></li>`
        : `<li><button type="button" class="dk-bay off" data-dkgo="deck"><span>${no(n)} NO SLOT<small>Needs ${n <= 7 ? 'a Standard' : 'an Excellent'} deck</small></span></button></li>`);
    }
    return out.join('');
  }
  function dkDetail() {
    const x = DK.installed.find((y) => y.u === DK.sel) || DK.installed[0];
    if (!x || !DKI[x.id]) return '<div class="dk-det k-hw"><h2>Empty deck</h2><p>Nothing is installed. Pick a program from your stash or buy one in the Market tab to load it.</p></div>';
    DK.sel = x.u; const d = DKI[x.id], c = d[1], ck = c === 'black' ? 'ice' : c;
    const st = c === 'hw' ? [['Slots', d[2]]] : [['ATK', d[4]], ['DEF', d[5]], ['REZ', d[6]]];
    return `<div class="dk-det k-${ck}"><div class="dt">${dkSig(d[0])}<div><span class="ntag">${DKC[c][0]}</span><h2>${esc(d[0])}</h2></div></div>` +
      `<dl class="dk-st">${st.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>` +
      `<p>${esc(d[8])}</p><p class="lim">${c === 'boost' || c === 'def' ? 'Starting it costs 1 NET action. ' : ''}Takes ${d[2]} slot${d[2] > 1 ? 's' : ''}.</p>` +
      `<button type="button" class="jb-btn pk" data-dkeject="${x.u}">Eject to stash</button></div>`;
  }
  function dkRow(id, n, buy) {
    const d = DKI[id], c = d[1], ck = c === 'black' ? 'ice' : c, pr = d[3], poor = pr > dkEb();
    const st = c === 'hw' || c === 'deck' ? d[7] : `ATK ${d[4]} DEF ${d[5]} REZ ${d[6]}`;
    let b, why = '';
    if (buy) {
      const own = c === 'deck' && d[2] <= dkMax();
      if (own) why = id === DK.quality ? 'You run this one' : 'Yours is better';
      else if (poor) why = `Short ${dkFmtEb(pr - dkEb())}`;
      b = `<b>${dkFmtEb(pr)}</b><button type="button" class="jb-btn yl" data-dkbuy="${id}" aria-label="Buy ${esc(d[0])} for ${dkFmtEb(pr)}"${why ? ' disabled' : ''}>Buy</button>`;
    } else {
      if (d[2] > dkFree()) why = `Needs ${d[2]} slot${d[2] > 1 ? 's' : ''}, ${dkFree()} free`;
      b = `<button type="button" class="jb-btn" data-dkinst="${id}" aria-label="Install ${esc(d[0])}"${why ? ' disabled' : ''}>Install</button>` +
        `<button type="button" class="jb-btn pk" data-dkunstash="${id}" aria-label="Eject ${esc(d[0])} to inventory">To Inv</button>`;
    }
    return `<li class="dk-row k-${ck}">${dkSig(d[0])}<div><h3>${esc(d[0])}${n > 1 ? ' x' + n : ''}</h3><span class="ntag">${DKC[c][0]}</span><p class="mt">${esc(st)}${c === 'deck' ? '' : ` // ${d[2]} slot${d[2] > 1 ? 's' : ''}`}</p><p class="ef">${esc(d[8])}</p></div><div class="bu">${b}${why ? `<small>${why}</small>` : ''}</div></li>`;
  }
  function dkInvRow(item) {
    const id = dkIdFromCanon(item.prog || item.name);
    const d = id ? DKI[id] : null;
    const c = d ? d[1] : 'boost';
    const ck = c === 'black' ? 'ice' : c;
    const title = d ? d[0] : (item.prog || item.name);
    const st = d ? `ATK ${d[4]} DEF ${d[5]} REZ ${d[6]} // ${d[2]} slot${d[2] > 1 ? 's' : ''}` : 'IN INVENTORY';
    const ef = d ? d[8] : 'Carried in your inventory. Stash into your cyberdeck to install.';
    const drefBadge = item.dbref ? ` [${esc(item.dbref)}]` : '';
    const canStash = !!id;
    return `<li class="dk-row k-${ck}">${dkSig(title)}<div><h3>${esc(title)}${drefBadge}</h3><span class="ntag">INVENTORY</span><p class="mt">${esc(st)}</p><p class="ef">${esc(ef)}</p></div><div class="bu"><button type="button" class="jb-btn yl" data-dkstash="${esc('row:' + item.id)}"${canStash ? '' : ' disabled'}>Stash</button>${canStash ? '' : '<small>Unknown program</small>'}</div></li>`;
  }
  function dkTrace() {
    const s = $('#dk-tr'), core = $('.dk-chip'); if (!s || !core) return;
    const b = s.getBoundingClientRect(), c = core.getBoundingClientRect(), rows = new Map();
    if (!b.width) return;
    document.querySelectorAll('#dk-bays .dk-bay').forEach((e) => {
      const r = e.getBoundingClientRect(), k = Math.round(r.top);
      const o = rows.get(k) || { l: 1e9, r: 0, y: r.top + r.height / 2 - b.top, on: false };
      o.l = Math.min(o.l, r.left - b.left); o.r = Math.max(o.r, r.right - b.left); o.on = o.on || e.classList.contains('run');
      rows.set(k, o);
    });
    const R = [...rows.values()]; if (!R.length) return;
    const side = c.right - b.left < R[0].l, cy = c.top + c.height / 2 - b.top, x0 = c.right - b.left + 10, y0 = c.bottom - b.top + 10;
    s.innerHTML = R.map((o, i) => {
      const xm = side ? x0 + (o.l - x0) / 2 : (o.l + o.r) / 2;
      return `<path class="${o.on ? 'on' : ''}" d="${side ? `M${x0} ${cy + (i - (R.length - 1) / 2) * 12}H${xm + (i - 1) * 5}V${o.y}H${o.r - 8}` : `M${c.left + c.width / 2 - b.left} ${y0}V${y0 + 8}H${xm}V${o.y}M${o.l + 8} ${o.y}H${o.r - 8}`}"/>`;
    }).join('');
  }
  function renderDeck() {
    const app = $('#dk-app'); if (!app) return;
    const qLabel = DK.quality[0].toUpperCase() + DK.quality.slice(1);
    const max = dkActs();
    const iface = dkIface();
    if ($('#dk-eb')) $('#dk-eb').innerHTML = `Eddies <b>${dkFmtEb(dkEb())}</b>`;
    if ($('#dk-state')) $('#dk-state').textContent = 'OFFLINE, SAFE TO EDIT';
    const buy = DK.tab === 'buy';
    const kinds = buy ? ['boost', 'def', 'atk', 'black', 'hw', 'deck'] : [...new Set(DK.stash.map((i) => DKI[i] && DKI[i][1]).filter(Boolean))];
    if (DK.filter !== 'all' && !kinds.includes(DK.filter)) DK.filter = 'all';
    const cnt = {}; DK.stash.forEach((i) => { cnt[i] = (cnt[i] || 0) + 1; });
    const ids = (buy ? Object.keys(DKI) : Object.keys(DKI).filter((i) => cnt[i])).filter((i) => DK.filter === 'all' || DKI[i][1] === DK.filter);
    const invHtml = !buy && DK.inv.length ? DK.inv.map((it) => dkInvRow(it)).join('') : '';
    const stashRowsHtml = ids.map((i) => dkRow(i, cnt[i] || 0, buy)).join('');
    const listHtml = (stashRowsHtml + invHtml) || '<li class="dk-none">Your stash and inventory have no programs. Buy programs in the Market tab.</li>';
    app.innerHTML = `<div class="dk-top"><div class="dk-fr"><div><div class="dk-hd"><span class="ntag">Deck</span><b>${esc(qLabel)}</b><span>${dkUsed()} of ${dkMax()} slots</span>${dkSegs()}</div>` +
      `<div class="dk-body"><svg class="dk-tr" id="dk-tr" aria-hidden="true"></svg><div class="dk-core" id="dk-core"><div class="dk-chip"><div><b>${iface}</b><small>INTERFACE</small></div></div><div class="dk-act"><span aria-hidden="true">${Array.from({ length: Math.max(0, max) }, () => '<i class="on"></i>').join('')}</span>${max} NET ACTIONS<br>PER TURN</div></div><ul class="dk-bays" id="dk-bays" aria-label="Deck slots">${dkBays()}</ul></div></div></div>` +
      `<div class="dk-fr"><div id="dk-det" aria-live="polite">${dkDetail()}</div></div></div>` +
      `<div class="dk-bar" id="dk-bar"><button type="button" class="tb" data-dktab="stash" aria-pressed="${!buy}">Stash (${DK.stash.length}${DK.inv.length ? ' + ' + DK.inv.length + ' Inv' : ''})</button><button type="button" class="tb" data-dktab="buy" aria-pressed="${buy}">Market</button><div class="dk-fil" role="group" aria-label="Filter by type">${['all'].concat(kinds).map((k) => `<button type="button" class="${k === 'all' ? '' : 'k-' + (k === 'black' ? 'ice' : k)}" data-dkfil="${k}" aria-pressed="${DK.filter === k}">${k === 'all' ? 'All' : DKC[k][1]}</button>`).join('')}</div></div>` +
      `<ul class="dk-list">${listHtml}</ul>`;
    dkTrace(); dkCard();
  }

  // ---- Messages (1:1 erm conversation view) ----
  const MG = { sel: '', compose: '', to: '', subj: '' };
  const mgWith = (m) => m.dir === 'out' ? m.to : m.from;
  const mgBase = (x) => String(x || '').replace(/^(\s*re:\s*)+/i, '').trim() || '(no subject)';
  const mgKey = (m) => mgWith(m) + '|' + mgBase(m.subject).toLowerCase();
  const mgThreads = () => {
    const t = new Map();
    MAIL.slice().sort((a, b) => a.at - b.at).forEach((m) => {
      const k = mgKey(m);
      if (!t.has(k)) t.set(k, []);
      t.get(k).push(m);
    });
    return [...t.entries()].map(([key, ms]) => ({
      key,
      w: mgWith(ms[0]),
      subj: mgBase(ms[0].subject),
      ms,
      last: ms[ms.length - 1],
      unread: ms.filter((m) => !m.read && m.dir !== 'out').length
    })).sort((a, b) => b.last.at - a.last.at);
  };
  const mgUnread = () => Math.max(NET.mail || 0, MAIL.filter((m) => !m.read && m.dir !== 'out').length);
  const mgAgo = (t) => {
    const s = Math.max(0, Math.floor(Date.now() / 1000) - (t || 0));
    if (s < 60) return s + 's';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    if (s < 86400) return Math.floor(s / 3600) + 'h';
    return Math.floor(s / 86400) + 'd';
  };
  function mgBadges() {
    NET.mail = MAIL.filter((m) => !m.read && m.dir !== 'out').length;
    updateBadges();
    const n = mgUnread();
    const cnt = $('#mg-count'); if (cnt) cnt.textContent = n ? `${n} UNREAD` : 'ALL READ';
  }
  function mgList() {
    const box = $('#mg-groups'); if (!box) return;
    const sg = '<span class="sig s4" aria-hidden="true"><i></i><i></i><i></i><i></i></span>';
    const mail = mgThreads().map((t) =>
      `<li><button type="button" class="mg-row${t.unread ? ' unread' : ''}" data-sel="m:${esc(t.key)}" aria-current="${MG.sel === 'm:' + t.key}" title="${esc(t.w)}: ${esc(t.subj)}"><span class="rh"><i class="ntag">@MAIL</i><b>${esc(t.w)}</b>${sg}<small>${mgAgo(t.last.at)}</small></span><span class="rs"><span>${t.last.dir === 'out' ? 'You: ' : ''}${esc(t.subj)}</span><em>${t.unread ? t.unread + ' NEW' : t.ms.length + ' MSG'}</em></span></button></li>`
    ).join('');
    box.innerHTML = `<h2 class="mg-gh">Mail<i>${MAIL.filter((m) => !m.read && m.dir !== 'out').length || ''}</i></h2><ul class="mg-rows">${mail || '<li class="mg-empty">No mail.</li>'}</ul>`;
  }
  const mgCrumb = (a, b) => `<div class="pl-crumb mg-crumb"><span class="pl-cl">${a}</span><b aria-hidden="true">&rsaquo;</b><span class="pl-cn">${esc(b)}</span><i aria-hidden="true">VER_MSG_${(b.length * 7919) % 9000 + 1000}</i></div>`;
  const mgBack = '<button type="button" class="jb-back mg-back" data-back="1" style="border:0;background:none;cursor:pointer;padding:0">&lsaquo; All messages</button>';
  function mgFit() {
    const pane = $('#mg-pane'); if (!pane) return;
    if (!$('#ml-form')) { pane.style.height = ''; return; }
    pane.style.height = '';
    const top = pane.getBoundingClientRect().top + scrollY;
    pane.style.height = Math.max(420, innerHeight - top - 16) + 'px';
    const f = $('#ml-feed'); if (f) f.scrollTop = f.scrollHeight;
  }
  function seedMailFrom(el) {
    if (MAIL.length || !el || !el.dataset.mail) return;
    try {
      const list = JSON.parse(el.dataset.mail);
      if (Array.isArray(list) && list.length) {
        MAIL.push(...list);
        mgBadges();
      }
    } catch (e) {}
  }
  function mgSendReply(w, subj, body) {
    plWire(`@mail/quick ${w}/${subj.replace(/[\/=]/g, '')}=${body.replace(/\r?\n/g, '%r')}`);
    const nextId = MAIL.length ? Math.max(...MAIL.map((m) => m.id || 0)) + 1 : 1;
    MAIL.push({ id: nextId, from: '', dir: 'out', to: w, subject: subj, at: Math.floor(Date.now() / 1000), read: 1, body: body.split(/\n+/) });
    mgList(); mgPane(); mgBadges();
  }
  function mgSendMail(e) {
    e.preventDefault();
    const to = $('#mg-to').value.trim(), subj = $('#mg-subj').value.trim(), body = $('#mg-body').value.replace(/^\s+|\s+$/g, '');
    const err = (m, el) => { $('#mg-err').textContent = m; el.focus(); };
    if (!to) return err('Who is this mail for?', $('#mg-to'));
    if (!subj) return err('Give it a subject.', $('#mg-subj'));
    if (!body) return err('Write a message first.', $('#mg-body'));
    plWire(`@mail/quick ${to}/${subj.replace(/[\/=]/g, '')}=${body.replace(/\r?\n/g, '%r')}`);
    MG.compose = ''; MG.to = ''; MG.subj = ''; const w = to.split(/\s+/)[0];
    const nextId = MAIL.length ? Math.max(...MAIL.map((m) => m.id || 0)) + 1 : 1;
    MAIL.push({ id: nextId, from: '', dir: 'out', to: w, subject: subj, at: Math.floor(Date.now() / 1000), read: 1, body: body.split(/\n+/) });
    MG.sel = 'm:' + w + '|' + mgBase(subj).toLowerCase();
    mgList(); mgPane(); mgBadges();
  }
  function mgPane() {
    const pane = $('#mg-pane'); if (!pane) return;
    pane.style.height = '';
    $('#mg-app')?.classList.toggle('open', !!(MG.sel || MG.compose));
    if (MG.compose === 'mail') {
      pane.innerHTML = `${mgBack}${mgCrumb('Mail', 'New message')}<form class="mg-form" id="mg-mform" novalidate>
        <div><label for="mg-to">To</label><input class="jb-in" id="mg-to" autocomplete="off" value="${esc(MG.to)}" placeholder="Handle, or several separated by spaces"></div>
        <div><label for="mg-subj">Subject</label><input class="jb-in" id="mg-subj" maxlength="80" autocomplete="off" value="${esc(MG.subj || '')}"></div>
        <div><label for="mg-body">Message</label><textarea class="jb-ta" id="mg-body" placeholder="Write your mail. New lines are kept."></textarea></div>
        <p class="mg-err" id="mg-err" role="alert"></p>
        <div class="mg-actions"><button class="jb-btn yl" type="submit">Send mail</button><button class="jb-btn" type="button" data-back="1">Cancel</button></div></form>`;
      $('#mg-mform').addEventListener('submit', mgSendMail);
      (MG.to ? $('#mg-body') : $('#mg-to')).focus();
      return;
    }
    if (!MG.sel) { pane.innerHTML = '<p class="mg-none">Pick a conversation from the index, or start a new mail.</p>'; return; }
    if (MG.sel.startsWith('m:')) {
      const key = MG.sel.slice(2), th = mgThreads().find((t) => t.key === key);
      if (!th) { MG.sel = ''; return mgPane(); }
      if (th.unread) {
        const toRead = th.ms.filter((m) => !m.read && m.dir !== 'out');
        toRead.forEach((m) => { m.read = 1; });
        mgList(); mgBadges();
        const nums = toRead.map((m) => m.num).filter((n) => n > 0);
        if (nums.length) {
          if (PL.sock && PL.sock.readyState === 1 && PL.authed) {
            PL._suppressMailReadUntil = Date.now() + 1500;
            nums.forEach((n) => plWire('@mail/read ' + n));
          } else {
            PL._pendingMailRead = [...new Set([...(PL._pendingMailRead || []), ...nums])];
          }
        }
      }
      const me = plMe(), w = th.w;
      const tm = (m) => new Date((m.at || 0) * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      const frag = (m) => `<div class="er-net-msg" data-kind="mail" data-from="${esc(m.dir === 'out' ? me : w)}"${m.dir === 'out' ? ` data-name="${esc(w)}"` : ''} data-sig="4" data-enc="e2e" data-subj="${esc(m.subject)}" data-time="${esc(tm(m))}">${m.body.map((x) => `<p>${esc(x)}</p>`).join('')}</div>`;
      pane.innerHTML = `${mgBack}${mgCrumb('Mail', w)}<div class="ml-top"><span class="ntag">@MAIL</span><b>${esc(w)}</b><span class="sj" title="${esc(th.subj)}">${esc(th.subj)}</span><span class="ct">${th.ms.length} MSG // ENCRYPTED</span></div>
        <div class="mg-feed ml-feed" id="ml-feed" role="log" aria-live="polite" aria-label="Mail with ${esc(w)}: ${esc(th.subj)}" tabindex="0"></div>
        <form class="mg-form" id="ml-form" novalidate><div class="mg-reply"><label class="jb-sr" for="ml-text">Mail ${esc(w)}</label><textarea id="ml-text" rows="1" placeholder="@mail ${esc(w)}"></textarea><button class="pl-send" type="submit" aria-label="Send"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M20 5v7a3 3 0 0 1-3 3H6m0 0 4-4m-4 4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square"/></svg></button></div><p class="mg-hint">Enter sends. Shift+Enter adds a new line. Replies stay in this conversation.</p></form>`;
      const f = $('#ml-feed');
      th.ms.forEach((m) => { const cf = erClean(frag(m)); [...cf.children].forEach(erDecorate); f.append(cf); });
      mgFit(); f.scrollTop = f.scrollHeight;
      const ta = $('#ml-text');
      const grow = () => { ta.style.height = '48px'; ta.style.height = Math.min(120, Math.max(48, ta.scrollHeight)) + 'px'; ta.style.overflowY = ta.scrollHeight > 120 ? 'auto' : 'hidden'; };
      ta.addEventListener('input', grow);
      ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('#ml-form').requestSubmit(); } });
      $('#ml-form').addEventListener('submit', (e) => { e.preventDefault(); const t = ta.value.replace(/^\s+|\s+$/g, ''); if (!t) return; ta.value = ''; grow(); mgSendReply(w, 'Re: ' + th.subj, t); });
      return;
    }
    MG.sel = ''; mgPane();
  }
  function initMessages() {
    const mv = $('#msgview'); if (!mv) return;
    if (mv.dataset.handle) CHR.handle = mv.dataset.handle;
    seedMailFrom(mv);
    if (!PL.sock || PL.sock.readyState > 1) {
      try {
        const u = sessionStorage.getItem('er_mux_user') || CHR.handle;
        const p = sessionStorage.getItem('er_mux_pass');
        if (u && p) plConnect(u, p);
      } catch (e) {}
    }
    mgList(); mgPane(); mgBadges();
    mv.addEventListener('click', (e) => {
      const row = e.target.closest('[data-sel]'); if (row) { MG.sel = row.dataset.sel; MG.compose = ''; mgList(); mgPane(); window.scrollTo(0, 0); return; }
      const nw = e.target.closest('[data-new]'); if (nw) { MG.compose = nw.dataset.new; MG.to = ''; MG.subj = ''; MG.sel = ''; mgList(); mgPane(); return; }
      if (e.target.closest('[data-back]')) { MG.compose = ''; MG.sel = ''; mgList(); mgPane(); }
    });
    if (!window.__erMgResize) {
      window.__erMgResize = true;
      window.addEventListener('resize', () => { if ($('#msgview')) mgFit(); });
    }
  }

  let plTimersBound = false;
  let pjaxBusy = false;

  async function pjaxGo(url, push = true) {
    if (pjaxBusy) return;
    pjaxBusy = true;
    try {
      const reqUrl = new URL(url, location.href);
      const res = await fetch(reqUrl.href, { credentials: 'same-origin', cache: 'no-store' });
      const finalUrl = res.url ? (new URL(res.url).origin + new URL(res.url).pathname + new URL(res.url).search + reqUrl.hash) : url;
      if (!res.ok || /Special:(UserLogin|Userlogin|UserLogout|Userlogout|CreateAccount)/i.test(finalUrl)) {
        location.href = url;
        return;
      }
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const newMain = doc.querySelector('main');
      const curMain = $('main');
      if (!newMain || !curMain) {
        location.href = url;
        return;
      }
      if (push) history.pushState({ pjax: true }, '', finalUrl);
      document.title = doc.title || document.title;
      document.body.className = doc.body.className;
      curMain.replaceWith(document.importNode(newMain, true));

      document.documentElement.classList.toggle('pl-view', !!$('#playview'));
      const curPath = location.pathname;
      document.querySelectorAll('header nav a, #drawer .dr-main a').forEach((a) => {
        try {
          const p = new URL(a.href, location.origin).pathname;
          if (p === curPath) a.setAttribute('aria-current', 'page');
          else a.removeAttribute('aria-current');
        } catch (e) {}
      });
      const dr = $('#drawer'); if (dr && !dr.hidden) { dr.hidden = true; $('#burger')?.setAttribute('aria-expanded', 'false'); }
      const ud = $('#udrop'); if (ud && !ud.hidden) { ud.hidden = true; $('#ubtn')?.setAttribute('aria-expanded', 'false'); }

      initPlay(); initDeck(); initMessages(); initCharacterPortrait(); initSheetGear(); initChargen();
      if (window.mw && mw.hook && window.jQuery) {
        try { mw.hook('wikipage.content').fire(window.jQuery('main')); } catch (e) {}
      }
      if (reqUrl.hash) {
        const target = document.getElementById(decodeURIComponent(reqUrl.hash.slice(1)));
        if (target) target.scrollIntoView();
        else window.scrollTo(0, 0);
      } else {
        window.scrollTo(0, 0);
      }
    } catch (e) {
      console.warn('[er-pjax] fallback:', e);
      location.href = url;
    } finally {
      pjaxBusy = false;
    }
  }

  function initPlay() {
    const pv = $('#playview'); if (!pv) return;
    document.documentElement.classList.add('pl-view');
    const hadLive = !!(PL.sock && PL.sock.readyState === 1);
    try { Object.assign(CHR, JSON.parse(pv.dataset.char || '{}')); } catch (e) {}
    if (!hadLive) {
      seedMailFrom(pv);
    }
    renderChans();
    plRenderRoom();
    if (hadLive) {
      const st = $('#pl-ws-state'); if (st) { st.textContent = 'LIVE'; st.classList.add('live'); }
      const uc = $('#pl-uplink-card'); if (uc) uc.hidden = true;
      const feed = $('#pl-feed');
      if (feed) {
        feed.innerHTML = '';
        (PL.ch.find((c) => c.k === PL.cur)?.feed || []).forEach((h) => {
          const f = erClean(h);
          [...f.children].forEach(erDecorate);
          feed.append(f);
        });
        feed.scrollTop = feed.scrollHeight;
        plRenderRoom();
      }
      if (NET.on && $('#ar-strip')) {
        $('#ar-strip').hidden = false;
        $('#ar-name').innerHTML = '// <b>MATRIX</b> AR';
        $('#ar-node').textContent = NET.net || 'LINKED';
        $('#ar-state').textContent = NR ? 'IN NETRUN' : 'AGENT ONLINE';
      }
      if (NR) nrRender();
    }
    const feedEl = $('#pl-feed');
    if (feedEl) {
      feedEl.addEventListener('scroll', () => { if (plAtBottom(feedEl)) plClearUnread(); }, { passive: true });
    }
    $('#pl-latest')?.addEventListener('click', () => {
      const f = $('#pl-feed');
      if (f) f.scrollTo({ top: f.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
      plClearUnread();
      $('#pl-in')?.focus();
    });
    if (!plTimersBound) {
      plTimersBound = true;
      setInterval(plRenderSide, 30000);
      window.addEventListener('resize', plFit);
    }
    setTimeout(plFit, 60);

    $('#pl-mux-login')?.addEventListener('submit', (e) => {
      e.preventDefault();
      plConnect($('#pl-mux-user').value.trim(), $('#pl-mux-pass').value);
    });
    const inp = $('#pl-in');
    const plGrow = () => {
      if (!inp) return;
      const f = $('#pl-feed');
      const atBottom = f ? plAtBottom(f, 40) : false;
      inp.style.height = '48px';
      const h = Math.min(96, Math.max(48, inp.scrollHeight));
      inp.style.height = h + 'px';
      inp.style.overflowY = inp.scrollHeight > 96 ? 'auto' : 'hidden';
      plFit();
      if (atBottom && f) f.scrollTop = f.scrollHeight;
    };
    const submitLine = () => {
      const raw = (inp?.value || '').trim(); if (!raw) return;
      PL.hist.push(raw); PL.hi = PL.hist.length;
      inp.value = ''; plGrow(); $('#pl-ac').hidden = true;
      if (/^@([^\s=\/]+)(?:\s+|=)([\s\S]+)$/.test(raw) && !/^@(mail|set|pemit|emit|create|tel|trigger|search|dig|open|link|destroy|dbck|halt|restart|shutdown|stats|find|entrances|boot|newpassword|chzone|chown|lock|unlock|desc|name|switch|wait|dolist|force|avatar)\b/i.test(raw)) {
        const m = /^@([^\s=\/]+)(?:\s+|=)([\s\S]+)$/.exec(raw);
        plWire(`page ${m[1]}=${m[2].replace(/\r?\n/g, '%r')}`);
      } else if (/^\/(?:r|reply)\s+([\s\S]+)$/i.test(raw)) {
        const msg = /^\/(?:r|reply)\s+([\s\S]+)$/i.exec(raw)[1].trim();
        if (!PL.lastPageFrom) {
          plPush(PL.cur, '<div class="er-sys" data-tag="PAGE">No recent incoming page to reply to. Use @handle message.</div>');
        } else {
          plWire(`page ${PL.lastPageFrom}=${msg.replace(/\r?\n/g, '%r')}`);
        }
      } else if (/^\/page\s+([\s\S]+)$/i.test(raw)) {
        const rest = /^\/page\s+([\s\S]+)$/i.exec(raw)[1].trim();
        plWire(`page ${rest.replace(/\r?\n/g, '%r')}`);
      } else if (/^\/cmd\s+([\s\S]+)$/i.test(raw)) {
        const c = /^\/cmd\s+([\s\S]+)$/i.exec(raw)[1].trim();
        plPush(PL.cur, `<div class="er-cmd">${esc(c)}</div>`); plWire(c);
      } else if (raw.startsWith('!')) {
        const c = raw.slice(1).trim();
        if (c) { plPush(PL.cur, `<div class="er-cmd">${esc(c)}</div>`); plWire(c); }
      } else if (raw.startsWith('/')) { const cmd = '+' + raw.slice(1); plPush(PL.cur, `<div class="er-cmd">${esc(raw)}</div>`); plWire(cmd); }
      else if (raw.startsWith('+') || raw.startsWith('@')) { plPush(PL.cur, `<div class="er-cmd">${esc(raw)}</div>`); plWire(raw); }
      else if (raw.startsWith(':')) plWire('pose ' + raw.slice(1).trim());
      else if (PL.mode === 'page') {
        if (!PL.lastPageFrom) {
          plPush(PL.cur, '<div class="er-sys" data-tag="PAGE">No recent incoming page. Type @handle message.</div>');
        } else {
          plWire(`page ${PL.lastPageFrom}=${raw.replace(/\r?\n/g, '%r')}`);
        }
      }
      else if (PL.mode === 'cmd') { plPush(PL.cur, `<div class="er-cmd">${esc(raw)}</div>`); plWire(raw); }
      else if (PL.cur !== 'room') {
        const curCh = PL.ch.find((c) => c.k === PL.cur);
        if (curCh && curCh.alias) {
          plWire(`${curCh.alias} ${PL.mode === 'pose' ? ':' : ''}${raw.replace(/\r?\n/g, '%r')}`);
        } else {
          plWire('say ' + raw.replace(/\r?\n/g, '%r'));
        }
      }
      else if (PL.mode === 'pose') plWire('pose ' + raw.replace(/\r?\n/g, '%r'));
      else if (PL.mode === 'ooc') plWire('ooc ' + raw.replace(/\r?\n/g, '%r'));
      else plWire('say ' + raw.replace(/\r?\n/g, '%r'));
    };
    $('#pl-form')?.addEventListener('submit', (e) => { e.preventDefault(); submitLine(); });
    inp?.addEventListener('input', plGrow);
    inp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitLine(); }
      else if (e.key === 'Escape') { inp.value = ''; plGrow(); $('#pl-ac').hidden = true; }
      else if (e.key === 'ArrowUp' && PL.hist.length) { e.preventDefault(); PL.hi = Math.max(0, PL.hi - 1); inp.value = PL.hist[PL.hi] || ''; plGrow(); }
    });
    $('#pl-mode')?.addEventListener('click', () => {
      const modes = ['say', 'pose', 'ooc', 'cmd', 'page'];
      const ph = {
        say: 'Say something to the room',
        pose: 'Pose an action...',
        ooc: 'Out-of-character chat...',
        cmd: 'Raw MUX command (e.g. look, who)...',
        page: PL.lastPageFrom ? `Quick-reply page to ${PL.lastPageFrom} (or @handle msg)...` : 'Page someone (@handle message)...'
      };
      PL.mode = modes[(modes.indexOf(PL.mode) + 1) % modes.length];
      const btn = $('#pl-mode');
      btn.textContent = PL.mode.toUpperCase();
      btn.dataset.m = PL.mode;
      btn.setAttribute('aria-label', 'Input mode: ' + PL.mode + '. Press to change.');
      if (inp) inp.placeholder = ph[PL.mode];
    });
    $('#ar-off')?.addEventListener('click', () => {
      plWire('+matrix/off');
      NET.on = false;
      $('#ar-strip').hidden = true;
      $('.pl-feedwrap')?.classList.remove('ar');
      if ($('#ar-toasts')) $('#ar-toasts').textContent = '';
      plFit();
    });
    $('#pl-ched')?.addEventListener('click', () => {
      PL.editChans = !PL.editChans;
      renderChans();
    });
    $('#pl-chans')?.addEventListener('change', (e) => {
      const cb = e.target.closest('[data-ch-tog]'); if (!cb) return;
      const nm = cb.dataset.chTog, alias = cb.dataset.chAlias || nm.toLowerCase();
      plWire(cb.checked ? `addcom ${alias}=${nm}` : `delcom ${alias}`);
    });
    pv.addEventListener('click', (e) => {
      const ch = e.target.closest('[data-ch]');
      if (ch) {
        PL.cur = ch.dataset.ch;
        const tab = PL.ch.find((c) => c.k === PL.cur);
        if (tab) tab.unread = 0;
        renderChans();
        if (tab && tab.kind === 'chan') {
          if ($('#pl-c1')) $('#pl-c1').textContent = 'Channel';
          if ($('#pl-c2')) $('#pl-c2').textContent = tab.label;
          if (inp && PL.mode === 'say') inp.placeholder = `Talk on ${tab.label}...`;
        } else {
          if ($('#pl-c1')) $('#pl-c1').textContent = 'Room';
          if ($('#pl-c2')) $('#pl-c2').textContent = (ROOM.name || 'Night City') + (ROOM.dbref ? `(${ROOM.dbref})` : '');
          if (inp && PL.mode === 'say') inp.placeholder = 'Say something to the room';
        }
        $('#pl-feed').innerHTML = '';
        (tab?.feed || []).forEach((h) => { const f = erClean(h); [...f.children].forEach(erDecorate); $('#pl-feed').append(f); });
        $('#pl-feed').scrollTop = $('#pl-feed').scrollHeight;
      }
      const nj = e.target.closest('[data-netjoin]'); if (nj) plWire(nj.dataset.netacc === 'public' ? '+matrix/join ' + nj.dataset.netjoin : '+netrun/jack ' + nj.dataset.netjoin);
      const nk = e.target.closest('[data-netkey]'); if (nk && inp) { inp.value = '/matrix/key ' + nk.dataset.netkey + '='; inp.focus(); }
      const nh = e.target.closest('[data-nethack]'); if (nh) plWire('+matrix/hack ' + nh.dataset.nethack);
      const nl = e.target.closest('[data-netlook]'); if (nl) plWire('+matrix/look ' + nl.dataset.netlook);
      const nr = e.target.closest('[data-netreply]'); if (nr && inp) { inp.value = '@' + nr.dataset.netreply + ' '; inp.focus(); }
      const mv = e.target.closest('[data-nrmove]'); if (mv) plWire('+netrun/move ' + mv.dataset.nrmove);
      const na = e.target.closest('[data-nract]'); if (na) plWire('+netrun/action ' + na.dataset.nract);
      const lk = e.target.closest('[data-look]'); if (lk) plWire(lk.dataset.look);
      const ex = e.target.closest('[data-exit]'); if (ex) plWire(ex.dataset.exit);
      const dc = e.target.closest('[data-cmd]'); if (dc) plWire(dc.dataset.cmd);
      if (e.target.closest('#nr-end')) plWire('+netrun/endturn');
      if (e.target.closest('#nr-out')) plWire('+netrun/jack_out');
      if (e.target.closest('#nr-tog')) $('#nr')?.classList.toggle('min');
      const syncDrawers = () => {
        const lOpen = $('#pl-dl')?.classList.contains('open');
        const rOpen = $('#pl-dr')?.classList.contains('open');
        const any = !!(lOpen || rOpen);
        $('#pl-scrim')?.classList.toggle('on', any);
        document.documentElement.classList.toggle('pl-dz', any);
        document.documentElement.classList.toggle('pl-lock', any);
        $('[data-drawer="l"]')?.setAttribute('aria-expanded', String(!!lOpen));
        $('[data-drawer="r"]')?.setAttribute('aria-expanded', String(!!rOpen));
      };
      const dr = e.target.closest('[data-drawer]');
      if (dr) {
        const isL = dr.dataset.drawer === 'l';
        const el = isL ? $('#pl-dl') : $('#pl-dr');
        const other = isL ? $('#pl-dr') : $('#pl-dl');
        if (other) other.classList.remove('open');
        if (el) el.classList.toggle('open');
        syncDrawers();
      }
      if (e.target.closest('.pl-dx') || e.target.closest('#pl-scrim')) {
        $('#pl-dl')?.classList.remove('open');
        $('#pl-dr')?.classList.remove('open');
        syncDrawers();
      }
    });
    inp?.addEventListener('input', () => {
      const m = /^\/(\S*)$/.exec(inp.value);
      const ul = $('#pl-ac'); if (!ul) return;
      if (!m) { ul.hidden = true; return; }
      const hits = PL_CMDS.filter(([n]) => n.includes(m[1].toLowerCase())).slice(0, 8);
      if (!hits.length) { ul.hidden = true; return; }
      ul.innerHTML = hits.map(([n, a, d]) => `<li data-ac="/${esc(n)}${a ? ' ' : ''}"><b>/${esc(n)}</b> <i>${esc(a)}</i> <span>${esc(d)}</span></li>`).join('');
      ul.hidden = false;
    });
    $('#pl-ac')?.addEventListener('mousedown', (e) => {
      const li = e.target.closest('[data-ac]'); if (!li) return;
      e.preventDefault(); inp.value = li.dataset.ac; $('#pl-ac').hidden = true; inp.focus();
    });
  }

  function initDeck() {
    const dv = $('#deckview'); if (!dv) return;
    try {
      const meta = JSON.parse(dv.dataset.char || '{}');
      Object.assign(CHR, meta);
      if (meta.deck_quality) DK.quality = meta.deck_quality;
      DK.n = 0;
      DK.installed = (meta.deck_installed || []).map((nm) => dkIdFromCanon(nm)).filter(Boolean).map((id) => ({ u: ++DK.n, id }));
      DK.stash = (meta.deck_stash || []).map((nm) => dkIdFromCanon(nm)).filter(Boolean);
      DK.inv = Array.isArray(meta.deck_inv) ? meta.deck_inv : [];
      if (!DK.installed.some((x) => x.u === DK.sel)) DK.sel = DK.installed[0] ? DK.installed[0].u : 0;
    } catch (e) {}
    renderDeck();
    if (dv.dataset.bound) return;
    dv.dataset.bound = '1';
    async function postDeck(act, item) {
      const url = dv.dataset.deckPost || location.href;
      const tok = dv.dataset.csrf || (window.mw && mw.user && mw.user.tokens && mw.user.tokens.get('csrfToken')) || '';
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'X-Requested-With': 'fetch' },
          body: new URLSearchParams({ ed_deck_action: act, item, wpEditToken: tok }),
        });
        const data = await resp.json().catch(() => null);
        if (data && data.ok) {
          if (typeof PL !== 'undefined' && PL.sock && PL.sock.readyState === 1) await pjaxGo(location.href, false);
          else location.reload();
        }
      } catch (err) {}
    }
    dv.addEventListener('click', (e) => {
      const q = (a) => e.target.closest(`[data-${a}]`);
      let b;
      if ((b = q('dkbay'))) {
        DK.sel = +b.dataset.dkbay;
        dv.querySelectorAll('.dk-bay[data-dkbay]').forEach((x) => x.setAttribute('aria-pressed', String(+x.dataset.dkbay === DK.sel)));
        const det = $('#dk-det'); if (det) det.innerHTML = dkDetail();
        return;
      }
      if ((b = q('dkgo'))) {
        const g = b.dataset.dkgo;
        DK.tab = g === 'deck' ? 'buy' : 'stash';
        DK.filter = g === 'deck' ? 'deck' : 'all';
        renderDeck();
        $('#dk-bar')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      if ((b = q('dktab'))) { DK.tab = b.dataset.dktab; DK.filter = 'all'; renderDeck(); return; }
      if ((b = q('dkfil'))) { DK.filter = b.dataset.dkfil; renderDeck(); return; }
      if ((b = q('dkinst'))) {
        const d = DKI[b.dataset.dkinst]; if (!d) return;
        b.disabled = true; b.textContent = '...';
        postDeck('install', d[0]);
        return;
      }
      if ((b = q('dkeject'))) {
        const u = +b.dataset.dkeject, x = DK.installed.find((a) => a.u === u);
        const d = x && DKI[x.id]; if (!d) return;
        b.disabled = true; b.textContent = '...';
        postDeck('eject', d[0]);
        return;
      }
      if ((b = q('dkstash'))) {
        b.disabled = true; b.textContent = '...';
        postDeck('stash', b.dataset.dkstash);
        return;
      }
      if ((b = q('dkunstash'))) {
        const d = DKI[b.dataset.dkunstash]; if (!d) return;
        b.disabled = true; b.textContent = '...';
        postDeck('unstash', d[0]);
        return;
      }
      if ((b = q('dkbuy'))) {
        const d = DKI[b.dataset.dkbuy]; if (!d) return;
        b.disabled = true; b.textContent = '...';
        postDeck('buy', d[0]);
      }
    });
    window.addEventListener('resize', () => { if ($('#deckview')) dkTrace(); });
  }

  function initCharacterPortrait() {
    const ctl = $('.char-portrait-ctl');
    if (!ctl || ctl.dataset.bound) return;
    ctl.dataset.bound = '1';
    const handle = ctl.dataset.portraitHandle || plMe();
    const box = $('#char-av-box');
    const fileIn = $('#char-av-file');
    const urlIn = $('#char-av-in');
    const msg = $('#char-av-msg');
    const portraitEl = $('#char-portrait');
    const setMsg = (txt, cls) => {
      if (!msg) return;
      msg.textContent = txt;
      msg.className = 'char-portrait-msg' + (cls ? ' ' + cls : '');
    };
    const setPreview = (src) => {
      if (!portraitEl) return;
      if (src) {
        portraitEl.innerHTML = `<img src="${esc(src)}" alt="${esc(handle)}">`;
        avSet(handle, src);
        if (handle.toLowerCase() === plMe().toLowerCase()) { CHR.avatar = src; plRenderSide(); }
      } else {
        portraitEl.innerHTML = `<div class="char-portrait-empty"><span>NETWATCH // NO SIGNAL</span><b>@${esc(handle)}</b></div>`;
        if (handle.toLowerCase() === plMe().toLowerCase()) { CHR.avatar = ''; AVATARS.delete(handle.toLowerCase()); plRenderSide(); }
      }
    };
    const sendAvatarMux = (val) => new Promise((resolve) => {
      const cmd = `+avatar ${handle}=${val}`;
      if (PL.sock && PL.sock.readyState === 1 && PL.authed) {
        plWire(cmd);
        resolve(true);
        return;
      }
      let u = '', p = '';
      try { u = sessionStorage.getItem('er_mux_user') || CHR.handle || handle; p = sessionStorage.getItem('er_mux_pass') || ''; } catch (e) {}
      if (!u || !p) {
        resolve(false);
        return;
      }
      const sock = new WebSocket(WS_URL);
      let done = false;
      const finish = (ok) => { if (!done) { done = true; try { sock.close(); } catch (e) {} resolve(ok); } };
      const timer = setTimeout(() => finish(true), 4000);
      sock.onopen = () => {
        sock.send(`connect ${u} ${p}\n`);
        setTimeout(() => { if (sock.readyState === 1) sock.send(cmd + '\n'); }, 350);
      };
      sock.onmessage = (ev) => {
        if (typeof ev.data === 'string' && /\[AVATAR\]|Cleared avatar/i.test(ev.data)) {
          clearTimeout(timer);
          finish(true);
        }
      };
      sock.onerror = () => { clearTimeout(timer); finish(false); };
    });

    $('#char-av-up')?.addEventListener('click', () => fileIn?.click());
    $('#char-av-set')?.addEventListener('click', () => {
      if (!box) return;
      box.hidden = !box.hidden;
      if (!box.hidden) urlIn?.focus();
    });
    $('#char-av-clr')?.addEventListener('click', async () => {
      setMsg('Clearing portrait...', '');
      const ok = await sendAvatarMux('clear');
      if (!ok) return setMsg('Open Play once to link your MUX session, then retry.', 'err');
      setPreview('');
      setMsg('Portrait cleared.', 'ok');
    });
    $('#char-av-go')?.addEventListener('click', async () => {
      const val = (urlIn?.value || '').trim();
      if (!val) return setMsg('Enter File:Name.png or an image URL.', 'err');
      setMsg('Syncing portrait with MUX...', '');
      const ok = await sendAvatarMux(val);
      if (!ok) return setMsg('Open Play once to link your MUX session, then retry.', 'err');
      if (/^(\/images\/|https?:\/\/)/i.test(val)) setPreview(val);
      if (box) box.hidden = true;
      setMsg('Portrait update sent to MUX.', 'ok');
    });
    fileIn?.addEventListener('change', async () => {
      const file = fileIn.files && fileIn.files[0];
      fileIn.value = '';
      if (!file) return;
      if (file.size > 10 * 1024 * 1024) return setMsg('Max file size is 10 MB.', 'err');
      const extMatch = /\.([a-z0-9]+)$/i.exec(file.name);
      const ext = extMatch ? extMatch[1].toLowerCase() : 'png';
      const safeHandle = handle.replace(/[^A-Za-z0-9_-]/g, '_') || 'Runner';
      const targetName = `Portrait_${safeHandle}.${ext}`;
      setMsg('Uploading to MediaWiki...', '');
      try {
        await mw.loader.using('mediawiki.api');
        const api = new mw.Api();
        const token = await api.getEditToken();
        const fd = new FormData();
        fd.append('action', 'upload');
        fd.append('format', 'json');
        fd.append('filename', targetName);
        fd.append('ignorewarnings', '1');
        fd.append('comment', `Character portrait for ${handle}`);
        fd.append('token', token);
        fd.append('file', file);
        const resp = await fetch(mw.util.wikiScript('api'), { method: 'POST', body: fd, credentials: 'same-origin' });
        const res = await resp.json();
        if (res && res.error) throw new Error(res.error.info || res.error.code || 'Upload failed.');
        let up = res && res.upload ? res.upload : {};
        if (up.result === 'Warning' && up.filekey) {
          const fd2 = new FormData();
          fd2.append('action', 'upload');
          fd2.append('format', 'json');
          fd2.append('filename', targetName);
          fd2.append('filekey', up.filekey);
          fd2.append('ignorewarnings', '1');
          fd2.append('comment', `Character portrait for ${handle}`);
          fd2.append('token', token);
          const resp2 = await fetch(mw.util.wikiScript('api'), { method: 'POST', body: fd2, credentials: 'same-origin' });
          const res2 = await resp2.json();
          if (res2 && res2.error) throw new Error(res2.error.info || res2.error.code || 'Upload failed.');
          up = res2 && res2.upload ? res2.upload : up;
        }
        if (up.result !== 'Success') {
          const warnKey = up.warnings ? Object.keys(up.warnings)[0] : '';
          throw new Error(warnKey || up.result || 'Upload failed.');
        }
        const fname = up.filename || targetName;
        const imgUrl = up.imageinfo && up.imageinfo.url ? up.imageinfo.url : '';
        if (imgUrl) setPreview(imgUrl + (imgUrl.indexOf('?') === -1 ? '?' : '&') + 't=' + Date.now());
        setMsg('Linking portrait in MUX...', '');
        const ok = await sendAvatarMux('File:' + fname);
        if (!ok) return setMsg(`Uploaded File:${fname}, open Play once to sync MUX.`, 'err');
        setMsg(`Portrait updated (File:${fname}).`, 'ok');
      } catch (err) {
        const em = (err && (err.message || err)) ? String(err.message || err) : 'Upload failed.';
        setMsg(em, 'err');
      }
    });
  }

  function initSheetGear() {
    if (document.body.dataset.gearBound) return;
    document.body.dataset.gearBound = '1';
    document.addEventListener('submit', async (e) => {
      const sheetForm = e.target.closest('.ed-sheet-act-form');
      if (sheetForm) {
        e.preventDefault();
        const btn = sheetForm.querySelector('button[type="submit"]');
        if (!btn || btn.disabled) return;
        const h = sheetForm.dataset.sheetHandle || 'character';
        if (!window.confirm('Unapprove ' + h + ' and return them to chargen?')) return;
        const tokInput = sheetForm.querySelector('input[name="wpEditToken"]');
        const actInput = sheetForm.querySelector('input[name="ed_sheet_action"]');
        const tok = (tokInput && tokInput.value) || (window.mw && mw.user && mw.user.tokens && mw.user.tokens.get('csrfToken')) || '';
        const act = (actInput && actInput.value) || '';
        if (!tok || !act) { sheetForm.submit(); return; }
        btn.disabled = true;
        const prevTxt = btn.textContent;
        btn.textContent = '...';
        try {
          const resp = await fetch(sheetForm.action, {
            method: 'POST',
            headers: { 'X-Requested-With': 'fetch' },
            body: new URLSearchParams({ ed_sheet_action: act, wpEditToken: tok }),
          });
          const data = await resp.json().catch(() => null);
          if (!data || !data.ok) {
            btn.disabled = false;
            btn.textContent = prevTxt;
            return;
          }
          if (typeof PL !== 'undefined' && PL.sock && PL.sock.readyState === 1) {
            await pjaxGo(location.href, false);
          } else {
            location.reload();
          }
        } catch (err) {
          btn.disabled = false;
          btn.textContent = prevTxt;
        }
        return;
      }
      const form = e.target.closest('.ed-gear-form');
      if (!form) return;
      e.preventDefault();
      const btn = form.querySelector('.ed-gear-btn');
      if (!btn || btn.disabled) return;
      const gid = form.dataset.gearId || '';
      const act = form.dataset.gearAct || '';
      const tokInput = form.querySelector('input[name="wpEditToken"]');
      const tok = (tokInput && tokInput.value) || (window.mw && mw.user && mw.user.tokens && mw.user.tokens.get('csrfToken')) || '';
      if (!gid || !act || !tok) {
        form.submit();
        return;
      }
      btn.disabled = true;
      const prevTxt = btn.textContent;
      btn.textContent = '...';
      try {
        const resp = await fetch(form.action, {
          method: 'POST',
          headers: { 'X-Requested-With': 'fetch' },
          body: new URLSearchParams({ ed_gear_action: act, gear_id: gid, wpEditToken: tok }),
        });
        const data = await resp.json().catch(() => null);
        if (!data || !data.ok) {
          btn.disabled = false;
          btn.textContent = prevTxt;
          return;
        }
        if (typeof PL !== 'undefined' && PL.sock && PL.sock.readyState === 1) {
          await pjaxGo(location.href, false);
        } else {
          location.reload();
        }
      } catch (err) {
        btn.disabled = false;
        btn.textContent = prevTxt;
      }
    });
  }

  function initChargen() {
    const root = $('#cgview');
    if (!root || root.dataset.bound) return;
    root.dataset.bound = '1';
    let CG;
    try { CG = JSON.parse(root.dataset.cg || '{}'); } catch (e) { return; }
    let tab = 'method';
    let skQuery = '';
    let skFilter = 'all';
    let cwQuery = '';
    let cwFilter = 'all';
    let grQuery = '';
    let grFilter = 'all';
    let busy = false;
    let toastMsg = '';
    let toastCls = '';
    let confirmReset = false;
    let showStaff = false;

    const calcStats = (d) => {
      const st = (d && d.stats) || {};
      return (CG.catalog.stats || []).reduce((a, k) => a + (Number(st[k]) || 0), 0);
    };
    const calcSkills = (d) => {
      const sk = (d && d.skills) || {};
      const x2 = new Set(CG.catalog.x2Skills || []);
      return Object.entries(sk).reduce((a, [k, v]) => a + (Number(v) || 0) * (x2.has(k) ? 2 : 1), 0);
    };
    const effBody = (d) => {
      let b = Number((d && d.stats && d.stats.BODY) || 5);
      let hasSigma = false;
      ((d && d.chrome) || []).forEach((cw) => {
        if (cw.name === 'Grafted Muscle and Bone Lace') b = Math.min(10, b + 2);
        else if (cw.name === 'Implanted Linear Frame Sigma') hasSigma = true;
      });
      if (hasSigma) b = Math.max(b, 12);
      return b;
    };
    const effEmp = (c) => Math.floor(Math.max(0, Number((c && c.hum) || 0)) / 10);
    const postAction = async (params) => {
      if (busy) return;
      busy = true;
      render();
      try {
        const fd = new FormData();
        fd.append('ajax', '1');
        fd.append('wpEditToken', CG.csrf || '');
        Object.entries(params || {}).forEach(([k, v]) => fd.append(k, String(v)));
        const resp = await fetch(CG.actionUrl, { method: 'POST', body: fd, credentials: 'same-origin' });
        const json = await resp.json();
        if (json && json.data) CG.data = json.data;
        if (json && json.cgConfig) CG.cgConfig = json.cgConfig;
        toastMsg = (json && json.output) ? String(json.output) : (json && json.ok ? 'Updated.' : 'Command failed.');
        toastCls = (json && json.ok) ? 'ok' : 'err';
      } catch (err) {
        toastMsg = 'Failed to reach TinyMUX chargen.';
        toastCls = 'err';
      } finally {
        busy = false;
        render();
      }
    };

    const render = () => {
      const d = CG.data || {};
      const c = d.char || null;
      const cat = CG.catalog || {};
      const locked = !!(c && (+c.approved === 1 || String(c.stage) === 'submitted'));
      const isStreetrat = !!(c && String(c.method || '') === 'streetrat');
      const isRolled = isStreetrat || !!(c && String(c.method || '') === 'edgerunner');
      const cfg = CG.cgConfig || {};
      const disRoles = new Set((cfg.disabledRoles || []).map((x) => String(x).toLowerCase()));
      const disMethods = new Set((cfg.disabledMethods || []).map((x) => String(x).toLowerCase()));
      const statSum = calcStats(d);
      const skillSum = calcSkills(d);
      const bgText = c && c.bg ? String(c.bg).replace(/%r/gi, '\n').trim() : '';
      const hasRole = !!(c && c.role);
      const hasBg = bgText.length > 0;
      const rs = d.role_specs || {};
      const roleLow = String((c && c.role) || '').toLowerCase();
      let roleSpecOk = true;
      let roleSpecSummary = 'RANK 4 ACTIVE';
      if (roleLow === 'tech') {
        const mk = rs.maker || {};
        const mkSum = ['Field_Expertise', 'Upgrade_Expertise', 'Fabrication_Expertise', 'Invention_Expertise'].reduce((a, k) => a + Number(mk[k] || 0), 0);
        roleSpecOk = mkSum === 8;
        roleSpecSummary = `MAKER ${mkSum}/8 PTS`;
      } else if (roleLow === 'medtech') {
        const md = rs.medicine || {};
        const mdSum = ['Surgery', 'Pharmaceuticals', 'Cryosystem_Operation'].reduce((a, k) => a + Number(md[k] || 0), 0);
        const pNeed = Number(md.Pharmaceuticals || 0);
        const pHave = (rs.pharma || []).length;
        roleSpecOk = mdSum === 4 && pHave === pNeed;
        roleSpecSummary = `MEDICINE ${mdSum}/4 · DRUGS ${pHave}/${pNeed}`;
      } else if (roleLow === 'nomad') {
        const hasVeh = !!(rs.moto_veh);
        const uHave = (rs.moto_upg || []).length;
        roleSpecOk = hasVeh && uHave === 3;
        roleSpecSummary = `MOTO ${hasVeh ? rs.moto_veh.replace(/_/g, ' ') : 'NO VEHICLE'} · ${uHave}/3 UPG`;
      } else if (roleLow === 'exec') {
        roleSpecOk = !!(rs.exec_team);
        roleSpecSummary = rs.exec_team ? `TEAM: ${rs.exec_team.replace(/_/g, ' ')}` : 'PICK TEAM MEMBER';
      } else if (roleLow === 'fixer') {
        roleSpecOk = !!(rs.fixer_lang);
        roleSpecSummary = rs.fixer_lang ? `GREASE: ${rs.fixer_lang.replace(/_/g, ' ')}` : 'PICK LANGUAGE';
      }
      const statsOk = isRolled ? true : statSum <= 62;
      const skillsOk = isStreetrat ? true : skillSum <= 86;
      const ready = hasRole && roleSpecOk && hasBg && statsOk && skillsOk;
      const eBody = effBody(d);
      const eEmp = effEmp(c);

      if (!c) {
        root.innerHTML = `<div class="wrap cg-wrap">
          <div class="ed-hud-panel cg-empty">
            <h2 class="char-sec-title">INITIALIZE CHARGEN</h2>
            <p>No CPR character sheet on file for <strong>@${esc(CG.handle)}</strong>.</p>
            <button type="button" class="jb-btn yl" data-cg-act="start"${busy ? ' disabled' : ''}>START +CG</button>
          </div>
        </div>`;
        return;
      }

      const hdr = `<div class="jb-head">
        <div>
          <p class="jb-tag"><span>// CHARGEN</span><b>@${esc(CG.handle)} · ${esc(String(c.stage || 'method').toUpperCase())}</b></p>
          <h1 class="jb-title">Character Generation</h1>
          <p class="jb-sub">Cyberpunk RED // Allocate stats, skills, chrome &amp; gear, write +bg, and submit for approval</p>
        </div>
        <div class="cg-hdr-acts">
          ${CG.isStaff ? `<button type="button" class="jb-btn${showStaff ? ' yl' : ''}" id="cg-staff-btn">Staff Settings</button>` : ''}
          ${!locked ? (confirmReset
            ? `<button type="button" class="jb-btn danger" id="cg-reset-yes"${busy ? ' disabled' : ''}>Confirm Wipe</button><button type="button" class="jb-btn" id="cg-reset-no"${busy ? ' disabled' : ''}>Cancel</button>`
            : `<button type="button" class="jb-btn danger" id="cg-reset"${busy ? ' disabled' : ''}>Restart</button>`) : ''}
          <a class="jb-btn" href="${esc(CG.sheetUrl)}">View +sheet</a>
          <a class="jb-btn yl" href="${esc(CG.playUrl)}">Back to Play</a>
        </div>
      </div>`;

      const strip = `<div class="cg-strip">
        <div class="cg-kpi"><span>METHOD</span><b>${esc(String(c.method || 'complete').toUpperCase())}</b></div>
        <div class="cg-kpi"><span>EDDIES</span><b class="y">${Number(c.eb || 0).toLocaleString()} eb${!isRolled && Number(c.fashion_eb || 0) > 0 ? ` <small>(+${Number(c.fashion_eb)} fsh)</small>` : ''}</b></div>
        <div class="cg-kpi"><span>HP / HUM</span><b>${Number(c.hp || 0)} / ${Number(c.hum || 0)}</b></div>
        <div class="cg-kpi ${hasRole ? 'ok' : 'bad'}"><span>ROLE</span><b>${hasRole ? 'OK' : 'NEEDED'}</b></div>
        <div class="cg-kpi ${isRolled ? 'ok' : (statSum === 62 ? 'ok' : (statSum > 62 ? 'bad' : 'warn'))}"><span>STATS</span><b>${isRolled ? `${statSum} PTS` : `${statSum} / 62`}</b></div>
        <div class="cg-kpi ${isStreetrat ? 'ok' : (skillSum === 86 ? 'ok' : (skillSum > 86 ? 'bad' : 'warn'))}"><span>SKILLS</span><b>${isStreetrat ? `${skillSum} PTS` : `${skillSum} / 86`}</b></div>
        <div class="cg-kpi ${hasBg ? 'ok' : 'bad'}"><span>+BG DOSSIER</span><b>${hasBg ? 'ON FILE' : 'REQUIRED'}</b></div>
      </div>`;

      const chromeCount = (d.chrome || []).length;
      const cyberInvCount = (d.cyber_inv || []).length;
      const gearCount = (d.gear || []).length;
      const tabs = [
        ['method', '01', 'METHOD & ROLE', hasRole ? `${String(c.role).toUpperCase()}${!roleSpecOk ? ' · SPEC!' : ''}` : 'PICK ROLE', !hasRole ? 'bad' : (roleSpecOk ? 'ok' : 'warn')],
        ['stats', '02', 'STATS', isRolled ? `${statSum} PTS (ROLLED)` : `${statSum} / 62 PTS`, isRolled ? 'ok' : (statSum === 62 ? 'ok' : (statSum > 62 ? 'bad' : 'warn'))],
        ['skills', '03', 'SKILLS', isStreetrat ? `${skillSum} PTS (TEMPLATE)` : `${skillSum} / 86 PTS`, isStreetrat ? 'ok' : (skillSum === 86 ? 'ok' : (skillSum > 86 ? 'bad' : 'warn'))],
        ['chrome', '04', 'CYBERWARE', `${chromeCount} IMPLANTS${cyberInvCount ? ` · +${cyberInvCount} BAG` : ''}`, chromeCount > 0 ? 'ok' : ''],
        ['gear', '05', 'GEAR & OUTFIT', `${gearCount} ITEMS · ${Number(c.eb || 0).toLocaleString()} EB`, gearCount > 0 ? 'ok' : ''],
        ['dossier', '06', '+BG & SUBMIT', hasBg ? 'READY' : '+BG REQUIRED', hasBg ? 'ok' : 'bad'],
      ].map(([k, num, lbl, sub, st]) => `<button type="button" role="tab" aria-selected="${tab === k}" class="cg-tab${tab === k ? ' on' : ''}${st ? ' ' + st : ''}" data-cg-tab="${k}"><span class="cg-tn">${num}</span><span class="cg-tl"><b>${lbl}</b><small>${esc(sub)}</small></span></button>`).join('');

      const toast = toastMsg ? `<div class="cg-toast ${toastCls}" role="status">${esc(toastMsg).replace(/\n/g, '<br>')}</div>` : '';
      const lockBanner = locked ? `<div class="cg-lock">Character is ${+c.approved === 1 ? 'APPROVED' : 'SUBMITTED'}. Core stats, skills, cyberware, and gear are locked; +bg remains editable.</div>` : '';
      const staffPanel = (CG.isStaff && showStaff) ? `<section class="ed-hud-panel ed-sheet-block cg-staff-panel">
        <div class="cg-barhead"><h2 class="char-sec-title">// STAFF CHARGEN GATES</h2><span>Toggle paths live on server (+cg/toggle/method &amp; +cg/toggle/role)</span></div>
        <h3 class="cg-subh">CREATION METHODS</h3>
        <div class="cg-gate-grid">${(cat.methods || []).map((m) => {
          const dis = disMethods.has(m.id.toLowerCase());
          return `<button type="button" class="cg-gate ${dis ? 'off' : 'on'}" data-cg-tgm="${esc(m.id)}"${busy ? ' disabled' : ''}><span>${esc(m.name)}</span><b>${dis ? 'OFF' : 'ON'}</b></button>`;
        }).join('')}</div>
        <h3 class="cg-subh">ROLES</h3>
        <div class="cg-gate-grid">${(cat.roles || []).map((r) => {
          const dis = disRoles.has(r.name.toLowerCase());
          return `<button type="button" class="cg-gate ${dis ? 'off' : 'on'}" data-cg-tgr="${esc(r.name)}"${busy ? ' disabled' : ''}><span>${esc(r.name)}</span><b>${dis ? 'OFF' : 'ON'}</b></button>`;
        }).join('')}</div>
      </section>` : '';

      let body = '';
      if (tab === 'method') {
        const methods = (cat.methods || []).map((m) => {
          const on = String(c.method || '').toLowerCase() === m.id;
          const dis = disMethods.has(m.id.toLowerCase());
          return `<button type="button" class="cg-pick${on ? ' on' : ''}${dis ? ' dis' : ''}" data-cg-method="${esc(m.id)}"${locked || busy || dis ? ' disabled' : ''}>
            <span class="cg-pk-t"><b>${esc(m.name)}</b><em>${esc(m.eb)}${dis ? ' <span class="cg-dis-tag">DISABLED</span>' : ''}</em></span>
            <small>${esc(m.desc)}</small>
          </button>`;
        }).join('');
        const roles = (cat.roles || []).map((r) => {
          const on = String(c.role || '').toLowerCase() === r.name.toLowerCase();
          const dis = disRoles.has(r.name.toLowerCase());
          return `<button type="button" class="cg-pick${on ? ' on' : ''}${dis ? ' dis' : ''}" data-cg-role="${esc(r.name)}"${locked || busy || dis ? ' disabled' : ''}>
            <span class="cg-pk-t"><b>${esc(r.name)}</b><em>${esc(r.ability)}${dis ? ' <span class="cg-dis-tag">DISABLED</span>' : ''}</em></span>
            <small>${esc(r.desc)}</small>
          </button>`;
        }).join('');
        let specHtml = '';
        if (hasRole) {
          const abName = String(c.role_ability || 'Role Ability').toUpperCase();
          if (roleLow === 'tech') {
            const mk = rs.maker || {};
            const specs = [
              ['Field_Expertise', 'FIELD EXPERTISE', '+Rank to non-Maker Tech checks & 10m/Rank jury-rig'],
              ['Upgrade_Expertise', 'UPGRADE EXPERTISE', 'Lower HL, add option slot, conceal, or Excellent quality'],
              ['Fabrication_Expertise', 'FABRICATION EXPERTISE', 'Build items from 1 price tier lower materials'],
              ['Invention_Expertise', 'INVENTION EXPERTISE', 'Design new items & custom upgrades'],
            ];
            const mkSum = specs.reduce((a, [k]) => a + Number(mk[k] || 0), 0);
            const tiles = specs.map(([k, lbl, hint]) => {
              const v = Number(mk[k] || 0);
              return `<div class="cg-stat" title="${esc(hint)}"><span class="cg-st-k">${lbl}</span><div class="cg-step"><button type="button" data-cg-maker="${k}" data-cg-val="${v - 1}"${locked || busy || v <= 0 ? ' disabled' : ''}>-</button><b>${v}</b><button type="button" data-cg-maker="${k}" data-cg-val="${v + 1}"${locked || busy || v >= 4 ? ' disabled' : ''}>+</button></div></div>`;
            }).join('');
            specHtml = `<section class="ed-hud-panel ed-sheet-block"><div class="cg-barhead"><h2 class="char-sec-title">ROLE ABILITY // ${esc(abName)} (RANK 4 · ${mkSum} / 8 PTS)</h2><span>2 pts per Maker Rank · Max 4 per specialty · Remaining: <b>${8 - mkSum}</b></span></div><div class="cg-meter"><i style="width:${Math.min(100, Math.round((mkSum / 8) * 100))}%"></i></div><div class="cg-statgrid">${tiles}</div></section>`;
          } else if (roleLow === 'medtech') {
            const md = rs.medicine || {};
            const specs = [
              ['Surgery', 'SURGERY (x2 SKILL)'],
              ['Pharmaceuticals', 'PHARMACEUTICALS'],
              ['Cryosystem_Operation', 'CRYOSYSTEM OP.'],
            ];
            const mdSum = specs.reduce((a, [k]) => a + Number(md[k] || 0), 0);
            const pNeed = Number(md.Pharmaceuticals || 0);
            const pSet = new Set(rs.pharma || []);
            const tiles = specs.map(([k, lbl]) => {
              const v = Number(md[k] || 0);
              return `<div class="cg-stat"><span class="cg-st-k">${lbl}</span><div class="cg-step"><button type="button" data-cg-med="${k}" data-cg-val="${v - 1}"${locked || busy || v <= 0 ? ' disabled' : ''}>-</button><b>${v}</b><button type="button" data-cg-med="${k}" data-cg-val="${v + 1}"${locked || busy || v >= 4 ? ' disabled' : ''}>+</button></div></div>`;
            }).join('');
            const drugs = [
              ['Antibiotic', '+2 HP/day healing'],
              ['Rapidetox', 'Purges drugs/toxins'],
              ['Speedheal', 'Instant BODY+WILL HP'],
              ['Stim', 'Ignore Seriously Wounded 1hr'],
              ['Surge', '24hr no-sleep focus'],
            ].map(([dn, desc]) => {
              const on = pSet.has(dn);
              return `<button type="button" class="cg-pick${on ? ' on' : ''}" data-cg-drug="${dn}"${locked || busy || (!on && pSet.size >= pNeed) ? ' disabled' : ''}><span class="cg-pk-t"><b>${dn}</b><em>${on ? 'SYNTHESIZED' : 'AVAILABLE'}</em></span><small>${desc}</small></button>`;
            }).join('');
            specHtml = `<section class="ed-hud-panel ed-sheet-block"><div class="cg-barhead"><h2 class="char-sec-title">ROLE ABILITY // ${esc(abName)} (RANK 4 · ${mdSum} / 4 PTS)</h2><span>Allocate 4 Medicine specialty points · Remaining: <b>${4 - mdSum}</b></span></div><div class="cg-meter"><i style="width:${Math.min(100, Math.round((mdSum / 4) * 100))}%"></i></div><div class="cg-statgrid">${tiles}</div><h3 class="cg-subh">PHARMACEUTICAL FORMULAS (${pSet.size} / ${pNeed} SELECTED)</h3><div class="cg-cards">${drugs}</div></section>`;
          } else if (roleLow === 'nomad') {
            const curVeh = rs.moto_veh || '';
            const uSet = new Set(rs.moto_upg || []);
            const vehs = [
              ['Compact_Groundcar', 'Compact Groundcar', '50 SDP · 4 Seats', 'Street & Badlands coupe'],
              ['Roadbike', 'Roadbike', '35 SDP · 2 Seats', 'High-maneuverability combat bike'],
              ['Gyrocopter', 'Gyrocopter', '35 SDP · 2 Seats', 'Light rotorcraft recon flyer'],
              ['Jetski', 'Jetski', '35 SDP · 2 Seats', 'Bay & coastal interceptor'],
            ].map(([id, nm, sub, desc]) => `<button type="button" class="cg-pick${curVeh === id ? ' on' : ''}" data-cg-veh="${id}"${locked || busy ? ' disabled' : ''}><span class="cg-pk-t"><b>${nm}</b><em>${sub}</em></span><small>${desc}</small></button>`).join('');
            const upgs = [
              'Bulletproof_Glass', 'Communications_Center', 'NOS', 'Onboard_Flamethrower',
              'Onboard_Machine_Gun', 'Seating_Upgrade', 'Smuggling_Upgrade', 'Heavy_Chassis',
              'Onboard_Melee_Weapon', 'Combat_Plow', 'Deployable_Spike_Strip', 'Housing_Capacity',
            ].map((u) => {
              const on = uSet.has(u);
              return `<button type="button" class="cg-gate ${on ? 'on' : ''}" data-cg-upg="${u}"${locked || busy || (!on && uSet.size >= 3) ? ' disabled' : ''}><span>${u.replace(/_/g, ' ')}</span><b>${on ? 'INSTALLED' : '+'}</b></button>`;
            }).join('');
            specHtml = `<section class="ed-hud-panel ed-sheet-block"><div class="cg-barhead"><h2 class="char-sec-title">ROLE ABILITY // ${esc(abName)} (RANK 4 MOTORPOOL)</h2><span>1 Family Vehicle + 3 Rank-1 Upgrades (${uSet.size} / 3)</span></div><div class="cg-cards">${vehs}</div><h3 class="cg-subh">RANK 1 VEHICLE UPGRADES (${uSet.size} / 3)</h3><div class="cg-gate-grid">${upgs}</div></section>`;
          } else if (roleLow === 'exec') {
            const curMem = rs.exec_team || '';
            const mems = [
              ['Bodyguard', 'Bodyguard', 'Tactical Security', 'Close-protection heavy enforcer (Light Armorjack + VH Pistol)'],
              ['Covert_Operative', 'Covert Operative', 'Black Ops', 'Infiltration, bribery & popup VH Pistol cyberarm'],
              ['Company_Driver', 'Company Driver', 'Extraction', 'Radar/Sonar implant & armored Compact Groundcar'],
              ['Company_Netrunner', 'Company Netrunner', 'Subnet Ops', '7-slot corporate Cyberdeck & Pain Editor'],
            ].map(([id, nm, sub, desc]) => `<button type="button" class="cg-pick${curMem === id ? ' on' : ''}" data-cg-exec="${id}"${locked || busy ? ' disabled' : ''}><span class="cg-pk-t"><b>${nm}</b><em>${sub}</em></span><small>${desc}</small></button>`).join('');
            specHtml = `<section class="ed-hud-panel ed-sheet-block"><div class="cg-barhead"><h2 class="char-sec-title">ROLE ABILITY // ${esc(abName)} (RANK 4 PERKS &amp; STAFF)</h2><span>Includes Free Corporate Conapt &amp; Businesswear Signing Bonus</span></div><div class="cg-cards">${mems}</div></section>`;
          } else if (roleLow === 'fixer') {
            const curLang = rs.fixer_lang || '';
            const langs = [
              ['Language_Spanish', 'Spanish', 'Rank 4 Free'],
              ['Language_Japanese', 'Japanese', 'Rank 4 Free'],
              ['Language_Chinese', 'Chinese', 'Rank 4 Free'],
              ['Language_French', 'French', 'Rank 4 Free'],
              ['Language_German', 'German', 'Rank 4 Free'],
            ].map(([id, nm, sub]) => `<button type="button" class="cg-pick${curLang === id ? ' on' : ''}" data-cg-flang="${id}"${locked || busy ? ' disabled' : ''}><span class="cg-pk-t"><b>${nm}</b><em>${sub}</em></span><small>Operator Grease cultural fluency (does not cost skill pts).</small></button>`).join('');
            specHtml = `<section class="ed-hud-panel ed-sheet-block"><div class="cg-barhead"><h2 class="char-sec-title">ROLE ABILITY // ${esc(abName)} (RANK 4 GREASE &amp; REACH)</h2><span>Source up to Expensive (500eb) items · Buy 5 get 1 free · +1 Cultural Language at 4</span></div><div class="cg-cards">${langs}</div></section>`;
          } else {
            const blurbs = {
              rockerboy: 'Charismatic Impact 4 // Command small clubs & street crowds; fans perform favors on COOL + Charismatic Impact.',
              solo: 'Combat Awareness 4 // Distribute 4 tactical points dynamically in combat across Damage Deflection, Fumble Recovery, Initiative, Precision Attack, Spot Weakness, or Threat Detection.',
              netrunner: 'Interface 4 // 3 NET Actions per Turn; dive NET Architectures via Interface Plugs + Cyberdeck (+deck / Special:Deck synced automatically).',
              media: 'Credibility 4 // Passive Rumor checks up to DV11; published stories reach city-wide feeds with Believability 4/10 (+evidence bonuses).',
              lawman: 'Backup 4 // Roll d10 <= 4 as an Action in danger to summon 4 Local Beat Cops (or 2 County Mounties on a 6 arrival roll).',
            };
            specHtml = `<section class="ed-hud-panel ed-sheet-block"><div class="cg-barhead"><h2 class="char-sec-title">ROLE ABILITY // ${esc(abName)} (RANK 4)</h2><span>Active at Rank 4</span></div><p class="cg-note" style="margin:0">${esc(blurbs[roleLow] || `${abName} Rank 4 active.`)}</p></section>`;
          }
        }
        let kitHtml = '';
        if (hasRole && isRolled) {
          const kitPicks = rs.kit || {};
          const KIT_DEFS = {
            rockerboy: [['outfit_tool', 'OUTFIT TOOL', 'Electric Guitar', 'Instrument', 'Bug Detector', '2m Sweep']],
            solo: [
              ['weapon_2', 'MELEE / SHIELD', 'Heavy Melee Weapon', '3d6, ROF 2', 'Bulletproof Shield', '10 HP Cover'],
              ['cyber_opt', 'SOLO CYBERWARE', 'Sandevistan', '+3 Init (in Neural Link)', 'Wolvers', '3d6 Cyberarm/Meat'],
            ],
            netrunner: [
              ['prog_1', 'PROGRAM SLOT 3', 'Program: See Ya', '+2 Pathfinder', 'Program: Eraser', '+2 Cloak'],
              ['prog_2', 'PROGRAM SLOT 4', 'Program: Sword', '3d6 vs Black ICE', 'Program: Vrizzbolt', '1d6 Meat + -1 Act'],
              ['prog_3', 'PROGRAM SLOT 5', 'Program: Worm', '+2 Backdoor', 'Program: Sword', '3d6 vs Black ICE'],
            ],
            tech: [['weapon_1', 'PRIMARY WEAPON', 'Shotgun + Shells', '100 Basic + 10 Incend.', 'Assault Rifle + Ammo', '100 Basic + 10 Incend.']],
            medtech: [
              ['weapon_1', 'PRIMARY WEAPON', 'Shotgun + Shells', '100 Basic + 10 Incend.', 'Assault Rifle + Ammo', '100 Basic + 10 Incend.'],
              ['cyber_opt', 'INTERNAL CYBER', 'Nasal Filters', '2 HL · Gas Filter', 'Toxin Binders', '2 HL · Poison Resist'],
            ],
            media: [
              ['weapon_1', 'SIDEARM', 'Heavy Pistol', '3d6 + 50 Rounds', 'Very Heavy Pistol', '4d6 + 50 Rounds'],
              ['cyber_opt', 'AUDIO CYBER', 'Amplified Hearing', '3 HL · +2 Perception', 'Voice Stress Analyzer', '3 HL · +2 Human Perc.'],
            ],
            lawman: [
              ['weapon_1', 'LONGARM', 'Assault Rifle', '5d6 + 100 Rounds', 'Shotgun', '5d6 + 100 Shells'],
              ['offhand', 'TACTICAL KIT', 'Bulletproof Shield', '10 HP Cover', 'Smoke Grenade x2', 'Concealment'],
            ],
            exec: [
              ['outfit_tool', 'FIELD GEAR', 'Disposable Cell Phone x2', 'Burner Comms', 'Grapple Gun', '30m Line'],
              ['cyber_opt', 'FASHIONWARE', 'Biomonitor', '0 HL · Vitals', 'Techhair', '0 HL · Style'],
            ],
            fixer: [
              ['weapon_2', 'SECOND PISTOL', 'Heavy Pistol + H Ammo', '3d6 + 100 Rounds', 'Very Heavy Pistol + VH Ammo', '4d6 + 100 Rounds'],
              ['cyber_opt', 'FIXER CYBER', 'Neural Link + Interface Plugs', '14 HL · Direct Link', 'Wolvers', '7 HL · Concealed Blade'],
            ],
            nomad: [
              ['weapon_1', 'SIDEARM', 'Heavy Pistol + H Ammo', '3d6 + 100 Rounds', 'Very Heavy Pistol + VH Ammo', '4d6 + 100 Rounds'],
              ['cyber_opt', 'NOMAD CYBER', 'Neural Link + Interface Plugs', '14 HL · Vehicle Link', 'Wolvers', '7 HL · Concealed Blade'],
            ],
          };
          const defs = KIT_DEFS[roleLow] || [];
          if (defs.length) {
            const rows = defs.map(([k, lbl, o1, d1, o2, d2]) => {
              const cur = Number(kitPicks[k] || 1) === 2 ? 2 : 1;
              return `<div class="cg-kit-group"><h3 class="cg-subh" style="margin-top:8px">${lbl}</h3><div class="cg-cards">
                <button type="button" class="cg-pick${cur === 1 ? ' on' : ''}" data-cg-kit="${k}" data-cg-kval="1"${locked || busy ? ' disabled' : ''}><span class="cg-pk-t"><b>${esc(o1)}</b><em>OPTION 1</em></span><small>${esc(d1)}</small></button>
                <button type="button" class="cg-pick${cur === 2 ? ' on' : ''}" data-cg-kit="${k}" data-cg-kval="2"${locked || busy ? ' disabled' : ''}><span class="cg-pk-t"><b>${esc(o2)}</b><em>OPTION 2</em></span><small>${esc(d2)}</small></button>
              </div></div>`;
            }).join('');
            kitHtml = `<section class="ed-hud-panel ed-sheet-block"><div class="cg-barhead"><h2 class="char-sec-title">ROLE KIT CHOICES (${esc(c.method.toUpperCase())})</h2><span>Pick your Cyberpunk RED starting gear &amp; cyberware options (+cg/kit)</span></div>${rows}</section>`;
          }
        }
        body = `<section class="ed-hud-panel ed-sheet-block"><h2 class="char-sec-title">CREATION METHOD</h2><div class="cg-cards">${methods}</div></section>
          <section class="ed-hud-panel ed-sheet-block"><h2 class="char-sec-title">ROLE SELECTION</h2><div class="cg-cards cg-roles">${roles}</div></section>${specHtml}${kitHtml}`;
      } else if (tab === 'stats') {
        const stMap = d.stats || {};
        const isRolledTab = c.method === 'streetrat' || c.method === 'edgerunner';
        const bodyV = eBody, willV = Number(stMap.WILL || 5), empV = Number(stMap.EMP || 5);
        const maxHp = 10 + 5 * Math.ceil((bodyV + willV) / 2);
        const sw = Math.ceil(maxHp / 2);
        const tiles = (cat.stats || []).map((s) => {
          const v = Number(stMap[s] || 5);
          const effSuffix = (s === 'BODY' && eBody !== v) ? `→${eBody}` : ((s === 'EMP' && eEmp !== v) ? `→${eEmp}` : '');
          return `<div class="cg-stat">
            <span class="cg-st-k">${esc(s)}</span>
            <div class="cg-step">
              <button type="button" data-cg-stat="${esc(s)}" data-cg-val="${v - 1}"${locked || busy || isRolledTab || v <= 2 ? ' disabled' : ''} aria-label="Decrease ${esc(s)}">-</button>
              <b>${v}${effSuffix ? `<small style="color:var(--c);font-size:11px">${effSuffix}</small>` : ''}</b>
              <button type="button" data-cg-stat="${esc(s)}" data-cg-val="${v + 1}"${locked || busy || isRolledTab || v >= 8 ? ' disabled' : ''} aria-label="Increase ${esc(s)}">+</button>
            </div>
          </div>`;
        }).join('');
        const rollBar = isRolledTab
          ? `<div class="cg-actions" style="margin:0 0 14px"><button type="button" class="jb-btn yl" data-cg-act="roll"${locked || busy ? ' disabled' : ''}>Roll Stats (+cg/roll)</button><span class="cg-note" style="margin:0;align-self:center">Method is <strong>${esc(c.method)}</strong>: stats are rolled from your Role table. Switch to Complete Package for 62-pt manual allocation.</span></div>`
          : '';
        body = `<section class="ed-hud-panel ed-sheet-block">
          <div class="cg-barhead"><h2 class="char-sec-title">CORE STATS (${isRolled ? `${statSum} PTS` : `${statSum} / 62 PTS`})</h2><span>${isRolled ? 'Rolled Method' : 'Range 2–8 · Remaining: <b>' + (62 - statSum) + '</b>'}</span></div>
          <div class="cg-meter"><i style="width:${Math.min(100, Math.round((statSum / 62) * 100))}%"></i></div>
          ${rollBar}
          <div class="cg-statgrid">${tiles}</div>
          <div class="cg-derived">
            <span>MAX HP <b>${maxHp}</b></span>
            <span>SERIOUSLY WOUNDED <b>&lt; ${sw}</b></span>
            <span>HUMANITY / EMP <b>${Number(c.hum || 0)} (${eEmp})</b></span>
            <span>DEATH SAVE <b>&lt; ${bodyV}</b></span>
          </div>
        </section>`;
      } else if (tab === 'skills') {
        const skMap = d.skills || {};
        const x2 = new Set(cat.x2Skills || []);
        const rows = (cat.skills || []).filter((s) => {
          if (skQuery && !s.toLowerCase().includes(skQuery.toLowerCase())) return false;
          if (skFilter === 'x2' && !x2.has(s)) return false;
          if (skFilter === 'trained' && !(Number(skMap[s] || 0) > 0)) return false;
          return true;
        }).map((s) => {
          const v = Number(skMap[s] || 0);
          const isX2 = x2.has(s);
          return `<div class="cg-skrow${v > 0 ? ' on' : ''}">
            <span class="cg-sk-n">${esc(s.replace(/_/g, ' '))}${isX2 ? ' <em>x2</em>' : ''}</span>
            <div class="cg-step sm">
              <button type="button" data-cg-skill="${esc(s)}" data-cg-val="${v - 1}"${locked || busy || isStreetrat || v <= 0 ? ' disabled' : ''} aria-label="Decrease ${esc(s)}">-</button>
              <b>${v}</b>
              <button type="button" data-cg-skill="${esc(s)}" data-cg-val="${v + 1}"${locked || busy || isStreetrat || v >= 6 ? ' disabled' : ''} aria-label="Increase ${esc(s)}">+</button>
            </div>
          </div>`;
        }).join('');
        const srSkillBar = isStreetrat
          ? `<div class="cg-actions" style="margin:0 0 14px"><button type="button" class="jb-btn yl" data-cg-act="roll"${locked || busy ? ' disabled' : ''}>Roll Stats &amp; Skills (+cg/roll)</button><span class="cg-note" style="margin:0;align-self:center">Streetrat skills are fixed by your Role template and populated when you roll.</span></div>`
          : '';
        body = `<section class="ed-hud-panel ed-sheet-block">
          <div class="cg-barhead"><h2 class="char-sec-title">SKILLS (${isStreetrat ? `${skillSum} PTS` : `${skillSum} / 86 PTS`})</h2><span>${isStreetrat ? 'Streetrat Role Template' : 'Rank 0–6 · Remaining: <b>' + (86 - skillSum) + '</b>'}</span></div>
          <div class="cg-meter"><i style="width:${Math.min(100, Math.round((skillSum / 86) * 100))}%"></i></div>
          ${srSkillBar}
          <div class="cg-tools">
            <input type="search" id="cg-sk-q" value="${esc(skQuery)}" placeholder="Filter skills...">
            <button type="button" class="cg-flt${skFilter === 'all' ? ' on' : ''}" data-cg-skf="all">All</button>
            <button type="button" class="cg-flt${skFilter === 'trained' ? ' on' : ''}" data-cg-skf="trained">Trained</button>
            <button type="button" class="cg-flt${skFilter === 'x2' ? ' on' : ''}" data-cg-skf="x2">x2 Cost</button>
          </div>
          <div class="cg-skgrid">${rows || '<p class="ed-sheet-empty">No matching skills.</p>'}</div>
        </section>`;
      } else if (tab === 'chrome') {
        const installed = d.chrome || [];
        const carried = d.cyber_inv || [];
        const byParent = {};
        const slotsUsed = {};
        installed.forEach((cw) => {
          const pid = Number(cw.parent_id || 0);
          (byParent[pid] ||= []).push(cw);
          if (pid > 0) slotsUsed[pid] = (slotsUsed[pid] || 0) + Number(cw.slots_cost || 1);
        });
        const openFoundations = (reqName, needSlots) => {
          if (!reqName) return [];
          const low = String(reqName).toLowerCase();
          return installed.filter((cw) => String(cw.name || '').toLowerCase() === low && (slotsUsed[Number(cw.id)] || 0) + (needSlots || 1) <= Number(cw.slots_max || 0));
        };
        const renderTree = (pid, depth) => (byParent[pid] || []).map((cw) => {
          const cid = Number(cw.id || 0);
          const sMax = Number(cw.slots_max || 0);
          const used = slotsUsed[cid] || 0;
          const hasKids = !!(byParent[cid] && byParent[cid].length);
          const slotBadge = sMax > 0 ? ` <span class="ed-chip-slots">[${used}/${sMax} SLOTS]</span>` : '';
          const kitBadge = Number(cw.eb_cost || 0) === 0 ? ` <span class="cg-kit-tag">ROLE KIT</span>` : '';
          const dCls = depth > 0 ? ` ed-chip-depth-${Math.min(2, depth)}` : '';
          const canSwapLocked = locked && cw.category === 'chipware';
          const uninstDis = busy || hasKids || (locked && !canSwapLocked);
          const delDis = locked || busy || hasKids;
          const kidsHtml = hasKids ? `<ul class="ed-chip-sub">${renderTree(cid, depth + 1)}</ul>` : '';
          return `<li class="ed-chip-node${dCls}">
            <div class="ed-chip-row cg-tree-row">
              <span class="ed-chip-name">${esc(cw.name)}${slotBadge}${kitBadge}</span>
              <span class="cg-tree-acts">
                <span class="ed-chip-meta">${esc(String(cw.category || '').toUpperCase())} <b>-${Number(cw.hl_cost || 0)} HL</b></span>
                <button type="button" class="jb-btn" data-cg-chuninst="row:${cid}"${uninstDis ? ' disabled' : ''} title="${hasKids ? 'Unslot child options/chips first' : 'Uninstall into a physical item in your inventory'}">Uninstall</button>
                ${!locked ? `<button type="button" class="jb-btn danger" data-cg-chdel="row:${cid}"${delDis ? ' disabled' : ''} title="${hasKids ? 'Remove slotted options/chips first' : (Number(cw.eb_cost || 0) > 0 ? `Refund +${cw.eb_cost} eb` : 'Remove implant')}">${Number(cw.eb_cost || 0) > 0 ? `Sell (+${cw.eb_cost})` : 'Remove'}</button>` : ''}
              </span>
            </div>${kidsHtml}</li>`;
        }).join('');
        const treeHtml = installed.length
          ? `<ul class="ed-chip-list ed-chip-tree">${renderTree(0, 0)}</ul>`
          : '<p class="ed-sheet-empty">ALL MEAT // NO CYBERWARE IMPLANTED</p>';

        const invHtml = carried.map((ci) => {
          const iid = Number(ci.id || 0);
          const req = String(ci.foundation || '');
          const scost = Number(ci.slots_cost || 1);
          const fnds = openFoundations(req, scost);
          const selHtml = (req && fnds.length > 1)
            ? `<select class="cg-slot-sel" id="cg-inv-p-${iid}">${fnds.map((f, idx) => `<option value="${f.id}">${esc(f.name)} #${idx + 1} (${slotsUsed[f.id] || 0}/${f.slots_max})</option>`).join('')}</select>`
            : '';
          const canInst = (!locked || ci.category === 'chipware') && (!req || fnds.length > 0);
          return `<div class="cg-catcard">
            <div class="cg-cc-main">
              <b>${esc(ci.name)} <span class="ed-chip-slots">[${esc(ci.item_dbref || 'ITEM')}]</span></b>
              <small>${esc(String(ci.category || '').toUpperCase())} · -${Number(ci.hl_cost || 0)} HL on install${req ? ` · Fits: <strong>${esc(req)}</strong>${fnds.length === 0 ? ' <em>(need open slot)</em>' : ''}` : ''}</small>
            </div>
            <div class="cg-cc-acts">
              ${selHtml}
              <button type="button" class="jb-btn yl" data-cg-chinst="row:${iid}" data-cg-psel="cg-inv-p-${iid}"${busy || !canInst ? ' disabled' : ''}>Install</button>
              ${!locked ? `<button type="button" class="jb-btn" data-cg-chsell="row:${iid}"${busy ? ' disabled' : ''}>${Number(ci.eb_cost || 0) > 0 ? `Sell (+${ci.eb_cost})` : 'Discard'}</button>` : ''}
            </div>
          </div>`;
        }).join('');

        const cwCats = ['all', 'neuralware', 'chipware', 'cyberoptics', 'cyberaudio', 'cyberarm', 'internal', 'external', 'fashionware'];
        const cwCatBtns = cwCats.map((k) => `<button type="button" class="cg-flt${cwFilter === k ? ' on' : ''}" data-cg-cwf="${k}">${k === 'all' ? 'All' : k}</button>`).join('');
        const catRows = (cat.chrome || []).filter((cw) => {
          if (cwFilter !== 'all' && cw.cat !== cwFilter) return false;
          if (cwQuery && !`${cw.name} ${cw.cat} ${cw.parent || ''} ${cw.note || ''}`.toLowerCase().includes(cwQuery.toLowerCase())) return false;
          return true;
        }).map((cw, i) => {
          const req = cw.parent || '';
          const scost = Number(cw.scost || (req ? 1 : 0));
          const fnds = openFoundations(req, scost);
          const selId = `cg-cat-p-${i}`;
          const selHtml = (req && fnds.length > 1)
            ? `<select class="cg-slot-sel" id="${selId}">${fnds.map((f, idx) => `<option value="${f.id}">${esc(f.name)} #${idx + 1} (${slotsUsed[f.id] || 0}/${f.slots_max})</option>`).join('')}</select>`
            : '';
          const slotInfo = Number(cw.slots || 0) > 0 ? ` · ${cw.slots} option slots` : (req ? ` · in ${esc(req)} (${scost} slot${scost > 1 ? 's' : ''})${fnds.length === 0 ? ' [need foundation]' : ''}` : '');
          const fashTag = (cw.cat === 'fashionware' && !isRolled && Number(c.fashion_eb || 0) >= cw.eb) ? ' (fashion eb)' : '';
          return `<div class="cg-catcard">
            <div class="cg-cc-main">
              <b>${esc(cw.name)}</b>
              <small>${esc(cw.cat.toUpperCase())}${slotInfo}${cw.note ? ' · ' + esc(cw.note) : ''} · <span class="p">-${cw.hl} HL</span> · <span class="y">${cw.eb} eb${fashTag}</span></small>
            </div>
            <div class="cg-cc-acts">
              ${selHtml}
              <button type="button" class="jb-btn yl" data-cg-chadd="${esc(cw.name)}" data-cg-psel="${selId}"${locked || busy || (req && fnds.length === 0) ? ' disabled' : ''} title="${req && fnds.length === 0 ? `Install ${req} with ${scost} open slot first (or Carry uninstalled)` : 'Buy and implant directly'}">Install</button>
              <button type="button" class="jb-btn" data-cg-chbuy="${esc(cw.name)}"${locked || busy ? ' disabled' : ''} title="Buy uninstalled as a physical item in your inventory (0 HL until installed)">Carry</button>
            </div>
          </div>`;
        }).join('');

        body = `<section class="ed-hud-panel ed-sheet-block">
          <div class="cg-barhead"><h2 class="char-sec-title">INSTALLED CYBERWARE</h2><span>Slotted hierarchy · Uninstall converts implants into physical inventory items</span></div>
          <div class="cg-derived" style="margin:0 0 14px;padding-top:0;border-top:0">
            <span>EDDIES <b>${Number(c.eb || 0).toLocaleString()} eb</b></span>
            ${!isRolled ? `<span>FASHION EB <b>${Number(c.fashion_eb || 0).toLocaleString()} eb</b></span>` : ''}
            <span>HUMANITY <b>${Number(c.hum || 0)} / ${Number(c.max_hum || 0)} (-${Number(c.hl || 0)} HL)</b></span>
            <span>EFF. EMP <b>${eEmp}</b></span>
            <span>EFF. BODY <b>${eBody}</b></span>
          </div>
          ${treeHtml}
        </section>
        ${carried.length ? `<section class="ed-hud-panel ed-sheet-block">
          <div class="cg-barhead"><h2 class="char-sec-title">UNINSTALLED CYBERWARE (${carried.length} INVENTORY ITEM${carried.length === 1 ? '' : 'S'})</h2><span>Actual TinyMUX objects in your inventory · 0 HL until installed</span></div>
          <div class="cg-catgrid">${invHtml}</div>
        </section>` : ''}
        <section class="ed-hud-panel ed-sheet-block">
          <div class="cg-barhead"><h2 class="char-sec-title">RIPPERDOC CATALOG</h2><span>Install directly into body/socket, or Carry uninstalled as an item</span></div>
          <div class="cg-tools">
            <input type="search" id="cg-cw-q" value="${esc(cwQuery)}" placeholder="Search cyberware, slots, or foundations...">
            ${cwCatBtns}
          </div>
          <div class="cg-catgrid">${catRows || '<p class="ed-sheet-empty">No matching cyberware.</p>'}</div>
        </section>`;
      } else if (tab === 'gear') {
        const lsOpts = (cat.lifestyles || []).map((l) => `<option value="${esc(l)}"${c.lifestyle === l ? ' selected' : ''}>${esc(l)}</option>`).join('');
        const hsOpts = (cat.housing || []).map((h) => `<option value="${esc(h)}"${c.housing === h ? ' selected' : ''}>${esc(h)}</option>`).join('');
        const instGear = (d.gear || []).map((g) => {
          const gid = Number(g.id || 0);
          const isKit = Number(g.eb_cost || 0) === 0;
          const dref = g.item_dbref ? ` <span class="ed-chip-slots">[${esc(g.item_dbref)}]</span>` : '';
          const kitTag = isKit ? ` <span class="cg-kit-tag">ROLE KIT</span>` : '';
          return `<div class="cg-catcard">
            <div class="cg-cc-main">
              <b>${esc(g.name)}${dref}${kitTag}</b>
              <small>${esc(String(g.kind || 'gear').toUpperCase())} · ${esc(g.detail)}${!isKit ? ` · <span class="y">${g.eb_cost} eb</span>` : ''}</small>
            </div>
            <div class="cg-cc-acts">
              <button type="button" class="jb-btn" data-cg-grsell="${gid ? `row:${gid}` : esc(g.name)}"${locked || busy ? ' disabled' : ''}>${isKit ? 'Discard' : `Sell (+${g.eb_cost})`}</button>
            </div>
          </div>`;
        }).join('');
        const grCats = [['all', 'All'], ['weapon', 'Weapons'], ['armor', 'Armor'], ['gear', 'Gear & Outfit']];
        const grCatBtns = grCats.map(([k, lbl]) => `<button type="button" class="cg-flt${grFilter === k ? ' on' : ''}" data-cg-grf="${k}">${lbl}</button>`).join('');
        const catGear = (cat.gear || []).filter((g) => {
          if (grFilter !== 'all' && g.cat !== grFilter) return false;
          if (grQuery && !`${g.name} ${g.cat} ${g.detail}`.toLowerCase().includes(grQuery.toLowerCase())) return false;
          return true;
        }).map((g) => `<div class="cg-catcard">
          <div class="cg-cc-main">
            <b>${esc(g.name)}</b>
            <small>${esc(String(g.cat || 'gear').toUpperCase())} · ${esc(g.detail)} · <span class="y">${g.eb} eb</span></small>
          </div>
          <div class="cg-cc-acts">
            <button type="button" class="jb-btn yl" data-cg-grbuy="${esc(g.name)}"${locked || busy ? ' disabled' : ''}>Buy</button>
          </div>
        </div>`).join('');
        body = `<section class="ed-hud-panel ed-sheet-block"><h2 class="char-sec-title">LIFESTYLE &amp; HOUSING</h2>
          <div class="cg-life-row">
            <div><label for="cg-ls">Lifestyle</label><select id="cg-ls"${locked || busy ? ' disabled' : ''}>${lsOpts}</select></div>
            <div><label for="cg-hs">Housing</label><select id="cg-hs"${locked || busy ? ' disabled' : ''}>${hsOpts}</select></div>
          </div></section>
          <section class="ed-hud-panel ed-sheet-block">
            <div class="cg-barhead"><h2 class="char-sec-title">CARRIED EQUIPMENT (${(d.gear || []).length} INVENTORY ITEM${(d.gear || []).length === 1 ? '' : 'S'})</h2><span>Actual TinyMUX items in your inventory · Available: <b>${Number(c.eb || 0).toLocaleString()} eb</b></span></div>
            ${instGear ? `<div class="cg-catgrid">${instGear}</div>` : '<p class="ed-sheet-empty">UNARMED // NO EQUIPMENT IN INVENTORY</p>'}
          </section>
          <section class="ed-hud-panel ed-sheet-block">
            <div class="cg-barhead"><h2 class="char-sec-title">NIGHT MARKET GEAR</h2><span>Purchases spawn actual TinyMUX objects directly into your inventory</span></div>
            <div class="cg-tools">
              <input type="search" id="cg-gr-q" value="${esc(grQuery)}" placeholder="Search weapons, armor, cyberdecks, programs, tools...">
              ${grCatBtns}
            </div>
            <div class="cg-catgrid">${catGear || '<p class="ed-sheet-empty">No matching equipment.</p>'}</div>
          </section>`;
      } else if (tab === 'dossier') {
        body = `<section class="ed-hud-panel ed-sheet-block">
            <div class="cg-barhead"><h2 class="char-sec-title">BACKGROUND (+BG)</h2><span class="cg-req ${hasBg ? 'ok' : 'bad'}">${hasBg ? 'ON FILE' : 'REQUIRED FOR SUBMIT'}</span></div>
            <textarea id="cg-bg-ta" class="jb-ta cg-ta" rows="6" placeholder="Write your runner's background, contacts, and angle in Night City...">${esc(bgText)}</textarea>
            <div class="cg-actions"><button type="button" class="jb-btn yl" id="cg-bg-save"${busy ? ' disabled' : ''}>Save +bg</button></div>
          </section>
          <section class="ed-hud-panel ed-sheet-block">
            <h2 class="char-sec-title">APPROVAL SUBMISSION</h2>
            <ul class="cg-checks">
              <li class="${hasRole ? 'ok' : 'bad'}">${hasRole ? 'OK' : 'MISSING'} // Role selected (${esc(c.role || 'None')})</li>
              <li class="${hasRole && roleSpecOk ? 'ok' : 'bad'}">${hasRole && roleSpecOk ? 'OK' : 'INCOMPLETE'} // Role Ability specialization (${esc(roleSpecSummary)})</li>
              <li class="${statsOk ? 'ok' : 'bad'}">${statsOk ? 'OK' : 'OVER'} // ${isRolled ? `Stats rolled (${statSum} pts)` : `Stats allocated (${statSum} / 62)`}</li>
              <li class="${skillsOk ? 'ok' : 'bad'}">${skillsOk ? 'OK' : 'OVER'} // ${isStreetrat ? `Template skills (${skillSum} pts)` : `Skills allocated (${skillSum} / 86)`}</li>
              <li class="${hasBg ? 'ok' : 'bad'}">${hasBg ? 'OK' : 'REQUIRED'} // +bg dossier written</li>
            </ul>
            <div class="cg-actions">
              <button type="button" class="jb-btn" id="cg-check"${busy ? ' disabled' : ''}>Check (+cg/check)</button>
              <button type="button" class="jb-btn yl" id="cg-finish"${locked || busy || !ready ? ' disabled' : ''} title="${!hasBg ? 'Write +bg first' : ''}">Submit Runner (+cg/finish)</button>
            </div>
            ${!hasBg ? '<p class="cg-note err">Write and save your +bg background before submitting.</p>' : ''}
          </section>`;
      }

      root.innerHTML = `<div class="wrap cg-wrap">${hdr}${strip}<div class="cg-tabs" role="tablist" aria-label="Chargen stages">${tabs}</div>${toast}${lockBanner}${staffPanel}<div class="cg-body">${body}</div></div>`;
      if (tab === 'skills' && skQuery) {
        const q = $('#cg-sk-q');
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      } else if (tab === 'chrome' && cwQuery) {
        const q = $('#cg-cw-q');
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      } else if (tab === 'gear' && grQuery) {
        const q = $('#cg-gr-q');
        if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
      }
    };

    root.addEventListener('click', (e) => {
      if (e.target.closest('.cg-slot-sel')) return;
      const tb = e.target.closest('[data-cg-tab]');
      if (tb) { tab = tb.dataset.cgTab; toastMsg = ''; render(); return; }
      const act = e.target.closest('[data-cg-act]');
      if (act) { postAction({ cg_action: act.dataset.cgAct }); return; }
      const m = e.target.closest('[data-cg-method]');
      if (m) { postAction({ cg_action: 'method', method: m.dataset.cgMethod }); return; }
      const r = e.target.closest('[data-cg-role]');
      if (r) { postAction({ cg_action: 'role', role: r.dataset.cgRole }); return; }
      const st = e.target.closest('[data-cg-stat]');
      if (st) { postAction({ cg_action: 'stat', stat_name: st.dataset.cgStat, stat_val: st.dataset.cgVal }); return; }
      const sk = e.target.closest('[data-cg-skill]');
      if (sk) { postAction({ cg_action: 'skill', skill_name: sk.dataset.cgSkill, skill_val: sk.dataset.cgVal }); return; }
      const skf = e.target.closest('[data-cg-skf]');
      if (skf) { skFilter = skf.dataset.cgSkf; render(); return; }
      const cwf = e.target.closest('[data-cg-cwf]');
      if (cwf) { cwFilter = cwf.dataset.cgCwf; render(); return; }
      const grf = e.target.closest('[data-cg-grf]');
      if (grf) { grFilter = grf.dataset.cgGrf; render(); return; }
      const ca = e.target.closest('[data-cg-chadd]');
      if (ca) {
        const pid = ca.dataset.cgPsel ? (document.getElementById(ca.dataset.cgPsel)?.value || '0') : '0';
        postAction({ cg_action: 'chrome_add', chrome_name: ca.dataset.cgChadd, parent_id: pid });
        return;
      }
      const cb = e.target.closest('[data-cg-chbuy]');
      if (cb) { postAction({ cg_action: 'chrome_buy', chrome_name: cb.dataset.cgChbuy }); return; }
      const ci = e.target.closest('[data-cg-chinst]');
      if (ci) {
        const pid = ci.dataset.cgPsel ? (document.getElementById(ci.dataset.cgPsel)?.value || '0') : '0';
        postAction({ cg_action: 'chrome_install', chrome_target: ci.dataset.cgChinst, parent_id: pid });
        return;
      }
      const cu = e.target.closest('[data-cg-chuninst]');
      if (cu) { postAction({ cg_action: 'chrome_uninstall', chrome_target: cu.dataset.cgChuninst }); return; }
      const cs = e.target.closest('[data-cg-chsell]');
      if (cs) { postAction({ cg_action: 'chrome_sell', chrome_target: cs.dataset.cgChsell }); return; }
      const cd = e.target.closest('[data-cg-chdel]');
      if (cd) { postAction({ cg_action: 'chrome_del', chrome_name: cd.dataset.cgChdel }); return; }
      const gb = e.target.closest('[data-cg-grbuy]');
      if (gb) { postAction({ cg_action: 'gear_buy', gear_name: gb.dataset.cgGrbuy }); return; }
      const gs = e.target.closest('[data-cg-grsell]');
      if (gs) { postAction({ cg_action: 'gear_sell', gear_name: gs.dataset.cgGrsell }); return; }
      const mk = e.target.closest('[data-cg-maker]');
      if (mk) { postAction({ cg_action: 'maker_set', spec_name: mk.dataset.cgMaker, spec_val: mk.dataset.cgVal }); return; }
      const md = e.target.closest('[data-cg-med]');
      if (md) { postAction({ cg_action: 'medicine_set', spec_name: md.dataset.cgMed, spec_val: md.dataset.cgVal }); return; }
      const dr = e.target.closest('[data-cg-drug]');
      if (dr) { postAction({ cg_action: 'medicine_drug', drug_name: dr.dataset.cgDrug }); return; }
      const vh = e.target.closest('[data-cg-veh]');
      if (vh) { postAction({ cg_action: 'moto_vehicle', vehicle_name: vh.dataset.cgVeh }); return; }
      const up = e.target.closest('[data-cg-upg]');
      if (up) { postAction({ cg_action: 'moto_upgrade', upgrade_name: up.dataset.cgUpg }); return; }
      const ex = e.target.closest('[data-cg-exec]');
      if (ex) { postAction({ cg_action: 'exec_member', member_name: ex.dataset.cgExec }); return; }
      const fl = e.target.closest('[data-cg-flang]');
      if (fl) { postAction({ cg_action: 'fixer_lang', lang_name: fl.dataset.cgFlang }); return; }
      const kt = e.target.closest('[data-cg-kit]');
      if (kt) { postAction({ cg_action: 'kit_choice', kit_key: kt.dataset.cgKit, kit_val: kt.dataset.cgKval }); return; }
      if (e.target.closest('#cg-bg-save')) {
        const txt = ($('#cg-bg-ta')?.value || '').trim();
        if (!txt) { toastMsg = 'Write your +bg background before saving.'; toastCls = 'err'; render(); return; }
        postAction({ cg_action: 'bg', bg_text: txt });
        return;
      }
      if (e.target.closest('#cg-staff-btn')) { showStaff = !showStaff; render(); return; }
      const tgm = e.target.closest('[data-cg-tgm]');
      if (tgm) { postAction({ cg_action: 'toggle_method', method: tgm.dataset.cgTgm }); return; }
      const tgr = e.target.closest('[data-cg-tgr]');
      if (tgr) { postAction({ cg_action: 'toggle_role', role: tgr.dataset.cgTgr }); return; }
      if (e.target.closest('#cg-reset')) { confirmReset = true; render(); return; }
      if (e.target.closest('#cg-reset-no')) { confirmReset = false; render(); return; }
      if (e.target.closest('#cg-reset-yes')) { confirmReset = false; tab = 'method'; postAction({ cg_action: 'reset' }); return; }
      if (e.target.closest('#cg-check')) { postAction({ cg_action: 'check' }); return; }
      if (e.target.closest('#cg-finish')) { postAction({ cg_action: 'finish' }); return; }
    });
    root.addEventListener('input', (e) => {
      if (e.target && e.target.id === 'cg-sk-q') { skQuery = e.target.value; render(); }
      else if (e.target && e.target.id === 'cg-cw-q') { cwQuery = e.target.value; render(); }
      else if (e.target && e.target.id === 'cg-gr-q') { grQuery = e.target.value; render(); }
    });
    root.addEventListener('change', (e) => {
      if (e.target && e.target.id === 'cg-ls') postAction({ cg_action: 'lifestyle', lifestyle: e.target.value });
      if (e.target && e.target.id === 'cg-hs') postAction({ cg_action: 'housing', housing: e.target.value });
    });

    render();
  }

  function boot() {
    initPlay(); initDeck(); initMessages(); initCharacterPortrait(); initChargen();
    document.addEventListener('click', (e) => {
      if (e.target.closest('a[data-open="mail"], a[href*="Special:Messages"]')) { MG.sel = ''; MG.compose = ''; }
    }, true);

    // Capture MediaWiki Special:UserLogin / Special:CreateAccount credentials so logging in or registering auto-connects the MUX.
    const saveCreds = () => {
      const u = ($('#wpName1')?.value || $('#wpName2')?.value || '').trim();
      const p = $('#wpPassword1')?.value || $('#wpPassword2')?.value || '';
      if (u && p) {
        try { sessionStorage.setItem('er_mux_user', u); sessionStorage.setItem('er_mux_pass', p); } catch (e) {}
      }
    };
    const lgForm = $('#loginview form, form[name="userlogin"], form[name="userlogin2"], #userlogin2');
    if (lgForm) {
      lgForm.addEventListener('submit', saveCreds);
      $('#wpLoginAttempt, #wpCreateaccount')?.addEventListener('click', saveCreds);
    }

    document.querySelectorAll('a[href*="Userlogout"]').forEach((a) => {
      a.addEventListener('click', () => {
        try { sessionStorage.removeItem('er_mux_user'); sessionStorage.removeItem('er_mux_pass'); } catch (e) {}
        if (PL.sock) { try { PL.sock.close(); } catch (e) {} }
      });
    });

    const mwUser = (window.mw && window.mw.config) ? window.mw.config.get('wgUserName') : null;
    if (mwUser) {
      try {
        const u = sessionStorage.getItem('er_mux_user'), p = sessionStorage.getItem('er_mux_pass');
        if (u && p) plConnect(u, p);
      } catch (e) {}
    }

    // Keep WebSocket alive across same-origin wiki & app page navigations (PJAX)
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (!PL.sock || PL.sock.readyState !== 1) return;
      const a = e.target.closest('a[href]');
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const rawHref = a.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#')) return;
      let u;
      try { u = new URL(a.href, location.href); } catch (err) { return; }
      if (u.origin !== location.origin) return;
      if (/Special:(UserLogout|Userlogout|UserLogin|Userlogin|CreateAccount|Preferences)/i.test(u.href)) return;
      if (/[?&]action=(edit|submit|history|delete|protect|move|purge)/i.test(u.search)) return;
      if (/\/(api|load)\.php/i.test(u.pathname)) return;
      e.preventDefault();
      pjaxGo(u.href, true);
    }, true);

    window.addEventListener('popstate', () => {
      if (PL.sock && PL.sock.readyState === 1) pjaxGo(location.href, false);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

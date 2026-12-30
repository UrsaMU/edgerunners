(() => {
  'use strict';

  function mountUserMenu() {
    const userEl = document.querySelector('.top-user');
    const signoutBtn = document.querySelector('.top-signout');
    if (!userEl || !signoutBtn || userEl.dataset.edMenu) return;
    userEl.dataset.edMenu = '1';

    const nameEl = userEl.querySelector('.top-user-name');
    const name = (nameEl && nameEl.textContent || 'Staff').trim();
    const avImg = userEl.querySelector('.top-user-avatar');
    const avInit = userEl.querySelector('.top-user-avatar-initial');
    const avHtml = avImg
      ? `<img src="${avImg.getAttribute('src')}" alt="">`
      : `<i class="ed-adm-avai">${(avInit && avInit.textContent || name.slice(0, 2)).trim()}</i>`;

    signoutBtn.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.className = 'ed-adm-umenu';
    userEl.parentNode.insertBefore(wrap, userEl);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ed-adm-ubtn';
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.appendChild(userEl);
    const chev = document.createElement('span');
    chev.className = 'ed-adm-chev';
    chev.setAttribute('aria-hidden', 'true');
    btn.appendChild(chev);

    const drop = document.createElement('div');
    drop.className = 'ed-adm-udrop';
    drop.setAttribute('role', 'menu');
    drop.hidden = true;
    drop.innerHTML = `
      <span class="ed-adm-utip" aria-hidden="true"></span>
      <img class="ed-adm-hud tr" src="/assets/hud/c4-cy.svg" alt="">
      <img class="ed-adm-hud bl" src="/assets/hud/c3-pk.svg" alt="">
      <div class="ed-adm-uhead">
        <span class="ed-adm-ava big">${avHtml}</span>
        <span><span class="ed-adm-nm">${name.replace(/</g, '&lt;')}</span><span class="ed-adm-st">ONLINE // STAFF</span></span>
      </div>
      <div class="ed-adm-ulist">
        <a class="ed-adm-ui" role="menuitem" href="/"><b>01</b>Public Home</a>
        <a class="ed-adm-ui" role="menuitem" href="/play"><b>02</b>Play Grid</a>
        <a class="ed-adm-ui" role="menuitem" href="/characters/${encodeURIComponent(name)}"><b>03</b>My +sheet</a>
        <a class="ed-adm-ui" role="menuitem" href="/messages"><b>04</b>Messages</a>
      </div>
      <div class="ed-adm-usep" aria-hidden="true"></div>
      <button type="button" class="ed-adm-ujack" role="menuitem">JACK OUT</button>
    `;

    wrap.appendChild(btn);
    wrap.appendChild(drop);

    const setOpen = (open) => {
      drop.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    };

    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      setOpen(drop.hidden);
    });
    drop.querySelector('.ed-adm-ujack')?.addEventListener('click', () => {
      setOpen(false);
      signoutBtn.click();
    });
    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target)) setOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') setOpen(false);
    });
  }

  function getAdminToken() {
    try {
      return (
        sessionStorage.getItem('ursamu.webAdmin.token') ||
        sessionStorage.getItem('ursamu.wikiAdmin.token') ||
        ''
      );
    } catch {
      return '';
    }
  }

  function mountNewJobUI() {
    const mainJobs = document.getElementById('main-jobs');
    if (!mainJobs) return;
    const header = mainJobs.querySelector('.dash-header');
    const actions = mainJobs.querySelector('.dash-header-actions');
    if (!header || !actions || actions.dataset.edJobInit) return;
    actions.dataset.edJobInit = '1';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'ed-new-job-btn';
    openBtn.textContent = '+ New Job';
    actions.appendChild(openBtn);

    let panel = document.getElementById('ed-new-job-panel');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'ed-new-job-panel';
      panel.className = 'ed-job-panel';
      panel.hidden = true;
      panel.setAttribute('aria-label', 'Create new job');
      panel.innerHTML = `
        <div class="ed-job-head">
          <h2 class="ed-job-title">New Job</h2>
          <button type="button" class="ed-job-close" aria-label="Close new job form">Close</button>
        </div>
        <form class="ed-job-form">
          <div class="ed-job-grid">
            <label class="ed-job-field ed-job-span2">
              <span>Title</span>
              <input type="text" name="title" required maxlength="140" placeholder="Short summary of the job or request">
            </label>
            <label class="ed-job-field">
              <span>Bucket / Category</span>
              <input type="text" name="category" value="request" list="ed-job-buckets" maxlength="40" placeholder="request">
              <datalist id="ed-job-buckets">
                <option value="request"></option>
                <option value="bug"></option>
                <option value="cgen"></option>
                <option value="build"></option>
                <option value="plot"></option>
                <option value="admin"></option>
              </datalist>
            </label>
            <label class="ed-job-field">
              <span>Priority</span>
              <select name="priority">
                <option value="low">low</option>
                <option value="normal" selected>normal</option>
                <option value="high">high</option>
                <option value="critical">critical</option>
              </select>
            </label>
            <label class="ed-job-field ed-job-span2">
              <span>Description</span>
              <textarea name="description" rows="4" required placeholder="Details, coordinates, character names, or reproduction steps..."></textarea>
            </label>
          </div>
          <div class="ed-job-foot">
            <label class="ed-job-check">
              <input type="checkbox" name="staffOnly">
              <span>Staff only</span>
            </label>
            <div class="ed-job-btns">
              <button type="button" class="ed-job-cancel">Cancel</button>
              <button type="submit" class="ed-job-submit">Create Job</button>
            </div>
          </div>
          <p class="ed-job-msg" role="status" aria-live="polite" hidden></p>
        </form>
      `;
      header.insertAdjacentElement('afterend', panel);
    }

    const form = panel.querySelector('.ed-job-form');
    const msgEl = panel.querySelector('.ed-job-msg');
    const submitBtn = panel.querySelector('.ed-job-submit');

    const setPanelOpen = (open) => {
      panel.hidden = !open;
      openBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        msgEl.hidden = true;
        msgEl.textContent = '';
        panel.querySelector('input[name="title"]')?.focus();
      }
    };

    openBtn.addEventListener('click', () => setPanelOpen(panel.hidden));
    panel.querySelector('.ed-job-close')?.addEventListener('click', () => setPanelOpen(false));
    panel.querySelector('.ed-job-cancel')?.addEventListener('click', () => setPanelOpen(false));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const title = String(fd.get('title') || '').trim();
      const description = String(fd.get('description') || '').trim();
      const category = String(fd.get('category') || 'request').trim() || 'request';
      const priority = String(fd.get('priority') || 'normal').trim() || 'normal';
      const staffOnly = form.querySelector('input[name="staffOnly"]')?.checked === true;

      if (!title || !description) {
        msgEl.textContent = 'Title and description are required.';
        msgEl.hidden = false;
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting...';
      msgEl.hidden = true;

      try {
        const headers = { 'Content-Type': 'application/json' };
        const token = getAdminToken();
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch('/api/v1/jobs', {
          method: 'POST',
          headers,
          body: JSON.stringify({ title, description, category, priority, staffOnly }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        form.reset();
        setPanelOpen(false);
        const refreshBtn = actions.querySelector('button:not(.ed-new-job-btn)');
        if (refreshBtn) refreshBtn.click();
      } catch (err) {
        msgEl.textContent = err instanceof Error ? err.message : 'Failed to create job.';
        msgEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Create Job';
      }
    });
  }

  function mountDataPoolSettingsUI() {
    const mainPages = document.getElementById('main-pages');
    if (!mainPages) return;
    const header = mainPages.querySelector('.dash-header');
    const actions = mainPages.querySelector('.dash-header-actions');
    if (!header || !actions || actions.dataset.edDpInit) return;
    actions.dataset.edDpInit = '1';

    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'ed-dp-btn';
    openBtn.textContent = 'Data Pool';
    openBtn.setAttribute('aria-expanded', 'false');
    actions.appendChild(openBtn);

    let panel = document.getElementById('ed-dp-settings-panel');
    if (!panel) {
      panel = document.createElement('section');
      panel.id = 'ed-dp-settings-panel';
      panel.className = 'ed-job-panel';
      panel.hidden = true;
      panel.setAttribute('aria-label', 'Data Pool settings');
      panel.innerHTML = `
        <div class="ed-job-head">
          <h2 class="ed-job-title">Data Pool Builder (Public Pages)</h2>
          <button type="button" class="ed-job-close" aria-label="Close Data Pool settings">Close</button>
        </div>
        <form class="ed-job-form">
          <div class="ed-dp-sec-wrap">
            <div class="ed-dp-subhd">1. Categories</div>
            <div class="ed-dp-catadd">
              <input type="text" class="ed-dp-newcat" placeholder="Type category name (e.g. NIGHT CITY, LOCATIONS, RULES)" maxlength="60">
              <button type="button" class="secondary outline ed-dp-addcat">+ Add Category</button>
            </div>
            <div class="ed-dp-cats"></div>
          </div>
          <div class="ed-dp-sec-wrap">
            <div class="ed-dp-subhd">2. Uncategorized &amp; Hidden Public Pages</div>
            <div class="ed-dp-pages">Loading Data Pool pages...</div>
          </div>
          <div class="ed-dp-sec-wrap">
            <div class="ed-dp-subhd">Hide Default Folder Sections</div>
            <div class="ed-dp-sections"></div>
          </div>
          <div class="ed-job-foot">
            <a class="ed-dp-preview" href="/wiki" target="_blank" rel="noopener">Open Data Pool &gt;&gt;</a>
            <div class="ed-job-btns">
              <button type="button" class="ed-job-cancel">Cancel</button>
              <button type="submit" class="ed-job-submit">Save Data Pool</button>
            </div>
          </div>
          <p class="ed-job-msg" role="status" aria-live="polite" hidden></p>
        </form>
      `;
      header.insertAdjacentElement('afterend', panel);
    }

    const form = panel.querySelector('.ed-job-form');
    const newCatInp = panel.querySelector('.ed-dp-newcat');
    const addCatBtn = panel.querySelector('.ed-dp-addcat');
    const catsWrap = panel.querySelector('.ed-dp-cats');
    const secWrap = panel.querySelector('.ed-dp-sections');
    const pagesWrap = panel.querySelector('.ed-dp-pages');
    const msgEl = panel.querySelector('.ed-job-msg');
    const submitBtn = panel.querySelector('.ed-job-submit');

    let dpState = {
      cats: [], // { id, name }
      pages: [], // { slug, title, section, catId } (catId = '' for default, '__hide__' for hidden)
      hiddenSections: new Set(),
    };

    function escHtml(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
    }

    function moveInCat(catId, slug, dir) {
      const idxs = [];
      dpState.pages.forEach((p, i) => { if (p.catId === catId) idxs.push(i); });
      const pos = idxs.findIndex((i) => dpState.pages[i].slug === slug);
      const swapPos = pos + dir;
      if (pos < 0 || swapPos < 0 || swapPos >= idxs.length) return;
      const a = idxs[pos], b = idxs[swapPos];
      [dpState.pages[a], dpState.pages[b]] = [dpState.pages[b], dpState.pages[a]];
    }

    function renderDpEditors() {
      if (catsWrap) {
        catsWrap.innerHTML = '';
        if (!dpState.cats.length) {
          catsWrap.innerHTML = '<p class="muted">No custom categories yet. Add one above to organize pages.</p>';
        } else {
          dpState.cats.forEach((cat, idx) => {
            const catPages = dpState.pages.filter((p) => p.catId === cat.id);
            const available = dpState.pages.filter((p) => p.catId !== cat.id);
            const card = document.createElement('div');
            card.className = 'ed-dp-catcard';
            const rowsHtml = catPages.length
              ? catPages.map((p, pi) => `
                <div class="ed-dp-catpage">
                  <div class="ed-dp-move">
                    <button type="button" class="secondary outline" data-cpg-up="${escHtml(cat.id)}|${escHtml(p.slug)}" ${pi === 0 ? 'disabled' : ''} title="Move up">▲</button>
                    <button type="button" class="secondary outline" data-cpg-dn="${escHtml(cat.id)}|${escHtml(p.slug)}" ${pi === catPages.length - 1 ? 'disabled' : ''} title="Move down">▼</button>
                  </div>
                  <div class="ed-dp-info">
                    <strong>${escHtml(p.title)}</strong>
                    <code>/${escHtml(p.slug)}</code>
                  </div>
                  <button type="button" class="secondary outline ed-dp-cpgrem" data-cpg-rem="${escHtml(p.slug)}" title="Remove from this category">Remove</button>
                </div>
              `).join('')
              : '<p class="muted ed-dp-empty">No pages in this category yet.</p>';

            const addOpts = available.length
              ? `<option value="">+ Add page to ${escHtml(cat.name)}...</option>` +
                available.map((p) => `<option value="${escHtml(p.slug)}">${escHtml(p.title)} (/${escHtml(p.slug)})</option>`).join('')
              : `<option value="">All public pages are already in this category</option>`;

            card.innerHTML = `
              <div class="ed-dp-catrow">
                <div class="ed-dp-move">
                  <button type="button" class="secondary outline" data-cat-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="Move category up">▲</button>
                  <button type="button" class="secondary outline" data-cat-dn="${idx}" ${idx === dpState.cats.length - 1 ? 'disabled' : ''} title="Move category down">▼</button>
                </div>
                <input type="text" class="ed-dp-catname" data-cat-idx="${idx}" value="${escHtml(cat.name)}" maxlength="60">
                <button type="button" class="danger ed-dp-catdel" data-cat-del="${idx}">Remove Category</button>
              </div>
              <div class="ed-dp-catpages">${rowsHtml}</div>
              <div class="ed-dp-catpick">
                <select class="ed-dp-addpage" data-cat-id="${escHtml(cat.id)}" ${available.length ? '' : 'disabled'}>${addOpts}</select>
              </div>
            `;
            catsWrap.appendChild(card);
          });
        }
      }

      if (pagesWrap) {
        pagesWrap.innerHTML = '';
        const rest = dpState.pages.filter((p) => !p.catId || p.catId === '__hide__');
        if (!rest.length) {
          pagesWrap.innerHTML = '<p class="muted">Every public page is assigned to a category above.</p>';
        } else {
          rest.forEach((p) => {
            const idx = dpState.pages.indexOf(p);
            const row = document.createElement('div');
            row.className = 'ed-dp-row';
            const opts = [
              `<option value=""${p.catId === '' ? ' selected' : ''}>Default (${escHtml(p.section)})</option>`,
              ...dpState.cats.map((c) =>
                `<option value="${escHtml(c.id)}">Add to: ${escHtml(c.name)}</option>`
              ),
              `<option value="__hide__"${p.catId === '__hide__' ? ' selected' : ''}>Hidden from Data Pool</option>`,
            ].join('');
            row.innerHTML = `
              <div class="ed-dp-info">
                <strong>${escHtml(p.title)}</strong>
                <code>/${escHtml(p.slug)}</code>
              </div>
              <select class="ed-dp-catsel" data-pg-idx="${idx}" aria-label="Placement for ${escHtml(p.title)}">${opts}</select>
            `;
            pagesWrap.appendChild(row);
          });
        }
      }
    }

    async function loadSettings() {
      msgEl.hidden = true;
      pagesWrap.textContent = 'Loading Data Pool pages...';
      try {
        const headers = {};
        const token = getAdminToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/edgerunners/datapool-settings', { headers });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.msg || `HTTP ${res.status}`);

        const s = data.settings || {};
        const rawPages = data.pages || [];
        const hiddenSlugs = new Set(s.hiddenSlugs || []);
        dpState.hiddenSections = new Set(s.hiddenSections || []);
        dpState.cats = Array.isArray(s.categories)
          ? s.categories.map((c, i) => ({
            id: String(c.id || c.name || `cat-${i}`),
            name: String(c.name || ''),
            slugs: Array.isArray(c.slugs) ? c.slugs : [],
          }))
          : [];

        const catForSlug = new Map();
        const orderedSlugs = [];
        for (const c of dpState.cats) {
          for (const sl of c.slugs) {
            if (!catForSlug.has(sl)) {
              catForSlug.set(sl, c.id);
              orderedSlugs.push(sl);
            }
          }
        }
        const bySlug = new Map(rawPages.map((p) => [p.slug, p]));
        const mergedPages = [];
        const seen = new Set();
        for (const sl of orderedSlugs) {
          const p = bySlug.get(sl);
          if (!p || seen.has(sl)) continue;
          seen.add(sl);
          mergedPages.push({
            slug: p.slug,
            title: p.title,
            section: p.section,
            catId: hiddenSlugs.has(p.slug) ? '__hide__' : (catForSlug.get(p.slug) || ''),
          });
        }
        const rest = rawPages
          .filter((p) => !seen.has(p.slug))
          .sort((a, b) => (a.slug === 'home' ? -1 : b.slug === 'home' ? 1 : a.title.localeCompare(b.title)));
        for (const p of rest) {
          mergedPages.push({
            slug: p.slug,
            title: p.title,
            section: p.section,
            catId: hiddenSlugs.has(p.slug) ? '__hide__' : '',
          });
        }
        dpState.pages = mergedPages;

        const sections = Array.from(new Set(rawPages.map((p) => p.section))).sort();
        secWrap.innerHTML = sections.map((sec) => `
          <label class="ed-job-check">
            <input type="checkbox" data-dp-hide-sec="${escHtml(sec)}" ${dpState.hiddenSections.has(sec) ? 'checked' : ''}>
            <span>Hide ${escHtml(sec.toUpperCase())}</span>
          </label>
        `).join('') || '<span class="muted">No sections</span>';

        renderDpEditors();
      } catch (err) {
        pagesWrap.textContent = '';
        msgEl.textContent = err instanceof Error ? err.message : 'Failed to load Data Pool settings.';
        msgEl.dataset.kind = 'err';
        msgEl.hidden = false;
      }
    }

    addCatBtn?.addEventListener('click', () => {
      const name = String(newCatInp?.value || '').trim();
      if (!name) return;
      const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
      dpState.cats.push({ id, name });
      newCatInp.value = '';
      renderDpEditors();
    });

    catsWrap?.addEventListener('click', (e) => {
      const cUp = e.target.closest('[data-cpg-up]');
      if (cUp) {
        const [cid, slug] = cUp.dataset.cpgUp.split('|');
        moveInCat(cid, slug, -1);
        renderDpEditors();
        return;
      }
      const cDn = e.target.closest('[data-cpg-dn]');
      if (cDn) {
        const [cid, slug] = cDn.dataset.cpgDn.split('|');
        moveInCat(cid, slug, 1);
        renderDpEditors();
        return;
      }
      const cRem = e.target.closest('[data-cpg-rem]');
      if (cRem) {
        const slug = cRem.dataset.cpgRem;
        const p = dpState.pages.find((x) => x.slug === slug);
        if (p) p.catId = '';
        renderDpEditors();
        return;
      }
      const up = e.target.closest('[data-cat-up]');
      if (up) {
        const i = Number(up.dataset.catUp);
        if (i > 0) [dpState.cats[i - 1], dpState.cats[i]] = [dpState.cats[i], dpState.cats[i - 1]];
        renderDpEditors();
        return;
      }
      const dn = e.target.closest('[data-cat-dn]');
      if (dn) {
        const i = Number(dn.dataset.catDn);
        if (i < dpState.cats.length - 1) [dpState.cats[i], dpState.cats[i + 1]] = [dpState.cats[i + 1], dpState.cats[i]];
        renderDpEditors();
        return;
      }
      const del = e.target.closest('[data-cat-del]');
      if (del) {
        const i = Number(del.dataset.catDel);
        const removed = dpState.cats.splice(i, 1)[0];
        if (removed) {
          dpState.pages.forEach((p) => { if (p.catId === removed.id) p.catId = ''; });
        }
        renderDpEditors();
      }
    });

    catsWrap?.addEventListener('change', (e) => {
      const sel = e.target.closest('.ed-dp-addpage');
      if (!sel || !sel.value) return;
      const catId = sel.dataset.catId;
      const p = dpState.pages.find((x) => x.slug === sel.value);
      if (p && catId) p.catId = catId;
      renderDpEditors();
    });

    catsWrap?.addEventListener('input', (e) => {
      const inp = e.target.closest('.ed-dp-catname');
      if (!inp) return;
      const i = Number(inp.dataset.catIdx);
      if (dpState.cats[i]) dpState.cats[i].name = inp.value;
    });

    pagesWrap?.addEventListener('click', (e) => {
      const up = e.target.closest('[data-pg-up]');
      if (up) {
        const i = Number(up.dataset.pgUp);
        if (i > 0) [dpState.pages[i - 1], dpState.pages[i]] = [dpState.pages[i], dpState.pages[i - 1]];
        renderDpEditors();
        return;
      }
      const dn = e.target.closest('[data-pg-dn]');
      if (dn) {
        const i = Number(dn.dataset.pgDn);
        if (i < dpState.pages.length - 1) [dpState.pages[i], dpState.pages[i + 1]] = [dpState.pages[i + 1], dpState.pages[i]];
        renderDpEditors();
      }
    });

    pagesWrap?.addEventListener('change', (e) => {
      const sel = e.target.closest('.ed-dp-catsel');
      if (!sel) return;
      const i = Number(sel.dataset.pgIdx);
      if (dpState.pages[i]) dpState.pages[i].catId = sel.value;
      renderDpEditors();
    });

    const setOpen = (open) => {
      panel.hidden = !open;
      openBtn.setAttribute('aria-expanded', String(open));
      if (open) loadSettings();
    };

    openBtn.addEventListener('click', () => setOpen(panel.hidden));
    panel.querySelector('.ed-job-close')?.addEventListener('click', () => setOpen(false));
    panel.querySelector('.ed-job-cancel')?.addEventListener('click', () => setOpen(false));

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      msgEl.hidden = true;

      try {
        const hiddenSections = Array.from(
          panel.querySelectorAll('input[data-dp-hide-sec]:checked')
        ).map((el) => el.getAttribute('data-dp-hide-sec'));

        const hiddenSlugs = dpState.pages
          .filter((p) => p.catId === '__hide__')
          .map((p) => p.slug);

        const categories = dpState.cats
          .map((c) => ({
            id: c.id,
            name: String(c.name || '').trim(),
            slugs: dpState.pages
              .filter((p) => p.catId === c.id)
              .map((p) => p.slug),
          }))
          .filter((c) => c.name.length > 0);

        const headers = { 'Content-Type': 'application/json' };
        const token = getAdminToken();
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch('/api/edgerunners/datapool-settings', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            priorityLabel: 'DATA POOL // PRIORITY SHARDS',
            prioritySlugs: [],
            hiddenSlugs,
            hiddenSections,
            categories,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.msg || `HTTP ${res.status}`);

        msgEl.textContent = 'Data Pool settings saved.';
        msgEl.dataset.kind = 'ok';
        msgEl.hidden = false;
      } catch (err) {
        msgEl.textContent = err instanceof Error ? err.message : 'Failed to save Data Pool settings.';
        msgEl.dataset.kind = 'err';
        msgEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Save Data Pool';
      }
    });
  }

  function mountDbRowClick() {
    if (document.documentElement.dataset.edDbRow) return;
    document.documentElement.dataset.edDbRow = '1';
    document.addEventListener('click', (e) => {
      const tr = e.target?.closest?.('#main-db table.dash-table tbody tr');
      if (!tr) return;
      if (e.target.closest('button, a, input, select, textarea')) return;
      const openBtn = tr.querySelector('td.row-open button');
      if (openBtn) openBtn.click();
    });
  }

  async function discardJobByNumber(jobNum, btn, onDone) {
    if (!jobNum) return;
    if (!window.confirm(`Delete job #${jobNum}? This permanently deletes it.`)) return;
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Deleting...';
    try {
      const headers = {};
      const token = getAdminToken();
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`/api/edgerunners/jobs/${encodeURIComponent(jobNum)}`, {
        method: 'DELETE',
        headers,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      onDone();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Failed to discard job.');
      btn.disabled = false;
      btn.textContent = orig;
    }
  }

  function mountDiscardJobUI() {
    const mainJobs = document.getElementById('main-jobs');
    if (!mainJobs) return;

    // 1. Job detail view: .editor-actions + .editor-path-line code (#123)
    const detailActions = mainJobs.querySelector('.editor-header .editor-actions');
    const codeEl = mainJobs.querySelector('.editor-path-line code');
    if (detailActions && codeEl && !detailActions.dataset.edDiscardInit) {
      const numMatch = /^#?(\d+)$/.exec((codeEl.textContent || '').trim());
      if (numMatch) {
        detailActions.dataset.edDiscardInit = '1';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'danger ed-discard-job-btn';
        btn.textContent = 'Delete';
        btn.addEventListener('click', () => {
          discardJobByNumber(numMatch[1], btn, () => {
            const back = mainJobs.querySelector('.back-link');
            if (back) back.click();
            setTimeout(() => {
              const refreshBtn = document.querySelector('#main-jobs .dash-header-actions button:not(.ed-new-job-btn)');
              if (refreshBtn) refreshBtn.click();
            }, 80);
          });
        });
        detailActions.appendChild(btn);
      }
    }

    // 2. Job list view: rows in #main-jobs table.dash-table
    const rows = mainJobs.querySelectorAll('table.dash-table tbody tr');
    rows.forEach((tr) => {
      const cell = tr.querySelector('td.row-open');
      const rowCode = tr.querySelector('td code');
      if (!cell || !rowCode || cell.dataset.edDiscardInit) return;
      const numMatch = /^#?(\d+)$/.exec((rowCode.textContent || '').trim());
      if (!numMatch) return;
      cell.dataset.edDiscardInit = '1';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'danger ed-discard-row-btn';
      btn.textContent = 'Delete';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        discardJobByNumber(numMatch[1], btn, () => {
          tr.remove();
          const refreshBtn = mainJobs.querySelector('.dash-header-actions button:not(.ed-new-job-btn)');
          if (refreshBtn) refreshBtn.click();
        });
      });
      cell.appendChild(btn);
    });
  }

  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function renderWikiPreviewHtml(md) {
    const src = String(md || '').replace(/<!--\s*blurb:[\s\S]*?-->\s*/gi, '').replace(/\r\n/g, '\n');
    if (!src.trim()) return '<p class="ed-wp-empty">Nothing to preview yet. Write some markdown below.</p>';
    const blocks = [];
    const fenced = [];
    const inline = (txt) => {
      let out = escHtml(txt);
      out = out.replace(/`([^`]+)`/g, (_, c) => `<code>${c}</code>`);
      out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      out = out.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) =>
        `<a href="/wiki/${encodeURIComponent(target.trim())}" target="_blank" rel="noopener">${label || target}</a>`
      );
      out = out.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, url) => {
        const u = url.trim();
        if (/^(https?:\/\/|\/)/i.test(u)) {
          return `<figure class="ed-wp-fig"><img src="${escHtml(u)}" alt="${alt}"></figure>`;
        }
        return alt;
      });
      out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
        const u = url.trim();
        if (/^(https?:\/\/|\/|#)/i.test(u)) {
          return `<a href="${escHtml(u)}" target="_blank" rel="noopener">${label}</a>`;
        }
        return label;
      });
      return out;
    };

    const renderInfobox = (rawBlock) => {
      let title = '';
      let image = '';
      let caption = '';
      const rows = [];
      for (const raw of String(rawBlock || '').split('\n')) {
        const ln = raw.trim();
        if (!ln) continue;
        const h1 = /^#\s+(.+)$/.exec(ln);
        if (h1) { title = h1[1].trim(); continue; }
        const hSec = /^(?:###+|\/\/)\s*(.+)$/.exec(ln);
        if (hSec) { rows.push(`<tr><th colspan="2" class="ib-head">${escHtml(hSec[1].trim())}</th></tr>`); continue; }
        const mdImg = /^!\[([^\]]*)\]\(([^)]+)\)$/.exec(ln);
        if (mdImg) {
          if (/^(https?:\/\/|\/)/i.test(mdImg[2].trim())) image = mdImg[2].trim();
          if (mdImg[1].trim()) caption = mdImg[1].trim();
          continue;
        }
        const altImg = /^!\(([^)]+)\)\[([^\]]*)\]$/.exec(ln);
        if (altImg) {
          if (/^(https?:\/\/|\/)/i.test(altImg[1].trim())) image = altImg[1].trim();
          if (altImg[2].trim()) caption = altImg[2].trim();
          continue;
        }
        const kv = /^([A-Za-z0-9 _/-]{1,32}):\s+(.+)$/.exec(ln);
        if (kv) {
          const key = kv[1].trim(), val = kv[2].trim(), klc = key.toLowerCase();
          if (klc === 'title') title = val;
          else if (klc === 'image' && /^(https?:\/\/|\/)/i.test(val)) image = val;
          else if (klc === 'caption') caption = val;
          else rows.push(`<tr><th>${escHtml(key)}</th><td>${inline(val)}</td></tr>`);
          continue;
        }
        rows.push(`<tr><td colspan="2" class="ib-text">${inline(ln)}</td></tr>`);
      }
      const head = title ? `<caption>${escHtml(title)}</caption>` : '';
      const imgRow = image
        ? `<tr><td colspan="2" class="ib-img"><img src="${escHtml(image)}" alt="${escHtml(title || caption || 'Infobox image')}"></td></tr>`
        : '';
      const capRow = caption ? `<tr><td colspan="2" class="ib-cap">${inline(caption)}</td></tr>` : '';
      return `<div class="tframe ib"><table class="infobox">${head}${imgRow}${capRow}${rows.join('')}</table></div>`;
    };

    const withBoxes = src
      .replace(/```infobox\n([\s\S]*?)```/gi, (_, body) => {
        const idx = fenced.length;
        fenced.push(renderInfobox(body));
        return `\n@@FENCE_${idx}@@\n`;
      })
      .replace(/:::infobox\n([\s\S]*?):::/gi, (_, body) => {
        const idx = fenced.length;
        fenced.push(renderInfobox(body));
        return `\n@@FENCE_${idx}@@\n`;
      });

    const withTokens = withBoxes.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = fenced.length;
      fenced.push(`<pre><code${lang ? ` class="lang-${escHtml(lang)}"` : ''}>${escHtml(code.replace(/\n$/, ''))}</code></pre>`);
      return `\n@@FENCE_${idx}@@\n`;
    });

    const lines = withTokens.split('\n');
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const fMatch = /^@@FENCE_(\d+)@@$/.exec(line.trim());
      if (fMatch) { blocks.push(fenced[Number(fMatch[1])]); i++; continue; }
      if (!line.trim()) { i++; continue; }
      if (/^---+$/.test(line.trim())) { blocks.push('<hr>'); i++; continue; }
      const hMatch = /^(#{1,4})\s+(.+)$/.exec(line);
      if (hMatch) {
        const lvl = hMatch[1].length;
        blocks.push(`<h${lvl}>${inline(hMatch[2])}</h${lvl}>`);
        i++;
        continue;
      }
      if (/^>\s?/.test(line)) {
        const qLines = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) {
          qLines.push(inline(lines[i].replace(/^>\s?/, '')));
          i++;
        }
        blocks.push(`<blockquote><p>${qLines.join('<br>')}</p></blockquote>`);
        continue;
      }
      if (/^[-*]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
          items.push(`<li>${inline(lines[i].replace(/^[-*]\s+/, ''))}</li>`);
          i++;
        }
        blocks.push(`<ul>${items.join('')}</ul>`);
        continue;
      }
      if (/^\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
          items.push(`<li>${inline(lines[i].replace(/^\d+\.\s+/, ''))}</li>`);
          i++;
        }
        blocks.push(`<ol>${items.join('')}</ol>`);
        continue;
      }
      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,4}\s+|>\s?|[-*]\s+|\d+\.\s+|---+$|@@FENCE_\d+@@$)/.test(lines[i])
      ) {
        pLines.push(inline(lines[i]));
        i++;
      }
      if (pLines.length) blocks.push(`<p>${pLines.join(' ')}</p>`);
    }
    return blocks.join('\n');
  }

  function mountWikiCreatePreviewUI() {
    const mainCreate = document.getElementById('main-create');
    if (!mainCreate || mainCreate.dataset.edPreviewInit) return;
    const form = mainCreate.querySelector('form.create-layout');
    const headerActions = mainCreate.querySelector('.editor-header .editor-actions');
    const footer = mainCreate.querySelector('.create-footer');
    if (!form) return;
    mainCreate.dataset.edPreviewInit = '1';

    let previewEl = document.getElementById('ed-wiki-preview');
    if (!previewEl) {
      previewEl = document.createElement('section');
      previewEl.id = 'ed-wiki-preview';
      previewEl.className = 'ed-wiki-preview';
      previewEl.hidden = true;
      previewEl.setAttribute('aria-label', 'Wiki page preview');
      previewEl.innerHTML = `
        <div class="ed-wp-head">
          <div class="ed-wp-meta">
            <span class="ed-wp-badge">PREVIEW</span>
            <strong class="ed-wp-title"></strong>
            <span class="ed-wp-note">Not yet saved — edit below and preview again, or click Create page to save.</span>
          </div>
          <div class="ed-wp-acts">
            <button type="button" class="secondary outline ed-wp-jump">Jump to edit</button>
            <button type="button" class="secondary outline ed-wp-hide">Hide</button>
          </div>
        </div>
        <div class="ed-wp-body wiki-body"></div>
      `;
      form.insertAdjacentElement('beforebegin', previewEl);
    }

    const runPreview = () => {
      const titleInput = mainCreate.querySelector('#create-title');
      const pathInput = mainCreate.querySelector('#create-path');
      const ta = mainCreate.querySelector('textarea');
      const titleVal = (titleInput?.value || '').trim() || (pathInput?.value || '').trim() || 'Untitled page';
      const titleEl = previewEl.querySelector('.ed-wp-title');
      const bodyEl = previewEl.querySelector('.ed-wp-body');
      if (titleEl) titleEl.textContent = titleVal;
      if (bodyEl) bodyEl.innerHTML = renderWikiPreviewHtml(ta?.value || '');
      previewEl.hidden = false;
      previewEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    previewEl.querySelector('.ed-wp-hide')?.addEventListener('click', () => {
      previewEl.hidden = true;
    });
    previewEl.querySelector('.ed-wp-jump')?.addEventListener('click', () => {
      const ta = mainCreate.querySelector('textarea');
      if (ta) {
        ta.scrollIntoView({ behavior: 'smooth', block: 'center' });
        ta.focus();
      }
    });

    const addPreviewBtn = (container) => {
      if (!container || container.querySelector('.ed-wiki-preview-btn')) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'secondary outline ed-wiki-preview-btn';
      btn.textContent = 'Preview';
      btn.addEventListener('click', runPreview);
      const primary = container.querySelector('button:not(.secondary):not(.outline)');
      if (primary) container.insertBefore(btn, primary);
      else container.appendChild(btn);
    };

    addPreviewBtn(headerActions);
    addPreviewBtn(footer);

    const createMain = mainCreate.querySelector('.create-main');
    if (createMain) {
      mountWikiFeatureImage(createMain, {
        getPath: () => String(mainCreate.querySelector('#create-path')?.value || '').trim(),
        getTitle: () => String(mainCreate.querySelector('#create-title')?.value || '').trim(),
      });
    }

    // ── Organize .create-meta & add Edit-page parity options (featured, bgImage, home, heading, rule) ──
    const createMeta = mainCreate.querySelector('.create-meta');
    if (createMeta && !createMeta.querySelector('.ed-cm-flags')) {
      const flags = document.createElement('div');
      flags.className = 'ed-cm-flags';

      const draftRow = createMeta.querySelector('.chk-row');
      if (draftRow) flags.appendChild(draftRow);

      const mkOpt = (name, label, checked = false) => {
        const lbl = document.createElement('label');
        lbl.className = 'chk-row';
        lbl.innerHTML = `<input type="checkbox" class="chk" data-ed-wiki-opt="${name}"${checked ? ' checked' : ''}><span>${label}</span>`;
        return lbl;
      };

      const featuredLbl = mkOpt('featured', 'Featured (left menu on public site)');
      const bgLbl = mkOpt('bgImage', 'Background image (home-height layout)');
      const homeLbl = mkOpt('home', 'Home page (shown at "/")');
      const headingLbl = mkOpt('heading', 'Show page title (auto H1)', true);
      const ruleLbl = mkOpt('rule', 'Divider under page title');

      flags.append(featuredLbl, bgLbl, homeLbl, headingLbl, ruleLbl);

      const headingInp = headingLbl.querySelector('input');
      const ruleInp = ruleLbl.querySelector('input');
      headingInp?.addEventListener('change', () => {
        if (ruleInp) ruleInp.disabled = !headingInp.checked;
      });

      const lockLbl = createMeta.querySelector('label[for="create-lock"]');
      if (lockLbl) lockLbl.insertAdjacentElement('afterend', flags);
      else createMeta.appendChild(flags);

      if (!window.__edWikiFetchPatched) {
        window.__edWikiFetchPatched = true;
        const origFetch = window.fetch.bind(window);
        window.fetch = (input, init) => {
          try {
            const url = typeof input === 'string' ? input : input?.url || '';
            const method = (init?.method || 'GET').toUpperCase();
            if (method === 'POST' && /\/api\/v1\/wiki\/?$/.test(url) && typeof init?.body === 'string') {
              const mc = document.getElementById('main-create');
              if (mc) {
                const payload = JSON.parse(init.body);
                mc.querySelectorAll('input[data-ed-wiki-opt]').forEach((cb) => {
                  const key = cb.dataset.edWikiOpt;
                  if (key) payload[key] = !!cb.checked;
                });
                init = { ...init, body: JSON.stringify(payload) };
              }
            }
          } catch {}
          return origFetch(input, init);
        };
      }
    }
  }

  function mountWikiFeatureImage(container, { getPath, getTitle }) {
    if (!container || container.querySelector('.ed-wiki-tools')) return;
    const ta = container.querySelector('textarea');
    if (!ta) return;

    // ── Blurb / About this page field (used as Data Pool card summary) ──
    const bodyField = container.querySelector('.wiki-body-field');
    if (bodyField && !container.querySelector('.ed-wiki-blurb-wrap')) {
      const blurbWrap = document.createElement('label');
      blurbWrap.className = 'ed-wiki-blurb-wrap';
      blurbWrap.innerHTML = `
        <span>About this page (Data Pool blurb)</span>
        <input type="text" class="ed-wiki-blurb" maxlength="220" placeholder="Short summary shown on the Data Pool index card...">
        <small class="muted">Optional. Overrides auto-excerpt on /wiki and keeps infoboxes out of card summaries.</small>
      `;
      bodyField.insertAdjacentElement('beforebegin', blurbWrap);
      const blurbInp = blurbWrap.querySelector('.ed-wiki-blurb');
      const BLURB_RE = /\n?<!--\s*blurb:\s*([\s\S]*?)\s*-->\s*$/i;
      const syncBlurbFromTa = () => {
        const m = BLURB_RE.exec(String(ta.value || ''));
        if (m && blurbInp && document.activeElement !== blurbInp) {
          blurbInp.value = m[1].replace(/\s+/g, ' ').trim();
        }
      };
      blurbInp?.addEventListener('input', () => {
        const val = blurbInp.value.replace(/-->/g, '').replace(/\s+/g, ' ').trim();
        const stripped = String(ta.value || '').replace(BLURB_RE, '').trimEnd();
        ta.value = val ? `${stripped}\n\n<!-- blurb: ${val} -->` : stripped;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      });
      syncBlurbFromTa();
      setTimeout(syncBlurbFromTa, 120);
    }

    const tools = document.createElement('section');
    tools.className = 'ed-wiki-tools';
    tools.innerHTML = `
      <div class="ed-wt-card ed-wt-media">
        <div class="ed-wt-head"><span>FEATURE IMAGE</span></div>
        <div class="ed-wm-frame">
          <div class="ed-wm-empty"><span>NETWATCH // NO SIGNAL</span><b>FEATURE IMAGE</b></div>
          <img alt="Feature image preview" hidden>
        </div>
        <div class="ed-wm-btns">
          <button type="button" class="primary ed-wm-pick">Upload Image</button>
          <button type="button" class="primary ed-wm-toggle">Set URL</button>
          <button type="button" class="secondary outline ed-wm-clear">Clear</button>
        </div>
        <div class="ed-wm-urlbox" hidden>
          <input type="url" class="ed-wm-url" placeholder="https://... or /assets/wiki/...">
          <button type="button" class="primary ed-wm-seturl">Save</button>
        </div>
        <p class="ed-wm-msg"></p>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="ed-wm-file" hidden>
      </div>
    `;

    const bodyFieldEl = container.querySelector('.wiki-body-field');
    if (bodyFieldEl) bodyFieldEl.insertAdjacentElement('afterend', tools);
    else container.appendChild(tools);

    const fileInp = tools.querySelector('.ed-wm-file');
    const pickBtn = tools.querySelector('.ed-wm-pick');
    const toggleBtn = tools.querySelector('.ed-wm-toggle');
    const clearBtn = tools.querySelector('.ed-wm-clear');
    const urlBox = tools.querySelector('.ed-wm-urlbox');
    const urlInp = tools.querySelector('.ed-wm-url');
    const setUrlBtn = tools.querySelector('.ed-wm-seturl');
    const mediaMsg = tools.querySelector('.ed-wm-msg');
    const emptyBox = tools.querySelector('.ed-wm-empty');
    const thumbImg = tools.querySelector('.ed-wm-frame img');

    const FEATURE_RE = /^!\[[^\]]*\]\(([^)]+)\)\s*\n?/;
    let draftSlug = '';

    const syncThumbFromBody = () => {
      const m = FEATURE_RE.exec(String(ta.value || ''));
      const curUrl = m ? m[1].trim() : '';
      if (curUrl && thumbImg && emptyBox) {
        thumbImg.src = curUrl;
        thumbImg.hidden = false;
        emptyBox.hidden = true;
        if (clearBtn) clearBtn.disabled = false;
        if (urlInp && !urlInp.value) urlInp.value = curUrl;
      } else {
        if (thumbImg) { thumbImg.hidden = true; thumbImg.removeAttribute('src'); }
        if (emptyBox) emptyBox.hidden = false;
        if (clearBtn) clearBtn.disabled = true;
      }
    };

    const setFeatureImage = (url) => {
      const cleanUrl = String(url || '').trim();
      const alt = getTitle() || getPath() || 'Feature image';
      const current = String(ta.value || '');
      const stripped = current.replace(FEATURE_RE, '');
      if (!cleanUrl) {
        ta.value = stripped;
      } else {
        const line = `![${alt}](${cleanUrl})`;
        ta.value = stripped ? `${line}\n\n${stripped.replace(/^\n+/, '')}` : `${line}\n`;
      }
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      syncThumbFromBody();
    };

    const showMediaMsg = (txt, isErr = false) => {
      if (!mediaMsg) return;
      mediaMsg.textContent = txt;
      mediaMsg.dataset.kind = isErr ? 'err' : 'ok';
    };

    pickBtn?.addEventListener('click', () => fileInp?.click());

    toggleBtn?.addEventListener('click', () => {
      if (!urlBox) return;
      urlBox.hidden = !urlBox.hidden;
      if (!urlBox.hidden) urlInp?.focus();
    });

    fileInp?.addEventListener('change', async () => {
      const file = fileInp.files?.[0];
      if (!file) return;
      const pgPath = getPath() || getTitle() || (draftSlug ||= `wiki-${Date.now()}`);
      pickBtn.disabled = true;
      showMediaMsg('Uploading...');
      try {
        const fd = new FormData();
        fd.append('path', pgPath);
        fd.append('file', file, file.name);
        const headers = {};
        const token = getAdminToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/edgerunners/wiki-image/upload', { method: 'POST', headers, body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.msg || `HTTP ${res.status}`);
        if (urlInp) urlInp.value = data.url || '';
        if (urlBox) urlBox.hidden = true;
        setFeatureImage(data.url);
        showMediaMsg('Feature image uploaded.');
      } catch (err) {
        showMediaMsg(err instanceof Error ? err.message : 'Upload failed.', true);
      } finally {
        pickBtn.disabled = false;
        fileInp.value = '';
      }
    });

    setUrlBtn?.addEventListener('click', () => {
      const url = String(urlInp?.value || '').trim();
      if (!url || !/^(https?:\/\/|\/)/i.test(url)) {
        showMediaMsg('Enter a valid http(s):// or / image URL.', true);
        urlInp?.focus();
        return;
      }
      if (urlBox) urlBox.hidden = true;
      setFeatureImage(url);
      showMediaMsg('Feature image updated.');
    });

    clearBtn?.addEventListener('click', () => {
      if (urlInp) urlInp.value = '';
      if (urlBox) urlBox.hidden = true;
      setFeatureImage('');
      showMediaMsg('Feature image cleared.');
    });

    ta.addEventListener('input', syncThumbFromBody);
    syncThumbFromBody();

    // ── Inline Images (multi-image storage with Copy URL, Insert, and Delete) ──
    const inlineSec = document.createElement('section');
    inlineSec.className = 'ed-wiki-inline';
    inlineSec.innerHTML = `
      <div class="ed-wt-head">
        <span>INLINE IMAGES</span>
        <button type="button" class="primary ed-wi-pick">Upload Image</button>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" class="ed-wi-file" hidden>
      </div>
      <p class="ed-wm-msg ed-wi-msg">Upload extra images for article body or infoboxes. Deleting removes the file from storage.</p>
      <ul class="ed-wi-grid" aria-label="Inline wiki images"></ul>
    `;
    tools.insertAdjacentElement('afterend', inlineSec);

    const wiFile = inlineSec.querySelector('.ed-wi-file');
    const wiPick = inlineSec.querySelector('.ed-wi-pick');
    const wiMsg = inlineSec.querySelector('.ed-wi-msg');
    const wiGrid = inlineSec.querySelector('.ed-wi-grid');

    const showWiMsg = (txt, isErr = false) => {
      if (!wiMsg) return;
      wiMsg.textContent = txt;
      wiMsg.dataset.kind = isErr ? 'err' : 'ok';
    };

    const insertAtCursor = (snippet) => {
      const start = ta.selectionStart ?? ta.value.length;
      const end = ta.selectionEnd ?? ta.value.length;
      const before = ta.value.slice(0, start);
      const after = ta.value.slice(end);
      const prefix = before && !before.endsWith('\n') ? '\n' : '';
      const suffix = after && !after.startsWith('\n') ? '\n' : '';
      ta.value = `${before}${prefix}${snippet}${suffix}${after}`;
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      ta.focus();
    };

    const refreshInline = async () => {
      if (!wiGrid) return;
      try {
        const headers = {};
        const token = getAdminToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/edgerunners/wiki-media', { headers });
        const data = await res.json().catch(() => ({}));
        const items = Array.isArray(data?.items) ? data.items : [];
        wiGrid.innerHTML = '';
        if (!items.length) {
          wiGrid.innerHTML = '<li class="ed-wt-empty">No inline images uploaded yet.</li>';
          return;
        }
        for (const item of items) {
          const li = document.createElement('li');
          li.className = 'ed-wi-item';
          const alt = String(item.name || 'image').replace(/\.[^.]+$/, '');
          li.innerHTML = `
            <div class="ed-wi-thumb"><img src="${escHtml(item.url)}" alt="${escHtml(alt)}" loading="lazy"></div>
            <div class="ed-wi-meta">
              <span class="ed-wi-name" title="${escHtml(item.name)}">${escHtml(item.name)}</span>
              <div class="ed-wi-acts">
                <button type="button" class="secondary outline ed-wi-copy">Copy URL</button>
                <button type="button" class="secondary outline ed-wi-ins">Insert</button>
                <button type="button" class="danger ed-wi-del">Delete</button>
              </div>
            </div>
          `;
          li.querySelector('.ed-wi-copy')?.addEventListener('click', async () => {
            try {
              await navigator.clipboard.writeText(item.url);
              showWiMsg(`Copied ${item.url}`);
            } catch {
              showWiMsg(item.url);
            }
          });
          li.querySelector('.ed-wi-ins')?.addEventListener('click', () => {
            insertAtCursor(`![${alt}](${item.url})`);
            showWiMsg(`Inserted ${item.name}`);
          });
          li.querySelector('.ed-wi-del')?.addEventListener('click', async () => {
            if (!window.confirm(`Delete ${item.name} from storage? Any page referencing it will break.`)) return;
            const h2 = {};
            const t2 = getAdminToken();
            if (t2) h2.Authorization = `Bearer ${t2}`;
            const dr = await fetch(`/api/edgerunners/wiki-media/${encodeURIComponent(item.name)}`, {
              method: 'DELETE',
              headers: h2,
            });
            if (dr.ok) {
              showWiMsg(`Deleted ${item.name} from storage.`);
              refreshInline();
            } else {
              showWiMsg('Failed to delete image.', true);
            }
          });
          wiGrid.appendChild(li);
        }
      } catch {
        showWiMsg('Could not load inline images.', true);
      }
    };

    wiPick?.addEventListener('click', () => wiFile?.click());
    wiFile?.addEventListener('change', async () => {
      const file = wiFile.files?.[0];
      if (!file) return;
      wiPick.disabled = true;
      showWiMsg('Uploading inline image...');
      try {
        const fd = new FormData();
        fd.append('file', file, file.name);
        const headers = {};
        const token = getAdminToken();
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch('/api/edgerunners/wiki-media/upload', { method: 'POST', headers, body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) throw new Error(data.msg || `HTTP ${res.status}`);
        showWiMsg(`Uploaded ${data.item?.name || 'image'}.`);
        await refreshInline();
      } catch (err) {
        showWiMsg(err instanceof Error ? err.message : 'Upload failed.', true);
      } finally {
        wiPick.disabled = false;
        wiFile.value = '';
      }
    });

    refreshInline();
  }

  function mountWikiEditFeatureImageUI() {
    const mainEditor = document.getElementById('main-editor');
    if (!mainEditor) return;
    const form = mainEditor.querySelector('form');
    const titleEl = mainEditor.querySelector('#edit-title');
    if (!form || !titleEl) return;

    const m = /\/wiki\/edit\/(.+)$/.exec(location.pathname || '');
    const pagePath = m ? decodeURIComponent(m[1]) : String(titleEl.value || '').trim();

    const headerActions = mainEditor.querySelector('.editor-header .editor-actions');
    if (headerActions && pagePath && !headerActions.querySelector('.ed-wiki-view-live')) {
      const liveLink = document.createElement('a');
      liveLink.className = 'secondary outline ed-wiki-view-live';
      liveLink.href = '/wiki/' + pagePath.split('/').map(encodeURIComponent).join('/');
      liveLink.target = '_blank';
      liveLink.rel = 'noopener';
      liveLink.textContent = 'View live';
      headerActions.prepend(liveLink);
    }

    if (form.dataset.edFeatureInit) return;
    form.dataset.edFeatureInit = '1';
    mountWikiFeatureImage(form, {
      getPath: () => pagePath,
      getTitle: () => String(titleEl.value || '').trim(),
    });
  }

  function syncAdminEnhancements() {
    mountUserMenu();
    mountNewJobUI();
    mountDiscardJobUI();
    mountWikiCreatePreviewUI();
    mountWikiEditFeatureImageUI();
    mountDataPoolSettingsUI();
    mountDbRowClick();
  }

  const mo = new MutationObserver(() => syncAdminEnhancements());
  mo.observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState !== 'loading') syncAdminEnhancements();
  else document.addEventListener('DOMContentLoaded', syncAdminEnhancements);
})();

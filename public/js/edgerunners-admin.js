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
          <h2 class="ed-job-title">Data Pool Settings</h2>
          <button type="button" class="ed-job-close" aria-label="Close Data Pool settings">Close</button>
        </div>
        <form class="ed-job-form">
          <div class="ed-job-grid">
            <label class="ed-job-field ed-job-span2">
              <span>Priority Shards Header Label</span>
              <input type="text" name="priorityLabel" value="DATA POOL // PRIORITY SHARDS" maxlength="80">
            </label>
          </div>
          <div class="ed-dp-sec-wrap">
            <div class="ed-dp-subhd">Hide Entire Sections</div>
            <div class="ed-dp-sections"></div>
          </div>
          <div class="ed-dp-sec-wrap">
            <div class="ed-dp-subhd">Pages Shown in Data Pool</div>
            <div class="ed-dp-pages">Loading Data Pool pages...</div>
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
    const labelInput = panel.querySelector('input[name="priorityLabel"]');
    const secWrap = panel.querySelector('.ed-dp-sections');
    const pagesWrap = panel.querySelector('.ed-dp-pages');
    const msgEl = panel.querySelector('.ed-job-msg');
    const submitBtn = panel.querySelector('.ed-job-submit');

    function escHtml(s) {
      return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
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
        const pages = data.pages || [];
        labelInput.value = s.priorityLabel || 'DATA POOL // PRIORITY SHARDS';

        const hiddenSlugs = new Set(s.hiddenSlugs || []);
        const hiddenSections = new Set(s.hiddenSections || []);
        const prioritySlugs = new Set(
          s.configured
            ? (s.prioritySlugs || [])
            : pages.filter((p) => p.featured).map((p) => p.slug)
        );

        const sections = Array.from(new Set(pages.map((p) => p.section))).sort();
        secWrap.innerHTML = sections.map((sec) => `
          <label class="ed-job-check">
            <input type="checkbox" data-dp-hide-sec="${escHtml(sec)}" ${hiddenSections.has(sec) ? 'checked' : ''}>
            <span>Hide ${escHtml(sec.toUpperCase())}</span>
          </label>
        `).join('') || '<span class="muted">No sections</span>';

        pagesWrap.innerHTML = pages.map((p) => `
          <div class="ed-dp-row">
            <div class="ed-dp-info">
              <strong>${escHtml(p.title)}</strong>
              <code>/${escHtml(p.slug)}</code>
              ${p.draft ? '<span class="badge badge-draft">Draft</span>' : ''}
            </div>
            <label class="ed-job-check">
              <input type="checkbox" data-dp-show="${escHtml(p.slug)}" ${hiddenSlugs.has(p.slug) ? '' : 'checked'}>
              <span>Show</span>
            </label>
            <label class="ed-job-check">
              <input type="checkbox" data-dp-prio="${escHtml(p.slug)}" ${prioritySlugs.has(p.slug) ? 'checked' : ''}>
              <span>Priority</span>
            </label>
          </div>
        `).join('') || '<p class="muted">No wiki pages found.</p>';
      } catch (err) {
        pagesWrap.textContent = '';
        msgEl.textContent = err instanceof Error ? err.message : 'Failed to load Data Pool settings.';
        msgEl.dataset.kind = 'err';
        msgEl.hidden = false;
      }
    }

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

        const hiddenSlugs = Array.from(
          panel.querySelectorAll('input[data-dp-show]:not(:checked)')
        ).map((el) => el.getAttribute('data-dp-show'));

        const prioritySlugs = Array.from(
          panel.querySelectorAll('input[data-dp-prio]:checked')
        ).map((el) => el.getAttribute('data-dp-prio'));

        const headers = { 'Content-Type': 'application/json' };
        const token = getAdminToken();
        if (token) headers.Authorization = `Bearer ${token}`;

        const res = await fetch('/api/edgerunners/datapool-settings', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            priorityLabel: labelInput.value.trim() || 'DATA POOL // PRIORITY SHARDS',
            prioritySlugs,
            hiddenSlugs,
            hiddenSections,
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

  function syncAdminEnhancements() {
    mountUserMenu();
    mountNewJobUI();
    mountDataPoolSettingsUI();
    mountDbRowClick();
  }

  const mo = new MutationObserver(() => syncAdminEnhancements());
  mo.observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState !== 'loading') syncAdminEnhancements();
  else document.addEventListener('DOMContentLoaded', syncAdminEnhancements);
})();

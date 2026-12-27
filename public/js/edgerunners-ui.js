(function () {
  var $ = function (s) { return document.querySelector(s); };
  var toastT;

  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }

  var copyBtn = $('#copy');
  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var host = ($('#uhost') || {}).textContent || '';
      var port = ($('#uport') || {}).textContent || '';
      var text = (host + ' ' + port).trim();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          toast('UPLINK COPIED: ' + text);
        }).catch(function () {
          toast('UPLINK: ' + text);
        });
      } else {
        toast('UPLINK: ' + text);
      }
    });
  }

  var ubtn = $('#ubtn');
  var udrop = $('#udrop');
  if (ubtn && udrop) {
    ubtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = udrop.hidden;
      udrop.hidden = !open;
      ubtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      if (!udrop.hidden && !udrop.contains(e.target) && e.target !== ubtn) {
        udrop.hidden = true;
        ubtn.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !udrop.hidden) {
        udrop.hidden = true;
        ubtn.setAttribute('aria-expanded', 'false');
        ubtn.focus();
      }
    });
  }

  var burger = $('#burger');
  var drawer = $('#drawer');
  var drclose = $('#drclose');
  function closeDrawer() {
    if (!drawer || drawer.hidden) return;
    drawer.hidden = true;
    if (burger) {
      burger.setAttribute('aria-expanded', 'false');
      burger.focus();
    }
  }
  if (burger && drawer) {
    burger.addEventListener('click', function () {
      drawer.hidden = false;
      burger.setAttribute('aria-expanded', 'true');
      if (drclose) drclose.focus();
    });
  }
  if (drclose) {
    drclose.addEventListener('click', closeDrawer);
  }
  if (drawer) {
    drawer.addEventListener('click', function (e) {
      if (e.target && e.target.closest('a[href]')) {
        drawer.hidden = true;
        if (burger) burger.setAttribute('aria-expanded', 'false');
      }
    });
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && drawer && !drawer.hidden) {
      closeDrawer();
    }
  });

  var moreBtn = $('#mw-more-btn');
  var moreDrop = $('#mw-more-drop');
  if (moreBtn && moreDrop) {
    moreBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = moreDrop.hidden;
      moreDrop.hidden = !open;
      moreBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    document.addEventListener('click', function (e) {
      if (!moreDrop.hidden && !moreDrop.contains(e.target) && e.target !== moreBtn) {
        moreDrop.hidden = true;
        moreBtn.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !moreDrop.hidden) {
        moreDrop.hidden = true;
        moreBtn.setAttribute('aria-expanded', 'false');
        moreBtn.focus();
      }
    });
  }

  var navList = $('#ednav-list');
  var navAdd = $('#ednav-add');
  if (navList && navAdd) {
    function renumberNav() {
      var rows = navList.querySelectorAll('.ednav-row');
      rows.forEach(function (r, idx) {
        var n = r.querySelector('.ednav-num');
        if (n) n.textContent = String(idx + 1).padStart(2, '0');
      });
    }
    navList.addEventListener('click', function (e) {
      if (e.target && e.target.classList.contains('ednav-del')) {
        var row = e.target.closest('.ednav-row');
        if (row && navList.querySelectorAll('.ednav-row').length > 1) {
          row.remove();
          renumberNav();
        }
      }
    });
    navAdd.addEventListener('click', function () {
      var row = document.createElement('div');
      row.className = 'ednav-row';
      row.innerHTML =
        '<span class="ednav-num">00</span>' +
        '<label class="ednav-field"><span>Label</span><input type="text" name="nav_label[]" placeholder="e.g. Lore"></label>' +
        '<label class="ednav-field"><span>Page / URL</span><input type="text" name="nav_target[]" placeholder="e.g. Night_City or https://..."></label>' +
        '<button type="button" class="ednav-del" title="Remove link" aria-label="Remove link">✕</button>';
      navList.appendChild(row);
      renumberNav();
      var inp = row.querySelector('input');
      if (inp) inp.focus();
    });
  }

  var header = $('header');
  if (header) {
    var spacer = document.createElement('div');
    spacer.setAttribute('aria-hidden', 'true');
    spacer.style.display = 'none';
    header.parentNode.insertBefore(spacer, header.nextSibling);

    var stuck = false;
    function syncHeader() {
      var shouldStick = window.scrollY > 140;
      if (shouldStick === stuck) return;
      stuck = shouldStick;
      if (stuck) {
        spacer.style.height = header.offsetHeight + 'px';
        spacer.style.display = 'block';
        header.classList.add('is-stuck');
      } else {
        header.classList.remove('is-stuck');
        spacer.style.display = 'none';
      }
    }
    window.addEventListener('scroll', syncHeader, { passive: true });
    syncHeader();
  }
}());

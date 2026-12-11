/* ============================================================
   문준경 전도사 순교기념관 — 방문자 안내 웹앱  v2.2
   - 오늘의 관람 상태(한 줄 문장)
   - 상단 내비게이션 · 따라오는 구역 내비 · 하단 탭 활성 표시
   - 모바일 전체화면 메뉴
   - 접근성 설정(글자 크기 3단 · 고대비) 저장
   - 전시 층 탭, 스크롤 등장, 주소 복사, 맨 위로
   - 연표 연도 바로가기 · 사진 크게 보기(라이트박스)
   - PWA 서비스 워커 등록
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 1. 오늘의 관람 상태 ---------- */

  // 음력 명절 당일 (양력 환산). 확인된 연도만 넣고, 그 밖의 해는 공식 공지 확인 안내.
  var LUNAR_HOLIDAYS = {
    '2026-02-17': '설날',
    '2026-09-25': '추석',
    '2027-02-07': '설날',
    '2027-09-15': '추석',
    '2028-01-26': '설날',
    '2028-10-03': '추석'
  };

  var DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function minuteText(mins) { return pad(Math.floor(mins / 60)) + ':' + pad(mins % 60); }

  function holidayOf(d) {
    var key = ymd(d);
    if (d.getMonth() === 0 && d.getDate() === 1) return '신정';
    if (d.getMonth() === 11 && d.getDate() === 25) return '성탄절';
    return LUNAR_HOLIDAYS[key] || null;
  }

  function hoursOf(d) {
    var m = d.getMonth() + 1;
    if (m >= 3 && m <= 10) return { season: 'summer', open: 9 * 60 + 30, close: 17 * 60 + 30, text: '09:30 – 17:30' };
    return { season: 'winter', open: 9 * 60 + 30, close: 17 * 60, text: '09:30 – 17:00' };
  }

  function isClosed(d) { return d.getDay() === 0 || !!holidayOf(d); }

  function dayLabel(d) {
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DAY_NAMES[d.getDay()] + ')';
  }

  function nextOpenFrom(d) {
    for (var i = 0; i < 14; i++) {
      var n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      if (!isClosed(n)) return n;
    }
    return null;
  }

  function renderStatus() {
    var textEl = document.getElementById('todayStatus');
    var dotEl = document.getElementById('todayDot');
    if (!textEl) return;

    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var mins = now.getHours() * 60 + now.getMinutes();
    var h = hoursOf(today);
    var closed = isClosed(today);
    var holidayName = holidayOf(today);
    var text, dot = '';

    if (closed) {
      dot = ' is-closed';
      var nx = nextOpenFrom(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
      text = holidayName ? '오늘은 ' + holidayName + '이라 휴관합니다' : '오늘은 주일이라 휴관합니다';
      if (nx) text += ' · 다음 관람 ' + dayLabel(nx) + ' ' + minuteText(hoursOf(nx).open);
    } else if (mins < h.open) {
      dot = ' is-wait';
      text = '오늘 ' + minuteText(h.open) + ' 개관 · ' + minuteText(h.close) + ' 종료';
    } else if (mins < h.close) {
      text = '오늘은 관람 중 · ' + minuteText(h.close) + ' 종료';
      var left = h.close - mins;
      if (left <= 60) text += ' (약 ' + left + '분 남음)';
    } else {
      dot = ' is-wait';
      var n2 = nextOpenFrom(new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1));
      text = '오늘 관람이 끝났습니다';
      if (n2) text += ' · 다음 관람 ' + dayLabel(n2) + ' ' + minuteText(hoursOf(n2).open);
    }

    textEl.textContent = text;
    if (dotEl) dotEl.className = 'today-dot' + dot;

    // 지금 계절의 관람 시간 강조 (요소가 있으면)
    var season = hoursOf(now).season;
    var rows = document.querySelectorAll('#hoursBox .hr');
    if (!rows.length) return;
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('is-now', rows[i].getAttribute('data-season') === season);
    }
  }

  /* ---------- 2. 내비게이션 · 구역 내비 · 하단 탭 활성 표시 ---------- */

  function initNav() {
    var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-link'));
    var tabLinks = Array.prototype.slice.call(document.querySelectorAll('.tabbar a[data-tab]'));
    var chips = Array.prototype.slice.call(document.querySelectorAll('.secnav a[data-sec]'));
    var track = document.getElementById('secnavTrack');

    // 화면에 놓인 구역 순서. 관람정보 밴드(#visit)와 01 방문 안내(#info)는 한 묶음('visit')으로 본다.
    var IDS = ['visit', 'info', 'story', 'exhibit', 'course', 'directions', 'sources'];
    var GROUP = {
      visit: 'visit', info: 'visit', story: 'story', exhibit: 'exhibit',
      course: 'course', directions: 'directions', sources: 'sources'
    };
    var sections = IDS.map(function (id) { return document.getElementById(id); }).filter(Boolean);
    var lastGroup = null;

    function centerChip(chip) {
      if (!track || !chip) return;
      var max = track.scrollWidth - track.clientWidth;
      if (max <= 1) return;
      var left = chip.offsetLeft - (track.clientWidth - chip.offsetWidth) / 2;
      try {
        track.scrollTo({ left: Math.max(0, Math.min(max, left)), behavior: 'smooth' });
      } catch (e) {
        track.scrollLeft = Math.max(0, Math.min(max, left));
      }
    }

    function setActive(id) {
      var g = GROUP[id] || id;
      navLinks.forEach(function (a) {
        if (a.getAttribute('data-nav') === g) { a.setAttribute('aria-current', 'true'); }
        else { a.removeAttribute('aria-current'); }
      });
      // 하단 탭: 관람 안내(visit) / 오시는 길(directions)
      var tabId = (g === 'directions' || g === 'sources') ? 'directions' : 'visit';
      tabLinks.forEach(function (a) {
        if (a.getAttribute('data-tab') === tabId) { a.setAttribute('aria-current', 'true'); }
        else { a.removeAttribute('aria-current'); }
      });
      // 따라오는 구역 내비
      var activeChip = null;
      chips.forEach(function (a) {
        var on = a.getAttribute('data-sec') === g;
        if (on) { a.setAttribute('aria-current', 'true'); activeChip = a; }
        else { a.removeAttribute('aria-current'); }
      });
      if (g !== lastGroup) {
        lastGroup = g;
        centerChip(activeChip);
      }
    }

    // 고정된 헤더·구역 내비의 높이를 더한 기준선
    function stickLine() {
      var line = 14;
      var nav = document.querySelector('.nav');
      var sn = document.getElementById('secnav');
      if (nav) line += nav.getBoundingClientRect().height;
      if (sn && window.getComputedStyle(sn).display !== 'none') {
        line += sn.getBoundingClientRect().height;
      }
      return line;
    }

    function onScroll() {
      var line = stickLine();
      var current = sections[0];
      for (var i = 0; i < sections.length; i++) {
        if (sections[i].getBoundingClientRect().top <= line) current = sections[i];
      }
      if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 4) {
        current = sections[sections.length - 1];
      }
      if (current) setActive(current.id);
    }

    chips.forEach(function (a) {
      a.addEventListener('click', function () {
        var g = a.getAttribute('data-sec');
        // 주소 해시·부드러운 스크롤은 브라우저 기본 동작을 그대로 쓰고,
        // 누른 순간 표시만 먼저 옮겨 준다.
        setActive(GROUP[g] || g);
      });
    });

    var ticking = false;
    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(function () { onScroll(); ticking = false; });
      }
    }, { passive: true });
    window.addEventListener('resize', onScroll);
    window.addEventListener('hashchange', function () { setTimeout(onScroll, 60); });
    onScroll();
  }

  /* ---------- 3. 모바일 전체화면 메뉴 ---------- */

  function initMenu() {
    var menu = document.getElementById('menu');
    var openBtn = document.getElementById('menuBtn');
    var closeBtn = document.getElementById('menuClose');
    if (!menu || !openBtn) return;

    function open() {
      menu.classList.add('is-open');
      menu.setAttribute('aria-hidden', 'false');
      openBtn.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      if (closeBtn) closeBtn.focus();
    }
    function close() {
      menu.classList.remove('is-open');
      menu.setAttribute('aria-hidden', 'true');
      openBtn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
      openBtn.focus();
    }

    openBtn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);
    Array.prototype.forEach.call(menu.querySelectorAll('.menu-list a'), function (a) {
      a.addEventListener('click', function () {
        document.body.style.overflow = '';
        menu.classList.remove('is-open');
        menu.setAttribute('aria-hidden', 'true');
        openBtn.setAttribute('aria-expanded', 'false');
      });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) close();
    });
  }

  /* ---------- 4. 접근성: 글자 크기 · 고대비 ---------- */

  var FS_KEY = 'mjk-fs';
  var HC_KEY = 'mjk-contrast';

  function initA11y() {
    var fsButtons = Array.prototype.slice.call(document.querySelectorAll('.fs-btn'));
    var hcButtons = Array.prototype.slice.call(document.querySelectorAll('.hc-btn'));

    function applyFs(value) {
      var v = (value === '112' || value === '125') ? value : '100';
      document.documentElement.setAttribute('data-fs', v);
      fsButtons.forEach(function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-fs') === v ? 'true' : 'false');
      });
      try { localStorage.setItem(FS_KEY, v); } catch (e) {}
    }

    function applyHc(on) {
      document.documentElement.classList.toggle('contrast', !!on);
      hcButtons.forEach(function (b) {
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      try { localStorage.setItem(HC_KEY, on ? '1' : '0'); } catch (e) {}
    }

    fsButtons.forEach(function (b) {
      b.addEventListener('click', function () { applyFs(b.getAttribute('data-fs')); });
    });
    hcButtons.forEach(function (b) {
      b.addEventListener('click', function () {
        applyHc(!document.documentElement.classList.contains('contrast'));
      });
    });

    var savedFs = null, savedHc = null;
    try {
      savedFs = localStorage.getItem(FS_KEY);
      savedHc = localStorage.getItem(HC_KEY);
    } catch (e) {}
    applyFs(savedFs || '100');
    applyHc(savedHc === '1');
  }

  /* ---------- 5. 전시 층 탭 ---------- */

  function initTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));
    if (!tabs.length) return;

    function select(tab) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.setAttribute('tabindex', on ? '0' : '-1');
        var panel = document.getElementById(t.getAttribute('aria-controls'));
        if (panel) panel.classList.toggle('is-active', on);
      });
    }

    tabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { select(tab); });
      tab.addEventListener('keydown', function (e) {
        var next = null;
        if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
        if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === 'Home') next = tabs[0];
        if (e.key === 'End') next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); next.focus(); select(next); }
      });
    });
  }

  /* ---------- 5-1. 연표 연도 바로가기 ---------- */

  function initJump() {
    var links = Array.prototype.slice.call(document.querySelectorAll('[data-jump]'));
    if (!links.length) return;

    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function markActive(id) {
      links.forEach(function (a) {
        if (a.getAttribute('data-jump') === id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }

    function go(id) {
      var target = document.getElementById(id);
      if (!target) return;
      target.setAttribute('tabindex', '-1');
      try { target.focus({ preventScroll: true }); } catch (e) { target.focus(); }
      if (target.scrollIntoView) {
        target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      }
      markActive(id);
    }

    links.forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var id = a.getAttribute('data-jump');
        go(id);
        // 주소창에도 남겨 함께 공유·북마크할 수 있게 한다
        if (window.history && history.replaceState) {
          try { history.replaceState(null, '', '#' + id); } catch (err) {}
        }
      });
    });

    // 화면 위쪽 기준선(헤더 아래)을 지난 마지막 연도에 표시
    var items = Array.prototype.slice.call(document.querySelectorAll('.tl[id]'));
    if (!items.length) return;
    var line = 172;
    try {
      var navH = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--nav-h'), 10);
      if (navH > 0) line = navH + 120;
    } catch (e) {}

    function sync() {
      var cur = items[0].id;
      for (var i = 0; i < items.length; i++) {
        if (items[i].getBoundingClientRect().top <= line) cur = items[i].id;
      }
      markActive(cur);
    }

    var ticking = false;
    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(function () { sync(); ticking = false; });
      }
    }, { passive: true });
    window.addEventListener('resize', sync);
    sync();
  }

  /* ---------- 5-2. 사진 크게 보기 (라이트박스) ---------- */

  function initLightbox() {
    var lb = document.getElementById('lightbox');
    if (!lb) return;
    var lbImg = document.getElementById('lbImg');
    var lbTitle = document.getElementById('lbTitle');
    var lbMeta = document.getElementById('lbMeta');
    var lbNote = document.getElementById('lbNote');
    var closeBtn = lb.querySelector('.lb-close');
    var lastFocus = null;
    var isOpen = false;

    function imageOf(trigger) {
      var sel = trigger.getAttribute('data-zoom');
      if (sel) return document.querySelector(sel);
      return trigger.tagName === 'IMG' ? trigger : trigger.querySelector('img');
    }

    function open(trigger) {
      var pic = imageOf(trigger);
      if (!pic) return;
      lbImg.src = pic.currentSrc || pic.src;
      lbImg.alt = pic.alt || '';
      lbTitle.textContent = trigger.getAttribute('data-lb-title') || '';
      lbMeta.textContent = trigger.getAttribute('data-lb-meta') || '';
      var note = trigger.getAttribute('data-lb-note') || '';
      lbNote.textContent = note;
      lbNote.hidden = !note;
      lastFocus = document.activeElement;
      lb.hidden = false;
      document.documentElement.classList.add('lb-open');
      isOpen = true;
      document.body.style.overflow = 'hidden';
      if (closeBtn) closeBtn.focus();
    }

    function close() {
      if (!isOpen) return;
      lb.hidden = true;
      document.documentElement.classList.remove('lb-open');
      document.body.style.overflow = '';
      isOpen = false;
      if (lastFocus && lastFocus.focus) {
        try { lastFocus.focus({ preventScroll: true }); } catch (e) { lastFocus.focus(); }
      }
    }

    lb.addEventListener('click', function (e) {
      if (e.target.closest('[data-lb-close]') || !e.target.closest('.lb-figure')) close();
    });

    document.addEventListener('keydown', function (e) {
      if (isOpen && e.key === 'Escape') close();
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-zoom]'), function (trigger) {
      trigger.addEventListener('click', function (e) {
        // 히어로 전체가 트리거일 때, 그 안의 다른 링크·버튼 클릭은 그대로 둔다
        var inner = e.target.closest ? e.target.closest('a,button') : null;
        if (inner && inner !== trigger) return;
        e.preventDefault();
        open(trigger);
      });
    });
  }

  /* ---------- 6. 스크롤 등장 ---------- */

  function initReveal() {
    var items = Array.prototype.slice.call(document.querySelectorAll('.reveal'));
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('is-in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.05 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 7. 주소 복사 · 맨 위로 ---------- */

  function showToast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('is-shown');
    clearTimeout(showToast._tm);
    showToast._tm = setTimeout(function () { t.classList.remove('is-shown'); }, 2200);
  }

  function initCopy() {
    var btn = document.getElementById('copyAddr');
    if (!btn) return;
    var addr = '전남 신안군 증도면 문준경길 234';

    function done() {
      var before = btn.textContent;
      btn.textContent = '복사됨';
      showToast('주소를 복사했습니다');
      setTimeout(function () { btn.textContent = before; }, 2400);
    }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = addr;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); }
      catch (e) { showToast('주소: ' + addr); }
      document.body.removeChild(ta);
    }

    btn.addEventListener('click', function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).then(done).catch(fallback);
      } else {
        fallback();
      }
    });
  }

  function initTop() {
    var btn = document.getElementById('toTop');
    if (!btn) return;
    window.addEventListener('scroll', function () {
      btn.classList.toggle('is-shown', window.scrollY > 700);
    }, { passive: true });
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- 8. 이미지 로드 실패 대체 ---------- */

  function initImages() {
    var imgs = Array.prototype.slice.call(document.querySelectorAll('.figure img, .hero-img'));
    imgs.forEach(function (img) {
      img.addEventListener('error', function () {
        img.style.visibility = 'hidden';
        var fig = img.closest('.figure');
        if (fig) {
          var cap = fig.querySelector('figcaption');
          if (cap) cap.textContent = '사진을 불러오지 못했습니다. (출처: ' + cap.textContent + ')';
        }
      });
    });
  }

  /* ---------- 9. 서비스 워커 ---------- */

  function initSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* 오프라인 캐시는 없어도 동작 */ });
    });
  }

  /* ---------- 시작 ---------- */
  function init() {
    renderStatus();
    setInterval(renderStatus, 60 * 1000);
    initNav();
    initMenu();
    initA11y();
    initTabs();
    initJump();
    initLightbox();
    initReveal();
    initCopy();
    initTop();
    initImages();
    initSW();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

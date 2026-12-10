/* ============================================================
   문준경 전도사 순교기념관 — 방문자 안내 웹앱  v2.0
   - 오늘의 관람 상태(한 줄 문장)
   - 상단 내비게이션 · 하단 탭 활성 표시
   - 모바일 전체화면 메뉴
   - 접근성 설정(글자 크기 3단 · 고대비) 저장
   - 전시 층 탭, 스크롤 등장, 주소 복사, 맨 위로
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
    var noteEl = document.getElementById('statusNote');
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

    if (noteEl) {
      noteEl.innerHTML = '안내는 ' + (now.getMonth() + 1) + '월 ' + now.getDate() + '일 ' + minuteText(mins) + ' 기준 · ' +
        '휴관일은 주일(일요일)과 신정·설날 당일·추석 당일·성탄절입니다 · ' +
        '방문 전 <a href="tel:061-271-3455">061-271-3455</a>로 확인하시길 권합니다.';
    }

    // 지금 계절의 관람 시간 강조
    var season = hoursOf(now).season;
    var rows = document.querySelectorAll('#hoursBox .hr');
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('is-now', rows[i].getAttribute('data-season') === season);
    }
  }

  /* ---------- 2. 내비게이션 · 하단 탭 활성 표시 ---------- */

  function initNav() {
    var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-link'));
    var tabLinks = Array.prototype.slice.call(document.querySelectorAll('.tabbar a[data-tab]'));
    var ids = ['visit', 'story', 'exhibit', 'course', 'directions'];
    var sections = ids.map(function (id) { return document.getElementById(id); }).filter(Boolean);
    var navMenu = document.querySelector('.nav-menu');

    function setActive(id) {
      navLinks.forEach(function (a) {
        if (a.getAttribute('data-nav') === id) { a.setAttribute('aria-current', 'true'); }
        else { a.removeAttribute('aria-current'); }
      });
      // 하단 탭: 관람 안내(visit) / 오시는 길(directions)
      var tabId = (id === 'directions') ? 'directions' : 'visit';
      tabLinks.forEach(function (a) {
        if (a.getAttribute('data-tab') === tabId) { a.setAttribute('aria-current', 'true'); }
        else { a.removeAttribute('aria-current'); }
      });
      if (navMenu) { /* 데스크톱 메뉴는 밑줄만 바뀐다 */ }
    }

    function onScroll() {
      var y = window.scrollY + 160;
      var current = sections[0];
      for (var i = 0; i < sections.length; i++) {
        if (sections[i].offsetTop <= y) current = sections[i];
      }
      if (window.innerHeight + window.scrollY >= document.body.offsetHeight - 4) {
        current = sections[sections.length - 1];
      }
      if (current) setActive(current.id);
    }

    var ticking = false;
    window.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(function () { onScroll(); ticking = false; });
      }
    }, { passive: true });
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

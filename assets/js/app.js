/* ============================================================
   문준경 전도사 순교기념관 — 방문자 안내 웹앱
   - 오늘의 관람 상태 계산
   - 상단 내비게이션 활성 표시 / 부드러운 이동
   - 스크롤 등장 효과, 주소 복사, 맨 위로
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

  function holidayOf(d) {
    var key = ymd(d);
    if (d.getMonth() === 0 && d.getDate() === 1) return '신정';
    if (d.getMonth() === 11 && d.getDate() === 25) return '성탄절';
    return LUNAR_HOLIDAYS[key] || null;
  }

  function hoursOf(d) {
    var m = d.getMonth() + 1;
    if (m >= 3 && m <= 10) return { season: '하절기', open: 9 * 60 + 30, close: 17 * 60 + 30, text: '09:30 – 17:30' };
    return { season: '동절기', open: 9 * 60 + 30, close: 17 * 60, text: '09:30 – 17:00' };
  }

  function isClosed(d) { return d.getDay() === 0 || !!holidayOf(d); }

  function label(d) {
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + DAY_NAMES[d.getDay()] + ')';
  }

  function nextOpenFrom(d) {
    for (var i = 0; i < 14; i++) {
      var n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
      if (!isClosed(n)) return n;
    }
    return null;
  }

  function minuteText(mins) {
    return pad(Math.floor(mins / 60)) + ':' + pad(mins % 60);
  }

  function renderStatus() {
    var titleEl = document.getElementById('statusTitle');
    var subEl = document.getElementById('statusSub');
    var hoursEl = document.getElementById('statusHours');
    var noteEl = document.getElementById('statusNote');
    var dotEl = document.getElementById('statusDot');
    var labelEl = document.getElementById('statusHoursLabel');
    if (!titleEl) return;

    var now = new Date();
    var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    var mins = now.getHours() * 60 + now.getMinutes();
    var h = hoursOf(today);
    var closed = isClosed(today);
    var next = nextOpenFrom(today);
    var holidayName = holidayOf(today);

    var dotClass = 'status-dot';
    var title, sub;

    if (closed) {
      dotClass += ' closed';
      title = holidayName ? ('오늘은 ' + holidayName + '이라 휴관합니다') : '오늘은 주일이라 휴관합니다';
      if (next) {
        var nh = hoursOf(next);
        sub = '다음 관람은 <strong>' + label(next) + ' ' + minuteText(nh.open) + '</strong>부터입니다.';
      } else {
        sub = '휴관일입니다. 관람 시간은 기념관에 확인해 주세요.';
      }
      if (hoursEl) hoursEl.textContent = next ? (label(next) + ' ' + hoursOf(next).text) : '휴관';
      if (labelEl) labelEl.textContent = '다음 운영';
    } else if (mins < h.open) {
      dotClass += ' wait';
      title = '오늘 ' + minuteText(h.open) + '에 문을 엽니다';
      sub = h.season + ' 운영 · <strong>' + h.text + '</strong> · 입장료와 주차는 무료입니다.';
      if (hoursEl) hoursEl.textContent = h.text;
      if (labelEl) labelEl.textContent = '오늘 운영 시간';
    } else if (mins < h.close) {
      title = '지금 관람할 수 있습니다';
      var left = h.close - mins;
      sub = '<strong>' + minuteText(h.close) + '</strong>에 마감합니다' +
        (left <= 60 ? ' · 약 ' + left + '분 남았습니다.' : ' · 입장료와 주차는 무료입니다.');
      if (hoursEl) hoursEl.textContent = h.text;
      if (labelEl) labelEl.textContent = '오늘 운영 시간';
    } else {
      dotClass += ' wait';
      title = '오늘 관람이 끝났습니다';
      // 오늘은 이미 끝났으므로 내일부터 다음 개관일을 찾는다.
      var n2 = nextOpenFrom(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1));
      if (n2) {
        var h2 = hoursOf(n2);
        sub = '다음 관람은 <strong>' + label(n2) + ' ' + minuteText(h2.open) + '</strong>부터입니다.';
        if (hoursEl) hoursEl.textContent = label(n2) + ' ' + h2.text;
      } else {
        sub = '관람 시간은 기념관에 확인해 주세요.';
      }
      if (labelEl) labelEl.textContent = '다음 운영';
    }

    titleEl.textContent = title;
    subEl.innerHTML = sub;
    dotEl.className = dotClass;

    if (noteEl) {
      noteEl.innerHTML = '휴관일은 주일(일요일)과 신정·설날 당일·추석 당일·성탄절입니다. ' +
        '안내는 ' + (now.getMonth() + 1) + '월 ' + now.getDate() + '일 ' +
        minuteText(mins) + ' 기준이며, 방문 전 <a href="tel:061-271-3455">061-271-3455</a>로 확인하시길 권합니다.';
    }

    // 현재 계절 강조
    var season = (now.getMonth() + 1 >= 3 && now.getMonth() + 1 <= 10) ? 'summer' : 'winter';
    var rows = document.querySelectorAll('#hoursBox .hours-row');
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.toggle('now', rows[i].getAttribute('data-season') === season);
    }
  }

  /* ---------- 2. 상단 내비게이션 ---------- */

  function initNav() {
    var links = Array.prototype.slice.call(document.querySelectorAll('.nav-link'));
    var sections = links.map(function (a) {
      return document.querySelector(a.getAttribute('href'));
    }).filter(Boolean);
    var navScroll = document.querySelector('.nav-scroll');

    function setActive(id) {
      links.forEach(function (a) {
        var on = a.getAttribute('href') === '#' + id;
        if (on) { a.setAttribute('aria-current', 'true'); } else { a.removeAttribute('aria-current'); }
        if (on && navScroll && navScroll.scrollWidth > navScroll.clientWidth) {
          var target = a.offsetLeft - (navScroll.clientWidth - a.offsetWidth) / 2;
          navScroll.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
        }
      });
    }

    function onScroll() {
      var y = window.scrollY + 140;
      var current = null;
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

  /* ---------- 3. 스크롤 등장 ---------- */

  function initReveal() {
    var items = document.querySelectorAll('.reveal');
    if (!('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------- 4. 주소 복사 · 맨 위로 ---------- */

  function showToast(msg) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._tm);
    showToast._tm = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }

  function initCopy() {
    var btn = document.getElementById('copyAddr');
    if (!btn) return;
    var addr = '전남 신안군 증도면 문준경길 234';
    btn.addEventListener('click', function () {
      function done() {
        btn.classList.add('done');
        var span = btn.querySelector('span');
        if (span) span.textContent = '복사됨';
        showToast('주소를 복사했습니다');
        setTimeout(function () {
          btn.classList.remove('done');
          if (span) span.textContent = '주소 복사';
        }, 2400);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(addr).then(done).catch(fallback);
      } else {
        fallback();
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
    });
  }

  function initTop() {
    var btn = document.getElementById('toTop');
    if (!btn) return;
    window.addEventListener('scroll', function () {
      btn.classList.toggle('show', window.scrollY > 700);
    }, { passive: true });
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- 5. 이미지 로드 실패 대체 ---------- */

  function initImages() {
    var imgs = document.querySelectorAll('.photo img, .hero-media img');
    Array.prototype.forEach.call(imgs, function (img) {
      img.addEventListener('error', function () {
        img.style.display = 'none';
        var box = img.closest('.photo') || img.closest('.hero-media');
        if (box) box.classList.add('img-fallback');
      });
    });
  }

  /* ---------- 6. 서비스 워커 ---------- */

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

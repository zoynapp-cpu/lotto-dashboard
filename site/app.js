(() => {
  'use strict';
  const SLIDE_MS = 15000;          // 자동전환 간격
  const REFRESH_MS = 10 * 60000;   // 데이터 다시 읽기
  const RELOAD_MS = 6 * 3600000;   // 페이지 새로고침 (화면 업데이트 반영)
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n = (v) => (v == null ? '-' : Number(v).toLocaleString('ko-KR'));
  const pad2 = (v) => String(v).padStart(2, '0');
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];

  // 1759099758 → "17억 5,909만원" / 55844437 → "5,584만원" / 1266451 → "126만 6,451원"
  function won(v) {
    if (v == null) return '-';
    const eok = Math.floor(v / 1e8), man = Math.floor((v % 1e8) / 1e4), rest = v % 1e4;
    if (eok) return `${n(eok)}억${man ? ' ' + n(man) + '만' : ''}원`;
    if (man >= 1000) return `${n(man)}만원`;
    if (man) return `${n(man)}만${rest ? ' ' + n(rest) : ''}원`;
    return `${n(v)}원`;
  }
  const eokRound = (v) => (v >= 1e8 ? `${n(Math.round(v / 1e8))}억원` : won(v));
  function dateKo(d) {
    if (!d) return '';
    const [y, m, dd] = d.split('-').map(Number);
    const w = DOW[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()];
    return `${m}월 ${dd}일 ${w}요일`;
  }
  const ball = (x) => `<span class="ball c${Math.min(5, Math.ceil(x / 10))}">${x}</span>`;
  const balls = (d, tag) => `${d.numbers.map(ball).join('')}<span class="plus">+</span>${tag ? `<span class="bonus-wrap">${ball(d.bonus)}<span class="bonus-tag">보너스</span></span>` : ball(d.bonus)}`;
  const emptyPanel = (title, msg) => `<div class="ph"><h2>${title}</h2></div><p class="empty">${msg}</p>`;

  // ── 로또 6/45 ──
  function renderLotto(data) {
    const el = $('#p-lotto');
    const d = data?.draws?.[0];
    if (!d) { el.innerHTML = emptyPanel('로또 6/45', '당첨 정보를 불러오지 못했습니다'); return; }
    const r1 = d.ranks[0];
    const ladder = d.ranks.map((r) => `
      <li class="${r.rank === 1 ? 'first' : ''}">
        <span class="rk">${r.rank}등</span><span class="lead"></span>
        <span class="who">${n(r.winners)}명</span>
        <span class="amt">${won(r.amount)}</span>
      </li>`).join('');
    const past = data.draws.slice(1, 6).map((p) => `
      <div class="past-row"><span class="r">${p.round}회</span><span class="balls">${balls(p)}</span></div>`).join('');
    el.innerHTML = `
      <div class="ph"><h2>로또 6/45</h2><span class="ph-meta">매주 토요일 오후 8시 35분 추첨</span></div>
      <div class="stage">
        <div class="round"><span class="round-no">${d.round}</span><span class="round-unit">회</span><span class="round-date">${dateKo(d.date)}</span></div>
        <div class="balls hero-balls">${balls(d, true)}</div>
        <p class="lead-line">1등 <b>${n(r1.winners)}명</b>이 각 <b>${won(r1.amount)}</b> · 이번 회 판매액 ${eokRound(d.sales)}</p>
      </div>
      <div class="side">
        <ol class="ladder">${ladder}</ol>
        <div class="past"><h3>지난 회차</h3>${past}</div>
      </div>`;
  }

  // ── 연금복권 720+ ──
  const SLOT_LABELS = ['십만', '만', '천', '백', '십', '일'];
  function renderPension(data) {
    const el = $('#p-pension');
    const d = data?.draws?.[0];
    if (!d) { el.innerHTML = emptyPanel('연금복권 720+', '당첨 정보를 불러오지 못했습니다'); return; }
    const slots = String(d.number).split('').map((c, i) =>
      `<div class="slot"><span class="slot-l">${SLOT_LABELS[i] || ''}</span><span class="slot-v">${esc(c)}</span></div>`).join('');
    const ladder = d.ranks.map((r) => `
      <li class="${r.rank === 1 ? 'first' : ''}">
        <span class="rk">${esc(r.label)}<small>${esc(r.rule)}</small></span><span class="lead"></span>
        <span class="who">${n(r.winners)}매</span>
        <span class="amt">${r.pay ? esc(r.pay.replace(' × ', '×')) : won(r.amount)}${r.pay && r.rank !== 1 ? `<small>총 ${won(r.amount)}</small>` : ''}</span>
      </li>`).join('');
    el.innerHTML = `
      <div class="ph"><h2>연금복권 720+</h2><span class="ph-meta">매주 목요일 오후 7시 5분 추첨</span></div>
      <div class="stage">
        <div class="round"><span class="round-no">${d.round}</span><span class="round-unit">회</span><span class="round-date">${dateKo(d.date)}</span></div>
        <div class="ticket">
          <div class="slots">
            <div class="slot grp"><span class="slot-l">조</span><span class="slot-v">${esc(d.group)}<small>조</small></span></div>
            ${slots}
          </div>
          ${d.bonus ? `<div class="bonus-line"><span class="bl">보너스 · 각 조</span><span class="bd">${String(d.bonus).split('').map((c) => `<span>${esc(c)}</span>`).join('')}</span></div>` : ''}
        </div>
        <p class="lead-line">1등 <b>월 700만원</b>을 <b>20년</b> 동안 · 1등 ${n(d.ranks[0]?.winners)}매</p>
      </div>
      <div class="side"><ol class="ladder">${ladder}</ol></div>`;
  }

  // ── 스피또 ──
  // 동행복권 데이터의 1등 금액은 낱장 기준이라, 세트 금액이 있는 상품은 여기서 보정
  // (스피또2000 1등: 낱장 10억 / 세트 20억 — 동행복권 상품 소개)
  const SP_PRIZE = { '스피또2000': { main: '최대 20억', sub: '세트 20억 · 낱장 10억' } };
  function meter(rate) {
    const on = Math.round(Math.min(100, Math.max(0, rate)) / 5);
    return `<div class="meter" role="img" aria-label="출고율 ${rate}%">${Array.from({ length: 20 }, (_, i) => `<i class="${i < on ? 'f' : ''}"></i>`).join('')}</div>`;
  }
  function renderSpeetto(list, id, title) {
    const el = $(id);
    const selling = (list || []).filter((x) => x.status === '판매중');
    if (!selling.length) { el.innerHTML = emptyPanel(title, '판매중인 회차 정보가 없습니다'); return; }
    const p = SP_PRIZE[title];
    const prize = p ? `1등 ${p.main}<small>${p.sub}</small>` : `1등 ${esc(selling[0].prize1).replace('원', '')}`;
    const cnt = (r) => (r ? `<span><b>${n(r.left)}</b><small> / ${n(r.total)}매</small></span>` : '<span>-</span>');
    const cards = selling.map((x) => {
      const has1 = x.rank1 && x.rank1.left > 0;
      return `
      <article class="tk ${has1 ? '' : 'sold'}">
        <div class="tk-pic">
          ${x.img ? `<img src="${esc(x.img)}" alt="${title} ${x.round}회 복권">` : '<div class="noimg">이미지 준비 중</div>'}
          ${has1 ? `<span class="stamp">1등<b>${n(x.rank1.left)}</b>장 남음</span>` : '<span class="stamp no">1등<b>소진</b></span>'}
        </div>
        <div class="tk-meta">
          <div class="tk-head"><span class="tk-round">${x.round}<small>회</small></span></div>
          <div class="tk-line"><span class="k">1등 남은 매수</span>${cnt(x.rank1)}</div>
          <div class="tk-line"><span class="k">2등 남은 매수</span>${cnt(x.rank2)}</div>
          <div class="tk-line"><span class="k">출고율</span><span><b>${x.shipRate}</b><small>%</small></span></div>
          ${meter(x.shipRate)}
        </div>
      </article>`;
    }).join('');
    const asOf = selling[0]?.asOf ? `20${selling[0].asOf.replace(/-/g, '.')} 기준` : '';
    el.innerHTML = `
      <div class="ph"><h2>${title}</h2><span class="sp-prize">${prize}</span></div>
      <div class="tickets${selling.length >= 3 ? ' dense' : ''}">${cards}</div>
      <p class="lead-line" style="margin-top:.6em;font-size:.78em">판매중 ${selling.length}개 회차 · ${asOf}</p>`;
  }

  // 판매중 회차가 많아져 넘치면 그 판의 글자·이미지를 단계적으로 줄인다 (모니터 화면 전용)
  function fitPanels() {
    document.querySelectorAll('.panel').forEach((p) => {
      p.style.fontSize = '';
      if (innerWidth <= 900) return;
      let s = 1;
      while (p.scrollHeight > p.clientHeight + 1 && s > 0.6) { s -= 0.04; p.style.fontSize = s + 'em'; }
    });
  }
  addEventListener('resize', () => { clearTimeout(fitPanels.t); fitPanels.t = setTimeout(fitPanels, 200); });
  document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') fitPanels(); }, true);
  document.fonts?.ready.then(fitPanels);

  // ── 데이터 ──
  async function load(name) {
    try {
      const r = await fetch(`data/${name}.json?t=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }
  async function refresh() {
    const [lotto, pension, sp] = await Promise.all([load('lotto'), load('pension'), load('speetto')]);
    renderLotto(lotto);
    renderPension(pension);
    renderSpeetto(sp?.sp1000, '#p-sp1000', '스피또1000');
    renderSpeetto(sp?.sp2000, '#p-sp2000', '스피또2000');
    fitPanels();
    const ts = [lotto, pension, sp].map((x) => x?.updatedAt).filter(Boolean).sort().pop();
    $('#updated').textContent = ts ? `최근 반영 ${new Date(ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '';
  }

  // ── 다음 추첨까지 (한국 시간 기준) ──
  const DRAWS = [
    { name: '로또 추첨까지', dow: 6, h: 20, m: 35 },
    { name: '연금복권 추첨까지', dow: 4, h: 19, m: 5 },
  ];
  const KST = 9 * 3600000;
  function nextDraw({ dow, h, m }, now) {
    const k = new Date(now + KST); // UTC 필드 = 한국 시각
    const t = Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate(), h, m) - KST;
    let add = (dow - k.getUTCDay() + 7) % 7;
    let at = t + add * 86400000;
    if (at + 2 * 3600000 <= now) at += 7 * 86400000; // 추첨 뒤 2시간까지는 "집계 중"
    return at;
  }
  function tickNext() {
    const now = Date.now();
    $('#next').innerHTML = DRAWS.map((d) => {
      const at = nextDraw(d, now);
      const left = at - now;
      if (left <= 0) {
        return `<div class="nx now"><span class="nx-name">${d.name.replace('까지', '')}</span><span class="nx-time">결과 집계 중</span><span class="nx-when">곧 화면에 반영됩니다</span></div>`;
      }
      const days = Math.floor(left / 86400000);
      const hh = Math.floor((left % 86400000) / 3600000), mm = Math.floor((left % 3600000) / 60000), ss = Math.floor((left % 60000) / 1000);
      const when = new Date(at + KST);
      return `<div class="nx"><span class="nx-name">${d.name}</span>
        <span class="nx-time">${days ? `${days}<small>일</small>` : ''}${pad2(hh)}:${pad2(mm)}:${pad2(ss)}</span>
        <span class="nx-when">${when.getUTCMonth() + 1}월 ${when.getUTCDate()}일 ${DOW[when.getUTCDay()]}요일 ${when.getUTCHours() > 12 ? '오후 ' + (when.getUTCHours() - 12) : '오전 ' + when.getUTCHours()}시 ${when.getUTCMinutes() ? when.getUTCMinutes() + '분' : ''}</span></div>`;
    }).join('');
    $('#clock').textContent = new Date().toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long', hour: 'numeric', minute: '2-digit' });
  }

  // ── 화면 방식 A/B ──
  const panels = [...document.querySelectorAll('.panel')];
  let slide = 0, timer = null;
  document.documentElement.style.setProperty('--slide-ms', SLIDE_MS + 'ms');
  function showSlide(i) {
    slide = i % panels.length;
    panels.forEach((p, k) => p.classList.toggle('on', k === slide));
    const bar = $('#progress');
    bar.classList.remove('run'); void bar.offsetWidth; bar.classList.add('run');
  }
  function setMode(m) {
    m = m === 'b' ? 'b' : 'a';
    document.body.dataset.mode = m;
    document.querySelectorAll('[data-set-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setMode === m)));
    try { localStorage.setItem('mode', m); } catch {}
    const u = new URL(location.href); u.searchParams.set('mode', m); history.replaceState(null, '', u);
    clearInterval(timer);
    fitPanels();
    if (m === 'b') { showSlide(Number(new URLSearchParams(location.search).get('slide')) || 0); timer = setInterval(() => showSlide(slide + 1), SLIDE_MS); }
  }
  document.querySelectorAll('[data-set-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.setMode)));
  let saved = null; try { saved = localStorage.getItem('mode'); } catch {}
  setMode(new URLSearchParams(location.search).get('mode') || saved || 'a');

  $('#fs').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
  });

  tickNext(); setInterval(tickNext, 1000);
  refresh();
  setInterval(refresh, REFRESH_MS);
  setTimeout(() => location.reload(), RELOAD_MS);
})();

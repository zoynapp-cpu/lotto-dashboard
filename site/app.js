(() => {
  'use strict';
  const SLIDE_MS = 15000;          // 자동전환 간격
  const REFRESH_MS = 10 * 60000;   // 데이터 다시 읽기
  const RELOAD_MS = 6 * 3600000;   // 페이지 통째로 새로고침 (화면 코드 업데이트 반영)
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n = (v) => (v == null ? '-' : Number(v).toLocaleString('ko-KR'));

  // 1759099758 → "17억 5,909만원", 1266451 → "126만 6,451원", 5000 → "5,000원"
  function won(v) {
    if (v == null) return '-';
    const eok = Math.floor(v / 1e8);
    const man = Math.floor((v % 1e8) / 1e4);
    const rest = v % 1e4;
    if (eok) return `${n(eok)}억${man ? ' ' + n(man) + '만' : ''}원`;
    if (man >= 1000) return `${n(man)}만원`; // 천만원 단위 이상은 만원 아래 생략
    if (man) return `${n(man)}만${rest ? ' ' + n(rest) : ''}원`;
    return `${n(v)}원`;
  }
  const md = (d) => { const [, m, dd] = (d || '').split('-'); return m ? `${+m}월 ${+dd}일` : ''; };
  const ballClass = (x) => 'c' + Math.min(5, Math.ceil(x / 10));
  const ball = (x) => `<span class="ball ${ballClass(x)}">${x}</span>`;

  // ── 로또 ──
  function renderLotto(data) {
    const el = $('#p-lotto');
    const d = data?.draws?.[0];
    if (!d) { el.innerHTML = '<div class="p-head"><h2>로또 6/45</h2></div><div class="empty">데이터를 불러오지 못했습니다</div>'; return; }
    const rows = d.ranks.map((r) => `
      <tr class="${r.rank === 1 ? 'top1' : ''}">
        <td class="rank">${r.rank}등</td>
        <td class="sub">${n(r.winners)}명</td>
        <td class="amt">${won(r.amount)}</td>
      </tr>`).join('');
    const prev = data.draws.slice(1, 4).map((p) => `
      <div class="mini-row"><span class="r">${p.round}회</span>
        <span class="balls">${p.numbers.map(ball).join('')}<span class="plus">+</span>${ball(p.bonus)}</span></div>`).join('');
    el.innerHTML = `
      <div class="p-head"><h2>로또 6/45</h2><span class="round">${d.round}회</span><span class="date">${md(d.date)} 추첨</span></div>
      <div class="balls hero">${d.numbers.map(ball).join('')}<span class="plus">+</span>${ball(d.bonus)}<span class="bonus-lbl">보너스</span></div>
      <div class="tbl-scroll"><table>
        <thead><tr><th>등수</th><th>당첨자</th><th>1인당 당첨금</th></tr></thead>
        <tbody>${rows}</tbody></table></div>
      <div class="mini prev">${prev}</div>`;
  }

  // ── 연금복권 ──
  function renderPension(data) {
    const el = $('#p-pension');
    const d = data?.draws?.[0];
    if (!d) { el.innerHTML = '<div class="p-head"><h2>연금복권 720+</h2></div><div class="empty">데이터를 불러오지 못했습니다</div>'; return; }
    const digits = (s) => String(s).split('').map((c) => `<span class="d">${esc(c)}</span>`).join('');
    const rows = d.ranks.map((r) => `
      <tr class="${r.rank === 1 ? 'top1' : ''}">
        <td class="rank">${esc(r.label)}<span class="note">${esc(r.rule)}</span></td>
        <td class="sub">${n(r.winners)}매</td>
        <td class="amt">${r.pay ? esc(r.pay) : won(r.amount)}${r.pay ? `<span class="note">총 ${won(r.amount)}</span>` : ''}</td>
      </tr>`).join('');
    el.innerHTML = `
      <div class="p-head"><h2>연금복권 720+</h2><span class="round">${d.round}회</span><span class="date">${md(d.date)} 추첨</span></div>
      <div class="p-nums">
        <div class="pnum"><span class="grp">${esc(d.group)}조</span>${digits(d.number)}</div>
        ${d.bonus ? `<div class="pnum bonus"><span class="lbl">보너스 각조</span>${digits(d.bonus)}</div>` : ''}
      </div>
      <div class="tbl-scroll p-tbl"><table>
        <thead><tr><th>등수</th><th>당첨</th><th>당첨금</th></tr></thead>
        <tbody>${rows}</tbody></table></div>`;
  }

  // ── 스피또 ──
  // 동행복권 데이터의 1등 금액(rnk1Atm)은 낱장 기준이라, 세트 구매 금액이 따로 있는 상품은 여기서 보정
  // 출처: 동행복권 상품소개 (스피또2000 1등: 낱장 10억 / 세트 20억)
  const SP_PRIZE = {
    '스피또 2000': { main: '최대 20억원', sub: '세트 20억 · 낱장 10억' },
  };

  function renderSpeetto(list, id, title) {
    const el = $(id);
    const selling = (list || []).filter((x) => x.status === '판매중');
    if (!selling.length) { el.innerHTML = `<div class="p-head"><h2>${title}</h2></div><div class="empty">판매중인 회차 정보가 없습니다</div>`; return; }
    const cnt = (r) => r ? `<b>${n(r.left)}</b><small> / ${n(r.total)}매</small>` : '-';
    const cards = selling.map((x) => {
      const has1 = x.rank1 && x.rank1.left > 0;
      return `
      <article class="sp-card ${has1 ? '' : 'sold'}">
        ${x.img ? `<img class="sp-img" src="${esc(x.img)}" alt="${title} ${x.round}회 복권 이미지" loading="lazy">` : '<div class="sp-img sp-noimg">이미지 없음</div>'}
        <div class="sp-info">
          <div class="sp-title"><span class="sp-round">${x.round}회</span>${has1 ? '<span class="tag yes">✓ 1등 남음</span>' : '<span class="tag no">1등 소진</span>'}</div>
          <div class="ship"><span class="k">출고율</span><span class="bar" role="img" aria-label="출고율 ${x.shipRate}%"><i style="width:${Math.min(100, x.shipRate)}%"></i></span><b>${x.shipRate}%</b></div>
          <div class="sp-left"><span><span class="k">1등 남음</span> ${cnt(x.rank1)}</span><span><span class="k">2등 남음</span> ${cnt(x.rank2)}</span></div>
        </div>
      </article>`;
    }).join('');
    const asOf = selling[0]?.asOf ? `20${selling[0].asOf.replace(/-/g, '.')} 기준` : '';
    el.innerHTML = `
      <div class="p-head"><h2>${title}</h2><span class="round">1등 ${esc(SP_PRIZE[title]?.main || selling[0].prize1)}</span>${SP_PRIZE[title] ? `<span class="prize-sub">${esc(SP_PRIZE[title].sub)}</span>` : ''}<span class="date">${asOf}</span></div>
      <div class="sp-cards">${cards}</div>`;
  }

  // 판매중 회차가 많아져 칸이 넘치면 그 칸 글자·이미지를 단계적으로 줄인다 (모니터 화면 전용)
  function fitPanels() {
    document.querySelectorAll('.panel').forEach((p) => {
      p.style.fontSize = '';
      if (innerWidth <= 900) return;
      let s = 1;
      while (p.scrollHeight > p.clientHeight + 1 && s > 0.6) {
        s -= 0.05;
        p.style.fontSize = s + 'em';
      }
    });
  }
  addEventListener('resize', () => { clearTimeout(fitPanels.t); fitPanels.t = setTimeout(fitPanels, 200); });
  document.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') fitPanels(); }, true);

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
    renderSpeetto(sp?.sp1000, '#p-sp1000', '스피또 1000');
    renderSpeetto(sp?.sp2000, '#p-sp2000', '스피또 2000');
    fitPanels();
    const ts = [lotto, pension, sp].map((x) => x?.updatedAt).filter(Boolean).sort().pop();
    $('#updated').textContent = ts ? `데이터 갱신 ${new Date(ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}` : '';
  }

  // ── 화면 방식 A/B ──
  const panels = [...document.querySelectorAll('.panel')];
  let slide = 0, timer = null;
  function showSlide(i) {
    slide = i % panels.length;
    panels.forEach((p, k) => p.classList.toggle('on', k === slide));
    $('#dots').innerHTML = panels.map((_, k) => `<i class="${k === slide ? 'on' : ''}"></i>`).join('');
  }
  function setMode(m) {
    m = m === 'b' ? 'b' : 'a';
    document.body.dataset.mode = m;
    document.querySelectorAll('[data-set-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.setMode === m)));
    try { localStorage.setItem('mode', m); } catch {}
    const u = new URL(location.href); u.searchParams.set('mode', m); history.replaceState(null, '', u);
    clearInterval(timer);
    fitPanels();
    if (m === 'b') { showSlide(0); timer = setInterval(() => showSlide(slide + 1), SLIDE_MS); }
  }
  document.querySelectorAll('[data-set-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.setMode)));
  let saved = null; try { saved = localStorage.getItem('mode'); } catch {}
  setMode(new URLSearchParams(location.search).get('mode') || saved || 'a');

  $('#fs').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.();
  });

  // ── 시계 ──
  const tick = () => {
    $('#clock').textContent = new Date().toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit' });
  };
  tick(); setInterval(tick, 15000);

  refresh();
  setInterval(refresh, REFRESH_MS);
  setTimeout(() => location.reload(), RELOAD_MS);
})();

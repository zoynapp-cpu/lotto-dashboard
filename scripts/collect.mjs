// 동행복권 데이터 수집기 (Node 18+, 외부 의존성 없음)
// 실행: node scripts/collect.mjs  → site/data/*.json 갱신
import { readFile, writeFile, mkdir, stat, readdir, unlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = 'https://www.dhlottery.co.kr';
const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'data');
const KEEP_LOTTO = 200; // 보관할 최대 회차 수
const KEEP_PENSION = 200;

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'X-Requested-With': 'XMLHttpRequest',
  Accept: 'application/json, text/javascript, */*; q=0.01',
  'Accept-Language': 'ko-KR,ko;q=0.9',
};

async function get(path, { json = true, referer = BASE + '/' } = {}) {
  let lastErr;
  const waits = [3000, 10000, 25000, 45000]; // 일시적 접속 끊김 대비: 점점 길게 기다렸다 재시도
  for (let i = 0; i <= waits.length; i++) {
    try {
      const res = await fetch(BASE + path, { headers: { ...HEADERS, Referer: referer }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${path}`);
      if (res.url.includes('errorPage')) throw new Error(`errorPage 리다이렉트: ${path}`);
      const text = await res.text();
      if (!json) return text;
      const body = JSON.parse(text);
      if (body.resultCode && body.resultCode.startsWith('fail')) throw new Error(`API 실패 ${path}: ${body.resultCode}`);
      return body.data;
    } catch (e) {
      lastErr = e;
      const why = e.cause?.code || e.cause?.message || e.name;
      console.error(`  재시도 ${i + 1}: ${e.message}${why ? ` (${why})` : ''} ${path}`);
      if (i < waits.length) await new Promise((r) => setTimeout(r, waits[i]));
    }
  }
  throw lastErr;
}

async function readJson(name, fallback) {
  try { return JSON.parse(await readFile(join(DATA_DIR, name), 'utf8')); } catch { return fallback; }
}

// 데이터 내용이 바뀐 경우에만 파일을 다시 쓴다 (updatedAt만 바뀌는 불필요한 커밋 방지)
async function writeIfChanged(name, payload) {
  const prev = await readJson(name, null);
  const strip = (o) => JSON.stringify({ ...o, updatedAt: undefined });
  if (prev && strip(prev) === strip(payload)) {
    console.log(`  ${name}: 변경 없음`);
    return false;
  }
  await writeFile(join(DATA_DIR, name), JSON.stringify(payload, null, 1) + '\n');
  console.log(`  ${name}: 저장`);
  return true;
}

const ymd = (s) => (s && s.length === 8 ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : s);

// ───────── 로또 6/45 ─────────
function mapLotto(x) {
  return {
    round: x.ltEpsd,
    date: ymd(x.ltRflYmd),
    numbers: [x.tm1WnNo, x.tm2WnNo, x.tm3WnNo, x.tm4WnNo, x.tm5WnNo, x.tm6WnNo],
    bonus: x.bnsWnNo,
    ranks: [1, 2, 3, 4, 5].map((r) => ({
      rank: r,
      winners: x[`rnk${r}WnNope`],
      amount: x[`rnk${r}WnAmt`],
      total: x[`rnk${r}SumWnAmt`],
    })),
    sales: x.rlvtEpsdSumNtslAmt,
  };
}

async function collectLotto() {
  const html = await get('/lt645/result', { json: false });
  const latest = Number((html.match(/id="opt_val"\s+value="(\d+)"/) || [])[1]);
  if (!latest) throw new Error('로또 최신 회차를 찾지 못함');

  const prev = await readJson('lotto.json', { draws: [] });
  const byRound = new Map(prev.draws.map((d) => [d.round, d]));

  // 최신 회차 기준으로 앞뒤 목록을 받아온다. 처음 실행 시에는 몇 번 더 과거로 내려간다.
  const ref = BASE + '/lt645/result';
  let data = await get(`/lt645/selectPstLt645InfoNew.do?srchDir=center&srchLtEpsd=${latest}`, { referer: ref });
  for (const x of data.list || []) byRound.set(x.ltEpsd, mapLotto(x));
  let pages = prev.draws.length ? 0 : 4;
  while (pages-- > 0) {
    const oldest = Math.min(...byRound.keys());
    data = await get(`/lt645/selectPstLt645InfoNew.do?srchDir=older&srchCursorLtEpsd=${oldest}`, { referer: ref });
    if (!data.list?.length) break;
    for (const x of data.list) byRound.set(x.ltEpsd, mapLotto(x));
  }
  if (!byRound.has(latest)) throw new Error(`로또 ${latest}회 데이터 없음`);

  const draws = [...byRound.values()].sort((a, b) => b.round - a.round).slice(0, KEEP_LOTTO);
  return writeIfChanged('lotto.json', { updatedAt: new Date().toISOString(), draws });
}

// ───────── 연금복권 720+ ─────────
// wnSqNo: 1~7 = 1~7등, 21 = 보너스
const PENSION_RANK = {
  1: { label: '1등', rule: '조 + 6자리', pay: '월 700만원 × 20년' },
  2: { label: '2등', rule: '6자리 (조 불일치)', pay: '월 100만원 × 10년' },
  3: { label: '3등', rule: '끝 5자리' },
  4: { label: '4등', rule: '끝 4자리' },
  5: { label: '5등', rule: '끝 3자리' },
  6: { label: '6등', rule: '끝 2자리' },
  7: { label: '7등', rule: '끝 1자리' },
  21: { label: '보너스', rule: '보너스 6자리', pay: '월 100만원 × 10년' },
};

async function collectPension() {
  const html = await get('/pt720/result', { json: false });
  const latest = Number((html.match(/id="opt_val"\s+value="(\d+)"/) || [])[1]);
  if (!latest) throw new Error('연금복권 최신 회차를 찾지 못함');
  const ref = BASE + '/pt720/result';
  const data = await get(`/pt720/selectPstPt720Info.do?srchPsltEpsd=${latest}`, { referer: ref });

  const prev = await readJson('pension.json', { draws: [] });
  const byRound = new Map(prev.draws.map((d) => [d.round, d]));
  const grouped = new Map();
  for (const x of data.result || []) {
    if (!grouped.has(x.psltEpsd)) grouped.set(x.psltEpsd, []);
    grouped.get(x.psltEpsd).push(x);
  }
  for (const [round, rows] of grouped) {
    const first = rows.find((r) => r.wnSqNo === 1);
    const bonus = rows.find((r) => r.wnSqNo === 21);
    if (!first) continue;
    byRound.set(round, {
      round,
      date: ymd(first.psltRflYmd),
      group: first.wnBndNo,
      number: first.wnRnkVl,
      bonus: bonus?.wnRnkVl ?? null,
      ranks: rows
        .sort((a, b) => a.psltSn - b.psltSn)
        .map((r) => ({
          rank: r.wnSqNo,
          ...PENSION_RANK[r.wnSqNo],
          amount: r.wnAmt,
          winners: r.wnTotalCnt,
        })),
    });
  }
  if (!byRound.has(latest)) throw new Error(`연금복권 ${latest}회 데이터 없음`);
  const draws = [...byRound.values()].sort((a, b) => b.round - a.round).slice(0, KEEP_PENSION);
  return writeIfChanged('pension.json', { updatedAt: new Date().toISOString(), draws });
}

// ───────── 스피또 1000 / 2000 ─────────
const parseRt = (s) => {
  const m = String(s || '').match(/([\d,]+)\s*매\s*\/\s*([\d,]+)\s*매/);
  return m ? { left: Number(m[1].replace(/,/g, '')), total: Number(m[2].replace(/,/g, '')) } : null;
};

async function collectSpeetto() {
  const ref = BASE + '/st/pblcnDsctn';
  const out = {};
  for (const type of ['SP1000', 'SP2000']) {
    const data = await get(
      `/st/selectPblcnDsctn.do?gdsType=${type}&gdsPrice=&gdsStatus=&pageNum=1&recordCountPerPage=100`,
      { referer: ref }
    );
    out[type] = (data.list || [])
      .filter((x) => x.stGmTypeCd === type)
      .map((x) => ({
        round: x.stEpsd,
        status: x.ntslStatus,
        shipRate: x.stSpmtRt,
        price: x.stNtslAmt,
        prize1: x.rnk1Atm,
        rank1: parseRt(x.stRnk1Rt),
        rank2: parseRt(x.stRnk2Rt),
        salesEnd: x.stNtslEndDt,
        claimEnd: x.stGiveEndDt,
        asOf: x.dataChgDt,
        srcImg: x.stMainImgStrgPathNm || null,
      }))
      .sort((a, b) => b.round - a.round);
    if (!out[type].length) throw new Error(`${type} 데이터 없음`);
  }

  // 판매중 회차의 실물 복권 이미지를 내려받아 사이트에 함께 올린다 (원본 사이트 핫링크 차단 대비)
  const IMG_DIR = join(DATA_DIR, '..', 'img', 'speetto');
  await mkdir(IMG_DIR, { recursive: true });
  const keep = new Set();
  for (const [type, list] of Object.entries(out)) {
    for (const x of list) {
      const src = x.srcImg;
      delete x.srcImg;
      if (x.status !== '판매중' || !src) continue;
      const ext = (src.match(/\.(png|jpe?g|gif|webp)$/i) || ['', 'png'])[1].toLowerCase();
      const name = `${type}_${x.round}.${ext}`;
      const file = join(IMG_DIR, name);
      keep.add(name);
      try {
        await stat(file);
      } catch {
        try {
          const res = await fetch(`${BASE}/winImages${src}`, { headers: { 'User-Agent': HEADERS['User-Agent'], Referer: BASE + '/' } });
          const type_ = res.headers.get('content-type') || '';
          if (!res.ok || !type_.startsWith('image/')) throw new Error(`HTTP ${res.status} ${type_}`);
          await writeFile(file, Buffer.from(await res.arrayBuffer()));
          console.log(`  이미지 저장: ${name}`);
        } catch (e) {
          console.error(`  이미지 실패(${name}): ${e.message}`);
          keep.delete(name);
          continue;
        }
      }
      x.img = `img/speetto/${name}`;
    }
  }
  // 판매가 끝난 회차 이미지는 정리
  for (const f of await readdir(IMG_DIR)) if (!keep.has(f)) await unlink(join(IMG_DIR, f));
  return writeIfChanged('speetto.json', { updatedAt: new Date().toISOString(), sp1000: out.SP1000, sp2000: out.SP2000 });
}

// ───────── 실행 ─────────
await mkdir(DATA_DIR, { recursive: true });
let failed = 0;
for (const [name, fn] of [['로또', collectLotto], ['연금복권', collectPension], ['스피또', collectSpeetto]]) {
  try {
    console.log(`[${name}]`);
    await fn();
  } catch (e) {
    failed++;
    console.error(`  실패: ${e.message}`);
  }
}
if (failed) process.exit(1); // 하나라도 실패하면 Actions에서 실패로 표시 (성공한 데이터는 그대로 저장됨)

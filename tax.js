// 세금상담 탭 — 상담용 근사 계산 (내부 참고용). 키 없음.
// index.html 의 공통 함수(lookup, getJson, dataKey, esc, arr, enc, normDong)를 같이 쓴다.
(function () {
'use strict';

// ================= 규정 — 세율표는 taxrules.js (시행일별) =================
const RU = window.GS_TAX_RULES;
if (!RU) throw new Error('taxrules.js(세율표)를 불러오지 못했습니다');
// 시행일 목록에서 그 날짜에 적용되는 항목 (없으면 첫 항목)
const at = (list, date) => { const d = date || today(); let hit = list[0]; for (const x of list) if ((x.시행 || '0000') <= d) hit = x; return hit; };
const RULE_DATE = RU.확인일.replace(/-/g, '.');
const RULE_NOTES = RU.요약;
const SEOUL_GU = RU.조정지역.서울;
const SEOUL_CORE = RU.조정지역.서울핵심;
const GG_ADJ = RU.조정지역.경기;

// ================= 숫자·날짜 =================
// "20억", "20억 5천", "20.5억", "3,000만", "5000"(만원 단위) 모두 받는다
function M(s) {
  if (typeof s === 'number') return s;
  s = String(s || '').replace(/[,\s원]/g, '');
  if (!s) return 0;
  let tot = 0;
  const i = s.indexOf('억');
  if (i >= 0) { tot += (parseFloat(s.slice(0, i)) || 0) * 1e8; s = s.slice(i + 1); }
  if (s) {
    const n = parseFloat(s) || 0;
    if (/천만$/.test(s) || /천$/.test(s)) tot += n * 1e7;
    else if (/백만$/.test(s)) tot += n * 1e6;
    else tot += n * 1e4;
  }
  return Math.round(tot);
}
function W(n) { // 억/만 표기
  n = Math.round(n || 0);
  const neg = n < 0; n = Math.abs(n);
  let t;
  if (n >= 1e8) {
    const e = Math.floor(n / 1e8), m = Math.round((n % 1e8) / 1e4);
    t = `${e}억` + (m ? ` ${m.toLocaleString('ko-KR')}만` : '');
  } else if (n >= 1e4) t = `${Math.round(n / 1e4).toLocaleString('ko-KR')}만`;
  else t = `${n.toLocaleString('ko-KR')}`;
  return (neg ? '-' : '') + t + '원';
}
const WON = n => Math.round(n || 0).toLocaleString('ko-KR') + '원';
const P = r => `${Math.round(r * 10000) / 100}%`;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function addYears(d, n) { if (!d) return ''; const a = new Date(d); a.setFullYear(a.getFullYear() + n); return a.toISOString().slice(0, 10); }
function addMonths(d, n) { if (!d) return ''; const a = new Date(d); a.setMonth(a.getMonth() + n); return a.toISOString().slice(0, 10); }
function fullYears(a, b) {
  if (!a || !b) return 0;
  const A = new Date(a), B = new Date(b);
  let n = B.getFullYear() - A.getFullYear();
  const an = new Date(A); an.setFullYear(A.getFullYear() + n);
  if (an > B) n--;
  return Math.max(0, n);
}
const yearOf = d => +String(d || today()).slice(0, 4);
const dot = d => d ? d.replace(/-/g, '.') : '';

// ================= 조정대상지역 =================
function guOf(addr) {
  addr = String(addr || '');
  const g = SEOUL_GU.find(x => addr.includes(x + (x.endsWith('구') ? '' : '구')) || addr.includes(x));
  return g || '';
}
function adjAuto(addr, date) {
  date = date || today();
  addr = String(addr || '');
  const isSeoul = /서울/.test(addr) || SEOUL_GU.some(x => addr.includes(x + '구'));
  if (isSeoul) {
    const g = guOf(addr);
    const A = RU.조정지역;
    if (SEOUL_CORE.includes(g) && date >= A.서울핵심시작) return true;
    return A.서울전역기간.some(([s, e]) => date >= s && (!e || date <= e));
  }
  if (GG_ADJ.some(x => addr.includes(x)) && date >= RU.조정지역.경기시작) return true;
  return false;
}
const hAddr = h => [h.addr, h.fullAddr].filter(Boolean).join(' '); // 불러오기로 얻은 시·구 포함 주소도 함께
const adjNow = (h, date) => h.adjNow === 'y' ? true : h.adjNow === 'n' ? false : adjAuto(hAddr(h), date);
const adjAcq = h => h.adjAcq === 'y' ? true : h.adjAcq === 'n' ? false : adjAuto(hAddr(h), h.acqDate);

// ================= 세율표 =================
const PIT = date => at(RU.소득세율, date).표;
const GIFT = date => at(RU.증여세율, date).표;
const prog = (base, tbl) => { if (base <= 0) return 0; const b = tbl.find(t => base <= t[0]); return base * b[1] - b[2]; };
const topRate = (base, tbl) => base <= 0 ? 0 : tbl.find(t => base <= t[0])[1];

// ================= 취득세 =================
// houses: 취득 후 세대 주택 수(이번 주택 포함)
function acqTax({ price, area, offi, houses, adj, tempTwo, firstHome, gift, giftHeavyOk, pub, acqDate }) {
  const notes = [];
  let r, edu, rural;
  const big = (area || 0) > 85;
  if (offi) {
    r = .04; edu = .004; rural = .002;
    notes.push('오피스텔 취득세 4% + 농특세 0.2% + 지방교육세 0.4% = 4.6% (면적·주택 수 무관)');
  } else if (gift) {
    const GH = RU.취득세.증여중과;
    const heavy = adj && (pub || 0) >= GH.공시가기준 && !giftHeavyOk;
    if (heavy) { r = GH.세율; edu = .004; rural = big ? .01 : 0; notes.push('조정지역·공시가격 3억 이상 주택 증여 → 12% 중과 (지방세법 13조의2)'); }
    else { r = .035; edu = .003; rural = big ? .002 : 0; notes.push(giftHeavyOk && adj && pub >= 3e8 ? '1세대1주택자가 배우자·직계비속에게 증여 → 중과 제외 3.5%' : '증여 취득세 3.5%'); }
    notes.push('증여 취득세 과세표준은 시가인정액(매매사례가액 등)');
  } else {
    let n = houses || 1;
    if (tempTwo && n === 2) { n = 1; notes.push('일시적 2주택(종전 주택 처분 예정) → 1주택 세율 적용'); }
    let heavy = 0;
    const HV = RU.취득세.중과;
    if (adj && n === 2) heavy = HV.조정2주택; else if (adj && n >= 3) heavy = HV.조정3주택;
    else if (!adj && n === 3) heavy = HV.비조정3주택; else if (!adj && n >= 4) heavy = HV.비조정4주택;
    if (heavy) {
      r = heavy; edu = .004; rural = big ? (heavy < .1 ? .006 : .01) : 0;
      notes.push(`${adj ? '조정지역' : '비조정지역'} ${n}주택 취득 → ${Math.round(heavy * 100)}% 중과`);
    } else {
      if (price <= 6e8) r = .01;
      else if (price <= 9e8) r = Math.round((price / 1e8 * 2 / 3 - 3) * 100) / 10000;
      else r = .03;
      edu = r / 10; rural = big ? .002 : 0;
      notes.push(`1주택 세율 ${P(r)} (6억 이하 1%, 6~9억 구간별, 9억 초과 3%)`);
    }
    if (!big) notes.push('전용 85㎡ 이하 → 농어촌특별세 비과세');
  }
  const acq = price * r;
  let relief = 0;
  const FH = at(RU.취득세.생애최초, acqDate);
  const fhOn = !FH.종료 || (acqDate || today()) <= FH.종료;
  if (!offi && !gift && firstHome && fhOn && price <= FH.가격한도 && (houses || 1) === 1) {
    relief = Math.min(acq, FH.감면한도);
    notes.push(`생애최초 취득세 감면 최대 ${W(FH.감면한도).replace('원', '')}원 (${W(FH.가격한도).replace('원', '')} 이하${FH.종료 ? `, ${FH.종료.slice(0, 4)}년까지` : ''}). 2027년 개편안(청년 300만, 주거용 오피스텔 포함)은 확정 여부 확인`);
  } else if (firstHome && !fhOn) notes.push(`생애최초 감면 기한(${FH.종료}) 지남 — 연장 여부 확인`);
  else if (firstHome && price > FH.가격한도) notes.push(`생애최초 감면은 ${W(FH.가격한도).replace('원', '')} 초과 주택에 적용 안 됨`);
  const res = { r, acq: acq - relief, edu: price * edu, rural: price * rural, relief, notes };
  res.total = res.acq + res.edu + res.rural;
  return res;
}

// ================= 중개보수 (서울, 상한) =================
function brokerFee(price, kind = 'apt', area = 0) {
  if (kind === 'offi') return { fee: price * (area <= 85 ? .005 : .009), rate: area <= 85 ? .005 : .009, note: area <= 85 ? '주거용 오피스텔(85㎡ 이하) 매매 0.5% 상한' : '오피스텔(85㎡ 초과) 0.9% 이내 협의' };
  const T = RU.중개보수;
  const t = T.find(x => price < x[0]);
  const fee = t[2] ? Math.min(price * t[1], t[2]) : price * t[1];
  return { fee, rate: t[1], note: `매매 ${P(t[1])} 상한 (서울시 조례, 협의 가능)` };
}

// ================= 등기 부대비용 (추정) =================
function regFees(price, pub, bondDisc, legal) {
  pub = pub || price * .7;
  const bondRate = pub >= 6e8 ? .031 : pub >= 2.6e8 ? .023 : pub >= 1.6e8 ? .021 : .019;
  const bond = pub * bondRate * bondDisc;
  const stamp = price > 10e8 ? 35e4 : price > 1e8 ? 15e4 : 0;
  const fee = 15000;
  return { bond, stamp, fee, legal, total: bond + stamp + fee + legal, bondRate };
}

// ================= 양도소득세 (건별) =================
function checkTemp(old, nw, saleDate) {
  if (!old.acqDate || !nw.acqDate) return null;
  if (nw.acqDate < addYears(old.acqDate, 1)) return null; // 종전 취득 1년 이후 신규 취득
  const TT = RU.일시적2주택;
  const two = nw.type === 'apt' && adjNow(old, saleDate) && adjAcq(nw) && nw.acqDate >= TT.단축_신규취득일 && saleDate >= TT.단축_양도일;
  const win = two ? TT.단축년 : TT.기본년;
  const dead = addYears(nw.acqDate, win);
  return saleDate <= dead ? { win, dead } : { win, dead, late: true };
}
function surcharge(n, saleDate) {
  const t = at(RU.중과가산, saleDate);
  return n >= 3 ? t.삼주택 : t.이주택;
}
const eok = n => W(n).replace(/원$/, '');
function ltdOne(holdY, resY, saleDate) { // 1세대1주택 표2 (양도일 기준 규정)
  const L = at(RU.일주택장특, saleDate);
  const h = L.보유율 && holdY >= 3 ? Math.min(L.보유한도, L.보유율 * holdY) : 0;
  const r = resY >= 2 ? Math.min(L.거주한도, L.거주율 * resY) : 0;
  const rate = Math.min(L.합계한도, h + r), cap = L.공제한도 || Infinity;
  const pre = L.이름 ? `${L.이름}: ` : '';
  const txt = L.보유율
    ? `${pre}보유 ${holdY}년 ${P(h)} + 거주 ${resY}년 ${P(r)}${L.공제한도 ? ` (공제액 한도 ${eok(L.공제한도)})` : ''}`
    : `${pre}거주 ${resY}년 × ${P(L.거주율)} = ${P(r)} (보유 공제 폐지${L.공제한도 ? `, 한도 ${eok(L.공제한도)}` : ''})`;
  return { rate, cap, txt };
}
const ltdGen = holdY => { const G = RU.일반장특; return holdY >= G.시작년 ? Math.min(G.한도, G.시작율 + G.연율 * (holdY - G.시작년)) : 0; };

function cgt(h, held, saleDate, salePrice) {
  const R = { h, saleDate, sale: salePrice, notes: [], warn: [] };
  const acq = M(h.acqPrice), cost = M(h.cost);
  const holdY = fullYears(h.acqDate, saleDate);
  const resY = Math.min(+h.resYears || 0, holdY + 1);
  R.holdY = holdY; R.resY = resY; R.acq = acq; R.cost = cost;
  R.gain = Math.max(0, salePrice - acq - cost);
  R.loss = salePrice - acq - cost < 0;
  const counted = held.filter(x => x.type !== 'offiBiz');
  const n = h.type === 'offiBiz' ? counted.length : counted.length;
  R.n = n;
  R.ratio = 1; R.ltdRate = 0; R.kind = 'basic'; R.sur = 0; R.exempt = false;
  if (!h.acqDate) R.warn.push(`${h.name || '주택'}: 취득일을 넣어야 정확합니다`);

  if (h.type === 'right') {
    R.kind = holdY < 1 ? 'r70' : 'r60';
    R.notes.push(`분양권 양도: ${holdY < 1 ? '1년 미만 70%' : '1년 이상 60%'} 단일세율, 장기보유특별공제 없음`);
  } else if (h.type === 'offiBiz') {
    R.ltdRate = ltdGen(holdY);
    R.kind = holdY < 1 ? 's50' : holdY < 2 ? 's40' : 'basic';
    R.notes.push('업무용 오피스텔(주택 아님): 일반 건물 세율, 장기보유특별공제 표1');
  } else {
    const others = counted.filter(x => x !== h);
    let temp = null;
    if (n === 2) {
      temp = checkTemp(h, others[0], saleDate);
      if (temp && temp.late) { R.warn.push(`일시적 2주택 처분기한(${dot(temp.dead)}, ${temp.win}년) 지남 → 2주택 과세`); temp = null; }
    }
    const oneCand = n === 1 || !!temp;
    const needRes = adjAcq(h) && (h.acqDate || '') >= RU.거주요건시작;
    const HI = at(RU.고가주택, saleDate).금액;
    const meets = holdY >= 2 && (!needRes || resY >= 2);
    if (oneCand && meets) {
      R.exempt = true;
      R.notes.push(n === 1 ? '1세대1주택 비과세 요건 충족 (보유 2년' + (needRes ? ', 거주 2년' : '') + ')' : `일시적 2주택 비과세 (신규 취득 후 ${temp.win}년 내 매도, 기한 ${dot(temp.dead)})`);
      if (salePrice <= HI) { R.ratio = 0; R.notes.push(`양도가 ${eok(HI)} 이하 → 전액 비과세`); }
      else {
        R.ratio = (salePrice - HI) / salePrice;
        R.notes.push(`고가주택: ${eok(HI)} 초과분만 과세 (과세비율 ${P(R.ratio)})`);
        if (resY >= 2) { const l = ltdOne(holdY, resY, saleDate); R.ltdRate = l.rate; R.ltdCap = l.cap; R.notes.push('장기보유특별공제(1주택 표2) ' + l.txt); }
        else { R.ltdRate = ltdGen(holdY); R.notes.push(`거주 2년 미만 → 장기보유특별공제 표1 ${P(R.ltdRate)}`); }
      }
    } else {
      if (oneCand && !meets) R.warn.push(`${h.name || '주택'}: 비과세 요건 미충족 (보유 ${holdY}년${needRes ? `, 거주 ${resY}년 / 취득 당시 조정지역이라 거주 2년 필요` : ''})`);
      const heavy = !oneCand && n >= 2 && adjNow(h, saleDate) && surcharge(n, saleDate) > 0;
      if (heavy) {
        R.sur = surcharge(n, saleDate);
        R.notes.push(`조정지역 ${n >= 3 ? '3주택 이상' : '2주택'} 중과: 기본세율 + ${Math.round(R.sur * 100)}%p (${yearOf(saleDate)}년 양도분), 장기보유특별공제 배제`);
        R.warn.push('중과 배제 특례(2026.5.9 이전 계약분, 장기임대·감면주택, 지방 저가주택 등) 해당 여부 확인');
      } else {
        R.ltdRate = ltdGen(holdY);
        if (n >= 2 && !adjNow(h, saleDate)) R.notes.push('비조정지역 주택 → 중과 없음');
        R.notes.push(`장기보유특별공제 표1: 보유 ${holdY}년 ${P(R.ltdRate)}`);
      }
      R.kind = holdY < 1 ? 's70' : holdY < 2 ? 's60' : 'basic';
    }
  }
  R.taxGain = R.gain * R.ratio;
  R.ltd = Math.min(R.taxGain * R.ltdRate, R.ltdCap || Infinity);
  R.income = Math.max(0, R.taxGain - R.ltd);
  return R;
}
function itemTax(base, R) {
  const basic = prog(base, PIT(R.saleDate)) + base * R.sur;
  switch (R.kind) {
    case 'r70': return base * .7;
    case 'r60': return base * .6;
    case 's70': return Math.max(base * .7, basic);
    case 's60': return Math.max(base * .6, basic);
    case 's50': return Math.max(base * .5, basic);
    case 's40': return Math.max(base * .4, basic);
    default: return basic;
  }
}
const kindTxt = R => ({ r70: '70%', r60: '60%', s70: '70% (1년 미만)', s60: '60% (2년 미만)', s50: '50%', s40: '40%' }[R.kind] || `기본세율 6~45%${R.sur ? ` + ${Math.round(R.sur * 100)}%p` : ''}`);
// 같은 해 양도분 합산 (기본공제 250만 1회, 비교과세)
function settleYear(items) {
  let ded = RU.양도기본공제;
  items.forEach(R => { const d = Math.min(ded, R.income); R.ded = d; ded -= d; R.base = R.income - d; R.tax0 = itemTax(R.base, R); });
  const A = items.reduce((s, R) => s + R.tax0, 0);
  const totBase = items.reduce((s, R) => s + R.base, 0);
  const B = prog(totBase, PIT(items[0] && items[0].saleDate));
  const allBasic = items.every(R => R.kind === 'basic' && !R.sur);
  const tax = allBasic ? B : Math.max(A, B);
  items.forEach(R => { R.tax = A > 0 ? tax * (R.tax0 / A) : (items.length ? tax / items.length : 0); R.local = R.tax * RU.지방소득세율; R.total = R.tax + R.local; });
  return { tax, merged: items.length > 1 && tax > A + 1 };
}
function runSales(houses, plan) { // plan: [{h, date, price}]
  const sold = new Set();
  const out = [];
  for (const p of plan) {
    const held = houses.filter(x => !sold.has(x) && (!x.acqDate || x.acqDate <= p.date));
    out.push(cgt(p.h, held, p.date, p.price));
    sold.add(p.h);
  }
  const byY = {};
  out.forEach(R => { (byY[yearOf(R.saleDate)] = byY[yearOf(R.saleDate)] || []).push(R); });
  const mergedYears = [];
  Object.entries(byY).forEach(([y, list]) => { if (settleYear(list).merged) mergedYears.push(y); });
  return { items: out, total: out.reduce((s, R) => s + R.total, 0), mergedYears };
}

// ================= 증여세 =================
function giftTax({ value, debt = 0, rel, marriage, prior = 0, date }) {
  const GD = at(RU.증여공제, date), GT = GIFT(date);
  let ded = GD[rel] || GD.adult;
  if (marriage && ['adult', 'gAdult'].includes(rel)) ded += GD.혼인출산;
  const gv = Math.max(0, value - debt);
  const base = Math.max(0, gv + prior - ded);
  let tax = prog(base, GT);
  let skip = 0;
  if (rel === 'gAdult' || rel === 'gMinor') skip = (rel === 'gMinor' && gv > 20e8) ? .4 : .3;
  tax *= 1 + skip;
  const priorTax = prior > 0 ? prog(Math.max(0, prior - ded), GT) * (1 + skip) : 0;
  const net = Math.max(0, tax - priorTax);
  const credit = net * .03;
  return { gv, ded, base, tax, priorTax, skip, credit, pay: net - credit, top: topRate(base, GT) };
}

// ================= 대출 =================
function loanCalc({ price, homesBefore, firstTime, regulated, offi, income, otherAnnual, rate, years, ltvOverride }) {
  const notes = [];
  let ltv;
  if (offi) { ltv = ltvOverride != null ? ltvOverride : .7; notes.push('오피스텔은 비주택 담보대출 — LTV·한도는 은행 확인 필요'); }
  else if (!regulated) { ltv = homesBefore === 0 ? (firstTime ? .8 : .7) : .6; notes.push('비규제지역 LTV (은행별 상이)'); }
  else if (homesBefore === 0) { ltv = firstTime ? .7 : .4; notes.push(firstTime ? '규제지역 생애최초 LTV 70%' : '규제지역 무주택 LTV 40%'); }
  else if (homesBefore === 1) { ltv = .4; notes.push('1주택자: 기존 주택 처분 조건부 LTV 40% (처분 약정 필요)'); }
  else { ltv = 0; notes.push('규제지역 2주택 이상 추가 구입 주담대 불가 (LTV 0%)'); }
  const LR = at(RU.대출);
  const cap = offi ? Infinity : (!regulated ? Infinity : LR.구간한도.find(([p]) => price <= p)[1]);
  if (cap < Infinity) notes.push(`주택가격 구간 한도 ${W(cap)} (${LR.구간한도.map(([p, c], i) => p === Infinity ? `초과 ${eok(c)}` : `${eok(p)} 이하 ${eok(c)}`).join(' / ')})`);
  const stress = regulated ? LR.스트레스_규제 : LR.스트레스_기타;
  const sr = (rate + stress) / 100 / 12, nM = years * 12;
  const room = Math.max(0, income * LR.DSR - otherAnnual);
  const dsrMax = income > 0 ? (room / 12) * (1 - Math.pow(1 + sr, -nM)) / sr : Infinity;
  if (income > 0) notes.push(`DSR ${Math.round(LR.DSR * 100)}% (스트레스 금리 +${stress.toFixed(1)}%p, ${years}년 원리금균등 가정)`);
  const byLtv = price * ltv;
  const limit = Math.max(0, Math.min(byLtv, cap, dsrMax));
  const why = limit === byLtv ? 'LTV' : limit === cap ? '구간 한도' : 'DSR';
  const r = rate / 100 / 12;
  const monthly = limit > 0 ? limit * r / (1 - Math.pow(1 + r, -nM)) : 0;
  return { ltv, cap, dsrMax, byLtv, limit, why, monthly, notes };
}

// ================= 상태 =================
const LS = 'gs_tax_case';
const blankHouse = () => ({ name: '', addr: '', dong: '', ho: '', type: 'apt', acqDate: '', acqPrice: '', value: '', cost: '', resYears: '', adjNow: 'auto', adjAcq: 'auto', pub: '', area: '', trades: null });
function blank() {
  return {
    id: '', alias: '', memo: '', menu: 'buy',
    houses: [],
    check: {},
    buy: { addr: '', price: '', offi: false, area: '', pub: '', homesBefore: '', tempTwo: false, firstHome: false, adj: 'auto', income: '', otherAnnual: '', rate: '4.0', years: '30', loanWant: '', cash: '', gift: '', giftRel: 'adult', giftMarriage: false, giftPrior: '', borrow: '', extra: '', vat: true, bondDisc: '8', legal: '60만' },
    sell: { idx: '0', date: '', price: '', loan: '', deposit: '', vat: true },
    order: { sel: {}, date: '', gap: '0' },
    gift: { target: 'house', idx: '0', cash: '', value: '', debt: '', low: '', rel: 'adult', marriage: false, prior: '', recvHomes: '1', giverOne: false, date: '' }
  };
}
let S = load();
function load() {
  try { const j = JSON.parse(localStorage.getItem(LS) || ''); return Object.assign(blank(), j); } catch (e) { return blank(); }
}
let saveT;
function persist() { clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} }, 300); }
function getK(k) { return k.split('.').reduce((o, p) => o == null ? undefined : o[p], S); }
function setK(k, v) {
  const ps = k.split('.'); let o = S;
  for (let i = 0; i < ps.length - 1; i++) { if (o[ps[i]] == null) o[ps[i]] = {}; o = o[ps[i]]; }
  o[ps[ps.length - 1]] = v;
}

// ================= 화면 =================
const CSS = `
body.taxmode .wrap{max-width:1280px}
.tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.tabs button{border-radius:8px 8px 0 0;border-bottom:none;white-space:nowrap}
header button{white-space:nowrap}
.tabs button.on{background:var(--accent);color:#fff;border-color:var(--accent);font-weight:600}
.tx-grid{display:grid;grid-template-columns:330px minmax(0,1fr) 250px;gap:14px;align-items:start}
.tx-col{background:#fff;border:1px solid var(--line);border-radius:10px;padding:12px}
.tx-col h3{font-size:15px;margin:0 0 8px}
.tx-house{border:1px solid var(--line);border-radius:8px;margin-bottom:8px}
.tx-house summary{padding:8px 10px;cursor:pointer;font-size:13px}
.tx-house summary b{font-size:14px}
.tx-f{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:0 10px 10px}
.tx-f label,.tx-form label{font-size:12px;color:var(--muted);display:block}
.tx-f input,.tx-f select,.tx-form input,.tx-form select{width:100%;padding:6px 8px;font-size:13px;border:1px solid var(--line);border-radius:6px;font-family:inherit;margin-top:2px;background:#fff}
.tx-f .full{grid-column:1/-1}
.mv{font-size:11px;color:var(--accent);min-height:13px;display:block}
.tx-menu{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.tx-menu button{font-size:13px}
.tx-menu button.on{border-color:var(--accent);color:var(--accent);font-weight:600;background:var(--accent-bg)}
.tx-form{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 10px;margin-bottom:12px}
.tx-form .w2{grid-column:span 2}.tx-form .w4{grid-column:1/-1}
label.chk{display:flex!important;align-items:center;gap:6px;font-size:13px!important;color:var(--text)!important;margin-top:16px}
label.chk input{width:auto!important;margin:0}
.tx-form .lt,.tx-f .lt{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:18px}
.tx-form input,.tx-form select,.tx-f input,.tx-f select{height:34px;box-sizing:border-box}
.tx-form .mv{display:block;min-height:16px;font-size:11.5px}
.tx-chks{display:flex;flex-wrap:wrap;gap:6px 18px;padding:8px 10px;margin-top:2px;background:#f7f8fa;border-radius:8px}
.tx-chks label.chk{margin:0!important}
.tx-sec{font-size:12px;font-weight:700;color:var(--text);padding-top:6px;border-top:1px solid var(--line);margin-top:4px}
.tx-sec:first-child{border-top:0;padding-top:0;margin-top:0}
.tx-form .tx-empty{height:34px;margin-top:2px;display:flex;align-items:center;padding:0 8px;border:1px dashed var(--line);border-radius:6px;font-size:12px;color:var(--muted)}
.big{background:var(--accent-bg);border-radius:10px;padding:12px 14px;margin:6px 0 12px}
.big .l{font-size:13px;color:var(--muted)}.big .n{font-size:22px;font-weight:700}.big .s{font-size:13px;margin-top:2px}
.tx-res table th{width:200px}
.tx-res td.r{text-align:right;font-variant-numeric:tabular-nums}
.tx-res h4{margin:14px 0 6px;font-size:14px}
.cmp{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin:8px 0}
.cmp>div{border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.cmp>div.best{border:2px solid var(--accent)}
.cmp .t{font-weight:700;margin-bottom:4px}.cmp .n{font-size:18px;font-weight:700}
.side li{font-size:12px;margin-bottom:6px;line-height:1.45}
.side .w{color:#b42318}
.good{color:#067647}.bad{color:#b42318}
.tx-res table.ytab th{width:auto;font-size:12px}
.tx-res table.ytab td{font-size:13px;vertical-align:top}
.tx-res table.ytab td.r{white-space:nowrap}
.tx-res table.ytab td.note{font-size:11.5px;line-height:1.45}
.tx-res table.ytab tr.ybest td{background:#ecfdf3}
.tx-res details{border:1px solid var(--line);border-radius:8px;padding:6px 10px;margin:6px 0}
.tx-res details summary{cursor:pointer;font-size:13px}
.trades{font-size:12px;max-height:180px;overflow:auto;border:1px solid var(--line);border-radius:6px;margin:4px 10px 10px}
.trades table td,.trades table th{font-size:12px;padding:3px 6px;width:auto}
.tx-top{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-bottom:8px}
.tx-top input{flex:1;min-width:120px;padding:6px 8px;font-size:13px}
.tx-top button,.tx-col button.sm{font-size:12px;padding:4px 8px}
@media (max-width:1100px){.tx-grid{grid-template-columns:1fr}}
@media (max-width:700px){.tx-form{grid-template-columns:1fr 1fr}}
@media print{.tabs,.tx-col.left,.tx-menu,.tx-form,.tx-top{display:none}.tx-grid{display:block}}
`;

function fld(label, key, o = {}) {
  const v = getK(key);
  const cls = o.w ? ` class="${o.w}"` : '';
  if (o.t === 'chk') return `<div${cls}><label class="chk"><input type="checkbox" data-k="${key}" ${v ? 'checked' : ''}> ${label}</label></div>`;
  let inp;
  if (o.t === 'sel') inp = `<select data-k="${key}">${o.opts.map(([a, b]) => `<option value="${a}" ${String(v) === String(a) ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
  else inp = `<input data-k="${key}" type="${o.t === 'date' ? 'date' : 'text'}" value="${esc(v ?? '')}" placeholder="${esc(o.ph || '')}" ${o.t === 'money' ? 'inputmode="text"' : ''}>`;
  const mv = o.t === 'money' ? `<span class="mv" data-mv="${key}">${v ? W(M(v)) : ''}</span>` : (o.hint ? `<span class="mv">${o.hint}</span>` : '');
  return `<div${cls}><label><span class="lt" title="${esc(label)}">${label}</span>${inp}</label>${mv}</div>`;
}
// 체크박스는 입력칸 줄과 섞지 않고 폼 맨 아래 한 줄에 모음
const chks = (...items) => `<div class="w4 tx-chks">${items.join('')}</div>`;
const typeOpts = [['apt', '아파트·주택'], ['offiRes', '주거용 오피스텔'], ['offiBiz', '업무용 오피스텔'], ['right', '분양권·입주권']];
const ynOpts = [['auto', '자동'], ['y', '예'], ['n', '아니오']];

function houseCard(h, i) {
  const k = `houses.${i}`;
  const val = M(h.value), acq = M(h.acqPrice);
  const sum = `<b>${esc(h.name || `주택 ${i + 1}`)}</b> · ${typeOpts.find(t => t[0] === h.type)[1]}${h.acqDate ? ` · ${h.acqDate.slice(0, 4)} 취득` : ''}${val ? ` · 시세 ${W(val)}` : ''}${h.resYears ? ` · 거주 ${h.resYears}년` : ''}`;
  let tr = '';
  if (h.trades && h.trades.length) {
    tr = `<div class="trades full"><table><tr><th>계약일</th><th>면적</th><th>층</th><th>금액</th></tr>${h.trades.slice(0, 15).map(t => `<tr><td>${t.d}</td><td>${t.a}</td><td>${t.f}</td><td>${W(t.p)}</td></tr>`).join('')}</table></div>`;
  } else if (h.trades) tr = `<div class="mv full">최근 6개월 같은 건물·면적 실거래 없음</div>`;
  return `<details class="tx-house" ${h._open ? 'open' : ''} data-i="${i}"><summary>${sum}</summary><div class="tx-f">
    ${fld('이름(별칭)', k + '.name', { ph: '예: A 마포 래미안' })}
    ${fld('유형', k + '.type', { t: 'sel', opts: typeOpts })}
    ${fld('주소', k + '.addr', { w: 'full', ph: '마포구 아현동 777' })}
    ${h.fullAddr ? `<div class="mv full">조회된 주소: ${esc(h.fullAddr)}</div>` : ''}
    ${fld('동', k + '.dong')}${fld('호', k + '.ho')}
    <div class="full"><button type="button" class="sm" data-act="fetch" data-i="${i}">주소로 공시가·면적·실거래 불러오기</button> <span class="mv" id="fs${i}"></span></div>
    ${fld('취득일', k + '.acqDate', { t: 'date' })}
    ${fld('취득가', k + '.acqPrice', { t: 'money', ph: '8억' })}
    ${fld('시세(예상 양도가)', k + '.value', { t: 'money', ph: '22억' })}
    ${fld('필요경비', k + '.cost', { t: 'money', ph: '취득세·중개·인테리어' })}
    ${fld('실거주 기간(년)', k + '.resYears', { ph: '5' })}
    ${fld('전용면적(㎡)', k + '.area')}
    ${fld('공시가격', k + '.pub', { t: 'money' })}
    ${fld('현재 조정지역', k + '.adjNow', { t: 'sel', opts: [['auto', `자동 (${adjAuto(hAddr(h)) ? '예' : '아니오'})`], ['y', '예'], ['n', '아니오']] })}
    ${fld('취득 당시 조정', k + '.adjAcq', { t: 'sel', opts: [['auto', `자동 (${adjAuto(hAddr(h), h.acqDate) ? '예' : '아니오'})`], ['y', '예'], ['n', '아니오']] })}
    ${tr}
    <div class="full" style="text-align:right"><button type="button" class="sm" data-act="delh" data-i="${i}">이 주택 삭제</button></div>
  </div></details>`;
}

const CHECKS = [
  ['split', '자녀 등 세대원 중 따로 주택 보유자가 있음 (세대 분리 여부 확인)'],
  ['right', '분양권·입주권 보유 (2021년 이후 취득분은 주택 수에 포함)'],
  ['nonres', '비거주자(해외 거주) 세대원 있음', true],
  ['inherit', '상속받은 주택 있음', true],
  ['rental', '임대사업자 등록 주택 있음', true],
  ['corp', '법인 명의 주택 있음', true],
  ['prior', '최근 10년 내 같은 사람에게 증여받은 적 있음'],
  ['before59', '2026.5.9 이전에 매매계약한 매도 건 있음 (중과 유예 경과규정)'],
  ['sangsaeng', '상생임대(직전 대비 5% 이내 인상) 계약 있음']
];

function leftHTML() {
  return `<div class="tx-top"><input data-k="alias" value="${esc(S.alias)}" placeholder="상담 별칭 (예: 12월 갈아타기 A)"></div>
  <div class="tx-top"><button type="button" data-act="new">새 상담</button><button type="button" data-act="save">서버 저장</button><button type="button" data-act="list">불러오기</button><span id="fbUser" class="mv"></span></div>
  <div id="caseList"></div>
  <h3>고객 세대 보유 주택 (${S.houses.length})</h3>
  ${S.houses.map(houseCard).join('')}
  <button type="button" data-act="addh" style="width:100%">+ 주택 추가</button>
  <p class="note">새로 살 예정인 주택은 여기 넣지 말고 '매수 총비용'에서 입력하세요. 갈아타기 비교에서 신규 주택을 포함하려면 취득(예정)일을 넣어 추가하면 됩니다.</p>
  <details style="margin-top:10px"><summary style="cursor:pointer;font-size:13px;font-weight:600">상담 전 체크리스트</summary>
  ${CHECKS.map(([k, t, risk]) => `<label class="chk" style="margin-top:6px"><input type="checkbox" data-k="check.${k}" ${S.check[k] ? 'checked' : ''}> ${t}${risk ? ' <span class="bad">*</span>' : ''}</label>`).join('')}
  <p class="note"><span class="bad">*</span> 표시는 특례가 복잡해 이 계산기로 판단하지 않습니다 (세무사 확인).</p></details>
  ${fld('메모', 'memo', { ph: '상담 메모 (이름·연락처는 넣지 마세요)' })}`;
}

const MENUS = [['buy', '매수 총비용'], ['sell', '매도 실수령'], ['order', '갈아타기·매도 순서'], ['gift', '증여·부담부·저가양도']];
function formHTML() {
  const m = S.menu;
  const hsel = S.houses.map((h, i) => [i, h.name || `주택 ${i + 1}`]);
  const sec = t => `<div class="w4 tx-sec">${t}</div>`;
  if (m === 'buy') return `<div class="tx-form">
    ${sec('매물')}
    ${fld('매수 주소 (선택)', 'buy.addr', { w: 'w2', ph: '마포구 대흥로 175 / 마포구 아현동 777' })}
    ${fld('동', 'buy.dong', { ph: '107' })}
    ${fld('호', 'buy.ho', { ph: '904' })}
    <div class="w4"><button type="button" class="sm" data-act="fetchBuy">주소로 공시가·면적·실거래 불러오기</button> <span class="mv" id="fsBuy" style="display:inline">${S.buy.unitName ? esc(S.buy.unitName) + ' 불러옴 · ' + esc((S.buy.fullAddr || '').split(' ').slice(0, 4).join(' ')) : ''}</span></div>
    ${S.buy.trades ? tradesTable(S.buy.trades, 'w4') : ''}
    ${fld('매매가', 'buy.price', { t: 'money', ph: '20억' })}
    ${fld('전용면적(㎡)', 'buy.area', { ph: '84.9' })}
    ${fld('공시가격', 'buy.pub', { t: 'money', ph: '비우면 매매가×70%' })}
    ${fld('매수 전 보유 주택 수', 'buy.homesBefore', { ph: `비우면 ${countHomes()}채` })}
    ${fld('조정지역', 'buy.adj', { t: 'sel', opts: ynOpts })}
    ${fld('기타 비용', 'buy.extra', { t: 'money', ph: '이사·인테리어' })}
    ${chks(fld('오피스텔 매수', 'buy.offi', { t: 'chk' }), fld('일시적 2주택 (종전 주택 처분 예정)', 'buy.tempTwo', { t: 'chk' }), fld('생애최초', 'buy.firstHome', { t: 'chk' }), fld('중개보수 부가세 10%', 'buy.vat', { t: 'chk' }))}
    ${sec('대출')}
    ${fld('차주 연소득', 'buy.income', { t: 'money', ph: '1억 (부부합산 아님)' })}
    ${fld('기존 대출 연간 원리금', 'buy.otherAnnual', { t: 'money' })}
    ${fld('대출 금리(%)', 'buy.rate', { ph: '4' })}
    ${fld('만기(년)', 'buy.years', { ph: '30' })}
    ${fld('대출 희망액', 'buy.loanWant', { t: 'money', ph: '비우면 최대' })}
    ${sec('자금')}
    ${fld('보유 현금(본인)', 'buy.cash', { t: 'money', ph: '12억' })}
    ${fld('부모 증여 지원', 'buy.gift', { t: 'money' })}
    ${fld('수증자', 'buy.giftRel', { t: 'sel', opts: [['adult', '성년 자녀'], ['minor', '미성년 자녀'], ['gAdult', '손주(성년)'], ['spouse', '배우자']] })}
    ${fld('10년 내 기증여액', 'buy.giftPrior', { t: 'money', ph: '같은 증여자' })}
    ${fld('부모 차용금', 'buy.borrow', { t: 'money', ph: '차용증' })}
    ${fld('채권 할인율(%)', 'buy.bondDisc', { ph: '8' })}
    ${fld('법무사 보수', 'buy.legal', { t: 'money' })}
    ${chks(fld('혼인·출산 공제 1억', 'buy.giftMarriage', { t: 'chk' }))}
  </div>`;
  if (m === 'sell') return S.houses.length ? `<div class="tx-form">
    ${fld('매도 주택', 'sell.idx', { t: 'sel', opts: hsel, w: 'w2' })}
    ${fld('양도(잔금)일', 'sell.date', { t: 'date' })}
    ${fld('양도가', 'sell.price', { t: 'money', ph: '비우면 시세' })}
    ${fld('대출 상환액', 'sell.loan', { t: 'money' })}
    ${fld('임차보증금 반환', 'sell.deposit', { t: 'money' })}
    ${chks(fld('중개보수 부가세 10%', 'sell.vat', { t: 'chk' }))}
  </div>` : '<p class="note">왼쪽에 고객 세대 주택을 먼저 추가하세요.</p>';
  if (m === 'order') return S.houses.length ? `<div class="tx-form">
    ${sec('매도할 주택 선택 — 선택한 주택들의 모든 매도 순서를 비교')}
    ${chks(...S.houses.map((h, i) => `<label class="chk"><input type="checkbox" data-k="order.sel.${i}" ${S.order.sel[i] ? 'checked' : ''}> ${esc(h.name || `주택 ${i + 1}`)}</label>`))}
    ${fld('첫 매도(잔금)일', 'order.date', { t: 'date' })}
    ${fld('매도 간격(개월)', 'order.gap', { ph: '0 = 같은 날' })}
  </div>` : '<p class="note">왼쪽에 고객 세대 주택을 먼저 추가하세요.</p>';
  if (m === 'gift') {
    const house = S.gift.target === 'house';
    const pick = !house ? fld('현금 증여액', 'gift.cash', { t: 'money' })
      : S.houses.length ? fld('주택', 'gift.idx', { t: 'sel', opts: hsel })
      : `<div><label><span class="lt">주택</span></label><div class="tx-empty">왼쪽에 주택 먼저 추가</div><span class="mv"></span></div>`;
    return `<div class="tx-form">
    ${fld('증여 대상', 'gift.target', { t: 'sel', opts: [['house', '세대 보유 주택'], ['cash', '현금']] })}
    ${pick}
    ${fld('받는 사람', 'gift.rel', { t: 'sel', opts: [['adult', '성년 자녀'], ['minor', '미성년 자녀'], ['gAdult', '손주(성년)'], ['gMinor', '손주(미성년)'], ['spouse', '배우자'], ['other', '기타 친족']] })}
    ${fld('10년 내 기증여액', 'gift.prior', { t: 'money' })}
    ${house ? fld('증여 시가', 'gift.value', { t: 'money', ph: '비우면 시세' })
      + fld('넘길 채무', 'gift.debt', { t: 'money', ph: '전세금·대출 (부담부)' })
      + fld('저가양도 가격', 'gift.low', { t: 'money', ph: '자녀에게 파는 가격' })
      + fld('증여(양도)일', 'gift.date', { t: 'date' })
      + fld('받은 후 주택 수', 'gift.recvHomes', { ph: '1' }) : ''}
    ${chks(fld('혼인·출산 공제 1억', 'gift.marriage', { t: 'chk' }), house ? fld('주는 사람이 1세대1주택', 'gift.giverOne', { t: 'chk' }) : '')}
  </div>`;
  }
  return '';
}
function countHomes() { return S.houses.filter(h => h.type !== 'offiBiz' && (!h.acqDate || h.acqDate <= today())).length; }

// ---------- 결과 ----------
let SIDE = { warn: [], basis: [] };
const tr = (a, b, c = '') => `<tr><th>${a}</th><td class="r">${b}</td>${c !== null ? `<td>${c}</td>` : ''}</tr>`;

function resBuy() {
  const b = S.buy;
  const price = M(b.price);
  if (!price) return '<p class="note">매매가를 넣으면 총비용이 계산됩니다.</p>';
  const offi = !!b.offi, area = +b.area || 0;
  const before = b.homesBefore !== '' && b.homesBefore != null ? +b.homesBefore : countHomes();
  const ba = [b.addr, b.fullAddr].filter(Boolean).join(' '); // 불러오기 했으면 도로명 전체 주소(시·구 포함)도 함께 판단
  const adj = b.adj === 'y' ? true : b.adj === 'n' ? false : (ba ? adjAuto(ba) : true);
  const housesAfter = offi ? before : before + 1;
  const A = acqTax({ price, area, offi, houses: housesAfter, adj, tempTwo: b.tempTwo, firstHome: b.firstHome && before === 0 });
  const bf = brokerFee(price, offi ? 'offi' : 'apt', area);
  const fee = bf.fee * (b.vat ? 1.1 : 1);
  const rg = regFees(price, M(b.pub), (+b.bondDisc || 8) / 100, M(b.legal));
  const extra = M(b.extra);
  const total = price + A.total + fee + rg.total + extra;
  const L = loanCalc({ price, homesBefore: before, firstTime: b.firstHome && before === 0, regulated: adj, offi, income: M(b.income), otherAnnual: M(b.otherAnnual), rate: +b.rate || 4, years: +b.years || 30 });
  const loan = b.loanWant ? Math.min(M(b.loanWant), L.limit) : L.limit;
  const gift = M(b.gift);
  const G = gift ? giftTax({ value: gift, rel: b.giftRel, marriage: b.giftMarriage, prior: M(b.giftPrior) }) : null;
  const borrow = M(b.borrow);
  const own = total - loan;
  const have = M(b.cash) + gift - (G ? G.pay : 0) + borrow;
  const gap = have - own;

  SIDE.basis.push(...A.notes, bf.note, ...L.notes);
  if (!offi && adj && (!ba || /서울/.test(ba) || guOf(ba))) SIDE.warn.push('서울 아파트 = 토지거래허가구역: 허가 후 4개월 내 입주·2년 실거주 의무, 전세 낀 매수(갭투자) 불가');
  SIDE.warn.push('규제지역 주택 매수 → 자금조달계획서 + 증빙서류 제출');
  if (b.loanWant && M(b.loanWant) > L.limit) SIDE.warn.push(`희망 대출 ${W(M(b.loanWant))}이 한도 ${W(L.limit)}를 넘어 한도로 계산했습니다`);
  if (borrow) SIDE.basis.push(`차용: 적정이자 4.6%, 실제 이자와 차이가 연 1천만원 이하면 증여 아님 → 무이자 가능 한도 약 ${W(1e7 / .046)}. 차용증·이자 지급 기록 필요`);

  // 역산: 가용 현금으로 살 수 있는 최대 매매가
  let maxP = 0;
  if (have > 0) {
    for (let p = 1e8; p <= 100e8; p += 1e6) {
      const a = acqTax({ price: p, area, offi, houses: housesAfter, adj, tempTwo: b.tempTwo, firstHome: b.firstHome && before === 0 }).total;
      const f = brokerFee(p, offi ? 'offi' : 'apt', area).fee * (b.vat ? 1.1 : 1);
      const r = regFees(p, M(b.pub) ? M(b.pub) * p / price : 0, (+b.bondDisc || 8) / 100, M(b.legal)).total;
      const l = loanCalc({ price: p, homesBefore: before, firstTime: b.firstHome && before === 0, regulated: adj, offi, income: M(b.income), otherAnnual: M(b.otherAnnual), rate: +b.rate || 4, years: +b.years || 30 }).limit;
      if (p + a + f + r + extra - l <= have) maxP = p;
    }
  }

  let h = `<div class="big"><div class="l">총 필요금액 (매매가 + 세금 + 부대비용)</div><div class="n">${W(total)}</div>
    <div class="s">대출 ${W(loan)} (${L.why} 기준) → 필요 자기자금 <b>${W(own)}</b>${have ? ` · 준비 자금 ${W(have)} → <b class="${gap >= 0 ? 'good' : 'bad'}">${gap >= 0 ? '여유 ' + W(gap) : '부족 ' + W(-gap)}</b>` : ''}</div></div>`;
  h += `<div class="tx-res"><h4>비용 내역</h4><table>
    ${tr('매매가', WON(price), '')}
    ${tr(`취득세 (${P(A.r)})`, WON(A.acq), A.relief ? `생애최초 감면 -${W(A.relief)}` : '')}
    ${tr('지방교육세', WON(A.edu), '')}
    ${tr('농어촌특별세', WON(A.rural), area && area <= 85 && !offi ? '85㎡ 이하 비과세' : '')}
    ${tr('중개보수' + (b.vat ? ' (부가세 포함)' : ''), WON(fee), `${P(bf.rate)} 상한`)}
    ${tr('국민주택채권 할인', WON(rg.bond), `공시가 × ${P(rg.bondRate)} × 할인율 ${b.bondDisc || 8}% (추정)`)}
    ${tr('인지세 · 등기수수료', WON(rg.stamp + rg.fee), '')}
    ${tr('법무사 보수', WON(rg.legal), '견적에 따라 다름')}
    ${extra ? tr('기타 (이사·인테리어)', WON(extra), '') : ''}
    ${tr('<b>합계</b>', `<b>${WON(total)}</b>`, '')}
  </table>
  <h4>대출</h4><table>
    ${tr('LTV 기준', WON(L.byLtv), P(L.ltv))}
    ${L.cap < Infinity ? tr('구간 한도', WON(L.cap), '') : ''}
    ${L.dsrMax < Infinity ? tr('DSR 기준', WON(L.dsrMax), '연소득 40% − 기존 대출') : tr('DSR 기준', '-', '연소득을 넣으면 계산')}
    ${tr('<b>적용 대출</b>', `<b>${WON(loan)}</b>`, `월 상환 약 ${W(L.monthly * (loan / (L.limit || 1)))} (${b.rate || 4}%, ${b.years || 30}년)`)}
  </table>`;
  if (G) {
    h += `<h4>부모 증여 지원 ${W(gift)}</h4><table>
      ${tr('증여공제', WON(G.ded), b.giftMarriage ? '혼인·출산 1억 포함' : '')}
      ${M(b.giftPrior) ? tr('10년 내 기증여 합산', WON(M(b.giftPrior)), '') : ''}
      ${tr('과세표준', WON(G.base), `최고 세율 ${P(G.top)}`)}
      ${G.skip ? tr('세대생략 할증', `+${P(G.skip)}`, '') : ''}
      ${tr('<b>납부할 증여세</b>', `<b>${WON(G.pay)}</b>`, '신고세액공제 3% 반영')}
    </table>`;
  }
  h += `<h4>현금으로 살 수 있는 최대 매매가</h4><p>${maxP ? `준비 자금 ${W(have)} 기준 약 <b>${W(maxP)}</b> (같은 조건, 대출 최대 가정)` : '보유 현금·증여·차용을 넣으면 계산합니다.'}</p>
  ${maxP && Math.abs(maxP - 15e8) < 2e8 ? '<p class="note">15억을 넘으면 대출 한도가 6억 → 4억으로 줄어 가용 범위가 급격히 바뀝니다.</p>' : ''}
  <h4>자금조달계획서 증빙</h4><ul class="note" style="font-size:13px">
    ${M(b.cash) ? '<li>예금·적금: 잔고증명서 / 주식: 잔고증명서 / 기존 주택 매도대금: 매매계약서</li>' : ''}
    ${gift ? '<li>증여: 증여세 신고서·납부서 (잔금 전 신고 권장)</li>' : ''}
    ${borrow ? '<li>부모 차용: 차용증, 이자 지급 이체내역 (원리금 상환 계획)</li>' : ''}
    ${loan ? '<li>주택담보대출: 대출 신청서 또는 승인서</li>' : ''}
  </ul></div>`;
  return h;
}

function cgtTable(R) {
  return `<table>
    ${tr('양도가', WON(R.sale), dot(R.saleDate))}
    ${tr('취득가 + 필요경비', WON(R.acq + R.cost), R.h.acqDate ? `${dot(R.h.acqDate)} 취득 · 보유 ${R.holdY}년 · 거주 ${R.resY}년` : '')}
    ${tr('양도차익', WON(R.gain), R.loss ? '양도차손' : '')}
    ${R.ratio < 1 ? tr('과세 대상 차익', WON(R.taxGain), R.ratio === 0 ? '전액 비과세' : `12억 초과분 ${P(R.ratio)}`) : ''}
    ${tr('장기보유특별공제', WON(R.ltd), P(R.ltdRate))}
    ${tr('기본공제', WON(R.ded || 0), '연 250만 (같은 해 1회)')}
    ${tr('과세표준', WON(R.base), '')}
    ${tr('세율', kindTxt(R), '')}
    ${tr('양도소득세', WON(R.tax), '')}
    ${tr('지방소득세', WON(R.local), '10%')}
    ${tr('<b>합계</b>', `<b>${WON(R.total)}</b>`, '')}
  </table><ul class="note">${R.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul>`;
}

function resSell() {
  if (!S.houses.length) return '';
  const h = S.houses[+S.sell.idx] || S.houses[0];
  const date = S.sell.date || today();
  const price = M(S.sell.price) || M(h.value);
  if (!price) return '<p class="note">양도가(또는 주택 시세)를 넣으세요.</p>';
  const run = runSales(S.houses, [{ h, date, price }]);
  const R = run.items[0];
  SIDE.warn.push(...R.warn);
  const bf = brokerFee(price, h.type.startsWith('offi') ? 'offi' : 'apt', +h.area || 0);
  const fee = bf.fee * (S.sell.vat ? 1.1 : 1);
  const loan = M(S.sell.loan), dep = M(S.sell.deposit);
  const net = price - R.total - fee - loan - dep;
  SIDE.warn.push('같은 해에 다른 부동산을 팔았거나 팔 예정이면 합산 과세로 세금이 늘 수 있습니다');
  return `<div class="big"><div class="l">${esc(h.name || '주택')} 매도 시 손에 남는 돈</div><div class="n">${W(net)}</div>
    <div class="s">양도세 합계 ${W(R.total)} · 중개보수 ${W(fee)}${loan ? ` · 대출상환 ${W(loan)}` : ''}${dep ? ` · 보증금 반환 ${W(dep)}` : ''}</div></div>
    <div class="tx-res"><h4>양도소득세</h4>${cgtTable(R)}
    <h4>실수령 계산</h4><table>
      ${tr('양도가', WON(price), '')}${tr('양도세 + 지방소득세', '-' + WON(R.total), '')}${tr('중개보수' + (S.sell.vat ? ' (부가세 포함)' : ''), '-' + WON(fee), bf.note)}
      ${loan ? tr('대출 상환', '-' + WON(loan), '') : ''}${dep ? tr('임차보증금 반환', '-' + WON(dep), '') : ''}
      ${tr('<b>실수령</b>', `<b>${WON(net)}</b>`, '')}
    </table><p class="note">신고·납부 기한: 양도일이 속한 달의 말일부터 2개월 이내 (예정신고)</p>${yearTable([h], date, 0, () => price)}${timingTips(h, date, price)}</div>`;
}

function timingTips(h, date, price) {
  // 다음 공제율 상승 시점·연도 변경 효과
  const tips = [];
  if (h.acqDate) {
    const next = addYears(h.acqDate, fullYears(h.acqDate, date) + 1);
    const d2 = runSales(S.houses, [{ h, date: next, price }]).items[0];
    const d1 = runSales(S.houses, [{ h, date, price }]).items[0];
    if (d1.total - d2.total > 1e5) tips.push(`${dot(next)} 이후 매도하면 보유기간이 1년 늘어 약 <b class="good">${W(d1.total - d2.total)}</b> 줄어듭니다`);
    if (yearOf(date) === 2026 && d1.sur) {
      const d3 = runSales(S.houses, [{ h, date: '2027-01-04', price }]).items[0];
      if (d1.total - d3.total > 1e5) tips.push(`2027년 1월 이후 매도하면 중과 가산세율 완화로 약 <b class="good">${W(d1.total - d3.total)}</b> 줄어듭니다`);
    }
  }
  return tips.length ? `<h4>매도 시점 알림</h4><ul style="font-size:13px">${tips.map(t => `<li>${t}</li>`).join('')}</ul>` : '';
}

// 매도 연도별 비교: 같은 월·일에 해마다 팔았을 때 (시세는 지금과 같다고 가정)
function yearTable(sel, d0, gap, priceOf) {
  const y0 = yearOf(d0), md = d0.slice(5) === '02-29' ? '02-28' : d0.slice(5);
  const last = Math.max(2029, y0 + 2), ys = [];
  for (let y = y0; y <= last && ys.length < 5; y++) ys.push(y);
  const nm = h => esc(h.name || `주택 ${S.houses.indexOf(h) + 1}`);
  const rows = ys.map(y => {
    const ds = sel.map((_, i) => addMonths(`${y}-${md}`, gap * i));
    const b = perms(sel).map(o => ({ o, run: runSales(S.houses, o.map((h, i) => ({ h, date: ds[i], price: priceOf(h) }))) }))
      .sort((a, b) => a.run.total - b.run.total)[0];
    return { y, ds, b };
  });
  const base = rows[0].b.run.total, min = Math.min(...rows.map(r => r.b.run.total));
  const multi = sel.length > 1;
  const body = rows.map((r, i) => {
    const d = r.b.run.total - base;
    const why = r.b.run.items.map(R => `${multi ? nm(R.h) + ' ' : ''}${R.ratio === 0 ? '비과세' : `${R.ratio < 1 ? '비과세(12억 초과분만 과세) · ' : ''}보유 ${R.holdY}년${R.sur ? ` · 중과 +${Math.round(R.sur * 100)}%p` : ''} · 장특 ${P(R.ltdRate)}`}`).join('<br>');
    return `<tr${r.b.run.total === min ? ' class="ybest"' : ''}><td><b>${r.y}년</b>${r.b.run.total === min ? ' <span class="good">최저</span>' : ''}<div class="note">${multi ? r.ds.map(dot).join(' / ') : dot(r.ds[0])}</div>${multi ? `<div class="note">${r.b.o.map(nm).join(' → ')}</div>` : ''}</td>
      <td class="r"><b>${W(r.b.run.total)}</b><div class="note">${i === 0 ? '기준' : `<span class="${d < 0 ? 'good' : d > 0 ? 'bad' : ''}">${d < 0 ? '−' : d > 0 ? '+' : '±'}${W(Math.abs(d))}</span>`}</div></td>
      <td class="note">${why}</td></tr>`;
  }).join('');
  return `<h4>매도 연도별 비교</h4><table class="ytab"><tr><th>매도 연도${multi ? ' · 순서' : ''}</th><th>세금 합계 (${rows[0].y}년 대비)</th><th>이유</th></tr>${body}</table>
    <p class="note">같은 월·일에 판다고 보고 계산했어요. 시세는 지금과 같다고 가정 (오르내림 미반영). 2027년 이후 세율은 국회 통과된 개정안 기준이에요. 일시적 2주택 처분기한이 지나면 비과세가 사라질 수 있어요.</p>`;
}

function perms(a) { if (a.length <= 1) return [a]; const o = []; a.forEach((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).forEach(p => o.push([x, ...p]))); return o; }
function resOrder() {
  if (!S.houses.length) return '';
  const sel = S.houses.filter((h, i) => S.order.sel[i]);
  if (!sel.length) return '<p class="note">매도할 주택을 1개 이상 선택하세요.</p>';
  if (sel.length > 5) return '<p class="note">5채 이하로 선택하세요.</p>';
  const d0 = S.order.date || today(), gap = +S.order.gap || 0;
  const dates = sel.map((_, i) => addMonths(d0, gap * i));
  const missing = sel.filter(h => !M(h.value));
  if (missing.length) return `<p class="note">시세(예상 양도가)를 넣어주세요: ${missing.map(h => esc(h.name || '주택')).join(', ')}</p>`;
  const res = perms(sel).map(o => ({ o, run: runSales(S.houses, o.map((h, i) => ({ h, date: dates[i], price: M(h.value) }))) }));
  res.sort((a, b) => a.run.total - b.run.total);
  const best = res[0], worst = res[res.length - 1];
  const nm = h => esc(h.name || `주택 ${S.houses.indexOf(h) + 1}`);
  best.run.items.forEach(R => SIDE.warn.push(...R.warn));
  if (best.run.mergedYears.length) SIDE.warn.push(`${best.run.mergedYears.join(', ')}년에 2건 이상 양도 → 합산 과세로 세금 증가. 해를 나눠 파는 것도 비교해 보세요`);
  let h = `<div class="big"><div class="l">가장 유리한 순서</div><div class="n">${best.o.map(nm).join(' → ')} · ${W(best.run.total)}</div>
    ${res.length > 1 ? `<div class="s good">가장 불리한 순서보다 ${W(worst.run.total - best.run.total)} 절감</div>` : ''}</div>`;
  h += `<div class="cmp">${res.slice(0, 6).map((r, i) => `<div class="${i === 0 ? 'best' : ''}"><div class="t">${r.o.map(nm).join(' → ')}</div><div class="n">${W(r.run.total)}</div>
    <div class="note">${r.run.items.map(R => `${nm(R.h)} ${R.ratio === 0 ? '비과세' : W(R.total)}${R.sur ? ' (중과)' : ''}`).join('<br>')}</div></div>`).join('')}</div>`;
  h += `<div class="tx-res">${yearTable(sel, d0, gap, x => M(x.value))}<h4>가장 유리한 순서 상세 (${dot(d0)} 기준)</h4>${best.run.items.map((R, i) => `<details ${i === 0 ? 'open' : ''}><summary>${i + 1}. ${nm(R.h)} — ${dot(R.saleDate)} 매도, ${R.n}주택 상태 · ${W(R.total)}</summary>${cgtTable(R)}</details>`).join('')}</div>`;
  // 매도 시점 대안: 해를 나누기 / 2027년으로 미루기
  const bestOf = ds => perms(sel).map(o => ({ o, run: runSales(S.houses, o.map((x, i) => ({ h: x, date: ds[i], price: M(x.value) }))) })).sort((a, b) => a.run.total - b.run.total)[0];
  const alts = [];
  if (sel.length > 1) {
    const split = []; dates.forEach((d, i) => { let x = d; if (i && yearOf(x) <= yearOf(split[i - 1])) x = `${yearOf(split[i - 1]) + 1}-01-04`; split.push(x); });
    if (split.some((d, i) => d !== dates[i])) { const a = bestOf(split); alts.push({ t: `해를 나눠 매도 (${split.map(dot).join(' / ')})`, a }); }
  }
  if (dates.some(d => yearOf(d) === 2026) && best.run.items.some(R => R.sur)) {
    const sh = []; dates.forEach((d, i) => { let x = yearOf(d) === 2026 ? '2027-01-04' : d; if (i && yearOf(x) <= yearOf(sh[i - 1]) && sel.length > 1) x = `${yearOf(sh[i - 1]) + 1}-01-04`; sh.push(x); });
    alts.push({ t: `2027년 이후로 미루고 해를 나눠 매도 (${sh.map(dot).join(' / ')}) — 중과 가산 +20%p → 2027년 +5%p`, a: bestOf(sh) });
  }
  alts.filter(x => best.run.total - x.a.run.total > 1e5).forEach(x => {
    h += `<div class="warn">${x.t}: <b>${x.a.o.map(nm).join(' → ')}</b> 순서로 약 <b>${W(x.a.run.total)}</b>, 지금 계획보다 <b class="good">${W(best.run.total - x.a.run.total)}</b> 절감. 일시적 2주택 기한·허가구역 입주 기한·시세 변동 확인.</div>`;
  });
  // 일시적 2주택 기한
  S.houses.forEach(x => {
    S.houses.forEach(y => {
      if (x === y || !x.acqDate || !y.acqDate || y.acqDate <= x.acqDate) return;
      const t = checkTemp(x, y, d0);
      if (t) SIDE.basis.push(`${nm(x)} → ${nm(y)} 일시적 2주택 처분기한 ${dot(t.dead)} (${t.win}년)`);
    });
  });
  return h;
}

function resGift() {
  const g = S.gift;
  const rel = g.rel, prior = M(g.prior);
  if (g.target === 'cash') {
    const v = M(g.cash);
    if (!v) return '<p class="note">현금 증여액을 넣으세요.</p>';
    const G = giftTax({ value: v, rel, marriage: g.marriage, prior, date: g.date });
    SIDE.basis.push('차용으로 대신할 경우: 적정이자 4.6%, 이자 차이 연 1천만 이하는 증여 아님 (무이자 약 2.17억까지)');
    return `<div class="big"><div class="l">현금 ${W(v)} 증여 시 증여세</div><div class="n">${W(G.pay)}</div><div class="s">공제 ${W(G.ded)} · 과세표준 ${W(G.base)} · 최고세율 ${P(G.top)}</div></div>
      <div class="tx-res">${giftRows(G)}<h4>대안: 차용</h4><p style="font-size:13px">같은 돈을 빌려주는 형식이면 증여세 없이 가능 (차용증 + 실제 이자·원금 상환 기록). 무이자는 약 ${W(1e7 / .046)}까지, 그 이상은 4.6%와의 이자 차이만큼 이자를 받아야 합니다.</p></div>`;
  }
  if (!S.houses.length) return '<p class="note">세대 주택을 먼저 추가하세요.</p>';
  const h = S.houses[+g.idx] || S.houses[0];
  const V = M(g.value) || M(h.value);
  if (!V) return '<p class="note">증여 시가(또는 주택 시세)를 넣으세요.</p>';
  const date = g.date || today();
  const debt = Math.min(M(g.debt), V), low = M(g.low);
  const offi = h.type.startsWith('offi'), area = +h.area || 0, pub = M(h.pub);
  const adj = adjNow(h, date);
  const recv = +g.recvHomes || 1;
  const others = S.houses.filter(x => x !== h);
  const cols = [];

  // 1. 일반 증여
  const G1 = giftTax({ value: V, rel, marriage: g.marriage, prior, date: g.date });
  const A1 = acqTax({ price: V, area, offi, gift: true, adj, pub: pub || V * .7, giftHeavyOk: g.giverOne && rel !== 'other', acqDate: g.date });
  cols.push({ t: '일반 증여', items: [['증여세', G1.pay], ['취득세(수증자)', A1.total]], G: G1, A: A1 });

  // 2. 부담부증여
  if (debt > 0) {
    const G2 = giftTax({ value: V, debt, rel, marriage: g.marriage, prior, date: g.date });
    const part = { ...h, acqPrice: String(M(h.acqPrice) * debt / V / 1e4), cost: String(M(h.cost) * debt / V / 1e4) };
    const run = runSales([part, ...others], [{ h: part, date, price: debt }]);
    const Rp = run.items[0];
    const Ab = acqTax({ price: debt, area, offi, houses: recv, adj, acqDate: g.date });
    const Ag = acqTax({ price: V - debt, area, offi, gift: true, adj, pub: pub || V * .7, giftHeavyOk: g.giverOne && rel !== 'other', acqDate: g.date });
    cols.push({ t: '부담부증여', items: [['증여세', G2.pay], ['양도세(증여자, 채무분)', Rp.total], ['취득세(수증자)', Ab.total + Ag.total]], G: G2, R: Rp });
    SIDE.warn.push('부담부증여: 넘긴 채무는 자녀가 실제로 갚아야 하며 국세청이 사후관리합니다. 전세보증금은 반환 시점까지 자녀 부담');
  }
  // 3. 저가양도
  if (low > 0) {
    const diff = V - low;
    const giftPart = Math.max(0, diff - Math.min(V * .3, 3e8));
    const G3 = giftPart ? giftTax({ value: giftPart, rel, marriage: g.marriage, prior, date: g.date }) : null;
    const deny = diff >= Math.min(V * .05, 3e8);
    const run = runSales(S.houses, [{ h, date, price: deny ? V : low }]);
    const R3 = run.items[0];
    const A3 = acqTax({ price: deny ? V : low, area, offi, houses: recv, adj, acqDate: g.date });
    cols.push({ t: `저가양도 (${W(low)})`, items: [['증여세(차액)', G3 ? G3.pay : 0], ['양도세(부모)', R3.total], ['취득세(자녀)', A3.total]], R: R3, low: true });
    SIDE.basis.push(`저가양도: 시가와 차이가 min(시가 30%, 3억) 이하면 증여세 없음 / 차이가 min(시가 5%, 3억) 이상이면 부모 양도세는 시가로 계산 (부당행위계산부인)${deny ? ' — 이번 가격은 시가로 재계산됨' : ''}`);
    SIDE.warn.push('저가양도 대금은 자녀 자금으로 실제 지급해야 합니다 (자금출처 확인)');
  }
  cols.forEach(c => { c.total = c.items.reduce((s, x) => s + x[1], 0); });
  const best = cols.reduce((a, b) => b.total < a.total ? b : a);
  SIDE.basis.push('증여 시가: 증여일 전 6개월 ~ 후 3개월 내 같은 단지·유사 면적 매매사례가액 (없으면 공시가격·기준시가)');
  if (h.trades && h.trades.length) SIDE.basis.push(`참고 실거래 최근: ${h.trades.slice(0, 3).map(t => `${t.d} ${W(t.p)}`).join(', ')}`);
  A1.notes.forEach(n => SIDE.basis.push(n));
  let out = `<div class="big"><div class="l">${esc(h.name || '주택')} (시가 ${W(V)}) 넘기는 방법별 총 세금</div><div class="n">${best.t} · ${W(best.total)}</div></div>
    <div class="cmp">${cols.map(c => `<div class="${c === best ? 'best' : ''}"><div class="t">${c.t}</div><div class="n">${W(c.total)}</div><div class="note">${c.items.map(x => `${x[0]} ${W(x[1])}`).join('<br>')}</div></div>`).join('')}</div>
    <div class="tx-res"><h4>일반 증여 증여세</h4>${giftRows(G1)}`;
  const c2 = cols.find(c => c.t === '부담부증여');
  if (c2) out += `<h4>부담부증여 — 증여자 양도세 (채무 ${W(debt)} 부분)</h4>${cgtTable(c2.R)}`;
  const c3 = cols.find(c => c.low);
  if (c3) out += `<h4>저가양도 — 부모 양도세</h4>${cgtTable(c3.R)}`;
  return out + '</div>';
}
function giftRows(G) {
  return `<table>${tr('증여재산가액', WON(G.gv), '')}${tr('증여공제', WON(G.ded), '10년 합산')}${tr('과세표준', WON(G.base), `최고세율 ${P(G.top)}`)}${G.skip ? tr('세대생략 할증', '+' + P(G.skip), '') : ''}${G.priorTax ? tr('기납부세액 공제', '-' + WON(G.priorTax), '') : ''}${tr('신고세액공제 3%', '-' + WON(G.credit), '')}${tr('<b>납부할 증여세</b>', `<b>${WON(G.pay)}</b>`, '')}</table>`;
}

// 세율표 상태: 확인한 지 오래됐으면 경고 + 앞으로 시행일이 오는 개정 목록
function ruleStatus() {
  const days = Math.floor((new Date(today()) - new Date(RU.확인일)) / 864e5);
  const up = [];
  const add = (list, what) => list.forEach(x => { if (x.시행 > today() && x.메모) up.push([x.시행, `${what}: ${x.메모}`]); });
  add(RU.중과가산, '양도세 중과'); add(RU.일주택장특, '장기보유특별공제'); add(RU.소득세율, '소득세율'); add(RU.증여세율, '증여세율'); add(RU.증여공제, '증여공제'); add(RU.고가주택, '고가주택 기준'); add(RU.대출, '대출');
  up.sort((a, b) => a[0] < b[0] ? -1 : 1);
  const stale = days > 90 ? `<p class="note" style="color:#b42318;font-weight:600">세율표를 확인한 지 ${days}일 지났습니다 — 최신 개정 확인 필요</p>` : '';
  const soon = up.length ? `<ul class="side">${up.map(([d, t]) => `<li><b>${dot(d)}부터</b> ${esc(t)} <span style="color:#667">(날짜가 되면 자동 적용)</span></li>`).join('')}</ul>` : '';
  return stale + soon;
}
function sideHTML() {
  const risky = CHECKS.filter(c => c[2] && S.check[c[0]]).map(c => c[1]);
  const w = [...new Set([...risky.map(r => `세무사 확인 필요: ${r}`), ...SIDE.warn])];
  const b = [...new Set(SIDE.basis)];
  return `<h3>주의</h3><ul class="side">${w.map(x => `<li class="w">${x}</li>`).join('') || '<li>없음</li>'}</ul>
    <h3>근거</h3><ul class="side">${b.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <h3>적용 규정 (세법 ${RULE_DATE} 확인)</h3>${ruleStatus()}<ul class="side">${RULE_NOTES.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
    <p class="note">상담용 근사치입니다. 실제 신고 전 세무사 검토가 필요합니다.</p>`;
}

function compute() {
  SIDE = { warn: [], basis: [] };
  let h = '';
  try {
    h = { buy: resBuy, sell: resSell, order: resOrder, gift: resGift }[S.menu]();
  } catch (e) { h = `<p class="bad">계산 오류: ${esc(e.message)}</p>`; console.error(e); }
  $t('txRes').innerHTML = h;
  $t('txSide').innerHTML = sideHTML();
}
const $t = id => document.getElementById(id);
function renderAll() {
  $t('txLeft').innerHTML = leftHTML();
  $t('txMenu').innerHTML = MENUS.map(([k, t]) => `<button type="button" data-menu="${k}" class="${S.menu === k ? 'on' : ''}">${t}</button>`).join('');
  $t('txForm').innerHTML = formHTML();
  compute();
  fbShowUser();
}

// ================= 주소 자동 조회 =================
// 주소·동·호 → 면적, 공시가, 건물명, 오피스텔 여부, 최근 실거래
async function lookupUnit(addr, dong, ho, st) {
  const R = await lookup(addr, dong, ho);
  const expos = R.bld.expos || [];
  const jeon = expos.filter(e => String(e.exposPubuseGbCd) === '1');
  const area = jeon.reduce((s, e) => s + (+e.area || 0), 0);
  const unitUse = jeon.length ? ((jeon[0].etcPurps || '').trim() || jeon[0].mainPurpsCdNm) : (R.bld.title?.etcPurps || '');
  const offi = /오피스텔/.test(unitUse);
  const apt = R.land.apt[0];
  if (st) st.textContent = '실거래 조회 중…';
  const trades = await fetchTrades(R.pnu, R.parcelAddr, offi, area);
  return {
    area: area ? String(Math.round(area * 100) / 100) : '',
    pub: apt?.pblntfPc ? String(+apt.pblntfPc / 1e4) : '',
    name: (R.bld.title?.bldNm || '').trim() + (R.dong ? ` ${R.dong}동` : '') + (R.ho ? ` ${R.ho}호` : ''),
    offi, trades, fullAddr: [R.roadAddr, R.parcelAddr].filter(Boolean).join(' ')
  };
}
async function fetchHouse(i) {
  const h = S.houses[i];
  const st = $t('fs' + i);
  if (!h.addr) { st.textContent = '주소를 먼저 넣으세요'; return; }
  st.textContent = '조회 중…';
  try {
    const U = await lookupUnit(h.addr, h.dong, h.ho, st);
    if (!U.area && !U.pub) { st.textContent = `찾은 주소: ${U.fullAddr || '없음'} — 이 동·호 정보가 없습니다. 주소에 구 이름을 넣어 다시 시도하세요 (예: 마포구 대흥로 175)`; return; }
    if (U.area) h.area = U.area;
    if (U.pub) h.pub = U.pub;
    if (!h.name) h.name = U.name;
    if (U.offi && h.type === 'apt') h.type = 'offiRes';
    h.fullAddr = U.fullAddr;
    h.trades = U.trades;
    if (!h.value && h.trades.length) h.value = String(h.trades[0].p / 1e4);
    h._open = true;
    persist(); renderAll();
  } catch (e) { st.textContent = '조회 실패: ' + e.message; }
}
async function fetchBuy() {
  const b = S.buy;
  const st = $t('fsBuy');
  if (!b.addr) { st.textContent = '매수 주소를 먼저 넣으세요'; return; }
  st.textContent = '조회 중…';
  try {
    const U = await lookupUnit(b.addr, b.dong, b.ho, st);
    if (!U.area && !U.pub) { st.textContent = `찾은 주소: ${U.fullAddr || '없음'} — 이 동·호 정보가 없습니다. 주소에 구 이름을 넣어 다시 시도하세요 (예: 마포구 대흥로 175)`; return; }
    if (U.area) b.area = U.area;
    if (U.pub) b.pub = U.pub;
    b.offi = U.offi;
    b.unitName = U.name;
    b.fullAddr = U.fullAddr;
    b.trades = U.trades;
    if (!b.price && b.trades.length) b.price = String(b.trades[0].p / 1e4);
    persist(); renderAll();
  } catch (e) { st.textContent = '조회 실패: ' + e.message; }
}
const tradesTable = (list, cls = '') => list.length
  ? `<div class="trades ${cls}"><table><tr><th>계약일</th><th>면적</th><th>층</th><th>금액</th></tr>${list.slice(0, 15).map(t => `<tr><td>${t.d}</td><td>${t.a}</td><td>${t.f}</td><td>${W(t.p)}</td></tr>`).join('')}</table></div>`
  : `<div class="mv ${cls}">최근 6개월 같은 건물·면적 실거래 없음</div>`;
async function fetchTrades(pnu, parcelAddr, offi, area) {
  const sgg = pnu.slice(0, 5), umd = pnu.slice(5, 10), bun = pnu.slice(11, 15), ji = pnu.slice(15, 19);
  const jibun = `${+bun}${+ji ? '-' + (+ji) : ''}`;
  const umdNm = (String(parcelAddr).match(/(\S+[동가리])\s+(산\s*)?\d/) || [])[1] || '';
  const now = new Date();
  const months = [];
  for (let k = 0; k < 7; k++) { const d = new Date(now.getFullYear(), now.getMonth() - k, 1); months.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`); }
  const svc = offi ? 'RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade' : 'RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';
  const lists = await Promise.all(months.map(async ym => {
    try {
      const j = await getJson(`https://apis.data.go.kr/1613000/${svc}?serviceKey=${dataKey()}&LAWD_CD=${sgg}&DEAL_YMD=${ym}&numOfRows=1000&pageNo=1&_type=json`);
      return arr(j.response?.body?.items?.item);
    } catch (e) { return []; }
  }));
  const all = lists.flat().filter(t => {
    if (String(t.cdealType || '').trim()) return false; // 해제 거래 제외
    const same = offi ? (String(t.umdNm) === umdNm && String(t.jibun) === jibun)
      : (String(t.umdCd) === umd && String(t.bonbun) === bun && String(t.bubun) === ji);
    return same && (!area || Math.abs(+t.excluUseAr - area) <= 3);
  }).map(t => ({ d: `${t.dealYear}.${String(t.dealMonth).padStart(2, '0')}.${String(t.dealDay).padStart(2, '0')}`, a: t.excluUseAr, f: t.floor, p: M(String(t.dealAmount)) }));
  all.sort((a, b) => b.d.localeCompare(a.d));
  return all;
}

// ================= Firebase (서버 저장) =================
let fb = null, fbUser = null;
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('스크립트 로드 실패')); document.head.appendChild(s); }); }
async function fbInit() {
  if (fb) return fb;
  if (!window.GS_FIREBASE) throw new Error('Firebase 설정 없음');
  const v = '10.12.2';
  await loadScript(`https://www.gstatic.com/firebasejs/${v}/firebase-app-compat.js`);
  await loadScript(`https://www.gstatic.com/firebasejs/${v}/firebase-auth-compat.js`);
  await loadScript(`https://www.gstatic.com/firebasejs/${v}/firebase-firestore-compat.js`);
  firebase.initializeApp(window.GS_FIREBASE);
  fb = { auth: firebase.auth(), db: firebase.firestore() };
  fb.auth.onAuthStateChanged(u => { fbUser = u; fbShowUser(); });
  return fb;
}
function fbShowUser() { const el = $t('fbUser'); if (el) el.innerHTML = fbUser ? `${esc(fbUser.email)} <a href="#" data-act="logout">로그아웃</a>` : ''; }
async function fbLogin() {
  await fbInit();
  if (fb.auth.currentUser) return fb.auth.currentUser;
  const r = await fb.auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
  return r.user;
}
async function fbSave() {
  const u = await fbLogin();
  if (!S.alias) { alert('상담 별칭을 먼저 넣어주세요'); return; }
  const data = JSON.parse(JSON.stringify(S));
  data.houses.forEach(h => { delete h._open; });
  const doc = { alias: S.alias, data: JSON.stringify(data), updatedAt: firebase.firestore.FieldValue.serverTimestamp(), by: u.email };
  if (S.id) await fb.db.collection('cases').doc(S.id).set(doc);
  else { const r = await fb.db.collection('cases').add(doc); S.id = r.id; }
  persist();
  return true;
}
async function fbList() {
  await fbLogin();
  const q = await fb.db.collection('cases').orderBy('updatedAt', 'desc').limit(50).get();
  return q.docs.map(d => ({ id: d.id, ...d.data() }));
}
async function fbDelete(id) { await fbLogin(); await fb.db.collection('cases').doc(id).delete(); }
const fbErr = e => /permission|insufficient/i.test(e.message) ? '저장 권한이 없습니다. 허용된 구글 계정으로 로그인했는지, Firestore 규칙에 이 저장소가 허용됐는지 확인하세요.' : e.message;
// 다른 탭(이사정산)에서도 같은 로그인·DB를 쓰도록 공개
window.GS_FB = { init: fbInit, login: fbLogin, err: fbErr, user: () => fbUser };

// ================= 이벤트 =================
function bind(root) {
  root.addEventListener('input', e => {
    const k = e.target.getAttribute('data-k');
    if (!k) return;
    const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    setK(k, v);
    // 매수 주소가 바뀌면 이전에 불러온 건물 정보는 버림 (입력 중 화면은 그대로 두고 상태만)
    if (/^buy\.(addr|dong|ho)$/.test(k) && S.buy.fullAddr) { S.buy.fullAddr = ''; S.buy.unitName = ''; S.buy.trades = null; const s = $t('fsBuy'); if (s) s.textContent = '주소 변경됨 — 다시 불러오세요'; }
    const hm = k.match(/^houses\.(\d+)\.addr$/);
    if (hm && S.houses[+hm[1]]) S.houses[+hm[1]].fullAddr = '';
    const mv = root.querySelector(`[data-mv="${CSS_ESC(k)}"]`);
    if (mv) mv.textContent = v ? W(M(v)) : '';
    persist();
    if (k === 'gift.target') $t('txForm').innerHTML = formHTML();
    clearTimeout(bind.t); bind.t = setTimeout(compute, 150);
  });
  root.addEventListener('toggle', e => { const d = e.target; if (d.classList && d.classList.contains('tx-house')) { const h = S.houses[+d.dataset.i]; if (h) h._open = d.open; } }, true);
  root.addEventListener('click', async e => {
    const m = e.target.closest('[data-menu]');
    if (m) { S.menu = m.dataset.menu; persist(); renderAll(); return; }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const act = a.dataset.act, i = +a.dataset.i;
    if (act === 'addh') { const h = blankHouse(); h._open = true; S.houses.push(h); persist(); renderAll(); }
    else if (act === 'delh') { if (confirm('이 주택을 목록에서 뺄까요?')) { S.houses.splice(i, 1); S.order.sel = {}; persist(); renderAll(); } }
    else if (act === 'fetch') fetchHouse(i);
    else if (act === 'fetchBuy') fetchBuy();
    else if (act === 'new') { if (confirm('현재 입력을 지우고 새 상담을 시작할까요? (서버에 저장한 건 남아 있습니다)')) { S = blank(); persist(); renderAll(); } }
    else if (act === 'save') {
      a.disabled = true; const t = a.textContent; a.textContent = '저장 중…';
      try { if (await fbSave()) a.textContent = '저장됨'; } catch (err) { alert('저장 실패: ' + fbErr(err)); a.textContent = t; }
      setTimeout(() => { a.textContent = t; a.disabled = false; }, 1500);
    } else if (act === 'list') {
      const box = $t('caseList');
      box.innerHTML = '<p class="note">불러오는 중…</p>';
      try {
        const list = await fbList();
        box.innerHTML = list.length ? `<div class="tx-house" style="padding:6px 10px">${list.map(c => `<div style="display:flex;justify-content:space-between;gap:6px;font-size:13px;padding:3px 0"><a href="#" data-act="open" data-id="${c.id}">${esc(c.alias)}</a><span class="mv">${c.updatedAt ? new Date(c.updatedAt.seconds * 1000).toLocaleDateString('ko-KR') : ''} <a href="#" data-act="del" data-id="${c.id}">삭제</a></span></div>`).join('')}</div>` : '<p class="note">저장된 상담이 없습니다.</p>';
        box._list = list;
      } catch (err) { box.innerHTML = `<p class="bad" style="font-size:12px">${esc(fbErr(err))}</p>`; }
    } else if (act === 'open') {
      e.preventDefault();
      const c = ($t('caseList')._list || []).find(x => x.id === a.dataset.id);
      if (c) { S = Object.assign(blank(), JSON.parse(c.data)); S.id = c.id; persist(); renderAll(); }
    } else if (act === 'del') {
      e.preventDefault();
      if (confirm('서버에서 이 상담을 삭제할까요? 되돌릴 수 없습니다.')) { try { await fbDelete(a.dataset.id); a.closest('div').remove(); } catch (err) { alert(fbErr(err)); } }
    } else if (act === 'logout') { e.preventDefault(); if (fb) await fb.auth.signOut(); }
  });
}
const CSS_ESC = s => s.replace(/"/g, '\\"');

// ================= 탭 =================
function mount() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const wrap = document.querySelector('.wrap');
  const header = wrap.querySelector('header');
  const docBox = document.createElement('div'); docBox.id = 'tabDoc';
  while (header.nextSibling) docBox.appendChild(header.nextSibling);
  const tabs = document.createElement('nav'); tabs.className = 'tabs';
  tabs.innerHTML = '<button type="button" data-tab="doc">확인설명서</button><button type="button" data-tab="tax">세금상담</button><button type="button" data-tab="move">이사정산</button><button type="button" data-tab="lease">계약서류</button><button type="button" data-tab="list">매물장</button>';
  const moveBox = document.createElement('div'); moveBox.id = 'tabMove'; moveBox.hidden = true; // settle.js 가 채움
  const leaseBox = document.createElement('div'); leaseBox.id = 'tabLease'; leaseBox.hidden = true; // lease.js 가 채움
  const listBox = document.createElement('div'); listBox.id = 'tabList'; listBox.hidden = true; // listing.js 가 채움
  const taxBox = document.createElement('div'); taxBox.id = 'tabTax'; taxBox.hidden = true;
  taxBox.innerHTML = `<div class="tx-grid"><div class="tx-col left" id="txLeft"></div>
    <div class="tx-col"><div class="tx-menu" id="txMenu"></div><div id="txForm"></div><div id="txRes"></div></div>
    <div class="tx-col side" id="txSide"></div></div>`;
  header.after(tabs);
  tabs.after(docBox, taxBox, moveBox, leaseBox, listBox);
  bind(taxBox);
  let rendered = false;
  const TITLES = { doc: '확인설명서 조회', tax: '세금상담', move: '이사정산', lease: '임대사업자 계약서류', list: '매물장' };
  const show = t => {
    if (!TITLES[t]) t = 'doc';
    const tax = t === 'tax', move = t === 'move', lease = t === 'lease', list = t === 'list';
    docBox.hidden = t !== 'doc'; taxBox.hidden = !tax; moveBox.hidden = !move; leaseBox.hidden = !lease; listBox.hidden = !list;
    document.body.classList.toggle('taxmode', tax);
    document.body.classList.toggle('movemode', move);
    document.body.classList.toggle('leasemode', lease);
    document.body.classList.toggle('listmode', list);
    if (lease && window.GS_LEASE) window.GS_LEASE.show();
    header.querySelector('h1').textContent = TITLES[t];
    $('btnKeys').hidden = t !== 'doc';
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    if (tax && !rendered) { rendered = true; renderAll(); fbInit().catch(() => {}); }
    if (move && window.GS_MOVE) window.GS_MOVE.show();
    if (list && window.GS_LIST) { window.GS_LIST.show(); fbInit().catch(() => {}); }
    try { localStorage.setItem('gs_tab', t); } catch (e) {}
    if (location.hash !== '#' + t) history.replaceState(null, '', '#' + t);
  };
  tabs.addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) show(b.dataset.tab); });
  show((location.hash || '').slice(1) || localStorage.getItem('gs_tab') || 'doc');
}

// 테스트용으로 계산 함수 노출
window.GS_TAX = { M, W, acqTax, brokerFee, regFees, cgt, runSales, giftTax, loanCalc, adjAuto };
mount();
})();

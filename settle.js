// 이사정산 탭 — 퇴실 정산서 (보증금·월세 일할·공과금) → A4 인쇄 / PDF / 엑셀
// 입력은 브라우저에 자동 보관, '서버 저장' 시 Firestore 'moves'에 저장 (공용 계정만 접근). 키 없음.
(function () {
'use strict';
const LS = 'gs_move';
const $m = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 금액: 숫자는 원 단위 그대로. "1억 2천만", "500만" 같은 한글 단위도 허용
function N(s) {
  s = String(s ?? '').replace(/[,\s원]/g, '');
  if (!s) return 0;
  if (/[억만천]/.test(s)) {
    let t = 0, m;
    if ((m = s.match(/([\d.]+)억/))) t += m[1] * 1e8;
    if ((m = s.match(/([\d.]+)천만/))) t += m[1] * 1e7;
    else if ((m = s.match(/([\d.]+)만/))) t += m[1] * 1e4;
    if ((m = s.match(/만([\d.]+)$/))) t += +m[1];
    return Math.round(t);
  }
  return Math.round(+s.replace(/[^\d.-]/g, '') || 0);
}
const F = n => (n < 0 ? '-' : '') + Math.abs(Math.round(n)).toLocaleString('ko-KR');
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const D = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
const md = s => { const d = D(s); return `${d.getMonth() + 1}/${d.getDate()}`; };
const korDate = s => { if (!s) return ''; const d = D(s); return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`; };
const daysBetween = (a, b) => Math.round((D(b) - D(a)) / 864e5) + 1; // 양 끝 포함
const dim = s => { const d = D(s); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };

const HOW = [['dep', '보증금에서 정산'], ['sep', '별도 입금'], ['hand', '다음 세입자 인계 (합계 제외)']];
const presetItems = () => [
  { name: '관리비', amt: '', dir: '-', how: 'sep', note: '' },
  { name: '장기수선충당금', amt: '', dir: '+', how: 'dep', note: '임대인이 돌려줌' },
  { name: '전기요금', amt: '', dir: '-', how: 'sep', note: '' },
  { name: '수도요금', amt: '', dir: '-', how: 'sep', note: '' },
  { name: '도시가스', amt: '', dir: '-', how: 'sep', note: '' }
];
const blank = () => ({
  title: '', settleDate: today(), moveOut: '', landlord: '', tenant: '',
  deposit: '',
  rent: { mode: 'none', amount: '', from: '', to: '', dir: '+', div: '', round: '10', moveIn: '', pay: 'pre', manual: false },
  items: presetItems(),
  bank: { name: '', no: '', holder: '' },
  payTo: { who: '부동산', bank: '', no: '', holder: '' },
  branch: 'mapo', memo: '',
  fee: { tenant: '', tenantHow: 'dep', landlord: '' }, // 중개수수료 (부가세 별도 입력액)
  next: { name: '', bank: '', no: '' } // 인계받는 다음 세입자
});
// 지점: 사무소 이름·담당·입금 계좌 고정
const OFFICES = {
  mapo: { label: '마포그랑자이', name: '마포그랑자이(착한언니)부동산', agent: '신혜선', bank: '국민', no: '043901-04068781', holder: '신혜선' },
  sinchon: { label: '신촌자이엘라', name: '신촌자이엘라부동산공인중개사사무소', agent: '신수경', bank: '신한', no: '110-335-031811', holder: '신수경' }
};
const office = () => OFFICES[S.branch] || OFFICES.mapo;
const VAT = 0.1;
let S;
try {
  const old = JSON.parse(localStorage.getItem(LS) || 'null') || {};
  S = Object.assign(blank(), old);
  S.fee = Object.assign(blank().fee, old.fee || {});
  S.next = Object.assign(blank().next, old.next || {});
} catch (e) { S = blank(); }
const save = () => { try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} };
const getK = k => k.split('.').reduce((o, p) => o?.[p], S);
const setK = (k, v) => { const ps = k.split('.'); const last = ps.pop(); const o = ps.reduce((o, p) => o[p], S); o[last] = v; };

// ================= 계산 =================
// 입주일·퇴실일 → 마지막 달 정산 기간 (선불: 안 산 날 환급 / 후불: 산 날 공제)
function autoPeriod() {
  const r = S.rent;
  if (!r.moveIn || !S.moveOut) return { err: '입주일(계약 시작일)과 퇴실일을 넣으세요' };
  if (S.moveOut < r.moveIn) return { err: '퇴실일이 입주일보다 빠릅니다' };
  const mi = D(r.moveIn), mo = D(S.moveOut);
  const day = mi.getDate();
  const at = (y, m) => new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate()));
  let start = at(mo.getFullYear(), mo.getMonth());
  if (start > mo) start = at(mo.getFullYear(), mo.getMonth() - 1);
  if (start < mi) start = mi;
  const end = new Date(at(start.getFullYear(), start.getMonth() + 1) - 864e5);
  if (r.pay === 'pre') {
    const from = new Date(+mo + 864e5);
    if (from > end) return { err: '퇴실일이 월세 기간 마지막 날이라 정산할 날이 없습니다 (만기와 같음)' };
    return { from: ymd(from), to: ymd(end), dir: '+', cycle: `${md(ymd(start))}~${md(ymd(end))}` };
  }
  return { from: ymd(start), to: ymd(mo), dir: '-', cycle: `${md(ymd(start))}~${md(ymd(end))}` };
}
function rentCalc() {
  const r = S.rent;
  if (r.mode === 'none') return null;
  const amt = N(r.amount);
  if (!amt) return { err: '월세를 넣으세요' };
  let from, to, dir, cycle;
  if (r.manual) { from = r.from; to = r.to; dir = r.dir; if (!from || !to || to < from) return { err: '기간 시작·끝을 넣으세요' }; }
  else { const P = autoPeriod(); if (P.err) return { err: P.err }; ({ from, to, dir, cycle } = P); }
  const days = daysBetween(from, to);
  if (days > 31) return { err: `정산 기간이 ${days}일입니다. 계약 기간 전체가 아니라 마지막 달의 날짜만 넣어야 합니다.` };
  const unit = +r.round || 1;
  let raw, formula;
  if (r.mode === 'month') {
    const div = +r.div || dim(from);
    raw = amt / div * days;
    formula = `${F(amt)}/${div}일×${days}`;
  } else {
    raw = amt * 12 / 365 * days;
    formula = `${F(amt)}×12/365×${days}`;
  }
  const val = Math.floor(raw / unit) * unit;
  return { days, val, from, to, cycle, signed: dir === '+' ? val : -val, label: `${md(from)}~${md(to)} (${days}일)`, formula, kind: dir === '+' ? '월세 환급' : '월세 공제' };
}
function calc() {
  const dep = N(S.deposit);
  const R = rentCalc();
  const items = S.items.filter(it => N(it.amt)).map(it => ({ ...it, v: N(it.amt), s: (it.dir === '+' ? 1 : -1) * N(it.amt) }));
  // 중개수수료: 입력액 + 부가세 10%
  const feeOf = v => { const base = N(v); const vat = Math.round(base * VAT); return { base, vat, total: base + vat }; };
  const tFee = feeOf(S.fee.tenant), lFee = feeOf(S.fee.landlord);
  const depItems = items.filter(it => it.how === 'dep');
  const sepItems = items.filter(it => it.how === 'sep');
  const handItems = items.filter(it => it.how === 'hand');
  const base = dep + (R && !R.err ? R.signed : 0) + depItems.reduce((s, it) => s + it.s, 0); // 보증금 정산 합계
  const feeDed = tFee.base && S.fee.tenantHow !== 'sep' ? tFee.total : 0; // 임차인 수수료를 보증금에서 뺄 때
  const refund = base - feeDed;
  const sepNet = sepItems.reduce((s, it) => s + it.s, 0); // 음수 = 임차인이 낼 돈
  const handNet = handItems.reduce((s, it) => s + it.s, 0); // 음수 = 임차인이 다음 세입자에게 줄 돈
  return { dep, R, depItems, sepItems, handItems, base, feeDed, refund, sepNet, handNet, tFee, lFee };
}

// ================= 화면 =================
const CSS = `
body.movemode .wrap{max-width:1560px}
.mv-grid{display:grid;grid-template-columns:minmax(480px,1fr) 210mm;gap:18px;align-items:start}
@media (max-width:1340px){.mv-grid{grid-template-columns:1fr}.mv-form{max-width:760px}}
.mv-form{background:#fff;border:1px solid var(--line);border-radius:10px;padding:16px}
.mv-form h3{font-size:15px;margin:18px 0 8px;padding-top:12px;border-top:1px solid var(--line)}
.mv-form h3:first-of-type{border-top:0;margin-top:0;padding-top:0}
.mv-row{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 10px}
.mv-row .w2{grid-column:span 2}.mv-row .w4{grid-column:1/-1}
.mv-form label{font-size:13px;color:#444;display:block}
.mv-form label > span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:20px}
.mv-form input,.mv-form select{width:100%;height:38px;box-sizing:border-box;padding:6px 9px;font-size:15px;border:1px solid #c9ced6;border-radius:6px;font-family:inherit;background:#fff;color:#111}
.mv-form input.num{text-align:right}
.mv-form button{font-size:14px;padding:7px 12px}
.mv-item{display:grid;grid-template-columns:1.3fr 1fr 38px;gap:6px;padding:8px;margin-bottom:6px;border:1px solid var(--line);border-radius:8px;background:#fafbfc}
.mv-item select:nth-of-type(2){grid-column:2/4}
.mv-item input:nth-of-type(3){grid-column:1/-1}
.mv-btns{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px}
.mv-hint{font-size:13px;color:var(--muted);margin-top:6px;line-height:1.6}
.mv-sub{font-size:13px;font-weight:600;color:#333;margin-top:4px}
.mv-fixed{font-size:13.5px;line-height:1.5;padding:7px 10px;background:#f1f5fc;border-radius:6px;color:#223}
.mv-x{padding:0!important;height:38px;font-size:14px!important}
.mv-cases{border:1px solid var(--line);border-radius:8px;padding:6px 10px;margin-bottom:10px;max-height:280px;overflow:auto}
.mv-case{display:flex;justify-content:space-between;gap:8px;font-size:14px;padding:5px 0;border-bottom:1px dashed var(--line)}
.mv-case:last-child{border-bottom:0}
.mv-case span{color:var(--muted);font-size:13px;white-space:nowrap}
/* A4 정산서 */
.mv-paper{background:#fff;border:1px solid var(--line);box-shadow:0 1px 6px rgba(0,0,0,.06)}
.mv-sheet{width:210mm;min-height:297mm;box-sizing:border-box;padding:10mm 13mm;color:#111;font-size:12.5px}
.mv-sheet h1{text-align:center;font-size:21px;margin:0 0 6px;letter-spacing:1px}
.mv-sheet table{width:100%;border-collapse:collapse;margin:0}
.mv-sheet th,.mv-sheet td{border:1px solid #444!important;padding:6px 7px!important;font-size:12.5px!important;vertical-align:middle!important}
.mv-sheet th{background:#f1f3f6;text-align:center!important;font-weight:600}
.mv-sheet .r{text-align:right!important;white-space:nowrap}
.mv-sheet .c{text-align:center!important}
.mv-sheet .meta td{border:0!important;padding:2px 0!important}
.mv-sheet .two{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0}
.mv-sheet .cap{font-weight:700;font-size:13px;margin:0 0 4px}
.mv-sheet table.pair{margin:8px 0}
.mv-sheet .refund{border:2px solid #111;margin:8px 0}
.mv-sheet .refund .big{border:none;margin:0;padding:7px 12px}
.mv-sheet .refund .bank{border:none;border-top:1px solid #999;margin:0;padding:7px 12px}
.mv-sheet .sum{margin:6px 0 4px}
.mv-sheet .sum .st,.mv-sheet .hand .st{font-weight:700;font-size:13.5px;margin-bottom:4px}
.mv-sheet .sum .cards{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mv-sheet .sum .card{border:1.5px solid #111;display:flex;flex-direction:column}
.mv-sheet .sum .ch{background:#eef2f8;font-weight:700;font-size:13.5px;padding:5px 10px;border-bottom:1px solid #111;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.mv-sheet .sum .sg{font-size:11px;color:#666;font-weight:700;padding:5px 10px 1px}
.mv-sheet .sum .sr{display:flex;justify-content:space-between;padding:1px 10px 1px 16px;font-size:12.5px}
.mv-sheet .sum .sr em{font-style:normal;color:#777;font-size:11.5px}
.mv-sheet .sum .ct{margin-top:auto;display:flex;justify-content:space-between;align-items:center;border-top:1px solid #111;padding:6px 10px;font-weight:700;font-size:13px;background:#fff3a8;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.mv-sheet .sum .ct b{font-size:16px}
.mv-sheet .hand{margin-top:8px;border:1.5px solid #111;padding:6px 10px}
.mv-sheet .hand td,.mv-sheet .hand th{padding:4px 7px!important;font-size:12px!important}
.mv-sheet .hand .hs{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;margin-top:4px;font-size:12.5px}
.mv-sheet .hand .hs .sl{flex:0 0 46%;border-bottom:1px solid #111;padding:10px 0 3px}
.mv-sheet table.pair td.gap{border:none!important;background:none!important;padding:0!important}
.mv-sheet table.pair tr.caprow td{border:none!important;background:none!important;font-weight:700;font-size:13px!important;padding:0 0 3px!important}
.mv-sheet table.pair td,.mv-sheet table.pair th{height:24px;padding:4px 6px!important}
.mv-sheet table.pair td.muted{font-size:11px!important}
.mv-sheet .tot td{font-weight:700;background:#fafbfc}
.mv-sheet .big{margin:8px 0;border:2px solid #111;padding:8px 12px;font-size:15px;display:flex;justify-content:space-between;font-weight:700}
.mv-sheet .line{margin:6px 0;font-size:13px}
.mv-sheet .big small{display:block;font-size:11.5px;font-weight:400;color:#555;margin-top:2px}
.mv-sheet .bank{display:flex;align-items:center;gap:14px;border:1.5px solid #111;padding:9px 14px;margin:0 0 8px}
.mv-sheet .bank .bl{font-size:13px;font-weight:700;white-space:nowrap;padding-right:14px;border-right:1px solid #999}
.mv-sheet .bank .bv{font-size:18px;font-weight:700;letter-spacing:.3px}
.mv-sheet .feeacct{display:flex;align-items:center;gap:12px;background:#fff3a8;border:1.5px solid #111;padding:7px 12px;margin:5px 0 8px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.mv-sheet .feeacct .bl{font-size:13px;font-weight:700;white-space:nowrap;padding-right:12px;border-right:1px solid #999}
.mv-sheet .feeacct .bv{font-size:17px;font-weight:700;letter-spacing:.3px}
.mv-sheet table.fee{margin-bottom:2px}
.mv-sheet .sign{margin-top:12px;display:grid;grid-template-columns:1fr 1fr;gap:14px 24px}
.mv-sheet .sign div{border-bottom:1px solid #111;padding:16px 0 4px;font-size:13px}
.mv-sheet .foot{margin-top:10px;text-align:center;font-size:13px}
.mv-sheet .muted{color:#666;font-size:11.5px}
@page mvA4{size:A4;margin:0}
.mv-sheet{page:mvA4}
@media print{
  body.movemode{background:#fff!important}
  body.movemode .wrap{max-width:none;padding:0;margin:0}
  body.movemode .wrap > *:not(#tabMove),body.movemode .mv-form,body.movemode .mv-btns{display:none!important}
  body.movemode .mv-grid{display:block}
  body.movemode .mv-paper{border:0;box-shadow:none}
  body.movemode .mv-sheet{min-height:0}
}`;

function fld(label, key, o = {}) {
  const v = getK(key) ?? '';
  const cls = o.w ? ` class="${o.w}"` : '';
  let inp;
  if (o.opts) inp = `<select data-k="${key}">${o.opts.map(([a, b]) => `<option value="${a}" ${String(v) === String(a) ? 'selected' : ''}>${b}</option>`).join('')}</select>`;
  else inp = `<input data-k="${key}" type="${o.date ? 'date' : 'text'}" value="${esc(v)}" placeholder="${esc(o.ph || '')}"${o.num ? ' class="num" inputmode="numeric"' : ''}>`;
  return `<div${cls}><label><span title="${esc(label)}">${label}</span>${inp}</label></div>`;
}

const feeText = f => f.base ? `${F(f.base)} + 부가세 ${F(f.vat)} = <b>${F(f.total)}원</b>` : '부가세 10%는 자동으로 더합니다';
const rentTxt = R => !R ? '' : R.err ? R.err : `${esc(R.kind)} ${esc(R.label)} : ${esc(R.formula)} = <b>${F(R.val)}원</b>`;
function hints() {
  const C = calc(), set = (id, h) => { const e = $m(id); if (e) e.innerHTML = h; };
  set('mvFeeT', feeText(C.tFee)); set('mvFeeL', feeText(C.lFee)); set('mvRentCalc', rentTxt(C.R));
}
function formHTML() {
  const r = S.rent, O = office(), C = calc();
  const opt = (v, cur, label) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${label}</option>`;
  const items = S.items.map((it, i) => `<div class="mv-item">
      <input data-k="items.${i}.name" value="${esc(it.name)}" placeholder="항목 이름">
      <input data-k="items.${i}.amt" class="num" inputmode="numeric" value="${esc(it.amt)}" placeholder="금액">
      <button type="button" class="mv-x" data-mv="delItem" data-i="${i}" title="이 항목 삭제">✕</button>
      <select data-k="items.${i}.dir">${opt('-', it.dir, '− 임차인이 냄')}${opt('+', it.dir, '+ 임차인이 받음')}</select>
      <select data-k="items.${i}.how">${HOW.map(([a, b]) => opt(a, it.how, b)).join('')}</select>
      <input data-k="items.${i}.note" value="${esc(it.note)}" placeholder="비고 (예: 현금인계)">
    </div>`).join('');
  const feeTxt = feeText;
  return `
  <h3>기본</h3>
  <div class="mv-row">
    ${fld('지점', 'branch', { w: 'w2', opts: Object.entries(OFFICES).map(([k, o]) => [k, o.label]) })}
    <div class="w2 mv-fixed">${esc(O.name)}<br>담당 ${esc(O.agent)} · ${esc(O.bank)} ${esc(O.no)}</div>
    ${fld('물건 (제목에 들어감)', 'title', { w: 'w4', ph: '예: 행복빌라 302호' })}
    ${fld('정산일', 'settleDate', { w: 'w2', date: 1 })}
    ${fld('퇴실일', 'moveOut', { w: 'w2', date: 1 })}
    ${fld('임대인', 'landlord', { w: 'w2', ph: '성명' })}
    ${fld('임차인 (퇴실)', 'tenant', { w: 'w2', ph: '성명' })}
    ${fld('보증금', 'deposit', { w: 'w4', num: 1, ph: '10,000,000 또는 1천만' })}
  </div>
  <h3>월세 정산</h3>
  <div class="mv-row">
    ${fld('정산 방식', 'rent.mode', { w: 'w4', opts: [['none', '없음 (만기 퇴실)'], ['month', '일할 — 해당 월 일수로 나눔'], ['year', '일할 — 연 365일로 나눔']] })}
    ${r.mode === 'none' ? '' : `
    ${fld('월세', 'rent.amount', { w: 'w2', num: 1, ph: '800,000' })}
    ${fld('월세 내는 방식', 'rent.pay', { w: 'w2', opts: [['pre', '선불 — 미리 냄 (안 산 날 돌려줌)'], ['post', '후불·미납 — 산 날만큼 받음']] })}
    ${fld('입주일 (계약 시작일 · 월세 내는 날 기준)', 'rent.moveIn', { w: 'w2', date: 1 })}
    <div class="w2 mv-hint" style="align-self:end;padding-bottom:6px">퇴실일은 위 '기본'에 넣은 날짜를 씁니다${S.moveOut ? ` (${md(S.moveOut)})` : ''}</div>
    ${r.mode === 'month' ? fld('나눌 일수', 'rent.div', { w: 'w2', num: 1, ph: C.R && C.R.from ? `비우면 ${dim(C.R.from)}일` : '비우면 그 달 일수' }) : ''}
    ${fld('절사', 'rent.round', { w: 'w2', opts: [['1', '1원 단위'], ['10', '10원 미만 절사'], ['100', '100원 미만 절사']] })}
    <div class="w4 mv-fixed" id="mvRentCalc">${rentTxt(C.R)}</div>
    <label class="w4" style="display:flex;align-items:center;gap:6px;font-size:13px"><input type="checkbox" data-k="rent.manual" ${r.manual ? 'checked' : ''} style="width:auto;height:auto"> 정산 기간을 직접 입력 (자동 계산이 사무실 방식과 다를 때만)</label>
    ${r.manual ? `
    ${fld('기간 시작', 'rent.from', { w: 'w2', date: 1 })}
    ${fld('기간 끝 (포함)', 'rent.to', { w: 'w2', date: 1 })}
    ${fld('처리', 'rent.dir', { w: 'w4', opts: [['+', '+ 임차인에게 돌려줌'], ['-', '− 보증금에서 공제']] })}` : ''}`}
  </div>
  <h3>공과금·기타 정산</h3>
  ${items}
  <div style="display:flex;gap:6px;margin-top:6px"><button type="button" data-mv="addItem">+ 항목 추가</button><button type="button" data-mv="presetItems">기본 항목으로 되돌리기</button></div>
  <div class="mv-hint">· <b>보증금에서 정산</b>: 반환 보증금에 더하거나 뺍니다<br>· <b>별도 입금</b>: 임차인이 따로 입금(또는 받음)할 금액으로 모읍니다<br>· <b>다음 세입자 인계</b>: 정산서에 표시만 하고 합계에서 뺍니다</div>
  <h3>중개수수료 (부가세 10% 자동)</h3>
  <div class="mv-row">
    ${fld('임차인 부담 — 중도퇴실 (부가세 빼고)', 'fee.tenant', { w: 'w2', num: 1, ph: '없으면 비움' })}
    ${fld('처리', 'fee.tenantHow', { w: 'w2', opts: [['dep', '보증금에서 공제'], ['sep', '별도 입금']] })}
    <div class="w4 mv-hint" id="mvFeeT">${feeTxt(C.tFee)}</div>
    ${fld('임대인 부담 (부가세 빼고)', 'fee.landlord', { w: 'w2', num: 1, ph: '없으면 비움' })}
    <div class="w2 mv-hint" id="mvFeeL" style="align-self:end;padding-bottom:8px">${feeTxt(C.lFee)}</div>
  </div>
  <h3>계좌</h3>
  <div class="mv-row">
    <div class="w4 mv-sub">보증금 반환 계좌 (임차인)</div>
    ${fld('은행', 'bank.name', { ph: '신한' })}
    ${fld('계좌번호', 'bank.no', { w: 'w2' })}
    ${fld('예금주', 'bank.holder')}
    ${fld('별도 입금 받는 곳', 'payTo.who', { w: 'w2', opts: [['부동산', '부동산 (지점 계좌)'], ['임대인', '임대인']] })}
    ${S.payTo.who === '임대인' ? `
    ${fld('은행', 'payTo.bank', { w: 'w2' })}
    ${fld('계좌번호', 'payTo.no', { w: 'w2' })}
    ${fld('예금주', 'payTo.holder', { w: 'w2' })}` : `<div class="w2 mv-fixed" style="align-self:end">${esc(O.bank)} ${esc(O.no)} ${esc(O.holder)}</div>`}
  </div>
  ${C.handItems.length ? `<h3>다음 세입자 (인계)</h3>
  <div class="mv-row">
    <div class="w4 mv-hint">'다음 세입자 인계'로 고른 항목이 있어서 나타났습니다. 정산서 맨 아래에 인수 확인 서명란이 생깁니다. 인계 금액 <b>${F(Math.abs(C.handNet))}원</b> (${C.handNet < 0 ? '퇴실 임차인 → 다음 세입자' : '다음 세입자 → 퇴실 임차인'})</div>
    ${fld('성명', 'next.name', { w: 'w2' })}
    ${fld('은행', 'next.bank')}
    ${fld('계좌번호', 'next.no')}
  </div>` : ''}
  <h3>메모</h3>
  <div class="mv-row">${fld('정산서 하단에 표시', 'memo', { w: 'w4' })}</div>
  <div class="mv-hint" style="margin-top:8px">입력 내용은 이 PC 브라우저에 자동 보관됩니다. '서버 저장'을 누르면 사무실 공용 계정으로 로그인해 4명이 함께 볼 수 있게 저장됩니다 (이름·계좌 포함).</div>`;
}

const rowsL = C => {
  const rows = [['보증금', C.dep, '']];
  if (C.R && !C.R.err) rows.push([`${C.R.kind} ${C.R.label}`, C.R.signed, C.R.formula]);
  C.depItems.forEach(it => rows.push([it.name, it.s, it.note]));
  return rows;
};
// 오른쪽 표는 '임차인이 낼 돈'을 양수로 (받을 돈은 음수)
const rowsR = C => [...C.sepItems.map(it => [it.name, -it.s, it.note || '']), ...C.handItems.map(it => [it.name, -it.s, (it.note ? it.note + ' · ' : '') + '인계 (합계 제외)'])];
const officeAcct = () => { const O = office(); return `${O.bank} ${O.no} ${O.holder}`; };
function sepLine(C) {
  const t = esc(S.tenant || '임차인');
  const acct = S.payTo.who === '부동산' ? officeAcct() : [S.payTo.bank, S.payTo.no, S.payTo.holder && `예금주 ${S.payTo.holder}`].filter(Boolean).join(' ');
  if (C.sepNet < 0) return `${t} 님이 ${esc(S.payTo.who)}에 입금할 금액 <b>${F(-C.sepNet)}원</b>${acct ? ` (${esc(acct)})` : ''}`;
  if (C.sepNet > 0) return `${t} 님이 ${esc(S.payTo.who)}에서 받을 금액 <b>${F(C.sepNet)}원</b>`;
  return '';
}
// 중개수수료 표의 줄: [구분, 수수료, 부가세, 합계, 정산 방법]
function feeRows(C) {
  const rows = [];
  if (C.tFee.base) rows.push([`임차인 ${S.tenant || ''} (중도퇴실)`.replace('  ', ' '), C.tFee.base, C.tFee.vat, C.tFee.total, S.fee.tenantHow === 'sep' ? '부동산 계좌로 입금' : '보증금에서 공제']);
  if (C.lFee.base) rows.push([`임대인 ${S.landlord || ''}`.trim(), C.lFee.base, C.lFee.vat, C.lFee.total, '부동산 계좌로 입금']);
  return rows;
}
const bankText = () => [S.bank.name, S.bank.no, S.bank.holder && `예금주 ${S.bank.holder}`].filter(Boolean).join('  ');
const nextAcct = () => [S.next.bank, S.next.no, S.next.name && `예금주 ${S.next.name}`].filter(Boolean).join(' ');
// 최종 요약: 누가 누구에게 얼마 [보내는 사람, 받는 사람, 내용, 금액, 계좌]
function flows(C) {
  const t = `임차인${S.tenant ? ' ' + S.tenant : ''}`, l = `임대인${S.landlord ? ' ' + S.landlord : ''}`, o = '부동산';
  const nx = `다음 세입자${S.next.name ? ' ' + S.next.name : ''}`;
  const payAcct = S.payTo.who === '부동산' ? officeAcct() : [S.payTo.bank, S.payTo.no, S.payTo.holder && `예금주 ${S.payTo.holder}`].filter(Boolean).join(' ');
  const payWho = S.payTo.who === '부동산' ? o : l;
  const f = [];
  if (C.refund > 0) f.push([l, t, '보증금 반환', C.refund, bankText()]);
  else if (C.refund < 0) f.push([t, l, '보증금 초과 정산', -C.refund, '']);
  if (C.sepNet < 0) f.push([t, payWho, '관리비·공과금', -C.sepNet, payAcct]);
  else if (C.sepNet > 0) f.push([payWho, t, '관리비·공과금 환급', C.sepNet, bankText()]);
  if (C.tFee.base && S.fee.tenantHow === 'sep') f.push([t, o, '중개수수료·부가세', C.tFee.total, officeAcct()]);
  if (C.lFee.base) f.push([l, o, '중개수수료·부가세', C.lFee.total, officeAcct()]);
  if (C.handNet < 0) f.push([t, nx, '인계 금액', -C.handNet, nextAcct()]);
  else if (C.handNet > 0) f.push([nx, t, '인계 금액', C.handNet, bankText()]);
  // 임차인 기준 최종
  let get = 0, pay = 0;
  f.forEach(r => { if (r[1] === t) get += r[3]; if (r[0] === t) pay += r[3]; });
  // 사람별로: 받을 돈 / 보낼 돈 [내용, 상대, 금액]
  const short = s => s.split(' ')[0] === '다음' ? '다음 세입자' : s.split(' ')[0];
  const side = who => ({
    get: f.filter(r => r[1] === who).map(r => [r[2], short(r[0]), r[3]]),
    pay: f.filter(r => r[0] === who).map(r => [r[2], short(r[1]), r[3]])
  });
  const T = side(t), Lp = side(l);
  const sumOf = a => a.reduce((s, x) => s + x[2], 0);
  return { rows: f, get, pay, net: get - pay, t, l, T, L: Lp, lNet: sumOf(Lp.pay) - sumOf(Lp.get) };
}

function sheetHTML() {
  const C = calc(), O = office();
  const L = rowsL(C), R = rowsR(C);
  const n = Math.max(L.length, R.length, 4);
  const cell = (row) => row ? `<td>${esc(row[0])}</td><td class="r">${F(row[1])}</td><td class="muted">${esc(row[2])}</td>` : '<td>&nbsp;</td><td></td><td></td>';
  // 양쪽을 한 표로 그려서 줄 높이가 항상 같게
  const pair = (L, R, C) => `<table class="pair">
    <colgroup><col style="width:19.5%"><col style="width:13%"><col style="width:15%"><col style="width:2%"><col style="width:19.5%"><col style="width:13%"><col style="width:18%"></colgroup>
    <tr class="caprow"><td colspan="3">퇴실시 받을 내역 (보증금 정산)</td><td class="gap"></td><td colspan="3">퇴실시 지불해야 할 관리비 정산내역</td></tr>
    <tr><th>내용</th><th>금액</th><th>비고</th><td class="gap"></td><th>내용</th><th>금액</th><th>비고</th></tr>
    ${Array.from({ length: n }, (_, i) => `<tr>${cell(L[i])}<td class="gap"></td>${cell(R[i])}</tr>`).join('')}
    <tr class="tot"><td class="c">합계금액</td><td class="r">${F(C.base)}</td><td></td><td class="gap"></td><td class="c">총계</td><td class="r">${F(-C.sepNet)}</td><td></td></tr></table>`;
  const sl = sepLine(C), FR = feeRows(C);
  const feeTbl = FR.length ? `<div class="cap" style="margin-top:4px">중개수수료</div><table class="fee">
    <colgroup><col style="width:27%"><col style="width:15%"><col style="width:15%"><col style="width:16%"><col></colgroup>
    <tr><th>구분</th><th>수수료</th><th>부가세 (10%)</th><th>합계</th><th>정산 방법</th></tr>
    ${FR.map(f => `<tr><td>${esc(f[0])}</td><td class="r">${F(f[1])}</td><td class="r">${F(f[2])}</td><td class="r"><b>${F(f[3])}</b></td><td class="c">${esc(f[4])}</td></tr>`).join('')}
    </table><div class="feeacct"><span class="bl">중개수수료 입금 계좌</span><span class="bv">${esc(officeAcct())}</span></div>` : '';
  const FL = flows(C);
  const lines = (title, arr, to) => arr.length ? `<div class="sg">${title}</div>${arr.map(x => `<div class="sr"><span>${esc(x[0])} <em>(${esc(x[1])}${to ? '에게' : '에게서'})</em></span><b>${F(x[2])}원</b></div>`).join('')}` : '';
  const card = (name, P, total, totLabel) => `<div class="card"><div class="ch">${esc(name)}</div>
    ${lines('받을 돈', P.get, false)}${lines('보낼 돈', P.pay, true)}
    <div class="ct"><span>${totLabel}</span><b>${F(total)}원</b></div></div>`;
  const sumBox = FL.rows.length ? `<div class="sum"><div class="st">정산 요약</div><div class="cards">
    ${card(FL.t, FL.T, FL.net, FL.T.pay.length ? '실제로 남는 돈' : '받을 돈 합계')}
    ${card(FL.l, FL.L, FL.lNet, FL.L.get.length ? '실제로 보낼 돈' : '보낼 돈 합계')}
    </div></div>` : '';
  const hn = Math.abs(C.handNet);
  const handBox = C.handItems.length ? `<div class="hand"><div class="st">다음 세입자 인계 확인</div><table>
    <colgroup><col style="width:14%"><col style="width:36%"><col style="width:14%"><col></colgroup>
    <tr><th>인계 항목</th><td>${C.handItems.map(it => `${esc(it.name)} ${F(it.v)}원`).join(' · ')}</td><th>인계 금액</th><td><b>${F(hn)}원</b> <span class="muted">${C.handNet < 0 ? '(퇴실 임차인 → 다음 세입자)' : C.handNet > 0 ? '(다음 세입자 → 퇴실 임차인)' : ''}</span></td></tr>
    <tr><th>성명</th><td>${esc(S.next.name)}</td><th>은행·계좌</th><td>${esc([S.next.bank, S.next.no].filter(Boolean).join(' '))}</td></tr>
    </table><div class="hs"><span>위 금액을 인수하였음을 확인합니다.</span><span class="sl">인수자 : ${esc(S.next.name)}<span style="float:right">(서명)</span></span></div></div>` : '';
  return `<div class="mv-sheet">
    <h1>${esc(S.title || '　　　　')} 이사정산</h1>
    <table class="meta"><tr><td>정산일 : ${korDate(S.settleDate)}</td><td style="text-align:right">퇴실일 : ${korDate(S.moveOut) || '　'}</td></tr>
    <tr><td>임대인 : ${esc(S.landlord)}</td><td style="text-align:right">임차인 : ${esc(S.tenant)}</td></tr></table>
    ${sumBox}
    ${pair(L, R, C)}
    ${feeTbl}
    <div class="refund"><div class="big"><span>보증금 반환금액 (임대인 → 임차인)${C.feeDed ? `<small>정산 합계 ${F(C.base)} − 중개수수료 ${F(C.feeDed)}</small>` : ''}</span><span>${F(C.refund)}원</span></div>
    <div class="bank"><span class="bl">반환 계좌</span><span class="bv">${esc(bankText()) || '&nbsp;'}</span></div></div>
    ${C.R?.err ? `<div class="line muted">월세 정산: ${C.R.err}</div>` : ''}
    ${S.memo ? `<div class="line">비고 : ${esc(S.memo)}</div>` : ''}
    <div class="line muted" style="margin-top:10px">위 금액으로 정산하였음을 확인합니다.</div>
    <div class="sign">
      <div>반환받은 사람 (임차인) : ${esc(S.tenant)} <span style="float:right">(서명)</span></div>
      <div>임대인 : ${esc(S.landlord)} <span style="float:right">(서명)</span></div>
    </div>
    ${handBox}
    <div class="foot">${korDate(S.settleDate)}　　<b>${esc(O.name)}</b> ${esc(O.agent)}</div>
  </div>`;
}

let box, mounted = false;
function renderForm() { $m('mvForm').innerHTML = formHTML(); }
function renderSheet() { $m('mvPaper').innerHTML = sheetHTML(); }
function show() {
  if (!mounted) {
    mounted = true;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    box.innerHTML = `<div class="mv-grid"><div class="mv-form">
      <div class="mv-btns">
        <button type="button" class="primary" data-mv="print">인쇄</button>
        <button type="button" data-mv="pdf">PDF 저장</button>
        <button type="button" data-mv="xlsx">엑셀 저장</button>
        <span style="flex:1"></span>
        <button type="button" data-mv="srvSave">서버 저장</button>
        <button type="button" data-mv="srvList">불러오기</button>
        <button type="button" data-mv="new">새 정산</button>
      </div>
      <div id="mvSaved" class="mv-hint" style="margin:-4px 0 8px"></div>
      <div id="mvCases"></div>
      <div id="mvForm"></div></div><div class="mv-paper" id="mvPaper"></div></div>`;
    bind();
  }
  renderForm(); renderSheet(); savedInfo();
}

// ================= 서버 저장 (세금상담과 같은 공용 계정 로그인, Firestore 'moves') =================
const COL = 'moves';
const alias = () => [S.title || '제목 없음', S.tenant && `임차인 ${S.tenant}`, S.moveOut && `퇴실 ${S.moveOut}`].filter(Boolean).join(' · ');
function savedInfo(msg) {
  const el = $m('mvSaved'); if (!el) return;
  el.textContent = msg || (S.id ? `서버에 저장된 정산을 수정 중 (${office().label})` : '아직 서버에 저장 안 됨');
}
async function srvSave(btn) {
  if (!window.GS_FB) throw new Error('서버 저장 기능을 불러오지 못했습니다');
  if (!S.title) { alert('물건(제목)을 먼저 넣어주세요. 불러오기 목록에서 이 이름으로 찾습니다.'); return false; }
  const u = await GS_FB.login();
  const fbase = window.firebase;
  const doc = { alias: alias(), branch: S.branch, settleDate: S.settleDate || '', data: JSON.stringify(S), updatedAt: fbase.firestore.FieldValue.serverTimestamp(), by: u.email };
  const db = fbase.firestore();
  if (S.id) await db.collection(COL).doc(S.id).set(doc);
  else { const r = await db.collection(COL).add(doc); S.id = r.id; }
  save(); savedInfo();
  return true;
}
async function srvList() {
  await GS_FB.login();
  const q = await window.firebase.firestore().collection(COL).orderBy('updatedAt', 'desc').limit(100).get();
  return q.docs.map(d => ({ id: d.id, ...d.data() }));
}
function caseRow(c) {
  const d = c.updatedAt ? new Date(c.updatedAt.seconds * 1000).toLocaleDateString('ko-KR') : '';
  const br = (OFFICES[c.branch] || {}).label || '';
  return `<div class="mv-case"><a href="#" data-mv="open" data-id="${esc(c.id)}">${esc(c.alias)}</a><span>${esc(br)} · ${esc(d)} <a href="#" data-mv="del" data-id="${esc(c.id)}">삭제</a></span></div>`;
}

const fname = () => `이사정산_${(S.title || '정산서').replace(/[\\/:*?"<>|\s]+/g, '_')}_${S.settleDate || today()}`;
function doPrint() {
  const t = document.title; document.title = fname();
  window.print();
  setTimeout(() => { document.title = t; }, 1000);
}

function bind() {
  box.addEventListener('input', e => {
    const k = e.target.getAttribute('data-k'); if (!k) return;
    setK(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value); save();
    if (['rent.mode', 'rent.manual', 'moveOut', 'branch', 'payTo.who'].includes(k) || /^items\.\d+\.(how|dir)$/.test(k)) renderForm(); else hints();
    clearTimeout(bind.t); bind.t = setTimeout(renderSheet, 120);
  });
  box.addEventListener('change', e => { // 금액 칸은 쉼표로 정리
    const k = e.target.getAttribute('data-k');
    if (k && e.target.classList.contains('num') && e.target.value) { const v = N(e.target.value); e.target.value = v ? v.toLocaleString('ko-KR') : ''; setK(k, e.target.value); save(); renderSheet(); }
  });
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-mv]'); if (!b) return;
    const a = b.dataset.mv;
    if (b.tagName === 'A') e.preventDefault();
    const errMsg = err => (window.GS_FB ? GS_FB.err(err) : err.message);
    if (a === 'srvSave') {
      const t = b.textContent; b.disabled = true; b.textContent = '저장 중…';
      try { if (await srvSave(b)) b.textContent = '저장됨'; } catch (err) { alert('저장 실패: ' + errMsg(err)); }
      setTimeout(() => { b.textContent = t; b.disabled = false; }, 1500);
      return;
    }
    if (a === 'srvList') {
      const el = $m('mvCases');
      if (el.innerHTML) { el.innerHTML = ''; return; } // 다시 누르면 접기
      el.innerHTML = '<div class="mv-hint">불러오는 중…</div>';
      try {
        const list = await srvList();
        el._list = list;
        el.innerHTML = `<div class="mv-cases">${list.length ? list.map(caseRow).join('') : '<div class="mv-hint">저장된 정산이 없습니다.</div>'}</div>`;
      } catch (err) { el.innerHTML = `<div class="mv-hint" style="color:#b42318">${esc(errMsg(err))}</div>`; }
      return;
    }
    if (a === 'open' || a === 'del') {
      const el = $m('mvCases'), c = (el._list || []).find(x => x.id === b.dataset.id);
      if (!c) return;
      if (a === 'open') {
        if (!confirm(`'${c.alias}' 정산을 불러올까요? 지금 화면의 입력은 바뀝니다.`)) return;
        try { S = Object.assign(blank(), JSON.parse(c.data)); S.fee = Object.assign(blank().fee, S.fee || {}); S.next = Object.assign(blank().next, S.next || {}); S.id = c.id; } catch (err) { alert('불러오기 실패'); return; }
        save(); el.innerHTML = ''; renderForm(); renderSheet(); savedInfo();
      } else {
        if (!confirm(`'${c.alias}' 정산을 서버에서 삭제할까요? 되돌릴 수 없습니다.`)) return;
        try {
          await window.firebase.firestore().collection(COL).doc(c.id).delete();
          if (S.id === c.id) { delete S.id; save(); savedInfo(); }
          el._list = el._list.filter(x => x.id !== c.id);
          el.innerHTML = `<div class="mv-cases">${el._list.length ? el._list.map(caseRow).join('') : '<div class="mv-hint">저장된 정산이 없습니다.</div>'}</div>`;
        } catch (err) { alert('삭제 실패: ' + errMsg(err)); }
      }
      return;
    }
    if (a === 'print' || a === 'pdf') {
      if (a === 'pdf') alert("인쇄 창이 열리면 '대상(프린터)'을 'PDF로 저장'으로 바꾼 뒤 저장을 누르세요.\n파일 이름은 자동으로 채워집니다.");
      doPrint();
    } else if (a === 'xlsx') exportXlsx();
    else if (a === 'new') { if (confirm('화면의 입력을 지우고 새 정산을 시작할까요? (서버에 저장한 건 남아 있습니다)')) { S = blank(); save(); renderForm(); renderSheet(); savedInfo(); } }
    else if (a === 'addItem') { S.items.push({ name: '', amt: '', dir: '-', how: 'dep', note: '' }); save(); renderForm(); }
    else if (a === 'delItem') { S.items.splice(+b.dataset.i, 1); save(); renderForm(); renderSheet(); }
    else if (a === 'presetItems') { if (confirm('공과금 항목을 기본 5개로 되돌릴까요? (입력한 항목은 지워집니다)')) { S.items = presetItems(); save(); renderForm(); renderSheet(); } }
  });
}

// ================= 엑셀 (.xlsx 직접 생성) =================
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = crcT[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(files) { // 무압축 zip
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  for (const [name, text] of files) {
    const nb = enc.encode(name), data = enc.encode(text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), nb);
    off += 30 + nb.length + data.length;
  }
  const csize = cen.reduce((s, u) => s + u.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(e.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
const xe = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function buildXlsx() {
  const C = calc();
  const L = rowsL(C), R = rowsR(C);
  const n = Math.max(L.length, R.length, 5);
  // 스타일: 0 기본, 1 테두리, 2 테두리+굵게+회색(머리), 3 제목, 4 테두리 숫자, 5 굵게 숫자 테두리, 6 굵게, 7 테두리 굵게
  const rows = [], merges = [];
  const put = (r, c, v, s = 0) => { (rows[r] = rows[r] || [])[c] = { v, s }; };
  const col = c => 'ABCDEF'[c];
  let r = 1;
  put(r, 0, `${S.title || ''} 이사정산`, 3); merges.push(`A${r}:F${r}`); r += 2;
  put(r, 0, `정산일 : ${korDate(S.settleDate)}`); put(r, 3, `퇴실일 : ${korDate(S.moveOut)}`); r++;
  put(r, 0, `임대인 : ${S.landlord || ''}`); put(r, 3, `임차인 : ${S.tenant || ''}`); r += 2;
  const FL = flows(C);
  if (FL.rows.length) {
    put(r, 0, '정산 요약', 6); merges.push(`A${r}:F${r}`); r++;
    put(r, 0, FL.t, 2); put(r, 1, '', 2); put(r, 2, '', 2); merges.push(`A${r}:C${r}`);
    put(r, 3, FL.l, 2); put(r, 4, '', 2); put(r, 5, '', 2); merges.push(`D${r}:F${r}`); r++;
    const ls = P => [...P.get.map(x => [`받을 돈 · ${x[0]} (${x[1]}에게서)`, x[2]]), ...P.pay.map(x => [`보낼 돈 · ${x[0]} (${x[1]}에게)`, x[2]])];
    const a = ls(FL.T), b = ls(FL.L), m = Math.max(a.length, b.length);
    for (let i = 0; i < m; i++, r++) {
      put(r, 0, a[i] ? a[i][0] : '', 1); put(r, 1, '', 1); put(r, 2, a[i] ? a[i][1] : '', a[i] ? 4 : 1); merges.push(`A${r}:B${r}`);
      put(r, 3, b[i] ? b[i][0] : '', 1); put(r, 4, '', 1); put(r, 5, b[i] ? b[i][1] : '', b[i] ? 4 : 1); merges.push(`D${r}:E${r}`);
    }
    put(r, 0, FL.T.pay.length ? '실제로 남는 돈' : '받을 돈 합계', 7); put(r, 1, '', 7); put(r, 2, FL.net, 5); merges.push(`A${r}:B${r}`);
    put(r, 3, FL.L.get.length ? '실제로 보낼 돈' : '보낼 돈 합계', 7); put(r, 4, '', 7); put(r, 5, FL.lNet, 5); merges.push(`D${r}:E${r}`); r += 2;
  }
  put(r, 0, '퇴실시 받을 내역 (보증금 정산)', 6); merges.push(`A${r}:C${r}`);
  put(r, 3, '퇴실시 지불해야 할 관리비 정산내역', 6); merges.push(`D${r}:F${r}`); r++;
  ['내용', '금액', '비고', '내용', '금액', '비고'].forEach((t, c) => put(r, c, t, 2)); r++;
  for (let i = 0; i < n; i++, r++) {
    const a = L[i], b = R[i];
    put(r, 0, a ? a[0] : '', 1); put(r, 1, a ? a[1] : '', a ? 4 : 1); put(r, 2, a ? a[2] : '', 1);
    put(r, 3, b ? b[0] : '', 1); put(r, 4, b ? b[1] : '', b ? 4 : 1); put(r, 5, b ? b[2] : '', 1);
  }
  put(r, 0, '합계금액', 7); put(r, 1, C.base, 5); put(r, 2, '', 1);
  put(r, 3, '총계', 7); put(r, 4, -C.sepNet, 5); put(r, 5, '', 1); r += 2;
  const FR = feeRows(C);
  if (FR.length) {
    put(r, 0, '중개수수료', 6); merges.push(`A${r}:F${r}`); r++;
    ['구분', '수수료', '부가세 (10%)', '합계', '정산 방법', ''].forEach((t, c) => put(r, c, t, 2)); merges.push(`E${r}:F${r}`); r++;
    FR.forEach(f => { put(r, 0, f[0], 1); put(r, 1, f[1], 4); put(r, 2, f[2], 4); put(r, 3, f[3], 5); put(r, 4, f[4], 7); put(r, 5, '', 1); merges.push(`E${r}:F${r}`); r++; });
    put(r, 0, '중개수수료 입금 계좌', 7); put(r, 1, officeAcct(), 8); merges.push(`B${r}:F${r}`); ['', '', '', ''].forEach((_, k) => put(r, 2 + k, '', 8)); r += 2;
  }
  put(r, 0, '보증금 반환금액 (임대인 → 임차인)' + (C.feeDed ? `  ※ 정산 합계 ${F(C.base)} − 중개수수료 ${F(C.feeDed)}` : ''), 7); merges.push(`A${r}:C${r}`); put(r, 1, '', 1); put(r, 2, '', 1);
  put(r, 3, C.refund, 5); merges.push(`D${r}:F${r}`); put(r, 4, '', 1); put(r, 5, '', 1); r++;
  put(r, 0, '보증금 반환 계좌', 7); put(r, 1, bankText(), 8); merges.push(`B${r}:F${r}`); ['', '', '', ''].forEach((_, k) => put(r, 2 + k, '', 8)); r++;
  if (S.memo) { put(r, 0, `비고 : ${S.memo}`); merges.push(`A${r}:F${r}`); r++; }
  r++;
  put(r, 0, '위 금액으로 정산하였음을 확인합니다.'); merges.push(`A${r}:F${r}`); r += 2;
  put(r, 0, `반환받은 사람 (임차인) : ${S.tenant || ''}        (서명)`); merges.push(`A${r}:C${r}`);
  put(r, 3, `임대인 : ${S.landlord || ''}        (서명)`); merges.push(`D${r}:F${r}`); r += 2;
  if (C.handItems.length) {
    put(r, 0, '다음 세입자 인계 확인', 6); merges.push(`A${r}:F${r}`); r++;
    put(r, 0, '인계 항목', 2); put(r, 1, C.handItems.map(it => `${it.name} ${F(it.v)}원`).join(' · '), 1); merges.push(`B${r}:F${r}`); [2, 3, 4, 5].forEach(c => put(r, c, '', 1)); r++;
    put(r, 0, '성명', 2); put(r, 1, S.next.name || '', 1); put(r, 2, '', 1); merges.push(`B${r}:C${r}`);
    put(r, 3, '인계 금액', 2); put(r, 4, Math.abs(C.handNet), 5); put(r, 5, C.handNet < 0 ? '퇴실 임차인 → 다음 세입자' : '다음 세입자 → 퇴실 임차인', 1); r++;
    put(r, 0, '은행', 2); put(r, 1, S.next.bank || '', 1); put(r, 2, '', 1); merges.push(`B${r}:C${r}`);
    put(r, 3, '계좌번호', 2); put(r, 4, S.next.no || '', 1); put(r, 5, '', 1); merges.push(`E${r}:F${r}`); r++;
    put(r, 0, '위 금액을 인수하였음을 확인합니다.'); merges.push(`A${r}:C${r}`);
    put(r, 3, `인수자 : ${S.next.name || ''}        (서명)`); merges.push(`D${r}:F${r}`); r += 2;
  }
  put(r, 0, korDate(S.settleDate)); merges.push(`A${r}:F${r}`); r++;
  put(r, 0, `${office().name} ${office().agent}`, 6); merges.push(`A${r}:F${r}`);
  const center = new Set();
  const sheetRows = rows.map((cells, ri) => cells ? `<row r="${ri}">${cells.map((c, ci) => {
    if (!c) return '';
    const ref = col(ci) + ri;
    if (typeof c.v === 'number') return `<c r="${ref}" s="${c.s}"><v>${c.v}</v></c>`;
    return `<c r="${ref}" s="${c.s}" t="inlineStr"><is><t xml:space="preserve">${xe(c.v)}</t></is></c>`;
  }).join('')}</row>` : '').join('');
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="2" width="14" customWidth="1"/><col min="3" max="3" width="20" customWidth="1"/><col min="4" max="4" width="20" customWidth="1"/><col min="5" max="5" width="13" customWidth="1"/><col min="6" max="6" width="20" customWidth="1"/></cols>
<sheetData>${sheetRows}</sheetData>
<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>
<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="1"/></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0"/></numFmts>
<fonts count="4"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="18"/><name val="맑은 고딕"/></font><font><b/><sz val="14"/><name val="맑은 고딕"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF1F3F6"/></patternFill></fill></fills>
<borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders>
<cellStyleXfs count="1"><xf/></cellStyleXfs>
<cellXfs count="9">
<xf/>
<xf borderId="1" applyBorder="1"><alignment vertical="center"/></xf>
<xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf fontId="2" applyFont="1" applyAlignment="1"><alignment horizontal="center"/></xf>
<xf numFmtId="164" borderId="1" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="164" fontId="1" borderId="1" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right"/></xf>
<xf fontId="1" applyFont="1"/>
<xf fontId="1" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
<xf fontId="3" borderId="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf>
</cellXfs></styleSheet>`;
  const blob = zip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="이사정산" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', styles],
    ['xl/worksheets/sheet1.xml', sheet]
  ]);
  return blob;
}
function exportXlsx() {
  const blob = buildXlsx();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = fname() + '.xlsx';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

window.GS_MOVE = { show, calc, rentCalc, N, _state: () => S, buildXlsx };
box = $m('tabMove');
if (box && !box.hidden) show(); // #move 로 바로 들어온 경우
})();

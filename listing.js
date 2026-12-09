// 매물장 탭 — 네이버 부동산 매물 목록을 붙여넣으면 단지별로 정리하고, 전날과 비교해 신규·가격변동·사라짐(거래 추정)을 보여준다.
// 동호수 배치도(동·라인·타입·향)를 넣어 두면 호수를 추정한다. 실거래가(국토부)와 맞춰 '거래 확인'까지 표시.
// 저장: 브라우저(localStorage) 자동 + '서버 저장' 시 Firestore 'listbook' (세금상담과 같은 로그인).
// 네이버를 자동으로 긁어오지 않는다 — 사람이 화면을 복사해 붙여넣는 방식만 쓴다.
(function () {
'use strict';
const LS = 'gs_list';
const COL = 'listbook';
const OUR_NAME = /착한언니|신촌자이엘라/; // 우리 부동산 (마포그랑자이 착한언니 · 오피스텔 신촌자이엘라)
const $l = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const nz = s => String(s || '').replace(/\s+/g, '');

// 단지 (순서 = 화면 순서). lawd: 실거래 조회용 시군구 코드
const DEFAULT_CX = [
  { id: 'grang', name: '마포그랑자이', lawd: '11440' },
  { id: 'presti', name: '마포프레스티지자이', lawd: '11440' },
  { id: 'classy', name: '마포더클래시', lawd: '11440' },
  { id: 'raemian', name: '마포래미안푸르지오', lawd: '11440' },
  { id: 'ipark', name: '마포아이파크포레', lawd: '11440' },
  { id: 'opi', name: '오피스텔', lawd: '11440' } // 오피스텔: 단지 구분 없이 건물별로 묶어서
];
const isOpi = c => !!c && c.id === 'opi';
// 오피스텔 탭에서 뺄 건물 (주상복합 아파트 등). 건물 묶음 머리의 「빼기」로 더하고, 표 위 「뺀 건물」에서 되살림
const OPI_EX = ['혜우'];
const exBlds = c => (c && c.exBld) || OPI_EX;
const isExBld = (c, dong) => exBlds(c).some(b => bldSame(b, bldBase(dong)));
// 오피스텔은 dong 자리에 건물 이름이 들어감 → '107동' / '신촌르메이에르 A동'
const DN = d => { d = String(d || ''); return !d ? '' : /[가-힣]{2}/.test(d) ? d : d + '동'; };
const bldBase = d => String(d || '').replace(/\s+[A-Za-z]?\d*[A-Za-z]?동$/, '').trim();
const bldSame = (a, b) => { a = nz(a).replace(/오피스텔$/, ''); b = nz(b).replace(/오피스텔$/, ''); return !!a && !!b && (a === b || (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a)))); };
const TORD_OPI = { 전세: 0, 월세: 1, 매매: 2 };
// 예전 이름·다른 표기 (네이버·국토부 실거래에서 이 이름이 나와도 같은 단지로 본다)
const OLD_NAMES = { grang: ['신촌그랑자이'] };
// 기본 동호수 배치도 (사무실 배치도 사진에서 옮김 · 전용면적 타입). 「동호수 배치도」에서 고치면 그게 우선.
const DEFAULT_LAYOUT = {
  grang: `84C 분리형투룸
# 마포그랑자이 (사무실 배치도 사진 기준)
101동 5호 84A 남서
101동 4호 84B 남동
101동 3호 84A 남동
101동 2호 59A 남동
101동 1호 59B 남동
101동 1호 112B 남동
102동 4호 84B 남서
102동 3호 84A 남서
102동 2호 84C 남동
102동 1호 84A 남동
104동 5호 84A 남서
104동 4호 84B 남동
104동 3호 84A 남동
104동 2호 84A 남동
104동 1호 84B 남동
105동 5호 59B 남서
105동 4호 59A 남서
105동 3호 96 남서
105동 2호 84B 남동
105동 1호 84A 남동
105동 4호 112B 남서
106동 4호 59A 남서
106동 3호 59A 남서
106동 2호 84C 남동
106동 1호 84A 남동
106동 1호 112C 남동
107동 4호 59B 남서
107동 3호 59A 남서
107동 2호 84C 남동
107동 1호 84A 남동
107동 1호 112C 남동
108동 4호 84A 남서
108동 3호 84C 남동
108동 2호 59A 남동
108동 1호 59B 남동
108동 1호 112B 남동
109동 4호 84A 남서
109동 3호 84C 남동
109동 2호 59A 남동
109동 1호 59B 남동
109동 1호 112B 남동
110동 6호 59A 남서
110동 5호 59A 남서
110동 4호 59B 남동
110동 3호 59A 남동
110동 2호 59A 남동
110동 1호 59B 남동
110동 5호 112A 남서
111동 5호 59B 남서
111동 4호 59A 남서
111동 3호 84A 남서
111동 2호 84B 남동
111동 1호 84A 남동
111동 4호 112B 남서
201동 4호 84A 남
201동 3호 84A 남
201동 2호 84D 남
201동 1호 59A 동
202동 4호 84A 남
202동 3호 84A 남
202동 2호 84D 남
202동 1호 59A 동
203동 4호 84A 남
203동 3호 84A 남
203동 2호 59B 남
203동 1호 59A 동`,
  presti: `# 마포프레스티지자이 (사무실 배치도 사진 기준)
101동 1,2호 84E 남
101동 3,4호 84D 남서
101동 5호 84C 서
101동 1호 114D 남
101동 3호 114C 남서
102동 1,2호 59A 남동
102동 3호 59B 남서
102동 4호 59A 남서
104동 1,2호 59F 남동
104동 3호 59B 남
104동 4호 59A 남
105동 1호 84A 남
105동 2호 84B 남서
105동 3,4,5호 84E 남서
105동 2호 114E 남서
105동 4호 114D 남서
106동 1호 114B 남
106동 2,3호 84D 남서
106동 4,5호 59F 서
106동 2호 114C 남서
107동 1호 114B 남
107동 2,3호 84D 남서
107동 4호 84C 서
107동 2호 114C 남서
108동 1호 84A 남
108동 2호 84B 남서
108동 3,4호 84E 남서
108동 5호 84B 남서
108동 2,4호 114E 남서
109동 1호 59A 남동
109동 2호 59G 남서
109동 3호 59F 남서
109동 4,5호 59F 남
110동 1,2호 59A 남동
110동 3호 59B 남서
110동 4호 59A 남서
110동 5,6호 59F 남
111동 1호 84A 남
111동 2호 84B 남서
111동 3호 84E 남서
111동 4,5호 114A 남서
111동 2호 114E 남서
111동 4호 114F 남서
112동 1,2호 84E 남
112동 3,4호 84D 남서
112동 5호 84C 서
112동 1호 114D 남
112동 3호 114C 남서
113동 1,2호 59F 남동
113동 3호 59A 남서
113동 4,5호 42A 남
113동 6호 39B 남
203동 1호 59F 남동
203동 2호 59G 남동
203동 3,4호 59E 남서
301동 1호 59C 남
301동 2,3호 59D 남서
301동 4호 59C 서
302동 1호 59C 남
302동 2,3호 59D 남서
302동 4,5호 59F 동`,
  classy: `# 마포더클래시 (사무실 배치도 사진 기준 · 향 표시 없음)
101동 1,2,3,4,5,6,7호 43B
101동 8,9,10호 43A
101동 11호 32
101동 12호 49
101동 13호 54
102동 1호 59A
102동 2,3호 59B
102동 4호 59A
103동 1호 84A
103동 2호 84B2
103동 3호 84B1
103동 4호 84A
104동 1호 84A
104동 2호 84B2
104동 3호 84B1
104동 4호 84A
105동 1호 59E
105동 2,3호 59D
105동 4,5호 59A
106동 1호 59C
106동 2,3호 59D
106동 4호 59C
107동 1호 84A
107동 2호 84B2
107동 3호 84B1
107동 4호 84A
108동 1호 84A
108동 2호 84B2
108동 3호 84B1
108동 4호 84A
109동 1호 59A
109동 2,3호 59B
109동 4호 59A
110동 1,2,3호 59C
110동 4,5호 59A
111동 1,2,3호 59C
112동 1,2호 59A
112동 3,4호 59C
113동 1,2,3호 59C
114동 1,2,3,4,5,6호 43B
201동 1호 59E
201동 2,3호 59D
201동 4,5호 59A
202동 1호 59E
202동 2,3호 59D
202동 4호 59C
203동 1,2,3,4,5호 43A
203동 6호 49
203동 7호 54`,
  ipark: `# 마포아이파크포레 (사무실 배치도 사진 기준 · 향 표시 없음)
101동 1,2,3호 84A
101동 4호 84C
101동 5호 84B
102동 1호 84D
102동 2호 84C
102동 3호 84B
102동 4,5호 84A
103동 1,2호 59A
103동 3호 84A
103동 4호 84C
103동 5,6,7호 84B
104동 1호 111A
104동 2,3호 111B
104동 4호 84B
104동 5호 84C
104동 1,2,3호 137A
105동 1호 84B
105동 2호 84C
105동 3호 84B
105동 4호 84D
106동 1,2,3호 59B
106동 4,5호 59A
107동 1,2호 59A
107동 3,4호 59B
107동 5,6,7호 59A`
};

// ================= 가격 =================
// "19억 5,000" → 195000 (만원), "9,500" → 9500, "1억/300" → {dep, rent}
function man(s) {
  s = String(s || '').replace(/[,\s]/g, '');
  if (!s) return 0;
  let t = 0, m;
  if ((m = s.match(/([\d.]+)억/))) { t += Math.round(m[1] * 1e4); s = s.slice(s.indexOf('억') + 1); }
  if (s) t += +s.replace(/[^\d.]/g, '') || 0;
  return t;
}
function parsePrice(txt) {
  txt = String(txt).replace(/변동(하락|상승)?내역\s*보기/, '').trim();
  const [a, b] = txt.split('~').map(x => x.trim());
  if (/\//.test(a)) { // 월세 보증금/월세
    const [d, r] = a.split('/');
    return { min: man(d), max: man(d), rent: man(r) };
  }
  const min = man(a), max = b ? man(b) : min;
  return { min, max, rent: 0 };
}
const W = v => { // 만원 → "19억 5,000"
  if (!v) return '';
  const e = Math.floor(v / 1e4), r = v % 1e4;
  return (e ? e + '억' : '') + (r ? (e ? ' ' : '') + r.toLocaleString('ko-KR') : '');
};
const priceText = u => (u.trade === '월세' ? `${W(u.min)}/${u.rent}` : (u.max > u.min ? `${W(u.min)} ~ ${W(u.max)}` : W(u.min)));

// ================= 붙여넣기 해석 =================
const RX = {
  // "마포래미안푸르지오 307동", "마포프레스티지자이 105동", 오피스텔은 동 없이 이름만 나오기도 함
  head: /^(.+?)\s*([A-Za-z]?\d+(?:-\d+)?[A-Za-z]?)동$/,
  price: /^(매매|전세|월세|단기임대)\s*(\d.*)$/,
  // 예전 화면: "80E㎡ (전용59.97E)"  /  새 화면: "112E/84m²", "35/23m²"
  area: /(\d+(?:\.\d+)?)([A-Z]+\d?|)\s*(?:㎡|m²)?\s*\(\s*전용\s*([\d.]+)([A-Z]+\d?|)\s*\)/,
  area2: /(\d+(?:\.\d+)?)([A-Z]+\d?|)\s*\/\s*(\d+(?:\.\d+)?)([A-Z]+\d?|)\s*(?:㎡|m²|m2)/,
  // "15/21층", "중/21층", "중층/21층", "중층", "15층"
  floor: /^(저|중|고|\d+|B\d+)층?\s*(?:\/\s*(\d+)\s*층|층)$/,
  dir: /^(남|북|동|서|남동|남서|북동|북서)향/,
  date: /(확인매물|등록)\s*(\d{2,4})\.(\d{1,2})\.(\d{1,2})/,
  cnt: /중개사\s*(\d+)\s*곳/,
  agency: /(공인중개|중개법인|중개사무소|부동산중개)/,
  url: /fin\.land\.naver\.com\/articles\/(\d+)/
};
const KINDS = /^(아파트분양권|오피스텔분양권|아파트|오피스텔|분양권|재건축|주상복합|도시형생활주택)\s*/;
const TAGS = /^(집주인|현장|관심매물|이미지\s*\d+\s*개|VR|NEW|새로운)\s*/;
function cleanLine(l) {
  return l.replace(/\[[^\]]*\]\([^)]*\)/g, ' ') // 마크다운 링크 제거
    .replace(/^[\s*•\-·]+/, '').replace(/^관심매물\s*/, '').trim();
}
// 텍스트 → 매물 광고 목록 (광고 1건 = 1개). 한 줄에 정보가 여러 개 붙어 있어도("아파트112E/84m², 12/27층, 남서향") 읽는다.
function parseText(text, cxList, opi) {
  // 브라우저에서 바로 복사하면 칸이 붙어 나옴 ('오피스텔31A2㎡ (전용18.42A2)5/18층북서향', '확인매물 2026.12.08스타게이트공인중개사사무소선방') → 줄을 나눠 준다
  text = String(text)
    // 매물 하나가 통째로 한 줄일 때: 매물 경계·가격·종류·설명을 먼저 나눈다
    .replace(/(펼치기|보러가기)(?=\S)/g, '$1\n')
    .replace(/(\S)(관심매물|매물 보러가기|이미지\s*\d+\s*개|중개사\s*\d+\s*곳에서)/g, '$1\n$2')
    .replace(/([동\dA-Za-z)#구룸텔])(매매|전세|월세|단기임대) ?(?=\d)/g, '$1\n$2 ')
    .replace(/(\d|억|보기)(아파트분양권|오피스텔분양권|아파트|오피스텔|단독\/다가구|원룸|주상복합|도시형생활주택)(?=[\d\s]|$)/gm, '$1\n$2')
    .replace(/([향층])(["“])/g, '$1\n$2')
    .replace(/(["“][^"“”\n]{2,}["”])(?=\S)/g, '$1\n')
    .replace(/(\S)(확인매물|등록)\s*(\d{2,4}\.\d{1,2}\.\d{1,2})/g, '$1\n$2 $3')
    .replace(/((?:확인매물|등록) \d{2,4}\.\d{1,2}\.\d{1,2})(?=[^\s\d])/g, '$1\n')
    .replace(/([향층)])(집주인)/g, '$1\n$2')
    .replace(/(\))\s*((?:\d{1,3}|저|중|고|B\d)\/\d{1,3}층)/g, '$1\n$2')
    .replace(/((?:\d|[저중고])\/\d{1,3}층|[저중고]층)\s*((?:남동|남서|북동|북서|남|북|동|서)향)/g, '$1\n$2')
    .replace(/(공인중개사사무소|부동산중개센터|중개사무소)(?=[^\s)])/g, '$1\n');
  const names = (cxList || []).map(c => nz(c.name)).filter(Boolean);
  const alias = {}; (cxList || []).forEach(c => (OLD_NAMES[c.id] || []).concat(String(c.aliases || '').split(',')).map(nz).filter(Boolean).forEach(a => { alias[a] = nz(c.name); }));
  const out = [];
  let cur = null, pendingOwner = false;
  const push = () => { if (cur && cur.trade && cur.type) out.push(cur); cur = null; };
  const start = (name, dong, url) => {
    push();
    const nm = nz(name);
    const old = Object.keys(alias).find(a => nm.includes(a));
    const cx = opi ? '오피스텔' : names.find(n => nm.includes(n) || (nm.length >= 3 && n.includes(nm))) || (old && alias[old]) || nm;
    cur = { cxName: cx, dong: opi ? (String(name).trim() + (dong ? ' ' + String(dong).toUpperCase() + '동' : '')) : String(dong || '').toUpperCase(), trade: '', min: 0, max: 0, rent: 0, type: '', supply: 0, excl: 0, floor: null, band: '', total: 0, dir: '', desc: '', date: '', confirmed: false, owner: pendingOwner, agency: '', count: 1, url: url || '' };
    pendingOwner = false; inQ = false;
  };
  const part = p => { // 쉼표로 나눈 조각 하나 해석. 알아들으면 true
    let m;
    p = p.trim();
    if (!p) return true;
    if ((m = p.match(RX.price)) && !cur.trade) { cur.trade = m[1]; Object.assign(cur, parsePrice(m[2])); return true; }
    const km = p.match(KINDS); if (km && !cur.kind) cur.kind = km[1].trim(); // 아파트·오피스텔·원룸…
    const q = p.replace(KINDS, '');
    if (km && !q) return true;
    if ((m = q.match(RX.area)) || (m = q.match(RX.area2))) {
      cur.supply = Math.round(+m[1]); cur.type = cur.supply + (m[2] || m[4] || ''); cur.excl = +m[3]; return true;
    }
    // 네이버가 평으로 보여 줄 때: "오피스텔18평 (전용8)", "아파트34평A (전용25평)" → ㎡로 바꿔 둔다 (평은 정수라 ±1.6㎡ 오차)
    if ((m = q.match(/(\d+(?:\.\d+)?)\s*평\s*([A-Z]+\d?|)\s*\(\s*전용\s*([\d.]+)\s*평?\s*([A-Z]+\d?|)\s*\)/))) {
      cur.supply = Math.round(+m[1] * 3.3058); cur.type = m[1] + '평' + (m[2] || m[4] || ''); cur.excl = Math.round(+m[3] * 3.3058 * 100) / 100; cur.py = true; return true;
    }
    if ((m = p.match(RX.floor))) { cur.total = +m[2] || cur.total || 0; if (/^\d+$/.test(m[1])) cur.floor = +m[1]; else if (/^[저중고]$/.test(m[1])) cur.band = m[1]; else cur.band = '저'; return true; }
    if ((m = p.match(RX.dir))) { if (!cur.dir) cur.dir = m[1]; return true; }
    if ((m = p.match(RX.date))) { const y = m[2].length === 2 ? '20' + m[2] : m[2]; cur.date = `${y}-${pad(+m[3])}-${pad(+m[4])}`; cur.confirmed = m[1] === '확인매물'; return true; }
    if ((m = p.match(RX.cnt))) { cur.count = +m[1]; return true; }
    if (p === '집주인') { cur.owner = true; return true; }
    return false;
  };
  // 오피스텔: 건물 이름 줄 다음에 바로 '전세 2억' 같은 가격 줄이 온다 → 가격 줄 앞 줄을 건물 이름으로
  const nameLike = l => l && l.length <= 40 && /[가-힣A-Za-z]{2,}/.test(l) && !RX.price.test(l) && !/^["“]/.test(l) && !KINDS.test(l + ' ') && !RX.agency.test(l) && !/층|㎡|m²|향$|매물|중개|등록|보기|광고|지도|비교|펼치기|확인|이미지|집주인|분양/.test(l);
  let prevLine = '', inQ = false, qbuf = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const urlM = raw.match(RX.url);
    let l = cleanLine(raw);
    if (!l) { if (cur && urlM && !cur.url) cur.url = urlM[1]; continue; }
    // 줄 앞에 붙은 표시(집주인·현장 등)를 떼어 낸다. 집주인 표시는 바로 뒤 매물 것으로 본다
    let tagOwner = false, t;
    while ((t = l.match(TAGS)) && t[0].length < l.length) { if (t[1] === '집주인') tagOwner = true; l = l.slice(t[0].length).trim(); }
    let m;
    if (opi && RX.price.test(l) && (!cur || cur.trade)) {
      start(nameLike(prevLine) ? prevLine : '건물명 없음', '', urlM && urlM[1]);
      if (tagOwner) cur.owner = true;
    }
    prevLine = l;
    if ((m = l.match(RX.head)) && /[가-힣]{2,}/.test(m[1]) && !/분양|광고|비교|매물|중개사|층$/.test(m[1])) {
      if (tagOwner) pendingOwner = true;
      start(m[1], m[2], urlM && urlM[1]);
      continue;
    }
    // 동 없는 오피스텔: 등록된 단지 이름만 있는 줄
    const nl = nz(l);
    if (!opi && (names.some(n => nl === n) || (cur === null && names.some(n => nl === n)))) {
      if (tagOwner) pendingOwner = true;
      start(l, '', urlM && urlM[1]);
      continue;
    }
    if (tagOwner && cur && !cur.date) cur.owner = true;
    if (!cur) continue;
    if (urlM && !cur.url) cur.url = urlM[1];
    // 설명이 따옴표 줄 사이에 여러 줄로 올 때: "\n설명\n"
    if (/^["“”]$/.test(l)) { if (inQ) { if (qbuf.length) cur.desc = qbuf.join(' ').trim(); inQ = false; } else { inQ = true; qbuf = []; } continue; }
    if (inQ) { if (qbuf.length < 6) qbuf.push(l); else inQ = false; continue; }
    if (/^["“]/.test(l)) { cur.desc = l.replace(/^["“]|["”]$/g, ''); continue; }
    if (!cur.agency && RX.agency.test(l) && !/등록했어요|보러가기|협회/.test(l)) { cur.agency = l; continue; }
    const parts = l.split(/\s*[,，](?!\d{3})\s*|\s*·\s*/); // "19억 5,000"의 쉼표는 자르지 않음
    const hit = parts.map(part);
    // 층·향이 다른 글자와 붙어 나와도 찾아낸다 (예: '25m² 12/22층 남향', '저층 · 남동향(거실)')
    if (cur.trade && !cur.floor && !cur.band) { const f = l.match(/(?:^|[^\d/])(저|중|고|\d{1,3}|B\d)층?\s*\/\s*(\d{1,3})\s*층/) || l.match(/(?:^|[\s,·])(저|중|고|\d{1,2})층(?:$|[\s,·(])/); if (f) { cur.total = +f[2] || cur.total || 0; if (/^\d+$/.test(f[1])) cur.floor = +f[1]; else cur.band = /^[저중고]$/.test(f[1]) ? f[1] : '저'; hit.push(true); } }
    if (cur.trade && !cur.dir && !/^["“]/.test(l)) { const d = l.match(/(?:^|[\s,·()층])(남동|남서|북동|북서|남|북|동|서)향/); if (d) { cur.dir = d[1]; hit.push(true); } }
    if (!hit.some(Boolean) && /^[^\d]{6,}$/.test(l) && !cur.desc && cur.trade && !RX.agency.test(l) && !/부동산|등록|펼치기|보기|보러가기|이미지|아실|알터|텐컴즈|뱅크|이실장/.test(l)) cur.desc = l;
  }
  push();
  return out;
}

// ================= 같은 집 묶기 =================
// 층이 '저/중/고'로만 나온 광고는 같은 동·타입·향의 숫자 층 광고 중 범위에 맞는 게 하나뿐이면 같은 집으로 본다.
function bandOf(f, total) {
  if (!f || !total) return '';
  const r = f / total;
  return r <= 1 / 3 ? '저' : r <= 2 / 3 ? '중' : '고';
}
function bandFits(band, f, total) { // 경계 한 층씩은 여유
  if (!total) return true;
  const lo = Math.floor(total / 3), hi = Math.ceil(total * 2 / 3);
  if (band === '저') return f <= lo + 1;
  if (band === '중') return f >= lo && f <= hi + 1;
  if (band === '고') return f >= hi - 1;
  return false;
}
const baseKey = a => [a.trade, a.dong, a.type, a.dir].join('|');
function mergeAds(ads) {
  const units = new Map();
  const add = (k, a) => {
    let u = units.get(k);
    if (!u) {
      u = { k, cxName: a.cxName, py: a.py || undefined, kind: a.kind || undefined, trade: a.trade, dong: a.dong, type: a.type, supply: a.supply, excl: a.excl, dir: a.dir, floor: a.floor, band: a.floor ? bandOf(a.floor, a.total) : a.band, total: a.total, min: a.min, max: a.max, rent: a.rent, agencies: [], count: 0, ads: 0, desc: [], urls: [], date: '', owner: false, ours: false, guess: false };
      units.set(k, u);
    }
    u.min = Math.min(u.min || a.min, a.min); u.max = Math.max(u.max, a.max); u.rent = u.rent || a.rent;
    if (a.agency && !u.agencies.includes(a.agency)) u.agencies.push(a.agency);
    // 중개사별 가격 (최저가·최고가 올린 곳을 알기 위해)
    if (a.agency && a.min) { u.offers = u.offers || []; if (!u.offers.some(o => o.ag === a.agency && o.p === a.min)) u.offers.push({ ag: a.agency, p: a.min, r: a.rent || 0, d: a.date || '' }); }
    u.count = Math.max(u.count, a.count); u.ads++;
    if (a.desc && !u.desc.includes(a.desc)) u.desc.push(a.desc);
    if (a.url && !u.urls.includes(a.url)) u.urls.push(a.url);
    if (a.date > u.date) u.date = a.date;
    u.owner = u.owner || a.owner;
    if (OUR_NAME.test(a.agency)) u.ours = true;
    return u;
  };
  const banded = [];
  for (const a of ads) {
    if (a.floor) add(baseKey(a) + '|' + a.floor, a);
    else banded.push(a);
  }
  for (const a of banded) {
    const cands = [...units.values()].filter(u => baseKey(u) === baseKey(a) && u.floor && bandFits(a.band, u.floor, a.total || u.total));
    if (cands.length === 1) { add(cands[0].k, a).guess = true; continue; }
    add(baseKey(a) + '|' + a.band + '?', a);
  }
  return [...units.values()];
}

// ================= 동호수 배치도 → 호수 추정 =================
// 한 줄에 하나: "307동 1호 80E 남향"  /  "307 1,2 80E 남"  (향은 생략 가능)
function parseLayout(text) {
  const rows = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const l = raw.replace(/#.*/, '').trim();
    if (!l) continue;
    const p = l.split(/[\s\t]+/);
    if (p.length < 3 || /단지$/.test(p[0]) || /분리형/.test(l)) continue;
    const dong = p[0].replace(/동$/, '').toUpperCase();
    if (!/\d/.test(dong)) continue;
    const lines = p[1].replace(/호(라인)?$/, '').split(/[,·/]/).map(x => +x).filter(Boolean);
    const type = p[2].replace(/㎡/, '').toUpperCase();
    const dir = (p[3] || '').replace(/향$/, '');
    lines.forEach(line => rows.push({ dong, line, type, dir }));
  }
  return rows;
}
// 단지 안의 1단지·2단지: 배치도에 "1단지 101~110, 115동" 처럼 적으면 동으로 나눔
function subMap(c) {
  const t = c.layout && c.layout.trim() ? c.layout : (DEFAULT_LAYOUT[c.id] || ''), out = [];
  for (const raw of t.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').trim().match(/^(\S*단지)\s*[:：]?\s*(.+)$/);
    if (!m) continue;
    const ds = [];
    m[2].replace(/동/g, '').split(/[,\s]+/).forEach(x => { const r = x.match(/^(\d+)\s*[~\-]\s*(\d+)$/); if (r) for (let i = +r[1]; i <= +r[2]; i++) ds.push(String(i)); else if (x) ds.push(x.toUpperCase()); });
    out.push({ name: m[1], ds });
  }
  if (out.length) return out;
  // 적어 둔 게 없으면 동 번호 백의 자리로 자동 (101~111동 → 1단지, 201~203동 → 2단지)
  const by = {};
  parseLayout(t).forEach(r => { const n = +r.dong; if (n >= 100) { const h = Math.floor(n / 100); (by[h] = by[h] || new Set()).add(String(n)); } });
  const hs = Object.keys(by);
  return hs.length > 1 ? hs.map(h => ({ name: h + '단지', ds: [...by[h]] })) : [];
}
const subOf = (c, dong) => { if (isOpi(c)) return bldBase(dong); const d = String(dong || '').replace(/^0+/, ''); const g = c ? subMap(c).find(x => x.ds.includes(d)) : null; return g ? g.name : ''; };
// 타입 메모: 배치도에 "84C 분리형투룸" 처럼 적으면 그 타입 매물·거래를 따로 봄
function typeTags(c) {
  const t = c ? (c.layout || '') + '\n' + (DEFAULT_LAYOUT[c.id] || '') : '', o = {}; // 직접 고친 배치도에 없어도 기본 메모는 살림
  t.split(/\r?\n/).forEach(l => { const m = l.replace(/#.*/, '').trim().match(/^(?:타입\s*)?(\d+[A-Z]+)\s+(분리형\S*)/i); if (m) o[m[1].toUpperCase()] = m[2]; });
  return o;
}
// 매물 → 추정 라인의 배치도 타입이 모두 분리형이면 '분리형'
function unitTag(u) {
  if (u._tag !== undefined) return u._tag;
  const c = S.cx[u.cx]; let tag = '';
  const T = typeTags(c);
  if (Object.keys(T).length && u.dong) {
    const L = layoutOf(c), g = guessHo(u, L), n = noteOf(c, u), ho = +String(n.ho || '').replace(/\D/g, '');
    const lines = ho ? [ho % 100] : (g.lines || []);
    const rows = L.filter(r => r.dong === u.dong && lines.includes(r.line) && Math.abs(tNum(r.type) - (u.excl || 0)) <= 2.5);
    if (rows.length && rows.every(r => T[r.type])) tag = '분리형';
  }
  return (u._tag = tag);
}
const sizeKey = u => String(Math.floor(u.excl || 0)) + (u.cx && unitTag(u) ? '분리형' : ''); // 59.96 → 59, 84.98 → 84 (네이버 표기처럼)
// 타입 비교: 배치도는 보통 전용면적 타입(84A), 네이버는 공급면적 타입(112A/113E). 글자가 같고 숫자가 공급·전용 어느 쪽이든 맞으면 같은 타입
const tLetter = t => String(t).replace(/^[\d.]+(평)?/, '');
const tNum = t => parseFloat(t) || 0;
// 전용면적으로 먼저 맞추고, 하나도 없을 때만 공급면적으로 맞춘다 (전용 114와 공급 112가 섞이지 않게)
let numFits;
function guessHo(u, layout) {
  if (!layout.length) return { text: '', sure: false };
  const same = layout.filter(r => r.dong === u.dong);
  const byExcl = (r, x) => { const n = tNum(r.type); return n && Math.abs(n - x.excl) <= 2.5; };
  const bySup = (r, x) => { const n = tNum(r.type); return n && Math.abs(n - x.supply) <= 2; };
  numFits = same.some(r => byExcl(r, u)) ? byExcl : bySup;
  let c = same.filter(r => numFits(r, u) && tLetter(r.type) && tLetter(r.type) === tLetter(u.type));
  if (!c.length) c = same.filter(r => r.type === u.type);
  if (!c.length) c = same.filter(r => numFits(r, u) && !tLetter(r.type)); // 배치도에 글자 없는 타입
  if (!c.length && u.py && !tLetter(u.type)) c = same.filter(r => numFits(r, u)); // 평 표기는 타입 글자가 없음
  if (!c.length) { c = same.filter(r => numFits(r, u)); if (c.length) c.loose = true; } // 글자가 달라도 면적만 맞음
  if (!c.length) return { text: '', sure: false };
  const loose = !!c.loose;
  const byDir = c.filter(r => r.dir && r.dir === u.dir);
  if (byDir.length) c = byDir;
  const lines = [...new Set(c.map(r => r.line))].sort((a, b) => a - b);
  const full = lines.map(n => u.floor ? `${u.floor}${pad(n)}호` : `${u.band || '?'}층 ○${pad(n)}호`).join(' / ');
  const sure = lines.length === 1 && !!u.floor && !loose;
  let text;
  if (lines.length === 1) text = full;
  else if (lines.length > 3 || loose) text = '모름';
  else text = `${u.floor ? u.floor + '층' : (u.band || '?') + '층'} ${lines.map(pad).join('·')}호 중`;
  return { text, full, sure, lines, vague: text === '모름' };
}

// ================= 비교 =================
// 같은 집인지 (날마다 표기가 조금씩 달라도: 향이 빠지거나, '중층'↔'12층', 타입 글자가 달라도)
function sameUnit(a, b) {
  if (a.trade !== b.trade || a.dong !== b.dong) return false;
  if (a.excl && b.excl ? Math.abs(a.excl - b.excl) > (a.py || b.py ? 3.4 : 0.6) : tNum(a.type) !== tNum(b.type)) return false;
  if (a.dir && b.dir && a.dir !== b.dir) return false;
  if (a.floor && b.floor) return a.floor === b.floor;
  if (a.floor) return bandFits(b.band, a.floor, b.total || a.total);
  if (b.floor) return bandFits(a.band, b.floor, a.total || b.total);
  return a.band === b.band;
}
const DIFF = new WeakMap();
// 신규: 전날 목록에 없고 확인일(등록일)이 전날 이후인 광고만 — 확인일이 오래된 건 예전부터 있던 광고(표기만 바뀜 등)
const freshOf = (D, pd) => D ? D.added.filter(u => !u.date || !pd || u.date >= pd) : [];
function diff(prev, cur) {
  prev = prev || [];
  const memo = DIFF.get(cur); if (memo && memo.prev === prev) return memo.D;
  const pairs = [], usedP = new Set(), usedC = new Set();
  // 1) 열쇠가 똑같은 것
  const C = new Map(cur.map(u => [u.k, u]));
  prev.forEach(a => { const b = C.get(a.k); if (b && !usedC.has(b)) { pairs.push({ a, b, fz: false }); usedP.add(a); usedC.add(b); } });
  // 2) 표기만 달라진 같은 집 (점수 높은 쌍부터)
  const cand = [];
  prev.forEach(a => { if (usedP.has(a)) return; cur.forEach(b => {
    if (usedC.has(b) || !sameUnit(a, b)) return;
    const ag = (a.agencies || []).some(x => (b.agencies || []).includes(x));
    cand.push({ a, b, sc: (a.floor && b.floor ? 3 : 0) + (a.dir === b.dir ? 1 : 0) + (a.type === b.type ? 1 : 0) + (ag ? 2 : 0) + (a.min && Math.abs(a.min - b.min) / a.min < 0.1 ? 1 : 0) });
  }); });
  cand.sort((x, y) => y.sc - x.sc).forEach(x => { if (usedP.has(x.a) || usedC.has(x.b)) return; pairs.push({ a: x.a, b: x.b, fz: true }); usedP.add(x.a); usedC.add(x.b); });
  const added = cur.filter(u => !usedC.has(u)), gone = prev.filter(u => !usedP.has(u));
  const moved = pairs.filter(p => p.a.min && p.b.min && (p.a.min !== p.b.min || (p.a.rent || 0) !== (p.b.rent || 0))).map(p => ({ u: p.b, from: p.a.min, fromR: p.a.rent || 0, prev: p.a }));
  const D = { added, gone, moved, pairs, fuzzy: pairs.filter(p => p.fz).length };
  DIFF.set(cur, { prev, D });
  return D;
}

// ================= 상태 =================
let S;
function blankCx(c) { return { ...c, aliases: '', layout: '', snaps: {}, ours: {}, deals: {}, notes: {}, manual: [] }; }
function load() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {}
  S = o && o.cx ? o : { cur: DEFAULT_CX[0].id, date: today(), view: 'book', cx: {} };
  for (const c of DEFAULT_CX) if (!S.cx[c.id]) S.cx[c.id] = blankCx(c);
  for (const c of Object.values(S.cx)) { c.notes = c.notes || {}; c.manual = c.manual || []; }
  if (!S.cx[S.cur] && S.cur !== ALL) S.cur = Object.keys(S.cx)[0];
  S.date = today();
}
function save() {
  // 브라우저 용량 보호: 단지별 최근 90일치만 브라우저에 보관 (서버에는 전부)
  for (const c of Object.values(S.cx)) {
    const ds = Object.keys(c.snaps).sort();
    ds.slice(0, Math.max(0, ds.length - 90)).forEach(d => delete c.snaps[d]);
  }
  try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) { msg('브라우저 저장 공간이 부족합니다. 서버 저장을 써 주세요.'); }
}
const ALL = 'all';
const isAll = () => S.cur === ALL;
const CX = () => S.cx[S.cur] || Object.values(S.cx)[0];
const dates = c => Object.keys(c.snaps).sort();
const prevDate = (c, d) => dates(c).filter(x => x < d).pop();
const layoutOf = c => parseLayout(c.layout && c.layout.trim() ? c.layout : (DEFAULT_LAYOUT[c.id] || ''));
function msg(t) { const el = $l('lsMsg'); if (el) el.textContent = t || ''; }

// ================= 화면 =================
const CSS = `
body.listmode .wrap{max-width:1400px}
.ls-top{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}
.ls-top .cx{border-radius:20px}
.ls-top .cx.on{background:var(--accent);color:#fff;border-color:var(--accent);font-weight:600}
.ls-paste textarea{width:100%;min-height:90px;padding:10px;border:1px solid var(--line);border-radius:8px;font-family:inherit;font-size:13px}
.ls-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:8px}
.ls-row input[type=date]{width:auto;padding:7px 9px}
#lsMsg{color:var(--muted);font-size:13px}
.ls-kpi{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:12px 0}
.ls-kpi div{background:#fff;border:1px solid var(--line);border-radius:10px;padding:10px 12px}
.ls-kpi b{display:block;font-size:20px}
.ls-kpi span{font-size:12px;color:var(--muted)}
.ls-kpi [data-kpi]{cursor:pointer;transition:border-color .15s}.ls-kpi [data-kpi]:hover{border-color:#3b6fd8}.ls-kpi .on{border:2px solid #3b6fd8;background:#f2f6ff}.ls-kpi [data-kpi]::after{content:'눌러서 보기';display:block;font-size:10px;color:#9aa4b2;margin-top:2px}.ls-kpi .on::after{content:'✓ 보는 중 · 다시 누르면 전체'}
.ls-kpi .up b{color:#c0392b}.ls-kpi .dn b{color:#1f6feb}.ls-kpi .new b{color:#0a7d42}.ls-kpi .gone b{color:#b26a00}
.ls-note.rt{color:#2a6b3a;font-weight:400;white-space:nowrap}tr.rtx td{color:#aaa;text-decoration:line-through}tr.rtm td{opacity:.55}tr.rtm td:last-child{opacity:1}select.mk.on{background:#fff4d6;border-color:#e0b84f}
.rt-wrap{display:grid;grid-template-columns:minmax(0,1fr) 440px;gap:12px;align-items:start}.rt-main{min-width:0;padding:12px 16px}.rt-side{padding:12px}
@media(max-width:1200px){.rt-wrap{grid-template-columns:minmax(0,1fr)}}
.rt-top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}.rt-top button,.rt-top button.on{border:0!important;background:none!important;box-shadow:none!important;font-weight:700;font-size:15px;padding:4px 6px;opacity:.35}.rt-top button.on{opacity:1}
.rt-top .rt-p{font-size:13px;font-weight:600;color:#1f2328!important}.rt-top .rt-p.on{text-decoration:underline;text-underline-offset:4px}
.rt-sz{display:flex;gap:2px;background:#f2f5fb;border-radius:6px;padding:6px;margin-bottom:8px;overflow-x:auto}.rt-sz button,.rt-sz button.on{border:0!important;background:none!important;box-shadow:none!important;display:flex;flex-direction:column;align-items:center;padding:2px 10px;color:#99a;min-width:52px}.rt-sz button.on{color:#2f55d4}.rt-sz small{font-size:11px;color:#99a}
.rt-hi{display:flex;flex-direction:column;gap:2px;font-size:13px;margin:0 0 8px}.rt-hi b{font-size:15px}
table.rt-list{width:100%;border-collapse:collapse;font-size:13px}table.rt-list th{font-weight:400;color:#889;font-size:12px;text-align:left;padding:4px;border-bottom:1px solid #e5e8ee}
table.rt-list td{white-space:nowrap;padding:7px 4px;border-bottom:1px solid #f0f1f4;vertical-align:middle}table.rt-list tr.ym td{border-top:1px solid #e0e3ea}
.c-ym{font-weight:700;width:44px}.c-d{width:24px}.c-p b{font-size:15px}.c-p small{font-size:12px}.c-t,.c-f{color:#556;width:60px}.c-dong{width:80px}.c-m{width:60px}.c-ym{width:60px}.c-d{width:40px}.c-p b{white-space:nowrap}.c-p small{margin-right:2px}
@media(max-width:600px){.c-p{white-space:normal!important}.rt-main{padding:8px}table.rt-list td{padding:6px 2px}.c-p b{font-size:14px}select.mk{width:44px}}
.rt-b{font-size:11px;background:#eef0f4;color:#667;border-radius:4px;padding:1px 4px}.rt-b.sep{background:#fff1de;color:#b25d00}
table.rt-sum{width:100%;border-collapse:collapse;font-size:13px}table.rt-sum th{font-weight:400;color:#889;font-size:12px;text-align:left;border-bottom:1px solid #e5e8ee;padding:4px}table.rt-sum td{white-space:nowrap;padding:6px 4px;border-bottom:1px solid #f0f1f4}
select.mk{font-size:11px;padding:1px 2px;width:54px;color:#889}select.mk.on{color:#7a5a00}
.t-s{color:#2f55d4}.t-j{color:#e5533b}.t-w{color:#18a23a}
.ls-paste>summary{cursor:pointer;font-weight:700;font-size:14px;padding:6px 0;color:#3b4250}.ls-paste[open]>summary{margin-bottom:6px}.ls-msg{font-size:13px;color:#3b6fd8;margin-top:4px;min-height:1em}
table.con-list .cl-u{white-space:nowrap}table.con-list .cl-c{width:56px;text-align:right}
@media(max-width:700px){
  .ls-views{flex-wrap:nowrap!important;overflow-x:auto;-webkit-overflow-scrolling:touch;padding-bottom:4px}.ls-views button{flex:0 0 auto;padding:7px 10px}.ls-views .ls-note{display:none}
  .ls-top{flex-wrap:nowrap!important;overflow-x:auto;padding-bottom:4px}.ls-top button{flex:0 0 auto}
  .mh{display:none}.ls-tbl .mo{display:inline!important}
  .ls-tbl .ls-note.rt,.ls-tbl .gap,.ls-tbl .hist{white-space:normal!important}.mx{display:none}
  .ls-tbl table{font-size:12px}.ls-tbl td,.ls-tbl th{white-space:normal!important;padding:5px 4px!important}.ls-tbl td.r b{white-space:nowrap}
  .ls-kpi{grid-template-columns:repeat(3,1fr)!important;gap:6px!important}.ls-kpi>div{padding:8px!important}.ls-kpi b{font-size:18px!important}.ls-kpi span{font-size:11px!important}
  .con-sum{grid-template-columns:1fr 1fr}.con-sum b{font-size:16px}
  .segs{flex-wrap:nowrap!important;overflow-x:auto;padding-bottom:2px}.segs .seg{flex:0 0 auto}
}
.ls-jump{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px}.ls-jump a{font-size:12px;padding:4px 10px;border:1px solid var(--line);border-radius:14px;color:#3b4250;text-decoration:none;background:#fafbfc}.ls-jump a:hover{background:#eef3ff}
[id^="a-"]{scroll-margin-top:12px}
.gap{font-size:11px;font-weight:400;color:#667;white-space:nowrap}.gap.cheap{color:#1e7e34;font-weight:700}.gap.high{color:#c0392b}
.hist{display:inline-block;font-size:11px;color:#667;white-space:nowrap;margin-left:2px}.hist.long{color:#b25d00;font-weight:700}
.cmpb{font-size:11px;padding:1px 5px;margin-right:3px;border-radius:10px;white-space:nowrap}.cmpb.on{background:#2f55d4;color:#fff;border-color:#2f55d4}
.cmpbar{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);background:#1f2328;color:#fff;border-radius:24px;padding:8px 10px 8px 18px;display:flex;gap:8px;align-items:center;z-index:50;box-shadow:0 4px 16px rgba(0,0,0,.25);font-size:14px}
.ls-modal{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:60;display:flex;justify-content:center;align-items:flex-start;padding:30px 10px;overflow:auto}.ls-modal-box{max-width:1100px;width:100%}
table.cmpt th{white-space:nowrap;background:#f6f7f9;text-align:left}table.cmpt td{min-width:130px}
.temp{font-size:12px;font-weight:700}.temp.hot{color:#c0392b}.temp.cold{color:#2f55d4}
.con{max-width:760px}.con-top{display:flex;gap:6px;margin-bottom:6px}.con-top button,.con-top button.on{border:0!important;background:none!important;font-size:17px;font-weight:800;opacity:.3;padding:2px 6px}.con-top button.on{opacity:1}
.con-sz{display:flex;gap:2px;background:#f2f5fb;border-radius:6px;padding:4px;overflow-x:auto}.con-sz button,.con-sz button.on{border:0!important;background:none!important;color:#99a;display:flex;flex-direction:column;align-items:center;padding:3px 10px;font-weight:700}.con-sz button.on{color:#2f55d4!important}.con-sz small{font-size:10px;font-weight:400}
.con-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:6px;margin:8px 0}.con-sum>div{background:#f8f9fb;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column}.con-sum span{font-size:12px;color:#778}.con-sum b{font-size:18px}.con-sum small{font-size:11px;color:#778}
table.con-list{width:100%;border-collapse:collapse;font-size:13px}table.con-list td{padding:7px 4px;border-bottom:1px solid #eef0f3;vertical-align:middle}table.con-list b{font-size:15px}
.card.cli{margin-top:8px}tr.newrow td{background:#f0fbf3}
.ls-ana{margin:6px 0 4px;padding-left:18px;font-size:13px;line-height:1.6}.ls-ana li{margin:2px 0}
.ls-views{display:flex;gap:6px;margin:6px 0 10px;flex-wrap:wrap}
.ls-views button.on{background:#1f2328;color:#fff;border-color:#1f2328}
.ls-tbl{overflow:auto;background:#fff;border:1px solid var(--line);border-radius:10px}
.ls-tbl table th,.ls-tbl table td{width:auto;font-size:13px;padding:6px 8px;white-space:nowrap}
.ls-tbl table td.d,.ls-tbl table td.ag{white-space:normal;font-size:12px;color:#444;line-height:1.4}
.ls-tbl table td.d{min-width:200px;max-width:340px}.ls-tbl table td.ag{min-width:150px;max-width:230px}
.ls-tbl .clip{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ls-tbl .more{color:var(--muted);font-size:11px;white-space:nowrap}
.ls-tbl table td{vertical-align:middle}
.ls-tbl tr.edit td{background:#f3f7ff;padding:10px}
.ls-edit{display:flex;flex-wrap:wrap;gap:6px;align-items:center;white-space:normal}
.ls-edit input,.ls-edit select{padding:6px 8px;font-size:13px}
.ls-edit textarea{flex:1 1 320px;min-width:260px;padding:6px 8px;font-size:13px;font-family:inherit;border:1px solid var(--line);border-radius:8px}
.ls-tbl .pen{border:0;background:none;padding:0 4px;cursor:pointer;font-size:14px}
.ls-tbl td.memo{min-width:160px;max-width:260px;white-space:normal;font-size:12px}
.ls-tbl .ho.ok{font-weight:700;color:#0a7d42}
.tag.m{background:#e0f2fe;color:#075985}
.ls-tbl tr.grp td{background:#eef2f7;font-size:13px;padding:6px 10px}
.ls-tbl tr.grp.gw td{background:#f6f3ea}
.ls-tbl tr.sec td{font-size:15px;padding:10px 10px 6px;background:#fff;border-bottom:2px solid currentColor}
.ls-tbl tr.grp.bld td{background:#f3f5f8}
.ls-tbl .exb{font-size:11px;padding:1px 7px;border-radius:10px;color:#888;background:#fff;margin-left:4px}.ls-tbl .exb:hover{color:#c0392b;border-color:#c0392b}
.ls-tbl tr.gm td:first-child{border-left:4px solid #3b6fd8}
.ls-tbl tr.gm.gw td:first-child{border-left:4px dashed #c9a227}
.ls-filter2{display:flex;flex-direction:column;gap:8px;margin-bottom:8px}
.segs{display:flex;gap:6px;flex-wrap:wrap}
.segs .seg{border-radius:20px;padding:6px 14px;font-size:13px}.segs .seg small{opacity:.6;margin-left:2px}.segs .seg.zero{opacity:.45}
.segs .seg.on{border-color:#16a37f;color:#16a37f;background:#e9f8f3;font-weight:700}
.segs.fold{max-height:36px;overflow:hidden}.segs.fold .seg.zero:not(.on){display:none}
.ls-tbl .mo{display:none}
.segs .seg.fbtn{background:#f3f5f8;color:#3b6fd8;font-weight:700;border-style:dashed}
.rng-card{border:1px solid var(--line);border-radius:12px;padding:12px 16px;background:#fff;max-width:560px;box-shadow:0 2px 6px rgba(0,0,0,.05)}
.rng-box{margin-bottom:10px}.rng-h{display:flex;gap:6px;align-items:center;font-size:14px}.rng-h a{margin-left:auto;font-size:12px;color:var(--muted);text-decoration:none}
.rng-l{color:#16a37f;font-weight:700}
.rng{position:relative;height:28px}
.rng-track{position:absolute;left:10px;right:10px;top:12px;height:4px;background:#16a37f;border-radius:2px}
.rng input{position:absolute;left:0;top:0;width:100%;height:28px;margin:0;padding:0;border:0;background:none;-webkit-appearance:none;appearance:none;pointer-events:none}
.rng input::-webkit-slider-thumb{-webkit-appearance:none;width:22px;height:22px;border-radius:50%;background:#fff;border:3px solid #16a37f;pointer-events:auto;cursor:pointer}
.rng input::-moz-range-thumb{width:18px;height:18px;border-radius:50%;background:#fff;border:3px solid #16a37f;pointer-events:auto;cursor:pointer}
.rng input::-webkit-slider-runnable-track{background:none}
.rng-t{display:flex;justify-content:space-between;font-size:11px;color:var(--muted);margin-top:2px}
.ls-tbl table th{position:sticky;top:0;cursor:pointer}
.ls-tbl tr.ours td{background:#fff8e6}
.ls-tbl td.r{text-align:right;font-variant-numeric:tabular-nums}
.tag{display:inline-block;padding:1px 6px;border-radius:10px;font-size:11px;font-weight:600;margin-right:3px}
.tag.n{background:#e6f6ec;color:#0a7d42}.tag.u{background:#fdecea;color:#c0392b}.tag.dn{background:#e8f0fe;color:#1f6feb}
.tag.o{background:#ffe8b3;color:#8a5a00}.tag.g{background:#fff1dc;color:#b26a00}.tag.ok{background:#1f2328;color:#fff}.tag.h{background:#eef0f3;color:#555}
.ho.sure{font-weight:700}.ho.maybe{color:#667}.ho.vague{color:#aab}
.ls-filter{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:8px;font-size:13px}
.ls-filter select,.ls-filter input{width:auto;padding:5px 8px;font-size:13px}
.ls-set textarea{width:100%;min-height:220px;font-family:Consolas,monospace;font-size:13px;padding:10px;border:1px solid var(--line);border-radius:8px}
.ls-note{font-size:12px;color:var(--muted);line-height:1.6}
@media (max-width:800px){.ls-kpi{grid-template-columns:repeat(3,1fr)}}
@media print{body.listmode .ls-paste,body.listmode .ls-top,body.listmode .ls-views,body.listmode .ls-filter,body.listmode .tabs,body.listmode header{display:none!important}}
`;
let mounted = false, sortBy = 'price', filt = { trade: '', who: '', size: '', q: '', period: 0, p: null, r: null, sizes: [], cxs: [], subs: [], kpi: '' };
// 금액 구간 (만원). 마지막은 '최대'(상한 없음)
const STEPS = {
  sale: { v: [0, 50000, 100000, 150000, 200000, 250000, 300000, 400000, Infinity], t: ['최소', '5억', '10억', '15억', '20억', '25억', '30억', '40억', '최대'] },
  dep: { v: [0, 3000, 5000, 10000, 20000, 30000, 50000, 70000, 100000, 150000, Infinity], t: ['최소', '3천만', '5천만', '1억', '2억', '3억', '5억', '7억', '10억', '15억', '최대'] },
  rent: { v: [0, 50, 100, 150, 200, 300, 500, Infinity], t: ['최소', '50만', '100만', '150만', '200만', '300만', '500만', '최대'] }
};
const priceStep = () => filt.trade === '매매' ? STEPS.sale : STEPS.dep;
const rangeOf = (st, r) => r || [0, st.v.length - 1];
const rangeLabel = (st, r) => { r = rangeOf(st, r); return r[0] === 0 && r[1] === st.v.length - 1 ? '전체' : `${st.t[r[0]]} ~ ${st.t[r[1]]}`; };
const inRange = (val, st, r) => { if (!r) return true; if (!val) return false; return val >= st.v[r[0]] && val <= st.v[r[1]]; };
function show() {
  if (!mounted) {
    mounted = true; load();
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    $l('tabList').innerHTML = `<div class="card">
      <div class="ls-top" id="lsCx"></div>
      <details class="ls-paste" id="lsPasteBox"${window.matchMedia && window.matchMedia('(max-width: 700px)').matches ? '' : ' open'}><summary>📋 네이버 매물 · 거래현황 붙여넣기 / 서버 저장</summary>
        <textarea id="lsText" placeholder="네이버 부동산 단지 매물 목록 화면을 전체 선택(Ctrl+A) → 복사(Ctrl+C) → 여기 붙여넣기(Ctrl+V)"></textarea>
        <div class="ls-row">
          <label style="font-size:13px">기준일 <input type="date" id="lsDate"></label>
          <button class="primary" data-a="parse" type="button">정리하기</button>
          <button data-a="srvSave" type="button">서버 저장</button>
          <button data-a="srvLoad" type="button">서버에서 불러오기</button>
          <button data-a="csv" type="button">엑셀(CSV) 저장</button>
          <button data-a="print" type="button">인쇄</button>
        </div>
      </details><div id="lsMsg" class="ls-msg"></div></div>
      <div id="lsBody"></div>`;
    bind();
  }
  render();
}
function render() {
  const c = CX();
  $l('lsCx').innerHTML = `<button type="button" class="cx ${isAll() ? 'on' : ''}" data-cx="${ALL}">전체</button>` + Object.values(S.cx).map(x => `<button type="button" class="cx ${x.id === S.cur ? 'on' : ''}" data-cx="${x.id}">${esc(x.name)} <small>${dates(x).length ? dates(x).slice(-1)[0].slice(5) : ''}</small></button>`).join('') +
    `<button type="button" data-a="addCx">+ 단지 추가</button>`;
  $l('lsDate').value = S.date;
  const ds = dates(c);
  const d = c.snaps[S.date] ? S.date : ds.filter(x => x <= S.date).pop();
  ensureRT(isAll() ? Object.values(S.cx) : [c]);
  if (isAll()) { $l('lsBody').innerHTML = allHTML() + cmpHTML(); return; }
  const views = [['book', '매물장'], ['con', '📞 상담'], ['chg', '광고 분석'], ['gone', '거래 추정'], ['rt', '최근 실거래'], ['cli', '👥 손님'], ['set', '동호수 배치도']].filter(v => !(isOpi(c) && v[0] === 'set'));
  if (isOpi(c) && S.view === 'set') S.view = 'book';
  let h = `<div class="ls-views">${views.map(([k, t]) => `<button type="button" data-view="${k}" class="${S.view === k ? 'on' : ''}">${t}</button>`).join('')}
    <span class="ls-note" style="align-self:center;margin-left:8px">${esc(c.name)} · 저장된 날짜 ${ds.length}일${ds.length ? ` (${ds[0]} ~ ${ds[ds.length - 1]})` : ''}</span></div>`;
  if (S.view === 'set') h += setHTML(c);
  else if (S.view === 'rt') h += rtHTML(c);
  else if (S.view === 'con') h += conHTML(c);
  else if (S.view === 'cli') h += cliHTML();
  else if (!d) h += `<div class="card ls-note">${isOpi(c) ? '아직 오피스텔 매물이 없습니다. 네이버 부동산에서 오피스텔 매물 목록(지도·목록 어느 화면이든)을 복사해 위에 붙여넣고 「정리하기」를 누르세요. 여러 건물이 섞여 있어도 건물별로 나눠 정리해요.' : `아직 ${esc(c.name)} 매물이 없습니다. 네이버 부동산에서 ${esc(c.name)} 매물 목록을 복사해 위에 붙여넣고 「정리하기」를 누르세요.`}</div>`;
  else {
    const cur = c.snaps[d], pd = prevDate(c, d), D = diff(pd ? c.snaps[pd] : null, cur);
    h += kpiHTML(c, d, pd, cur, D);
    if (S.view === 'book') h += bookHTML([c]);
    if (S.view === 'chg') h += chgHTML(c, d, pd, D) + compHTML(c) + tempHTML(c) + shareHTML(c) + reportHTML(c);
    if (S.view === 'gone') h += goneHTML(c);
  }
  $l('lsBody').innerHTML = h + cmpHTML();
}
const cxOf = (c, u) => (u && u.cx && S.cx[u.cx]) || c;
const isOurs = (c, u) => u.ours || u.manual || (u.agencies || []).some(a => OUR_NAME.test(a)) || !!cxOf(c, u).ours[u.k];
// 매물별 메모: 확인된 호수·공동중개 부동산·메모 (날짜가 바뀌어도 같은 매물이면 이어짐)
const noteOf = (c, u) => (u.manual ? u : cxOf(c, u).notes[u.k]) || {};
const floorFromHo = ho => { const m = String(ho || '').replace(/\D/g, '').match(/^(\d{1,2})(\d{2})$/); return m ? +m[1] : null; };
// 직접 등록한 매물 → 표에 넣을 모양
const manualUnits = c => c.manual.map(m => ({ k: 'm|' + m.id, cx: c.id, manual: true, id: m.id, cxName: c.name, trade: m.trade || '매매', dong: String(m.dong || '').replace(/동$/, '').toUpperCase(),
  type: m.type || '', supply: 0, excl: +m.excl || 0, dir: (m.dir || '').replace(/향$/, ''), floor: floorFromHo(m.ho), band: '', total: '', min: man(m.price), max: man(m.price), rent: +String(m.rent || '').replace(/\D/g, '') || 0,
  agencies: [], count: 1, ads: 0, desc: [], urls: [], date: m.at || '', owner: false, ours: true, guess: false, ho: m.ho, partner: m.partner, memo: m.memo }));
let editKey = null;
function editRowHTML(c, u, cols) {
  const n = u ? noteOf(c, u) : {};
  const man = !u || u.manual, m = u && u.manual ? c.manual.find(x => x.id === u.id) || {} : {};
  const inp = (k, ph, v, w) => `<input data-e="${k}" placeholder="${ph}" value="${esc(v ?? '')}" style="width:${w || 110}px">`;
  return `<tr class="edit"><td colspan="${cols}"><div class="ls-edit">
    ${man ? `<b>${u ? '직접 등록 매물 고치기' : '매물 직접 등록'}</b>
      ${!u && isAll() ? `<select data-e="cx">${Object.values(S.cx).map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select>` : ''}
      ${inp('dong', '동 (예: 105)', m.dong, 80)}${inp('ho', '호수 (예: 1203)', m.ho, 100)}
      <select data-e="trade">${['매매', '전세', '월세'].map(t => `<option ${(m.trade || '매매') === t ? 'selected' : ''}>${t}</option>`).join('')}</select>
      ${inp('price', '가격 (예: 25억 5000 / 보증금)', m.price, 170)}${inp('rent', '월세 (만원)', m.rent, 80)}
      ${inp('type', '타입 (예: 84A)', m.type, 90)}${inp('excl', '전용㎡', m.excl, 70)}${inp('dir', '향', m.dir, 60)}<br>`
    : `<b>${esc(DN(u.dong))} ${esc(u.type)} ${esc(u.dir)} ${u.trade} ${priceText(u)}</b> ${inp('ho', '확인된 호수 (예: 1203)', n.ho, 140)}`}
    ${inp('partner', '공동중개 부동산·연락처', n.partner, 220)}
    <textarea data-e="memo" placeholder="메모 (집주인 사정, 입주일, 공동중개 조건 등)" rows="2">${esc(n.memo || '')}</textarea>
    <span class="ls-edit-btn"><button class="primary" type="button" data-a="noteSave">저장</button>
    ${u ? `<button type="button" data-a="noteDel">${u.manual ? '이 매물 삭제' : '메모 지우기'}</button>` : ''}
    <button type="button" data-a="noteCancel">취소</button></span></div></td></tr>`;
}
// 위 숫자 카드를 누르면 그 매물만 (다시 누르면 전체)
const kpiOn = k => S.view === 'book' && (k === 'all' ? !filt.kpi && !filt.who && !filt.trade : k === 'ours' ? filt.who === 'ours' && !filt.kpi : ['매매', '전세', '월세'].includes(k) ? filt.trade === k && !filt.kpi && !filt.who : filt.kpi === k);
function kpiClick(k) {
  if (k === 'gone') { S.view = 'chg'; save(); render(); setTimeout(() => { const t = document.getElementById('a-gone'); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); return; }
  const was = kpiOn(k);
  filt.kpi = ''; filt.who = ''; if (['매매', '전세', '월세', 'all'].includes(k)) { filt.trade = ''; filt.p = null; filt.r = null; }
  if (!was && k !== 'all') { if (k === 'ours') filt.who = 'ours'; else if (['매매', '전세', '월세'].includes(k)) filt.trade = k; else filt.kpi = k; }
  S.view = 'book'; save(); render();
  const t = document.querySelector('#lsBody .ls-tbl'); if (t && t.getBoundingClientRect().top > innerHeight) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function kpiHTML(c, d, pd, cur, D) {
  const ours = cur.filter(u => isOurs(c, u)).length;
  const dn = D.moved.filter(x => x.u.min < x.from).length, up = D.moved.length - dn;
  const K = (k, cls, n, t) => `<div class="${cls}${k !== 'all' && kpiOn(k) ? ' on' : ''}" data-kpi="${k}" title="눌러서 이 매물만 보기"><b>${n}</b><span>${t}</span></div>`;
  return `<div class="ls-kpi">
    ${K('all', '', cur.length, `매물 (같은 집 묶음) · ${d}`)}
    ${K('ours', '', ours, '우리 매물')}
    ${pd ? K('new', 'new', freshOf(D, pd).length, `신규 (${pd.slice(5)} 대비)`) : '<div class="new"><b>-</b><span>신규</span></div>'}
    ${pd ? K('dn', 'dn', dn, '가격 내림') : '<div class="dn"><b>-</b><span>가격 내림</span></div>'}
    ${pd ? K('up', 'up', up, '가격 올림') : '<div class="up"><b>-</b><span>가격 올림</span></div>'}
    ${pd ? K('gone', 'gone', D.gone.length, '사라짐 → 광고 분석') : '<div class="gone"><b>-</b><span>사라짐</span></div>'}</div>`;
}
function rowsFilter(c, list, skip) { // skip: 칩 개수 셀 때 그 칩 줄만 빼고 거름
  const since = filt.period ? ymd(new Date(Date.now() - filt.period * 864e5)) : '';
  return list.filter(u => (!filt.cheap || isCheap(u)) && (!filt.kpi || (filt.kpi === 'new' ? u._new : filt.kpi === 'dn' ? u._from != null && u.min < u._from : filt.kpi === 'up' ? u._from != null && u.min > u._from : true)) && (!filt.trade || u.trade === filt.trade) &&
    (!since || (u.date && u.date >= since)) &&
    (!filt.trade || inRange(u.min, priceStep(), filt.p)) &&
    (filt.trade !== '월세' || inRange(u.rent, STEPS.rent, filt.r)) &&
    (!filt.who || (filt.who === 'ours') === isOurs(c, u)) &&
    (skip === 'sizes' || !filt.sizes.length || filt.sizes.includes(sizeKey(u))) &&
    (skip === 'cxs' || !filt.cxs.length || filt.cxs.includes(u.cx)) &&
    (skip === 'subs' || !filt.subs.length || filt.subs.includes(u.cx + '|' + subOf(S.cx[u.cx], u.dong))) &&
    (!filt.q || [DN(u.dong), u.type, u.dir, u.desc.join(' '), u.agencies.join(' '), noteOf(c, u).ho, noteOf(c, u).partner, noteOf(c, u).memo].join(' ').includes(filt.q)));
}
function sortRows(list) {
  const cxi = id => Object.keys(S.cx).indexOf(id);
  const k = { cx: u => cxi(u.cx) * 1e9 + u.min, price: u => u.min, area: u => u.excl * 1e6 + u.min, floor: u => u.floor || ({ 저: 2, 중: 10, 고: 20 }[u.band] || 0), date: u => -(+u.date.replace(/-/g, '') || 0) }[sortBy] || (u => u.min);
  if (sortBy === 'dong') return list.slice().sort((a, b) => String(a.dong).localeCompare(String(b.dong), 'ko', { numeric: true }) || (a.floor || 0) - (b.floor || 0) || a.min - b.min);
  return list.slice().sort((a, b) => k(a) - k(b) || a.min - b.min);
}
// 한 단지 또는 여러 단지(전체)의 최신 자료를 모아 표 한 개로
function gather(cs) {
  const out = [];
  for (const c of cs) {
    const ds = dates(c), d = c.snaps[S.date] ? S.date : ds.filter(x => x <= S.date).pop();
    const cur = d ? c.snaps[d] : [], pd = d && prevDate(c, d), D = pd ? diff(c.snaps[pd], cur) : null;
    const addK = new Set(freshOf(D, pd).map(u => u.k)), mv = new Map(D ? D.moved.map(x => [x.u.k, x.from]) : []);
    cur.forEach(u => !(isOpi(c) && isExBld(c, u.dong)) && out.push({ ...u, cx: c.id, cxName: c.name, _new: addK.has(u.k), _from: mv.get(u.k) }));
    manualUnits(c).forEach(u => out.push(u));
  }
  return out;
}
function allHTML() {
  const cs = Object.values(S.cx), all = gather(cs);
  if (!all.length) return `<div class="card ls-note">아직 매물이 없습니다. 단지별로 네이버 매물 목록을 붙여넣어 주세요.</div>`;
  const by = t => all.filter(u => u.trade === t).length;
  return `<div class="ls-kpi">
    ${[['all', '', all.length, `전체 매물 (${cs.filter(c => dates(c).length).length}개 단지)`], ['ours', '', all.filter(u => isOurs(null, u)).length, '우리 매물'], ['매매', '', by('매매'), '매매'], ['전세', '', by('전세'), '전세'], ['월세', '', by('월세'), '월세'], ['new', 'new', all.filter(u => u._new).length, '오늘 신규']].map(([k, cls, n, t]) => `<div class="${cls}${k !== 'all' && kpiOn(k) ? ' on' : ''}" data-kpi="${k}"><b>${n}</b><span>${t}</span></div>`).join('')}</div>` + bookHTML(cs);
}
// 가격이 다른 광고가 묶였을 때: 최저가·최고가 올린 중개사
const shortAg = a => String(a).replace(/공인중개사사무소|부동산중개법인|공인중개사|부동산중개|\(.*?\)/g, '').trim();
function offerHTML(u) {
  const o = (u.offers || []).slice().sort((a, b) => a.p - b.p || (a.r || 0) - (b.r || 0));
  if (o.length < 2 || (o[0].p === o[o.length - 1].p && (o[0].r || 0) === (o[o.length - 1].r || 0))) {
    if (u.max > u.min && u.count > 1) return `<div class="ls-note" style="font-weight:400" title="네이버 목록에서 「매물목록 펼치기」를 누른 뒤 복사하면 중개사별 가격을 알 수 있어요">중개사별 가격 미확인</div>`;
    return '';
  }
  const lo = o[0], hi = o[o.length - 1];
  const pr = x => `${W(x.p)}${x.r ? '/' + x.r : ''}`;
  const all = o.map(x => `${shortAg(x.ag)} ${pr(x)}`).join('\n');
  return `<div class="ls-note" style="font-weight:400;line-height:1.35;white-space:nowrap" title="${esc(all)}">최저 ${pr(lo)} · ${esc(shortAg(lo.ag))}<br>최고 ${pr(hi)} · ${esc(shortAg(hi.ag))}</div>`;
}
// ================= 같은 집 묶기 (표시용) =================
// 확인 호수 또는 확정 추정 호수가 같으면 '같은 집', 후보 라인이 겹치고 층이 맞으면 '같은 집일 수 있음'
let groupOn = true;
function identity(c, u) {
  const uc = S.cx[u.cx] || c, n = noteOf(uc, u);
  const ho = +String(n.ho || '').replace(/\D/g, '');
  if (ho) return { exact: ho };
  const g = guessHo(u, layoutOf(uc));
  if (g.sure) return { exact: u.floor * 100 + g.lines[0] };
  return { lines: g.lines || [], floor: u.floor || null, band: u.band, total: u.total };
}
const floorOk = (a, b) => {
  if (a.floor && b.floor) return a.floor === b.floor;
  if (a.floor && b.band) return bandFits(b.band, a.floor, b.total || a.total);
  if (b.floor && a.band) return bandFits(a.band, b.floor, a.total || b.total);
  return a.band && a.band === b.band;
};
function link(A, B) { // 'strong' | 'weak' | ''
  const a = A.id, b = B.id;
  if (A.u.cx !== B.u.cx || A.u.dong !== B.u.dong || !A.u.dong) return '';
  if (a.exact && b.exact) return a.exact === b.exact ? 'strong' : '';
  const ex = a.exact ? a : b.exact ? b : null, fz = a.exact ? b : b.exact ? a : null;
  if (ex) {
    const f = Math.floor(ex.exact / 100), ln = ex.exact % 100;
    // 후보 라인이 2개 이하로 좁혀진 경우만 (고층 ○01~○06 같은 건 묶지 않음)
    const lineOk = fz.lines.length && fz.lines.length <= 2 && fz.lines.includes(ln);
    return lineOk && floorOk({ floor: f }, fz) ? 'weak' : '';
  }
  // 둘 다 추정: 적어도 한쪽은 정확한 층, 겹치는 라인이 1~2개일 때만
  if (!a.floor && !b.floor) return '';
  if (!a.lines.length || !b.lines.length || a.lines.length > 2 || b.lines.length > 2) return '';
  const common = a.lines.filter(x => b.lines.includes(x));
  return common.length && floorOk(a, b) ? 'weak' : '';
}
function groupRows(list, c) {
  if (!groupOn) return list;
  const N = list.map(u => ({ u, id: identity(c, u) }));
  const par = N.map((_, i) => i), str = N.map(() => true);
  const find = i => par[i] === i ? i : (par[i] = find(par[i]));
  for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
    const l = link(N[i], N[j]);
    if (!l) continue;
    const a = find(i), b = find(j);
    if (a !== b) { par[b] = a; str[a] = str[a] && str[b] && l === 'strong'; } else if (l !== 'strong') str[a] = false;
  }
  const groups = new Map();
  N.forEach((x, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(x); });
  const out = [], seen = new Set();
  N.forEach((x, i) => {
    const r = find(i); if (seen.has(r)) return; seen.add(r);
    const g = groups.get(r);
    if (g.length === 1) { out.push(x.u); return; }
    const strong = str[r], ex = g.find(y => y.id.exact);
    out.push({ _grp: true, strong, members: g.map(y => y.u), dong: x.u.dong, cx: x.u.cx, ho: strong && ex ? ex.id.exact : (ex ? ex.id.exact : 0) });
    g.forEach(y => out.push({ ...y.u, _in: strong ? 'strong' : 'weak' }));
  });
  return out;
}
function grpHeadHTML(g, cols) {
  const tr = {}; g.members.forEach(u => { tr[u.trade] = (tr[u.trade] || 0) + 1; });
  const ags = new Set(); g.members.forEach(u => u.agencies.forEach(a => ags.add(a)));
  const mn = Math.min(...g.members.map(u => u.min)), mx = Math.max(...g.members.map(u => u.max || u.min));
  const title = g.strong ? `같은 집 · ${DN(g.dong)} ${g.ho}호` : `같은 집일 수 있음 · ${DN(g.dong)}${g.ho ? ` ${g.ho}호 근처` : ''}`;
  return `<tr class="grp ${g.strong ? 'gs' : 'gw'}"><td colspan="${cols}">${g.strong ? '🔗' : '❔'} <b>${esc(title)}</b>
    <span class="ls-note">광고 ${g.members.length}건 · ${Object.entries(tr).map(([k, v]) => `${k} ${v}`).join(' · ')}${ags.size ? ` · 중개사 ${ags.size}곳` : ''}${g.members.every(u => u.trade === '매매') && mx > mn ? ` · 가격 ${W(mn)} ~ ${W(mx)}` : ''}</span></td></tr>`;
}
function filterBar(all, c) {
  const cnt = (f, skip) => { const m = {}; rowsFilter(c, all, skip).forEach(u => { const k = f(u); if (k) m[k] = (m[k] || 0) + 1; }); return m; };
  const sizeN = cnt(sizeKey, 'sizes'), sizes = [...new Set(all.map(sizeKey))].filter(x => parseInt(x)).sort((a, b) => parseInt(a) - parseInt(b) || a.length - b.length);
  const pyeong = k => { const ps = all.filter(u => sizeKey(u) === k && u.supply).map(u => Math.round(u.supply / 3.3058)); if (!ps.length) return ''; const lo = Math.min(...ps), hi = Math.max(...ps); return lo === hi ? `${lo}평` : `${lo}~${hi}평`; };
  const cxN = cnt(u => u.cx, 'cxs'), cxHas = new Set(all.map(u => u.cx)), cxIds = Object.keys(S.cx).filter(id => cxHas.has(id));
  const subK = u => { const n = subOf(S.cx[u.cx], u.dong); return n ? u.cx + '|' + n : ''; }, subN = cnt(subK, 'subs'), subs = [...new Set(all.map(subK).filter(Boolean))].sort();
  const chip = (k, v, t, n) => `<button type="button" class="seg ${filt[k].includes(v) ? 'on' : ''}${n ? '' : ' zero'}" data-fm="${k}" data-fv="${esc(v)}">${t} <small>${n || 0}</small></button>`;
  const allChip = (k, t) => `<button type="button" class="seg ${filt[k].length ? '' : 'on'}" data-fm="${k}" data-fv="">${t}</button>`;
  const fo = S.fold = S.fold || {};
  const row = (k, all1, items) => { if (items.length <= 8) return `<div class="segs">${all1}${items.join('')}</div>`;
    const open = !!fo[k]; if (!open) items = items.filter(x => x.includes('seg on')).concat(items.filter(x => !x.includes('seg on'))); return `<div class="segs${open ? '' : ' fold'}">${all1}<button type="button" class="seg fbtn" data-fold="${k}">${open ? '접기 ▴' : `펼치기 ▾ <small>${items.length}</small>`}</button>${items.join('')}</div>`; };
  const chips = (cxIds.length > 1 ? row('cxs', allChip('cxs', '전체 단지'), cxIds.map(id => chip('cxs', id, esc(S.cx[id].name), cxN[id]))) : '') +
    (subs.length ? row('subs', allChip('subs', isOpi(c) && cxIds.length < 2 ? '전체 건물' : '단지 전체'), subs.map(k => { const [id, n] = k.split('|'); return chip('subs', k, (cxIds.length > 1 ? esc(S.cx[id].name) + ' ' : '') + esc(n), subN[k]); })) : '') +
    (sizes.length > 1 ? row('sizes', allChip('sizes', '전체 평형'), sizes.map(k => chip('sizes', k, `${parseInt(k)}㎡${/분리형/.test(k) ? ' 분리형' : ''}${pyeong(k) ? ' · ' + pyeong(k) : ''}`, sizeN[k]))) : '');
  const seg = (k, v, t) => `<button type="button" class="seg ${filt[k] === v ? 'on' : ''}" data-fk="${k}" data-fv="${v}">${t}</button>`;
  const slider = (key, st, label) => { const r = rangeOf(st, filt[key]); return `<div class="rng-box"><div class="rng-h"><b>${label}</b> <span class="rng-l" data-rl="${key}">${rangeLabel(st, filt[key])}</span> <a href="#" data-a="rngReset" data-k="${key}">↺ 초기화</a></div>
      <div class="rng"><div class="rng-track"></div><input type="range" min="0" max="${st.v.length - 1}" step="1" value="${r[0]}" data-rng="${key}" data-i="0"><input type="range" min="0" max="${st.v.length - 1}" step="1" value="${r[1]}" data-rng="${key}" data-i="1"></div>
      <div class="rng-t">${st.t.map(t => `<span>${t}</span>`).join('')}</div></div>`; };
  const tr = filt.trade;
  return `<div class="ls-filter2">
    <div class="segs">${seg('trade', '', '전체')}${seg('trade', '매매', '<span class="t-s">매매</span>')}${seg('trade', '전세', '<span class="t-j">전세</span>')}${seg('trade', '월세', '<span class="t-w">월세</span>')}</div>
    ${chips}
    <div class="segs">${seg('period', 0, '전체기간')}${seg('period', 7, '최근 7일')}${seg('period', 30, '최근 30일')}${seg('period', 90, '최근 3개월')}</div>
    ${tr ? `<div class="rng-card">${slider('p', priceStep(), tr === '매매' ? '매매가' : tr === '전세' ? '전세금' : '보증금')}${tr === '월세' ? slider('r', STEPS.rent, '월세') : ''}
      <div class="ls-note" style="display:flex;justify-content:space-between"><span>금액이 비어 있는 매물은 금액 필터 중에는 빠져요</span><a href="#" data-a="rngReset" data-k="all">전체 초기화</a></div></div>`
      : '<span class="ls-note">매매·전세·월세를 고르면 금액으로 거를 수 있어요</span>'}
  </div>
  <div class="ls-filter">
      <select data-f="who"><option value="">우리+타사</option><option value="ours" ${filt.who === 'ours' ? 'selected' : ''}>우리 매물</option><option value="other" ${filt.who === 'other' ? 'selected' : ''}>타사 매물</option></select>
      <input data-f="q" placeholder="검색 (동·중개사·메모)" value="${esc(filt.q)}">
      <button type="button" data-a="addMine">+ 매물 직접 등록</button>
      <label class="ls-note" style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" data-a2="group" ${groupOn ? 'checked' : ''} style="width:auto"> 같은 집 묶어 보기</label>
      <label class="ls-note" style="display:inline-flex;gap:4px;align-items:center" title="같은 평형 최근 3개월 실거래 중간값보다 5% 넘게 싼 집 (저층 제외)"><input type="checkbox" data-a2="cheap" ${filt.cheap ? 'checked' : ''} style="width:auto"> 급매 후보만</label>`;
}
function bookHTML(cs) {
  const multi = cs.length > 1, c = cs[0];
  const all = gather(cs);
  const opi = !multi && isOpi(c);
  let list;
  if (opi) { // 전세 → 월세 → 매매, 그 안에서 건물별로 묶음 (건물 순서는 싼 매물 순)
    const rows = sortRows(rowsFilter(c, all)), lo = {};
    rows.forEach(u => { const k = u.trade + '|' + bldBase(u.dong); if (lo[k] == null) lo[k] = rows.indexOf(u); });
    rows.sort((a, b) => (TORD_OPI[a.trade] ?? 9) - (TORD_OPI[b.trade] ?? 9) || lo[a.trade + '|' + bldBase(a.dong)] - lo[b.trade + '|' + bldBase(b.dong)] || rows.indexOf(a) - rows.indexOf(b));
    list = []; let lt = '', lb = '';
    rows.forEach(u => {
      const b = bldBase(u.dong) || '건물명 없음';
      if (u.trade !== lt) { lt = u.trade; lb = ''; const n = rows.filter(x => x.trade === lt); list.push({ _sec: true, trade: lt, n: n.length, b: new Set(n.map(x => bldBase(x.dong))).size }); }
      if (b !== lb) { lb = b; const g = rows.filter(x => x.trade === lt && (bldBase(x.dong) || '건물명 없음') === b); list.push({ _bld: true, trade: lt, name: b, g }); }
      list.push(u);
    });
  } else list = groupRows(sortRows(rowsFilter(c, all)), c);
  const th = (k, t) => `<th data-sort="${k}">${t}${sortBy === k ? ' ▾' : ''}</th>`;
  const COLS = multi ? 13 : 12;
  const ek = u => `${u.cx}::${u.k}`;
  const kpiTag = filt.kpi ? `<span class="tag ${filt.kpi === 'new' ? 'n' : filt.kpi}" style="margin-right:6px">${{ new: '신규만', dn: '가격 내린 집만', up: '가격 올린 집만' }[filt.kpi]} <a href="#" data-kpi="${filt.kpi}">✕</a></span>` : '';
  return filterBar(all, c) + kpiTag + `<span class="ls-note">${list.filter(u => !u._sec && !u._bld && !u._grp).length}건${opi ? ' · 전세 → 월세 → 매매, 건물별로 묶음' : ''}${opi && exBlds(c).length ? ` · 뺀 건물: ${exBlds(c).map(b => `${esc(b)} <a href="#" data-unexb="${esc(b)}" title="다시 넣기 (다음 붙여넣기부터)">↺</a>`).join(', ')}` : ''} · 노란 줄 = 우리 매물 · ✎ 로 확인된 호수·공동중개·메모 입력</span></div>
    <div class="ls-tbl"><table><tr><th class="mh">우리</th>${multi ? th('cx', '단지') : ''}${th('dong', opi ? '동' : '동')}<th>호수</th>${th('floor', '층')}${th('area', '타입 · 전용')}<th class="mh">향</th><th>거래</th>${th('price', '가격')}<th>상태</th><th class="mh">중개사</th>${th('date', '확인일').replace('<th ', '<th class="mh" ')}<th>메모</th></tr>
    ${editKey === 'new' ? editRowHTML(c, null, COLS) : ''}
    ${list.map(u => {
      if (u._grp) return grpHeadHTML(u, COLS);
      if (u._sec) return `<tr class="sec ${TCLS[u.trade] || ''}"><td colspan="${COLS}"><b>${u.trade}</b> ${u.n}건 <span class="ls-note">· 건물 ${u.b}곳</span></td></tr>`;
      if (u._bld) { const v = u.g.map(x => x.min).filter(Boolean), sz = [...new Set(u.g.map(x => Math.floor(x.excl || 0)).filter(Boolean))].sort((a, b) => a - b);
        return `<tr class="grp gs bld"><td colspan="${COLS}">🏢 <b>${esc(u.name)}</b> <button type="button" class="exb" data-exb="${esc(u.name)}" title="이 건물을 오피스텔 탭에서 빼기 (아파트·주상복합 아파트 등)">빼기</button> <span class="ls-note">${u.g.length}건${v.length ? ` · ${u.trade === '월세' ? '보증금 ' : ''}${W(Math.min(...v))}${Math.max(...v) > Math.min(...v) ? ' ~ ' + W(Math.max(...v)) : ''}` : ''}${sz.length ? ` · 전용 ${sz.join('·')}㎡` : ''}</span></td></tr>`; }
      const uc = S.cx[u.cx] || c, L = layoutOf(uc);
      const g = guessHo(u, L), from = u._from, n = noteOf(uc, u);
      const st = (u.manual ? '<span class="tag m">직접 등록</span>' : '') + (u._new ? '<span class="tag n">신규</span>' : '') +
        (from != null ? `<span class="tag ${u.min < from ? 'dn' : 'u'}">${u.min < from ? '▼' : '▲'} ${W(Math.abs(u.min - from))}</span>` : '');
      const nf = floorFromHo(n.ho);
      const fl = u.floor ? `${u.floor}${u.total ? '/' + u.total : ''}층` : nf ? `${nf}${u.total ? '/' + u.total : ''}층` : u.band ? `${u.band}${u.total ? '/' + u.total : ''}층` : '<span class="ls-note">-</span>';
      const hoCell = n.ho ? `<td class="ho ok" title="확인된 호수">✔ ${esc(String(n.ho).replace(/호$/, ''))}호</td>` : `<td class="ho ${g.sure ? 'sure' : 'maybe'}${g.vague ? ' vague' : ''}"${g.full ? ` title="후보: ${esc(g.full)}"` : ''}>${esc(g.text)}</td>`;
      const ag = isOurs(uc, u) ? '<span class="tag o">우리</span>' : '';
      const agList = u.agencies.map(a => a.replace(/공인중개사사무소|부동산중개법인|공인중개사/g, '').trim());
      const agTxt = agList.join(', ');
      const cnt = Math.max(u.count, agList.length);
      const agShort = agList.length ? agList[0] + (cnt > 1 ? ` 외 ${cnt - 1}곳` : '') : (cnt > 1 ? `${cnt}곳` : '');
      const memo = [n.partner && `🤝 ${n.partner}`, n.memo].filter(Boolean).join(' · ');
      const row = `<tr class="${isOurs(uc, u) ? 'ours' : ''}${u._in ? ' gm' + (u._in === 'strong' ? ' gs' : ' gw') : ''}"><td class="mh"><input type="checkbox" data-our="${esc(ek(u))}" ${isOurs(uc, u) ? 'checked' : ''} ${u.ours || u.manual ? 'disabled title="우리 매물"' : ''}></td>
        ${multi ? `<td>${esc(uc.name)}</td>` : ''}<td>${opi ? esc(u.dong.slice(bldBase(u.dong).length).trim().replace(/^1동$/, '')) || '<span class="ls-note">〃</span>' : u.dong ? esc(DN(u.dong)) : '-'}</td>${hoCell}<td>${fl}${u.dir ? `<span class="mo ls-note"> ${esc(u.dir)}</span>` : ''}${u.guess ? ' <span class="tag h" title="저/중/고 광고를 같은 집으로 묶음">묶음</span>' : ''}</td>
        <td>${esc(u.type)}<span class="mx">${u.excl ? ' · ' + (u.py ? '전용 ' + Math.round(u.excl / 3.3058) + '평' : u.excl + '㎡') : ''}</span>${unitTag(u) ? ' <span class="tag h" title="배치도에 분리형으로 적힌 타입">분리형</span>' : ''}</td><td class="mh">${esc(u.dir)}</td><td class="${TCLS[u.trade] || ''}"><b>${u.trade}</b></td><td class="r"><b class="${TCLS[u.trade] || ''}">${priceText(u)}</b>${gapHTML(u)}${offerHTML(u)}${rtHint(u)}</td><td>${st}${histHTML(u)}</td>
        <td class="ag mh" title="${esc(agTxt)}"><div class="clip">${ag}${esc(agShort)}</div></td><td class="mh">${u.date ? u.date.slice(5) : ''}</td>
        <td class="memo" title="${esc(memo)}">${cmpBtn(u)}<button type="button" class="pen" data-edit="${esc(ek(u))}" title="호수·공동중개·메모 입력">✎</button><span class="clip" style="display:inline">${esc(memo)}</span></td></tr>`;
      return row + (editKey === ek(u) ? editRowHTML(uc, u, COLS) : '');
    }).join('')}</table></div>
    ${multi || opi || layoutOf(c).length ? '' : `<p class="ls-note">호수 추정을 보려면 「동호수 배치도」에 동·라인·타입·향을 넣어 주세요.</p>`}`;
}
const unitLabel = (u, L) => { const n = S && S.cx[S.cur] ? noteOf(S.cx[S.cur], u) : {}; const g = n.ho ? { text: String(n.ho).replace(/호$/, '') + '호(확인)' } : guessHo(u, L); return `${u.dong ? DN(u.dong) + ' ' : ''}${g.text || (u.floor ? u.floor + '층' : u.band + '층')} · ${u.type}(${u.excl}㎡) ${u.dir} · ${u.trade} ${priceText(u)}`; };
// ================= 광고 분석 (전날 대비: 사라진 매물·중개사만 내림·신규·가격·중개사별) =================
const agOf = u => (u.agencies || []).map(shortAg).filter(Boolean);
const agMore = u => Math.max(0, (u.count || 0) - (u.agencies || []).length); // '중개사 N곳'인데 이름 모르는 곳
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
function firstSeen(c, u, d) { // 이 매물이 처음 보인 날 (최근 60일 안에서)
  const ds = dates(c).filter(x => x < d).reverse().slice(0, 60); let f = d, cur = u;
  for (const x of ds) { const v = c.snaps[x].find(w => sameUnit(cur, w)); if (!v) break; f = x; cur = v; }
  return f;
}
function goneVerdict(c, u, pd) {
  const dl = c.deals[u.k];
  if (u.trade === '매매' && dl) return { t: `거래 확인 ${dl.d.slice(5)} ${W(dl.p)}`, cls: 'ok', k: 'deal' };
  const age = u.date ? daysBetween(u.date, pd) : 0;
  if (age >= 25) return { t: `광고 기한 만료 가능 (확인 ${age}일 지남)`, cls: 'h', k: 'exp' };
  return { t: u.trade === '매매' ? '거래 추정' : '계약 추정', cls: 'g', k: 'sold' };
}
function chgHTML(c, d, pd, D) {
  if (!pd) return `<div class="card ls-note">비교할 이전 날짜가 없습니다. 내일 다시 붙여넣으면 ${d} 와 비교해 보여 드려요.</div>`;
  const L = layoutOf(c), prev = c.snaps[pd], cur = c.snaps[d];
  const NEW = freshOf(D, pd);
  const unitCell = u => { const n = noteOf(c, u), g = guessHo(u, L); return `${esc(u.dong ? DN(u.dong) + ' ' : '')}<b>${esc(n.ho ? String(n.ho).replace(/호$/, '') + '호✔' : g.sure ? g.text : (u.floor ? u.floor + '층' : (u.band || '?') + '층'))}</b> <span class="ls-note">${esc(u.type)} ${esc(u.dir)}${!g.sure && !n.ho && g.text && g.text !== '모름' ? ' · ' + esc(g.text) : ''}</span>`; };
  const trade = u => `<b class="${TCLS[u.trade] || ''}">${u.trade}</b>`;
  const price = u => `<b class="${TCLS[u.trade] || ''}">${priceText(u)}</b>`;
  const ags = u => esc(agOf(u).join(', ')) + (agMore(u) ? ` <span class="ls-note">외 ${agMore(u)}곳</span>` : '');
  // 중개사만 바뀐 매물 (집은 계속 광고중)
  const agChg = D.pairs.map(p => { const A = agOf(p.a), B = agOf(p.b); return { ...p, drop: A.filter(x => !B.includes(x)), add: B.filter(x => !A.includes(x)), keep: B.filter(x => A.includes(x)) }; }).filter(x => x.drop.length || x.add.length);
  const dropOnly = agChg.filter(x => x.drop.length);
  const gone = D.gone.map(u => ({ u, v: goneVerdict(c, u, pd), since: firstSeen(c, u, pd) }));
  const nSold = gone.filter(x => x.v.k !== 'exp').length, nExp = gone.length - nSold;
  // 중개사별
  const A = {};
  const ag = n => (A[n] = A[n] || { n, y: 0, t: 0, add: 0, drop: 0, gone: 0, solo: 0, neu: 0 });
  prev.forEach(u => agOf(u).forEach(n => ag(n).y++));
  cur.forEach(u => agOf(u).forEach(n => ag(n).t++));
  agChg.forEach(x => { x.drop.forEach(n => ag(n).drop++); x.add.forEach(n => ag(n).add++); });
  gone.forEach(x => { const a = agOf(x.u); a.forEach(n => { ag(n).drop++; ag(n).gone++; if (a.length === 1 && !agMore(x.u) && x.v.k !== 'exp') ag(n).solo++; }); });
  NEW.forEach(u => agOf(u).forEach(n => { ag(n).add++; ag(n).neu++; }));
  const agRows = Object.values(A).filter(x => x.add || x.drop || x.t).sort((a, b) => (b.drop + b.add) - (a.drop + a.add) || b.t - a.t);
  // 자동 해석
  const tops = (k, f) => agRows.filter(x => x[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, 3).map(f).join(', ');
  const notes = [];
  if (D.fuzzy) notes.push(`표기만 달라진 같은 집 ${D.fuzzy}건은 이어서 봤어요 (향 누락·'중층'↔'12층' 등).`);
  if (gone.length) notes.push(`목록에서 아예 빠진 집 ${gone.length}건 — 거래·계약 추정 ${nSold}건, 확인일이 25일 넘게 지나 광고 기한으로 내려갔을 수 있는 것 ${nExp}건.`);
  const bulk = agRows.filter(x => x.drop >= 5 && x.drop - x.gone >= 3);
  if (bulk.length) notes.push(`한 번에 많이 내린 곳: ${bulk.map(x => `${esc(x.n)} ${x.drop}건(그중 집이 다른 곳에선 계속 광고중 ${x.drop - x.gone}건)`).join(', ')} — 광고 기한 만료나 광고 정리일 가능성이 커요.`);
  const soloT = tops('solo', x => `${esc(x.n)} ${x.solo}건`);
  if (soloT) notes.push(`혼자 광고하던 집이 빠진 곳: ${soloT} — 그 중개사가 직접 거래했을 가능성이 높아요.`);
  const neuT = tops('neu', x => `${esc(x.n)} ${x.neu}건`);
  if (neuT) notes.push(`새 매물을 많이 올린 곳: ${neuT}.`);
  const card = (b, t, cls) => `<div class="${cls || ''}"><b>${b}</b><span>${t}</span></div>`;
  const tbl = (head, rows, empty) => rows.length ? `<div class="ls-tbl"><table><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr>${rows.join('')}</table></div>` : `<p class="ls-note">${empty || '없음'}</p>`;
  const our = u => isOurs(c, u) ? ' class="ours"' : '';
  const jump = [['a-gone', `빠진 집 ${gone.length}`], ['a-drop', `중개사만 내림 ${dropOnly.length}`], ['a-new', `신규 ${NEW.length}`], ['a-price', `가격 ${D.moved.length}`], ['a-ag', '중개사별'], ['a-comp', '우리 매물 경쟁'], ['a-temp', '시장 온도'], ['a-share', '점유율'], ['a-rep', '주간 리포트']];
  return `<div class="card"><h3 style="margin-top:0">${pd} → ${d} 광고 분석</h3>
    <div class="ls-jump">${jump.map(([id, t]) => `<a href="#${id}" data-jump="${id}">${t}</a>`).join('')}</div>
    <div class="ls-kpi">${card(`${prev.length} → ${cur.length}`, '매물 (같은 집 묶음)')}${card(NEW.length, '새로 나온 집', 'new')}${card(gone.length, `목록에서 빠진 집 (거래 추정 ${nSold})`, 'gone')}${card(dropOnly.length, '중개사만 내린 집 (집은 계속 광고)')}${card(D.moved.length, '가격 바뀜')}</div>
    ${notes.length ? `<ul class="ls-ana">${notes.map(n => `<li>${n}</li>`).join('')}</ul>` : ''}
    <h4 id="a-gone">📦 목록에서 빠진 집 ${gone.length}건 <span class="ls-note" style="font-weight:400">어느 중개사도 더 이상 광고하지 않음</span></h4>
    ${tbl(['매물', '거래', '마지막 가격', '광고하던 중개사', '처음 본 날', '확인일', '판정'], gone.sort((a, b) => a.v.k.localeCompare(b.v.k)).map(x => `<tr${our(x.u)}><td>${unitCell(x.u)}</td><td>${trade(x.u)}</td><td class="r">${price(x.u)}</td><td>${ags(x.u)}</td><td>${x.since.slice(5)}${x.since < pd ? ` <span class="ls-note">(${daysBetween(x.since, pd) + 1}일)</span>` : ''}</td><td>${esc((x.u.date || '').slice(5))}</td><td><span class="tag ${x.v.cls}">${x.v.t}</span></td></tr>`))}
    <h4 id="a-drop">🏃 중개사만 내린 집 ${dropOnly.length}건 <span class="ls-note" style="font-weight:400">집은 다른 중개사가 계속 광고중 → 거래보다는 광고 기한·정리일 가능성</span></h4>
    ${tbl(['매물', '거래', '가격', '내린 곳', '계속 광고중', '새로 붙은 곳'], dropOnly.map(x => `<tr${our(x.b)}><td>${unitCell(x.b)}</td><td>${trade(x.b)}</td><td class="r">${price(x.b)}</td><td style="color:#c0392b">${esc(x.drop.join(', '))}</td><td>${esc(x.keep.join(', ')) || '-'}${agMore(x.b) ? ` <span class="ls-note">외 ${agMore(x.b)}곳</span>` : ''}</td><td style="color:#1e7e34">${esc(x.add.join(', '))}</td></tr>`))}
    <h4 id="a-new">🆕 새로 나온 집 ${NEW.length}건</h4>
    ${tbl(['매물', '거래', '가격', '중개사', '확인일'], NEW.map(u => `<tr${our(u)}><td>${unitCell(u)}</td><td>${trade(u)}</td><td class="r">${price(u)}</td><td>${ags(u)}</td><td>${esc((u.date || '').slice(5))}</td></tr>`))}
    <h4 id="a-price">💲 가격 바뀐 집 ${D.moved.length}건</h4>
    ${tbl(['매물', '거래', '전', '후', '중개사'], D.moved.map(x => `<tr${our(x.u)}><td>${unitCell(x.u)}</td><td>${trade(x.u)}</td><td class="r">${x.u.trade === '월세' ? `${W(x.from)}/${x.fromR}` : W(x.from)}</td><td class="r">${price(x.u)} <span class="tag ${x.u.min < x.from ? 'dn' : 'u'}">${x.u.min < x.from ? '▼' : '▲'} ${W(Math.abs(x.u.min - x.from)) || (x.u.rent || 0) - x.fromR}</span></td><td>${ags(x.u)}</td></tr>`))}
    <h4 id="a-ag">🏢 중개사별 변동</h4>
    ${tbl(['중개사', '어제 → 오늘 (광고한 집)', '새로 올림', '내림', '내린 것 중 집이 빠짐', '혼자 하던 집이 빠짐 (기한 만료 추정 제외)'], agRows.map(x => `<tr${OUR_NAME.test(x.n) ? ' class="ours"' : ''}><td>${esc(x.n)}</td><td class="r">${x.y} → <b>${x.t}</b></td><td class="r" style="color:#1e7e34">${x.add ? '+' + x.add : ''}</td><td class="r" style="color:#c0392b">${x.drop ? '−' + x.drop : ''}</td><td class="r">${x.gone || ''}</td><td class="r">${x.solo ? `<b>${x.solo}</b>` : ''}</td></tr>`), '중개사 이름이 붙은 광고가 없어요')}
    <p class="ls-note">· '중개사 N곳'으로 묶여 있으면 첫 중개사 이름만 알 수 있어요. 네이버에서 「매물목록 펼치기」를 누른 뒤 복사하면 중개사별로 더 정확해져요.<br>· 매매 '거래 추정'은 「거래 추정」 탭의 「실거래가로 거래 확인」으로 국토부 신고와 맞춰 볼 수 있어요 (계약 후 30일 안에 신고).</p></div>`;
}
// 모든 날짜를 이어서 사라진 매물 이력 (사라진 날짜 기준, 다시 나타나면 제외)
function goneLog(c) {
  const ds = dates(c), log = [];
  for (let i = 1; i < ds.length; i++) {
    const D = diff(c.snaps[ds[i - 1]], c.snaps[ds[i]]);
    D.gone.forEach(u => {
      const back = ds.slice(i + 1).some(x => c.snaps[x].some(v => sameUnit(u, v)));
      if (!back) log.push({ u, on: ds[i], last: ds[i - 1] });
    });
  }
  return log.reverse();
}
function goneHTML(c) {
  const L = layoutOf(c), log = goneLog(c);
  return `<div class="card"><div class="ls-row" style="margin:0 0 8px"><b>사라진 매물 ${log.length}건</b>
    <button type="button" data-a="deals">실거래가로 거래 확인</button>
    <span class="ls-note">국토부 실거래 신고(계약 후 30일 이내)와 동·층·면적이 맞으면 '거래 확인'으로 바뀝니다.</span></div>
    ${log.length ? `<div class="ls-tbl"><table><tr><th>사라진 날</th><th>매물</th><th>마지막 가격</th><th>판정</th></tr>
    ${log.map(x => {
      const dl = c.deals[x.u.k];
      const j = x.u.trade !== '매매' ? '<span class="tag h">전월세 — 계약 추정</span>'
        : dl ? `<span class="tag ok">거래 확인</span> ${dl.d} ${W(dl.p)} (${dl.f}층)` : '<span class="tag g">거래 추정</span>';
      return `<tr class="${isOurs(c, x.u) ? 'ours' : ''}"><td>${x.on}</td><td>${esc(unitLabel(x.u, L))}</td><td class="r">${priceText(x.u)}</td><td>${j}</td></tr>`;
    }).join('')}</table></div>` : '<p class="ls-note">아직 사라진 매물이 없습니다. 날짜별로 2번 이상 붙여넣으면 생깁니다.</p>'}</div>`;
}
function setHTML(c) {
  const L = layoutOf(c);
  return `<div class="card ls-set"><h3 style="margin-top:0">${esc(c.name)} 동호수 배치도</h3>
    <p class="ls-note">한 줄에 하나씩 <b>동 라인 타입 향</b>. 같은 타입·향 라인이 여러 개면 쉼표로. 향은 몰라도 됩니다.<br>
    예) <code>307동 1호 80E 남향</code> · <code>307동 2,3호 80B 남서향</code> · <code>412 4 113E 남</code><br>분리형 같은 특별한 타입은 <code>84C 분리형투룸</code>처럼 한 줄로 적으면 따로 봐요.<br>1단지·2단지로 나눠 보려면 한 줄에 <code>1단지 101~108동</code> · <code>2단지 109~115, 120동</code> 처럼 적어 주세요.</p>
    <textarea id="lsLayout" spellcheck="false">${esc(c.layout && c.layout.trim() ? c.layout : (DEFAULT_LAYOUT[c.id] || ''))}</textarea>
    <div class="ls-row"><button class="primary" data-a="saveLayout" type="button">배치도 저장</button><span class="ls-note">인식된 라인 ${L.length}개</span></div>
    <h4>실거래 조회 이름</h4>
    <p class="ls-note">국토부 실거래에 단지 이름이 다르게 올라가 있으면 여기에 적어 주세요 (쉼표로 여러 개). 비워두면 「${esc([c.name, ...(OLD_NAMES[c.id] || [])].join('」, 「'))}」로 찾습니다.</p>
    <input id="lsAlias" value="${esc(c.aliases)}" placeholder="${esc(c.name)}">
    <div class="ls-row"><button data-a="delDate" type="button">${S.date} 자료 지우기</button>${DEFAULT_CX.some(x => x.id === c.id) ? '' : '<button data-a="delCx" type="button">이 단지 삭제</button>'}</div></div>`;
}

// ================= 실거래 확인 =================
async function checkDeals() {
  const c = CX(), log = goneLog(c).filter(x => x.u.trade === '매매' && !c.deals[x.u.k]);
  if (!log.length) { msg('확인할 매매 매물이 없습니다'); return; }
  if (typeof dataKey !== 'function' || typeof getJson !== 'function') throw new Error('실거래 조회 기능을 불러오지 못했습니다');
  const names = [c.name, ...(OLD_NAMES[c.id] || []), ...String(c.aliases || '').split(',')].map(nz).filter(Boolean);
  const months = new Set();
  log.forEach(x => { const d = new Date(x.last); for (let k = -1; k <= 1; k++) { const m = new Date(d.getFullYear(), d.getMonth() + k, 1); if (m <= new Date()) months.add(`${m.getFullYear()}${pad(m.getMonth() + 1)}`); } });
  msg(`실거래 조회 중… (${months.size}개월)`);
  const all = (await Promise.all([...months].map(async ym => {
    try {
      const j = await getJson(`https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev?serviceKey=${dataKey()}&LAWD_CD=${c.lawd || '11440'}&DEAL_YMD=${ym}&numOfRows=1000&pageNo=1&_type=json`);
      const it = j.response?.body?.items?.item; return it == null ? [] : Array.isArray(it) ? it : [it];
    } catch (e) { return []; }
  }))).flat().filter(t => !String(t.cdealType || '').trim() && names.some(n => nz(t.aptNm).includes(n)));
  let hit = 0;
  const used = new Set();
  for (const x of log) {
    const dong = x.u.dong.replace(/^0+/, '');
    const m = all.find(t => {
      const id = `${t.aptDong}|${t.floor}|${t.dealYear}${t.dealMonth}${t.dealDay}|${t.dealAmount}`;
      if (used.has(id)) return false;
      const d = `${t.dealYear}-${pad(t.dealMonth)}-${pad(t.dealDay)}`;
      const sameDong = !String(t.aptDong || '').trim() || String(t.aptDong).replace(/동$/, '').replace(/^0+/, '').toUpperCase() === dong;
      const fl = +t.floor;
      const sameFloor = x.u.floor ? fl === x.u.floor : bandFits(x.u.band, fl, x.u.total);
      const near = (new Date(d) - new Date(x.last)) / 864e5;
      return sameDong && sameFloor && Math.abs(+t.excluUseAr - x.u.excl) < 0.6 && near >= -45 && near <= 40 && String(t.aptDong || '').trim();
    });
    if (m) {
      used.add(`${m.aptDong}|${m.floor}|${m.dealYear}${m.dealMonth}${m.dealDay}|${m.dealAmount}`);
      c.deals[x.u.k] = { d: `${m.dealYear}-${pad(m.dealMonth)}-${pad(m.dealDay)}`, p: man(String(m.dealAmount)), f: +m.floor };
      hit++;
    }
  }
  save(); render();
  msg(`실거래 ${all.length}건 중 ${hit}건이 사라진 매물과 맞았습니다${hit < log.length ? ' — 나머지는 아직 신고 전이거나 광고만 내린 것일 수 있어요' : ''}`);
}


// ================= 거래내역 붙여넣기 (부동산 앱 '거래현황' 화면: 동까지 나옴) =================
// 예) 26.11 22 14 전세9억 5,000 59 110동18층 / 19 월세1억 /360 59 106동12층
function parseDeals(text) {
  const t = String(text).replace(/\r/g, '').replace(/\n/g, '\t');
  const rx = /(?:(\d{2})\.(\d{1,2})\s+)?(\d{1,2})\s+(?:\d{1,3}\s+)?(매매|전세|월세)\s*([\d억,\s/]+?)\s+(\d{2,3})\s+([A-Z]?\d+)동\s*(B?\d+)층/g;
  const out = []; let ym = null, m;
  while ((m = rx.exec(t))) {
    if (m[1]) ym = `20${m[1]}-${pad(m[2])}`;
    if (!ym) continue;
    const [dp, mp] = m[5].split('/');
    const dep = man(dp), mon = mp ? man(mp) : 0;
    out.push({ d: `${ym}-${pad(m[3])}`, dong: m[7], f: +m[8].replace('B', '-'), t: +m[6], trade: m[4], p: dep, mon });
  }
  return out;
}
const histKey = h => [h.d, h.dong, h.f, h.trade, h.p, h.mon].join('|');
function importDeals(list) {
  // 동이 가장 많이 맞는 단지에 넣는다 (지금 고른 단지가 맞으면 그 단지)
  const ds = [...new Set(list.map(h => h.dong))];
  const score = c => { const L = new Set(parseLayout(c.layout && c.layout.trim() ? c.layout : (DEFAULT_LAYOUT[c.id] || '')).map(r => r.dong)); return ds.filter(d => L.has(d)).length / ds.length; };
  const cs = Object.values(S.cx), cur = isAll() ? null : CX();
  let c = cur && score(cur) >= 0.8 ? cur : cs.slice().sort((a, b) => score(b) - score(a))[0];
  if (!c || score(c) < 0.5) { if (!cur) { msg('어느 단지 거래인지 모르겠어요. 위에서 단지를 먼저 고른 뒤 붙여넣어 주세요.'); return; } c = cur; }
  c.hist = c.hist || [];
  const have = new Set(c.hist.map(histKey)); let add = 0;
  list.forEach(h => { if (!have.has(histKey(h))) { c.hist.push(h); have.add(histKey(h)); add++; } });
  c.hist.sort((a, b) => b.d.localeCompare(a.d));
  S.cur = c.id; S.view = 'rt'; save(); $l('lsText').value = ''; render();
  autoSync(c, `${c.name} 거래내역 ${list.length}건 중 새로 ${add}건 추가 (${list[list.length - 1].d} ~ ${list[0].d})`);
}
const TCLS = { 매매: 't-s', 전세: 't-j', 월세: 't-w' };
// 국토부 실거래 + 붙여넣은 거래내역을 하나로 (같은 거래는 합쳐서 동을 채움)
const RTC = new Map();
function rtRows(c) {
  const sig = [c.rt && c.rt.at, (c.rt && c.rt.trade.length) || 0, (c.hist || []).length, JSON.stringify(c.rtMark || {}).length, JSON.stringify(c.rtRule || []), (c.layout || '').length].join('|');
  const hit = RTC.get(c.id); if (hit && hit.sig === sig) return hit.rows;
  const rows = rtRowsRaw(c); RTC.set(c.id, { sig, rows }); return rows;
}
function rtRowsRaw(c) {
  const out = [], rt = c.rt || { trade: [], rent: [] }, used = new Set();
  rt.trade.forEach(r => out.push({ d: r.d, dong: r.dong, f: r.f, a: r.a, trade: '매매', p: r.p, mon: 0, x: r.x, src: 'g' }));
  rt.rent.forEach(r => out.push({ d: r.d, dong: r.dong || '', f: r.f, a: r.a, trade: r.mon ? '월세' : '전세', p: r.dep, mon: r.mon, ct: r.ct, term: r.term, pd: r.pd, pm: r.pm, src: 'g' }));
  (c.hist || []).forEach(h => {
    const i = out.findIndex((r, k) => !used.has(k) && r.src === 'g' && r.d === h.d && r.f === h.f && r.trade === h.trade && r.p === h.p && (r.mon || 0) === (h.mon || 0) && Math.abs(Math.floor(r.a) - h.t) <= 2);
    if (i >= 0) { used.add(i); out[i].dong = out[i].dong || h.dong; out[i].src = 'gp'; }
    else out.push({ d: h.d, dong: h.dong, f: h.f, a: h.t, trade: h.trade, p: h.p, mon: h.mon, src: 'p' });
  });
  return markRows(c, out.sort((a, b) => b.d.localeCompare(a.d) || b.f - a.f));
}
const sizeOfA = a => Math.floor(a);
// 특수 거래 표시: 가족간·특수 / 분리형 / 기타 → 시세 요약·매물 비교에서 뺌
const MK = ['가족간·특수', '분리형', '기타 제외'];
const dealKey = r => [r.d, r.dong || '', r.f, r.trade, r.p, r.mon || 0].join('|');
function markRows(c, rows) {
  const M = c.rtMark || {}, R = c.rtRule || [], T = typeTags(c), L = Object.keys(T).length ? layoutOf(c) : [];
  // 그 동·평형에 분리형 타입이 있으면 (예: 106동 84C) 낮은 거래를 분리형으로 추정, 그 동이 전부 분리형이면 확정
  const tagDong = r => { const rs = L.filter(x => x.dong === r.dong && Math.abs(tNum(x.type) - r.a) <= 2.5); return rs.some(x => T[x.type]); };
  const allTag = r => { const rs = L.filter(x => x.dong === r.dong && Math.abs(tNum(x.type) - r.a) <= 2.5); return rs.length && rs.every(x => T[x.type]); };
  rows.forEach(r => {
    const m = M[dealKey(r)];
    if (m) { r.mk = m === 'ok' ? '' : m; r.mkHand = true; }
    else if (allTag(r)) { r.mk = '분리형'; r.mkSep = true; }
  });
  // 자동: 같은 평형 중간값보다 매매 25%·전세 40% 넘게 낮으면 '특수 의심'
  const med = {};
  const mkey = r => r.trade + '|' + sizeOfA(r.a) + (isOpi(c) ? '|' + r.dong : '');
  rows.filter(r => !r.mk && !r.x && r.trade !== '월세').forEach(r => { const k = mkey(r); (med[k] = med[k] || []).push(r.p); });
  Object.keys(med).forEach(k => { const v = med[k].sort((a, b) => a - b); med[k] = v.length >= 3 ? v[Math.floor(v.length / 2)] : 0; });
  rows.forEach(r => {
    if (r.mk || r.mkHand || r.x || (r.trade === '월세' && !R.length)) return;
    const m = med[mkey(r)];
    // 동·층 규칙(예: 104동 4층 84 분리형)은 그 층의 다른 호수와 섞이지 않게 같은 평형보다 15% 넘게 낮은 거래에만
    const rule = R.find(x => x.dong === r.dong && x.f === r.f && x.size === sizeOfA(r.a));
    if (rule && m && r.p < m * 0.85) { r.mk = rule.reason; r.mkRule = true; return; }
    if (m && r.p < m * 0.85 && tagDong(r)) { r.mk = '분리형'; r.mkAuto = true; r.mkSep = true; return; }
    if (m && r.p < m * (r.trade === '매매' ? 0.75 : 0.6)) { r.mk = '특수 의심'; r.mkAuto = true; }
  });
  return rows;
}

// ================= 최근 3개월 실거래 (매매·전세·월세) =================
const RT_DAYS = 90, RT_FETCH = 365, RT_TTL = 6 * 3600e3; // 매물 옆 비교는 3개월, 불러오기·실거래 탭은 1년
let rtBusy = false, rtErr = '';
const rtNames = c => [c.name, ...(OLD_NAMES[c.id] || []), ...String(c.aliases || '').split(',')].map(nz).filter(Boolean);
const arr0 = it => it == null ? [] : Array.isArray(it) ? it : [it];
async function rtFetch(svc, lawd, ym) {
  const j = await getJson(`https://apis.data.go.kr/1613000/${svc}?serviceKey=${dataKey()}&LAWD_CD=${lawd}&DEAL_YMD=${ym}&numOfRows=1000&pageNo=1&_type=json`);
  const h = j.response?.header; if (h && h.resultCode && !/^0+$/.test(String(h.resultCode))) throw new Error(h.resultMsg || h.resultCode);
  return arr0(j.response?.body?.items?.item);
}
// 오피스텔 탭에 최근 나온 건물 이름 (실거래를 이 건물들만 가져옴)
const opiBlds = c => { const m = new Set(); dates(c).slice(-14).forEach(d => c.snaps[d].forEach(u => { const b = bldBase(u.dong); if (b && b !== '건물명 없음') m.add(b); })); (c.manual || []).forEach(x => x.dong && m.add(bldBase(x.dong))); return [...m].sort(); };
async function loadRT(cs) {
  if (typeof dataKey !== 'function' || typeof getJson !== 'function') throw new Error('실거래 조회 기능을 불러오지 못했습니다');
  const now = new Date(), from = ymd(new Date(now - RT_FETCH * 864e5)), yms = [];
  for (let k = 0; k <= 12; k++) { const m = new Date(now.getFullYear(), now.getMonth() - k, 1); yms.push(`${m.getFullYear()}${pad(m.getMonth() + 1)}`); }
  const SVC = { T: 'RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev', R: 'RTMSDataSvcAptRent/getRTMSDataSvcAptRent', OT: 'RTMSDataSvcOffiTrade/getRTMSDataSvcOffiTrade', OR: 'RTMSDataSvcOffiRent/getRTMSDataSvcOffiRent' };
  const jobs = new Set(); cs.forEach(c => { const l = c.lawd || '11440'; (isOpi(c) ? ['OT', 'OR'] : ['T', 'R']).forEach(t => jobs.add(l + '|' + t)); });
  const got = {}, errs = [];
  await Promise.all([...jobs].flatMap(j => { const [l, t] = j.split('|'); return yms.map(async ym => {
    try { (got[l + t] = got[l + t] || []).push(...await rtFetch(SVC[t], l, ym)); } catch (e) { errs.push((t.startsWith('O') ? '오피스텔 ' : '') + (t.endsWith('T') ? '매매 ' : '전월세 ') + e.message); }
  }); }));
  const dt = x => `${x.dealYear}-${pad(x.dealMonth)}-${pad(x.dealDay)}`;
  for (const c of cs) {
    const l = c.lawd || '11440', nm = rtNames(c), o = isOpi(c), bs = o ? opiBlds(c) : [];
    // 오피스텔: 매물에 나온 건물 이름과 맞는 거래만, dong 자리에 그 건물 이름
    const bOf = x => bs.find(b => bldSame(b, x.offiNm)) || '';
    const mine = x => o ? !!bOf(x) : nm.some(n => nz(x.aptNm).includes(n));
    const T = got[l + (o ? 'OT' : 'T')], Rn = got[l + (o ? 'OR' : 'R')];
    const trade = (T || []).filter(x => mine(x) && dt(x) >= from).map(x => ({ d: dt(x), dong: o ? bOf(x) : String(x.aptDong || '').trim().replace(/동$/, ''), f: +x.floor, a: +x.excluUseAr, p: man(String(x.dealAmount)), x: !!String(x.cdealType || '').trim() }));
    const rent = (Rn || []).filter(x => mine(x) && dt(x) >= from).map(x => ({ d: dt(x), dong: o ? bOf(x) : '', f: +x.floor, a: +x.excluUseAr, dep: man(String(x.deposit)), mon: +String(x.monthlyRent || '0').replace(/\D/g, '') || 0,
      ct: String(x.contractType || '').trim(), term: String(x.contractTerm || '').trim(), pd: man(String(x.preDeposit || '')), pm: +String(x.preMonthlyRent || '').replace(/\D/g, '') || 0 }));
    const sort = a => a.sort((p, q) => q.d.localeCompare(p.d));
    if (T || Rn) c.rt = { at: Date.now(), span: RT_FETCH, trade: sort(trade), rent: sort(rent), bk: bs.join(',') };
  }
  rtErr = errs.length ? errs[0] : '';
  save();
}
function ensureRT(cs) {
  if (rtBusy || typeof dataKey !== 'function' || typeof getJson !== 'function') return;
  const stale = cs.filter(c => !c.rt || c.rt.span !== RT_FETCH || Date.now() - c.rt.at > RT_TTL || (isOpi(c) && (c.rt.bk || '') !== opiBlds(c).join(',')));
  if (!stale.length) return;
  rtBusy = true;
  loadRT(stale).catch(e => { rtErr = e.message; }).finally(() => { rtBusy = false; stale.forEach(c => { if (!c.rt || c.rt.span !== RT_FETCH || (isOpi(c) && (c.rt.bk || '') !== opiBlds(c).join(','))) c.rt = { at: Date.now(), span: RT_FETCH, trade: (c.rt || {}).trade || [], rent: (c.rt || {}).rent || [], bk: isOpi(c) ? opiBlds(c).join(',') : '' }; }); render(); });
}
const rtKind = r => r.mon ? '월세' : '전세';
const mmdd = d => d.slice(5).replace('-', '/');
// 매물장 가격 칸 아래: 같은 면적·같은 거래의 가장 최근 실거래 (같은 동 거래가 있으면 같이)
const rtPrice = r => r.trade === '월세' ? `${W(r.p) || 0}/${r.mon}` : W(r.p);
function rtHint(u) {
  const c = S.cx[u.cx] || CX(); if (!c || !u.excl) return '';
  const since = ymd(new Date(Date.now() - RT_DAYS * 864e5));
  const sep = unitTag(u), ob = isOpi(c) ? bldBase(u.dong) : null, list = rtRows(c).filter(r => !r.x && (sep ? r.mk === '분리형' : !r.mk) && r.d >= since && r.trade === u.trade && (u.py ? Math.abs(r.a - u.excl) <= 1.7 : Math.abs(sizeOfA(r.a) - sizeOfA(u.excl)) <= 1) && (ob === null || r.dong === ob));
  if (!list.length) return '';
  const one = r => `${rtPrice(r)} · ${mmdd(r.d)} ${r.dong ? DN(r.dong) + ' ' : ''}${r.f}층`;
  const sd = ob === null && u.dong && list[0].dong !== u.dong && list.find(r => r.dong === u.dong);
  const all = list.slice(0, 15).map(r => `${r.d} ${r.dong ? DN(r.dong) + ' ' : ''}${r.f}층 ${rtPrice(r)}${r.ct ? ' ' + r.ct : ''}`).join('\n');
  return `<div class="ls-note rt" title="최근 3개월 실거래 ${list.length}건\n${esc(all)}">실거래 ${one(list[0])}${list.length > 1 ? ` (${list.length}건)` : ''}${sd ? `<br>같은 동 ${one(sd)}` : ''}</div>`;
}
// 전용 → 평형 (매물의 공급면적으로, 없으면 대략 전용×1.35)
function pyOf(c, size) {
  const sup = [];
  Object.values(c.snaps || {}).slice(-3).forEach(us => us.forEach(u => { if (u.supply && Math.floor(u.excl) === size) sup.push(u.supply); }));
  return Math.round((sup.length ? sup.sort((a, b) => a - b)[Math.floor(sup.length / 2)] : size * (isOpi(c) ? 1.9 : 1.35)) / 3.3058);
}
function rtHTML(c) {
  const TS = S.rtTs || ['매매', '전세', '월세'], SZ = S.rtSz || [], P = S.rtP || 365, since = ymd(new Date(Date.now() - P * 864e5));
  const BL = isOpi(c) ? (S.rtB || []) : [];
  const base = rtRows(c).filter(r => r.d >= since && (!BL.length || BL.includes(r.dong)));
  const szKey = r => sizeOfA(r.a) + (r.mk === '분리형' ? '분리형' : '');
  const rows = base.filter(r => TS.includes(r.trade) && (!SZ.length || SZ.includes(szKey(r))));
  const ok = rows.filter(r => !r.x && (!r.mk || r.mk === '분리형'));
  // 위: 거래 종류 · 기간 · 평형
  const tbtn = (t, cls) => `<button type="button" class="rt-t ${cls} ${TS.includes(t) ? 'on' : ''}" data-rtt="${t}">${t}</button>`;
  const pbtn = (v, t) => `<button type="button" class="rt-p ${P == v ? 'on' : ''}" data-rtp="${v}">${t}</button>`;
  const sizes = [...new Set(base.filter(r => !r.x && TS.includes(r.trade)).map(szKey))].sort((a, b) => parseInt(a) - parseInt(b) || a.length - b.length);
  const cntS = k => base.filter(r => !r.x && TS.includes(r.trade) && szKey(r) === k).length;
  const sbtn = (k, t, n) => `<button type="button" class="rt-s ${k ? (SZ.includes(k) ? 'on' : '') : (SZ.length ? '' : 'on')}" data-rts="${k}"><b>${t}</b>${n != null ? `<small>${n}건</small>` : ''}</button>`;
  const hi = t => { const v = ok.filter(r => r.trade === t && r.mk !== '분리형'); if (!v.length) return ''; const m = v.reduce((a, b) => b.p > a.p ? b : a); return `<span>${t}최고 <span class="ls-note">${m.d.slice(2, 7).replace('-', '.')}</span> <b class="${TCLS[t]}">${W(m.p)}</b> <small class="ls-note">${sizeOfA(m.a)}㎡ ${m.dong ? DN(m.dong) + ' ' : ''}${m.f}층</small></span>`; };
  // 목록: 월이 바뀔 때만 '26.11' 표시
  let lastYm = '';
  const list = rows.map(r => {
    const ym = r.d.slice(2, 7).replace('-', '.'), showYm = ym !== lastYm; lastYm = ym;
    const tip = [r.ct, r.term && '계약기간 ' + r.term, r.ct === '갱신' && (r.pd || r.pm) ? `종전 ${W(r.pd)}${r.pm ? '/' + r.pm : ''}` : '', r.src === 'p' ? '붙여넣은 거래' : r.src === 'gp' ? '국토부+붙여넣기' : '국토부', r.a + '㎡'].filter(Boolean).join(' · ');
    const pr = r.trade === '월세' ? `${W(r.p) || '0'} /${r.mon}` : W(r.p);
    return `<tr class="${showYm ? 'ym ' : ''}${r.x ? 'rtx' : ''}${r.mk && r.mk !== '분리형' ? ' rtm' : ''}" title="${esc(tip)}">
      <td class="c-ym">${showYm ? ym : ''}</td><td class="c-d">${r.d.slice(8)}</td>
      <td class="c-p"><small class="${TCLS[r.trade]}">${r.trade}</small> <b class="${TCLS[r.trade]}">${pr}</b>${r.ct === '갱신' ? ' <span class="rt-b">갱신</span>' : ''}${r.x ? ' <span class="rt-b">해제</span>' : ''}${r.mk ? ` <span class="rt-b ${r.mk === '분리형' ? 'sep' : ''}">${esc(r.mkAuto ? r.mk + '?' : r.mk)}</span>` : ''}</td>
      <td class="c-t">${sizeOfA(r.a)}</td><td class="c-dong">${esc(DN(r.dong))}</td><td class="c-f">${r.f}층</td>
      <td class="c-m">${r.x ? '' : `<select data-mk="${esc(dealKey(r))}" data-mkd="${esc(r.dong || '')}" data-mkf="${r.f}" data-mks="${sizeOfA(r.a)}" class="mk ${r.mk ? 'on' : ''}" title="시세 반영">
        <option value="">${r.mkAuto ? '자동' : r.mkSep ? '배치도' : '정상'}</option>${r.mkAuto || r.mkSep ? '<option value="ok">일반</option>' : ''}${MK.map(m => `<option value="${m}" ${r.mkHand && r.mk === m ? 'selected' : ''}>${m.replace('가족간·특수', '가족간').replace('기타 제외', '제외')}</option>`).join('')}</select>`}</td></tr>`;
  }).join('');
  // 오른쪽: 평형별 요약
  const grp = {}; ok.forEach(r => { const k = r.trade + '|' + szKey(r); (grp[k] = grp[k] || []).push(r); });
  const order = { 매매: 0, 전세: 1, 월세: 2 };
  const sum = Object.keys(grp).sort((a, b) => { const [ta, sa] = a.split('|'), [tb, sb] = b.split('|'); return order[ta] - order[tb] || parseInt(sa) - parseInt(sb) || sa.length - sb.length; }).map(k => {
    const g = grp[k], [t, sz] = k.split('|'), v = g.map(r => r.p), lo = Math.min(...v), hi2 = Math.max(...v);
    return `<tr><td><b class="${TCLS[t]}">${t}</b></td><td>${pyOf(c, parseInt(sz))}평 <small class="ls-note">${parseInt(sz)}㎡</small>${/분리형/.test(sz) ? ' <span class="rt-b sep">분리형</span>' : ''}</td><td class="r">${g.length}</td><td class="r"><b class="${TCLS[t]}">${t === '월세' ? `${W(g[0].p) || 0}/${g[0].mon}` : W(g[0].p)}</b><br><small class="ls-note">${g[0].d.slice(2).replace(/-/g, '.')} ${g[0].dong ? DN(g[0].dong) + ' ' : ''}${g[0].f}층</small></td><td class="r">${t === '월세' ? '' : lo === hi2 ? W(lo) : `${W(lo)}<br>~ ${W(hi2)}`}</td></tr>`;
  }).join('');
  const info = `국토부 최근 1년${c.rt ? ` (${new Date(c.rt.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })} 조회)` : rtBusy ? ' 불러오는 중…' : ''}${c.hist && c.hist.length ? ` + 붙여넣은 거래 ${c.hist.length}건` : ''}${rtErr ? ' · 국토부 오류: ' + esc(rtErr) : ''}`;
  return `<div class="rt-wrap">
    <div class="card rt-main">
      <div class="rt-top"><div>${tbtn('매매', 't-s')}${tbtn('전세', 't-j')}${tbtn('월세', 't-w')}</div><div>${pbtn(90, '3개월')}${pbtn(180, '6개월')}${pbtn(365, '1년')}</div></div>
      ${isOpi(c) ? `<div class="rt-sz">${[['', '전체 건물'], ...[...new Set(rtRows(c).filter(r => r.d >= since).map(r => r.dong).filter(Boolean))].sort().map(b => [b, b])].map(([k, t]) => `<button type="button" class="rt-s ${k ? (BL.includes(k) ? 'on' : '') : (BL.length ? '' : 'on')}" data-rtb="${esc(k)}"><b>${esc(t)}</b></button>`).join('')}</div>` : ''}
      <div class="rt-sz">${sbtn('', '전체', null)}${sizes.map(k => sbtn(k, `${pyOf(c, parseInt(k))}평${/분리형/.test(k) ? ' 분리형' : ''}`, cntS(k))).join('')}</div>
      <div class="rt-hi">${hi('매매')}${hi('전세')}</div>
      ${rows.length ? `<table class="rt-list"><tr><th>계약</th><th>일</th><th>가격</th><th>타입</th><th>${isOpi(c) ? '건물' : '거래동'}</th><th>층</th><th></th></tr>${list}</table>` : '<p class="ls-note">이 기간·조건의 실거래가 없습니다.</p>'}
      <p class="ls-note" style="margin:8px 0 0">${info} · 줄에 마우스를 올리면 신규·갱신, 계약기간, 출처가 보여요 · 맨 오른쪽에서 가족간·분리형 표시</p>
    </div>
    <div class="card rt-side">
      <h4 style="margin:0 0 6px">평형별 요약 <small class="ls-note" style="font-weight:400">가족간·특수 제외</small></h4>
      ${sum ? `<table class="rt-sum"><tr><th>거래</th><th>평형</th><th>건</th><th>최근</th><th>최저~최고</th></tr>${sum}</table>` : '<p class="ls-note">-</p>'}
      ${gapTableHTML(c)}
      <button type="button" data-a="rtReload" style="margin-top:10px">국토부 다시 불러오기</button>
      <p class="ls-note">부동산 앱 「거래현황」 화면을 복사해 위 붙여넣기 칸에 넣고 「정리하기」를 누르면 동까지 합쳐져요.</p>
    </div></div>`;
}

// ================= 컨설팅 도구: 실거래 대비·이력·상담·비교표·경쟁·점유율·시장 온도·손님·갭·주간 리포트 =================
const median = a => { if (!a.length) return 0; const v = a.slice().sort((x, y) => x - y), m = v.length >> 1; return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2); };
const sepOf = u => (u.cx && unitTag(u)) ? '분리형' : '';
const curDate = c => { const ds = dates(c); return c.snaps[S.date] ? S.date : ds.filter(x => x <= S.date).pop(); };
const pctTxt = p => (p > 0 ? '+' : '') + p.toFixed(1).replace(/\.0$/, '') + '%';
// ② 같은 평형·거래의 최근 실거래 기준 (월세는 보증금·월세가 섞여 비교하지 않음)
function refOf(c, trade, size, sep, days, bld, near) { // near: 평으로만 아는 면적 {a, tol}
  if (!c || trade === '월세') return null;
  const since = ymd(new Date(Date.now() - (days || 90) * 864e5));
  const rows = rtRows(c).filter(r => !r.x && r.trade === trade && (near ? Math.abs(r.a - near.a) <= near.tol : sizeOfA(r.a) === size) && (sep ? r.mk === '분리형' : !r.mk) && r.d >= since && (!bld || r.dong === bld));
  const v = rows.map(r => r.p);
  return v.length ? { med: median(v), lo: Math.min(...v), hi: Math.max(...v), n: v.length, rows } : null;
}
const isLow = u => u.floor ? u.floor <= 3 : u.band === '저';
function gapOf(u) {
  const c = S.cx[u.cx]; if (!c || !u.excl || !u.min) return null;
  const ref = refOf(c, u.trade, Math.floor(u.excl), sepOf(u), 90, isOpi(c) ? bldBase(u.dong) : '', u.py ? { a: u.excl, tol: 1.7 } : null);
  if (!ref || ref.n < 2) return null;
  return { pct: (u.min - ref.med) / ref.med * 100, ref };
}
const isCheap = u => { const g = gapOf(u); return !!g && g.pct <= -5 && !isLow(u); };
function gapHTML(u) {
  const g = gapOf(u); if (!g) return '';
  const cls = g.pct <= -5 ? 'cheap' : g.pct >= 5 ? 'high' : '';
  return `<div class="gap ${cls}" title="같은 평형 최근 3개월 실거래 ${g.ref.n}건 · 중간값 ${W(g.ref.med)} (${W(g.ref.lo)} ~ ${W(g.ref.hi)})${isLow(u) ? ' · 저층이라 싼 것일 수 있음' : ''}">실거래 대비 ${pctTxt(g.pct)}${isCheap(u) ? ' <span class="tag n">급매 후보</span>' : ''}</div>`;
}
// ③ 집별 이력: 날짜를 이어 처음 본 날·가격 변동·중개사 수
const HIST = new Map();
function histOf(c, d) {
  if (!c || !d) return new Map();
  const ds = dates(c).filter(x => x <= d).slice(-90), sig = ds.join(',') + '|' + ds.map(x => c.snaps[x].length).join(',');
  const hit = HIST.get(c.id); if (hit && hit.sig === sig) return hit.map;
  let map = new Map();
  ds.forEach((x, i) => {
    const cur = c.snaps[x], nm = new Map();
    const pt = u => ({ d: x, p: u.min, r: u.rent || 0, n: Math.max(u.count || 0, (u.agencies || []).length) });
    if (i === 0) cur.forEach(u => nm.set(u.k, { first: x, partial: true, trail: [pt(u)] }));
    else {
      const D = diff(c.snaps[ds[i - 1]], cur), prevMap = map;
      const byA = new Map(c.snaps[ds[i - 1]].map(u => [u, prevMap.get(u.k)]));
      D.pairs.forEach(p => { const h = byA.get(p.a) || { first: x, trail: [] }; const t = h.trail.slice(); const last = t[t.length - 1]; const q = pt(p.b); if (!last || last.p !== q.p || last.r !== q.r || last.n !== q.n) t.push(q); nm.set(p.b.k, { first: h.first, partial: h.partial, trail: t }); });
      D.added.forEach(u => nm.set(u.k, { first: x, trail: [pt(u)] }));
    }
    map = nm;
  });
  HIST.set(c.id, { sig, map });
  return map;
}
function histInfo(u) {
  const c = S.cx[u.cx]; if (!c || u.manual) return null;
  const d = curDate(c), h = histOf(c, d).get(u.k); if (!h) return null;
  const days = daysBetween(h.first, d) + 1;
  let cuts = 0, ups = 0; for (let i = 1; i < h.trail.length; i++) { if (h.trail[i].p < h.trail[i - 1].p) cuts++; else if (h.trail[i].p > h.trail[i - 1].p) ups++; }
  const tl = h.trail.map(t => `${t.d.slice(5)} ${u.trade === '월세' ? W(t.p) + '/' + t.r : W(t.p)} (중개사 ${t.n}곳)`).join(' → ');
  return { days, partial: h.partial, cuts, ups, first: h.first, tl, start: h.trail[0].p };
}
function histHTML(u) {
  const h = histInfo(u); if (!h) return '';
  // 처음 붙여넣은 날부터 있던 집은 언제 올라왔는지 모름 → 2주 넘게 본 뒤에만 「2주+ 광고 중」, 그 전엔 표시 안 함
  const age = h.partial ? (h.days >= 14 ? `${h.days >= 60 ? Math.floor(h.days / 30) + '달' : Math.floor(h.days / 7) + '주'}+ 광고 중` : '') : (h.days >= 2 ? `${h.days}일째 광고` : '');
  const bits = [age, h.cuts && `▼${h.cuts}회`, h.ups && `▲${h.ups}회`].filter(Boolean);
  if (!bits.length) return '';
  return `<span class="hist${h.days >= 30 ? ' long' : ''}" title="${esc((h.partial ? '자료를 모으기 시작한 날(' + h.first + ')부터 계속 있던 집이라 실제로 올라온 날은 더 이전 · ' : '처음 본 날 ' + h.first + ' · ') + '이력: ' + h.tl)}">${bits.join(' · ')}</span>`;
}
// ⑦ 시장 온도 (거래·평형별, 최근 7일)
function tempOf(c, trade, size, sep) {
  const d = curDate(c); if (!d) return null;
  const ds = dates(c).filter(x => x <= d), from = ymd(new Date(new Date(d) - 7 * 864e5));
  const fit = u => u.trade === trade && Math.floor(u.excl || 0) === size && (sepOf({ ...u, cx: c.id }) === (sep || ''));
  const cur = c.snaps[d].filter(fit);
  let neu = 0, gone = 0, cuts = 0, days = 0;
  for (let i = 1; i < ds.length; i++) { if (ds[i] <= from) continue; const D = diff(c.snaps[ds[i - 1]], c.snaps[ds[i]]); days++; neu += freshOf(D, ds[i - 1]).filter(fit).length; gone += D.gone.filter(fit).length; cuts += D.moved.filter(x => fit(x.u) && x.u.min < x.from).length; }
  const H = histOf(c, d), ages = cur.map(u => { const h = H.get(u.k); return h ? daysBetween(h.first, d) + 1 : 0; }).filter(Boolean);
  const since30 = ymd(new Date(Date.now() - 30 * 864e5));
  const deals30 = rtRows(c).filter(r => !r.x && !(r.mk && r.mk !== '분리형') && r.trade === trade && sizeOfA(r.a) === size && r.d >= since30).length;
  let v = '자료 부족', cls = '';
  if (days >= 2) {
    const cutR = cur.length ? cuts / cur.length : 0;
    if (gone > neu * 1.2 && cutR < 0.1) { v = '매도자 우위 · 물건이 줄어드는 중'; cls = 'hot'; }
    else if (neu > gone * 1.2 || cutR >= 0.15) { v = '매수자 우위 · 물건이 쌓이거나 가격 조정 중'; cls = 'cold'; }
    else v = '보합';
  }
  return { n: cur.length, neu, gone, cuts, days, avgAge: ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : 0, deals30, v, cls };
}
const sizesOf = c => { const d = curDate(c), m = {}; (d ? c.snaps[d] : []).forEach(u => { const k = u.trade + '|' + Math.floor(u.excl || 0) + '|' + sepOf({ ...u, cx: c.id }); if (u.excl) m[k] = (m[k] || 0) + 1; }); return Object.keys(m).map(k => { const [t, s, sep] = k.split('|'); return { t, s: +s, sep, n: m[k] }; }).sort((a, b) => ({ 매매: 0, 전세: 1, 월세: 2 })[a.t] - ({ 매매: 0, 전세: 1, 월세: 2 })[b.t] || a.s - b.s); };
function tempHTML(c) {
  const rows = sizesOf(c).filter(x => x.n >= 2).map(x => ({ ...x, T: tempOf(c, x.t, x.s, x.sep) })).filter(x => x.T);
  if (!rows.length) return '';
  return `<div class="card"><h3 id="a-temp" style="margin-top:0">🌡 시장 온도 <span class="ls-note" style="font-weight:400">최근 7일 · 매일 붙여넣을수록 정확해져요</span></h3><div class="ls-tbl"><table>
    <tr><th>거래</th><th>평형</th><th>광고 중</th><th>7일 신규</th><th>7일 빠짐</th><th>가격 내림</th><th>평균 광고 일수</th><th>30일 실거래</th><th>판단</th></tr>
    ${rows.map(x => `<tr><td><b class="${TCLS[x.t]}">${x.t}</b></td><td>${pyOf(c, x.s)}평 <span class="ls-note">${x.s}㎡</span>${x.sep ? ' <span class="rt-b sep">분리형</span>' : ''}</td><td class="r">${x.T.n}</td><td class="r">${x.T.neu}</td><td class="r">${x.T.gone}</td><td class="r">${x.T.cuts}</td><td class="r">${x.T.avgAge ? x.T.avgAge + '일' : '-'}</td><td class="r">${x.T.deals30}</td><td><span class="temp ${x.T.cls}">${x.T.v}</span></td></tr>`).join('')}</table></div></div>`;
}
// ⑤ 우리 매물 경쟁 감지
function compHTML(c) {
  const d = curDate(c); if (!d) return '';
  const ours = c.snaps[d].filter(u => isOurs(c, { ...u, cx: c.id }));
  if (!ours.length) return `<div class="card"><h3 id="a-comp" style="margin-top:0">🛡 우리 매물 경쟁</h3><p class="ls-note">우리 매물로 표시된 게 없어요. 매물장에서 「우리」 칸을 체크하면 다른 중개사와 겹치는지 봐 드려요.</p></div>`;
  const L = layoutOf(c);
  const rows = ours.map(u => {
    const others = agOf(u).filter(n => !OUR_NAME.test(n)), extra = agMore(u);
    const mine = (u.offers || []).filter(o => OUR_NAME.test(o.ag)).map(o => o.p), myP = mine.length ? Math.min(...mine) : u.min;
    const cheaper = (u.offers || []).filter(o => !OUR_NAME.test(o.ag) && o.p < myP).sort((a, b) => a.p - b.p);
    return { u, others, extra, myP, cheaper };
  }).sort((a, b) => b.cheaper.length - a.cheaper.length || (b.others.length + b.extra) - (a.others.length + a.extra));
  const nComp = rows.filter(x => x.others.length || x.extra).length, nCheap = rows.filter(x => x.cheaper.length).length;
  return `<div class="card"><h3 id="a-comp" style="margin-top:0">🛡 우리 매물 경쟁 <span class="ls-note" style="font-weight:400">우리 ${ours.length}건 중 다른 중개사도 광고 ${nComp}건 · 우리보다 싸게 광고 ${nCheap}건</span></h3>
    <div class="ls-tbl"><table><tr><th>매물</th><th>거래</th><th>우리 가격</th><th>같이 광고하는 곳</th><th>우리보다 싸게</th></tr>
    ${rows.map(x => `<tr class="ours"><td>${esc(unitLabel(x.u, L).split(' · ').slice(0, 2).join(' · '))}</td><td><b class="${TCLS[x.u.trade]}">${x.u.trade}</b></td><td class="r"><b>${x.u.trade === '월세' ? W(x.myP) + '/' + (x.u.rent || '') : W(x.myP)}</b></td>
      <td>${x.others.length || x.extra ? esc(x.others.join(', ')) + (x.extra ? ` <span class="ls-note">외 ${x.extra}곳</span>` : '') : '<span class="ls-note">우리만 광고</span>'}</td>
      <td>${x.cheaper.length ? x.cheaper.map(o => `<span style="color:#c0392b">${esc(shortAg(o.ag))} ${W(o.p)} (−${W(x.myP - o.p)})</span>`).join('<br>') : ''}</td></tr>`).join('')}</table></div>
    <p class="ls-note">같이 광고하는 곳이 있으면 집주인이 여러 곳에 내놓은 매물이에요. 우리보다 싸게 올린 곳이 있으면 가격 조정 이야기가 있었는지 확인해 보세요.</p></div>`;
}
// ⑥ 중개사 점유율 추이 (주 단위, 그 주 마지막 날 기준)
function shareHTML(c) {
  const ds = dates(c); if (ds.length < 2) return '';
  const wk = d => { const t = new Date(d), w = (t.getDay() + 6) % 7; t.setDate(t.getDate() - w); return ymd(t); };
  const last = {}; ds.forEach(d => { last[wk(d)] = d; });
  const weeks = Object.keys(last).sort().slice(-8).map(w => ({ w, d: last[w] }));
  const cnt = weeks.map(x => { const m = {}; let tot = 0; c.snaps[x.d].forEach(u => { tot++; agOf(u).forEach(n => { m[n] = (m[n] || 0) + 1; }); }); return { ...x, m, tot }; });
  const lastC = cnt[cnt.length - 1], names = Object.keys(lastC.m).sort((a, b) => lastC.m[b] - lastC.m[a]);
  const top = names.slice(0, 12); names.filter(n => OUR_NAME.test(n) && !top.includes(n)).forEach(n => top.push(n));
  const rank = names.findIndex(n => OUR_NAME.test(n)) + 1;
  return `<div class="card"><h3 id="a-share" style="margin-top:0">📊 중개사 점유율 추이 <span class="ls-note" style="font-weight:400">주마다 마지막으로 붙여넣은 날 기준 · 광고한 집 수 (전체 매물 중 %)${rank ? ` · 우리 ${rank}위 / ${names.length}곳` : ''}</span></h3>
    <div class="ls-tbl"><table><tr><th>중개사</th>${cnt.map(x => `<th class="r">${x.d.slice(5)}</th>`).join('')}<th class="r">지난주 대비</th></tr>
    ${top.map(n => { const v = cnt.map(x => x.m[n] || 0), dlt = v.length > 1 ? v[v.length - 1] - v[v.length - 2] : 0; return `<tr${OUR_NAME.test(n) ? ' class="ours"' : ''}><td>${esc(n)}</td>${cnt.map((x, i) => `<td class="r">${v[i] || ''}${v[i] ? ` <span class="ls-note">${Math.round(v[i] / x.tot * 100)}%</span>` : ''}</td>`).join('')}<td class="r" style="color:${dlt > 0 ? '#1e7e34' : dlt < 0 ? '#c0392b' : '#999'}">${dlt > 0 ? '+' + dlt : dlt || ''}</td></tr>`; }).join('')}
    <tr><td class="ls-note">전체 매물</td>${cnt.map(x => `<td class="r ls-note">${x.tot}</td>`).join('')}<td></td></tr></table></div></div>`;
}
// ⑩ 주간 리포트 (손님 안내·블로그용 글)
function weeklyReport(c) {
  const d = curDate(c); if (!d) return '';
  const ds = dates(c).filter(x => x <= d), wkAgo = ymd(new Date(new Date(d) - 7 * 864e5)), pd = ds.filter(x => x <= wkAgo).pop() || ds[0];
  const cur = c.snaps[d], prev = c.snaps[pd];
  const by = (arr, t) => arr.filter(u => u.trade === t).length;
  let neu = 0, gone = 0, sold = 0, cuts = [];
  for (let i = 1; i < ds.length; i++) { if (ds[i] <= pd) continue; const D = diff(c.snaps[ds[i - 1]], c.snaps[ds[i]]); neu += freshOf(D, ds[i - 1]).length; gone += D.gone.length; sold += D.gone.filter(u => goneVerdict(c, u, ds[i - 1]).k !== 'exp').length; D.moved.forEach(x => { if (x.u.min < x.from) cuts.push((x.u.min - x.from) / x.from * 100); }); }
  const L = [];
  L.push(`[${c.name} 주간 시장 리포트] ${pd.slice(5).replace('-', '/')} ~ ${d.slice(5).replace('-', '/')}`);
  L.push('');
  L.push(`■ 광고 중인 매물 ${cur.length}건 (지난주 ${prev.length}건, ${cur.length - prev.length >= 0 ? '+' : ''}${cur.length - prev.length}) · 매매 ${by(cur, '매매')} / 전세 ${by(cur, '전세')} / 월세 ${by(cur, '월세')}`);
  if (pd !== d) L.push(`■ 이번 주 새로 나온 집 ${neu}건 · 광고가 내려간 집 ${gone}건 (거래·계약 추정 ${sold}건)`);
  if (cuts.length) L.push(`■ 가격을 내린 집 ${cuts.length}건 (평균 ${pctTxt(cuts.reduce((a, b) => a + b, 0) / cuts.length)})`);
  L.push('');
  L.push('■ 평형별 호가 (최저 ~ 중간)');
  sizesOf(c).filter(x => x.t !== '월세').forEach(x => { const us = cur.filter(u => u.trade === x.t && Math.floor(u.excl || 0) === x.s && sepOf({ ...u, cx: c.id }) === x.sep && u.min); if (!us.length) return; const v = us.map(u => u.min); L.push(`  · ${pyOf(c, x.s)}평${x.sep ? '(분리형)' : ''} ${x.t}: ${W(Math.min(...v))} ~ ${W(median(v))} (${us.length}건)`); });
  const since = ymd(new Date(Date.now() - 30 * 864e5)), rr = rtRows(c).filter(r => !r.x && !r.mk && r.d >= since && r.trade !== '월세');
  if (rr.length) {
    L.push(''); L.push('■ 최근 30일 실거래');
    const g = {}; rr.forEach(r => { const k = r.trade + '|' + sizeOfA(r.a); (g[k] = g[k] || []).push(r); });
    Object.keys(g).sort().forEach(k => { const [t, s] = k.split('|'), a = g[k]; L.push(`  · ${pyOf(c, +s)}평 ${t} ${a.length}건 · 최근 ${W(a[0].p)} (${a[0].d.slice(5).replace('-', '/')}${a[0].f ? ', ' + a[0].f + '층' : ''})${a.length > 1 ? ` · ${W(Math.min(...a.map(r => r.p)))} ~ ${W(Math.max(...a.map(r => r.p)))}` : ''}`); });
  }
  const temps = sizesOf(c).filter(x => x.n >= 3).map(x => ({ x, T: tempOf(c, x.t, x.s, x.sep) })).filter(y => y.T && y.T.v !== '자료 부족');
  if (temps.length) { L.push(''); L.push('■ 시장 분위기'); temps.forEach(y => L.push(`  · ${pyOf(c, y.x.s)}평${y.x.sep ? '(분리형)' : ''} ${y.x.t}: ${y.T.v}`)); }
  L.push(''); L.push('마포그랑자이(착한언니)부동산공인중개사사무소');
  return L.join('\n');
}
function reportHTML(c) {
  return `<div class="card"><h3 id="a-rep" style="margin-top:0">📝 주간 리포트 <span class="ls-note" style="font-weight:400">손님 안내 문자·블로그용 초안</span></h3>
    ${S.showRep ? `<textarea id="lsRep" style="width:100%;min-height:320px;font-size:13px">${esc(weeklyReport(c))}</textarea>
      <div class="ls-row"><button type="button" data-a="repCopy" class="primary">복사</button><button type="button" data-a="repHide">닫기</button><span class="ls-note">고칠 곳을 고친 다음 복사하세요. 경쟁사 이름과 호수는 넣지 않았어요.</span></div>`
    : `<button type="button" data-a="repMake" class="primary">이번 주 리포트 만들기</button>`}</div>`;
}
// ⑨ 매매-전세 갭 · 전세가율 (6개월 실거래 중간값)
function gapTableHTML(c) {
  const since = ymd(new Date(Date.now() - 180 * 864e5)), rr = rtRows(c).filter(r => !r.x && !r.mk && r.d >= since);
  const sz = [...new Set(rr.map(r => sizeOfA(r.a)))].sort((a, b) => a - b);
  const rows = sz.map(s => { const m = rr.filter(r => r.trade === '매매' && sizeOfA(r.a) === s).map(r => r.p), j = rr.filter(r => r.trade === '전세' && sizeOfA(r.a) === s).map(r => r.p); return { s, m: median(m), j: median(j), nm: m.length, nj: j.length }; }).filter(x => x.m && x.j);
  if (!rows.length) return '';
  return `<h4 style="margin:14px 0 6px">매매-전세 갭 <small class="ls-note" style="font-weight:400">최근 6개월 실거래 중간값</small></h4>
    <table class="rt-sum"><tr><th>평형</th><th>매매</th><th>전세</th><th>갭</th><th>전세가율</th></tr>
    ${rows.map(x => `<tr><td>${pyOf(c, x.s)}평 <small class="ls-note">${x.s}㎡</small></td><td class="r t-s">${W(x.m)} <small class="ls-note">${x.nm}건</small></td><td class="r t-j">${W(x.j)} <small class="ls-note">${x.nj}건</small></td><td class="r"><b>${W(x.m - x.j)}</b></td><td class="r">${Math.round(x.j / x.m * 100)}%</td></tr>`).join('')}</table>`;
}
// ④ 비교표 (손님에게 보낼 때: 경쟁사 이름·정확한 호수는 뺌)
const cmpKey = u => `${u.cx}::${u.k}`;
const cmpOn = u => (S.cmp || []).includes(cmpKey(u));
const cmpBtn = u => `<button type="button" class="cmpb${cmpOn(u) ? ' on' : ''}" data-cmp="${esc(cmpKey(u))}" title="비교표에 담기">${cmpOn(u) ? '✓비교' : '+비교'}</button>`;
const floorTxt = u => u.floor ? `${u.floor}층${u.total ? '/' + u.total : ''}` : `${u.band || '?'}층${u.total ? '/' + u.total : ''}`;
function cmpUnits() {
  const all = gather(Object.values(S.cx)), m = new Map(all.map(u => [cmpKey(u), u]));
  return (S.cmp || []).map(k => m.get(k)).filter(Boolean);
}
function cmpText(us) {
  const L = ['[매물 비교] ' + [...new Set(us.map(u => u.cxName || (S.cx[u.cx] || {}).name))].join(', ')];
  us.forEach((u, i) => {
    const c = S.cx[u.cx], g = gapOf(u), h = histInfo(u);
    L.push(`${i + 1}) ${c ? c.name + ' ' : ''}${u.dong ? DN(u.dong) + ' ' : ''}${floorTxt(u)} · ${pyOf(c, Math.floor(u.excl || 0))}평(${u.excl}㎡) ${u.dir || ''} · ${u.trade} ${priceText(u)}${g ? ` · 최근 실거래 중간값 ${W(g.ref.med)} 대비 ${pctTxt(g.pct)}` : ''}${h && h.cuts ? ` · 가격 ${h.cuts}번 내림` : ''}`);
  });
  const seen = new Set();
  us.forEach(u => { const c = S.cx[u.cx], key = u.cx + u.trade + Math.floor(u.excl || 0); if (seen.has(key)) return; seen.add(key); const r = refOf(c, u.trade, Math.floor(u.excl || 0), sepOf(u)); if (r) L.push(`· ${c.name} ${pyOf(c, Math.floor(u.excl || 0))}평 ${u.trade} 최근 3개월 실거래 ${r.n}건: ${W(r.lo)} ~ ${W(r.hi)}`); });
  L.push('', '마포그랑자이(착한언니)부동산공인중개사사무소');
  return L.join('\n');
}
function cmpHTML() {
  const us = cmpUnits();
  if (!S.cmp || !S.cmp.length) return '';
  if (!S.showCmp) return `<div style="height:70px"></div><div class="cmpbar">비교에 담은 매물 ${us.length}건 <button type="button" data-a="cmpShow" class="primary">비교표 보기</button><button type="button" data-a="cmpClear">비우기</button></div>`;
  const row = (t, f) => `<tr><th>${t}</th>${us.map(u => `<td>${f(u)}</td>`).join('')}</tr>`;
  return `<div class="ls-modal"><div class="card ls-modal-box"><div class="ls-row" style="justify-content:space-between;margin:0 0 8px"><h3 style="margin:0">매물 비교 ${us.length}건</h3><button type="button" data-a="cmpHide">닫기 ✕</button></div>
    <div class="ls-tbl"><table class="cmpt">
    ${row('', u => `<button type="button" class="cmpb on" data-cmp="${esc(cmpKey(u))}">빼기</button>`)}
    ${row('단지', u => esc((S.cx[u.cx] || {}).name || ''))}${row('동 · 층', u => `${esc(DN(u.dong))} ${floorTxt(u)}`)}
    ${row('평형', u => `${pyOf(S.cx[u.cx], Math.floor(u.excl || 0))}평 <span class="ls-note">${u.excl}㎡ ${esc(u.type)}</span>${sepOf(u) ? ' <span class="rt-b sep">분리형</span>' : ''}`)}${row('향', u => esc(u.dir || '-'))}
    ${row('거래 · 가격', u => `<b class="${TCLS[u.trade]}">${u.trade} ${priceText(u)}</b>`)}${row('실거래 대비', u => { const g = gapOf(u); return g ? `<b style="color:${g.pct <= -3 ? '#1e7e34' : g.pct >= 3 ? '#c0392b' : 'inherit'}">${pctTxt(g.pct)}</b> <span class="ls-note">중간값 ${W(g.ref.med)}</span>` : '<span class="ls-note">실거래 부족</span>'; })}
    ${row('광고 기간', u => { const h = histInfo(u); return h ? `${h.partial ? (h.days >= 14 ? Math.floor(h.days / 7) + '주 넘게' : '아직 모름') : h.days + '일째'}${h.cuts ? ` · 가격 ${h.cuts}번 내림` : ''}` : '-'; })}
    ${row('중개사 (내부용)', u => `<span class="ls-note">${esc(agOf(u).join(', '))}${agMore(u) ? ` 외 ${agMore(u)}곳` : ''}</span>`)}
    </table></div>
    <h4 style="margin:12px 0 4px">손님에게 보낼 글 <span class="ls-note" style="font-weight:400">중개사 이름·정확한 호수는 빠져 있어요</span></h4>
    <textarea id="lsCmpTxt" style="width:100%;min-height:150px;font-size:13px">${esc(cmpText(us))}</textarea>
    <div class="ls-row"><button type="button" data-a="cmpCopy" class="primary">복사 (카톡에 붙여넣기)</button><button type="button" data-a="cmpClear">비우기</button></div></div></div>`;
}
// ⑧ 손님 조건 → 맞는 매물
const cliPrice = s => { s = String(s || '').trim(); if (!s) return 0; return /억|,/.test(s) ? man(s) : Math.round(parseFloat(s) * 1e4) || 0; }; // "12" → 12억, "9.5" → 9억 5,000
function cliMatch(cl, u) {
  if (cl.cx && u.cx !== cl.cx) return false;
  if (cl.trade && u.trade !== cl.trade) return false;
  const sz = String(cl.sizes || '').split(/[,\s]+/).filter(Boolean).map(Number);
  if (sz.length && !sz.some(s => Math.abs(Math.floor(u.excl || 0) - s) <= 1)) return false;
  if (cl.noSep && sepOf(u)) return false;
  const pmin = cliPrice(cl.pmin), pmax = cliPrice(cl.pmax);
  if (pmin && u.min < pmin) return false; if (pmax && u.min > pmax) return false;
  if (cl.rmax && u.trade === '월세' && (u.rent || 0) > +cl.rmax) return false;
  const fm = +cl.floorMin || 0;
  if (fm) { const f = u.floor || floorFromHo(noteOf(S.cx[u.cx] || {}, u).ho); if (f ? f < fm : (u.band === '저' && fm > 3) || (u.band === '중' && fm > (u.total || 20) * 0.6)) return false; }
  const ex = String(cl.exDong || '').split(/[,\s]+/).map(x => x.replace(/동$/, '')).filter(Boolean);
  if (ex.includes(u.dong)) return false;
  return true;
}
function cliHTML() {
  const cl = S.clients || [], all = gather(Object.values(S.cx)), ed = S.cliEdit ? cl.find(x => x.id === S.cliEdit) || {} : {};
  const inp = (k, ph, w) => `<input data-cl="${k}" placeholder="${ph}" value="${esc(ed[k] ?? '')}" style="width:${w || 110}px">`;
  const L = c => layoutOf(c);
  const cards = cl.map(x => {
    const ms = all.filter(u => cliMatch(x, u)).sort((a, b) => a.min - b.min), nw = ms.filter(u => u._new);
    const cond = [x.cx ? (S.cx[x.cx] || {}).name : '모든 단지', x.trade || '거래 전체', x.sizes ? '전용 ' + x.sizes + '㎡' : '', (x.pmin || x.pmax) ? `${x.pmin || ''}~${x.pmax || ''}억` : '', x.rmax ? '월세 ' + x.rmax + '만 이하' : '', x.floorMin ? x.floorMin + '층 이상' : '', x.exDong ? x.exDong + '동 제외' : '', x.noSep ? '분리형 제외' : ''].filter(Boolean).join(' · ');
    return `<div class="card cli"><div class="ls-row" style="justify-content:space-between;margin:0"><div><b style="font-size:15px">${esc(x.name)}</b> <span class="ls-note">${esc(x.memo || '')}</span><br><span class="ls-note">${esc(cond)}</span></div>
      <div><b>${ms.length}</b>건 맞음${nw.length ? ` · <span class="tag n">오늘 새로 ${nw.length}</span>` : ''} <button type="button" data-a="cliEdit" data-id="${x.id}">고치기</button><button type="button" data-a="cliDel" data-id="${x.id}">삭제</button></div></div>
      ${ms.length ? `<div class="ls-tbl" style="margin-top:6px"><table>${ms.slice(0, 8).map(u => { const c = S.cx[u.cx], g = guessHo(u, L(c)); return `<tr${u._new ? ' class="newrow"' : ''}><td>${esc(c.name)}</td><td>${esc(DN(u.dong))} ${floorTxt(u)} <span class="ls-note">${g.sure ? esc(g.text) : ''}</span></td><td>${pyOf(c, Math.floor(u.excl || 0))}평 ${esc(u.dir || '')}</td><td class="r"><b class="${TCLS[u.trade]}">${u.trade} ${priceText(u)}</b>${gapHTML(u)}</td><td>${histHTML(u)}${u._new ? ' <span class="tag n">신규</span>' : ''}</td><td>${cmpBtn(u)}</td></tr>`; }).join('')}</table></div>${ms.length > 8 ? `<p class="ls-note">외 ${ms.length - 8}건</p>` : ''}` : '<p class="ls-note">지금 맞는 매물이 없어요.</p>'}</div>`;
  }).join('');
  return `<div class="card"><h3 style="margin-top:0">👥 손님 조건 ${S.cliEdit ? '고치기' : '등록'}</h3>
    <div class="ls-edit" style="flex-wrap:wrap">${inp('name', '손님 이름', 100)}${inp('memo', '연락처·메모', 160)}
      <select data-cl="cx"><option value="">모든 단지</option>${Object.values(S.cx).map(c => `<option value="${c.id}" ${ed.cx === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <select data-cl="trade">${['', '매매', '전세', '월세'].map(t => `<option value="${t}" ${(ed.trade || '') === t ? 'selected' : ''}>${t || '거래 전체'}</option>`).join('')}</select>
      ${inp('sizes', '전용 ㎡ (예: 84 또는 59,84)', 170)}${inp('pmin', '최소 (억)', 80)}${inp('pmax', '최대 (억)', 80)}${inp('rmax', '월세 최대 (만)', 100)}${inp('floorMin', '최소 층', 70)}${inp('exDong', '제외 동 (예: 104,110)', 150)}
      <label class="ls-note"><input type="checkbox" data-cl="noSep" ${ed.noSep ? 'checked' : ''} style="width:auto"> 분리형 제외</label>
      <button type="button" class="primary" data-a="cliSave">${S.cliEdit ? '고친 내용 저장' : '손님 등록'}</button>${S.cliEdit ? '<button type="button" data-a="cliCancel">취소</button>' : ''}</div>
    <p class="ls-note">매일 매물을 붙여넣으면 조건에 맞는 새 매물이 「오늘 새로」로 표시되고, 정리하기 후 안내 문구에도 나와요.</p></div>${cards || '<p class="ls-note card">아직 등록한 손님이 없어요.</p>'}`;
}
function cliNewNote(cxId) {
  const cl = (S.clients || []).filter(x => !x.cx || x.cx === cxId); if (!cl.length) return '';
  const c = S.cx[cxId], d = curDate(c), pd = d && prevDate(c, d); if (!pd) return '';
  const added = freshOf(diff(c.snaps[pd], c.snaps[d]), pd).map(u => ({ ...u, cx: cxId }));
  const hits = cl.map(x => ({ x, n: added.filter(u => cliMatch(x, u)).length })).filter(y => y.n);
  return hits.length ? ' · 👥 손님 조건 맞는 새 매물: ' + hits.map(y => `${y.x.name} ${y.n}건`).join(', ') : '';
}
async function cliSync() {
  if (!(window.GS_FB && GS_FB.user && GS_FB.user() && window.firebase)) return false;
  const fs = window.firebase.firestore();
  await fs.collection(COL).doc('_clients').set({ kind: 'clients', data: JSON.stringify(S.clients || []), updatedAt: window.firebase.firestore.FieldValue.serverTimestamp(), by: GS_FB.user().email });
  return true;
}
// ① 상담 모드: 조건 고르면 광고·실거래·온도를 한 화면에
function conHTML(c) {
  const Q = S.con = S.con || { trade: '매매', size: '', pmax: '', pmin: '', floorMin: '', exDong: '' };
  const cur = gather([c]);
  const szs = [...new Set(cur.filter(u => u.trade === Q.trade && u.excl).map(u => Math.floor(u.excl) + sepOf(u)))].sort((a, b) => parseInt(a) - parseInt(b) || a.length - b.length);
  if (Q.size && !szs.includes(Q.size)) Q.size = '';
  const size = Q.size ? parseInt(Q.size) : 0, sep = /분리형/.test(Q.size) ? '분리형' : '';
  const cl = { trade: Q.trade, sizes: size ? String(size) : '', pmin: Q.pmin, pmax: Q.pmax, floorMin: Q.floorMin, exDong: Q.exDong };
  const list = cur.filter(u => cliMatch(cl, u) && (!size || sepOf(u) === sep)).sort((a, b) => a.min - b.min || (a.rent || 0) - (b.rent || 0));
  const ob = isOpi(c) ? new Set(list.map(u => bldBase(u.dong))) : null, ob1 = ob && ob.size === 1 ? [...ob][0] : '';
  const ref = size && (!ob || ob1) ? refOf(c, Q.trade, size, sep, 90, ob1) : null, T = size ? tempOf(c, Q.trade, size, sep) : null;
  const deals = rtRows(c).filter(r => !r.x && r.trade === Q.trade && (!ob || ob.has(r.dong)) && (!size || (sizeOfA(r.a) === size && (sep ? r.mk === '분리형' : !r.mk)))).slice(0, 8);
  const v = list.map(u => u.min).filter(Boolean), L = layoutOf(c);
  const seg = t => `<button type="button" class="con-t ${TCLS[t]} ${Q.trade === t ? 'on' : ''}" data-cont="${t}">${t}</button>`;
  const szb = k => `<button type="button" class="con-s ${Q.size === k ? 'on' : ''}" data-cons="${k}">${k ? `${pyOf(c, parseInt(k))}평${/분리형/.test(k) ? ' 분리형' : ''}<small>${parseInt(k)}㎡</small>` : '전체'}</button>`;
  const qi = (k, ph, w) => `<input data-con="${k}" placeholder="${ph}" value="${esc(Q[k] || '')}" style="width:${w}px">`;
  return `<div class="card con">
    <div class="con-top">${isOpi(c) ? seg('전세') + seg('월세') + seg('매매') : seg('매매') + seg('전세') + seg('월세')}</div>
    <div class="con-sz">${szb('')}${szs.map(szb).join('')}</div>
    <div class="ls-row" style="margin:6px 0">${qi('pmin', '최소 억', 70)} ~ ${qi('pmax', '최대 억', 70)} ${qi('floorMin', '최소 층', 64)} ${qi('exDong', isOpi(c) ? '제외 건물' : '제외 동', 90)}</div>
    <div class="con-sum">
      <div><span>광고 중</span><b>${list.length}건</b>${v.length ? `<small>최저 ${W(Math.min(...v))} · 중간 ${W(median(v))}</small>` : ''}</div>
      <div><span>최근 3개월 실거래</span>${ref ? `<b>${W(ref.med)}</b><small>${ref.n}건 · ${W(ref.lo)} ~ ${W(ref.hi)}</small>` : `<b>-</b><small>${Q.trade === '월세' ? '월세는 따로 비교하지 않아요' : ob && !ob1 && size ? '건물이 여럿이라 따로 비교 · 줄마다 실거래 대비 확인' : size ? '실거래 부족' : '평형을 고르면 보여요'}</small>`}</div>
      <div><span>광고 최저 vs 실거래</span>${ref && v.length ? `<b style="color:${Math.min(...v) < ref.med ? '#1e7e34' : '#c0392b'}">${pctTxt((Math.min(...v) - ref.med) / ref.med * 100)}</b><small>${Math.min(...v) < ref.med ? '실거래보다 싸게 나온 집 있음' : '광고가 실거래보다 높음'}</small>` : '<b>-</b>'}</div>
      <div><span>시장 온도 (7일)</span>${T ? `<b class="temp ${T.cls}">${T.v.split(' · ')[0]}</b><small>신규 ${T.neu} · 빠짐 ${T.gone} · 가격 내림 ${T.cuts}${T.avgAge ? ` · 평균 ${T.avgAge}일째` : ''}</small>` : '<b>-</b><small>평형을 고르면 보여요</small>'}</div>
    </div>
    <h4 style="margin:10px 0 4px">광고 중인 집 (싼 순)</h4>
    ${list.length ? `<table class="con-list">${list.slice(0, 40).map(u => { const g = guessHo(u, L), n = noteOf(c, u); return `<tr class="${isOurs(c, u) ? 'ours' : ''}"><td class="cl-u"><b>${esc(DN(u.dong))} ${floorTxt(u)}</b>${u._new ? ' <span class="tag n">신규</span>' : ''}<br><span class="ls-note">${esc(n.ho ? n.ho + '호✔' : g.sure ? g.text : '')} ${esc(u.dir || '')}${size ? '' : ' · ' + pyOf(c, Math.floor(u.excl || 0)) + '평'}${isOurs(c, u) ? ' · 우리' : ''}</span></td>
      <td class="r"><b class="${TCLS[u.trade]}">${priceText(u)}</b>${gapHTML(u)}<div class="ls-note">${[histHTML(u), `중개사 ${Math.max(u.count || 0, (u.agencies || []).length)}곳`].filter(Boolean).join(' · ')}</div></td><td class="cl-c">${cmpBtn(u)}</td></tr>`; }).join('')}</table>${list.length > 40 ? `<p class="ls-note">외 ${list.length - 40}건 — 조건을 좁혀 보세요</p>` : ''}` : '<p class="ls-note">조건에 맞는 광고가 없어요.</p>'}
    <h4 style="margin:12px 0 4px">최근 실거래</h4>
    ${deals.length ? `<table class="con-list">${deals.map(r => `<tr${r.mk ? ' class="rtm"' : ''}><td>${r.d.slice(2).replace(/-/g, '.')}</td><td>${esc(r.dong ? DN(r.dong) + ' ' : '')}${r.f}층 <span class="ls-note">${size ? '' : pyOf(c, sizeOfA(r.a)) + '평'}</span></td><td class="r"><b class="${TCLS[r.trade]}">${rtPrice(r)}</b>${r.ct === '갱신' ? ' <span class="rt-b">갱신</span>' : ''}${r.mk ? ` <span class="rt-b">${esc(r.mk)}</span>` : ''}</td></tr>`).join('')}</table>` : '<p class="ls-note">실거래가 없어요.</p>'}
  </div>`;
}

// ================= 서버 저장 =================
const docId = (c, d) => `${c.id}__${d}`;
async function srvSave() {
  if (!window.GS_FB) throw new Error('서버 저장 기능을 불러오지 못했습니다');
  const u = await GS_FB.login(), c = CX(), fs = window.firebase.firestore(), ts = window.firebase.firestore.FieldValue.serverTimestamp();
  const ds = dates(c);
  for (const d of ds) await fs.collection(COL).doc(docId(c, d)).set({ cx: c.id, kind: 'snap', date: d, data: JSON.stringify(c.snaps[d]), updatedAt: ts, by: u.email });
  const cfg = cfgOf(c);
  await fs.collection(COL).doc(`${c.id}__cfg`).set({ cx: c.id, kind: 'cfg', data: JSON.stringify(cfg), updatedAt: ts, by: u.email });
  await cliSync().catch(() => {});
  msg(`서버에 저장했습니다 (${c.name} · ${ds.length}일치)`);
}
// 메모·우리 매물·배치도처럼 손으로 고친 것: 로그인돼 있으면 그 단지 설정만 바로 서버에 저장
const cfgOf = c => ({ id: c.id, name: c.name, lawd: c.lawd, aliases: c.aliases, layout: c.layout, ours: c.ours, deals: c.deals, notes: c.notes, manual: c.manual, hist: c.hist || [], rtMark: c.rtMark || {}, rtRule: c.rtRule || [], exBld: c.exBld });
async function cfgSave(c) {
  if (!(window.GS_FB && GS_FB.user && GS_FB.user() && window.firebase)) return false;
  const fs = window.firebase.firestore(), ts = window.firebase.firestore.FieldValue.serverTimestamp();
  await fs.collection(COL).doc(`${c.id}__cfg`).set({ cx: c.id, kind: 'cfg', data: JSON.stringify(cfgOf(c)), updatedAt: ts, by: GS_FB.user().email });
  return true;
}
function autoSync(c, done) {
  cfgSave(c).then(ok => msg(ok ? done + ' · 서버에도 저장됨' : done + ' (로그인 전이라 이 브라우저에만 저장 — 로그인 후 「서버 저장」)'))
    .catch(e => msg(done + ' · 서버 저장 실패: ' + (window.GS_FB && GS_FB.err ? GS_FB.err(e) : e.message)));
}
async function srvLoad() {
  if (!window.GS_FB) throw new Error('서버 저장 기능을 불러오지 못했습니다');
  await GS_FB.login();
  const fs = window.firebase.firestore();
  const q = await fs.collection(COL).get();
  let n = 0;
  q.docs.forEach(doc => {
    const x = doc.data();
    if (x.kind === 'clients') { const L = JSON.parse(x.data || '[]'), have = new Set((S.clients || []).map(y => y.id)); S.clients = (S.clients || []).concat(L.filter(y => !have.has(y.id))); return; }
    if (x.kind === 'cfg') {
      const cfg = JSON.parse(x.data);
      const c = S.cx[cfg.id] || (S.cx[cfg.id] = blankCx(cfg));
      Object.assign(c, { name: cfg.name, lawd: cfg.lawd, aliases: cfg.aliases || '', layout: cfg.layout || '', ours: { ...cfg.ours, ...c.ours }, deals: { ...cfg.deals, ...c.deals }, rtMark: { ...(cfg.rtMark || {}), ...(c.rtMark || {}) }, rtRule: (c.rtRule && c.rtRule.length ? c.rtRule : cfg.rtRule || []), exBld: c.exBld || cfg.exBld, notes: { ...(cfg.notes || {}), ...(c.notes || {}) },
        manual: (c.manual || []).concat((cfg.manual || []).filter(m => !(c.manual || []).some(x => x.id === m.id))),
        hist: (() => { const h = c.hist || [], k = new Set(h.map(histKey)); return h.concat((cfg.hist || []).filter(x => !k.has(histKey(x)))).sort((a, b) => b.d.localeCompare(a.d)); })() });
    }
  });
  q.docs.forEach(doc => {
    const x = doc.data();
    if (x.kind === 'snap' && S.cx[x.cx] && !S.cx[x.cx].snaps[x.date]) { S.cx[x.cx].snaps[x.date] = JSON.parse(x.data); n++; }
  });
  save(); render();
  msg(`서버에서 ${n}일치 자료를 불러왔습니다`);
}

// ================= 엑셀(CSV) =================
function csv() {
  const c = CX(), ds = dates(c), d = c.snaps[S.date] ? S.date : ds.filter(x => x <= S.date).pop();
  if (!d) { msg('저장할 매물이 없습니다'); return; }
  const L = layoutOf(c), cur = sortRows(rowsFilter(c, c.snaps[d]));
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['구분', '동', '호수(확인)', '호수 추정', '층', '총층', '타입', '전용㎡', '향', '거래', '가격(만원)', '최고가(만원)', '월세', '중개사수', '중개사', '확인일', '공동중개', '메모']];
  cur.concat(manualUnits(c)).forEach(u => { const n = noteOf(c, u); rows.push([u.manual ? '우리(직접)' : isOurs(c, u) ? '우리' : '타사', u.dong, n.ho || '', guessHo(u, L).full || '', u.floor || floorFromHo(n.ho) || u.band, u.total, u.type, u.excl, u.dir, u.trade, u.min, u.max, u.rent || '', u.count, u.agencies.join(' / '), u.date, n.partner || '', n.memo || '']); });
  const blob = new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `매물장_${c.name}_${d}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// ================= 이벤트 =================
// 같은 날 또 붙여넣으면: 이미 있는 집은 합치고(중개사·가격 추가), 새 집만 더한다
let lastPaste = null;
function joinUnit(a, b) {
  a.min = Math.min(a.min || b.min, b.min || a.min); a.max = Math.max(a.max || 0, b.max || 0); a.rent = a.rent || b.rent;
  (b.agencies || []).forEach(x => { if (!a.agencies.includes(x)) a.agencies.push(x); });
  (b.offers || []).forEach(o => { a.offers = a.offers || []; if (!a.offers.some(x => x.ag === o.ag && x.p === o.p && (x.r || 0) === (o.r || 0))) a.offers.push(o); });
  (b.desc || []).forEach(x => { if (!a.desc.includes(x)) a.desc.push(x); });
  (b.urls || []).forEach(x => { if (!a.urls.includes(x)) a.urls.push(x); });
  a.count = Math.max(a.count || 0, b.count || 0, a.agencies.length); a.ads = Math.max(a.ads || 0, b.ads || 0);
  if (b.date > a.date) a.date = b.date;
  a.owner = a.owner || b.owner; a.ours = a.ours || b.ours;
  if (!a.dir && b.dir) a.dir = b.dir; if (!a.total && b.total) a.total = b.total;
  return a;
}
function addDay(c, units) {
  const old = c.snaps[S.date];
  lastPaste = { cx: c.id, date: S.date, units: units.map(u => ({ ...u })) };
  S.undo = { cx: c.id, date: S.date, units: old ? old : null, what: '붙여넣기' }; // 바로 전 상태 (되돌리기용)
  if (!old || !old.length) { c.snaps[S.date] = units; return { had: false, n: units.length }; }
  const out = old.map(u => ({ ...u, agencies: [...(u.agencies || [])], offers: [...(u.offers || [])], desc: [...(u.desc || [])], urls: [...(u.urls || [])] }));
  let same = 0, add = 0;
  for (const u of units) {
    // 같은 키 → 같은 집. 저/중/고로만 나온 광고는 숫자 층 광고와 맞으면 같은 집
    const t = out.find(x => x.k === u.k) || out.find(x => sameUnit(x, u));
    if (t) { if (u.floor && !t.floor) { t.floor = u.floor; t.band = u.band; t.k = u.k; } joinUnit(t, u); same++; }
    else { out.push(u); add++; }
  }
  c.snaps[S.date] = out;
  return { had: true, n: out.length, same, add, before: old.length };
}
function dayMsg(c, r, ads, extra) {
  const el = $l('lsMsg'); if (!el) return;
  const head = `${esc(c.name)} ${S.date}: 광고 ${ads}건`;
  el.innerHTML = r.had
    ? `${head} 붙여넣음 → 기존 ${r.before}건에 <b>새로 ${r.add}건 추가</b> (겹친 ${r.same}건은 합침) · 지금 ${r.n}건${extra || ''} <a href="#" data-a="undoDay" title="이번 붙여넣기 전으로">↶ 되돌리기</a> · <a href="#" data-a="replaceDay" title="목록 전체를 한 번에 붙여넣었을 때만: 오늘 자료를 방금 것만으로 바꿈">방금 것만 남기기</a>`
    : `${head} → 매물 ${r.n}건으로 정리${extra || ''}`;
}
function parseOpi(text) {
  const all = parseText(text, [], true);
  // 지도에서 복사하면 아파트가 섞여 들어옴 → 오피스텔 탭에서는 뺀다
  const c0 = S.cx.opi;
  const isApt = a => /^(아파트|아파트분양권|재건축)$/.test(a.kind || '') || isExBld(c0, a.dong); // 주상복합 오피스텔은 남김
  const ads = all.filter(a => !isApt(a)), apt = all.filter(isApt);
  if (!ads.length && apt.length) return false; // 아파트 목록이면 아파트 쪽으로
  if (!ads.length) { msg('오피스텔 매물을 찾지 못했습니다. 네이버 매물 목록 화면 전체를 복사했는지 확인해 주세요. 계속 안 되면 붙여넣은 글 앞부분을 Claude에게 보내 주세요 (화면 모양이 바뀐 것일 수 있어요).'); return; }
  const c = S.cx.opi || (S.cx.opi = blankCx(DEFAULT_CX.find(x => x.id === 'opi')));
  // 예전에 섞여 들어간 아파트도 이번 붙여넣기에 나온 것과 같은 집이면 같이 정리
  const aptU = mergeAds(apt), old = c.snaps[S.date];
  let cleaned = 0;
  if (old) { const keep = old.filter(u => !isApt(u) && !aptU.some(x => x.dong === u.dong && sameUnit(x, u))); cleaned = old.length - keep.length; c.snaps[S.date] = keep; }
  const r = addDay(c, mergeAds(ads));
  S.cur = 'opi'; if (S.view === 'set') S.view = 'book';
  save(); $l('lsText').value = ''; render();
  const bs = new Set(c.snaps[S.date].map(u => bldBase(u.dong)));
  dayMsg(c, r, ads.length, ` · 건물 ${bs.size}곳${apt.length ? ` · 아파트 광고 ${apt.length}건은 뺐어요${cleaned ? ` (전에 들어간 ${cleaned}건도 정리)` : ''}` : ''}${esc(cliNewNote(c.id))}`);
  if (window.GS_FB && GS_FB.user && GS_FB.user()) srvSave().catch(() => {});
}
function doParse() {
  const text = $l('lsText').value;
  if (!text.trim()) { msg('붙여넣은 내용이 없습니다'); return; }
  const deals = parseDeals(text);
  if (deals.length >= 3 && (/거래동|경과/.test(text) || deals.length * 2 > (text.match(/\n/g) || []).length / 3)) { importDeals(deals); return; }
  // 오피스텔 목록인지: '오피스텔' 표시 줄이 아파트보다 많거나, 오피스텔 탭에서 붙여넣음
  const kn = w => (text.match(new RegExp('(?:^|[\\d\\s*•\\-·)억]|보기)' + w + '(?=\\s*$|\\s*\\d)', 'gm')) || []).length; // 줄 처음이나 가격 바로 뒤에 붙은 '오피스텔'
  const opiN = kn('오피스텔'), aptN = kn('아파트');
  if (S.cur === 'opi' || (opiN >= 3 && opiN > aptN)) { if (parseOpi(text) !== false) return; }
  const ads = parseText(text, Object.values(S.cx));
  if (!ads.length) { msg('매물을 찾지 못했습니다. 네이버 매물 목록 화면 전체를 복사했는지 확인해 주세요. 계속 안 되면 붙여넣은 글을 Claude에게 보내 주세요 (화면 모양이 바뀐 것일 수 있어요).'); return; }
  // 붙여넣은 단지를 자동으로 고른다 (가장 많이 나온 이름)
  const cnt = {}; ads.forEach(a => { cnt[a.cxName] = (cnt[a.cxName] || 0) + 1; });
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0][0];
  let c = Object.values(S.cx).find(x => nz(x.name) === top);
  if (!c) {
    if (!confirm(`「${top}」은 아직 없는 단지입니다. 새 단지로 추가할까요?`)) return;
    const id = 'cx' + Date.now().toString(36);
    c = S.cx[id] = blankCx({ id, name: top, lawd: '11440' });
  }
  S.cur = c.id;
  const r = addDay(c, mergeAds(ads.filter(a => a.cxName === top)));
  save(); $l('lsText').value = ''; S.view = 'book'; render();
  const other = ads.length - ads.filter(a => a.cxName === top).length;
  dayMsg(c, r, ads.length - other, `${other ? ` · 다른 단지 광고 ${other}건은 뺐어요` : ''}${esc(cliNewNote(c.id))}`);
  if (window.GS_FB && GS_FB.user && GS_FB.user()) srvSave().catch(() => {});
}
function bind() {
  const root = $l('tabList');
  root.addEventListener('click', async e => {
    const cx = e.target.closest('[data-cx]');
    if (cx) { S.cur = cx.dataset.cx; editKey = null; save(); render(); return; }
    const xb = e.target.closest('[data-exb]');
    if (xb) { const c = S.cx.opi, b = xb.dataset.exb; if (c && confirm(`「${b}」을 오피스텔 탭에서 뺄까요?\n저장된 날짜 자료에서도 빼고, 앞으로 붙여넣을 때도 넣지 않아요. (표 위 「뺀 건물」에서 되살릴 수 있어요)`)) {
        c.exBld = [...new Set([...exBlds(c), b])]; let n = 0; Object.keys(c.snaps).forEach(d => { const k = c.snaps[d].filter(u => !isExBld(c, u.dong)); n += c.snaps[d].length - k.length; c.snaps[d] = k; });
        save(); render(); autoSync(c, `「${b}」 뺐어요 (매물 ${n}건)`); if (window.GS_FB && GS_FB.user && GS_FB.user()) srvSave().catch(() => {}); } return; }
    const ux = e.target.closest('[data-unexb]');
    if (ux) { e.preventDefault(); const c = S.cx.opi, b = ux.dataset.unexb; if (c) { c.exBld = exBlds(c).filter(x => x !== b); save(); render(); autoSync(c, `「${b}」 다시 넣어요 — 다음에 붙여넣을 때부터 보여요`); } return; }
    const kp = e.target.closest('[data-kpi]');
    if (kp) { e.preventDefault(); kpiClick(kp.dataset.kpi); return; }
    const fd = e.target.closest('[data-fold]');
    if (fd) { S.fold = S.fold || {}; S.fold[fd.dataset.fold] = !S.fold[fd.dataset.fold]; save(); render(); return; }
    const fm = e.target.closest('[data-fm]');
    if (fm) { const k = fm.dataset.fm, v = fm.dataset.fv; filt[k] = !v ? [] : filt[k].includes(v) ? filt[k].filter(x => x !== v) : [...filt[k], v]; render(); return; }
    const fk = e.target.closest('[data-fk]');
    if (fk) { const k = fk.dataset.fk; filt[k] = k === 'period' ? +fk.dataset.fv : fk.dataset.fv; if (k === 'trade') { filt.p = null; filt.r = null; } render(); return; }
    const v = e.target.closest('[data-view]');
    if (v) { S.view = v.dataset.view; save(); render(); return; }
    const rtt = e.target.closest('[data-rtt]');
    if (rtt) { const t = rtt.dataset.rtt, ts = S.rtTs || ['매매', '전세', '월세']; S.rtTs = ts.includes(t) ? (ts.length > 1 ? ts.filter(x => x !== t) : ts) : [...ts, t]; render(); return; }
    const rts = e.target.closest('[data-rts]');
    if (rts) { const k = rts.dataset.rts, z = S.rtSz || []; S.rtSz = !k ? [] : z.includes(k) ? z.filter(x => x !== k) : [...z, k]; render(); return; }
    const rtb = e.target.closest('[data-rtb]');
    if (rtb) { const k = rtb.dataset.rtb, z = S.rtB || []; S.rtB = !k ? [] : z.includes(k) ? z.filter(x => x !== k) : [...z, k]; render(); return; }
    const rtp = e.target.closest('[data-rtp]');
    if (rtp) { S.rtP = +rtp.dataset.rtp; render(); return; }
    const jp = e.target.closest('[data-jump]');
    if (jp) { e.preventDefault(); const t = document.getElementById(jp.dataset.jump); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const cmp = e.target.closest('[data-cmp]');
    if (cmp) { const k = cmp.dataset.cmp, L = S.cmp = S.cmp || []; S.cmp = L.includes(k) ? L.filter(x => x !== k) : [...L, k]; if (!S.cmp.length) S.showCmp = false; save(); render(); return; }
    const ct = e.target.closest('[data-cont]');
    if (ct) { S.con.trade = ct.dataset.cont; S.con.size = ''; save(); render(); return; }
    const cs = e.target.closest('[data-cons]');
    if (cs) { S.con.size = cs.dataset.cons; save(); render(); return; }
    const ed = e.target.closest('[data-edit]');
    if (ed) { editKey = editKey === ed.dataset.edit ? null : ed.dataset.edit; render(); return; }
    const so = e.target.closest('[data-sort]');
    if (so) { sortBy = so.dataset.sort; render(); return; }
    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    let c = CX();
    try {
      if (a === 'parse') doParse();
      if (a === 'replaceDay') { e.preventDefault(); const L = lastPaste; if (L && S.cx[L.cx]) { const cur = S.cx[L.cx].snaps[L.date] || [];
        if (confirm(`지금 ${cur.length}건 → 방금 붙여넣은 ${L.units.length}건만 남기고 나머지 ${Math.max(0, cur.length - L.units.length)}건쯤은 빠져요.\n\n그날 목록 전체를 방금 한 번에 붙여넣었을 때만 쓰세요. 바꿀까요? (잘못 눌러도 「되돌리기」 가능)`)) {
          S.undo = { cx: L.cx, date: L.date, units: cur, what: '통째로 바꾸기' }; S.cx[L.cx].snaps[L.date] = L.units; S.cur = L.cx; save(); render();
          const el = $l('lsMsg'); el.innerHTML = `${esc(S.cx[L.cx].name)} ${L.date}: 방금 붙여넣은 ${L.units.length}건으로 바꿨어요 <a href="#" data-a="undoDay">↶ 되돌리기 (${cur.length}건으로)</a>`;
          if (window.GS_FB && GS_FB.user && GS_FB.user()) srvSave().catch(() => {}); } } }
      if (a === 'undoDay') { e.preventDefault(); const U = S.undo; if (U && S.cx[U.cx]) { const now = S.cx[U.cx].snaps[U.date] || [];
          if (U.units && U.units.length) S.cx[U.cx].snaps[U.date] = U.units; else delete S.cx[U.cx].snaps[U.date];
          S.undo = { cx: U.cx, date: U.date, units: now, what: '되돌리기' }; S.cur = U.cx; save(); render();
          const el = $l('lsMsg'); el.innerHTML = `${esc(S.cx[U.cx].name)} ${U.date}: ${esc(U.what)} 전으로 되돌렸어요 (${(U.units || []).length}건) <a href="#" data-a="undoDay">↷ 다시 하기</a>`;
          if (window.GS_FB && GS_FB.user && GS_FB.user()) srvSave().catch(() => {}); } }
      if (a === 'cmpShow') { S.showCmp = true; render(); }
      if (a === 'cmpHide') { S.showCmp = false; render(); }
      if (a === 'cmpClear') { S.cmp = []; S.showCmp = false; save(); render(); }
      if (a === 'cmpCopy' || a === 'repCopy') { const t = $l(a === 'cmpCopy' ? 'lsCmpTxt' : 'lsRep'); t.select(); try { await navigator.clipboard.writeText(t.value); } catch (er) { document.execCommand('copy'); } msg('복사했습니다'); }
      if (a === 'repMake') { S.showRep = true; render(); }
      if (a === 'repHide') { S.showRep = false; render(); }
      if (a === 'cliCancel') { S.cliEdit = null; render(); }
      if (a === 'cliEdit') { S.cliEdit = b.dataset.id; render(); window.scrollTo(0, 0); }
      if (a === 'cliDel') { if (!confirm('이 손님 조건을 지울까요?')) return; S.clients = (S.clients || []).filter(x => x.id !== b.dataset.id); save(); render(); cliSync().catch(() => {}); }
      if (a === 'cliSave') {
        const box = b.closest('.ls-edit'), g = k => { const el = box.querySelector(`[data-cl="${k}"]`); return !el ? '' : el.type === 'checkbox' ? el.checked : el.value.trim(); };
        if (!g('name')) { alert('손님 이름을 넣어 주세요'); return; }
        const x = { id: S.cliEdit || 'c' + Date.now().toString(36), name: g('name'), memo: g('memo'), cx: g('cx'), trade: g('trade'), sizes: g('sizes'), pmin: g('pmin'), pmax: g('pmax'), rmax: g('rmax'), floorMin: g('floorMin'), exDong: g('exDong'), noSep: g('noSep'), at: today() };
        S.clients = (S.clients || []).filter(y => y.id !== x.id).concat(x); S.cliEdit = null; save(); render();
        cliSync().then(ok => msg(ok ? '손님 조건 저장 · 서버에도 저장됨' : '손님 조건 저장 (로그인 전이라 이 브라우저에만)')).catch(er => msg('손님 조건 저장 · 서버 저장 실패: ' + er.message));
      }
      if (a === 'rngReset') { e.preventDefault(); if (b.dataset.k === 'all' || b.dataset.k === 'p') filt.p = null; if (b.dataset.k === 'all' || b.dataset.k === 'r') filt.r = null; render(); return; }
      if (a === 'addMine') { editKey = editKey === 'new' ? null : 'new'; render(); }
      if (a === 'noteCancel') { editKey = null; render(); }
      if (a === 'noteSave' || a === 'noteDel') {
        const box = b.closest('.ls-edit'), v = k => { const el = box.querySelector(`[data-e="${k}"]`); return el ? el.value.trim() : ''; };
        const now = today();
        let key = editKey;
        if (editKey === 'new') { if (isAll()) c = S.cx[v('cx')] || c; }
        else { const p = editKey.indexOf('::'); c = S.cx[editKey.slice(0, p)] || c; key = editKey.slice(p + 2); }
        if (key === 'new' || key.startsWith('m|')) {
          const id = key === 'new' ? 'm' + Date.now().toString(36) : key.slice(2);
          const i = c.manual.findIndex(x => x.id === id);
          if (a === 'noteDel') { if (i >= 0 && confirm('직접 등록한 이 매물을 지울까요?')) c.manual.splice(i, 1); else return; }
          else {
            if (!v('dong') || !v('price')) { alert('동과 가격은 꼭 넣어 주세요'); return; }
            const m = { id, dong: v('dong'), ho: v('ho'), trade: v('trade'), price: v('price'), rent: v('rent'), type: v('type').toUpperCase(), excl: v('excl'), dir: v('dir'), partner: v('partner'), memo: v('memo'), at: (i >= 0 && c.manual[i].at) || now };
            if (i >= 0) c.manual[i] = m; else c.manual.push(m);
          }
        } else {
          if (a === 'noteDel') delete c.notes[key];
          else {
            const n = { ho: v('ho'), partner: v('partner'), memo: v('memo'), at: now };
            if (n.ho || n.partner || n.memo) c.notes[key] = n; else delete c.notes[key];
          }
        }
        editKey = null; save(); render(); autoSync(c, a === 'noteDel' ? '지웠습니다' : '저장했습니다');
      }
      if (a === 'csv') csv();
      if (a === 'print') window.print();
      if (a === 'addCx') {
        const name = (prompt('단지 이름 (네이버에 나오는 이름 그대로)') || '').trim();
        if (!name) return;
        const lawd = (prompt('시군구 코드 (마포구 11440, 서대문구 11410)', '11440') || '11440').trim();
        const id = 'cx' + Date.now().toString(36);
        S.cx[id] = blankCx({ id, name, lawd }); S.cur = id; save(); render();
      }
      if (a === 'saveLayout') { c.layout = $l('lsLayout').value; c.aliases = $l('lsAlias').value.trim(); save(); render(); autoSync(c, `배치도 저장 (${layoutOf(c).length}개 라인)`); }
      if (a === 'delDate' && c.snaps[S.date] && confirm(`${c.name} ${S.date} 자료를 지울까요?`)) {
        delete c.snaps[S.date]; save(); render();
        if (window.GS_FB && GS_FB.user && GS_FB.user()) window.firebase.firestore().collection(COL).doc(docId(c, S.date)).delete().catch(() => {});
      }
      if (a === 'delCx' && confirm(`${c.name} 단지를 브라우저에서 지울까요?`)) { delete S.cx[c.id]; S.cur = Object.keys(S.cx)[0]; save(); render(); }
      if (a === 'deals') { b.disabled = true; await checkDeals(); }
      if (a === 'rtReload') { b.disabled = true; msg('실거래 불러오는 중…'); rtBusy = true; try { await loadRT([CX()]); } finally { rtBusy = false; } render(); msg(rtErr ? '일부 불러오지 못했습니다: ' + rtErr : '최근 1년 실거래를 불러왔습니다'); }
      if (a === 'srvSave') { b.disabled = true; msg('서버 저장 중…'); await srvSave(); }
      if (a === 'srvLoad') { b.disabled = true; msg('불러오는 중…'); await srvLoad(); }
    } catch (err) { msg('실패: ' + (window.GS_FB ? GS_FB.err(err) : err.message)); }
    finally { b.disabled = false; }
  });
  root.addEventListener('change', e => {
    const mk = e.target.getAttribute('data-mk');
    if (mk != null) {
      const c = CX(), v = e.target.value; c.rtMark = c.rtMark || {}; c.rtRule = c.rtRule || [];
      const dong = e.target.dataset.mkd, f = +e.target.dataset.mkf, size = +e.target.dataset.mks;
      c.rtRule = c.rtRule.filter(x => !(x.dong === dong && x.f === f && x.size === size));
      if (v === '분리형' && dong && confirm(`${dong}동 ${f}층 ${size}㎡ 거래 중 같은 평형보다 많이 낮은 거래는 앞으로도 분리형으로 볼까요?\n(그 층 다른 호수의 보통 거래는 그대로 · 취소를 누르면 이 거래만)`)) { c.rtRule.push({ dong, f, size, reason: v }); delete c.rtMark[mk]; }
      else if (v) c.rtMark[mk] = v; else delete c.rtMark[mk];
      save(); render(); autoSync(c, v && v !== 'ok' ? `「${v}」로 표시 — 시세 비교에서 뺐어요` : '정상 거래로 표시');
      return;
    }
    const o = e.target.getAttribute('data-our');
    if (o != null) { const p = o.indexOf('::'), c = S.cx[o.slice(0, p)] || CX(), k = o.slice(p + 2); if (e.target.checked) c.ours[k] = true; else delete c.ours[k]; save(); render(); autoSync(c, e.target.checked ? '우리 매물로 표시' : '우리 매물 표시 해제'); return; }
    if (e.target.dataset.rng) { render(); return; }
    if (e.target.dataset.a2 === 'group') { groupOn = e.target.checked; render(); return; }
    if (e.target.dataset.a2 === 'cheap') { filt.cheap = e.target.checked; render(); return; }
    const cq = e.target.getAttribute('data-con');
    if (cq) { S.con[cq] = e.target.value.trim(); save(); render(); return; }
    if (e.target.id === 'lsDate') { S.date = e.target.value || today(); render(); return; }
    const f = e.target.getAttribute('data-f');
    if (f && f !== 'q') { filt[f] = e.target.value; render(); }
  });
  root.addEventListener('input', e => {
    const rk = e.target.dataset && e.target.dataset.rng;
    if (rk) {
      const st = rk === 'r' ? STEPS.rent : priceStep(), box = e.target.parentNode;
      let [x, y] = [...box.querySelectorAll('input')].map(i => +i.value);
      if (x > y) { if (e.target.dataset.i === '0') x = y; else y = x; e.target.value = e.target.dataset.i === '0' ? x : y; }
      filt[rk] = x === 0 && y === st.v.length - 1 ? null : [x, y];
      const l = root.querySelector(`[data-rl="${rk}"]`); if (l) l.textContent = rangeLabel(st, filt[rk]);
      return;
    }
    if (e.target.getAttribute('data-f') === 'q') {
      filt.q = e.target.value.trim();
      clearTimeout(bind.t); bind.t = setTimeout(() => { render(); const i = root.querySelector('[data-f=q]'); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }, 300);
    }
  });
}

const api = { show, parseDeals, parseText, mergeAds, parseLayout, guessHo, diff, bandFits, parsePrice };
if (typeof window !== 'undefined') window.GS_LIST = api;
if (typeof module !== 'undefined') module.exports = api;
})();

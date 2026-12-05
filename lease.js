// =====================================================================
// 임대사업자 계약서류 — 계약서 사진(또는 직접 입력)으로 서식 자동 작성 · 출력
//
// 개인정보 원칙
//  · 임대인·임차인 정보는 이 창의 메모리에만 있습니다. 저장하지 않고, 창을 닫으면 사라집니다.
//  · 저장하는 것은 (1) 중개사무소 정보 (2) AI 키 — 이 브라우저에만.
//  · 사진은 'AI로 읽기'를 누를 때만 Anthropic(Claude)으로 전송됩니다.
// =====================================================================
(() => {
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const M = x => Number(String(x ?? '').replace(/[^\d]/g, '')) || 0;
const won = x => M(x) ? M(x).toLocaleString('ko-KR') : '';
const ls = {
  get(k) { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};
const AI_KEY = 'gs_ai_key', OFFICE_KEY = 'gs_lease_office';
const MODEL = 'claude-opus-5-5';

// ---------------- 입력 항목 ----------------
// [키, 이름, 종류, 옵션]  종류: t 글자, m 금액, d 날짜, s 선택
const GROUPS = [
  ['임대사업자 (임대인)', [
    ['lrType', '구분', 's', ['개인', '법인']],
    ['lrName', '성명 / 법인명', 't'],
    ['lrRrn', '주민등록번호', 't', { ph: '900101-1234567' }],
    ['lrCorp', '법인등록번호 (법인만)', 't'],
    ['lrBiz', '임대사업자 등록번호', 't'],
    ['lrAddr', '주소', 't', { wide: 1 }],
    ['lrTel', '유선전화', 't'],
    ['lrPhone', '휴대전화', 't'],
    ['lrEmail', '전자우편', 't']
  ]],
  ['임차인', [
    ['tnName', '성명', 't'],
    ['tnRrn', '주민등록번호', 't', { ph: '900101-1234567' }],
    ['tnPhone', '휴대전화', 't'],
    ['tnAddr', '주소', 't', { wide: 1 }]
  ]],
  ['임대주택', [
    ['pAddr', '소재지 (지번 또는 도로명)', 't', { wide: 1 }],
    ['pBld', '건물명', 't'],
    ['pDong', '동', 't'],
    ['pFloor', '층', 't'],
    ['pHo', '호', 't'],
    ['pType', '종류', 's', ['오피스텔', '아파트', '다세대', '연립', '단독', '다가구', '고시원', '그 밖의 주거용']],
    ['pArea', '전용면적(㎡)', 't'],
    ['pRooms', '방 수', 't']
  ]],
  ['계약 내용', [
    ['kind', '신규 / 갱신', 's', ['신규', '갱신']],
    ['cDate', '계약 체결일', 'd'],
    ['cStart', '계약 시작일', 'd'],
    ['cEnd', '계약 종료일', 'd'],
    ['deposit', '임대보증금(원)', 'm'],
    ['rent', '월임대료(원)', 'm'],
    ['prevDeposit', '종전 보증금 (갱신만)', 'm'],
    ['prevRent', '종전 월세 (갱신만)', 'm'],
    ['renewRight', '계약갱신요구권 (갱신만)', 's', ['', '행사', '미행사']],
    ['loan', '대출금(원, 매입임대만)', 'm']
  ]],
  ['보증 관련 (근저당 · 주택가격)', [
    ['mDate', '근저당 설정 접수일 (가장 오래된 것)', 'd', { note: '없으면 비워두세요' }],
    ['mAmount', '담보권 설정금액(원) — 채권최고액 합계', 'm'],
    ['hArea', '기준시가 면적(㎡)', 't', { ph: '예: 45.12', note: '기준시가에 적힌 면적' }],
    ['hUnit', '㎡당 기준시가(원)', 'm'],
    ['hPrice', '주택가격(원)', 'm', { note: '면적 × ㎡당 기준시가 × 120%로 자동 계산 (직접 고쳐도 돼요)' }],
    ['region', '우선변제금 지역구분', 's', [['', '서울특별시 (기본)'], ['auto', '주소로 자동 판단'], ['over', '수도권 과밀억제권역'], ['metro', '광역시 등'], ['other', '그 밖의 지역']]]
  ]]
];
const OFFICE = [
  ['ofName', '사무소 명칭'], ['ofAddr', '사무소 소재지', 1], ['ofCeo', '대표자 성명'], ['ofReg', '등록번호'],
  ['ofTel', '전화번호'], ['ofAgent', '소속공인중개사 성명'],
  ['dgName', '위임받는 사람 이름'], ['dgBirth', '위임받는 사람 생년월일'], ['dgRel', '위임하는 사람과의 관계'],
  ['dgTel', '위임받는 사람 전화'], ['dgAddr', '위임받는 사람 주소', 1]
];
// 사무소 기본값 (화면에서 고쳐 저장하면 그 값이 우선)
const OFFICE_DEFAULT = {
  ofName: '신촌자이엘라부동산공인중개사사무소', ofCeo: '신수경', ofTel: '010-5788-4080',
  dgName: '신수경', dgBirth: '1985.10.27', dgRel: '공인중개사(신고 대행)', dgTel: '010-5788-4080'
};
const DOCS = [
  ['consent', '행정정보 공동이용 사전동의서', '항상'],
  ['nogo', '보증 미가입 동의서 (우선변제금 이하)', '항상'],
  ['partial', '임대보증금 일부보증 동의서', '필요할 때'],
  ['r21', '임대차계약 신고서 (별지 제21호, 앞·뒤) + 위임장 (별지 제3호)', '신고대행']
];

// 화면 상태 (메모리에만)
let V = {};
let office = {};
let pick = { consent: true, nogo: true, partial: false, r21: false, r52: false, showRrn: false, dgRrn: '' };
const aiFilled = new Set();

// ---------------- 계산 ----------------
function birthOf(rrn) {
  const m = String(rrn || '').match(/(\d{2})(\d{2})(\d{2})\s*-?\s*(\d)?/);
  if (!m) return '';
  const g = m[4];
  const c = g ? ({ 1: 19, 2: 19, 5: 19, 6: 19, 3: 20, 4: 20, 7: 20, 8: 20, 9: 18, 0: 18 })[g] : (+m[1] > 30 ? 19 : 20);
  return `${c}${m[1]}.${m[2]}.${m[3]}`;
}
function areaOf(addr) {
  const m = String(addr || '').match(/^\s*(\S+?(?:특별시|광역시|특별자치시|특별자치도|도|시))\s+(\S+?(?:구|시|군))(?=\s|$)/);
  return m ? `${m[1]} ${m[2]}` : '';
}
// 우선변제금 (주택임대차보호법 시행령, 서식 뒤쪽 표) — 만원
const PRIO = [
  ['1984-06-14', { seoul: 300, over: 200, metro: 300, other: 200 }],
  ['1987-12-01', { seoul: 500, over: 400, metro: 500, other: 400 }],
  ['1990-02-19', { seoul: 700, over: 500, metro: 700, other: 500 }],
  ['1995-10-19', { seoul: 1200, over: 800, metro: 1200, other: 800 }],
  ['2001-09-15', { seoul: 1600, over: 1600, metro: 1400, other: 1200 }],
  ['2008-08-21', { seoul: 2000, over: 2000, metro: 1700, other: 1400 }],
  ['2010-07-26', { seoul: 2500, over: 2200, metro: 1900, other: 1400 }],
  ['2014-01-01', { seoul: 3200, over: 2700, metro: 2000, other: 1500 }],
  ['2016-03-31', { seoul: 3400, over: 2700, metro: 2000, other: 1700 }],
  ['2018-09-18', { seoul: 3700, over: 3400, metro: 2000, other: 1700 }],
  ['2021-05-11', { seoul: 5000, over: 4300, metro: 2300, other: 2000 }],
  ['2023-02-21', { seoul: 5500, over: 4800, metro: 2800, other: 2500 }]
];
const REGION_NAME = { seoul: '서울특별시', over: '수도권 과밀억제권역', metro: '광역시 등', other: '그 밖의 지역' };
function regionAuto(addr, date) {
  const a = String(addr || ''), d = date || today();
  const after = s => d >= s, between = (s, e) => d >= s && d < e;
  if (/서울/.test(a)) return 'seoul';
  if (/인천/.test(a)) return /강화군|옹진군/.test(a) ? 'other' : 'over';
  if (/의정부|구리|하남|고양|수원|성남|안양|부천|광명|과천|의왕|군포|시흥|남양주/.test(a)) return 'over';
  if (/세종/.test(a)) return after('2018-09-18') ? 'over' : between('2016-03-31', '2018-09-18') ? 'metro' : 'other';
  if (/용인/.test(a)) return after('2018-09-18') ? 'over' : between('2010-07-26', '2018-09-18') ? 'metro' : 'other';
  if (/화성/.test(a)) return after('2018-09-18') ? 'over' : 'other';
  if (/김포/.test(a)) return after('2021-05-11') ? 'over' : after('2010-07-26') ? 'metro' : 'other';
  if (/부산|대구|광주광역시|대전|울산/.test(a)) return 'metro';
  if (/안산|경기\S*\s*광주|^\s*광주시/.test(a)) return after('2010-07-26') ? 'metro' : 'other';
  if (/파주/.test(a)) return after('2018-09-18') ? 'metro' : 'other';
  if (/이천|평택/.test(a)) return after('2021-05-11') ? 'metro' : 'other';
  return 'other';
}
function today() { const t = new Date(); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); }
function prio() {
  const base = V.mDate || today();
  // 기본은 항상 서울. '주소로 자동 판단'을 고를 때만 주소로 구분
  const reg = V.region === 'auto' ? regionAuto(V.pAddr, base) : (V.region || 'seoul');
  const row = [...PRIO].reverse().find(([s]) => base >= s) || PRIO[0];
  const city = (String(V.pAddr || '').match(/(\S+?(?:시|군))(?=\s|$)/) || [])[1] || '';
  const name = reg === 'seoul' ? '서울특별시' : `${REGION_NAME[reg]}${city ? ` (${city})` : ''}`;
  return { reg, name, amount: row[1][reg] * 1e4, since: row[0] };
}
// 주택가격 = 기준시가 면적 × ㎡당 기준시가 × 120%
function autoPrice() {
  const a = parseFloat(String(V.hArea || '').replace(/[^\d.]/g, '')), u = M(V.hUnit);
  return a > 0 && u > 0 ? Math.floor(a * u * 1.2) : 0;
}
function partial() {
  const a = M(V.mAmount), b = M(V.deposit), c = Math.floor(M(V.hPrice) * 0.6);
  return { a, b, c, t: a + b - c, ready: !!(b && M(V.hPrice)) };
}

// ---------------- 서식 그리기 ----------------
const v = k => esc(V[k] || '');
const ck = b => b ? '[√]' : '[&nbsp;&nbsp;]';
const sq = b => b ? '■' : '□';
const sp = '&nbsp;&nbsp;&nbsp;&nbsp;';
function D(d) { if (!d) return `${sp}년${sp}월${sp}일`; const [y, m, dd] = d.split('-'); return `${y}년 ${+m}월 ${+dd}일`; }
function DS(d) { if (!d) return ''; const [y, m, dd] = d.split('-'); return `${y}. ${+m}. ${+dd}.`; }
const period = () => `${D(V.cStart)} ~ ${D(V.cEnd)}`;
const signDate = () => D(V.cDate);
const lrBirth = () => V.lrType === '법인' ? esc(V.lrCorp || '') : esc(birthOf(V.lrRrn));
const tnBirth = () => esc(birthOf(V.tnRrn));
const lrPhones = () => [V.lrTel && `(유선) ${esc(V.lrTel)}`, V.lrPhone && `(휴대) ${esc(V.lrPhone)}`].filter(Boolean).join('<br>');
const propFull = () => esc([V.pAddr, V.pBld, V.pDong && String(V.pDong).replace(/동$/, '') + '동', V.pHo && String(V.pHo).replace(/호$/, '') + '호'].filter(Boolean).join(' '));
const o = k => esc(office[k] || '');

function pgConsent() {
  const rrnLine = pick.showRrn && V.tnRrn ? `( ■주민등록 □여권 □외국인등록 □운전면허) 번호 : ${v('tnRrn')}` : '( □주민등록 □여권 □외국인등록 □운전면허) 번호 :';
  return `<div class="pg"><div class="pg-hd">[ 별지 제8호 서식 ]</div>
  <div class="box">
    <div class="pg-t">행정정보 공동이용 사전동의서</div>
    <p><b>1. 이용기관 명칭 :</b> ${esc(V.agency || '')}</p>
    <p><b>2. 이용사무(이용목적) :</b> 「민간임대주택에 관한 특별법」에 따른 민간임대주택으로 등록된 준주택(오피스텔)에 임대차 계약기간(갱신·변경 포함)동안 임차인의 실제 거주여부 확인 (민간임대주택에 관한 특별법 제46조제1항, 동법 시행령 제36조제1항, 동법 시행규칙 제19조제2항 및 제3항)</p>
    <p><b>3. 공동이용 행정정보(구비서류)</b></p>
    <table class="ft c"><tr><th>연번</th><th>행정정보명</th><th>연번</th><th>행정정보명</th></tr>
      <tr><td>1</td><td>주민등록표 초본</td><td></td><td></td></tr><tr><td>&nbsp;</td><td></td><td></td><td></td></tr><tr><td>&nbsp;</td><td></td><td></td><td></td></tr></table>
    <p class="sm">※ 이용기관은 본인이 동의한 위 공동이용 행정정보를 확인하기 위해「개인정보 보호법」시행령 제19조에 따라 주민등록번호, 여권번호, 운전면허의 면허번호 또는 외국인등록번호가 포함된 행정정보를 처리할 수 있습니다. 이용기관이 요청하는 경우 기재하여 주십시오.(필요시 기재사항)</p>
    <p>${rrnLine}</p>
    <p><b>4. 정보주체(본인) 동의사항</b></p>
    <p>○ 본인은 위 사무의 처리를 위하여 「전자정부법」제36조에 따른 행정정보 공동이용을 통해 이용기관의 업무처리담당자가 전자적으로 본인의 구비서류(공동이용 행정정보)를 확인하는 것에 동의합니다.</p>
    <p class="sm">※ 만일, 본인이 위 행정정보 이용에 대해 동의를 하지 아니할 경우에도 불이익은 없습니다. 다만, 동의하지 아니한 경우에는 본인이 해당 구비서류를 제출하여야 합니다.</p>
    <p class="c date">${signDate()}</p>
    <table class="sg"><tr><td rowspan="3" class="sgl">대상자 본인</td><td>성&nbsp;&nbsp;&nbsp;&nbsp;명 :</td><td class="sv">${v('tnName')}</td><td class="r">(서명 또는 인)</td></tr>
      <tr><td>생년월일 :</td><td class="sv">${tnBirth()}</td><td></td></tr><tr><td>전화번호 :</td><td class="sv">${v('tnPhone')}</td><td></td></tr></table>
  </div></div>`;
}

function pgNogo() {
  const P = prio();
  const rows = [
    ['1984. 6. 14.<br>~ 1987. 11. 30.', '- 특별시･직할시: 300만원, - 기타 지역: 200만원'],
    ['1987. 12. 1.<br>~ 1990. 2. 18.', '- 특별시･직할시: 500만원, - 기타 지역: 400만원'],
    ['1990. 2. 19.<br>~ 1995. 10. 18.', '- 특별시･직할시: 700만원, - 기타 지역: 500만원'],
    ['1995. 10. 19.<br>~ 2001. 9. 14.', '- 특별시･직할시: 1,200만원, - 기타 지역: 800만원'],
    ['2001. 9. 15.<br>~ 2008. 8. 20.', '- 수도권 과밀억제권역: 1,600만원 - 광역시(인천광역시 제외): 1,400만원<br>- 그 밖의 지역: 1,200만원'],
    ['2008. 8. 21.<br>~ 2010. 7. 25.', '- 수도권 과밀억제권역: 2,000만원 - 광역시(인천광역시 제외): 1,700만원<br>- 그 밖의 지역: 1,400만원'],
    ['2010. 7. 26.<br>~ 2013. 12. 31.', '- 서울특별시: 2,500만원, - 수도권 과밀억제권역: 2,200만원<br>- 광역시 및 안산시･용인시･김포시･광주시: 1,900만원, - 그 밖의 지역: 1,400만원'],
    ['2014. 1. 1.<br>~ 2016. 3. 30.', '- 서울특별시: 3,200만원, - 수도권 과밀억제권역: 2,700만원<br>- 광역시 및 안산시･용인시･김포시･광주시: 2,000만원, - 그 밖의 지역: 1,500만원'],
    ['2016. 3. 31.<br>~ 2018. 9. 17.', '- 서울특별시: 3,400만원, - 수도권 과밀억제권역: 2,700만원<br>- 광역시, 세종특별자치시 및 안산시･용인시･김포시･광주시: 2,000만원 - 그 밖의 지역: 1,700만원'],
    ['2018. 9. 18.<br>~ 2021. 5. 10.', '- 서울특별시: 3,700만원, - 수도권 과밀억제권역, 세종특별자치시 및 용인시･화성시: 3,400만원<br>- 광역시 및 안산시･김포시･광주시･파주시: 2,000만원, - 그 밖의 지역: 1,700만원'],
    ['2021. 5. 11.<br>~ 2023. 2. 20.', '- 서울특별시: 5,000만원, - 수도권 과밀억제권역, 세종특별자치시 및 용인시･화성시･김포시: 4,300만원<br>- 광역시 및 안산시･광주시･파주시･이천시･평택시: 2,300만원, - 그 밖의 지역 : 2,000만원'],
    ['2023. 2. 21.<br>~ 현재', '- 서울특별시: 5,500만원, - 수도권 과밀억제권역, 세종특별자치시 및 용인시･화성시･김포시: 4,800만원<br>- 광역시 및 안산시･광주시･파주시･이천시･평택시: 2,800만원, - 그 밖의 지역: 2,500만원']
  ];
  return `<div class="pg"><div class="pg-hd">■ 민간임대주택에 관한 특별법 시행규칙 [별지 제25호의2서식] &lt;개정 2023. 11. 20.&gt;</div>
    <div class="pg-t">임대보증금 보증 미가입에 대한 임차인 동의서<br><span>(보증금이 우선변제금 이하인 경우)</span></div>
    <div class="r sm">(앞쪽)</div>
    <table class="ft c">
      <tr><th rowspan="2" class="w1">임대사업자</th><th>성명<br><small>(법인명)</small></th><th>임대사업자<br>등록번호</th><th>생년월일<br><small>(법인등록번호)</small></th><th>전화번호</th></tr>
      <tr class="tall"><td>${v('lrName')}</td><td>${v('lrBiz')}</td><td>${lrBirth()}</td><td class="l">${lrPhones() || '(유선전화번호)<br>(휴대전화번호)'}</td></tr>
      <tr class="tall"><th>임대주택<br>소재지</th><td colspan="4" class="l">${propFull()}</td></tr>
      <tr class="tall"><th>임대차계약기간</th><td colspan="4">${period()}</td></tr>
      <tr><th rowspan="2">우선변제금</th><th>지역구분</th><th colspan="2">적용시점(담보물권 설정 시점)</th><th>적용금액(원)</th></tr>
      <tr class="tall"><td>${esc(P.name)}</td><td colspan="2">${esc(DS(V.mDate))}</td><td>${won(P.amount)}</td></tr>
      <tr><th rowspan="3">동의자<br>(임차인)</th><th>보증금액(원)</th><th>성명</th><th>생년월일</th><th>연락처</th></tr>
      <tr class="tall"><td>${won(V.deposit)}</td><td>${v('tnName')}</td><td>${tnBirth()}</td><td>${v('tnPhone')}</td></tr>
      <tr class="tall"><td></td><td></td><td></td><td></td></tr>
    </table>
    <p class="ind">본인은 「민간임대주택에 관한 특별법」 제49조제7항제1호에 따라 위 임대주택의 임대사업자가 임대차 계약기간 동안 임대보증금 보증에 가입하지 않는 것에 동의합니다.</p>
    <p class="r date">${signDate()}</p>
    <p class="r sgline">동의인(임차인) <b class="sv">${v('tnName')}</b> <span class="gray">(서명 또는 인)</span></p>
    <div class="bar">작성방법</div>
    <ol class="sm"><li>“지역구분”란에는 등록임대주택이 소재한 지역명을 적고, “적용시점”란에는 등기사항증명서상 담보물권(근저당 등) 설정 신청 접수일을 적으며, 설정된 담보물권이 없는 경우에는 빈칸으로 둡니다(설정된 담보물권이 여러 건인 경우 가장 오래 전에 설정된 것을 기입하며 말소된 담보물권에 관한 내용은 적지 않습니다).<br>* 주택임대차보호법 시행령 일부개정령(대통령령 제31673호, 2021. 5. 11. 공포ㆍ시행) 부칙 제2조에 따라 우선변제금 개정규정은 개정규정 시행 당시 존속 중인 임대차계약에 대해서도 적용하되, <u><b>개정규정 시행 전에 임차주택에 대하여 담보물권을 취득한 자에 대해서는 종전의 규정에 따름</b></u></li>
      <li>“적용금액”란에는 지역 및 적용시점에 따른 우선변제금액을 적용합니다. (우선변제금액은 추후 주택임대차보호법령 개정에 따라 변경될 수 있음)</li></ol>
  </div>
  <div class="pg"><div class="r sm">(뒤쪽)</div>
    <table class="ft sm2"><tr><th style="width:28mm">적용기간</th><th>우선변제금</th></tr>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('')}</table>
    <p class="sm">＊ 수도권 과밀억제권역 : 「수도권정비계획법 시행령」 별표 1에 따른 과밀억제권역 참조</p>
    <div class="bar">유의사항</div>
    <ol class="sm"><li>「주택임대차보호법」 제8조제3항에 따라 우선변제금액은 주택가액의 2분의1을 넘지 못하는 점을 유의하시기 바랍니다.
      <div class="dot">&lt;사 례&gt;<br>ㅇ (가정) A 다가구주택에 보증금이 각 1천만원인 10개 가구 존재[보증금 총액은 1억원(=1천만원×10가구)]<br>ㅇ (보장금액) A 다가구주택이 경매에서 1억원에 낙찰되었을 경우 각 가구는 5백만원만 배당 받음(낙찰금액 1억원의 2분의 1까지만 우선변제금 충당 가능)</div></li>
      <li>임차인은 「주택임대차보호법」 제3조제1항에 따른 주택의 인도(引渡)와 주민등록을 마쳐야 우선변제를 받을 수 있습니다.</li>
      <li>법인인 임차인의 경우 「주택임대차보호법」 제3조 및 제8조와 같은 법 시행령 제2조에 따라 「한국토지주택공사법」에 따른 한국토지주택공사(LH), 「지방공기업법」 제49조에 따라 주택사업을 목적으로 설립된 지방공사 및 「중소기업기본법」 제2조에 따른 중소기업으로서 「주택임대차보호법」 제3조에 따른 조치 등을 한 경우에만 우선변제금을 받을 수 있습니다.</li></ol>
    <div class="r sm foot">210mm×297mm[백상지(80g/㎡) 또는 중질지(80g/㎡)]</div>
  </div>`;
}

function pgPartial() {
  const p = partial(), corp = V.lrType === '법인';
  return `<div class="pg"><div class="pg-hd">■ 민간임대주택에 관한 특별법 시행규칙 [별지 제25호서식] &lt;신설 2022. 1. 14.&gt;</div>
    <div class="pg-t">임대보증금 일부보증에 대한 임차인 동의서</div>
    <table class="ft">
      <tr><th rowspan="4" class="w1 c">임대<br>사업자</th><td>${ck(!corp)} 개인사업자</td><td>성명 ${corp ? '' : v('lrName')}</td><td>생년월일 ${corp ? '' : esc(birthOf(V.lrRrn))}</td></tr>
      <tr><td>${ck(corp)} 법인사업자</td><td>법인명(상호) ${corp ? v('lrName') : ''}</td><td>법인등록번호 ${corp ? v('lrCorp') : ''}</td></tr>
      <tr><td colspan="3">주소(법인인 경우 대표 사무소 소재지) ${v('lrAddr')}</td></tr>
      <tr><td colspan="2">전화번호 ${v('lrTel')}</td><td>휴대전화번호 ${v('lrPhone')}</td></tr>
      <tr><th rowspan="2" class="c">민간<br>임대<br>주택</th><td colspan="3">민간임대주택의 소재지 ${propFull()}</td></tr>
      <tr><td colspan="2">임대차 계약기간 ${period()}</td><td>임대보증금(원) ${won(V.deposit)}</td></tr>
    </table>
    <table class="ft c"><tr><th rowspan="2" class="w1">보증대상<br>금액(원)</th><th>담보권 설정금액(a)</th><th>임대보증금(b)</th><th>주택가격의 60%(c)</th><th>보증대상금액(a+b-c)</th></tr>
      <tr class="tall"><td>${p.a ? won(p.a) : (p.ready ? '0' : '')}</td><td>${won(p.b)}</td><td>${p.ready ? won(p.c) : ''}</td><td>${p.ready ? (p.t > 0 ? won(p.t) : '0 (0원 이하)') : ''}</td></tr></table>
    <table class="ft"><tr><th class="w1 c">동의자<br>(임차인)</th><td>성명 ${v('tnName')}</td><td>생년월일 ${tnBirth()}</td><td>연락처 ${v('tnPhone')}</td></tr></table>
    <div class="bar">임대사업자 보증가입 의무</div>
    <ol class="sm">
      <li>주택임대사업자로 등록된 임대주택은 「민간임대주택에 관한 특별법」 제49조제1항에 따라 <u><b>임대보증금 전액을 보증대상으로 하는 보증에 의무적으로 가입</b></u>해야 합니다.</li>
      <li>다만, 같은 법 제49조제3항에 따라 <u><b>다음 각 목에 모두 해당하는 경우</b></u>에는 임대주택의 담보권 설정금액과 임대보증금을 합한 금액에서 주택가격의 60%에 해당하는 금액을 뺀 금액을 보증대상으로 하여 <u><b>가입할 수 있으며</b></u>, <u><b>보증대상 금액이 0원 이하</b></u>인 경우 <u><b>보증에 가입하지 않을 수</b></u> 있습니다.
        <div class="dot">가. 근저당권이 세대별로 분리된 경우<br>나. 임대사업자가 임대보증금보다 선순위인 제한물권, 압류ㆍ가압류ㆍ가처분 등을 해소한 경우<br>다. 전세권이 설정된 경우 또는 임차인이 「주택임대차보호법」 제3조의2제2항에 따른 대항요건과 확정일자를 갖춘 경우<br>라. <b>임차인이 일부보증에 동의한 경우</b></div></li>
      <li>임대보증금 일부 보증에 가입한 경우, 추후 임대사업자가 임대보증금을 반환하지 않으면 <u><b>임차인은 일부 보증의 보증대상 금액으로만 보증금 청구가 가능</b></u>합니다.</li>
    </ol>
    <div class="bar">임차인 확인ㆍ동의 사항</div>
    <table class="ft sm2">
      <tr><td>1. 위 임대사업자의 임대보증금 보증가입 의무 관련 내용을 확인했으며, 임대주택에 <u><b>전세권을 설정하였거나, 「주택임대차보호법」에 따른 대항 요건(주택의 인도와 전입신고) 및 확정일자를 갖추었습니까(예정 포함), 그러지 않을 경우 보증이 이행되지 않을 수 있음을 확인했습니까?</b></u></td><td class="w3">[&nbsp;&nbsp;] 예&nbsp;&nbsp;&nbsp;[&nbsp;&nbsp;] 아니오</td></tr>
      <tr><td>2. <u><b>임대보증금의 전액이 아닌 일부 금액*만 보증에 가입한다는 사실에 동의하십니까?</b></u><br>&nbsp;* 일부 가입 금액: (담보권 설정금액 + 임대보증금) − 주택가격의 60%</td><td class="w3">[&nbsp;&nbsp;] 예&nbsp;&nbsp;&nbsp;[&nbsp;&nbsp;] 아니오<br>[&nbsp;&nbsp;] 미가입 동의(보증대상 금액이 0원 이하)</td></tr>
      <tr><td>3. 추후 임대사업자로부터 임대보증금을 돌려받지 못할 경우 <u><b>보증에 가입된 일부 금액만 보증회사에서 지급이 가능하다는 점에 동의하십니까?</b></u></td><td class="w3">[&nbsp;&nbsp;] 예&nbsp;&nbsp;&nbsp;[&nbsp;&nbsp;] 아니오<br>[&nbsp;&nbsp;] 미가입 동의(보증대상 금액이 0원 이하)</td></tr>
    </table>
    <p class="r date">${signDate()}</p>
    <p class="r sgline">동의인(임차인) <b class="sv">${v('tnName')}</b> <span class="gray">(서명 또는 인)</span></p>
    <div class="r sm foot">210mm×297mm[백상지(80g/㎡) 또는 중질지(80g/㎡)]</div>
  </div>`;
}

function pg21() {
  // 기본은 변경신고 · 구분 '변경 후' · 묵시적 갱신 X (출력할 서류에서 바꿀 수 있음)
  const corp = V.lrType === '법인', first = V.r21Type === '최초';
  const imp = esc(V.r21Implied == null ? 'X' : V.r21Implied);
  const blank = `<tr><td rowspan="2"></td><td rowspan="2"></td><td>[&nbsp;&nbsp;] 최초<br>[&nbsp;&nbsp;] 변경 전</td><td></td><td></td><td></td><td></td><td></td><td></td></tr><tr><td>변경 후</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`;
  const ho = [V.pDong && String(V.pDong).replace(/동$/, '') + '동', V.pHo && String(V.pHo).replace(/호$/, '') + '호'].filter(Boolean).join(' ') || (V.pFloor ? V.pFloor + '층' : '');
  const main = first
    ? `<tr><td rowspan="2" class="l">${esc([V.pAddr, V.pBld].filter(Boolean).join(' '))}</td><td rowspan="2">${esc(ho)}</td><td>[√] 최초<br>[&nbsp;&nbsp;] 변경 전</td><td>${won(V.loan)}</td><td>${esc(DS(V.cStart))}</td><td>${esc(DS(V.cEnd))}</td><td>${won(V.deposit)}</td><td>${won(V.rent) || (V.deposit ? '0' : '')}</td><td>${imp}</td></tr><tr><td>변경 후</td><td></td><td></td><td></td><td></td><td></td><td></td></tr>`
    : `<tr><td rowspan="2" class="l">${esc([V.pAddr, V.pBld].filter(Boolean).join(' '))}</td><td rowspan="2">${esc(ho)}</td><td>[&nbsp;&nbsp;] 최초<br>[&nbsp;&nbsp;] 변경 전</td><td>${V.prevDeposit || V.prevRent ? won(V.loan) : ''}</td><td></td><td></td><td>${won(V.prevDeposit)}</td><td>${won(V.prevRent)}</td><td></td></tr><tr><td>[√] 변경 후</td><td>${won(V.loan)}</td><td>${esc(DS(V.cStart))}</td><td>${esc(DS(V.cEnd))}</td><td>${won(V.deposit)}</td><td>${won(V.rent) || (V.deposit ? '0' : '')}</td><td>${imp}</td></tr>`;
  return `<div class="pg"><div class="pg-hd">■ 민간임대주택에 관한 특별법 시행규칙 [별지 제21호서식] &lt;개정 2020. 12. 10.&gt;</div>
    <div class="pg-t t21">임대차계약 <span class="stk">${ck(first)} 신고서(신고증명서)<br>${ck(!first)} 변경신고서(변경신고증명서)</span></div>
    <div class="sm">※어두운 난(<span class="shade">&nbsp;&nbsp;&nbsp;&nbsp;</span>)은 신고인이 작성하지 않으며, [ ]에는 해당되는 곳에 √표를 합니다.<span class="fr">(앞쪽)</span></div>
    <table class="ft shade-row"><tr><td>접수번호</td><td>접수일자</td><td>처리기간 &nbsp; 10일</td></tr></table>
    <table class="ft">
      <tr><th rowspan="4" class="w1 c">임대<br>사업자</th><td>${ck(!corp)} 개인사업자</td><td>성명 ${corp ? '' : v('lrName')}</td><td>주민등록번호 ${corp ? '' : v('lrRrn')}</td></tr>
      <tr><td>${ck(corp)} 법인사업자</td><td>법인명(상호) ${corp ? v('lrName') : ''}</td><td>법인등록번호 ${corp ? v('lrCorp') : ''}</td></tr>
      <tr><td colspan="2" rowspan="2" class="tall">주소(법인의 경우 대표 사무소 소재지)<br>${v('lrAddr')}</td><td>전화번호 (유선) ${v('lrTel')}<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;(휴대전화) ${v('lrPhone')}</td></tr>
      <tr><td>전자우편 ${v('lrEmail')}</td></tr>
    </table>
    <table class="ft c sm2 t21b"><colgroup><col><col style="width:16mm"><col style="width:19mm"><col style="width:16mm"><col style="width:18mm"><col style="width:18mm"><col style="width:21mm"><col style="width:17mm"><col style="width:14mm"></colgroup>
      <tr><th colspan="2">민간임대주택의 소재지</th><th rowspan="2">구분</th><th rowspan="2">대출금<br>(원)</th><th colspan="2">임대차 계약기간</th><th colspan="2">임대조건(원)</th><th rowspan="2">묵시적<br>계약 갱신<br>여부</th></tr>
      <tr><th>건물 주소</th><th>호, 실 번호<br>또는 층</th><th>개시일</th><th>종료일</th><th>임대보증금</th><th>월임대료</th></tr>
      ${main}${blank.repeat(4)}
    </table>
    <p class="ind">「민간임대주택에 관한 특별법」 제46조제1항ㆍ제2항 및 같은 법 시행규칙 제19조제1항에 따라 위와 같이 임대차계약을 ${ck(first)}최초 신고 ${ck(!first)}변경 신고를 신청합니다.</p>
    <p class="r date">${signDate()}</p>
    <p class="r sgline">신고인 <b class="sv">${v('lrName')}</b> <span class="gray">(서명 또는 인)</span></p>
    <div class="to"><b>특별자치시장<br>특별자치도지사<br>시장ㆍ군수ㆍ구청장</b> 귀하</div>
    <div class="r sm foot">210mm×297mm[백상지(80g/㎡) 또는 중질지(80g/㎡)]</div>
  </div>`;
}

function pg21back() {
  return `<div class="pg"><div class="r sm">(뒤쪽)</div>
    <table class="ft sm2">
      <tr><th class="w2 c">신청인<br>제출서류</th><td>표준임대차계약서 사본. 묵시적 계약 갱신에 따른 변경신고의 경우에는 종전 임대차 계약신고 시 이미 제출한 표준임대차계약서 사본 제출을 생략할 수 있습니다.</td><td rowspan="2" class="c" style="width:18mm">수수료<br>없음</td></tr>
      <tr><th class="c">담당 공무원<br>확인사항</th><td>1. 해당 민간임대주택의 등기사항증명서<br>2. 준주택의 경우 : 임차인의 주민등록표 초본. 이 경우 임차인이 「전자정부법」 제36조제1항에 따른 행정정보의 공동이용을 통한 확인에 동의하지 않는 경우에는 신청인이 직접 제출해야 합니다.</td></tr>
    </table>
    <div class="bar">작성방법</div>
    <ol class="sm"><li>대출금은 임대주택을 매입하기 위한 대출금으로 민간매입임대주택에 한정하여 작성합니다.</li>
      <li>임대조건란에 실제 임대조건을 적습니다.</li>
      <li>신고사항이 변경된 경우에는 변경신고를 해야 합니다.</li>
      <li>시장ㆍ군수ㆍ구청장은 임차인의 주민등록표 초본으로 실제 거주현황을 확인할 수 없는 경우 다음 각 호의 자료를 임대사업자, 관계 행정기관 또는 관련 단체 등에 요청할 수 있습니다.<br>가. 전화사용료 납부 확인서 &nbsp; 나. 케이블텔레비전 수신료 납부확인서<br>다. 자녀의 재학증명서 &nbsp; 라. 그 밖의 공공요금 영수증 등 거주현황을 확인할 수 있는 자료</li>
      <li>행정정보 공동이용 동의서(임차인용)는 국토교통부장관이 따로 정한 양식을 사용해야 합니다.</li></ol>
    <div style="border-top:2px solid #777;border-bottom:2px solid #777;padding:4mm 0;margin:8px 0">
      <p style="font-size:11pt">위와 같이 임대차계약 신고를 하였음을 증명합니다.</p>
      <p class="r">${sp}년${sp}월${sp}일</p>
      <div style="display:flex;justify-content:center;align-items:center;gap:8mm"><b style="font-size:13pt;line-height:1.3">특 별 자 치 시 장<br>특 별 자 치 도 지 사<br>시장ㆍ군수ㆍ구청장</b><span style="border:2px solid #c00;padding:5mm 6mm;font-size:12pt">직인</span></div>
    </div>
    <div class="bar">처리절차</div>
    <p class="sm">이 신고서는 아래와 같이 처리됩니다.</p>
    <table class="ft sm2 c">
      <tr><th style="width:45%">신청인</th><th>처리기관<br><small>특별자치시, 특별자치도, 시ㆍ군ㆍ자치구</small></th></tr>
      <tr><td>임대차계약 신고서 작성ㆍ제출<br>(임대차계약 체결일부터 3개월 이내. 다만, 변경신고시 100호이상의 공동주택은 변경예정일 1개월 전)</td><td>접수 → 신고 내용 확인 (내용 조정 권고 시 신청인에게)<br>→ 임대차계약 신고대장 기재(별지 제22호서식)<br>→ 임대차계약 신고증명서 작성</td></tr>
      <tr><td>임대차계약 신고증명서 발급</td><td>임대차계약 정보를 매분기별 공보에 공고</td></tr>
    </table>
    <div class="r sm foot">210mm×297mm[백상지(80g/㎡) 또는 중질지(80g/㎡)]</div>
  </div>`;
}

function pgPoa3() {
  return `<div class="pg"><div class="pg-hd">■ 민원 처리에 관한 법률 시행규칙 [별지 제3호서식]</div>
    <div class="pg-t sp">위&nbsp;&nbsp;&nbsp;&nbsp;임&nbsp;&nbsp;&nbsp;&nbsp;장</div>
    <table class="ft poa">
      <tr><th rowspan="2" class="w2 c">위임하는<br>사람</th><td>이름 ${v('lrName')}</td><td>생년월일 ${lrBirth()}</td></tr>
      <tr><td>주소 ${v('lrAddr')}</td><td>전화번호 ${esc(V.lrPhone || V.lrTel || '')}</td></tr>
    </table>
    <table class="ft poa">
      <tr><th rowspan="3" class="w2 c">위임받는<br>사람</th><td>이름 ${o('dgName')} <span class="gray fr">(서명 또는 인)</span></td><td>생년월일 ${o('dgBirth')}</td></tr>
      <tr><td>위임하는 사람과의 관계 ${o('dgRel')}</td><td>전화번호 ${o('dgTel')}</td></tr>
      <tr><td colspan="2">주소 ${o('dgAddr')}</td></tr>
    </table>
    <table class="ft poa"><tr><th class="w2 c">민원내용</th><td class="lh">( &nbsp; &nbsp; )임대사업자 등록(변경)신청 &nbsp; ( &nbsp; &nbsp; )임대사업자 등록말소<br>( &nbsp;√&nbsp; )임대차계약 신고(변경신고) &nbsp; ( &nbsp; &nbsp; )임대사업자등록증 발급<br>( &nbsp; &nbsp; )민간임대주택 양도신고 &nbsp; ( &nbsp; &nbsp; )기타 :</td></tr></table>
    <p class="ind big">위 위임하는 사람은 위 위임받는 사람에게 위 민원내용의 신청 및 교부에 관한 모든 권리와 의무를 위임합니다.</p>
    <p class="r date">${signDate()}</p>
    <p class="r sgline">위임하는 사람 <b class="sv">${v('lrName')}</b> <span class="gray">(서명 또는 인)</span></p>
    <div class="bar">유의사항</div>
    <ol class="sm"><li>위임받는 사람의 신분증(주민등록증, 여권, 운전면허증 등)을 제시해야 합니다.</li>
      <li>민원사항(출입국사실증명, 외국인등록사실증명, 국내거소신고 사실증명, 납세증명, 지방세 납세증명 등)에 따라서는 위임하는 사람과 위임받는 사람의 신분증 사본을 구비서류로 제출해야 합니다.</li>
      <li>다른 사람의 인장 도용 등 허위로 위임장을 작성하여 신청할 경우에는 「형법」 제231조와 제232조에 따라 사문서 위조ㆍ변조죄로 5년 이하의 징역 또는 1천만원 이하의 벌금에 처하게 됩니다.</li></ol>
    <div class="r sm foot">210mm×297mm[백상지 80g/㎡]</div>
  </div>`;
}

function pg52() {
  const T = V.pType || '', isNew = V.kind !== '갱신';
  const types = ['아파트', '연립', '다세대', '단독', '다가구', '오피스텔', '고시원'].map(t => `${t}${ck(T === t)}`).join(' ') + ` 그 밖의 주거용${ck(T === '그 밖의 주거용')}`;
  const rent0 = x => won(x) || (V.deposit ? '0' : '');
  return `<div class="pg"><div class="pg-hd">■ 부동산 거래신고 등에 관한 법률 시행규칙 [별지 제5호의2서식] &lt;개정 2023. 12. 29.&gt;<span class="fr sm">부동산거래관리시스템(rtms.molit.go.kr)에서도 신청할 수 있습니다.</span></div>
    <div class="pg-t">주택 임대차 계약 신고서</div>
    <div class="sm">※ 뒤쪽의 유의사항ㆍ작성방법을 읽고 작성하시기 바라며, [ ]에는 해당하는 곳에 √표를 합니다.<span class="fr">(앞쪽)</span></div>
    <table class="ft shade-row"><tr><td>접수번호</td><td>접수일시</td><td>처리 기간 &nbsp; 지체 없이</td></tr></table>
    <table class="ft sm2">
      <tr><th rowspan="3" class="w1 c">①임대인</th><td>성명(법인ㆍ단체명) ${v('lrName')}</td><td>주민등록번호(법인ㆍ외국인등록ㆍ고유번호) ${V.lrType === '법인' ? v('lrCorp') : v('lrRrn')}</td></tr>
      <tr><td colspan="2">주소(법인ㆍ단체 소재지) ${v('lrAddr')}</td></tr>
      <tr><td>전화번호 ${v('lrTel')}</td><td>휴대전화번호 ${v('lrPhone')}</td></tr>
      <tr><th rowspan="3" class="c">②임차인</th><td>성명(법인ㆍ단체명) ${v('tnName')}</td><td>주민등록번호(법인ㆍ외국인등록ㆍ고유번호) ${v('tnRrn')}</td></tr>
      <tr><td colspan="2">주소(법인ㆍ단체 소재지) ${v('tnAddr')}</td></tr>
      <tr><td>전화번호</td><td>휴대전화번호 ${v('tnPhone')}</td></tr>
    </table>
    <table class="ft sm2">
      <tr><th rowspan="4" class="w1 c">③임대<br>목적물<br>현황</th><td class="w2">종류</td><td colspan="3">${types}</td></tr>
      <tr><td>④소재지(주소)</td><td colspan="3">${v('pAddr')}</td></tr>
      <tr><td colspan="4">건물명( ${v('pBld')} ) &nbsp;&nbsp; ${v('pDong')} 동 &nbsp;&nbsp; ${v('pFloor')} 층 &nbsp;&nbsp; ${v('pHo')} 호</td></tr>
      <tr><td>⑤임대 면적(㎡)</td><td>${v('pArea')} ㎡</td><td>방의 수(칸)</td><td>${v('pRooms')} 칸</td></tr>
    </table>
    <table class="ft sm2 c">
      <tr><th rowspan="9" class="w1">임대<br>계약내용</th><td rowspan="4">⑥신규<br>계약<br>${ck(isNew)}</td><td rowspan="2">임대료</td><td>보증금</td><td class="r">${isNew ? won(V.deposit) : ''} 원</td></tr>
      <tr><td>월 차임</td><td class="r">${isNew ? rent0(V.rent) : ''} 원</td></tr>
      <tr><td>계약 기간</td><td colspan="2">${isNew ? period() : `${sp}년${sp}월${sp}일 ∼ ${sp}년${sp}월${sp}일`}</td></tr>
      <tr><td>체결일</td><td colspan="2">${isNew ? signDate() : `${sp}년${sp}월${sp}일`}</td></tr>
      <tr><td rowspan="5">⑦갱신<br>계약<br>${ck(!isNew)}</td><td rowspan="2">종전<br>임대료</td><td>보증금</td><td class="r">${isNew ? '' : won(V.prevDeposit)} 원</td></tr>
      <tr><td>월 차임</td><td class="r">${isNew ? '' : rent0(V.prevRent)} 원</td></tr>
      <tr><td rowspan="2">갱신<br>임대료</td><td>보증금</td><td class="r">${isNew ? '' : won(V.deposit)} 원</td></tr>
      <tr><td>월 차임</td><td class="r">${isNew ? '' : rent0(V.rent)} 원</td></tr>
      <tr><td>계약 기간 / 체결일</td><td colspan="2">${isNew ? '' : `${period()} / ${signDate()}`}</td></tr>
      <tr><td colspan="3">⑧「주택임대차보호법」 제6조의3에 따른 계약갱신요구권 행사 여부</td><td colspan="2">${ck(!isNew && V.renewRight === '행사')} 행사 &nbsp;&nbsp;&nbsp; ${ck(!isNew && V.renewRight === '미행사')} 미행사</td></tr>
    </table>
    <table class="ft sm2">
      <tr><th rowspan="6" class="w1 c">개업공인<br>중개사</th><td>사무소 명칭</td><td>${o('ofName')}</td><td>사무소 명칭</td><td></td></tr>
      <tr><td>사무소 소재지</td><td>${o('ofAddr')}</td><td>사무소 소재지</td><td></td></tr>
      <tr><td>대표자 성명</td><td>${o('ofCeo')}</td><td>대표자 성명</td><td></td></tr>
      <tr><td>등록번호</td><td>${o('ofReg')}</td><td>등록번호</td><td></td></tr>
      <tr><td>전화번호</td><td>${o('ofTel')}</td><td>전화번호</td><td></td></tr>
      <tr><td>소속공인중개사 성명</td><td>${o('ofAgent')}</td><td>소속공인중개사 성명</td><td></td></tr>
    </table>
    <p class="ind">「부동산 거래신고 등에 관한 법률」 제6조의2 및 같은 법 시행규칙 제6조의2에 따라 위와 같이 주택 임대차 계약 내용을 신고합니다.</p>
    <p class="r date">${signDate()}</p>
    <table class="sg sg52"><tr><td rowspan="3" class="sgl">신고인</td><td>임대인: ${v('lrName')}</td><td class="r gray">(서명 또는 인)</td></tr>
      <tr><td>임차인: ${v('tnName')}</td><td class="r gray">(서명 또는 인)</td></tr>
      <tr><td>제출인: ${o('dgName')} <small class="gray">(제출 대행시)</small></td><td class="r gray">(서명 또는 인)</td></tr></table>
    <div class="to"><b>시장ㆍ군수ㆍ구청장</b> (읍ㆍ면ㆍ동장ㆍ출장소장) 귀하</div>
  </div>`;
}

function pgPoa52() {
  return `<div class="pg"><div class="pg-hd">■ 주택 임대차계약 신고 위임장 서식</div>
    <div class="pg-t sp">위&nbsp;&nbsp;&nbsp;&nbsp;임&nbsp;&nbsp;&nbsp;&nbsp;장</div>
    <table class="ft poa">
      <tr><th rowspan="2" class="w2 c">위임하는<br>사람</th><td>이름(법인명) ${v('lrName')}</td><td>주민등록번호(법인ㆍ외국인등록번호) ${V.lrType === '법인' ? v('lrCorp') : v('lrRrn')}</td></tr>
      <tr><td>주소(법인소재지) ${v('lrAddr')}</td><td>전화번호 ${esc(V.lrPhone || V.lrTel || '')}</td></tr>
    </table>
    <table class="ft poa">
      <tr><th rowspan="3" class="w2 c">위임받는<br>사람</th><td>이름 ${o('dgName')} <span class="gray fr">(서명 또는 인)</span></td><td>주민등록번호 ${esc(pick.dgRrn || '')}</td></tr>
      <tr><td>위임하는 사람과의 관계 ${o('dgRel')}</td><td>전화번호 ${o('dgTel')}</td></tr>
      <tr><td colspan="2">주소 ${o('dgAddr')}</td></tr>
    </table>
    <table class="ft poa"><tr><th class="w2 c">위임내용</th><td class="lh">주택 임대차 계약 신고(신고서 작성 및 제출)</td></tr></table>
    <p class="ind big">위 위임하는 사람은 위 위임받는 사람에게 위 위임내용의 신청 및 교부에 관한 모든 권리와 의무를 위임합니다.</p>
    <p class="r date">${signDate()}</p>
    <p class="r sgline">위임하는 사람 <b class="sv">${v('lrName')}</b> <span class="gray">(개인의 경우 서명)<br>(법인의 경우 법인인감)</span></p>
    <div class="bar">유의사항</div>
    <ol class="sm"><li>위임받는 사람의 신분증(주민등록증, 여권, 운전면허증 등)을 제시해야 합니다.</li>
      <li>위임하는 사람의 신분증 사본 및 임대차계약서 등을 구비서류로 제출해야 합니다.</li>
      <li>다른 사람의 인장 도용 등 허위로 위임장을 작성하여 신청할 경우에는 「형법」 제231조와 제232조에 따라 사문서 위조ㆍ변조죄로 5년 이하의 징역 또는 1천만원 이하의 벌금에 처하게 됩니다.</li></ol>
    <div class="r sm foot">210mm×297mm[백상지 80g/㎡]</div>
  </div>`;
}

// ---------------- 화면 ----------------
const CSS = `
#tabLease .ls-form .card h3{font-size:15px;margin:0 0 10px}
.ls-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px 10px}
.ls-grid label{font-size:12px;color:var(--muted);display:block}
.ls-grid label.wide{grid-column:1/-1}
.ls-grid input,.ls-grid select{margin-top:3px;width:100%;padding:8px 10px;border:1px solid var(--line);border-radius:7px;font-size:14px;font-family:inherit;background:#fff}
.ls-grid input.ai{background:#fffbe6;border-color:#f0c48a}
.ls-grid .hint{font-size:11px;color:var(--muted)}
.ls-top{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.ls-top .grow{flex:1 1 220px;min-width:0}.ls-drop{border:2px dashed var(--line);border-radius:10px;padding:14px;text-align:center;color:var(--muted);font-size:14px;cursor:pointer}
.ls-drop.on{border-color:var(--accent);background:var(--accent-bg)}
.ls-thumbs{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}
.ls-thumbs img{height:90px;border:1px solid var(--line);border-radius:6px}
.ls-docs>label{display:flex;align-items:center;gap:8px;padding:6px 0;font-size:14px}
.ls-docs label input{width:auto}
.ls-docs small{color:var(--muted)}
.ls-chk{display:grid;gap:6px;font-size:13px}
.ls-ok{color:#1a7f37;font-weight:600}.ls-no{color:#c62828;font-weight:600}
.ls-tmp{margin-top:10px;padding-top:10px;border-top:1px dashed var(--line,#dde1e6)}
.ls-tmpi{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line,#eee);font-size:13px}
.ls-tmpi b{flex:1;min-width:160px;font-weight:600}.ls-tmpi small{color:var(--muted,#667)}
.ls-pages{margin-top:10px}
.pg{width:210mm;min-height:297mm;padding:11mm 12mm;background:#fff;color:#000;margin:0 auto 14px;box-shadow:0 1px 6px rgba(0,0,0,.18);font-family:'Malgun Gothic','Batang',serif;font-size:10pt;line-height:1.45;position:relative}
.pg p{margin:6px 0}
.pg .pg-hd{font-size:9pt;margin-bottom:6px;overflow:hidden}
.pg .pg-t{text-align:center;font-size:19pt;font-weight:800;margin:10px 0 12px;letter-spacing:1px}
.pg .pg-t span{font-size:14pt}
.pg .pg-t.sp{font-size:24pt;margin:18px 0 22px}
.pg .t21{display:flex;align-items:center;justify-content:center;gap:10px;font-size:17pt}
.pg .t21 .stk{font-size:15pt;text-align:left;line-height:1.3}
.pg .box{border:1px solid #000;padding:10mm 9mm;min-height:250mm}
.pg .box .pg-t{border-bottom:1px solid #000;margin:-10mm -9mm 8mm;padding:6mm 0}
.pg table.ft{width:100%;border-collapse:collapse;margin:4px 0;background:#fff}
.pg table.ft th,.pg table.ft td{border:1px solid #000;padding:1.6mm 2mm;font-size:9.5pt;vertical-align:middle;width:auto;font-weight:400;background:#fff}
.pg table.ft th{background:#f3f3f3}
.pg table.ft.c td,.pg table.ft.c th,.pg td.c,.pg th.c{text-align:center}
.pg table.ft td.l{text-align:left}
.pg table.ft td.r{text-align:right}
.pg table.ft tr.tall td{height:11mm}
.pg td.tall{height:14mm}
.pg .sm2 td,.pg .sm2 th{font-size:8.6pt!important;padding:1mm 1.6mm!important}
.pg .t21b{table-layout:fixed}.pg .t21b td{height:6.5mm;word-break:keep-all}.pg .t21b th{word-break:keep-all}
.ls-form button:disabled{opacity:.45;cursor:default}
.pg .w1{width:20mm}.pg .w2{width:26mm}.pg .w3{width:46mm}
.pg .shade-row td{background:#d9d9d9!important;font-size:9pt}
.pg .shade{background:#d9d9d9}
.pg .sm{font-size:8.6pt}
.pg .c{text-align:center}.pg .r{text-align:right}.pg .fr{float:right}
.pg .gray{color:#777;font-size:9pt}
.pg .ind{text-indent:1em;margin:12px 0}
.pg .big{font-size:11pt;line-height:1.9;margin:20px 0}
.pg .date{margin:10px 0 6px;font-size:11pt}
.pg .sgline{font-size:11pt;margin:6px 0 10px}
.pg .sv{display:inline-block;min-width:34mm;text-align:center}
.pg table.sg{margin:10px 0 0 auto;border-collapse:collapse;width:auto}
.pg table.sg td{border:0;padding:2px 8px;font-size:10.5pt;width:auto;background:none}
.pg table.sg td.sgl{vertical-align:top;padding-right:16px}
.pg table.sg52{margin-left:35%}
.pg .bar{background:#d9d9d9;text-align:center;font-size:10pt;padding:1.5mm;margin:12px 0 6px;border-top:2px solid #777}
.pg ol{margin:4px 0;padding-left:18px}.pg ol li{margin:3px 0}
.pg .dot{border:1px dotted #555;padding:2mm 3mm;margin:4px 0}
.pg .to{margin-top:16px;font-size:13pt;line-height:1.3}
.pg .lh{line-height:2}
.pg .poa td,.pg .poa th{height:13mm}
.pg .foot{position:absolute;right:12mm;bottom:8mm}
@media (max-width:640px){.ls-grid{grid-template-columns:1fr 1fr}.pg{transform-origin:top left}}
@media print{
  body.leasemode .wrap>header,body.leasemode .tabs,body.leasemode .ls-form{display:none!important}
  body.leasemode .wrap{max-width:none;padding:0;margin:0}
  body.leasemode{background:#fff}
  body.leasemode .pg{width:auto;min-height:0;height:auto;margin:0;padding:0;box-shadow:none;break-after:page;page-break-after:always}
  body.leasemode .pg:last-child{break-after:auto;page-break-after:auto}
  body.leasemode .pg .box{min-height:255mm}
  body.leasemode .pg .foot{display:none}
}`;

function field([k, label, type, opt]) {
  const o2 = Array.isArray(opt) ? {} : (opt || {});
  let input;
  if (type === 's') {
    const opts = (Array.isArray(opt) ? opt : []).map(x => Array.isArray(x) ? x : [x, x || '선택']);
    input = `<select data-k="${k}">${opts.map(([val, lab]) => `<option value="${esc(val)}">${esc(lab)}</option>`).join('')}</select>`;
  } else if (type === 'd') {
    input = `<input type="date" data-k="${k}">`;
  } else {
    input = `<input data-k="${k}" ${type === 'm' ? 'inputmode="numeric" data-m="1"' : ''} placeholder="${esc(o2.ph || '')}" autocomplete="off" spellcheck="false">`;
  }
  return `<label class="${o2.wide ? 'wide' : ''}">${esc(label)}${input}${o2.note ? `<span class="hint">${esc(o2.note)}</span>` : ''}</label>`;
}

function build(box) {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  box.innerHTML = `<div class="ls-form">
    <div class="card">
      <div class="ls-top"><b class="grow">계약서 사진으로 자동 채우기</b>
        <button type="button" id="lsKeyBtn">AI 키 설정</button></div>
      <div id="lsKeyBox" hidden style="margin-top:10px">
        <div class="ls-grid"><label class="wide">Anthropic(Claude) API 키 — 이 브라우저에만 저장돼요<input id="lsKey" type="password" autocomplete="off" spellcheck="false" placeholder="sk-ant-..."></label></div>
        <div class="note">발급: console.anthropic.com → API Keys. 결제 한도(Limits)를 낮게 걸어두면 안심이에요. 계약서 1건에 보통 수십 원 정도 들어요.</div>
        <button class="primary" type="button" id="lsKeySave" style="margin-top:8px">저장</button> <span class="note" id="lsKeyMsg"></span>
      </div>
      <div class="ls-top" style="margin-top:10px"><button type="button" class="primary" id="lsCamBtn">📷 사진 촬영</button>
        <button type="button" id="lsPickBtn">🖼 사진첩·파일에서 고르기</button>
        <span class="note grow">앞장·뒷장을 한 장씩 찍으면 돼요 (최대 6장)</span></div>
      <input type="file" id="lsCam" accept="image/*" capture="environment" hidden>
      <div class="ls-drop" id="lsDrop" style="margin-top:8px">PC에서는 계약서 사진을 여기로 끌어와도 돼요
        <input type="file" id="lsFile" accept="image/*" multiple hidden></div>
      <div class="ls-thumbs" id="lsThumbs"></div>
      <div class="ls-top" style="margin-top:10px"><button class="primary" type="button" id="lsRead" disabled>AI로 읽기</button>
        <span class="note grow" id="lsMsg">사진은 'AI로 읽기'를 누를 때만 Claude(Anthropic)로 보내져요. 사진 없이 아래에 바로 입력해도 돼요.</span></div>
      <div class="ls-tmp">
        <div class="ls-top"><button type="button" id="lsTmpSave">다른 기기로 보내기</button>
          <button type="button" id="lsTmpLoad">보낸 내용 가져오기</button>
          <span class="note grow" id="lsTmpMsg">휴대폰에서 읽고 PC에서 출력할 때 써요. 입력 내용만(사진 제외) 24시간 임시 보관하고, 가져오면 바로 지워져요.</span></div>
        <div id="lsTmpList"></div>
      </div>
    </div>
    ${GROUPS.map(([t, fs]) => `<div class="card"><h3>${esc(t)}</h3><div class="ls-grid">${fs.map(field).join('')}</div>${t.startsWith('보증') ? '<div class="ls-chk" id="lsCheck" style="margin-top:10px"></div>' : ''}</div>`).join('')}
    <div class="card"><h3>행정정보 공동이용 동의서</h3><div class="ls-grid">
      <label class="wide">이용기관 명칭 (비우면 주소의 시·구로 자동)<input data-k="agencyIn" autocomplete="off"></label></div>
      <label style="font-size:13px;display:flex;gap:6px;align-items:center;margin-top:8px"><input type="checkbox" id="lsShowRrn" style="width:auto"> 동의서에 임차인 주민등록번호도 적기 (필요시 기재사항)</label></div>
    <div class="card"><h3>중개사무소 · 위임받는 사람 <small style="font-weight:400;color:var(--muted)">(신고대행 서류에 들어가요 · 이 브라우저에 저장)</small></h3>
      <div class="ls-grid">${OFFICE.map(([k, l, w]) => `<label class="${w ? 'wide' : ''}">${esc(l)}<input data-o="${k}" autocomplete="off"></label>`).join('')}</div>
      <button type="button" id="lsOfSave" style="margin-top:8px">사무소 정보 저장</button> <span class="note" id="lsOfMsg"></span></div>
    <div class="card ls-docs"><h3>출력할 서류</h3>
      ${DOCS.map(([k, l, s]) => `<label><input type="checkbox" data-doc="${k}"> ${esc(l)} <small>${esc(s)}</small></label>`).join('')}
      <div class="ls-grid" style="margin-top:6px">
        ${field(['r21Type', '신고서 종류', 's', [['변경', '변경신고서 (기본)'], ['최초', '최초 신고서']]])}
        ${field(['r21Implied', '묵시적 갱신 여부', 's', [['X', 'X (기본)'], ['O', 'O'], ['', '빈칸']]])}
      </div>
      <div class="ls-top" style="margin-top:10px"><button class="primary" type="button" id="lsPrint">출력하기</button>
        <button type="button" id="lsClear">입력 내용 지우기</button>
        <span class="note grow">임대인·임차인 정보는 저장하지 않아요. 창을 닫으면 사라져요. ('다른 기기로 보내기'를 누를 때만 24시간 임시 보관)</span></div></div>
  </div>
  <div class="ls-pages" id="lsPages"></div>`;

  let saved = {};
  try { saved = JSON.parse(ls.get(OFFICE_KEY) || '{}'); } catch (e) {}
  office = { ...OFFICE_DEFAULT };
  for (const [k, val] of Object.entries(saved)) if (val) office[k] = val; // 저장한 값이 있으면 그걸 우선
  box.querySelectorAll('[data-o]').forEach(i => { i.value = office[i.dataset.o] || ''; });
  box.querySelectorAll('[data-doc]').forEach(c => { c.checked = !!pick[c.dataset.doc]; });
  $('lsKey').value = ls.get(AI_KEY);
  keyMsg();

  box.addEventListener('input', onInput);
  box.addEventListener('change', onInput);
  box.addEventListener('focusout', e => {
    const i = e.target;
    if (i.dataset && i.dataset.m && i.value) i.value = won(i.value);
  });
  $('lsKeyBtn').onclick = () => { $('lsKeyBox').hidden = !$('lsKeyBox').hidden; };
  $('lsKeySave').onclick = () => { ls.set(AI_KEY, $('lsKey').value.trim()); keyMsg(); $('lsKeyBox').hidden = true; updateReadBtn(); };
  $('lsOfSave').onclick = () => { ls.set(OFFICE_KEY, JSON.stringify(office)); $('lsOfMsg').textContent = '저장했어요.'; };
  $('lsPrint').onclick = () => { render(); window.print(); };
  $('lsClear').onclick = () => {
    if (!confirm('임대인·임차인·계약 입력 내용을 모두 지울까요?')) return;
    V = {}; aiFilled.clear(); photos = [];     box.querySelectorAll('[data-k]').forEach(i => { i.value = i.tagName === 'SELECT' ? i.options[0].value : ''; i.classList.remove('ai'); });
    thumbs(); render();
  };
  const drop = $('lsDrop');
  drop.onclick = () => $('lsFile').click();
  $('lsFile').onchange = e => addFiles(e.target.files);
  // 안드로이드는 '여러 장 선택'이 켜진 입력창에서 카메라 메뉴를 숨겨서, 촬영은 따로 둔다
  $('lsCamBtn').onclick = () => $('lsCam').click();
  $('lsPickBtn').onclick = () => $('lsFile').click();
  $('lsCam').onchange = async e => { await addFiles(e.target.files); e.target.value = ''; };
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('on'); };
  drop.ondragleave = () => drop.classList.remove('on');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('on'); addFiles(e.dataTransfer.files); };
  $('lsRead').onclick = readAI;
  $('lsTmpSave').onclick = tmpSave;
  $('lsTmpLoad').onclick = tmpLoad;
  $('lsTmpList').onclick = tmpListClick;
  // 화면에서 바로 넘어온 값 반영
  box.querySelectorAll('[data-k]').forEach(i => { V[i.dataset.k] = i.value; });
  render();
}

// ---------------- 다른 기기로 보내기 (24시간 임시 보관) ----------------
const maskName = s => { s = String(s || '').trim(); return !s ? '' : s.length <= 2 ? s[0] + '*' : s[0] + '*'.repeat(s.length - 2) + s.slice(-1); };
function tmpErr(e) {
  const c = e && e.code || '';
  if (/permission-denied/.test(c)) return '서버 권한 설정이 아직 안 됐어요 (Firestore 규칙에 임시 보관함 추가 필요).';
  if (/unavailable|network/.test(c)) return '인터넷 연결을 확인해 주세요.';
  return (e && e.message) || '알 수 없는 오류';
}
async function tmpSave() {
  const msg = $('lsTmpMsg');
  if (!window.GS_TMP) { msg.textContent = '임시 보관 기능을 불러오지 못했어요. 새로고침해 주세요.'; return; }
  const data = { V: {}, ai: [...aiFilled], pick: {} };
  document.querySelectorAll('#tabLease [data-k]').forEach(i => { if (V[i.dataset.k]) data.V[i.dataset.k] = V[i.dataset.k]; });
  if (!Object.keys(data.V).length) { msg.textContent = '보낼 입력 내용이 없어요.'; return; }
  ['consent', 'nogo', 'partial', 'r21', 'showRrn'].forEach(k => { data.pick[k] = !!pick[k]; });
  const where = [V.pBld || V.pAddr || '주소 없음', V.pDong && `${V.pDong}동`, V.pHo && `${V.pHo}호`].filter(Boolean).join(' ');
  const label = [where, V.tnName && `임차인 ${maskName(V.tnName)}`].filter(Boolean).join(' · ');
  const btn = $('lsTmpSave'); btn.disabled = true; msg.textContent = '보내는 중…';
  try {
    await GS_TMP.save(label, data);
    msg.innerHTML = '<span class="ls-ok">보냈어요.</span> PC에서 같은 계정으로 로그인 → 계약서류 → <b>보낸 내용 가져오기</b>. 24시간 뒤 자동 삭제돼요.';
  } catch (e) { msg.textContent = '보내기 실패: ' + tmpErr(e); }
  finally { btn.disabled = false; }
}
async function tmpLoad() {
  const box = $('lsTmpList'), msg = $('lsTmpMsg');
  if (!window.GS_TMP) { msg.textContent = '임시 보관 기능을 불러오지 못했어요. 새로고침해 주세요.'; return; }
  box.innerHTML = '<div class="note">불러오는 중…</div>';
  try {
    const list = await GS_TMP.list();
    const left = t => { const m = Math.max(0, Math.round((t - Date.now()) / 6e4)); return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`; };
    const when = t => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    box.innerHTML = list.length ? list.map(x => `<div class="ls-tmpi"><b>${esc(x.label || '제목 없음')}</b>
      <small>${esc(when(x.created))} 보냄 · ${esc(left(x.expire))} 뒤 삭제</small>
      <button type="button" class="primary" data-take="${esc(x.id)}">가져오기</button>
      <button type="button" data-del="${esc(x.id)}">삭제</button></div>`).join('')
      : '<div class="note">보낸 내용이 없어요. (가져갔거나 24시간이 지나 지워졌을 수 있어요)</div>';
  } catch (e) { box.innerHTML = ''; msg.textContent = '불러오기 실패: ' + tmpErr(e); }
}
async function tmpListClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  const msg = $('lsTmpMsg');
  if (b.dataset.del) {
    if (!confirm('이 임시 보관 내용을 지울까요?')) return;
    try { await GS_TMP.remove(b.dataset.del); } catch (err) { msg.textContent = '삭제 실패: ' + tmpErr(err); }
    return tmpLoad();
  }
  if (b.dataset.take) {
    if (Object.values(V).some(Boolean) && !confirm('지금 화면의 입력 내용을 가져온 내용으로 바꿀까요?')) return;
    b.disabled = true;
    try {
      applyData(await GS_TMP.take(b.dataset.take));
      $('lsTmpList').innerHTML = '';
      msg.innerHTML = '<span class="ls-ok">가져왔어요.</span> 서버의 임시 보관 내용은 지웠어요. 노란 칸은 AI가 읽은 값이니 확인 후 출력하세요.';
    } catch (err) { msg.textContent = '가져오기 실패: ' + tmpErr(err); tmpLoad(); }
  }
}
function applyData(o) {
  const src = o.V || {}, ai = new Set(o.ai || []);
  V = {}; aiFilled.clear();
  document.querySelectorAll('#tabLease [data-k]').forEach(i => {
    const k = i.dataset.k, s = src[k] == null ? '' : String(src[k]);
    if (i.tagName === 'SELECT') i.value = [...i.options].some(op => op.value === s) ? s : i.options[0].value;
    else i.value = i.dataset.m ? won(s) : s;
    V[k] = i.tagName === 'SELECT' ? i.value : s;
    const isAi = ai.has(k) && !!i.value;
    i.classList.toggle('ai', isAi); if (isAi) aiFilled.add(k);
  });
  if (o.pick) {
    ['consent', 'nogo', 'partial', 'r21', 'showRrn'].forEach(k => { if (k in o.pick) pick[k] = !!o.pick[k]; });
    document.querySelectorAll('#tabLease [data-doc]').forEach(c => { c.checked = !!pick[c.dataset.doc]; });
    const r = $('lsShowRrn'); if (r) r.checked = !!pick.showRrn;
  }
  render();
}

function keyMsg() {
  const k = ls.get(AI_KEY);
  $('lsKeyMsg').textContent = k ? `저장된 키: ${k.slice(0, 5)}…` : '';
  $('lsKeyBtn').textContent = k ? 'AI 키 ✓' : 'AI 키 설정';
}

let timer = 0;
function onInput(e) {
  const i = e.target;
  if (i.dataset.k) {
    V[i.dataset.k] = i.dataset.m ? (M(i.value) ? String(M(i.value)) : '') : i.value; i.classList.remove('ai'); aiFilled.delete(i.dataset.k);
    if (i.dataset.k === 'hArea' || i.dataset.k === 'hUnit') {
      const p = autoPrice(), hp = document.querySelector('#tabLease [data-k="hPrice"]');
      if (p && hp) { V.hPrice = String(p); hp.value = won(p); hp.classList.remove('ai'); aiFilled.delete('hPrice'); }
    }
  }
  else if (i.dataset.o) office[i.dataset.o] = i.value;
  else if (i.dataset.doc) pick[i.dataset.doc] = i.checked;
  else if (i.id === 'lsShowRrn') pick.showRrn = i.checked;
  else if (i.id === 'lsDgRrn') pick.dgRrn = i.value;
  else return;
  clearTimeout(timer); timer = setTimeout(render, 150);
}

function check() {
  const P = prio(), p = partial(), dep = M(V.deposit);
  const out = [];
  out.push(`우선변제금: <b>${esc(P.name)}</b> · ${V.mDate ? `근저당 ${esc(DS(V.mDate))} 기준` : '근저당 없음 → 현재 기준'} · <b>${won(P.amount)}원</b>`);
  if (dep) out.push(dep <= P.amount
    ? `<span class="ls-ok">✓ 보증금 ${won(dep)}원 ≤ 우선변제금 → 보증 미가입 동의서 대상</span>`
    : `<span class="ls-no">✕ 보증금 ${won(dep)}원이 우선변제금보다 커요 → 미가입 동의서 대상 아님. 보증 가입 또는 일부보증 검토</span>`);
  const ap = autoPrice();
  if (ap) out.push(`주택가격: ${esc(V.hArea)}㎡ × ${won(V.hUnit)}원 × 120% = <b>${won(ap)}원</b> → 60% = <b>${won(Math.floor(ap * 0.6))}원</b>${M(V.hPrice) && M(V.hPrice) !== ap ? ' <span class="ls-no">(주택가격 칸은 직접 고친 값 ' + won(V.hPrice) + '원 사용 중)</span>' : ''}`);
  if (p.ready) out.push(p.t <= 0
    ? `일부보증 계산: (${won(p.a) || 0} + ${won(p.b)}) − ${won(p.c)} = <span class="ls-ok">0원 이하 → 보증 미가입 가능 (일부보증 동의서에 '미가입 동의')</span>`
    : `일부보증 계산: (${won(p.a) || 0} + ${won(p.b)}) − ${won(p.c)} = <b>${won(p.t)}원</b> → 이 금액만 보증 가입 (일부보증 동의서)`);
  else out.push('<span class="hint">주택가격을 넣으면 일부보증 금액(담보권+보증금−주택가격 60%)도 계산해요.</span>');
  out.push('<span class="hint">지역구분이 맞는지 확인하세요(과밀억제권역은 일부 동만 해당하는 곳이 있어요). 우선변제금은 서식 뒤쪽 표(2023.2.21~현재) 기준이에요.</span>');
  return out.join('<br>');
}

function render() {
  V.agency = V.agencyIn || areaOf(V.pAddr);
  const c = $('lsCheck'); if (c) c.innerHTML = check();
  const pages = [];
  if (pick.consent) pages.push(pgConsent());
  if (pick.nogo) pages.push(pgNogo());
  if (pick.partial) pages.push(pgPartial());
  if (pick.r21) pages.push(pg21(), pg21back(), pgPoa3());
  $('lsPages').innerHTML = pages.join('') || '<div class="note">출력할 서류를 고르세요.</div>';
}

// ---------------- 사진 → AI ----------------
let photos = []; // { url, b64, type }
function updateReadBtn() { $('lsRead').disabled = !photos.length; }
function thumbs() { $('lsThumbs').innerHTML = photos.map((p, i) => `<img src="${p.url}" title="사진 ${i + 1}">`).join(''); updateReadBtn(); }
async function addFiles(list) {
  for (const f of [...list].filter(f => /^image\//.test(f.type)).slice(0, 6 - photos.length)) {
    try { photos.push(await shrink(f)); } catch (e) { $('lsMsg').textContent = '사진을 열지 못했어요: ' + f.name; }
  }
  $('lsFile').value = '';
  thumbs();
}
// 긴 변 2000px JPEG로 줄여서 보냄 (속도·비용)
function shrink(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(1, 2000 / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      const data = cv.toDataURL('image/jpeg', 0.85);
      res({ url, b64: data.split(',')[1], type: 'image/jpeg' });
    };
    img.onerror = rej;
    img.src = url;
  });
}

const FIELDS = {
  lrType: '임대사업자 구분: "개인" 또는 "법인"', lrName: '임대사업자(임대인) 성명 또는 법인명', lrRrn: '임대인 주민등록번호', lrCorp: '임대인 법인등록번호',
  lrBiz: '임대사업자 등록번호', lrAddr: '임대인 주소', lrTel: '임대인 유선전화', lrPhone: '임대인 휴대전화', lrEmail: '임대인 전자우편',
  tnName: '임차인 성명', tnRrn: '임차인 주민등록번호', tnPhone: '임차인 연락처(휴대전화)', tnAddr: '임차인 주소',
  pAddr: '임대주택 소재지(동·호 제외한 지번 또는 도로명 주소)', pBld: '건물명', pDong: '동(숫자/이름만)', pFloor: '층(숫자만)', pHo: '호(숫자만)',
  pType: '주택 종류: 아파트/오피스텔/다세대/연립/단독/다가구/고시원/그 밖의 주거용 중 하나', pArea: '전용면적(㎡, 숫자만)', pRooms: '방 수(숫자만)',
  kind: '"신규" 또는 "갱신"', cDate: '계약 체결일(YYYY-MM-DD)', cStart: '임대차 계약 시작일(YYYY-MM-DD)', cEnd: '임대차 계약 종료일(YYYY-MM-DD)',
  deposit: '임대보증금(원, 숫자만)', rent: '월임대료(원, 숫자만)', prevDeposit: '갱신 계약일 때 종전 보증금(원, 숫자만)', prevRent: '갱신 계약일 때 종전 월세(원, 숫자만)',
  loan: '주택 매입 대출금(원, 숫자만)', mDate: '선순위 담보권(근저당) 설정일(YYYY-MM-DD)', mAmount: '담보권 설정금액·채권최고액 합계(원, 숫자만)', hPrice: '주택가격(원, 숫자만)'
};
async function readAI() {
  const key = ls.get(AI_KEY);
  if (!key) { $('lsKeyBox').hidden = false; $('lsMsg').textContent = '먼저 AI 키를 저장하세요.'; return; }
  const btn = $('lsRead'); btn.disabled = true;
  $('lsMsg').textContent = '읽는 중… (보통 20~60초)';
  const schema = { type: 'object', additionalProperties: false, required: Object.keys(FIELDS), properties: Object.fromEntries(Object.entries(FIELDS).map(([k, d]) => [k, { type: 'string', description: d }])) };
  const prompt = `이 사진들은 한국의 민간임대주택 표준임대차계약서(앞장·뒷장)입니다. 계약서에 적힌 값을 각 항목에 옮겨 적으세요.
- 계약서에 없거나 읽을 수 없는 항목은 빈 문자열("")로 두고, 추측해서 채우지 마세요.
- 금액은 원 단위 숫자만 (예: 50000000). "오천만원", "5,000만원"도 숫자로 바꾸세요.
- 날짜는 YYYY-MM-DD.
- 주민등록번호·전화번호는 적힌 그대로 (예: 900101-1234567, 010-1234-5678).
- 손글씨는 주변 글자와 맥락을 보고 가장 그럴듯하게 읽으세요.`;
  const body = {
    model: MODEL, max_tokens: 16000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
    messages: [{ role: 'user', content: [...photos.map(p => ({ type: 'image', source: { type: 'base64', media_type: p.type, data: p.b64 } })), { type: 'text', text: prompt }] }]
  };
  const call = async withFallback => {
    const headers = { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' };
    const b = { ...body };
    if (withFallback) { headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; b.fallbacks = 'default'; }
    return fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers, body: JSON.stringify(b) });
  };
  try {
    let r = await call(true);
    if (r.status === 400) r = await call(false); // 거절 시 다른 모델로 넘기는 옵션이 막혀 있으면 그것만 빼고 다시
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const m = j.error?.message || r.statusText;
      throw new Error(r.status === 401 ? 'AI 키가 맞지 않아요. 키를 다시 확인하세요.' : r.status === 429 ? '요청이 너무 많아요. 잠시 뒤 다시 눌러주세요.' : /credit|balance/i.test(m) ? 'AI 계정 잔액이 부족해요 (console.anthropic.com 결제).' : `AI 오류 (${r.status}) ${m}`);
    }
    if (j.stop_reason === 'refusal') throw new Error('AI가 이 사진 읽기를 거절했어요. 직접 입력해 주세요.');
    const txt = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    const data = JSON.parse(txt);
    let n = 0;
    for (const [k, val] of Object.entries(data)) {
      const s = String(val || '').trim();
      if (!s) continue;
      const i = document.querySelector(`#tabLease [data-k="${k}"]`);
      if (!i) continue;
      if (i.tagName === 'SELECT') { if (![...i.options].some(o => o.value === s)) continue; i.value = s; }
      else i.value = i.dataset.m ? won(s) : (i.type === 'date' ? (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '') : s);
      if (!i.value) continue;
      V[k] = i.dataset.m ? String(M(s)) : i.value;
      i.classList.add('ai'); aiFilled.add(k); n++;
    }
    render();
    $('lsMsg').innerHTML = `${n}개 항목을 채웠어요. <b>노란 칸</b>은 AI가 읽은 값이니 계약서와 꼭 대조하세요.`;
  } catch (e) {
    $('lsMsg').textContent = e instanceof SyntaxError ? 'AI 응답을 해석하지 못했어요. 다시 눌러주세요.' : (e.message === 'Failed to fetch' ? '인터넷 연결 또는 AI 서버 접속에 실패했어요.' : e.message);
  } finally { btn.disabled = !photos.length; }
}

let built = false;
window.GS_LEASE = { show() { const box = $('tabLease'); if (!box) return; if (!built) { built = true; build(box); } } };
// 탭이 먼저 열려 있었으면 바로 그림
const b0 = $('tabLease'); if (b0 && !b0.hidden) window.GS_LEASE.show();
})();

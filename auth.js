// 로그인 게이트 — 이 사이트 전용 Firebase 프로젝트(goodsister-tool)의 이메일/비밀번호 계정 사용
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signOut, signInWithEmailAndPassword,
  getMultiFactorResolver, TotpMultiFactorGenerator,
  setPersistence, browserSessionPersistence
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

const GATE_CONFIG = {
  apiKey: "AIzaSyCt4C9ARMLVAIPDSSZuHmrQ_5e5nb_N73E",
  authDomain: "goodsister-tool.firebaseapp.com",
  projectId: "goodsister-tool",
  storageBucket: "goodsister-tool.firebasestorage.app",
  messagingSenderId: "269997770084",
  appId: "1:269997770084:web:c603a0acd149b1105d2671"
};
// 세금 탭의 Firebase 초기화와 부딪히지 않도록 이름을 따로 둔다
const app = getApps().find(a => a.name === 'gate') || initializeApp(GATE_CONFIG, 'gate');
const auth = getAuth(app);
setPersistence(auth, browserSessionPersistence).catch(() => {});

const $ = id => document.getElementById(id);
const err = m => { $('gErr').textContent = m || ''; };
let resolver = null;

const MSG = {
  'auth/invalid-credential': '이메일 또는 비밀번호가 맞지 않습니다.',
  'auth/wrong-password': '이메일 또는 비밀번호가 맞지 않습니다.',
  'auth/user-not-found': '이메일 또는 비밀번호가 맞지 않습니다.',
  'auth/invalid-email': '이메일 형식을 확인해 주세요.',
  'auth/too-many-requests': '시도가 너무 많습니다. 잠시 후 다시 해 주세요.',
  'auth/invalid-verification-code': '인증 코드가 맞지 않습니다.',
  'auth/unauthorized-domain': '이 사이트 주소가 Firebase 승인 도메인에 아직 등록되지 않았습니다.',
  'auth/network-request-failed': '네트워크 연결을 확인해 주세요.',
  'auth/operation-not-allowed': 'Firebase에서 이메일/비밀번호 로그인이 아직 꺼져 있습니다.'
};
const msgOf = e => MSG[e && e.code] || ('로그인 실패 (' + ((e && e.code) || '알 수 없는 오류') + ')');

function busy(form, on) { form.querySelector('button').disabled = on; }

// 이메일 저장 (비밀번호는 저장하지 않음)
const EMAIL_KEY = 'gs_login_email';
const saved = localStorage.getItem(EMAIL_KEY);
if (saved) { $('gEmail').value = saved; $('gRemember').checked = true; }

$('gStep1').addEventListener('submit', async ev => {
  ev.preventDefault(); err(); busy(ev.target, true);
  if ($('gRemember').checked) localStorage.setItem(EMAIL_KEY, $('gEmail').value.trim());
  else localStorage.removeItem(EMAIL_KEY);
  try {
    await signInWithEmailAndPassword(auth, $('gEmail').value.trim(), $('gPw').value);
  } catch (e) {
    if (e.code === 'auth/multi-factor-auth-required') {
      resolver = getMultiFactorResolver(auth, e);
      $('gStep1').hidden = true; $('gStep2').hidden = false; $('gCode').focus();
    } else err(msgOf(e));
  } finally { busy(ev.target, false); $('gPw').value = ''; }
});

$('gStep2').addEventListener('submit', async ev => {
  ev.preventDefault(); err(); busy(ev.target, true);
  try {
    const hint = resolver.hints.find(h => h.factorId === TotpMultiFactorGenerator.FACTOR_ID) || resolver.hints[0];
    const assertion = TotpMultiFactorGenerator.assertionForSignIn(hint.uid, $('gCode').value.trim());
    await resolver.resolveSignIn(assertion);
  } catch (e) { err(msgOf(e)); }
  finally { busy(ev.target, false); $('gCode').value = ''; }
});

$('btnLogout').addEventListener('click', () => signOut(auth));

// 1시간 동안 아무 조작이 없으면 자동 로그아웃
const IDLE_MS = 60 * 60 * 1000;
// PC 절전·백그라운드 탭에서는 타이머가 늦게 돌 수 있어 마지막 활동 시각으로도 확인한다
let idleT = null, lastAct = Date.now();
const checkIdle = () => { if (auth.currentUser && Date.now() - lastAct >= IDLE_MS) signOut(auth); };
const resetIdle = () => {
  if (auth.currentUser && Date.now() - lastAct >= IDLE_MS) { signOut(auth); return; }
  lastAct = Date.now(); clearTimeout(idleT);
  if (auth.currentUser) idleT = setTimeout(() => signOut(auth), IDLE_MS);
};
['click', 'keydown', 'mousemove', 'touchstart', 'scroll'].forEach(t => addEventListener(t, resetIdle, { passive: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkIdle(); });
setInterval(checkIdle, 60 * 1000);

onAuthStateChanged(auth, user => {
  document.body.classList.toggle('authed', !!user);
  if (user) { lastAct = Date.now(); resetIdle(); }
  else {
    clearTimeout(idleT); resolver = null;
    $('gStep1').hidden = false; $('gStep2').hidden = true;
    if (!$('gRemember').checked) $('gEmail').value = '';
    setTimeout(() => ($('gEmail').value ? $('gPw') : $('gEmail')).focus(), 0);
  }
});

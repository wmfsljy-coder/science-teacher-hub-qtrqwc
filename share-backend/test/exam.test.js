/* 수업용 기출 시험 — node share-backend/test/exam.test.js
   로그인 안 한 사람·다른 과목 학생은 못 받음 · 숨김 · 관리 열쇠 · 형식 검사 · 큰 그림 나눠 담기.
   이름·학번·그림은 모두 지어낸 것이다. */
'use strict';
const path = require('path');
const assert = require('assert');
const { load } = require('./fake-gas');

let passed = 0, failed = 0;
function t(name, fn) {
  try { fn(); passed++; console.log('  ok  ' + name); }
  catch (e) { failed++; console.log('  FAIL ' + name + '\n       ' + (e && e.stack)); }
}
const WEBP = (n) => { n = Math.max(40, n); const b = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(n - 16, 7)]); b.writeUInt32LE(n - 8, 4); return b; };
const B64 = (n) => WEBP(n).toString('base64');   // 가짜 WebP 그림 바이트(머리·길이는 맞음)

function setup() {
  const g = load(path.join(__dirname, '..'));
  const tk = g.teacherKey_(), ak = g.adminKey_();
  const rs = g.rosterSheet_();
  rs.appendRow(['10301', '가나다', '1', '1-3', '', '', 0, '', '', '', '']);
  rs.appendRow(['20101', '차카타', '2', '2-1', '2-지구과학A', '', 0, '', '', '', '']);
  rs.appendRow(['20102', '파하가', '2', '2-2', '2-지구시스템B', '', 0, '', '', '', '']);
  g.classSheet_();
  const post = (o) => JSON.parse(g.doPost({ postData: { contents: JSON.stringify(o) } }).getContent());
  const login = (sid, name) => post({ action: 'accLogin', sid, name, newPin: '482915', ua: 'test' }).t;
  const put = (items) => post({ action: 'examPut', key: tk, admin: ak, items });
  return { g, tk, ak, post, login, put };
}
const ITEMS = () => [
  { id: 'k2026-11-es1-07', unit: 'eshs-2-1', sec: '02', src: '2026학년도 대학수학능력시험 지구과학Ⅰ', no: 7, ans: '3', pts: 2, topic: '방사성 동위 원소', w: 900, h: 600, data: B64(3000) },
  { id: 'k2026-11-es1-03', unit: 'eshs-2-2 esys-1-2', sec: '01', src: '2026학년도 대학수학능력시험 지구과학Ⅰ', no: 3, ans: '5', pts: 2, topic: '맨틀 대류', w: 900, h: 500, data: B64(120000) },
  { id: 'g2025-09-is-12', unit: 'is2-1-1', sec: '01', src: '2025년 9월 전국연합학력평가 통합과학', no: 12, ans: '2', pts: 3, topic: '대멸종', w: 900, h: 700, data: B64(2000) },
];

console.log('수업용 기출');
t('넣기는 교사 열쇠 + 관리 열쇠가 둘 다 맞아야 한다', () => {
  const E = setup();
  assert.strictEqual(E.post({ action: 'examPut', key: E.tk, items: ITEMS() }).ok, false);
  assert.strictEqual(E.post({ action: 'examPut', key: E.tk, admin: 'adm-틀림', items: ITEMS() }).ok, false);
  const r = E.put(ITEMS()); assert.strictEqual(r.ok, true); assert.strictEqual(r.put, 3);
});
t('로그인 안 하면 목록도 그림도 없다', () => {
  const E = setup(); E.put(ITEMS());
  const a = E.post({ action: 'examList', unit: 'eshs-2-1' });
  assert.strictEqual(a.ok, false); assert.ok(!a.items);
  const b = E.post({ action: 'examImg', id: 'k2026-11-es1-07', t: 'x'.repeat(40) });
  assert.strictEqual(b.ok, false); assert.ok(!b.img);
  const c = E.post({ action: 'examList', unit: 'eshs-2-1', key: '틀린열쇠' });
  assert.strictEqual(c.ok, false);
});
t('지구과학 수업 반 학생은 지구과학 단원을 받고, 다른 과목 단원은 못 받는다', () => {
  const E = setup(); E.put(ITEMS());
  const t1 = E.login('20101', '차카타');
  const l = E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' });
  assert.strictEqual(l.ok, true); assert.deepStrictEqual(l.items.map((x) => x.id), ['k2026-11-es1-07']);
  assert.strictEqual(l.mark, '20101');
  const im = E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' });
  assert.strictEqual(im.ok, true); assert.ok(im.img.startsWith('data:image/webp;base64,'));
  assert.strictEqual(im.img.slice(23), B64(3000));
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'esys-1-2' }).ok, false, '지구시스템 수업 반이 아님');
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'is2-1-1' }).ok, false, '2학년은 통합과학 아님');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'g2025-09-is-12' }).ok, false);
});
t('여러 단원에 걸친 문항은 그 중 한 과목만 들어도 받는다', () => {
  const E = setup(); E.put(ITEMS());
  const t2 = E.login('20102', '파하가');            // 지구시스템 반
  const l = E.post({ action: 'examList', t: t2, unit: 'esys-1-2' });
  assert.deepStrictEqual(l.items.map((x) => x.id), ['k2026-11-es1-03']);
  const im = E.post({ action: 'examImg', t: t2, id: 'k2026-11-es1-03' });
  assert.strictEqual(im.ok, true); assert.strictEqual(im.img.slice(23), B64(120000), '나눠 담은 큰 그림이 그대로 돌아온다');
  assert.strictEqual(E.post({ action: 'examImg', t: t2, id: 'k2026-11-es1-07' }).ok, false, '지구과학만 있는 문항');
});
t('1학년은 통합과학 단원을 받는다', () => {
  const E = setup(); E.put(ITEMS());
  const t3 = E.login('10301', '가나다');
  const l = E.post({ action: 'examList', t: t3, unit: 'is2-1-1' });
  assert.strictEqual(l.ok, true); assert.strictEqual(l.items.length, 1); assert.ok(!('ans' in l.items[0]), '정답은 목록에 없음');
  assert.strictEqual(E.post({ action: 'examAns', t: t3, id: 'g2025-09-is-12' }).ans, '2');
  assert.strictEqual(E.post({ action: 'examList', t: t3, unit: 'eshs-2-1' }).ok, false);
});
t('[46차] 학년과 반이 서로 어긋나면(2학년인데 반 칸이 1-1 등) 통합과학 목록·그림·정답을 모두 거절', () => {
  const E = setup(); E.put(ITEMS());
  const rs = E.g.rosterSheet_();
  rs.appendRow(['20199', '어긋남', '2', '1-1', '', '', 0, '', '', '', '']);
  rs.appendRow(['10199', '어긋남둘', '1', '2-1', '', '', 0, '', '', '', '']);
  for (const [sid, name] of [['20199', '어긋남'], ['10199', '어긋남둘']]) {
    const tk = E.login(sid, name);
    assert.ok(tk, '로그인은 됨');
    assert.strictEqual(E.post({ action: 'examList', t: tk, unit: 'is2-1-1' }).ok, false, sid + ' 목록');
    assert.strictEqual(E.post({ action: 'examImg', t: tk, id: 'g2025-09-is-12' }).ok, false, sid + ' 그림');
    assert.strictEqual(E.post({ action: 'examAns', t: tk, id: 'g2025-09-is-12' }).ok, false, sid + ' 정답');
  }
});
t('[47차] 학년·반 칸의 숫자 0·FALSE 는 빈칸이 아니라 어긋난 값으로 보고 통합과학 거절', () => {
  const E = setup(); E.put(ITEMS());
  const rs = E.g.rosterSheet_();
  const rows = [['20201', '영학년', 0, '1-1'], ['20202', '영반', 1, 0], ['20203', '거짓학년', false, '1-1'],
    ['20210', '영반번호', 1, '1-0'], ['20211', '영영반', 1, '1-00'],
    ['20204', '반만', '', '1-'], ['20205', '반글자', '', '1-abc'], ['20206', '공백학년', ' ', '1-1'], ['20207', '공백반', 1, ' '], ['20208', '학년없음', '', '1-1'], ['20209', '반없음', 1, '']];   /* [48차] 불완전한 값도 거절 */
  for (const r of rows) rs.appendRow([r[0], r[1], r[2], r[3], '', '', 0, '', '', '', '']);
  for (const r of rows) {
    const tk = E.login(r[0], r[1]);
    assert.ok(tk, '로그인은 됨');
    assert.strictEqual(E.post({ action: 'examList', t: tk, unit: 'is2-1-1' }).ok, false, r[0] + ' 목록');
    assert.strictEqual(E.post({ action: 'examImg', t: tk, id: 'g2025-09-is-12' }).ok, false, r[0] + ' 그림');
    assert.strictEqual(E.post({ action: 'examAns', t: tk, id: 'g2025-09-is-12' }).ok, false, r[0] + ' 정답');
  }
  /* 숫자 1·반 1-3 처럼 정상인 숫자 학년은 그대로 받는다 */
  rs.appendRow(['10302', '숫자학년', 1, '1-3', '', '', 0, '', '', '', '']);
  const ok = E.login('10302', '숫자학년');
  assert.strictEqual(E.post({ action: 'examList', t: ok, unit: 'is2-1-1' }).ok, true);
});
t('[49차] 선택 과목: 수업 반 코드가 통째로 맞고 2학년·2-반번호일 때만(불완전한 코드·1학년은 거절)', () => {
  const E = setup(); E.put(ITEMS());
  const rs = E.g.rosterSheet_();
  const bad = [['20301', '코드만', '2', '2-1', '2-지구과학'], ['20302', '코드이상', '2', '2-1', '2-지구과학???'], ['10303', '일학년', '1', '1-3', '2-지구과학A'], ['20303', '본반이상', '2', '1-3', '2-지구과학A'], ['20304', '학년없음', '', '2-1', '2-지구과학A']];
  for (const r of bad) rs.appendRow([r[0], r[1], r[2], r[3], r[4], '', 0, '', '', '', '']);
  for (const r of bad) {
    const tk = E.login(r[0], r[1]);
    assert.strictEqual(E.post({ action: 'examList', t: tk, unit: 'eshs-2-1' }).ok, false, r[0] + ' 목록');
    assert.strictEqual(E.post({ action: 'examImg', t: tk, id: 'k2026-11-es1-07' }).ok, false, r[0] + ' 그림');
    assert.strictEqual(E.post({ action: 'examAns', t: tk, id: 'k2026-11-es1-07' }).ok, false, r[0] + ' 정답');
  }
  rs.appendRow(['20305', '번호반', '2', '2-5', '2-지구시스템201', '', 0, '', '', '', '']);
  assert.strictEqual(E.post({ action: 'examList', t: E.login('20305', '번호반'), unit: 'esys-1-2' }).ok, true, '번호로 된 수업 반(201)은 받음');
});
t('숨김 칸이 차 있으면 학생에게는 안 보이고 선생님에게는 보인다', () => {
  const E = setup(); E.put(ITEMS());
  const sh = E.g.examSheet_(); const v = sh.getDataRange().getValues();
  const r = v.findIndex((x) => x[0] === 'k2026-11-es1-07') + 1; sh.getRange(r, 11).setValue('수업 뒤');
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' }).items.length, 0);
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false);
  const tl = E.post({ action: 'examList', key: E.tk, unit: 'eshs-2-1' });
  assert.strictEqual(tl.items.length, 1); assert.strictEqual(tl.items[0].hidden, true);
  E.put([ITEMS()[0]]);                                // 다시 넣어도 선생님이 정한 숨김은 그대로
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' }).items.length, 0);
});
t('형식 검사: 이상한 id·단원·그림은 받지 않고, 글 칸은 수식이 되지 않는다', () => {
  const E = setup();
  assert.strictEqual(E.put([{ id: '../x', unit: 'eshs-2-1' }]).ok, false);
  assert.strictEqual(E.put([{ id: 'abc-1', unit: '<script>' }]).ok, false);
  assert.strictEqual(E.put([{ id: 'abc-1', unit: 'eshs-2-1', data: 'not base64!' }]).ok, false);
  assert.strictEqual(E.put([{ id: 'abc-1', unit: 'eshs-2-1', data: B64(40000 * 8) }]).ok, false, '너무 큰 그림');
  E.formulasBefore = E.g.__ss.formulas.length;
  assert.strictEqual(E.put([{ id: 'abc-2', unit: 'eshs-2-1', src: '=IMPORTXML("http://x")', topic: '+1', data: B64(30000) }]).ok, true);
  assert.strictEqual(E.g.__ss.formulas.length, E.formulasBefore, '수식으로 들어간 칸이 없어야 함');
});
t('지우기는 관리 열쇠가 있어야 하고, 지우면 그림도 함께 없어진다', () => {
  const E = setup(); E.put(ITEMS());
  assert.strictEqual(E.post({ action: 'examDel', key: E.tk, ids: ['k2026-11-es1-07'] }).ok, false);
  const r = E.post({ action: 'examDel', key: E.tk, admin: E.ak, ids: ['k2026-11-es1-07'] });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.deleted, 1, '지운 문항 수');
  assert.strictEqual(E.g.examImgSheet_().getDataRange().getValues().filter((x) => x[0] === 'k2026-11-es1-07').length, 0, '그림 줄도 없어짐');
  assert.strictEqual(E.post({ action: 'examImg', key: E.tk, id: 'k2026-11-es1-07' }).ok, false);
});
t('로그아웃하면 그 토큰으로는 더 못 받는다', () => {
  const E = setup(); E.put(ITEMS());
  const t1 = E.login('20101', '차카타');
  E.post({ action: 'accLogout', t: t1 });
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' }).ok, false);
});

t('[검수 1] 그림 없이 보내면 받지 않는다(옛 그림에 새 단원 권한이 붙지 않게)', () => {
  const E = setup(); E.put(ITEMS());
  const r = E.put([{ id: 'k2026-11-es1-07', unit: 'esys-1-2', sec: '01', src: 'x', no: 7 }]);
  assert.strictEqual(r.ok, false);
  const t2 = E.login('20102', '파하가');
  assert.strictEqual(E.post({ action: 'examImg', t: t2, id: 'k2026-11-es1-07' }).ok, false, '단원이 바뀌지 않았어야 함');
});
t('[검수 1·3] 단원과 그림을 함께 바꾸면 새 그림만 나가고, 캐시에 남은 옛 그림은 쓰이지 않는다', () => {
  const E = setup(); E.put(ITEMS());
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).img.slice(23), B64(3000));   // 캐시에 옛 판이 들어감
  E.put([{ ...ITEMS()[0], unit: 'esys-1-2', data: B64(1500) }]);
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false, '지구과학 학생은 이제 못 봄');
  const t2 = E.login('20102', '파하가');
  assert.strictEqual(E.post({ action: 'examImg', t: t2, id: 'k2026-11-es1-07' }).img.slice(23), B64(1500), '새 그림');
});
t('[검수 2·3] 그림 줄의 판이 기출 줄과 다르면(넣는 중·어긋남) 보내지 않는다', () => {
  const E = setup(); E.put(ITEMS());
  const ish = E.g.examImgSheet_(); const v = ish.getDataRange().getValues();
  const r = v.findIndex((x) => x[0] === 'k2026-11-es1-07') + 1; ish.getRange(r, 2).setValue('v다른판');
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false);
});
t('[검수 2] 앞 줄이 지워져 줄이 밀려도 다른 문항 그림을 내주지 않는다', () => {
  const E = setup(); E.put(ITEMS());
  const ish = E.g.examImgSheet_();
  const orig = E.g.findRow_; let once = true;
  E.g.findRow_ = function (sh, col, val) { const r = orig(sh, col, val); if (sh === ish && once && r > 2) { once = false; ish.deleteRow(2); } return r; };   // 찾은 뒤 바로 앞 줄이 지워짐
  const t2 = E.login('20102', '파하가');
  const im = E.post({ action: 'examImg', t: t2, id: 'k2026-11-es1-03' });
  E.g.findRow_ = orig;
  if (im.ok) assert.strictEqual(im.img.slice(23), B64(120000), '내주면 반드시 그 문항 그림');
});
t('[검수 4] 정한 과목(통합과학·지구과학·지구시스템과학) 밖의 단원은 넣지도 묻지도 못한다', () => {
  const E = setup();
  assert.strictEqual(E.put([{ id: 'x-gt-1', unit: 'gt-1-1', data: B64(100) }]).ok, false);
  assert.strictEqual(E.put([{ id: 'x-psp-1', unit: 'psp-1-1', data: B64(100) }]).ok, false);
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'gt-1-1' }).ok, false);
});
t('[재검수 A-2] 숨김 칸이 숫자 0·FALSE 여도 숨김으로 본다(빈칸만 보임)', () => {
  for (const val of [0, false, '0', '숨김']) {
    const E = setup(); E.put(ITEMS());
    const sh = E.g.examSheet_(); const v = sh.getDataRange().getValues();
    const r = v.findIndex((x) => x[0] === 'k2026-11-es1-07') + 1; sh.getRange(r, 11).setValue(val);
    const t1 = E.login('20101', '차카타');
    assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' }).items.length, 0, '목록 ' + JSON.stringify(val));
    assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false, '그림 ' + JSON.stringify(val));
  }
});
t('[해설] 해설은 목록에 싣지 않고(있다는 표시만), 누를 때 examAns 로 그 과목 학생에게만 준다', () => {
  const E = setup();
  const it = { ...ITEMS()[0], aim: '방사성 동위 원소의 반감기 이해하기', expl: '첫 문단 설명이다.\n\n둘째   문단 ㄱ. 옳다.\nㄴ. 틀리다.', explSrc: 'EBS 정답 및 해설', explUrl: 'https://www.ebsi.co.kr/ebs/xip/xipc/previousPaperList.ebs' };
  assert.strictEqual(E.put([it, ITEMS()[2]]).ok, true);
  const t1 = E.login('20101', '차카타');
  const l = E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' });
  assert.strictEqual(l.items[0].ex, 1); assert.ok(!('expl' in l.items[0]) && !('aim' in l.items[0]), '목록에는 해설 글 없음');
  const a = E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' });
  assert.strictEqual(a.ok, true); assert.strictEqual(a.aim, it.aim); assert.strictEqual(a.expl, '첫 문단 설명이다.\n\n둘째 문단 ㄱ. 옳다.\nㄴ. 틀리다.', '문단은 남고 겹친 공백만 줄어듦');
  assert.strictEqual(a.explSrc, 'EBS 정답 및 해설'); assert.strictEqual(a.explUrl, it.explUrl); assert.strictEqual(a.ans, '3');
  assert.strictEqual(E.post({ action: 'examAns', id: 'k2026-11-es1-07' }).ok, false, '로그인 안 함');
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'g2025-09-is-12' }).ok, false, '다른 과목');
  const t3 = E.login('10301', '가나다');
  const l3 = E.post({ action: 'examList', t: t3, unit: 'is2-1-1' });
  assert.ok(!l3.items[0].ex, '해설 없는 문항은 표시 없음');
  assert.strictEqual(E.post({ action: 'examAns', t: t3, id: 'g2025-09-is-12' }).expl, '');
  const sh = E.g.examSheet_(); const v = sh.getDataRange().getValues();
  sh.getRange(v.findIndex((x) => x[0] === 'k2026-11-es1-07') + 1, 11).setValue('숨김');
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false, '숨긴 문항의 해설도 안 나감');
  assert.strictEqual(E.post({ action: 'examAns', key: E.tk, id: 'k2026-11-es1-07' }).ok, true, '선생님은 봄');
});
t('[해설] 형식 검사: 너무 긴 해설·https 아닌 주소는 받지 않고, 해설 칸도 수식이 되지 않는다', () => {
  const E = setup();
  assert.strictEqual(E.put([{ ...ITEMS()[0], expl: 'ㄱ'.repeat(3001) }]).ok, false);
  assert.strictEqual(E.put([{ ...ITEMS()[0], explUrl: 'javascript:alert(1)' }]).ok, false);
  const before = E.g.__ss.formulas.length;
  assert.strictEqual(E.put([{ ...ITEMS()[0], aim: '=1+1', expl: '=IMPORTXML("http://x")', explSrc: '@x' }]).ok, true);
  assert.strictEqual(E.g.__ss.formulas.length, before);
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).expl, '=IMPORTXML("http://x")');
});
t('[재검수 A-6] 단원은 겹친 것을 빼고 6개까지만, 넘으면 그림도 쓰지 않는다', () => {
  const E = setup();
  const many = ['eshs-1-1', 'eshs-1-2', 'eshs-2-1', 'eshs-2-2', 'eshs-3-1', 'eshs-3-2', 'esys-1-1'].join(' ');
  assert.strictEqual(E.put([{ ...ITEMS()[0], unit: many }]).ok, false);
  assert.strictEqual(E.g.examImgSheet_().getDataRange().getValues().length, 1, '그림 줄도 안 생김');
  assert.strictEqual(E.put([{ ...ITEMS()[0], unit: Array(200).fill('eshs-2-1').join(' ') }]).ok, true, '겹친 것은 하나로');
  const v = E.g.examSheet_().getDataRange().getValues();
  assert.strictEqual(v[1][1], 'eshs-2-1');
});
t('[15차 A-1] 다시 넣는 도중 선생님이 시트에서 숨김을 바꿔도 덮어쓰지 않는다', () => {
  const E = setup(); E.put([ITEMS()[0]]);
  const sh = E.g.examSheet_(); const orig = sh.getRange.bind(sh); let hit = false;
  sh.getRange = function (r, c, nr, nc) {
    const rg = orig(r, c, nr, nc);
    if (!hit && typeof r === 'number' && r > 1 && c === 2 && nr === 1 && nc > 1) { const sv = rg.setValues.bind(rg); rg.setValues = (vs) => { hit = true; sh.put(r, 11, '숨김'); return sv(vs); }; }
    return rg;
  };
  assert.strictEqual(E.put([{ ...ITEMS()[0], topic: '새 주제' }]).ok, true);
  sh.getRange = orig;
  assert.ok(hit, '가로챔');
  const v = sh.getDataRange().getValues(), row = v.find((x) => x[0] === 'k2026-11-es1-07');
  assert.strictEqual(row[10], '숨김', '숨김 그대로'); assert.strictEqual(row[7], '새 주제', '나머지는 바뀜');
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' }).items.length, 0);
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false);
});
t('[15차 A-2] 숨김 칸의 수식 모양 글자는 다시 넣어도 다시 쓰지 않는다(수식이 되지 않음)', () => {
  const E = setup(); E.put([ITEMS()[0]]);
  const sh = E.g.examSheet_(); const r = sh.getDataRange().getValues().findIndex((x) => x[0] === 'k2026-11-es1-07');
  sh.rows[r][10] = '=1+1';                                   // 시트에 글자로 들어 있던 값
  const before = E.g.__ss.formulas.length;
  assert.strictEqual(E.put([ITEMS()[0]]).ok, true);
  assert.strictEqual(E.g.__ss.formulas.length, before);
  assert.strictEqual(sh.rows[r][10], '=1+1');
});
t('[16차 A-1] 다른 과목으로 다시 넣다가 중간에 멈춰도 새 과목 학생에게 옛 그림(캐시 포함)·해설을 주지 않는다', () => {
  const E = setup();
  E.put([{ ...ITEMS()[0], expl: '옛 지구과학 해설' }]);
  const t1 = E.login('20101', '차카타'), t3 = E.login('10301', '가나다');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, true, '옛 그림 캐시 생김');
  assert.strictEqual(E.post({ action: 'examImg', t: t3, id: 'k2026-11-es1-07' }).ok, false, '바꾸기 전 통합과학 학생은 거절');
  const sh = E.g.examSheet_(); const orig = sh.getRange.bind(sh);
  sh.getRange = function (r, c, nr, nc) { const rg = orig(r, c, nr, nc); if (c === 12 && nc > 1) rg.setValues = () => { throw new Error('쓰기 실패'); }; return rg; };
  const res = E.put([{ ...ITEMS()[0], unit: 'is2-1-1', expl: '새 해설' }]);
  sh.getRange = orig;
  assert.strictEqual(res.ok, false); assert.deepStrictEqual(res.failed, ['k2026-11-es1-07']);
  for (const tk of [t1, t3]) {
    assert.strictEqual(E.post({ action: 'examImg', t: tk, id: 'k2026-11-es1-07' }).ok, false, '그림 안 줌');
    assert.strictEqual(E.post({ action: 'examAns', t: tk, id: 'k2026-11-es1-07' }).ok, false, '정답·해설 안 줌');
  }
  assert.strictEqual(E.post({ action: 'examList', t: t3, unit: 'is2-1-1' }).items.length, 0, '목록에도 없음');
  assert.strictEqual(E.put([{ ...ITEMS()[0], unit: 'is2-1-1', expl: '새 해설' }]).ok, true, '다시 넣으면 됨');
  assert.strictEqual(E.post({ action: 'examAns', t: t3, id: 'k2026-11-es1-07' }).expl, '새 해설');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false, '옛 과목 학생은 이제 거절');
});
t('[16차 A-2] 넣는 도중 줄이 없어지면 성공으로 세지 않고 못 쓴 문항으로 알린다', () => {
  const E = setup(); E.put([ITEMS()[0], ITEMS()[2]]);
  const sh = E.g.examSheet_(); const orig = sh.getRange.bind(sh); let hit = false;
  sh.getRange = function (r, c, nr, nc) {
    const rg = orig(r, c, nr, nc);
    if (!hit && c === 2 && nc === 9) { const sv = rg.setValues.bind(rg); rg.setValues = (vs) => { sv(vs); hit = true; sh.deleteRow(r); return rg; }; }
    return rg;
  };
  const res = E.put([ITEMS()[0]]);
  sh.getRange = orig;
  assert.ok(hit); assert.strictEqual(res.ok, false); assert.strictEqual(res.put, 0); assert.deepStrictEqual(res.failed, ['k2026-11-es1-07']);
  const t3 = E.login('10301', '가나다');
  assert.strictEqual(E.post({ action: 'examList', t: t3, unit: 'is2-1-1' }).items.length, 1, '다른 문항은 그대로');
});
t('[17차 A-1] 확인 직후 줄이 밀려 아래 문항 줄에 덮어써도, 봉인이 안 맞아 어느 학생에게도 그 줄의 정답·해설을 주지 않는다', () => {
  const E = setup();
  E.put([ITEMS()[0], { ...ITEMS()[2], expl: '통합과학 해설' }]);
  const sh = E.g.examSheet_(); const orig = sh.getRange.bind(sh); let hit = false;
  sh.getRange = function (r, c, nr, nc) {
    const rg = orig(r, c, nr, nc);
    if (!hit && c === 2 && nc === 9) { const sv = rg.setValues.bind(rg); rg.setValues = (vs) => { hit = true; sh.deleteRow(r); return sv(vs); }; }   // 쓰기 직전에 줄 삭제
    if (hit && c === 12 && nc > 1) rg.setValues = () => { throw new Error('쓰기 실패'); };
    return rg;
  };
  const res = E.put([ITEMS()[0]]);
  sh.getRange = orig;
  assert.ok(hit); assert.strictEqual(res.ok, false);
  const t1 = E.login('20101', '차카타'), t3 = E.login('10301', '가나다');
  for (const tk of [t1, t3]) for (const id of ['k2026-11-es1-07', 'g2025-09-is-12']) {
    const r = E.post({ action: 'examAns', t: tk, id });
    assert.ok(!r.ok || !/통합과학 해설/.test(r.expl || ''), '섞인 줄의 해설을 주지 않음 ' + id);
  }
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false);
});
t('[17차 A-2] 그림 줄이 넣은 직후 없어지면 성공으로 세지 않고 학생에게 정답도 주지 않는다', () => {
  const E = setup();
  const ish = E.g.examImgSheet_(); const oa = ish.appendRow.bind(ish);
  ish.appendRow = (v) => { oa(v); ish.deleteRow(ish.getLastRow()); return ish; };
  const res = E.put([ITEMS()[0]]);
  ish.appendRow = oa;
  assert.strictEqual(res.ok, false); assert.strictEqual(res.put, 0);
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false);
});
t('[17차 A-3] 판을 적은 뒤 확인에서 실패하면 판을 되돌려 학생에게 주지 않는다', () => {
  const E = setup();
  const sh = E.g.examSheet_(); const orig = sh.getRange.bind(sh); let sealed = false, thrown = false;
  sh.getRange = function (r, c, nr, nc) {
    const rg = orig(r, c, nr, nc);
    if (c === 13 && (nc || 1) === 1) { const sv = rg.setValue.bind(rg); rg.setValue = (v) => { if (String(v).includes(':')) sealed = true; return sv(v); }; }
    if (sealed && !thrown && c === 1 && nc > 10) { thrown = true; rg.getValues = () => { throw new Error('읽기 실패'); }; }
    return rg;
  };
  const res = E.put([ITEMS()[0]]);
  sh.getRange = orig;
  assert.ok(thrown); assert.strictEqual(res.ok, false);
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false);
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false);
});
t('[17차 A-4] 숨김 칸에 공백·탭만 있어도 숨김으로 본다', () => {
  for (const val of [' ', '\t']) {
    const E = setup(); E.put([ITEMS()[0]]);
    const sh = E.g.examSheet_(); const r = sh.getDataRange().getValues().findIndex((x) => x[0] === 'k2026-11-es1-07');
    sh.rows[r][10] = val;
    const t1 = E.login('20101', '차카타');
    assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false, JSON.stringify(val));
  }
});
t('봉인: 시트에서 글 칸을 손으로 고치면 다시 넣을 때까지 학생에게 주지 않는다(선생님 열쇠로는 보임)', () => {
  const E = setup(); E.put([ITEMS()[0]]);
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, true);
  const sh = E.g.examSheet_(); const r = sh.getDataRange().getValues().findIndex((x) => x[0] === 'k2026-11-es1-07');
  sh.rows[r][1] = 'is2-1-1';
  assert.strictEqual(E.post({ action: 'examAns', t: E.login('10301', '가나다'), id: 'k2026-11-es1-07' }).ok, false);
  assert.strictEqual(E.post({ action: 'examAns', key: E.tk, id: 'k2026-11-es1-07' }).ok, true);
});
t('[18차 A-1] 숨긴 문항을 다시 넣는 중 줄이 밀리고 나머지 쓰기가 다 되어도, 아래 문항의 숨김·판을 물려받아 공개되지 않는다', () => {
  const E = setup();
  E.put([ITEMS()[0], { ...ITEMS()[2], expl: '아래 문항 해설' }]);
  const sh = E.g.examSheet_(); const v0 = sh.getDataRange().getValues();
  sh.rows[v0.findIndex((x) => x[0] === 'k2026-11-es1-07')][10] = '숨김';             // 위 문항 숨김, 아래 문항 공개
  const orig = sh.getRange.bind(sh); let hit = false;
  sh.getRange = function (r, c, nr, nc) {
    const rg = orig(r, c, nr, nc);
    if (!hit && c === 2 && nc === 9) { const sv = rg.setValues.bind(rg); rg.setValues = (vs) => { hit = true; sh.deleteRow(r); return sv(vs); }; }
    return rg;
  };
  const res = E.put([{ ...ITEMS()[0], unit: 'is2-1-1' }]);
  sh.getRange = orig;
  assert.ok(hit); assert.strictEqual(res.ok, false); assert.strictEqual(res.put, 0);
  const t1 = E.login('20101', '차카타'), t3 = E.login('10301', '가나다');
  for (const tk of [t1, t3]) for (const id of ['k2026-11-es1-07', 'g2025-09-is-12']) {
    assert.strictEqual(E.post({ action: 'examImg', t: tk, id }).ok, false, '그림 ' + id);
    assert.strictEqual(E.post({ action: 'examAns', t: tk, id }).ok, false, '정답 ' + id);
  }
});
t('[18차 A-2] 판을 적은 직후 flush 가 실패해도 판을 되돌려 학생에게 주지 않는다', () => {
  const E = setup();
  const SA = E.g.SpreadsheetApp; const of = SA.flush; let sealed = false, thrown = false;
  const sh = E.g.examSheet_(); const orig = sh.getRange.bind(sh);
  sh.getRange = function (r, c, nr, nc) {
    const rg = orig(r, c, nr, nc);
    if (c === 13 && (nc || 1) === 1) { const sv = rg.setValue.bind(rg); rg.setValue = (x) => { if (String(x).includes(':')) sealed = true; return sv(x); }; }
    return rg;
  };
  SA.flush = () => { if (sealed && !thrown) { thrown = true; throw new Error('flush 실패'); } };
  const res = E.put([ITEMS()[0]]);
  sh.getRange = orig; if (of) SA.flush = of; else delete SA.flush;
  assert.ok(thrown); assert.strictEqual(res.ok, false); assert.deepStrictEqual(res.unsure, []);
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false);
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false);
});
t('[19차 A-1] 지우는 도중 앞 줄이 지워져 번호가 밀려도 다른 문항을 지우지 않고, 지울 문항은 학생에게 더 나가지 않는다', () => {
  const E = setup();
  E.put([ITEMS()[2], ITEMS()[0], { ...ITEMS()[1], unit: 'eshs-2-1' }]);              // A(통합)·B(지구 07)·C(지구 03)
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, true, 'B 그림 캐시');
  const sh = E.g.examSheet_(); const od = sh.deleteRow.bind(sh); let hit = false;
  const orig = sh.getRange.bind(sh);
  sh.getRange = function (r, c, nr, nc) {   // B 줄을 찾은(examRow_) 직후 앞(A) 줄이 지워짐
    const rg = orig(r, c, nr, nc);
    if (!hit && c === 1 && (nr || 1) === 1 && (nc || 1) === 1) { const gv = rg.getValues.bind(rg); rg.getValues = () => { const v = gv(); if (v[0][0] === 'k2026-11-es1-07') { hit = true; od(2); } return v; }; }
    return rg;
  };
  const res = E.post({ action: 'examDel', key: E.tk, admin: E.ak, ids: ['k2026-11-es1-07'] });
  sh.getRange = orig;
  assert.ok(hit);
  const ids = sh.getDataRange().getValues().map((x) => x[0]);
  assert.ok(ids.includes('k2026-11-es1-03'), 'C 는 남음');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false, 'B 그림 안 나감');
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false, 'B 정답 안 나감');
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-03' }).ok, true, 'C 는 그대로 나감');
  assert.ok(res.ok === true || (res.unsure || []).includes('k2026-11-es1-07'));
});
t('[20차 A-1] 다시 넣을 때 첫 판 비우기부터 실패하면 예전 문항이 계속 보일 수 있다고 확인 필요로 알린다', () => {
  const E = setup(); E.put([ITEMS()[2]]);
  const sh = E.g.examSheet_(); const orig = sh.getRange.bind(sh); let hit = false;
  sh.getRange = function (r, c, nr, nc) { const rg = orig(r, c, nr, nc); if (!hit && c === 13 && (nc || 1) === 1) rg.setValue = () => { hit = true; throw new Error('쓰기 실패'); }; return rg; };
  const res = E.put([{ ...ITEMS()[2], unit: 'eshs-2-1' }]);
  sh.getRange = orig;
  assert.ok(hit); assert.strictEqual(res.ok, false); assert.deepStrictEqual(res.unsure, ['g2025-09-is-12']); assert.ok(/계속 보일 수 있음/.test(res.error));
});
t('[20차 A-2] 지운 수는 실제로 있던 문항만, 같은 id 는 한 번만 센다', () => {
  const E = setup(); E.put([ITEMS()[0]]);
  const r = E.post({ action: 'examDel', key: E.tk, admin: E.ak, ids: ['k2026-11-es1-07', 'k2026-11-es1-07', 'k2099-11-es1-01'] });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.deleted, 1); assert.deepStrictEqual(r.missing, ['k2099-11-es1-01']);
});
t('[21차 A-1] id 가 constructor 같은 이름이어도 지우기가 제대로 된다', () => {
  const E = setup();
  assert.strictEqual(E.put([{ ...ITEMS()[0], id: 'constructor' }]).ok, true);
  const r = E.post({ action: 'examDel', key: E.tk, admin: E.ak, ids: ['constructor'] });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.deleted, 1);
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'constructor' }).ok, false);
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'constructor' }).ok, false);
});
t('[21차 A-2] 한 요청에 같은 id 가 두 번 있으면 아무것도 쓰지 않고 거절한다', () => {
  const E = setup();
  const before = JSON.stringify([E.g.examSheet_().rows, E.g.examImgSheet_().rows]);
  const r = E.put([ITEMS()[0], { ...ITEMS()[0], unit: 'is2-1-1' }]);
  assert.strictEqual(r.ok, false); assert.ok(r.bad.some((x) => /두 번/.test(x)));
  assert.strictEqual(JSON.stringify([E.g.examSheet_().rows, E.g.examImgSheet_().rows]), before, '시트 그대로');
});
t('[22차 A-1] WebP 가 아닌 파일 내용은 그림으로 받지 않는다', () => {
  const E = setup();
  for (const d of [Buffer.from('비공개 문서 내용입니다').toString('base64'), Buffer.alloc(3000, 7).toString('base64')]) {
    const r = E.put([{ ...ITEMS()[0], data: d }]);
    assert.strictEqual(r.ok, false); assert.ok(r.bad.some((x) => /WebP/.test(x)));
  }
  assert.strictEqual(E.g.examImgSheet_().getDataRange().getValues().length, 1, '그림 줄 안 생김');
});
t('[23차 A-1] RIFF 가 아니거나, 첫 조각이 없거나, 길이가 안 맞는 것은 WebP 로 받지 않는다', () => {
  const E = setup();
  const bad = [
    Buffer.concat([Buffer.from('RIFD0000WEBP'), Buffer.alloc(40, 7)]),
    (() => { const b = Buffer.from('RIFF0000WEBP'); b.writeUInt32LE(4, 4); return b; })(),
    (() => { const b = WEBP(200); b.write('ABCD', 12, 'latin1'); return b; })(),
    (() => { const b = WEBP(200); b.writeUInt32LE(999, 4); return b; })(),
  ];
  for (const b of bad) { const r = E.put([{ ...ITEMS()[0], data: b.toString('base64') }]); assert.strictEqual(r.ok, false, b.slice(0, 16).toString('latin1')); }
  assert.strictEqual(E.put([{ ...ITEMS()[0], data: WEBP(201).toString('base64') }]).ok, true, '길이 맞는 WebP 는 받음(덧붙임 = 포함)');
});
t('[24차 A-1] 명단에서 수업 반이 바뀌면(캐시가 남아 있어도) 같은 토큰으로 목록·그림·정답을 바로 못 받는다', () => {
  const E = setup(); E.put([ITEMS()[0]]);
  const t1 = E.login('20101', '차카타');
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' }).items.length, 1);
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, true);
  const rs = E.g.rosterSheet_(); const r = rs.getDataRange().getValues().findIndex((x) => String(x[0]) === '20101');
  rs.rows[r][4] = '2-과학사B';                                        // 지구과학 수업에서 빠짐
  assert.strictEqual(E.post({ action: 'examList', t: t1, unit: 'eshs-2-1' }).ok, false);
  assert.strictEqual(E.post({ action: 'examImg', t: t1, id: 'k2026-11-es1-07' }).ok, false);
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false);
  rs.deleteRow(r + 1);                                                // 명단에서 빠짐
  assert.strictEqual(E.post({ action: 'examAns', t: t1, id: 'k2026-11-es1-07' }).ok, false);
});
t('[24차 A-2] base64 끝의 = 가 잘못 붙은 것은 받지 않는다', () => {
  const E = setup();
  const b = WEBP(31); const s = b.toString('base64');
  assert.strictEqual(E.put([{ ...ITEMS()[0], data: s }]).ok, true, '바른 것은 받음');
  const s30 = WEBP(40).slice(0, 30); s30.writeUInt32LE(23, 4);
  for (const d of [s30.toString('base64') + '=', s30.toString('base64').replace(/=*$/, '') + '===', s + '=', 'UklGR' + '='.repeat(3)]) {
    assert.strictEqual(E.put([{ ...ITEMS()[0], data: d }]).ok, false, d.slice(-6));
  }
});
console.log('교사 통행증(교사 기기는 계속 교사로)');
t('교사 열쇠로 통행증을 받고, 통행증으로 숨긴 문항까지 목록·그림·정답을 본다', () => {
  const E = setup(); E.put(ITEMS());
  const sh = E.g.examSheet_(); const v = sh.getDataRange().getValues();
  sh.getRange(v.findIndex((x) => x[0] === 'k2026-11-es1-07') + 1, 11).setValue('수업 뒤');
  assert.strictEqual(E.post({ action: 'examPass' }).ok, false, '열쇠 없음');
  assert.strictEqual(E.post({ action: 'examPass', key: '틀린열쇠' }).ok, false, '틀린 열쇠');
  const r = E.post({ action: 'examPass', key: E.tk });
  assert.strictEqual(r.ok, true); assert.ok(/^xp1\.[A-Za-z0-9_-]{20,64}$/.test(r.pass), r.pass);
  assert.ok(!r.pass.includes(E.tk), '통행증에 교사 열쇠가 그대로 들어 있지 않음');
  assert.strictEqual(E.post({ action: 'examPass', key: E.tk }).pass, r.pass, '같은 열쇠면 같은 통행증(여러 기기)');
  const l = E.post({ action: 'examList', pass: r.pass, unit: 'eshs-2-1' });
  assert.strictEqual(l.ok, true); assert.strictEqual(l.mark, '선생님'); assert.strictEqual(l.items.length, 1); assert.strictEqual(l.items[0].hidden, true);
  assert.strictEqual(E.post({ action: 'examList', pass: r.pass, unit: 'is2-1-1' }).items.length, 1, '다른 과목도 다 보임');
  assert.strictEqual(E.post({ action: 'examImg', pass: r.pass, id: 'k2026-11-es1-07' }).ok, true);
  assert.strictEqual(E.post({ action: 'examAns', pass: r.pass, id: 'k2026-11-es1-07' }).ans, '3');
});
t('통행증은 기출 보기에만 — 넣기·지우기·명단·반 관리에는 안 통하고, 모양이 틀리거나 다르면 거절', () => {
  const E = setup(); E.put(ITEMS());
  const p = E.post({ action: 'examPass', key: E.tk }).pass;
  assert.strictEqual(E.post({ action: 'examPut', pass: p, admin: E.ak, items: ITEMS() }).ok, false);
  assert.strictEqual(E.post({ action: 'examPut', key: p, admin: E.ak, items: ITEMS() }).ok, false);
  assert.strictEqual(E.post({ action: 'examDel', pass: p, admin: E.ak, ids: ['k2026-11-es1-07'] }).ok, false);
  assert.strictEqual(E.post({ action: 'accRoster', key: p }).ok, false, '통행증을 교사 열쇠 자리에 넣어도 명단 안 나옴');
  assert.strictEqual(E.post({ action: 'accRoster', pass: p }).ok, false);
  assert.strictEqual(E.post({ action: 'examPass', key: p }).ok, false, '통행증으로 통행증을 못 받음');
  for (const bad of [p + 'x', p.slice(0, -1) + (p.slice(-1) === 'A' ? 'B' : 'A'), 'xp1.' + 'A'.repeat(43), p.toUpperCase(), ' ' + p, 12345, null, [p], { p }]) {
    const j = E.post({ action: 'examList', pass: bad, unit: 'eshs-2-1' });
    assert.strictEqual(j.ok, false, String(bad)); assert.strictEqual(j.need, 'login');
  }
});
t('시트 설정 B1(교사 열쇠)을 바꾸면 모든 통행증이 끝난다', () => {
  const E = setup(); E.put(ITEMS());
  const p = E.post({ action: 'examPass', key: E.tk }).pass;
  E.g.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('설정').getRange('B1').setValue('sth-새열쇠1234');
  const j = E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' });
  assert.strictEqual(j.ok, false); assert.strictEqual(j.need, 'login');
  const p2 = E.post({ action: 'examPass', key: 'sth-새열쇠1234' }).pass;
  assert.notStrictEqual(p2, p); assert.strictEqual(E.post({ action: 'examList', pass: p2, unit: 'eshs-2-1' }).ok, true);
});
t('[51차 A-1] 열쇠 확인과 통행증 만들기는 같은 B1 값으로 — 그 사이 B1 이 바뀌어도 옛 열쇠로 새 통행증을 못 받는다', () => {
  const E = setup(); E.put(ITEMS());
  E.g.accSecret_();                                                    // 비밀값은 미리 캐시(그 안의 B1 읽기를 빼고 센다)
  const sh = E.g.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('설정');
  const orig = E.g.teacherKey_, NEW = 'sth-바뀐열쇠9876'; let n = 0;
  E.g.teacherKey_ = function () { n++; const v = orig(); if (n === 1) sh.getRange('B1').setValue(NEW); return v; };   // 첫 읽기 직후 B1 이 바뀜
  const r = E.g.examPass_({ action: 'examPass', key: E.tk });
  E.g.teacherKey_ = orig;
  assert.strictEqual(n, 1, 'B1 은 한 번만 읽는다');
  assert.strictEqual(r.ok, true); assert.strictEqual(r.pass, E.g.examPassFor_(E.tk), '확인한 그 열쇠(옛 B1)로 만든 통행증');
  assert.notStrictEqual(r.pass, E.g.examPassFor_(NEW), '새 B1 통행증이 아님');
  assert.strictEqual(E.post({ action: 'examList', pass: r.pass, unit: 'eshs-2-1' }).ok, false, '옛 열쇠로 받은 통행증은 새 B1 에서 안 통함');
  assert.strictEqual(E.post({ action: 'examPass', key: E.tk }).ok, false, '이제 옛 열쇠는 거절');
});
t('[51차 A-2] 통행증 받기는 잠금 안에서 확인·세고, 잠금을 못 얻으면 세지도 주지도 않는다', () => {
  const E = setup(); const ev = [];
  const realGet = E.g.LockService.getScriptLock;
  E.g.LockService.getScriptLock = () => ({ tryLock: () => { ev.push('lock'); return true; }, releaseLock: () => { ev.push('unlock'); } });
  const realFS = E.g.examFailSheet_;
  E.g.examFailSheet_ = () => { const sh = realFS(); return { getRange: (...a) => { const r = sh.getRange(...a); return { getValues: () => r.getValues(), setNumberFormat: (x) => r.setNumberFormat ? r.setNumberFormat(x) : r, setValues: (v) => { if (a[1] === 1) ev.push('count'); return r.setValues(v); } }; } }; };
  assert.strictEqual(E.g.examPass_({ key: '틀림' }).ok, false);
  assert.deepStrictEqual(ev, ['lock', 'count', 'unlock'], '세기는 잠금 안');
  ev.length = 0; assert.strictEqual(E.g.examPass_({ key: E.tk }).ok, true); assert.deepStrictEqual(ev, ['lock', 'unlock']);
  E.g.LockService.getScriptLock = () => ({ tryLock: () => false, releaseLock: () => { ev.push('unlock!'); } });
  ev.length = 0; const j = E.g.examPass_({ key: E.tk }); assert.strictEqual(j.ok, false); assert.ok(!j.pass); assert.deepStrictEqual(ev, [], '잠금 못 얻으면 아무것도 안 함');
  E.g.LockService.getScriptLock = realGet; E.g.examFailSheet_ = realFS;
  assert.strictEqual(E.post({ action: 'examPass', key: ['x'] }).ok, false, '글자가 아닌 열쇠는 거절');
  assert.strictEqual(E.post({ action: 'examPass', key: [E.tk] }).ok, false, '배열에 넣은 맞는 열쇠도 거절');
});
t('틀린 열쇠를 자꾸 넣으면 통행증 받기를 잠시 막는다(맞는 열쇠도) — 캐시가 비어도 막힘은 시트에 남는다', () => {
  const E = setup();
  for (let i = 0; i < 29; i++) assert.strictEqual(E.post({ action: 'examPass', key: '틀림' + i }).ok, false);
  assert.strictEqual(E.post({ action: 'examPass', key: E.tk }).ok, true, '29번까지는 맞는 열쇠 통과');
  assert.strictEqual(E.post({ action: 'examPass', key: '틀림30' }).ok, false);
  const j = E.post({ action: 'examPass', key: E.tk });
  assert.strictEqual(j.ok, false); assert.ok(!j.pass);
  const c = E.g.CacheService.getScriptCache(); assert.strictEqual(c.get('expassFail'), null, '실패 기록은 캐시에 두지 않음');
  E.g.CacheService.getScriptCache = () => ({ get: () => null, put: () => {}, remove: () => {} });   // 캐시가 통째로 사라진 것처럼
  assert.strictEqual(E.g.examPass_({ key: E.tk }).ok, false, '캐시가 비어도 막힘 유지');
  E.g.CacheService.getScriptCache = () => c;
  const sh = E.g.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('기출열쇠기록');
  sh.getRange(2, 2).setValue(String(Date.now() - 1));                       // 10분 지남
  const fl = JSON.parse(sh.getRange(2, 1).getValue()).map((x) => x - 601e3); sh.getRange(2, 1).setValue(JSON.stringify(fl));
  assert.strictEqual(E.post({ action: 'examPass', key: E.tk }).ok, true, '10분 뒤 다시 됨');
  assert.strictEqual(E.post({ action: 'examPass', key: '틀림31' }).ok, false);
  assert.strictEqual(E.post({ action: 'examPass', key: E.tk }).ok, true, '10분 지난 실패는 세지 않음');
});
t('[59차 A-1] B1 을 바꿨다가 옛 값으로 되돌려도 옛 통행증은 살아나지 않는다', () => {
  const E = setup(); E.put(ITEMS());
  const B1 = (v) => E.g.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('설정').getRange('B1').setValue(v);
  const p = E.post({ action: 'examPass', key: E.tk }).pass;
  assert.strictEqual(E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' }).ok, true);
  B1('sth-잠깐바꿈1234');
  assert.strictEqual(E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' }).ok, false);
  B1(E.tk);
  assert.strictEqual(E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' }).ok, false, '되돌려도 거절');
  const p2 = E.post({ action: 'examPass', key: E.tk }).pass;
  assert.notStrictEqual(p2, p); assert.strictEqual(E.post({ action: 'examList', pass: p2, unit: 'eshs-2-1' }).ok, true, '열쇠를 다시 넣으면 됨');
});
t('[59차] 통행증 번호 칸(C2)을 지우면 모든 통행증이 끝나고, 번호 칸은 수식이 되지 않는다', () => {
  const E = setup(); E.put(ITEMS());
  const p = E.post({ action: 'examPass', key: E.tk }).pass;
  const sh = E.g.SpreadsheetApp.getActiveSpreadsheet().getSheetByName('기출열쇠기록');
  const v = sh.getRange(2, 3, 1, 2).getValues()[0];
  assert.ok(/^s[0-9a-f]{32}$/.test(v[0])); assert.ok(/^h/.test(v[1]), '확인값은 글자로 시작(= + - @ 아님)');
  sh.getRange(2, 3).setValue('');
  assert.strictEqual(E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' }).ok, false);
});
t('[60차 A-1] 시트에서 B1 을 바꿨다 되돌리면(그 사이 요청 없이) 옛 통행증은 거절 — onEdit 가 폐기', () => {
  const E = setup(); E.put(ITEMS());
  const ss = E.g.SpreadsheetApp.getActiveSpreadsheet(), conf = ss.getSheetByName('설정');
  const edit = (row, col, v, sheet) => { const sh = sheet || conf; sh.getRange(row, col).setValue(v);
    E.g.onEdit({ range: { getSheet: () => sh, getRow: () => row, getLastRow: () => row, getColumn: () => col, getLastColumn: () => col } }); };
  const p = E.post({ action: 'examPass', key: E.tk }).pass;
  assert.strictEqual(E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' }).ok, true);
  edit(1, 2, 'sth-잠깐바꿈1234'); edit(1, 2, E.tk);                 // 바꾸고 되돌림, 그 사이 요청 없음
  assert.strictEqual(E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' }).ok, false, '되돌려도 거절');
  const p2 = E.post({ action: 'examPass', key: E.tk }).pass; assert.strictEqual(E.post({ action: 'examList', pass: p2, unit: 'eshs-2-1' }).ok, true);
  edit(5, 2, conf.getRange(5, 2).getValue());                         // 다른 칸 고침은 통행증에 영향 없음
  assert.strictEqual(E.post({ action: 'examList', pass: p2, unit: 'eshs-2-1' }).ok, true);
  edit(1, 2, ss.getSheetByName('명단').getRange(1, 2).getValue(), ss.getSheetByName('명단'));   // 다른 탭 B1 도 영향 없음
  assert.strictEqual(E.post({ action: 'examList', pass: p2, unit: 'eshs-2-1' }).ok, true);
  E.g.onEdit({}); E.g.onEdit(undefined);                             // 이상한 이벤트에도 멈추지 않음
});
t('[60차] 새 학기 열쇠 새로 만들기(ntNewKeys_)도 모든 통행증을 끝낸다', () => {
  const E = setup(); E.put(ITEMS());
  const p = E.post({ action: 'examPass', key: E.tk }).pass;
  const k = E.g.ntNewKeys_();
  assert.strictEqual(E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' }).ok, false);
  assert.strictEqual(E.post({ action: 'examList', pass: E.post({ action: 'examPass', key: k.key }).pass, unit: 'eshs-2-1' }).ok, true);
});
t('[61차] 시트 메뉴 \'교사 보기 끝내기\'는 B1 을 안 바꾸고 모든 통행증을 끝낸다', () => {
  const E = setup(); E.put(ITEMS());
  const p = E.post({ action: 'examPass', key: E.tk }).pass;
  E.g['기출교사보기끝내기']();
  assert.strictEqual(E.post({ action: 'examList', pass: p, unit: 'eshs-2-1' }).ok, false);
  const p2 = E.post({ action: 'examPass', key: E.tk }).pass; assert.notStrictEqual(p2, p);
  assert.strictEqual(E.post({ action: 'examList', pass: p2, unit: 'eshs-2-1' }).ok, true);
});
console.log(`\n${passed} 통과, ${failed} 실패`);
process.exit(failed ? 1 : 0);

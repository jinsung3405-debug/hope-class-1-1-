/**
 * 2026 무안희망중 해람제 1-1반 방명록: 구글시트 백엔드
 * 구글시트의 [확장 프로그램 > Apps Script]에 전체를 붙여넣고 웹 앱으로 배포하세요.
 * TOKEN에는 Vercel 환경변수 SHEET_TOKEN과 같은 값을 넣으세요. 실제 값은 깃허브에 올리지 마세요.
 */
const TOKEN = '여기에_SHEET_TOKEN과_같은_값';
const TAB = '방명록';
const PRIZES = [1, 11, 111];
const HEAD = ['순번', '선물', '학년-반', '번호', '이름', '방문 시각', '소감', '한마디', '서명(앱에서 보임)', 'id', 't', 'k'];

function doGet() {
  return out_({ ok: true, message: '방명록 서버가 작동 중입니다.' });
}

function doPost(e) {
  let q;
  try { q = JSON.parse(e.postData.contents); } catch (x) { return out_({ ok: false, error: 'bad request' }); }
  if (q.token !== TOKEN) return out_({ ok: false, error: 'token' });
  // 여러 기기가 동시에 눌러도 순번과 중복 확인이 어긋나지 않도록 한 번에 하나씩 처리
  const lock = LockService.getScriptLock();
  try { lock.waitLock(10000); } catch (x) { return out_({ ok: false, error: 'busy' }); }
  try {
    const sh = sheet_();
    if (q.op === 'cancel') cancel_(sh, String(q.id));
    else if (q.op === 'reset') reset_(sh);
    else if (q.op === 'sync') add_(sh, q.records || []);
    else return out_({ ok: false, error: 'op' });
    SpreadsheetApp.flush();
    const have = {};
    (q.have || []).forEach(k => { have[k] = 1; });
    // 기기가 이미 가진 기록은 서명과 글을 빼고 보내 통신량을 줄인다
    return out_({ ok: true, visits: read_(sh).map(v => have[v.id + ':' + v.k] ? { id: v.id, t: v.t, k: v.k, no: v.no } : v) });
  } catch (x) {
    return out_({ ok: false, error: String(x) });
  } finally {
    lock.releaseLock();
  }
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(TAB);
  if (!sh) {
    sh = ss.insertSheet(TAB);
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
    sh.hideColumns(9, 4);
    sh.setColumnWidth(6, 150);
    sh.setColumnWidth(8, 360);
  }
  return sh;
}

function read_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return [];
  return sh.getRange(2, 1, n, HEAD.length).getValues()
    .map((r, i) => ({ row: i + 2, no: Number(r[0]), c: String(r[2]), n: r[3] === '' ? null : Number(r[3]), name: String(r[4]),
      e: String(r[6]), m: String(r[7]), s: String(r[8]), id: String(r[9]), t: Number(r[10]), k: String(r[11]) }))
    .filter(v => v.id && v.t);
}

function add_(sh, records) {
  const cur = read_(sh), ids = {}, used = {};
  cur.forEach(v => { ids[v.id] = 1; used[v.no] = 1; });
  const text = (v, max) => { const s = String(v || '').slice(0, max); return s ? "'" + s : ''; }; // ' 를 붙여 수식이나 날짜로 바뀌지 않게 한다
  const rows = [];
  records.forEach(v => {
    const id = String(v.id);
    if (ids[id] || !/^\d-\d-(x?\d+)$/.test(id) || !(Number(v.t) > 0)) return; // 이미 다녀간 학생은 다시 기록하지 않는다
    let no = Number(v.no);
    if (!(Number.isInteger(no) && no > 0 && no < 2000) || used[no]) { no = 1; while (used[no]) no++; }
    ids[id] = 1; used[no] = 1;
    const sig = /^[0-9a-z.]{0,16000}$/.test(v.s || '') ? v.s : '';
    rows.push([no, PRIZES.indexOf(no) >= 0 ? '젤리' : '', text(v.c, 5), v.n == null ? '' : Number(v.n), text(v.name, 20),
      text(Utilities.formatDate(new Date(Number(v.t)), 'Asia/Seoul', 'yyyy-MM-dd HH:mm:ss'), 30),
      text(v.e, 20), text(v.m, 60), text(sig, 16000), text(id, 40), Number(v.t), text(v.k, 40)]);
  });
  if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, HEAD.length).setValues(rows);
}

function cancel_(sh, id) {
  const v = read_(sh).filter(x => x.id === id)[0];
  if (v) sh.deleteRow(v.row);
}

function reset_(sh) {
  const n = sh.getLastRow() - 1;
  if (n < 1) return;
  // 지우기 전에 같은 시트 파일 안에 백업 탭을 남긴다
  sh.copyTo(sh.getParent()).setName('백업 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'MM-dd HH.mm.ss'));
  sh.getRange(2, 1, n, HEAD.length).clearContent();
}

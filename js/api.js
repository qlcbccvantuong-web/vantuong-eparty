/* Lớp truyền thông: Chế độ Trình diễn (chạy lõi nghiệp vụ trong trình duyệt, dữ liệu minh họa) hoặc Chế độ Thực (gọi Google Apps Script). */
(function (g) {
  var CFG = g.EPARTY_CONFIG || {}, DEMO = !CFG.API_URL, KEY = 'ep_demo_v1', PW = 'Demo@2026';
  var TS = (function () { try { return (!CFG.API_URL) ? sessionStorage : localStorage; } catch (e) { return sessionStorage; } })();
  var token = null; try { token = TS.getItem('ep_tok'); } catch (e) {}
  var app = null, store = null;
  function saver() { return function () { try { localStorage.setItem(KEY, JSON.stringify(store.data)); } catch (e) { UI.toast('Bộ nhớ trình duyệt đầy, không lưu thêm được.', 'bad'); } }; }
  function initDemo() {
    if (app) return; var saved = null; try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    var save = saver(); store = EPartyCore.MemStore(saved || {}, save); app = EPartyCore.create(store);
    if (!saved || !saved.users || !saved.users.length) { EPartySeed.seed(EPartyCore, store, app, PW); demoStory(); }
  }
  function demoStory() { // vài dữ liệu minh họa để màn hình không trống
    var A = app.A, byU = function (n) { return store.all('users').filter(function (x) { return x.username === n; })[0]; }, vt = byU('vanthu'), tt = byU('thuongtruc'), cv = byU('chuyenvien'), td = app.today(), add = EPartyCore.addDays;
    try {
      var d = A.createDoc(vt, { so: '01', kyHieu: 'TB/ĐU', ngay: td, coQuan: 'Đảng ủy xã', trichYeu: '[Minh họa] Thông báo kết luận giao ban tuần', loai: 'THÔNG BÁO', groupIds: ['g_thon'], hanBaoCao: add(td, 5) });
      A.createTask(tt, { source: 'vanban', sourceRef: d.id, noiDung: '[Minh họa] Báo cáo kết quả triển khai kết luận giao ban', chuTri: 'u_cbt01', han: add(td, 5), sanPham: 'Báo cáo văn bản' });
      A.createTask(tt, { source: 'giaoban', noiDung: '[Minh họa] Rà soát danh sách đảng viên thuộc diện miễn sinh hoạt', chuTri: 'u_cbt02', ngayGiao: add(td, -10), han: add(td, -2) });
      var f = store.all('forms')[0]; A.createReportReq(cv, { formId: f.id, period: td.slice(0, 7), han: add(td, 7), groupIds: ['g_thon'] });
      A.addEvent(cv, { ngay: td, buoi: 'Sáng', gio: '07h30', noiDung: '[Minh họa] Hội nghị giao ban Thường trực', chuTri: 'Bí thư', diaDiem: 'Phòng họp số 1', thanhPhan: 'Thường trực Đảng ủy' });
    } catch (e) { console.warn('seed story', e); }
  }
  function call(fn, args) {
    if (DEMO) { return new Promise(function (res, rej) { setTimeout(function () { try { initDemo(); if (fn === 'login') { var r = app.call(null, 'login', args); token = r.token; try { TS.setItem('ep_tok', token); } catch (e) {} return res(r); } res(JSON.parse(JSON.stringify(app.call(token, fn, args || {})))); } catch (e) { rej(wrap(e)); } }, 0); }); }
    return cachedCall(fn, args);
  }
  var RC = { me: 1, listUnits: 1, listGroups: 1, dashboard: 1, directory: 1, sheetReport: 1 }, cache = {}; try { cache = JSON.parse(localStorage.getItem('ep_cache') || '{}'); } catch (e) { cache = {}; }
  function saveCache() { try { localStorage.setItem('ep_cache', JSON.stringify(cache)); } catch (e) {} }
  function clearCache() { cache = {}; try { localStorage.removeItem('ep_cache'); } catch (e) {} }
  function cachedCall(fn, args) {
    var ck = RC[fn] ? fn + '|' + JSON.stringify(args || {}) : null;
    if (ck && token && cache[ck] !== undefined) { net(fn, args).then(function (d) { if (JSON.stringify(d) !== JSON.stringify(cache[ck])) { cache[ck] = d; saveCache(); if (g.EP && g.EP.onFresh) g.EP.onFresh(fn); } }, function (e) { if (e && e.code === 'AUTH') { clearCache(); logout(); location.reload(); } }); return Promise.resolve(JSON.parse(JSON.stringify(cache[ck]))); }
    if (fn === 'login') clearCache();
    return net(fn, args).then(function (d) { if (ck) { cache[ck] = d; saveCache(); } else if (!/^(list|get|dir|sheet|dash|me|sync)/.test(fn)) clearCache(); return d; });
  }
  var inflight = {};
  function net(fn, args) {
    var ik = RC[fn] ? fn + '|' + JSON.stringify(args || {}) : null; if (ik && inflight[ik]) return inflight[ik];
    var pr = net0(fn, args); if (ik) { inflight[ik] = pr; var done = function () { delete inflight[ik]; }; pr.then(done, done); } return pr;
  }
  function net0(fn, args) {
    return fetch(CFG.API_URL, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: fn, args: args || {}, token: token }) })
      .then(function (r) { if (!r.ok) throw { userMessage: 'Máy chủ trả lỗi ' + r.status, code: 'NET' }; return r.json(); })
      .then(function (j) { if (!j.ok) throw { userMessage: j.error, code: j.code }; if (fn === 'login') { token = j.data.token; try { TS.setItem('ep_tok', token); } catch (e) {} } return j.data; }, function (e) { throw e.userMessage ? e : { userMessage: 'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.', code: 'NET' }; });
  }
  function wrap(e) { return { userMessage: e.userMessage || ('Lỗi: ' + e.message), code: e.code || 'ERR', dupId: e.dupId }; }
  function logout() { var t = token; token = null; clearCache(); try { TS.removeItem('ep_tok'); } catch (e) {} if (DEMO) { try { initDemo(); app.logout(t); } catch (e) {} } else call2('logout', t); }
  function call2(fn, t) { try { fetch(CFG.API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ fn: fn, args: {}, token: t }) }); } catch (e) {} }
  function resetDemo() { try { localStorage.removeItem(KEY); } catch (e) {} app = null; store = null; token = null; try { TS.removeItem('ep_tok'); } catch (e) {} }
  // ---- tệp đính kèm ----
  var IDB = null; function idb() { return IDB || (IDB = new Promise(function (res, rej) { var q = indexedDB.open('ep_files', 1); q.onupgradeneeded = function () { q.result.createObjectStore('f'); }; q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; })); }
  var MAX = 8 * 1024 * 1024, OK = /\.(pdf|docx?|xlsx?|txt|png|jpe?g|webp)$/i;
  function saveFile(file) {
    if (file.size > MAX) return Promise.reject({ userMessage: 'Tệp "' + file.name + '" lớn hơn 8 MB.' }); if (!OK.test(file.name)) return Promise.reject({ userMessage: 'Định dạng tệp không được hỗ trợ (chỉ PDF, Word, Excel, TXT, ảnh).' });
    if (DEMO) return idb().then(function (db) { return new Promise(function (res, rej) { var id = 'local:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); var tx = db.transaction('f', 'readwrite'); tx.objectStore('f').put(file, id); tx.oncomplete = function () { res({ name: file.name, ref: id, size: file.size }); }; tx.onerror = function () { rej({ userMessage: 'Không lưu được tệp.' }); }; }); });
    return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { call('uploadFile', { name: file.name, mime: file.type, b64: String(fr.result).split(',')[1] }).then(function (r) { res({ name: file.name, ref: r.ref, size: file.size }); }, rej); }; fr.onerror = function () { rej({ userMessage: 'Không đọc được tệp.' }); }; fr.readAsDataURL(file); });
  }
  function openFile(f) {
    if (DEMO) return idb().then(function (db) { return new Promise(function (res) { var q = db.transaction('f').objectStore('f').get(f.ref); q.onsuccess = function () { if (!q.result) return UI.toast('Tệp không còn trên thiết bị này.', 'bad'); var a = UI.h('a', { href: URL.createObjectURL(q.result), download: f.name, target: '_blank' }); document.body.appendChild(a); a.click(); a.remove(); res(); }; }); });
    return call('downloadFile', { ref: f.ref }).then(function (r) { var bin = atob(r.b64), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i); var a = UI.h('a', { href: URL.createObjectURL(new Blob([arr], { type: r.mime || 'application/octet-stream' })), download: f.name }); document.body.appendChild(a); a.click(); a.remove(); });
  }
  g.API = { call: call, logout: logout, DEMO: DEMO, saveFile: saveFile, openFile: openFile, hasToken: function () { return !!token; }, resetDemo: resetDemo, demoPw: PW, cfg: CFG };
})(window);

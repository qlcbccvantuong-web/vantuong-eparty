/* eParty v1.0: màn hình Bí thư chi bộ trên điện thoại, báo cáo nhanh, bản nháp tự lưu, nhắc việc, giọng nói,
   thư viện mẫu báo cáo, dự thảo báo cáo, truy xuất nguồn số liệu, chỉ số chất lượng, xác thực hai lớp, xuất Word/Excel thật. */
(function () {
  var h = UI.h, V = EP.V, S = EP.S;
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ====== Xuất Word (.docx) và Excel (.xlsx) thật, tạo ngay trên thiết bị ======
  function zipDl(name, mime, files) { return EP.Intake.loadScript('vendor/fflate/fflate.min.js').then(function () { var z = {}; Object.keys(files).forEach(function (k) { z[k] = fflate.strToU8(files[k]); }); var u8 = fflate.zipSync(z, { level: 6 }); var b = new Blob([u8], { type: mime }); var a = h('a', { href: URL.createObjectURL(b), download: name }); document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(a.href); }, 800); return u8; }); }
  var X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  EP.makeDocx = function (name, title, paras) {
    var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    function run(t, o) { return '<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>' + (o.b ? '<w:b/>' : '') + (o.i ? '<w:i/>' : '') + '<w:sz w:val="' + (o.sz || 28) + '"/></w:rPr><w:t xml:space="preserve">' + esc(t) + '</w:t></w:r>'; }
    var body = paras.map(function (p) { var t = typeof p === 'string' ? { t: p } : p; return '<w:p><w:pPr><w:spacing w:after="120" w:line="312" w:lineRule="auto"/>' + (t.h ? '<w:jc w:val="center"/>' : '<w:jc w:val="both"/>') + '</w:pPr>' + run(t.t, { b: t.h, i: t.i, sz: t.h ? 28 : 28 }) + '</w:p>'; }).join('');
    return zipDl(name, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', {
      '[Content_Types].xml': X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      '_rels/.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
      'word/document.xml': X + '<w:document ' + NS + '><w:body>' + body + '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>'
    });
  };
  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  EP.makeXlsx = function (name, sheet, rows) {
    var sd = rows.map(function (r, ri) { return '<row r="' + (ri + 1) + '">' + r.map(function (c, ci) { var ref = colName(ci) + (ri + 1); if (c === '' || c == null) return ''; if (typeof c === 'number' && isFinite(c)) return '<c r="' + ref + '"><v>' + c + '</v></c>'; return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + esc(c) + '</t></is></c>'; }).join('') + '</row>'; }).join('');
    return zipDl(name, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', {
      '[Content_Types].xml': X + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
      '_rels/.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      'xl/workbook.xml': X + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + esc(String(sheet).slice(0, 28).replace(/[\\\/\?\*\[\]:]/g, ' ')) + '" sheetId="1" r:id="rId1"/></sheets></workbook>',
      'xl/_rels/workbook.xml.rels': X + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
      'xl/worksheets/sheet1.xml': X + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + sd + '</sheetData></worksheet>'
    });
  };

  // ====== Giọng nói (Web Speech API – nếu trình duyệt hỗ trợ) ======
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  EP.micFor = function (ta) {
    if (!SR) return null; var on = false, rec = null, b = h('button', { type: 'button', class: 'btn sm mic', 'aria-label': 'Nhập bằng giọng nói' }, '🎤');
    b.addEventListener('click', function () {
      if (on) { rec.stop(); return; } rec = new SR(); rec.lang = 'vi-VN'; rec.interimResults = false; rec.continuous = false;
      rec.onresult = function (e) { var t = ''; for (var i = e.resultIndex; i < e.results.length; i++) t += e.results[i][0].transcript; ta.value = (ta.value ? ta.value.replace(/\s*$/, ' ') : '') + t.trim(); ta.dispatchEvent(new Event('input', { bubbles: true })); };
      rec.onend = function () { on = false; b.textContent = '🎤'; b.classList.remove('pri'); }; rec.onerror = function (e) { on = false; b.textContent = '🎤'; UI.toast(e.error === 'not-allowed' ? 'Chưa cho phép micro cho ứng dụng.' : 'Không nhận được giọng nói, thử lại hoặc gõ tay.', 'bad'); };
      try { rec.start(); on = true; b.textContent = '⏺ Đang nghe…'; b.classList.add('pri'); } catch (e) { UI.toast('Không bật được micro.', 'bad'); }
    }); return b;
  };

  // ====== Bản nháp tự lưu trên thiết bị ======
  function dkey(rid) { return 'ep_dr:' + (S.me ? S.me.user.id : '') + ':' + rid; }
  EP.draftHook = function (rid, f, inputs, collect, body, sub) {
    var saved = ls(dkey(rid)), serverTs = sub && sub.updatedAt ? Date.parse(String(sub.updatedAt).replace(' ', 'T')) : 0;
    if (saved && saved.ts > serverTs) { var n = 0; f.fields.forEach(function (c) { var v = saved.data[c.key], inp = inputs[c.key]; if (inp && v != null && v !== '' && c.type !== 'file' && inp.value !== String(v)) { inp.value = v; n++; } }); if (n) body.insertBefore(h('div', { class: 'card', style: 'background:#fff4e0' }, '↺ Đã khôi phục bản nháp chưa lưu trên máy này (' + n + ' mục) – lưu lúc ' + new Date(saved.ts).toLocaleString('vi-VN') + '.'), body.firstChild); }
    var tm; body.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(function () { ls(dkey(rid), { ts: Date.now(), data: collect() }); }, 400); });
    f.fields.forEach(function (c) { if (c.type === 'text' && inputs[c.key]) { var mb = EP.micFor(inputs[c.key]); if (mb) inputs[c.key].parentNode.appendChild(mb); } });
  };
  EP.clearDraft = function (rid) { ls(dkey(rid), null); };

  // ====== Nhắc việc ======
  EP.notifyState = function () { return !('Notification' in window) ? 'unsupported' : Notification.permission; };
  EP.enableNotify = function () { if (!('Notification' in window)) return UI.toast('Trình duyệt này chưa hỗ trợ thông báo. Trên iPhone: thêm ứng dụng vào Màn hình chính (iOS 16.4 trở lên) rồi bật lại.', 'bad'); Notification.requestPermission().then(function (p) { UI.toast(p === 'granted' ? 'Đã bật nhắc việc khi đang mở ứng dụng.' : 'Chưa được cấp quyền thông báo.', p === 'granted' ? 'ok' : 'bad'); }); };
  function remind(d) {
    if (EP.notifyState() !== 'granted') return; var td = d.date, sent = ls('ep_rm') || {}; if (sent.day !== td) sent = { day: td, ids: [] };
    var items = d.tasks.filter(function (t) { return t.overdue || t.dueSoon; }).map(function (t) { return { id: 't' + t.id, t: (t.overdue ? 'QUÁ HẠN: ' : 'Sắp đến hạn: ') + t.noiDung }; }).concat(d.reqs.filter(function (r) { return r.han <= EPartyCore.addDays(td, 3); }).map(function (r) { return { id: 'r' + r.id, t: 'Báo cáo hạn ' + UI.fmtDate(r.han) + ': ' + r.formName }; }));
    items.forEach(function (x) { if (sent.ids.indexOf(x.id) >= 0) return; sent.ids.push(x.id); try { var n = new Notification('eParty – nhắc việc', { body: x.t.slice(0, 120), tag: x.id }); n.onclick = function () { window.focus(); }; } catch (e) { } }); ls('ep_rm', sent);
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden && S.me && !EP.isStaff()) API.call('today').then(remind, function () { }); });

  // ====== Đo thời gian thao tác (để kiểm chứng mục tiêu "1–3 phút", không tuyên bố suông) ======
  EP.timing = { log: function (kind, secs, ref) { var l = ls('ep_tm') || []; l.push({ kind: kind, secs: secs, ref: ref, at: new Date().toISOString() }); ls('ep_tm', l.slice(-100)); }, all: function () { return ls('ep_tm') || []; } };

  // ====== Báo cáo nhanh (kế thừa số liệu, chỉ sửa phần thay đổi) ======
  EP.quickReport = function (reqId, done) {
    var t0 = Date.now();
    API.call('getSubmission', { reqId: reqId }).then(function (g) {
      var f = g.form, r = g.req, s = g.sub, data = s ? s.data : {}, ins = {}, tags = {}, body = h('div'), m, hard = [];
      body.appendChild(h('p', { class: 'hint' }, 'Số liệu nền và định kỳ được kế thừa từ kỳ trước; chỉ sửa chỗ có thay đổi. Mục phát sinh do bạn nhập; hệ thống không tự điền 0 thay bạn.'));
      f.fields.forEach(function (c) {
        if (c.type === 'formula') return;
        if (c.type === 'file') { hard.push(c); return; }
        var v = data[c.key], tag = '';
        if (v === undefined || v === '') { if (c.kind === 'nen' && g.baseline[c.key]) { v = g.baseline[c.key].value; tag = 'kế thừa (nền)'; } else if (c.kind === 'dinhky' && g.prev && g.prev.data[c.key] !== undefined && g.prev.data[c.key] !== '') { v = g.prev.data[c.key]; tag = 'kế thừa kỳ trước'; } else { v = ''; tag = c.kind === 'phatsinh' ? 'phát sinh – nhập mới' : 'nhập'; } } else tag = 'đã nhập';
        var inp;
        if (c.type === 'number') inp = h('input', { type: 'number', inputmode: 'decimal', step: 'any', value: v });
        else if (c.type === 'text') { inp = h('textarea', { style: 'min-height:54px' }); inp.value = v || ''; }
        else if (c.type === 'date') inp = h('input', { type: 'date', value: v || '' });
        else if (c.type === 'yesno') { inp = h('select', null, h('option', { value: '' }, '— chọn —'), h('option', { value: 'co' }, 'Có'), h('option', { value: 'khong' }, 'Không')); inp.value = v || ''; }
        else if (c.type === 'select') { inp = h('select', null, h('option', { value: '' }, '— chọn —'), (c.options || []).map(function (o) { return h('option', { value: o }, o); })); inp.value = v || ''; }
        else return;
        ins[c.key] = inp; tags[c.key] = tag; var mic = null;   // nút giọng nói do draftHook gắn
        body.appendChild(h('label', { class: 'f' }, h('span', null, c.label + (c.required ? ' *' : '')), h('span', { class: 'hint' }, ' · ' + tag), inp, mic));
      });
      var zero = h('button', { class: 'btn', on: { click: function () { var n = 0; f.fields.forEach(function (c) { if (c.kind === 'phatsinh' && c.type === 'number' && ins[c.key] && ins[c.key].value === '') { ins[c.key].value = 0; n++; } }); UI.toast(n ? 'Đã ghi 0 cho ' + n + ' mục phát sinh theo xác nhận của bạn.' : 'Không còn mục phát sinh để trống.'); } } }, 'Không có phát sinh trong kỳ (ghi 0 cho mục số liệu phát sinh)');
      if (f.fields.some(function (c) { return c.kind === 'phatsinh' && c.type === 'number'; })) body.insertBefore(zero, body.children[1]);
      var conf = h('input', { type: 'checkbox' }), msg = h('div', { class: 'err' });
      function collect() { var d = {}; Object.keys(ins).forEach(function (k) { d[k] = ins[k].value; }); if (s && s.data) hard.forEach(function (c) { if (s.data[c.key]) d[c.key] = s.data[c.key]; }); return d; }
      function full() { m.close(); V.openReq(reqId); }
      if (hard.length) body.appendChild(h('p', { class: 'hint' }, 'Biểu mẫu có mục đính kèm tệp (' + hard.map(function (c) { return c.label; }).join(', ') + '). Nếu bắt buộc, dùng biểu mẫu đầy đủ.'));
      body.appendChild(h('label', { style: 'display:flex;gap:8px;align-items:center;margin:12px 0' }, conf, 'Tôi xác nhận số liệu trên là chính xác tại thời điểm gửi.')); body.appendChild(msg);
      body.appendChild(h('div', { class: 'row' }, h('button', { class: 'btn', on: { click: function () { EP.run(API.call('saveDraft', { reqId: reqId, data: collect() }), function () { UI.toast('Đã lưu nháp', 'ok'); m.close(); done && done(); }); } } }, '💾 Lưu nháp'), h('button', { class: 'btn pri', on: { click: function () { msg.textContent = ''; API.call('submitReport', { reqId: reqId, data: collect(), confirm: conf.checked }).then(function () { var secs = Math.round((Date.now() - t0) / 1000); EP.timing.log('quick_report', secs, reqId); EP.clearDraft(reqId); m.close(); UI.toast('Đã gửi báo cáo sau ' + secs + ' giây', 'ok'); done && done(); }, function (e) { msg.textContent = e.userMessage; }); } } }, '📤 Gửi báo cáo'), h('button', { class: 'btn', on: { click: full } }, 'Biểu mẫu đầy đủ')));
      m = UI.modal(r.formName + ' – kỳ ' + r.period, body, { wide: true, sticky: true });
      EP.draftHook(reqId, f, ins, collect, body, s);
    }, EP.err);
  };

  // ====== Màn hình chính của Bí thư chi bộ / đơn vị cơ sở ======
  V.today = function (el) {
    return API.call('today').then(function (d) {
      el.innerHTML = ''; remind(d);
      var late = d.tasks.filter(function (t) { return t.overdue; }).length, soon = d.tasks.filter(function (t) { return t.dueSoon && !t.overdue; }).length;
      el.appendChild(h('div', { class: 'hero' }, h('h2', null, 'Xin chào, ' + S.me.user.name.split('(')[0].trim()), h('p', null, UI.fmtDate(d.date) + ' · ' + (late ? late + ' việc QUÁ HẠN · ' : '') + (soon ? soon + ' việc sắp đến hạn · ' : '') + (d.reqs.length ? d.reqs.length + ' báo cáo cần gửi' : 'Không có báo cáo chờ gửi'))));
      if (d.reqs.length) el.appendChild(h('div', { class: 'card', style: 'background:#fff4e0' }, h('b', null, '📝 Báo cáo cần gửi'), d.reqs.map(function (r) { return h('div', { class: 'ql', style: 'margin-top:8px' }, h('div', { style: 'flex:1;min-width:180px' }, h('b', null, r.formName), h('div', { class: 'hint' }, 'kỳ ' + r.period + ' · hạn ' + UI.fmtDate(r.han) + ' · ' + r.units[0].statusName)), h('button', { class: 'btn pri', on: { click: function () { EP.quickReport(r.id, function () { EP.go('today'); }); } } }, '⚡ Báo cáo nhanh')); })));
      var detail = h('div'), cur = null;
      var T = [
        ['📄', 'Văn bản mới', d.docs.length, d.docs.length ? 'hot' : '', d.docs, function (x) { return h('button', { class: 'item wait', on: { click: function () { V.openDoc(x.id); } } }, h('div', { class: 't' }, x.trichYeu), h('div', { class: 'm' }, [x.loai, x.so && 'Số ' + x.so + '/' + x.kyHieu, UI.fmtDate(x.ngay)].filter(Boolean).join(' · '))); }, 'docs'],
        ['✅', 'Việc cần làm', d.tasks.length, late ? 'red' : d.tasks.length ? 'hot' : '', d.tasks, function (t) { return h('button', { class: 'item ' + (t.overdue ? 'late' : t.dueSoon ? 'soon' : ''), on: { click: function () { V.openTask(t.id); } } }, h('div', { class: 't' }, t.noiDung), h('div', { class: 'm' }, t.ma + ' · ' + t.statusName + ' · hạn ' + UI.fmtDate(t.han) + (t.overdue ? ' · QUÁ HẠN' : t.dueSoon ? ' · còn ' + t.daysLeft + ' ngày' : ''))); }, 'tasks'],
        ['📝', 'Báo cáo', d.reqs.length, d.reqs.length ? 'hot' : '', d.reqs, function (r) { return h('button', { class: 'item soon', on: { click: function () { V.openReq(r.id); } } }, h('div', { class: 't' }, r.formName + ' – kỳ ' + r.period), h('div', { class: 'm' }, 'Hạn ' + UI.fmtDate(r.han) + ' · ' + r.units[0].statusName)); }, 'reports'],
        ['📅', 'Lịch họp', d.events.length, '', d.events, function (e) { return h('div', { class: 'item', style: 'cursor:default' }, h('div', { class: 't' }, UI.fmtDate(e.ngay) + (e.gio ? ' ' + e.gio : '') + ' – ' + e.noiDung), h('div', { class: 'm' }, e.diaDiem || '')); }, 'calendar'],
        ['💬', 'Kiến nghị', d.petitions.length, '', d.petitions, function (p) { return h('button', { class: 'item', on: { click: function () { EP.go('petitions'); } } }, h('div', { class: 't' }, p.tieuDe), h('div', { class: 'm' }, p.statusName + ' – chờ bạn xác nhận')); }, 'petitions']
      ];
      var grid = h('div', { class: 'tiles' }); el.appendChild(grid); el.appendChild(detail);
      function show(i) { cur = i; var t = T[i]; Array.prototype.forEach.call(grid.children, function (b, k) { b.style.outline = k === i ? '3px solid #1b4f9c' : ''; }); detail.innerHTML = ''; detail.appendChild(h('div', { class: 'card' }, h('div', { class: 'row' }, h('h3', { class: 'sp' }, t[1] + (t[2] ? ' (' + t[2] + ')' : '')), h('button', { class: 'btn sm', on: { click: function () { EP.go(t[6]); } } }, 'Xem tất cả')), t[4].length ? t[4].map(t[5]) : h('p', { class: 'hint' }, i === 4 ? 'Chưa có kiến nghị chờ bạn xác nhận. Bấm nút bên dưới để gửi kiến nghị mới.' : 'Không có.'), i === 4 ? h('button', { class: 'btn pri', on: { click: function () { V.newPetition(); } } }, '＋ Gửi kiến nghị, phản ánh') : null)); }
      T.forEach(function (t, i) { grid.appendChild(h('button', { class: 'tile ' + t[3] + (i === 4 ? ' wide' : ''), on: { click: function () { show(i); } } }, h('span', { class: 'ic' }, t[0]), h('span', { class: 'n' }, t[2]), h('span', { class: 'l' }, t[1]))); });
      var first = T.findIndex(function (t, i) { return i < 3 && t[2] > 0; }); show(first < 0 ? 0 : first);
      var st = EP.notifyState();
      el.appendChild(h('div', { class: 'card' }, h('b', null, '🔔 Nhắc việc'), h('p', { class: 'hint' }, 'Ứng dụng nhắc việc quá hạn, sắp đến hạn và báo cáo sắp đến hạn khi bạn mở ứng dụng. Thông báo đẩy khi đã đóng ứng dụng cần máy chủ thông báo riêng, chưa có trong bản này.'), st === 'granted' ? h('span', { class: 'chip grn' }, 'Đã bật trên máy này') : st === 'unsupported' ? h('span', { class: 'chip yel' }, 'Trình duyệt này chưa hỗ trợ') : h('button', { class: 'btn', on: { click: function () { EP.enableNotify(); } } }, 'Bật nhắc việc')));
    });
  };

  // ====== Chỉ số chất lượng (Thường trực) ======
  EP.qualityCard = function (q) {
    var pc = function (v) { return v == null ? '—' : v + '%'; };
    var k = function (n, l, c) { return h('div', { class: 'kpi ' + (c || ''), style: 'cursor:default' }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, l)); };
    var src = Object.keys(q.bySource), box = h('div', { class: 'card', style: 'margin-top:16px' }, h('h3', null, 'Chất lượng thực hiện'), h('p', { class: 'hint' }, q.note),
      h('div', { class: 'grid g4' }, k(pc(q.onTimeRate), 'Nhiệm vụ hoàn thành đúng hạn (trên ' + q.doneWithDate + ' việc đã hoàn thành' + (q.onTimeRate == null ? '; chưa đủ dữ liệu' : '') + ')', q.onTimeRate != null && q.onTimeRate < 70 ? 'red' : 'grn'), k(q.avgDays == null ? '—' : q.avgDays + ' ngày', 'Thời gian hoàn thành trung bình'), k(q.needSupplement + (q.supplementRate != null ? ' (' + q.supplementRate + '%)' : ''), 'Nhiệm vụ phải “yêu cầu bổ sung”', q.needSupplement ? 'yel' : ''), k(pc(q.reportsOnTimeRate), 'Báo cáo nộp đúng hạn (' + q.reportsSubmitted + ' lượt' + (q.reportsOnTimeRate == null ? '; chưa đủ dữ liệu' : '') + ')'), k(q.reportsReturned, 'Báo cáo từng bị trả lại', q.reportsReturned ? 'yel' : '')));
    if (q.lateByUnit.length) box.appendChild(h('div', { style: 'margin-top:10px' }, h('b', null, 'Đơn vị có nhiều nhiệm vụ quá hạn nhất: '), q.lateByUnit.map(function (x) { return x.unit + ' (' + x.n + ')'; }).join('; ')));
    if (src.length) box.appendChild(h('div', { class: 'tbw', style: 'margin-top:10px' }, h('table', { class: 'tb' }, h('tr', null, ['Nguồn chỉ đạo', 'Đã giao', 'Hoàn thành', 'Quá hạn'].map(function (x) { return h('th', null, x); })), src.map(function (s) { var b = q.bySource[s]; return h('tr', null, h('td', null, s), h('td', null, b.total), h('td', null, b.done), h('td', null, b.overdue ? UI.chip(b.overdue, 'red') : '0')); }))));
    return box;
  };

  // ====== Thư viện biểu mẫu báo cáo ======
  EP.templatesModal = function () {
    API.call('listTemplates').then(function (l) {
      var groups = {}; l.forEach(function (t) { (groups[t.group] = groups[t.group] || []).push(t); }); var m, PT = { thang: 'tháng', quy: 'quý', nam: 'năm', chuyende: 'chuyên đề', dotxuat: 'đột xuất' };
      var body = h('div', null, h('div', { class: 'card', style: 'background:#fff4e0' }, '⚠ Đây là MẪU THAM KHẢO do hệ thống dựng sẵn. Chuyên viên phải đối chiếu với hướng dẫn, biểu mẫu báo cáo hiện hành của cấp trên và chỉnh sửa trước khi dùng thật.'));
      Object.keys(groups).forEach(function (g) { body.appendChild(h('h3', null, g)); groups[g].forEach(function (t) { body.appendChild(h('div', { class: 'item', style: 'cursor:default' }, h('div', { class: 'row' }, h('div', { class: 'sp' }, h('div', { class: 't' }, t.name), h('div', { class: 'm' }, 'Chu kỳ: ' + PT[t.periodType] + ' · ' + t.fields + ' chỉ tiêu')), t.installed ? UI.chip('Đã cài', 'grn') : h('button', { class: 'btn sm pri', on: { click: function () { EP.run(API.call('installTemplate', { id: t.id }), function () { UI.toast('Đã cài mẫu. Mở “Biểu mẫu” để rà soát/chỉnh sửa.', 'ok'); m.close(); EP.templatesModal(); }); } } }, 'Cài mẫu')))); }); });
      m = UI.modal('Thư viện biểu mẫu báo cáo', body, { wide: true });
    }, EP.err);
  };

  // ====== Dự thảo báo cáo từ số liệu đã duyệt, xuất Word ======
  EP.draftModal = function (reqId) {
    API.call('draftReport', { reqId: reqId }).then(function (d) {
      var ta = h('textarea', { style: 'min-height:340px;font-family:"Times New Roman",serif;font-size:15px' }); ta.value = d.paragraphs.map(function (p) { return p.t; }).join('\n\n');
      function paras() { var arr = ta.value.split(/\n{2,}/).map(function (x) { return x.trim(); }).filter(Boolean); return arr.map(function (t, i) { return i === 0 ? { t: t, h: true } : /^\(.*\)$/.test(t) ? { t: t, i: true } : { t: t }; }); }
      var m = UI.modal('Dự thảo báo cáo', h('div', null, h('p', { class: 'hint' }, 'Dự thảo chỉ ghép số liệu ĐÃ DUYỆT (' + d.reported + '/' + d.total + ' đơn vị) và nêu rõ đơn vị còn thiếu. Chuyên viên bổ sung nhận định, đánh giá, phương hướng rồi mới trình.'), ta, h('p', { class: 'hint' }, d.source), h('div', { class: 'row' }, h('button', { class: 'btn pri', on: { click: function () { EP.makeDocx('du-thao-bao-cao.docx', d.title, paras()); } } }, '⬇ Tải Word (.docx)'), h('button', { class: 'btn', on: { click: function () { navigator.clipboard && navigator.clipboard.writeText(ta.value).then(function () { UI.toast('Đã sao chép nội dung', 'ok'); }); } } }, 'Sao chép'))), { wide: true });
    }, EP.err);
  };
  // ====== Truy xuất nguồn gốc một chỉ tiêu ======
  EP.traceModal = function (reqId, key) {
    API.call('traceField', { reqId: reqId, key: key }).then(function (t) {
      var rows = t.rows;
      UI.modal('Nguồn gốc: ' + t.label + ' – kỳ ' + t.period, h('div', null, t.formula ? h('p', { class: 'hint' }, 'Công thức: ' + t.formula) : null, h('p', { class: 'hint' }, t.note), h('div', { class: 'tbw' }, h('table', { class: 'tb' }, h('tr', null, ['Đơn vị', 'Tình trạng', 'Giá trị', 'Người gửi', 'Người duyệt', 'Được tính'].map(function (x) { return h('th', null, x); })), rows.map(function (r) { return h('tr', null, h('td', null, r.unit), h('td', null, r.statusName), h('td', null, r.value == null || r.value === '' ? '—' : Array.isArray(r.value) ? r.value.length + ' tệp' : String(r.value)), h('td', null, r.submittedBy ? r.submittedBy + ' · ' + UI.fmtTs(r.submittedAt) : '—'), h('td', null, r.approvedBy ? r.approvedBy + ' · ' + UI.fmtTs(r.approvedAt) : '—'), h('td', null, r.counted ? '✔' : '✘')); })))), { wide: true });
    }, EP.err);
  };

  // ====== Xác thực hai lớp ======
  EP.totpModal = function () {
    var u = S.me.user, m;
    if (u.totp) { var pw = h('input', { type: 'password' }), cd = h('input', { type: 'text', inputmode: 'numeric', maxlength: 6 }); m = UI.modal('Xác thực hai lớp', h('div', null, h('p', null, '✔ Đang bật. Mỗi lần đăng nhập cần mã 6 số từ ứng dụng Authenticator.'), UI.field('Mật khẩu', pw), UI.field('Mã 6 số hiện tại', cd), h('button', { class: 'btn danger', on: { click: function () { EP.run(API.call('totpDisable', { password: pw.value, code: cd.value }), function () { u.totp = false; m.close(); UI.toast('Đã tắt xác thực hai lớp', 'ok'); }); } } }, 'Tắt xác thực hai lớp'))); return; }
    var box = h('div', null, h('p', null, 'Dùng ứng dụng Google Authenticator, Microsoft Authenticator hoặc tương đương. Bước 1: tạo khóa bí mật. Bước 2: nhập khóa vào ứng dụng. Bước 3: nhập mã 6 số để bật.'), h('button', { class: 'btn pri', on: { click: setup } }, 'Tạo khóa bí mật'));
    function setup() { API.call('totpSetup').then(function (r) { box.innerHTML = ''; var cd = h('input', { type: 'text', inputmode: 'numeric', maxlength: 6, placeholder: 'Mã 6 số' }); box.appendChild(h('div', null, h('p', null, 'Trong ứng dụng Authenticator chọn “Nhập khóa thiết lập” (Enter a setup key), loại theo thời gian, rồi nhập khóa:'), h('div', { class: 'qr' }, r.secret.replace(/(.{4})/g, '$1 ').trim()), h('button', { class: 'btn sm', on: { click: function () { navigator.clipboard && navigator.clipboard.writeText(r.secret); UI.toast('Đã sao chép khóa'); } } }, 'Sao chép khóa'), UI.field('Mã 6 số hiện hiển thị trong ứng dụng', cd), h('button', { class: 'btn pri', on: { click: function () { EP.run(API.call('totpEnable', { code: cd.value }), function () { u.totp = true; u.must2fa = false; m.close(); UI.toast('Đã bật xác thực hai lớp', 'ok'); }); } } }, 'Bật xác thực hai lớp'), h('p', { class: 'hint' }, 'Hãy lưu khóa ở nơi an toàn. Mất điện thoại thì quản trị viên đặt lại giúp bạn.'))); }, EP.err); }
    m = UI.modal('Xác thực hai lớp', box, { sticky: true });
  };

  // ====== Bổ sung lên màn hình sẵn có ======
  var oldHub = V.hub; // chỉ số chất lượng được thêm trong app.js (d.quality)
  EP.oldHub = oldHub;
})();

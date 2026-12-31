/* Dashboard trực quan + Nhân sự & tài khoản + Bảng phân quyền */
(function (g) {
  'use strict';
  var h = UI.h, EP = g.EP, S = EP.S, V = EP.V, API = g.API, CH = g.EPCharts;
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }
  function card(title, body, cls) { return h('div', { class: 'dc ' + (cls || '') }, h('h3', null, title), body); }

  // ===== DASHBOARD =====
  V.dashboard = function (el) {
    return API.call('dashboard').then(function (d) {
      var T = d.hub.tasks, R = d.hub.reports, D = d.hub.docs, st = d.taskStatus, nm = d.taskStatusNames, P = d.people;
      var kp = function (n, l, cls, to) { return h('button', { class: 'kp ' + (cls || ''), on: { click: function () { EP.go(to[0], to[1]); } } }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, l)); };
      var root = h('div', { class: 'dash' }); el.innerHTML = ''; el.appendChild(root);
      root.appendChild(h('h2', null, 'Dashboard điều hành'));
      root.appendChild(h('div', { class: 'sub' }, UI.fmtDate(d.date) + ' · số liệu lấy trực tiếp từ dữ liệu đang có trong hệ thống' + (!g.EPARTY_CONFIG || !g.EPARTY_CONFIG.API_URL ? ' (bản trình diễn: dữ liệu minh họa)' : '')));
      root.appendChild(h('div', { class: 'dg k' }, kp(T.total, 'Nhiệm vụ đã giao', 'b', ['tasks']), kp(T.doing, 'Đang thực hiện', '', ['tasks', { f: 'doing' }]), kp(d.late, 'Quá hạn', 'r', ['tasks', { f: 'overdue' }]), kp(d.soon, 'Sắp đến hạn (≤ 3 ngày)', '', ['tasks', { f: 'dueSoon' }]), kp(T.done, 'Hoàn thành', 'g', ['tasks', { s: 'hoanthanh' }]), kp(D.unreadDeliveries, 'Lượt gửi chưa đọc', '', ['docs', { st: 'unread' }])));
      var g1 = h('div', { class: 'dg', style: 'margin-top:12px' }); root.appendChild(g1);
      var items = Object.keys(nm).map(function (k, i) { return { label: nm[k], value: st[k] || 0, color: CH.PAL[i % CH.PAL.length] }; });
      g1.appendChild(card('Nhiệm vụ theo trạng thái', h('div', { class: 'dn' }, CH.donut(items, T.total, 'nhiệm vụ'), CH.legend(items))));
      var okRate = pct(T.done, T.total), onTime = T.total ? 100 - pct(d.late, T.total) : 100, rep = d.openReq ? pct(d.openReq.stat.approved || 0, d.openReq.stat.total || 0) : 0;
      g1.appendChild(card('Chỉ số chính', h('div', { class: 'rings' }, h('figure', null, CH.ring(okRate, 'Hoàn thành', CH.PAL[2]), h('figcaption', null, 'Hoàn thành')), h('figure', null, CH.ring(onTime, 'Không quá hạn', CH.PAL[0]), h('figcaption', null, 'Không quá hạn')), h('figure', null, CH.ring(rep, 'Báo cáo đã duyệt', CH.PAL[1]), h('figcaption', null, d.openReq ? 'Báo cáo đã duyệt' : 'Chưa có đợt báo cáo')))));
      g1.appendChild(card('Văn bản gửi đi 6 tháng gần nhất', CH.bars(d.docsPerMonth.map(function (x) { return { label: x.m, value: x.n }; }), { label: 'Văn bản theo tháng' })));
      var rs = d.recv, tot = rs.sent + rs.read + rs.ack + rs.done;
      g1.appendChild(card('Tiếp nhận văn bản của đơn vị', CH.area([{ label: 'Chưa đọc', value: rs.sent }, { label: 'Đã đọc', value: rs.read }, { label: 'Xác nhận', value: rs.ack }, { label: 'Đã thực hiện', value: rs.done }], { label: 'Tình trạng tiếp nhận' })));
      var g2 = h('div', { class: 'dg', style: 'margin-top:12px' }); root.appendChild(g2);
      g2.appendChild(card('Đơn vị cần đôn đốc báo cáo' + (d.openReq ? ' – ' + d.openReq.name : ''), d.unitsReport.length ? CH.pills(d.unitsReport.map(function (x) { return { label: x.unit, value: x.approved, total: x.total }; })) : h('p', { class: 'hint' }, 'Chưa có đợt báo cáo đang mở.')));
      var byL = Object.keys(P.byLoai).map(function (k, i) { return { label: k, value: P.byLoai[k], color: CH.PAL[i % CH.PAL.length] }; });
      g2.appendChild(card('Nhân sự có tài khoản', h('div', { class: 'dn' }, CH.donut(byL, P.total, 'tài khoản'), CH.legend(byL))));
      g2.appendChild(card('An toàn tài khoản', h('div', null, CH.pills([{ label: 'Đã đổi mật khẩu ban đầu', value: P.total - P.mustChange, total: P.total }, { label: 'Bật xác thực hai lớp', value: P.with2fa, total: P.total }, { label: 'Đơn vị có tài khoản', value: P.units - P.unitsWithoutAccount.length, total: P.units }]), h('p', { class: 'hint', style: 'margin:6px 0 0' }, P.unitsWithoutAccount.length ? P.unitsWithoutAccount.length + ' đơn vị chưa có tài khoản cấp cơ sở.' : 'Mọi đơn vị đều đã có tài khoản.'))));
      var Q = d.hub.quality || {}, tot2 = rs.sent + rs.read + rs.ack + rs.done, rd = tot2 ? pct(tot2 - rs.sent, tot2) : 0, ak = tot2 ? pct(rs.ack + rs.done, tot2) : 0, ot = Q.onTimeRate == null ? 0 : Q.onTimeRate;
      var g3 = h('div', { class: 'dg', style: 'margin-top:12px' }); root.appendChild(g3);
      g3.appendChild(card('KPI điều hành (tính từ dữ liệu đã nhập)', h('div', null, h('div', { class: 'rings' }, h('figure', null, CH.ring(rd, 'Văn bản đã đọc', CH.PAL[1]), h('figcaption', null, 'Văn bản đã đọc')), h('figure', null, CH.ring(ak, 'Đã xác nhận, thực hiện', CH.PAL[2]), h('figcaption', null, 'Xác nhận, thực hiện')), h('figure', null, CH.ring(ot, 'Nhiệm vụ đúng hạn', CH.PAL[0]), h('figcaption', null, Q.onTimeRate == null ? 'Nhiệm vụ đúng hạn (chưa đủ dữ liệu)' : 'Nhiệm vụ đúng hạn'))), h('p', { class: 'hint', style: 'margin:8px 0 0' }, Q.avgDays != null ? 'Thời gian xử lý trung bình: ' + Q.avgDays + ' ngày · ' : '', 'Cần bổ sung: ' + (Q.needSupplement || 0) + ' nhiệm vụ.'))));
      var sh = d.sheet, shBox = h('div'), shCard = card('Báo cáo từ Google Sheet', shBox); shCard.style.gridColumn = '1 / -1';
      function shDraw() {
        shBox.innerHTML = '';
        if (!sh.groups.length) shBox.appendChild(h('p', { class: 'hint' }, 'Chưa có số liệu. Bảng cần các cột: Đơn vị, Chỉ tiêu, Giá trị (tùy chọn: Mục tiêu, Kỳ). Dán đường dẫn Google Sheet vào Hệ thống → Cấu hình (mục báo cáo), các đơn vị nhập số liệu rồi bấm Cập nhật.'));
        else { shBox.appendChild(h('p', { class: 'hint' }, 'Nguồn: ' + sh.nguon + ' · cập nhật ' + UI.fmtTs(sh.updated) + ' · ' + sh.rows + ' dòng. Số liệu do các đơn vị nhập trong Google Sheet, hệ thống tự tổng hợp khi mở trang này.')); var gg = h('div', { class: 'dg' }); sh.groups.forEach(function (g) { var mx = Math.max.apply(null, g.items.map(function (i) { return i.mucTieu || i.giaTri; }).concat([1])); gg.appendChild(h('div', null, h('div', { style: 'font-weight:700;font-size:.88rem;margin-bottom:4px' }, g.chiTieu + (g.ky ? ' · ' + g.ky : '') + ' · tổng ' + (Math.round(g.tong * 10) / 10)), CH.pills(g.items.slice(0, 8).map(function (i) { return { label: i.donVi, value: i.giaTri, total: i.mucTieu || mx }; })))); }); shBox.appendChild(gg); }
        var cfgUrl = S.me.config && S.me.config.reportSheetUrl, row = h('div', { class: 'row', style: 'gap:8px;margin-top:8px;flex-wrap:wrap' }), isCsv = /output=csv|\.csv/i.test(cfgUrl || '');
        if (cfgUrl && !isCsv) row.appendChild(h('button', { class: 'btn pri', on: { click: function () { window.open(cfgUrl, '_blank', 'noopener'); } } }, '✍️ Nhập số liệu báo cáo (Google Sheet)'));
        if (cfgUrl && !isCsv && !API.DEMO) row.appendChild(h('button', { class: 'btn', on: { click: function () { syncNow(true); } } }, '🔄 Cập nhật số liệu'));
        if (cfgUrl && isCsv && EP.can(['admin', 'chuyenvien'])) row.appendChild(h('button', { class: 'btn pri', on: { click: function () { fetch(cfgUrl).then(function (r) { if (!r.ok) throw new Error('Không đọc được (' + r.status + ')'); return r.text(); }).then(function (t) { return sheetImport(t, 'Google Sheet (đường dẫn cấu hình)'); }).catch(function (e) { UI.toast('Không làm mới được: ' + e.message, 'bad'); }); } } }, 'Làm mới từ Google Sheet'));
        if (EP.can(['admin', 'chuyenvien'])) row.appendChild(h('button', { class: 'btn', on: { click: function () { sheetModal(); } } }, 'Dán hoặc chọn tệp CSV'));
        shBox.appendChild(row);
      }
      function syncNow(force) { return API.call('syncReportSheet', { force: !!force }).then(function (x) { sh = x; shDraw(); if (force) UI.toast('Đã cập nhật số liệu từ Google Sheet', 'ok'); }, function (e) { if (force) EP.err(e); }); }
      if (!API.DEMO && S.me.config && S.me.config.reportSheetUrl && !/output=csv|\.csv/i.test(S.me.config.reportSheetUrl)) syncNow(false);
      function sheetImport(text, nguon) { var rows; try { rows = rowsToObjs(parseCSV(text), true); } catch (e) { UI.toast(e.message, 'bad'); return Promise.resolve(); } return API.call('importSheetReport', { rows: rows, nguon: nguon }).then(function (r) { UI.toast('Đã nhập ' + r.n + ' dòng' + (r.skipped ? ', bỏ qua ' + r.skipped : ''), 'ok'); return API.call('sheetReport'); }).then(function (x) { sh = x; shDraw(); }, EP.err); }
      function sheetModal() { var ta = h('textarea', { rows: 8, placeholder: 'Đơn vị,Chỉ tiêu,Giá trị,Mục tiêu,Kỳ\nChi bộ thôn 01,Đảng viên dự sinh hoạt,45,50,12/2026' }), f = h('input', { type: 'file', accept: '.csv,.txt' }), m; f.addEventListener('change', function () { var x = f.files[0]; if (!x) return; var r = new FileReader(); r.onload = function () { ta.value = r.result; }; r.readAsText(x, 'utf-8'); }); m = UI.modal('Nhập báo cáo từ Google Sheet', h('div', null, h('p', { class: 'hint' }, 'Trong Google Sheet: Tệp → Tải xuống → CSV, rồi chọn tệp ở đây. Không cần chia sẻ công khai bảng tính.'), f, ta, h('button', { class: 'btn pri big', on: { click: function () { sheetImport(ta.value, 'Google Sheet (tệp CSV)').then(function () { m.close(); }); } } }, 'Nhập vào Dashboard')), { wide: true, sticky: true }); }
      root.appendChild(h('div', { style: 'margin-top:12px' }, shCard)); shDraw();
      var att = d.hub.attention || [], evs = d.hub.events || [];
      g2.appendChild(card('Cần lãnh đạo quan tâm', att.length ? h('div', null, att.slice(0, 5).map(function (t) { return h('button', { class: 'kp ' + (t.overdue ? 'r' : ''), style: 'width:100%;margin-bottom:6px;padding:8px 10px', on: { click: function () { V.openTask(t.id); } } }, h('div', { class: 'l', style: 'color:#fff;font-weight:600' }, t.ma + ' – ' + t.noiDung.slice(0, 70)), h('div', { class: 'l' }, t.chuTriName + ' · hạn ' + UI.fmtDate(t.han) + (t.overdue ? ' · QUÁ HẠN' : ''))); })) : h('p', { class: 'hint' }, 'Không có việc cần quan tâm.')));
      g2.appendChild(card('Lịch công tác hôm nay', evs.length ? h('div', null, evs.map(function (e) { return h('div', { style: 'padding:8px 10px;border-radius:10px;background:rgba(255,255,255,.08);margin-bottom:6px;font-size:.85rem' }, h('b', null, (e.gio ? e.gio + ' – ' : '') + e.noiDung), h('div', { class: 'hint' }, [e.chuTri && 'Chủ trì: ' + e.chuTri, e.diaDiem].filter(Boolean).join(' · '))); }).concat([h('button', { class: 'btn sm', on: { click: function () { EP.go('calendar'); } } }, 'Mở lịch công tác')])) : h('p', { class: 'hint' }, 'Hôm nay không có lịch.')));
      root.appendChild(h('p', { class: 'hint', style: 'margin-top:10px' }, 'Biểu đồ chỉ thể hiện dữ liệu đã nhập trong eParty. Tình hình thực hiện ngoài hệ thống chưa được phản ánh.'));
    });
  };

  // ===== CSV =====
  function parseCSV(text) {
    text = text.replace(/^\ufeff/, ''); var first = text.split(/\r?\n/)[0] || '', sep = first.indexOf('\t') >= 0 ? '\t' : (first.split(';').length > first.split(',').length ? ';' : ','), rows = [], r = [], c = '', q = false, i, ch;
    for (i = 0; i < text.length; i++) { ch = text[i]; if (q) { if (ch === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === sep) { r.push(c); c = ''; } else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; } else if (ch !== '\r') c += ch; }
    if (c !== '' || r.length) { r.push(c); rows.push(r); } return rows.filter(function (x) { return x.some(function (y) { return String(y).trim(); }); });
  }
  function plain(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim(); }
  var COLS = { name: ['ho ten', 'ten', 'name'], username: ['ten dang nhap', 'username', 'tai khoan'], role: ['vai tro', 'role', 'quyen'], loai: ['loai', 'loai nhan su', 'doi tuong'], unit: ['don vi', 'thon', 'chi bo', 'unit'], chucVu: ['chuc vu'], dienThoai: ['dien thoai', 'sdt', 'so dien thoai'], maCB: ['ma', 'ma can bo', 'ma cb'] };
  var SCOLS = { donVi: ['don vi', 'thon', 'chi bo', 'unit'], chiTieu: ['chi tieu', 'noi dung', 'ten chi tieu'], giaTri: ['gia tri', 'ket qua', 'so lieu', 'thuc hien'], mucTieu: ['muc tieu', 'chi tieu giao', 'ke hoach'], ky: ['ky', 'thang', 'ky bao cao'] };
  function rowsToObjs(rows, sheet) {
    if (sheet) { if (rows.length < 2) throw new Error('Bảng trống.'); var hd = rows[0].map(plain), ix = {}; Object.keys(SCOLS).forEach(function (k) { SCOLS[k].some(function (a) { var i = hd.indexOf(a); if (i >= 0) { ix[k] = i; return true; } }); }); if (ix.donVi == null || ix.chiTieu == null || ix.giaTri == null) throw new Error('Thiếu cột. Cần: Đơn vị, Chỉ tiêu, Giá trị.'); return rows.slice(1).map(function (r) { var o = {}; Object.keys(ix).forEach(function (k) { o[k] = (r[ix[k]] || '').trim(); }); return o; }); }
    if (rows.length < 2) return []; var head = rows[0].map(plain), idx = {}; Object.keys(COLS).forEach(function (k) { COLS[k].some(function (a) { var i = head.indexOf(a); if (i >= 0) { idx[k] = i; return true; } }); });
    if (idx.name == null) throw new Error('Không thấy cột “Họ tên” ở dòng đầu. Cột hỗ trợ: Họ tên, Tên đăng nhập, Vai trò, Loại, Đơn vị, Chức vụ, Điện thoại, Mã.');
    return rows.slice(1).map(function (r) { var o = {}; Object.keys(idx).forEach(function (k) { o[k] = (r[idx[k]] || '').trim(); }); return o; });
  }
  var TEMPLATE = 'Họ tên,Loại,Vai trò,Đơn vị,Chức vụ,Điện thoại\r\nNguyễn Văn A,Cán bộ thôn,Bí thư chi bộ,Chi bộ thôn 01 (minh họa),Bí thư chi bộ,\r\nTrần Thị B,Công chức,Chuyên viên,Ban Xây dựng Đảng,Chuyên viên,\r\n';

  function chunked(rows, size, fn) { var out = { created: [], skipped: [], planned: [] }, i = 0; return new Promise(function (res, rej) { (function next() { if (i >= rows.length) return res(out); var part = rows.slice(i, i + size), base = i; i += size; fn(part).then(function (r) { ['created', 'skipped', 'planned'].forEach(function (k) { (r[k] || []).forEach(function (x) { if (x.row) x.row += base; out[k].push(x); }); }); next(); }, rej); })(); }); }

  function importModal(done) {
    var ta = h('textarea', { rows: 6, placeholder: 'Dán nội dung bảng (CSV/Excel) vào đây, hoặc chọn tệp CSV bên dưới.' }), file = h('input', { type: 'file', accept: '.csv,.txt,.tsv' }), out = h('div'), m, objs = null;
    file.addEventListener('change', function () { var f = file.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { ta.value = r.result; }; r.readAsText(f, 'utf-8'); });
    function parse() { try { objs = rowsToObjs(parseCSV(ta.value)); if (!objs.length) throw new Error('Chưa có dòng dữ liệu nào.'); return objs; } catch (e) { out.innerHTML = ''; out.appendChild(h('p', { class: 'err' }, e.message)); return null; } }
    function show(r, final) {
      out.innerHTML = '';
      if (final) { out.appendChild(h('div', { class: 'card' }, h('h3', null, 'Đã tạo ' + r.created.length + ' tài khoản'), h('p', { class: 'hint' }, 'Mật khẩu ban đầu CHỈ hiện ở đây một lần. Tải về và gửi riêng cho từng người; người dùng bị buộc đổi mật khẩu khi đăng nhập lần đầu.'), h('button', { class: 'btn pri', on: { click: function () { UI.download('tai-khoan-moi.csv', 'text/csv', UI.csv([['Họ tên', 'Tên đăng nhập', 'Mật khẩu ban đầu', 'Vai trò', 'Đơn vị', 'Chức vụ']].concat(r.created.map(function (x) { return [x.name, x.username, x.password, x.role, x.unit, x.chucVu]; }))), true); } } }, '⬇ Tải danh sách tài khoản (CSV)'), h('div', { class: 'tbw' }, h('table', { class: 'tb' }, h('tr', null, ['Họ tên', 'Đăng nhập', 'Mật khẩu ban đầu', 'Vai trò'].map(function (x) { return h('th', null, x); })), r.created.map(function (x) { return h('tr', null, h('td', null, x.name), h('td', null, x.username), h('td', null, h('span', { class: 'pw' }, x.password)), h('td', null, x.role)); }))))); }
      else out.appendChild(h('div', { class: 'card' }, h('h3', null, 'Xem trước: ' + r.planned.length + ' hợp lệ, ' + r.skipped.length + ' bỏ qua'), r.planned.length ? h('div', { class: 'tbw' }, h('table', { class: 'tb' }, h('tr', null, ['Dòng', 'Họ tên', 'Đăng nhập', 'Vai trò', 'Đơn vị'].map(function (x) { return h('th', null, x); })), r.planned.map(function (x) { return h('tr', null, h('td', null, x.row + 1), h('td', null, x.name), h('td', null, x.username), h('td', null, x.roleName), h('td', null, x.unit || '—')); }))) : null));
      if (r.skipped.length) out.appendChild(h('div', { class: 'card' }, h('h3', null, 'Dòng bị bỏ qua'), r.skipped.map(function (x) { return h('div', { class: 'item', style: 'cursor:default' }, h('div', { class: 't' }, 'Dòng ' + (x.row + 1) + (x.name ? ' – ' + x.name : '')), h('div', { class: 'm' }, x.reason)); })));
    }
    var btnPrev = h('button', { class: 'btn', on: { click: function () { var o = parse(); if (!o) return; out.innerHTML = 'Đang kiểm tra…'; chunked(o, 40, function (p) { return API.call('importUsers', { rows: p, dryRun: true }); }).then(function (r) { show(r, false); btnGo.disabled = !r.planned.length; }, EP.err); } } }, '1. Kiểm tra'), btnGo = h('button', { class: 'btn pri', disabled: true, on: { click: function () { var o = parse(); if (!o) return; btnGo.disabled = true; out.innerHTML = 'Đang tạo tài khoản… (mỗi người mất vài giây vì mật khẩu được băm an toàn)'; chunked(o, 25, function (p) { return API.call('importUsers', { rows: p }); }).then(function (r) { show(r, true); done(); }, EP.err); } } }, '2. Tạo tài khoản');
    m = UI.modal('Nhập danh sách nhân sự', h('div', null, h('p', { class: 'hint' }, 'Mỗi người một dòng. Cột: Họ tên (bắt buộc), Loại, Vai trò, Đơn vị, Chức vụ, Điện thoại, Mã. Tên đăng nhập tự tạo từ họ tên nếu để trống. Không đưa CCCD, ngày sinh, địa chỉ vào hệ thống này.'), h('button', { class: 'btn sm', on: { click: function () { UI.download('mau-nhap-nhan-su.csv', 'text/csv', TEMPLATE, true); } } }, '⬇ Tải mẫu CSV'), ' ', file, ta, h('div', { class: 'row', style: 'margin:8px 0' }, btnPrev, ' ', btnGo), out), { sticky: true });
  }

  // ===== TAB NHÂN SỰ & TÀI KHOẢN =====
  EP.personnelTab = function (b) {
    return Promise.all([API.call('listUsers'), API.call('personnelStats')]).then(function (r) {
      var l = r[0], P = r[1], f = { q: '', loai: '', role: '' }; b.innerHTML = '';
      b.appendChild(h('div', { class: 'grid g4' }, [[P.total, 'Tài khoản hoạt động'], [P.locked, 'Đã khóa'], [P.mustChange, 'Chưa đổi mật khẩu ban đầu'], [P.unitsWithoutAccount.length, 'Đơn vị chưa có tài khoản']].map(function (x) { return h('div', { class: 'kpi' }, h('div', { class: 'n' }, x[0]), h('div', { class: 'l' }, x[1])); })));
      var q = h('input', { type: 'search', placeholder: 'Tìm theo tên, tên đăng nhập, chức vụ…', on: { input: function () { f.q = plain(q.value); draw(); } } }), sl = h('select', { on: { change: function () { f.loai = sl.value; draw(); } } }, [['', 'Mọi loại nhân sự'], ['canbo', 'Cán bộ'], ['congchuc', 'Công chức'], ['thon', 'Cán bộ thôn'], ['none', 'Chưa phân loại']].map(function (x) { return h('option', { value: x[0] }, x[1]); })), sr = h('select', { on: { change: function () { f.role = sr.value; draw(); } } }, h('option', { value: '' }, 'Mọi vai trò'), Object.keys(EPartyCore.ROLES).map(function (k) { return h('option', { value: k }, EPartyCore.ROLES[k]); })), box = h('div'), cnt = h('span', { class: 'hint' });
      b.appendChild(h('div', { class: 'row', style: 'margin:12px 0;gap:8px;flex-wrap:wrap' }, h('button', { class: 'btn pri', on: { click: function () { importModal(function () { EP.personnelTab(b); }); } } }, '⬆ Nhập danh sách (CSV)'), h('button', { class: 'btn', on: { click: function () { EP.userForm(null, function () { EP.personnelTab(b); }); } } }, '＋ Cấp một tài khoản'), h('button', { class: 'btn', on: { click: function () { UI.download('danh-sach-tai-khoan.csv', 'text/csv', UI.csv([['Họ tên', 'Tên đăng nhập', 'Loại', 'Vai trò', 'Đơn vị', 'Chức vụ', 'Điện thoại', 'Tình trạng']].concat(l.map(function (u) { return [u.name, u.username, u.loaiName, u.roleName, EP.un(u.unitId) || '', u.chucVu, u.dienThoai, u.active ? 'Hoạt động' : 'Đã khóa']; }))), true); } } }, '⬇ Xuất danh sách (không gồm mật khẩu)')));
      b.appendChild(h('div', { class: 'row flt', style: 'gap:8px;flex-wrap:wrap;align-items:center' }, q, sl, sr, cnt)); b.appendChild(box);
      if (P.unitsWithoutAccount.length) b.appendChild(h('p', { class: 'hint' }, 'Đơn vị chưa có tài khoản cấp cơ sở: ' + P.unitsWithoutAccount.slice(0, 12).join('; ') + (P.unitsWithoutAccount.length > 12 ? '; …' : '')));
      function draw() {
        var v = l.filter(function (u) { return (!f.q || plain([u.name, u.username, u.chucVu].join(' ')).indexOf(f.q) >= 0) && (!f.loai || (f.loai === 'none' ? !u.loai : u.loai === f.loai)) && (!f.role || u.role === f.role); });
        cnt.textContent = v.length + '/' + l.length + ' người'; box.innerHTML = '';
        box.appendChild(h('div', { class: 'tbw' }, h('table', { class: 'tb' }, h('tr', null, ['Họ tên', 'Tên đăng nhập', 'Loại', 'Vai trò', 'Đơn vị', 'Tình trạng', ''].map(function (x) { return h('th', null, x); })), v.map(function (u) { return h('tr', null, h('td', null, u.name, u.chucVu ? h('div', { class: 'hint' }, u.chucVu) : null), h('td', null, u.username), h('td', null, u.loaiName || '—'), h('td', null, u.roleName), h('td', null, EP.un(u.unitId) || '—'), h('td', null, u.active ? UI.chip('Hoạt động', 'grn') : UI.chip('Đã khóa', 'red'), ' ', u.mustChange ? UI.chip('Chưa đổi MK', 'yel') : null, ' ', u.totp ? UI.chip('2FA', 'blu') : null), h('td', null, h('button', { class: 'btn sm', on: { click: function () { EP.userForm(u, function () { EP.personnelTab(b); }); } } }, 'Sửa'), ' ', h('button', { class: 'btn sm', on: { click: function () { if (!confirm('Cấp lại mật khẩu cho ' + u.name + '? Các phiên đăng nhập hiện tại sẽ bị thu hồi.')) return; EP.run(API.call('resetPassword', { id: u.id }), function (r2) { var mm = UI.modal('Mật khẩu mới', h('div', null, h('p', null, r2.name + ' (' + r2.username + ')'), h('p', null, h('span', { class: 'pw' }, r2.password)), h('p', { class: 'hint' }, 'Chỉ hiện một lần. Gửi riêng cho người này; họ sẽ phải đổi khi đăng nhập.'), h('button', { class: 'btn pri', on: { click: function () { mm.close(); } } }, 'Đã ghi nhận'))); }); } } }, 'Cấp lại MK'), ' ', u.id !== S.me.user.id ? h('button', { class: 'btn sm ' + (u.active ? 'danger' : ''), on: { click: function () { EP.run(API.call('setUserActive', { id: u.id, active: !u.active }), function () { EP.personnelTab(b); }); } } }, u.active ? 'Khóa' : 'Mở') : null)); }))));
      }
      draw();
    });
  };

  // ===== BẢNG PHÂN QUYỀN =====
  EP.permTab = function (b) {
    return API.call('permMatrix').then(function (m) {
      b.innerHTML = ''; b.appendChild(h('p', { class: 'hint' }, m.note + ' Bảng này sinh từ quy tắc đang chạy ở máy chủ và được kiểm thử tự động đối chiếu với từng vai trò.'));
      var rows = [], grp = ''; m.rows.forEach(function (r) { if (r.group !== grp) { grp = r.group; rows.push(h('tr', { class: 'gr' }, h('td', { colspan: m.roles.length + 1 }, grp))); } rows.push(h('tr', null, h('td', null, r.label), m.roles.map(function (ro) { var y = r.allow.indexOf(ro.key) >= 0; return h('td', { class: y ? 'y' : 'n', title: ro.name + (y ? ': được phép' : ': không có quyền') }, y ? '✓' : '–'); }))); });
      b.appendChild(h('div', { class: 'mx' }, h('table', null, h('tr', null, h('th', null, 'Chức năng'), m.roles.map(function (ro) { return h('th', null, ro.name); })), rows)));
    });
  };

  // ===== VĂN BẢN: tóm tắt, hỏi văn bản, ghi chú cá nhân =====
  function sentences(t) { return String(t || '').replace(/\r/g, '').split(/(?<=[.;:!?])\s+|\n+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 25; }); }
  function words(t) { return plain(t).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(function (w) { return w.length > 2; }); }
  var STOP = {}; 'cua cac nhung duoc trong cho voi khi nay mot cung theo den tai nhu nguoi lam viec thuc hien'.split(' ').forEach(function (w) { STOP[w] = 1; });
  EP.summarize = function (text) {
    var ss = sentences(text); if (ss.length <= 4) return ss; var f = {}; words(text).forEach(function (w) { if (!STOP[w]) f[w] = (f[w] || 0) + 1; });
    var sc = ss.map(function (x, i) { var w = words(x).filter(function (y) { return !STOP[y]; }), s = w.reduce(function (a, y) { return a + (f[y] || 0); }, 0) / Math.sqrt(w.length || 1); return { i: i, x: x, s: s + (i < 2 ? 3 : 0) }; });
    return sc.sort(function (a, b) { return b.s - a.s; }).slice(0, 4).sort(function (a, b) { return a.i - b.i; }).map(function (z) { return z.x; });
  };
  EP.askDoc = function (text, q) {
    var tk = words(q).filter(function (w) { return !STOP[w]; }); if (!tk.length) return []; var out = [];
    sentences(text).forEach(function (x) { var pw = plain(x), n = tk.filter(function (w) { return pw.indexOf(w) >= 0; }).length; if (n) out.push({ x: x, n: n }); });
    return out.sort(function (a, b) { return b.n - a.n; }).slice(0, 5);
  };
  EP.docTools = function (d) {
    var box = h('div', { class: 'card', style: 'background:#fcfaf6' }), tabsEl = h('div', { class: 'chips' }), pane = h('div', { style: 'margin-top:8px' }), cur = 0;
    var facts = [['Đơn vị chủ trì', d.donViChuTri], ['Hạn báo cáo', d.hanBaoCao && UI.fmtDate(d.hanBaoCao)], ['Sản phẩm yêu cầu', d.sanPham]].filter(function (x) { return x[1]; });
    var noText = !d.noiDung || d.noiDung.length < 40;
    function sum() { var el = h('div'); if (facts.length) el.appendChild(h('div', null, facts.map(function (x) { return h('p', { style: 'margin:2px 0' }, h('b', null, x[0] + ': '), x[1]); }))); if (noText) el.appendChild(h('p', { class: 'hint' }, 'Văn bản chưa có nội dung chữ để tóm tắt (chỉ có tệp đính kèm). Dùng “Tiếp nhận tệp” để đọc chữ từ PDF/ảnh.')); else { el.appendChild(h('ul', null, EP.summarize(d.noiDung).map(function (x) { return h('li', null, x); }))); } el.appendChild(h('p', { class: 'hint' }, 'Tóm tắt tự động bằng quy tắc, chạy ngay trên máy, không gửi văn bản ra dịch vụ AI bên ngoài. Cần đối chiếu bản gốc trước khi dùng.')); return el; }
    function ask() { var q = h('input', { type: 'text', placeholder: 'Hỏi: hạn nộp là khi nào? đơn vị nào chủ trì? …' }), res = h('div'), go = function () { res.innerHTML = ''; if (noText) { res.appendChild(h('p', { class: 'hint' }, 'Chưa có nội dung chữ để tìm.')); return; } var r = EP.askDoc(d.noiDung, q.value); if (!r.length) res.appendChild(h('p', { class: 'hint' }, 'Không thấy đoạn nào liên quan. Thử từ khóa khác.')); r.forEach(function (z) { res.appendChild(h('div', { class: 'item', style: 'cursor:default' }, z.x)); }); };
      q.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); }); return h('div', null, h('div', { class: 'row' }, q, h('button', { class: 'btn pri', on: { click: go } }, 'Tìm')), res, h('p', { class: 'hint' }, 'Đây là tìm đoạn liên quan trong văn bản, chưa phải trợ lý AI. Dùng AI bên ngoài với văn bản nội bộ cần được lãnh đạo đồng ý.')); }
    function note() { var ta = h('textarea', { maxlength: 1500, placeholder: 'Ghi nhanh điểm cần trao đổi… (chỉ mình bạn thấy)', style: 'min-height:110px' }), cnt = h('span', { class: 'hint' }, '0/1500'), st = h('span', { class: 'hint' }); ta.addEventListener('input', function () { cnt.textContent = ta.value.length + '/1500'; });
      API.call('getNote', { ref: 'doc:' + d.id }).then(function (n) { if (ta.value === '') ta.value = n.text; cnt.textContent = n.text.length + '/1500'; if (n.at) st.textContent = 'Đã lưu ' + UI.fmtTs(n.at); }, function () {});
      return h('div', null, ta, h('div', { class: 'row', style: 'margin-top:6px' }, cnt, h('div', { class: 'sp' }), st, h('button', { class: 'btn pri', on: { click: function () { EP.run(API.call('saveNote', { ref: 'doc:' + d.id, text: ta.value }), function (n) { st.textContent = n.at ? 'Đã lưu ' + UI.fmtTs(n.at) : 'Đã xóa ghi chú'; }); } } }, 'Lưu ghi chú'))); }
    var T = [['Tóm tắt sẵn', sum], ['Hỏi văn bản', ask], ['Ghi chú cá nhân', note]];
    function sel(i) { cur = i; Array.prototype.forEach.call(tabsEl.children, function (b, k) { b.classList.toggle('on', k === i); }); pane.innerHTML = ''; pane.appendChild(T[i][1]()); }
    T.forEach(function (t, i) { tabsEl.appendChild(h('button', { class: 'chip', on: { click: function () { sel(i); } } }, t[0])); }); box.appendChild(tabsEl); box.appendChild(pane); sel(0); return box;
  };

  // ===== LỊCH CÔNG TÁC TRỰC QUAN =====
  var DOW = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'], DOWL = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  function evKind(e) { var t = plain(e.noiDung); return /hoi nghi|hop |giao ban|tong ket|so ket/.test(t + ' ') ? 'hop' : /kiem tra|giam sat|doan|tiep xuc|khao sat/.test(t) ? 'lam' : 'khac'; }
  var KC = { hop: ['#1D4E89', '#E1ECFA', 'Họp, hội nghị'], lam: ['#1B7F4B', '#DDF3E6', 'Kiểm tra, làm việc'], khac: ['#B45309', '#FFF1C2', 'Công việc khác'] };
  function meetLink(e) { var u = e.hoiNghiUrl || (S.me.config && S.me.config.meetingUrl) || ''; return /^https:\/\//.test(u) ? u : ''; }
  V.calendar = function (el) {
    var iso = EPartyCore.isoDate, add = EPartyCore.addDays, td = iso(new Date()), st = { mode: 'week', anchor: td, inc: false }; el.innerHTML = '';
    var bar = h('div', { class: 'row', style: 'gap:8px;flex-wrap:wrap;margin-bottom:10px' }), legend = h('div', { class: 'row', style: 'gap:12px;flex-wrap:wrap;font-size:.8rem;margin-bottom:8px' }, Object.keys(KC).map(function (k) { return h('span', null, h('i', { style: 'display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:4px;background:' + KC[k][0] }), KC[k][2]); })), body = h('div');
    function monday(d) { var w = (new Date(d + 'T00:00:00').getDay() + 6) % 7; return add(d, -w); }
    function evCard(e) {
      var k = KC[evKind(e)], ml = meetLink(e), isHop = evKind(e) === 'hop';
      return h('div', { class: 'calbox', style: 'color:#10233F;border-left:4px solid ' + k[0] + ';background:' + k[1] + ';border-radius:10px;padding:8px 10px;margin-top:6px;' + (e.status === 'huy' ? 'opacity:.55;text-decoration:line-through' : '') },
        h('div', { style: 'font-size:.78rem;font-weight:700;color:' + k[0] }, [e.buoi, e.gio].filter(Boolean).join(' ') || 'Cả ngày'), h('div', { style: 'font-weight:600;font-size:.92rem;line-height:1.3' }, e.noiDung),
        h('div', { class: 'hint', style: 'margin-top:2px' }, [e.chuTri && 'Chủ trì: ' + e.chuTri, e.diaDiem].filter(Boolean).join(' · ')), e.status === 'bosung' ? UI.chip('Bổ sung', 'blu') : e.status === 'thaydoi' ? UI.chip('Có thay đổi', 'yel') : e.status === 'huy' ? UI.chip('Đã hủy', 'red') : null,
        isHop && e.status !== 'huy' ? (ml ? h('a', { class: 'btn sm blue', href: ml, target: '_blank', rel: 'noopener', style: 'display:inline-block;margin-top:6px;text-decoration:none' }, 'Vào phòng hội nghị số') : h('div', { class: 'hint', style: 'margin-top:4px' }, 'Chưa gắn liên kết phòng hội nghị số (Quản trị → Cấu hình).')) : null);
    }
    function week() {
      var from = monday(st.anchor), to = add(from, 6);
      return API.call('listEvents', { from: from, to: to, includeCancelled: st.inc }).then(function (ev) {
        body.innerHTML = ''; var g = h('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px' });
        for (var i = 0; i < 7; i++) { (function (d) { var isT = d === td, items = ev.filter(function (e) { return e.ngay === d; }), c = h('div', { class: 'calbox', style: 'background:#fff;color:#10233F;border:1px solid ' + (isT ? '#B3122B' : '#E5E1DA') + ';border-radius:14px;padding:8px;min-height:120px' }, h('div', { style: 'display:flex;justify-content:space-between;align-items:center' }, h('b', { style: 'color:' + (isT ? '#B3122B' : '#10233F') }, DOWL[new Date(d + 'T00:00:00').getDay()]), h('span', { class: 'hint' }, d.slice(8) + '/' + d.slice(5, 7)))); if (!items.length) c.appendChild(h('p', { class: 'hint', style: 'margin:10px 0 0' }, 'Không có lịch.')); items.forEach(function (e) { c.appendChild(evCard(e)); }); g.appendChild(c); })(add(from, i)); }
        body.appendChild(h('div', { class: 'hint', style: 'margin-bottom:6px' }, 'Tuần ' + UI.fmtDate(from) + ' – ' + UI.fmtDate(to) + ' · ' + ev.length + ' lịch')); body.appendChild(g);
      }, EP.err);
    }
    function month() {
      var a = new Date(st.anchor + 'T00:00:00'), first = iso(new Date(a.getFullYear(), a.getMonth(), 1)), start = monday(first), end = add(start, 41);
      return API.call('listEvents', { from: start, to: end, includeCancelled: st.inc }).then(function (ev) {
        body.innerHTML = ''; var g = h('div', { style: 'display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px' }); DOW.slice(1).concat(DOW[0]).forEach(function (x) { g.appendChild(h('div', { class: 'hint', style: 'text-align:center;font-weight:700' }, x)); });
        for (var i = 0; i < 42; i++) { (function (d) { var items = ev.filter(function (e) { return e.ngay === d; }), inM = d.slice(0, 7) === first.slice(0, 7), isT = d === td; g.appendChild(h('button', { class: 'calbox', style: 'all:unset;box-sizing:border-box;cursor:pointer;color:#10233F;background:' + (inM ? '#fff' : '#F0ECE4') + ';border:1px solid ' + (isT ? '#B3122B' : '#E5E1DA') + ';border-radius:10px;padding:5px;min-height:62px;display:block', 'aria-label': 'Ngày ' + d + ', ' + items.length + ' lịch', on: { click: function () { st.anchor = d; st.mode = 'week'; draw(); } } }, h('div', { style: 'font-size:.8rem;font-weight:' + (isT ? 800 : 500) + ';color:' + (isT ? '#B3122B' : '#1F2430') }, +d.slice(8)), h('div', { style: 'display:flex;gap:3px;flex-wrap:wrap;margin-top:4px' }, items.slice(0, 6).map(function (e) { return h('i', { style: 'width:8px;height:8px;border-radius:50%;background:' + KC[evKind(e)][0] }); })), items.length ? h('div', { class: 'hint', style: 'font-size:.7rem;margin-top:2px' }, items.length + ' lịch') : null)); })(add(start, i)); }
        body.appendChild(h('div', { class: 'hint', style: 'margin-bottom:6px' }, 'Tháng ' + (a.getMonth() + 1) + '/' + a.getFullYear() + ' · bấm một ngày để xem chi tiết')); body.appendChild(g);
      }, EP.err);
    }
    function draw() {
      bar.innerHTML = ''; var step = st.mode === 'week' ? 7 : 30;
      bar.appendChild(h('button', { class: 'btn', on: { click: function () { st.anchor = st.mode === 'week' ? add(st.anchor, -7) : iso(new Date(new Date(st.anchor + 'T00:00:00').getFullYear(), new Date(st.anchor + 'T00:00:00').getMonth() - 1, 1)); draw(); } } }, '‹')); bar.appendChild(h('button', { class: 'btn', on: { click: function () { st.anchor = td; draw(); } } }, 'Hôm nay'));
      bar.appendChild(h('button', { class: 'btn', on: { click: function () { st.anchor = st.mode === 'week' ? add(st.anchor, 7) : iso(new Date(new Date(st.anchor + 'T00:00:00').getFullYear(), new Date(st.anchor + 'T00:00:00').getMonth() + 1, 1)); draw(); } } }, '›'));
      bar.appendChild(h('button', { class: 'btn' + (st.mode === 'week' ? ' pri' : ''), on: { click: function () { st.mode = 'week'; draw(); } } }, 'Tuần')); bar.appendChild(h('button', { class: 'btn' + (st.mode === 'month' ? ' pri' : ''), on: { click: function () { st.mode = 'month'; draw(); } } }, 'Tháng')); bar.appendChild(h('div', { class: 'sp' }));
      bar.appendChild(h('label', { class: 'hint' }, h('input', { type: 'checkbox', checked: st.inc, on: { change: function (e) { st.inc = e.target.checked; draw(); } } }), ' hiện lịch đã hủy'));
      if (EP.can(['admin', 'chuyenvien', 'vanthu']) && EP.syncModal) bar.appendChild(h('button', { class: 'btn', on: { click: function () { EP.syncModal(draw); } } }, 'Đồng bộ từ Google Sheets'));
      if (EP.can(['admin', 'chuyenvien', 'vanthu', 'thuongtruc', 'ldcq', 'cvcq']) && EP.addEv) bar.appendChild(h('button', { class: 'btn pri', on: { click: function () { EP.addEv(draw); } } }, '＋ Thêm lịch'));
      return st.mode === 'week' ? week() : month();
    }
    el.appendChild(bar); el.appendChild(legend); el.appendChild(body); return draw();
  };

  // ===== MỌI MỤC ĐỀU CÓ BẢNG SỐ LIỆU Ở ĐẦU (dạng dashboard) =====
  function strip(kind, d) {
    var T = d.hub.tasks, R = d.hub.reports, D = d.hub.docs, P = d.hub.petitions || {}, rs = d.recv, tot = rs.sent + rs.read + rs.ack + rs.done, st = d.taskStatus, nm = d.taskStatusNames;
    var kp = function (n, l, cls, to) { return h('button', { class: 'kp ' + (cls || ''), on: { click: function () { if (to) EP.go(to[0], to[1]); } } }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, l)); };
    var box = h('div', { class: 'dash sdash' }), k = h('div', { class: 'dg k' }), ch = null;
    if (kind === 'docs') { k.appendChild(kp(D.month, 'Văn bản gửi trong tháng', 'b')); k.appendChild(kp(D.unreadDeliveries, 'Lượt gửi chưa đọc', '', ['docs', { st: 'unread' }])); k.appendChild(kp(tot ? pct(tot - rs.sent, tot) + '%' : '—', 'Tỷ lệ đã đọc', 'g')); k.appendChild(kp(rs.done, 'Đã thực hiện', 'g')); ch = card('Văn bản 6 tháng', CH.bars(d.docsPerMonth.map(function (x) { return { label: x.m, value: x.n }; }), { label: 'Văn bản theo tháng' })); }
    else if (kind === 'tasks') { k.appendChild(kp(T.total, 'Đã giao', 'b')); k.appendChild(kp(T.doing, 'Đang thực hiện', '')); k.appendChild(kp(d.late, 'Quá hạn', 'r', ['tasks', { f: 'overdue' }])); k.appendChild(kp(d.soon, 'Sắp đến hạn', '', ['tasks', { f: 'dueSoon' }])); k.appendChild(kp(T.done, 'Hoàn thành', 'g')); var items = Object.keys(nm).map(function (x, i) { return { label: nm[x], value: st[x] || 0, color: CH.PAL[i % CH.PAL.length] }; }); ch = card('Theo trạng thái', h('div', { class: 'dn' }, CH.donut(items, T.total, 'nhiệm vụ'), CH.legend(items))); }
    else if (kind === 'reports') { k.appendChild(kp(R.open, 'Yêu cầu đang mở', 'b')); k.appendChild(kp(R.notReported, 'Lượt chưa nộp, nháp, bị trả', 'r', ['reports', { nr: 1 }])); k.appendChild(kp(d.openReq ? pct(d.openReq.stat.approved || 0, d.openReq.stat.total || 0) + '%' : '—', 'Đã duyệt (đợt đang mở)', 'g')); ch = card('Đơn vị cần đôn đốc', d.unitsReport.length ? CH.pills(d.unitsReport.slice(0, 6).map(function (x) { return { label: x.unit, value: x.approved, total: x.total }; })) : h('p', { class: 'hint' }, 'Chưa có đợt báo cáo đang mở.')); }
    else if (kind === 'calendar') { k.appendChild(kp((d.hub.events || []).length, 'Lịch hôm nay', 'b')); k.appendChild(kp(d.hub.eventsWeek, 'Lịch trong tuần', '')); }
    else if (kind === 'petitions') { k.appendChild(kp(P.open != null ? P.open : '—', 'Kiến nghị chưa giải quyết', 'r')); k.appendChild(kp(P.unassigned != null ? P.unassigned : '—', 'Chưa phân công', '')); }
    else if (kind === 'indicators') { k.appendChild(kp(Q(d, 'tasksDone'), 'Nhiệm vụ đã hoàn thành', 'g')); k.appendChild(kp(d.hub.quality && d.hub.quality.onTimeRate != null ? d.hub.quality.onTimeRate + '%' : '—', 'Đúng hạn', 'b')); }
    else if (kind === 'directory') { k.appendChild(kp(d.people.units, 'Đơn vị', 'b')); k.appendChild(kp(d.people.total, 'Tài khoản hoạt động', 'g')); k.appendChild(kp(d.people.unitsWithoutAccount.length, 'Đơn vị chưa có tài khoản', d.people.unitsWithoutAccount.length ? 'r' : '')); }
    box.appendChild(k); if (ch) { var g = h('div', { class: 'dg', style: 'margin-top:10px' }); g.appendChild(ch); box.appendChild(g); } return box;
  }
  function Q(d, key) { return d.hub.quality && d.hub.quality[key] != null ? d.hub.quality[key] : '—'; }
  ['docs', 'tasks', 'reports', 'calendar', 'petitions', 'indicators', 'directory'].forEach(function (kind) {
    var orig = V[kind]; if (!orig) return;
    V[kind] = function (el, q) {
      var r = orig(el, q); if (!EP.isStaff() && !EP.isPH()) return r;
      Promise.all([Promise.resolve(r), API.call('dashboard')]).then(function (x) { var old = el.querySelector(':scope > .sdash'); if (old) old.remove(); el.insertBefore(strip(kind, x[1]), el.firstChild); }, function () {});
      return r;
    };
  });

  // ===== DANH BẠ CÁ NHÂN: tìm, lọc nhóm, bấm gọi, nhắn Zalo =====
  var CG = [['', 'Tất cả'], ['coquan', 'Cơ quan Đảng ủy'], ['thon', 'Thôn'], ['truong', 'Trường học'], ['doanhnghiep', 'Doanh nghiệp'], ['khac', 'Khác']];
  function contactsImport(done) {
    var ta = h('textarea', { rows: 7, placeholder: 'Dán bảng (CSV/Excel) có hàng đầu: Nhóm, Đơn vị, Họ tên, Chức vụ, Điện thoại, Ghi chú' }), out = h('div'), m;
    var map = { 'co quan': 'coquan', 'co quan dang uy': 'coquan', coquan: 'coquan', thon: 'thon', truong: 'truong', 'truong hoc': 'truong', 'doanh nghiep': 'doanhnghiep', doanhnghiep: 'doanhnghiep', khac: 'khac' };
    function rows() { var t = parseCSV(ta.value); if (t.length < 2) throw new Error('Cần hàng tiêu đề và ít nhất một dòng dữ liệu.'); var hd = t[0].map(plain), ix = function (k) { return hd.findIndex(function (x) { return x.indexOf(k) === 0; }); }, c = { g: ix('nhom'), u: ix('don vi'), n: ix('ho'), v: ix('chuc'), p: ix('dien'), t: ix('ghi') }; if (c.n < 0) throw new Error('Thiếu cột Họ tên.'); return t.slice(1).filter(function (r) { return r.join('').trim(); }).map(function (r) { return { group: map[plain(r[c.g] || '')] || 'khac', unit: r[c.u] || '', name: r[c.n] || '', chucVu: r[c.v] || '', phone: r[c.p] || '', note: r[c.t] || '' }; }); }
    function run(dry, mode) { var r; try { r = rows(); } catch (e) { out.innerHTML = ''; out.appendChild(h('p', { class: 'err' }, e.message)); return; } API.call('importContacts', { rows: r, dryRun: dry, mode: mode }).then(function (x) { out.innerHTML = ''; out.appendChild(h('p', null, (dry ? 'Xem trước: ' : 'Đã nhập: ') + x.count + ' mục hợp lệ' + (x.skipped.length ? ', bỏ qua ' + x.skipped.length + ' dòng (' + x.skipped.slice(0, 3).map(function (s) { return 'dòng ' + (s.row + 2) + ': ' + s.why; }).join('; ') + ')' : '') + '.')); if (!dry) { UI.toast('Đã cập nhật danh bạ.'); m.close(); done(); } }, EP.err); }
    m = UI.modal('Nhập danh bạ cá nhân', h('div', null, h('p', { class: 'hint' }, 'Chỉ nhập tên, đơn vị, chức vụ, số điện thoại công tác. Không nhập căn cước, ngày sinh, địa chỉ.'), ta, out, h('div', { class: 'row', style: 'gap:8px;margin-top:10px;flex-wrap:wrap' }, h('button', { class: 'btn', on: { click: function () { run(true); } } }, 'Xem trước'), h('button', { class: 'btn pri', on: { click: function () { if (confirm('Thay toàn bộ danh bạ hiện có bằng bảng này?')) run(false, 'replace'); } } }, 'Thay toàn bộ danh bạ'), h('button', { class: 'btn', on: { click: function () { run(false, 'merge'); } } }, 'Thêm vào danh bạ'))));
  }
  V.directory = function (el, q) {
    return API.call('directory').then(function (l) {
      el.innerHTML = ''; var s = h('input', { type: 'search', placeholder: 'Tìm tên, chức vụ hoặc đơn vị…' }), box = h('div'), tabs = h('div', { class: 'chips' }), cur = '';
      function digits(p) { return String(p || '').replace(/[^\d+]/g, ''); }
      var noPhone = l.filter(function (x) { return !digits(x.phone); }).length;
      if (EP.isStaff() || EP.isPH()) el.appendChild(h('div', { class: 'dash sdash' }, h('div', { class: 'dg k' }, kpi(l.length, 'Cán bộ trong danh bạ', 'b'), kpi(l.length - noPhone, 'Có số điện thoại', 'g'), kpi(noPhone, 'Chưa có số', noPhone ? 'r' : ''))));
      if (EP.can(['admin', 'chuyenvien'])) el.appendChild(h('div', { class: 'row', style: 'margin-bottom:8px' }, h('button', { class: 'btn', on: { click: function () { contactsImport(function () { EP.go('directory'); }); } } }, '⬆ Nhập danh bạ (CSV)')));
      function draw() {
        tabs.innerHTML = ''; CG.forEach(function (g) { var n = l.filter(function (x) { return !g[0] || x.group === g[0]; }).length; if (g[0] && !n) return; tabs.appendChild(h('button', { class: cur === g[0] ? 'on' : '', on: { click: function () { cur = g[0]; draw(); } } }, g[1] + ' (' + n + ')')); });
        box.innerHTML = ''; var qq = plain(s.value), by = {}, order = [];
        l.forEach(function (p) { if (cur && p.group !== cur) return; if (qq && plain(p.name + ' ' + p.chucVu + ' ' + p.unit).indexOf(qq) < 0) return; var k = p.unit || 'Khác'; if (!by[k]) { by[k] = []; order.push(k); } by[k].push(p); });
        if (!order.length) box.appendChild(h('p', { class: 'hint' }, l.length ? 'Không có kết quả phù hợp.' : 'Danh bạ chưa có dữ liệu.'));
        order.forEach(function (k) {
          box.appendChild(h('h3', null, k + ' (' + by[k].length + ')'));
          by[k].forEach(function (p) { var d = digits(p.phone), z = d.replace(/^\+84/, '0'); box.appendChild(h('div', { class: 'call' }, h('div', { class: 'who' }, h('div', { class: 't' }, p.name), h('div', { class: 'hint' }, [p.chucVu, p.phone].filter(Boolean).join(' · ') || 'Chưa có số điện thoại'), p.note ? h('div', { class: 'hint' }, p.note) : null), d ? h('a', { class: 'btn go', href: 'tel:' + d, 'aria-label': 'Gọi ' + p.name }, 'Gọi') : null, d ? h('a', { class: 'btn zl', href: 'https://zalo.me/' + z, target: '_blank', rel: 'noopener', 'aria-label': 'Nhắn Zalo ' + p.name }, 'Zalo') : null)); });
        });
      }
      s.addEventListener('input', draw); el.appendChild(s); el.appendChild(tabs); el.appendChild(box); el.appendChild(h('p', { class: 'hint' }, 'Bấm Gọi để gọi ngay trên điện thoại; Zalo mở cuộc trò chuyện với số đó, hệ thống không tự gửi tin. Chỉ lưu tên, đơn vị, chức vụ, số điện thoại công tác.')); draw();
    });
  };
  function kpi(n, l, cls) { return h('div', { class: 'kp ' + (cls || '') }, h('div', { class: 'n' }, n), h('div', { class: 'l' }, l)); }
  // Tổng quan điều hành chính là dashboard
  V.hub = function (el, q) { var r = V.dashboard(el, q); return Promise.all([Promise.resolve(r), API.call('dashboard')]).then(function (x) { var qa = x[1].hub && x[1].hub.quality; if (qa && EP.qualityCard) { var old = el.querySelector(':scope > .qcard'); if (old) old.remove(); var c = EP.qualityCard(qa); c.classList.add('qcard'); el.appendChild(c); } }); };
})(window);
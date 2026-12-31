/* Vạn Tường eParty – LÕI NGHIỆP VỤ (chạy giống nhau trên Node, trình duyệt và Google Apps Script).
 * Mọi kiểm tra phân quyền nằm ở đây (phía máy chủ). Giao diện chỉ hiển thị, không là lớp bảo vệ.
 * Kho dữ liệu được tiêm vào qua đối tượng store: all(t) / put(t,obj) / del(t,id) / replaceAll(t,rows).
 */
(function (root) {
  'use strict';
  var ROLES = {
    admin: 'Quản trị viên', thuongtruc: 'Thường trực Đảng ủy', lanhdao: 'Ủy viên BTV/BCH',
    vanthu: 'Văn thư', chuyenvien: 'Chuyên viên', bithu: 'Bí thư chi bộ', mttq: 'MTTQ', doanthe: 'Đoàn thể',
    ldcq: 'Lãnh đạo cơ quan, đơn vị (phân hệ)', cvcq: 'Cán bộ cơ quan, đơn vị (phân hệ)'
  };
  var LOAI = { canbo: 'Cán bộ', congchuc: 'Công chức', thon: 'Cán bộ thôn' };
  var STAFF = ['admin', 'thuongtruc', 'lanhdao', 'vanthu', 'chuyenvien'];
  var UNITROLE = ['bithu', 'mttq', 'doanthe'];
  var PHANHE = ['ldcq', 'cvcq']; // phân hệ: cơ quan, đơn vị có bảng điều hành riêng, chỉ thấy việc của đơn vị mình
  var SCOPED = { docs: 1, recv: 1, tasks: 1, events: 1, reqs: 1, subs: 1 };
  var TASK_STATUS = { giao: 'Đã giao', tiepnhan: 'Đã tiếp nhận', trienkhai: 'Đang triển khai', baocao: 'Chờ xem xét kết quả', bosung: 'Yêu cầu bổ sung', hoanthanh: 'Hoàn thành' };
  var RECV_STATUS = { sent: 'Chưa đọc', read: 'Đã đọc', ack: 'Đã xác nhận', done: 'Đã thực hiện' };
  var REPORT_STATUS = { draft: 'Bản nháp', submitted: 'Đã gửi, chờ duyệt', returned: 'Bị trả lại', approved: 'Đã duyệt' };

  // ---------- tiện ích ----------
  function err(msg, code) { var e = new Error(msg); e.userMessage = msg; e.code = code || 'ERR'; return e; }
  var _ctr = 0;
  function uid(p) { _ctr++; return (p || 'id') + '_' + Date.now().toString(36) + _ctr.toString(36) + Math.floor(Math.random() * 1e6).toString(36); }  // chỉ dùng cho mã bản ghi, KHÔNG dùng làm bí mật
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isoDate(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseISO(s) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); if (!m) return null; var d = new Date(+m[1], +m[2] - 1, +m[3]); return (d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3]) ? d : null; }
  function daysBetween(a, b) { return Math.round((parseISO(b) - parseISO(a)) / 864e5); }
  function addDays(s, n) { var d = parseISO(s); d.setDate(d.getDate() + n); return isoDate(d); }
  function norm(s) { return String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/\s+/g, ' ').trim(); }
  function clean(s, max) { s = String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim(); return max ? s.slice(0, max) : s; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function arr(v) { return Array.isArray(v) ? v : (v == null || v === '' ? [] : [v]); }

  // ---------- mật mã: ngẫu nhiên an toàn, SHA-256/SHA-1, HMAC, PBKDF2, TOTP ----------
  function secureHex(nBytes) {
    var g = (typeof globalThis !== 'undefined') ? globalThis : root, out = '', i;
    if (g.crypto && g.crypto.getRandomValues) { var a = new Uint8Array(nBytes); g.crypto.getRandomValues(a); for (i = 0; i < a.length; i++) out += ('0' + a[i].toString(16)).slice(-2); return out; }
    if (typeof require === 'function') { try { return require('crypto').randomBytes(nBytes).toString('hex'); } catch (e) {} }
    if (typeof Utilities !== 'undefined' && Utilities.getUuid) { while (out.length < nBytes * 2) out += Utilities.getUuid().replace(/-/g, ''); return out.slice(0, nBytes * 2); }
    throw new Error('Không có nguồn ngẫu nhiên an toàn trên môi trường này.');
  }
  function toBytes(str) { var utf = unescape(encodeURIComponent(str)), b = [], i; for (i = 0; i < utf.length; i++) b.push(utf.charCodeAt(i)); return b; }
  function hex(bytes) { return bytes.map(function (x) { return ('0' + (x & 255).toString(16)).slice(-2); }).join(''); }
  function fromHex(h) { var o = []; for (var i = 0; i < h.length; i += 2) o.push(parseInt(h.substr(i, 2), 16)); return o; }
  var K256 = (function () { var K = [], p = 2, c = 0; while (c < 64) { var pr = true; for (var q = 2; q * q <= p; q++) if (p % q === 0) { pr = false; break; } if (pr) K[c++] = (Math.pow(p, 1 / 3) % 1) * 4294967296 | 0; p++; } return K; })();
  function sha256b(bytes) {
    function rr(n, x) { return (x >>> n) | (x << (32 - n)); }
    var m = bytes.slice(), l = m.length * 8, i, j; m.push(0x80); while (m.length % 64 !== 56) m.push(0); for (i = 7; i >= 0; i--) m.push(i >= 4 ? 0 : (l >>> (i * 8)) & 255);
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19], w = new Array(64);
    for (var o = 0; o < m.length; o += 64) {
      for (j = 0; j < 16; j++) w[j] = (m[o + j * 4] << 24) | (m[o + j * 4 + 1] << 16) | (m[o + j * 4 + 2] << 8) | m[o + j * 4 + 3];
      for (j = 16; j < 64; j++) { var s0 = rr(7, w[j - 15]) ^ rr(18, w[j - 15]) ^ (w[j - 15] >>> 3), s1 = rr(17, w[j - 2]) ^ rr(19, w[j - 2]) ^ (w[j - 2] >>> 10); w[j] = (w[j - 16] + s0 + w[j - 7] + s1) | 0; }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (j = 0; j < 64; j++) { var S1 = rr(6, e) ^ rr(11, e) ^ rr(25, e), ch = (e & f) ^ (~e & g), t1 = (h + S1 + ch + K256[j] + w[j]) | 0, S0 = rr(2, a) ^ rr(13, a) ^ rr(22, a), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = []; H.forEach(function (x) { out.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); }); return out;
  }
  function sha256(str) { return hex(sha256b(toBytes(str))); }
  function sha1b(bytes) {
    function rl(n, x) { return (x << n) | (x >>> (32 - n)); }
    var m = bytes.slice(), l = m.length * 8, i, j; m.push(0x80); while (m.length % 64 !== 56) m.push(0); for (i = 7; i >= 0; i--) m.push(i >= 4 ? 0 : (l >>> (i * 8)) & 255);
    var H = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476, 0xC3D2E1F0], w = new Array(80);
    for (var o = 0; o < m.length; o += 64) {
      for (j = 0; j < 16; j++) w[j] = (m[o + j * 4] << 24) | (m[o + j * 4 + 1] << 16) | (m[o + j * 4 + 2] << 8) | m[o + j * 4 + 3];
      for (j = 16; j < 80; j++) w[j] = rl(1, w[j - 3] ^ w[j - 8] ^ w[j - 14] ^ w[j - 16]);
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4];
      for (j = 0; j < 80; j++) { var f, k; if (j < 20) { f = (b & c) | (~b & d); k = 0x5A827999; } else if (j < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; } else if (j < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; } else { f = b ^ c ^ d; k = 0xCA62C1D6; } var t = (rl(5, a) + f + e + k + w[j]) | 0; e = d; d = c; c = rl(30, b); b = a; a = t; }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0;
    }
    var out = []; H.forEach(function (x) { out.push((x >>> 24) & 255, (x >>> 16) & 255, (x >>> 8) & 255, x & 255); }); return out;
  }
  function hmac(hashFn, blk, key, msg) { if (key.length > blk) key = hashFn(key); key = key.concat(new Array(blk - key.length).fill(0)); var ip = key.map(function (x) { return x ^ 0x36; }), op = key.map(function (x) { return x ^ 0x5c; }); return hashFn(op.concat(hashFn(ip.concat(msg)))); }
  /** PBKDF2-HMAC-SHA256, một khối 32 byte. Tối ưu: tính trước trạng thái ipad/opad không áp dụng (giữ đơn giản, đúng chuẩn). */
  function pbkdf2(pw, saltHex, rounds) {
    var key = toBytes(pw), salt = fromHex(saltHex).concat([0, 0, 0, 1]), u = hmac(sha256b, 64, key, salt), t = u.slice();
    for (var i = 1; i < rounds; i++) { u = hmac(sha256b, 64, key, u); for (var j = 0; j < 32; j++) t[j] ^= u[j]; }
    return hex(t);
  }
  var DEFAULT_ROUNDS = 10000;
  function newSalt() { return secureHex(16); }
  /** Băm mật khẩu: "p2$vòng$băm". Bản cũ (v1, 300 vòng SHA-256) vẫn xác thực được và tự nâng cấp khi đăng nhập. */
  function hashPw(pw, salt, rounds) { rounds = rounds || DEFAULT_ROUNDS; return 'p2$' + rounds + '$' + pbkdf2(pw, /^[0-9a-f]+$/.test(salt) && salt.length % 2 === 0 ? salt : hex(toBytes(salt)), rounds); }
  function legacyHash(pw, salt) { var h = salt + '|' + pw; for (var i = 0; i < 300; i++) h = sha256(h + salt); return h; }
  function safeEq(a, b) { a = String(a); b = String(b); var d = a.length ^ b.length; for (var i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }
  function verifyPw(pw, u) {
    var h = String(u.passHash || ''); if (h.indexOf('p2$') === 0) { var p = h.split('$'); return { ok: safeEq(hashPw(pw, u.salt, +p[1]), h), legacy: false, rounds: +p[1] }; }
    return { ok: safeEq(legacyHash(pw, u.salt), h), legacy: true };
  }
  var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  function b32enc(bytes) { var bits = '', out = '', i; bytes.forEach(function (b) { bits += ('0000000' + b.toString(2)).slice(-8); }); for (i = 0; i + 5 <= bits.length; i += 5) out += B32[parseInt(bits.substr(i, 5), 2)]; return out; }
  function b32dec(s) { var bits = '', out = [], i; s.replace(/=+$/, '').toUpperCase().split('').forEach(function (c) { var v = B32.indexOf(c); if (v >= 0) bits += ('00000' + v.toString(2)).slice(-5); }); for (i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.substr(i, 8), 2)); return out; }
  function totpAt(secret, step) { var cnt = [0, 0, 0, 0, (step >>> 24) & 255, (step >>> 16) & 255, (step >>> 8) & 255, step & 255], h = hmac(sha1b, 64, b32dec(secret), cnt), o = h[19] & 15, bin = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]; return ('000000' + (bin % 1000000)).slice(-6); }
  /** Trả về số bước (step) khớp, hoặc -1. Cửa sổ ±1 bước (30 giây). */
  function totpCheck(secret, code, nowMs, lastStep) { code = String(code || '').replace(/\s/g, ''); if (!/^\d{6}$/.test(code)) return -1; var st = Math.floor(nowMs / 30000); for (var d = -1; d <= 1; d++) { if (st + d > (lastStep || 0) && safeEq(totpAt(secret, st + d), code)) return st + d; } return -1; }

  // ---------- trích xuất gợi ý từ văn bản (quy tắc, KHÔNG phải OCR/AI) ----------
  function extractMeta(text) {
    text = String(text || '').replace(/\r/g, '');
    var r = { so: '', kyHieu: '', ngay: '', coQuan: '', trichYeu: '', loai: '', donViChuTri: '', noiNhan: [], hanBaoCao: '', sanPham: '', noiDung: '', _ghiChu: 'Gợi ý bằng quy tắc từ văn bản dán vào; văn thư cần kiểm tra lại.' };
    var m = /S[ốo]\s*[:：]?\s*([0-9]+)\s*[-–]\s*([A-ZĐ0-9\/\-]+(?:\/[A-ZĐ0-9\-]+)*)/i.exec(text);
    if (m) { r.so = m[1]; r.kyHieu = m[2]; }
    else { m = /S[ốo]\s*[:：]?\s*([0-9]+)\s*\/\s*([A-ZĐ0-9\-\/]+)/i.exec(text); if (m) { r.so = m[1]; r.kyHieu = m[2]; } }
    m = /ng[àa]y\s+(\d{1,2})\s+th[áa]ng\s+(\d{1,2})\s+n[ăa]m\s+(\d{4})/i.exec(text);
    if (m) r.ngay = m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    else { m = /(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(text); if (m) r.ngay = m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]); }
    var up = /^\s*(ĐẢNG\s+BỘ[^\n]*|ĐẢNG\s+ỦY[^\n]*|ỦY\s+BAN[^\n]*|BAN\s+[^\n]*)$/im.exec(text);
    if (up) r.coQuan = clean(up[1], 120);
    var lines = text.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
    var loai = /^(THÔNG BÁO|KẾ HOẠCH|BÁO CÁO|CÔNG VĂN|NGHỊ QUYẾT|QUYẾT ĐỊNH|KẾT LUẬN|CHƯƠNG TRÌNH|TỜ TRÌNH|HƯỚNG DẪN|ĐỀ ÁN|QUY ĐỊNH|QUY CHẾ)\b/i;
    for (var i = 0; i < lines.length; i++) if (loai.test(lines[i])) { r.loai = loai.exec(lines[i])[1].toUpperCase(); r.trichYeu = lines.slice(i, i + 3).join(' ').replace(/\s+/g, ' ').slice(0, 300); break; }
    m = /(?:V\/v|Về việc)\s*[:：]?\s*([^\n]+)/i.exec(text);
    if (m) { r.trichYeu = clean(m[1], 300); if (!r.loai) r.loai = 'CÔNG VĂN'; }
    m = /(?:chủ trì|giao)\s*[:：]\s*([^\n.;]+)/i.exec(text); if (m) r.donViChuTri = clean(m[1], 120);
    m = /Nơi nhận\s*[:：]?\s*([\s\S]*?)(?:\n\s*\n|T\/M|TM\.|Q\.|KT\.|$)/i.exec(text);
    if (m) r.noiNhan = m[1].split('\n').map(function (x) { return x.replace(/^[\s\-–•*]+/, '').replace(/[;,.]\s*$/, '').trim(); }).filter(function (x) { return x && x.length < 100 && !/^lưu/i.test(x); });
    m = /(?:trước ngày|hạn(?: báo cáo| nộp| hoàn thành)?\s*[:：]?|chậm nhất(?: là)? ngày)\s*(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/i.exec(text);
    if (m) r.hanBaoCao = m[3] + '-' + pad(+m[2]) + '-' + pad(+m[1]);
    m = /(?:báo cáo|gửi|nộp)[^.\n]{0,80}(?:kết quả|danh sách|số liệu|hồ sơ)[^.\n]*/i.exec(text);
    if (m) r.sanPham = clean(m[0], 200);
    r.noiDung = clean(text.slice(0, 1500), 1500);
    return r;
  }

  // ---------- phân tích bảng lịch tuần (Google Sheets) ----------
  var CAL_HEADS = [['thu', ['thu']], ['ngay', ['ngay', 'ngay thang']], ['buoi', ['buoi', 'sang chieu']], ['gio', ['thoi gian', 'gio']], ['noiDung', ['noi dung', 'noi dung lam viec', 'cong viec']], ['chuTri', ['chu tri']], ['diaDiem', ['dia diem']], ['chuanBi', ['co quan chuan bi', 'chuan bi', 'don vi chuan bi']], ['thanhPhan', ['thanh phan', 'thanh phan tham du', 'tham du']], ['ghiChu', ['ghi chu']]];
  function detectCalHeader(row) {
    var map = {}, hits = 0;
    for (var c = 0; c < row.length; c++) {
      var t = norm(row[c]); if (!t) continue;
      for (var k = 0; k < CAL_HEADS.length; k++) { var key = CAL_HEADS[k][0]; if (map[key] != null) continue; if (CAL_HEADS[k][1].indexOf(t) >= 0) { map[key] = c; hits++; break; } }
    }
    return (map.noiDung != null && (map.ngay != null || map.thu != null) && hits >= 3) ? map : null;
  }
  function parseCalDate(txt, defYear, range) {
    var m = /(\d{1,2})\s*[\/\-.]\s*(\d{1,2})(?:\s*[\/\-.]\s*(\d{2,4}))?/.exec(String(txt || ''));
    if (!m) return null;
    var y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : (defYear || new Date().getFullYear());
    var mo = +m[2], d = +m[1]; if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    if (!m[3] && range && range.start && mo === 1 && parseISO(range.start) && parseISO(range.start).getMonth() === 11) y = parseISO(range.start).getFullYear() + 1;
    return y + '-' + pad(mo) + '-' + pad(d);
  }
  /** values: mảng 2 chiều (getValues). Ô gộp trong Google Sheets chỉ có giá trị ở ô đầu, các ô sau rỗng → kế thừa từ dòng trên. */
  function parseWeekGrid(values, opts) {
    opts = opts || {}; var out = [], header = null, cur = { ngay: '', buoi: '', thu: '' }, range = null, year = opts.year || new Date().getFullYear(), warnings = [];
    for (var r = 0; r < values.length; r++) {
      var row = values[r].map(function (x) { return x == null ? '' : (x instanceof Date ? isoDate(x) : String(x).trim()); });
      if (row.every(function (x) { return !x; })) continue;
      var h = detectCalHeader(row); if (h) { header = h; cur = { ngay: '', buoi: '', thu: '' }; continue; }
      var joined = row.join(' ');
      var wk = /tu[aầ]n\s*\d*.*?(\d{1,2}\/\d{1,2}(?:\/\d{4})?)\s*(?:đến|den|-|–)\s*(\d{1,2}\/\d{1,2}(?:\/\d{4})?)/i.exec(joined.normalize('NFC'));
      if (wk && !header) { range = { start: parseCalDate(wk[1], year), end: parseCalDate(wk[2], year) }; continue; }
      if (wk && header && !row[header.noiDung]) { range = { start: parseCalDate(wk[1], year), end: parseCalDate(wk[2], year) }; header = null; continue; }
      if (!header) continue;
      var g = function (k) { return header[k] != null ? row[header[k]] || '' : ''; };
      if (g('ngay') || g('thu')) { var dt = parseCalDate(g('ngay') || g('thu'), year, range); if (dt) { cur.ngay = dt; cur.buoi = ''; } else if (g('ngay')) warnings.push('Dòng ' + (r + 1) + ': không đọc được ngày "' + g('ngay') + '"'); }
      if (g('buoi')) cur.buoi = g('buoi');
      if (!g('noiDung')) continue;
      if (!cur.ngay) { warnings.push('Dòng ' + (r + 1) + ': chưa xác định được ngày'); continue; }
      out.push({ ngay: cur.ngay, buoi: cur.buoi, gio: g('gio'), noiDung: g('noiDung'), chuTri: g('chuTri'), diaDiem: g('diaDiem'), chuanBi: g('chuanBi'), thanhPhan: g('thanhPhan'), ghiChu: g('ghiChu'), _row: r + 1 });
    }
    return { events: out, range: range, warnings: warnings };
  }
  function calKey(e) { return e.ngay + '|' + norm(e.noiDung).replace(/[^a-z0-9 ]/g, '').slice(0, 90); }

  var SOURCES_ALL = { giaoban: 'Hội nghị giao ban', hoinghi: 'Kết luận hội nghị', ketluan: 'Thông báo kết luận', nghiquyet: 'Nghị quyết, kế hoạch, chương trình', chidao: 'Ý kiến chỉ đạo trực tiếp', lamviec: 'Làm việc với chi bộ', kiennghi: 'Kiến nghị, phản ánh từ cơ sở', vanban: 'Văn bản' };

  // ---------- Ngân hàng biểu mẫu (MẪU THAM KHẢO – chuyên viên phải rà soát theo hướng dẫn hiện hành trước khi dùng thật) ----------
  function F(key, label, type, kind, req, extra) { var o = { key: key, label: label, type: type, kind: kind, required: !!req }; if (extra) for (var k in extra) o[k] = extra[k]; return o; }
  var TEMPLATES = [
    { id: 'tpl_xdd_thang', group: 'Xây dựng Đảng', name: 'Báo cáo tháng công tác xây dựng Đảng của chi bộ', periodType: 'thang', fields: [
      F('tong_dv', 'Tổng số đảng viên (hiện có)', 'number', 'nen', true), F('dv_chinhthuc', 'Trong đó đảng viên chính thức', 'number', 'nen'), F('dv_dubi', 'Trong đó đảng viên dự bị', 'number', 'nen'),
      F('ketnap', 'Đảng viên kết nạp trong tháng', 'number', 'phatsinh', true), F('chuyendi', 'Đảng viên chuyển đi, ra khỏi Đảng trong tháng', 'number', 'phatsinh', true), F('chuyenden', 'Đảng viên chuyển đến trong tháng', 'number', 'phatsinh', true),
      F('dv_hien_dien', 'Đảng viên đang có mặt tại địa phương', 'number', 'dinhky'), F('ty_le_dubi', 'Tỷ lệ dự bị trên tổng số (%)', 'formula', 'dinhky', false, { formula: 'dv_dubi / tong_dv * 100' }),
      F('tinhhinh', 'Tình hình tư tưởng, dư luận đáng chú ý', 'text', 'phatsinh'), F('khokhan', 'Khó khăn, vướng mắc, kiến nghị', 'text', 'phatsinh')] },
    { id: 'tpl_sinhhoat', group: 'Sinh hoạt chi bộ', name: 'Báo cáo sinh hoạt chi bộ trong tháng', periodType: 'thang', fields: [
      F('sh_dinhky', 'Chi bộ đã sinh hoạt định kỳ trong tháng', 'yesno', 'dinhky', true), F('sh_chuyende', 'Số buổi sinh hoạt chuyên đề', 'number', 'phatsinh', true), F('dv_thamdu', 'Số đảng viên tham dự sinh hoạt gần nhất', 'number', 'dinhky', true), F('tong_dv', 'Tổng số đảng viên', 'number', 'nen', true),
      F('ty_le_thamdu', 'Tỷ lệ tham dự (%)', 'formula', 'dinhky', false, { formula: 'dv_thamdu / tong_dv * 100' }), F('nd_chinh', 'Nội dung sinh hoạt chính', 'text', 'phatsinh'), F('dv_vangmat_ko_lydo', 'Đảng viên vắng mặt không có lý do', 'number', 'phatsinh'), F('khokhan', 'Khó khăn, vướng mắc', 'text', 'phatsinh')] },
    { id: 'tpl_ptdv_quy', group: 'Phát triển đảng viên', name: 'Báo cáo quý về phát triển đảng viên', periodType: 'quy', fields: [
      F('qc_dv', 'Số quần chúng ưu tú được cảm tình Đảng', 'number', 'phatsinh', true), F('doi_tuong', 'Đối tượng đang bồi dưỡng kết nạp', 'number', 'dinhky', true), F('ketnap', 'Kết nạp trong quý', 'number', 'phatsinh', true), F('chinhthuc', 'Công nhận đảng viên chính thức trong quý', 'number', 'phatsinh', true), F('chitieu_nam', 'Chỉ tiêu kết nạp cả năm được giao', 'number', 'nen'),
      F('ty_le_chitieu', 'Mức đạt chỉ tiêu năm (%)', 'formula', 'dinhky', false, { formula: 'ketnap / chitieu_nam * 100' }), F('khokhan', 'Khó khăn, giải pháp', 'text', 'phatsinh')] },
    { id: 'tpl_ktgs_quy', group: 'Kiểm tra, giám sát', name: 'Báo cáo quý về kiểm tra, giám sát của chi bộ', periodType: 'quy', fields: [
      F('co_ktgs', 'Chi bộ có thực hiện kiểm tra, giám sát trong quý', 'yesno', 'dinhky', true), F('so_ktgs', 'Số cuộc kiểm tra, giám sát', 'number', 'phatsinh', true), F('so_dv_kt', 'Số đảng viên được kiểm tra, giám sát', 'number', 'phatsinh'), F('so_vipham', 'Số trường hợp có dấu hiệu vi phạm', 'number', 'phatsinh', true), F('da_xuly', 'Số trường hợp đã xử lý', 'number', 'phatsinh'), F('noidung', 'Nội dung, kết quả chính', 'text', 'phatsinh')] },
    { id: 'tpl_mttq_thang', group: 'Mặt trận', name: 'Báo cáo tháng công tác Mặt trận ở khu dân cư', periodType: 'thang', fields: [
      F('hop_nhandan', 'Số cuộc họp, đối thoại với nhân dân', 'number', 'phatsinh', true), F('nguoi_thamdu', 'Số lượt người tham dự', 'number', 'phatsinh'), F('phananh', 'Số ý kiến, phản ánh của nhân dân tiếp nhận', 'number', 'phatsinh', true), F('phananh_xuly', 'Số ý kiến đã giải quyết/trả lời', 'number', 'phatsinh', true),
      F('ty_le_xuly', 'Tỷ lệ ý kiến đã giải quyết (%)', 'formula', 'dinhky', false, { formula: 'phananh_xuly / phananh * 100' }), F('phongtrao', 'Phong trào, cuộc vận động đang triển khai', 'text', 'dinhky'), F('khokhan', 'Khó khăn, kiến nghị', 'text', 'phatsinh')] },
    { id: 'tpl_doanthe_quy', group: 'Đoàn thể', name: 'Báo cáo quý của tổ chức đoàn thể', periodType: 'quy', fields: [
      F('hv_tong', 'Tổng số đoàn viên/hội viên', 'number', 'nen', true), F('hv_moi', 'Kết nạp mới trong quý', 'number', 'phatsinh', true), F('sinhhoat', 'Số buổi sinh hoạt trong quý', 'number', 'phatsinh', true), F('hoatdong', 'Hoạt động nổi bật', 'text', 'phatsinh'), F('khokhan', 'Khó khăn, kiến nghị', 'text', 'phatsinh')] },
    { id: 'tpl_nam_chibo', group: 'Báo cáo năm', name: 'Báo cáo tổng kết năm của chi bộ (số liệu)', periodType: 'nam', fields: [
      F('tong_dv', 'Tổng số đảng viên cuối năm', 'number', 'nen', true), F('ketnap', 'Kết nạp trong năm', 'number', 'phatsinh', true), F('khenthuong', 'Đảng viên được khen thưởng', 'number', 'phatsinh'), F('kyluat', 'Đảng viên bị kỷ luật', 'number', 'phatsinh', true), F('hoanthanh_xs', 'Đảng viên hoàn thành xuất sắc nhiệm vụ', 'number', 'phatsinh', true), F('hoanthanh_tot', 'Đảng viên hoàn thành tốt nhiệm vụ', 'number', 'phatsinh', true), F('hoanthanh', 'Đảng viên hoàn thành nhiệm vụ', 'number', 'phatsinh', true), F('khongthanh', 'Đảng viên không hoàn thành nhiệm vụ', 'number', 'phatsinh', true), F('xeploai_cb', 'Xếp loại chất lượng chi bộ (tự đánh giá)', 'select', 'phatsinh', true, { options: ['Hoàn thành xuất sắc nhiệm vụ', 'Hoàn thành tốt nhiệm vụ', 'Hoàn thành nhiệm vụ', 'Không hoàn thành nhiệm vụ'] }), F('uu_diem', 'Ưu điểm, hạn chế chính', 'text', 'phatsinh')] },
    { id: 'tpl_chuyende', group: 'Chuyên đề', name: 'Phiếu báo cáo nhanh theo chuyên đề', periodType: 'chuyende', fields: [F('ketqua', 'Mức độ hoàn thành', 'select', 'phatsinh', true, { options: ['Chưa triển khai', 'Đang triển khai', 'Đã hoàn thành'] }), F('so_lieu', 'Số liệu chính', 'number', 'phatsinh'), F('noidung', 'Nội dung báo cáo', 'text', 'phatsinh', true), F('tai_lieu', 'Tài liệu kèm theo', 'file', 'phatsinh')] },
    { id: 'tpl_dotxuat', group: 'Đột xuất', name: 'Báo cáo đột xuất / tình hình phát sinh', periodType: 'dotxuat', fields: [F('thoidiem', 'Thời điểm xảy ra', 'date', 'phatsinh', true), F('diadiem', 'Địa điểm', 'text', 'phatsinh', true), F('noidung', 'Nội dung sự việc', 'text', 'phatsinh', true), F('bienphap', 'Biện pháp đã xử lý', 'text', 'phatsinh'), F('dexuat', 'Đề xuất, kiến nghị', 'text', 'phatsinh'), F('hinh_anh', 'Hình ảnh, tài liệu', 'file', 'phatsinh')] }
  ];
  // ---------- ứng dụng ----------
  function create(store, opts) {
    opts = opts || {};
    var nowFn = opts.now || function () { return new Date(); };
    function today() { return isoDate(nowFn()); }
    function stamp() { var d = nowFn(); return isoDate(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()); }
    var CUR = null; // đơn vị của người dùng phân hệ đang gọi (null = không giới hạn)
    var raw = function (t) { return store.all(t); };
    function rawBy(t, id) { var a = raw(t); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
    function inScope(t, r, X) {
      var ids = function (v) { return Array.isArray(v) ? v : []; };
      if (t === 'docs') return r.owner === X || ids(r.recipients).indexOf(X) >= 0;
      if (t === 'tasks') return r.owner === X || r.chuTri === X || ids(r.phoiHop).indexOf(X) >= 0;
      if (t === 'events') return r.owner === X || !ids(r.unitIds).length && !r.owner || ids(r.unitIds).indexOf(X) >= 0;
      if (t === 'reqs') return r.owner === X || ids(r.unitIds).indexOf(X) >= 0;
      if (t === 'recv') { var d = rawBy('docs', r.docId); return r.unitId === X || !!(d && d.owner === X); }
      if (t === 'subs') { var q = rawBy('reqs', r.reqId); return r.unitId === X || !!(q && q.owner === X); }
      return true;
    }
    var T = function (t) { var rows = store.all(t); if (CUR === null || !SCOPED[t]) return rows; return rows.filter(function (r) { return inScope(t, r, CUR); }); };
    function byId(t, id) { var a = T(t); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
    function must(t, id, msg) { var o = byId(t, id); if (!o) throw err(msg || 'Không tìm thấy dữ liệu.', 'NOTFOUND'); return o; }
    function audit(u, action, detail) { store.put('audit', { id: uid('a'), ts: stamp(), userId: u ? u.id : '', user: u ? u.username : '', action: action, detail: clean(detail, 300) }); }
    function notify(userIds, text, link) { arr(userIds).forEach(function (id) { var nu = id && byId('users', id); if (id && !(nu && nu.notifOn === false)) store.put('notifs', { id: uid('n'), userId: id, text: clean(text, 200), link: link || '', ts: stamp(), read: false }); }); }
    function usersOfUnit(unitId, roles) { return T('users').filter(function (x) { return x.active !== false && x.unitId === unitId && (!roles || roles.indexOf(x.role) >= 0); }).map(function (x) { return x.id; }); }
    function usersOfRoles(roles) { return T('users').filter(function (x) { return x.active !== false && roles.indexOf(x.role) >= 0; }).map(function (x) { return x.id; }); }
    var isStaff = function (u) { return STAFF.indexOf(u.role) >= 0; };
    var isPH = function (u) { return PHANHE.indexOf(u.role) >= 0; };
    var unitLike = function (u) { return UNITROLE.indexOf(u.role) >= 0 || isPH(u); };
    var ownerView = function (u, r) { return isStaff(u) || (isPH(u) && r.owner === u.unitId); };
    var ownerOf = function (u) { return isPH(u) ? u.unitId : ''; };
    var isUnit = function (u) { return UNITROLE.indexOf(u.role) >= 0; };
    function need(u, roles, msg) { if (roles.indexOf(u.role) < 0) throw err(msg || 'Tài khoản không có quyền thực hiện thao tác này.', 'FORBIDDEN'); }
    function pubUser(x) { return { id: x.id, username: x.username, name: x.name, role: x.role, roleName: ROLES[x.role], unitId: x.unitId || '', active: x.active !== false, mustChange: !!x.mustChange, loai: x.loai || '', loaiName: LOAI[x.loai] || '', chucVu: x.chucVu || '', dienThoai: x.dienThoai || '', maCB: x.maCB || '', totp: !!(x.totp && x.totp.enabled), must2fa: must2fa(x), notifOn: x.notifOn !== false }; }
    function must2fa(x) { var c = byId('config', 'require2fa'); return !!(c && c.value && c.value.split(',').indexOf(x.role) >= 0 && !(x.totp && x.totp.enabled)); }
    function unitName(id) { var u = byId('units', id); return u ? u.name : id; }

    // ---- phiên ----
    var LOCK = { max: 5, ms: 15 * 60000 };
    function tokenId(tok) { return sha256('tok|' + tok); }   // chỉ lưu băm của mã phiên: lộ Sheet không lộ phiên đang mở
    function login(username, pw, code) {
      username = clean(username, 60).toLowerCase(); var fails = T('fails'), f = null;
      for (var i = 0; i < fails.length; i++) if (fails[i].id === username) f = fails[i];
      if (f && f.until && Date.parse(f.until) > nowFn().getTime()) throw err('Tài khoản tạm khóa do nhập sai nhiều lần. Thử lại sau ít phút.', 'LOCKED');
      var u = T('users').filter(function (x) { return x.username === username; })[0], v = u && u.active !== false ? verifyPw(String(pw || ''), u) : { ok: false };
      if (!u) verifyPw(String(pw || ''), { salt: 'x', passHash: 'p2$' + DEFAULT_ROUNDS + '$x' });   // làm chậm đều để không lộ tài khoản có tồn tại hay không
      function failed() { f = f || { id: username, n: 0 }; f.n++; if (f.n >= LOCK.max) { f.until = new Date(nowFn().getTime() + LOCK.ms).toISOString(); f.n = 0; } store.put('fails', f); audit(null, 'login_fail', username); }
      if (!u || !v.ok) { failed(); throw err('Tên đăng nhập hoặc mật khẩu không đúng.', 'AUTH'); }
      if (u.totp && u.totp.enabled) {
        if (!code) { var e2 = err('Nhập mã xác thực 6 số từ ứng dụng Authenticator.', 'NEED2FA'); throw e2; }
        var st = totpCheck(u.totp.secret, code, nowFn().getTime(), u.totp.last); if (st < 0) { failed(); throw err('Mã xác thực không đúng hoặc đã hết hạn.', 'AUTH'); } u.totp.last = st;
      }
      if (v.legacy || (v.rounds && v.rounds < DEFAULT_ROUNDS && !opts.keepRounds)) { u.salt = newSalt(); u.passHash = hashPw(String(pw), u.salt, opts.rounds); }
      store.put('users', u); if (f) store.del('fails', f.id);
      var tok = secureHex(32); var exp = new Date(nowFn().getTime() + 8 * 3600000).toISOString();
      store.put('sessions', { id: tokenId(tok), userId: u.id, exp: exp }); audit(u, 'login', ''); return { token: tok, user: pubUser(u) };
    }
    function auth(token) {
      var s = token ? byId('sessions', tokenId(String(token))) : null;
      if (!s || Date.parse(s.exp) < nowFn().getTime()) { throw err('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'AUTH'); }
      var u = byId('users', s.userId); if (!u || u.active === false) throw err('Tài khoản đã bị khóa.', 'AUTH');
      return u;
    }

    var A = {};  // các hàm nghiệp vụ: A.tên(u, args)

    // ===== Tài khoản & quản trị =====
    A.me = function (u) { return { user: pubUser(u), unitName: unitName(u.unitId), roles: ROLES, config: publicConfig() }; };
    A.changePassword = function (u, a) {
      if (!verifyPw(String(a.old || ''), u).ok) throw err('Mật khẩu hiện tại không đúng.');
      var p = String(a.pw || ''); if (p.length < 8 || !/[a-zA-Z]/.test(p) || !/\d/.test(p)) throw err('Mật khẩu mới cần ít nhất 8 ký tự, gồm chữ và số.');
      if (p === a.old) throw err('Mật khẩu mới phải khác mật khẩu cũ.');
      u.salt = newSalt(); u.passHash = hashPw(p, u.salt, opts.rounds); u.mustChange = false; store.put('users', u); revokeSessions(u.id, true); audit(u, 'change_pw', ''); return { ok: true };
    };
    // ---- xác thực hai lớp (TOTP, tương thích Google/Microsoft Authenticator) ----
    A.totpSetup = function (u) {
      if (u.totp && u.totp.enabled) throw err('Xác thực hai lớp đã được bật.');
      var secret = b32enc(fromHex(secureHex(20))); u.totp = { enabled: false, pending: secret, last: 0 }; store.put('users', u);
      var org = (byId('config', 'orgName') || {}).value || 'eParty'; return { secret: secret, uri: 'otpauth://totp/' + encodeURIComponent('eParty:' + u.username) + '?secret=' + secret + '&issuer=' + encodeURIComponent('eParty ' + org) + '&digits=6&period=30' };
    };
    A.totpEnable = function (u, a) {
      if (!u.totp || !u.totp.pending) throw err('Hãy bấm “Cài đặt xác thực hai lớp” trước.'); var st = totpCheck(u.totp.pending, a.code, nowFn().getTime(), 0); if (st < 0) throw err('Mã xác thực không đúng. Kiểm tra giờ trên điện thoại.');
      u.totp = { enabled: true, secret: u.totp.pending, last: st }; store.put('users', u); audit(u, 'totp_enable', ''); return pubUser(u);
    };
    A.totpDisable = function (u, a) {
      if (must2fa({ role: u.role, totp: null })) throw err('Vai trò của bạn bắt buộc dùng xác thực hai lớp, không thể tắt.');
      if (!u.totp || !u.totp.enabled) throw err('Chưa bật xác thực hai lớp.'); if (!verifyPw(String(a.password || ''), u).ok) throw err('Mật khẩu không đúng.');
      if (totpCheck(u.totp.secret, a.code, nowFn().getTime(), u.totp.last) < 0) throw err('Mã xác thực không đúng.'); u.totp = null; store.put('users', u); audit(u, 'totp_disable', ''); return pubUser(u);
    };
    A.resetTotp = function (u, a) { need(u, ['admin']); var x = must('users', a.id); x.totp = null; store.put('users', x); revokeSessions(x.id); audit(u, 'totp_reset', x.username); return pubUser(x); };
    A.listUsers = function (u) { need(u, ['admin']); return T('users').map(pubUser); };
    A.saveUser = function (u, a) {
      need(u, ['admin']); var role = a.role; if (!ROLES[role]) throw err('Vai trò không hợp lệ.');
      var name = clean(a.name, 80), un = clean(a.username, 40).toLowerCase(); if (!name || !/^[a-z0-9._-]{3,40}$/.test(un)) throw err('Tên đăng nhập 3–40 ký tự (chữ thường, số, . _ -) và phải có họ tên.');
      if ((UNITROLE.indexOf(role) >= 0 || PHANHE.indexOf(role) >= 0) && !byId('units', a.unitId)) throw err('Vai trò cấp cơ sở phải gắn với một đơn vị.');
      var ex = a.id ? must('users', a.id) : null;
      if (!ex && T('users').some(function (x) { return x.username === un; })) throw err('Tên đăng nhập đã tồn tại.');
      if (ex && ex.username !== un && T('users').some(function (x) { return x.username === un; })) throw err('Tên đăng nhập đã tồn tại.');
      var o = ex || { id: uid('u'), active: true };
      o.username = un; o.name = name; o.role = role; o.unitId = a.unitId || ''; if (a.loai !== undefined) o.loai = LOAI[a.loai] ? a.loai : ''; if (a.chucVu !== undefined) o.chucVu = clean(a.chucVu, 80); if (a.dienThoai !== undefined) o.dienThoai = clean(a.dienThoai, 20); if (a.maCB !== undefined) o.maCB = clean(a.maCB, 20);
      if (!ex || a.password) { var pw = String(a.password || ''); if (pw.length < 8) throw err('Mật khẩu ban đầu cần ít nhất 8 ký tự.'); o.salt = newSalt(); o.passHash = hashPw(pw, o.salt, opts.rounds); o.mustChange = true; }
      store.put('users', o); if (ex) revokeSessions(o.id); audit(u, ex ? 'user_update' : 'user_create', un + '/' + role); return pubUser(o);
    };
    var curTokId = null;   // phiên đang gọi (để đổi mật khẩu không đá chính phiên này)
    function revokeSessions(userId, keepCurrent) { T('sessions').forEach(function (s) { if (s.userId === userId && !(keepCurrent && s.id === curTokId)) store.del('sessions', s.id); }); }
    A.setUserActive = function (u, a) { need(u, ['admin']); var x = must('users', a.id); if (x.id === u.id) throw err('Không thể tự khóa chính mình.'); x.active = !!a.active; store.put('users', x); if (!x.active) revokeSessions(x.id); audit(u, 'user_active', x.username + '=' + x.active); return pubUser(x); };
    function publicConfig() { var c = {}; T('config').forEach(function (x) { c[x.id] = x.value; }); return c; }
    A.getConfig = function (u) { return publicConfig(); };
    A.setConfig = function (u, a) { need(u, ['admin']); Object.keys(a.values || {}).forEach(function (k) { store.put('config', { id: clean(k, 40), value: clean(a.values[k], 500) }); }); audit(u, 'config', Object.keys(a.values || {}).join(',')); return publicConfig(); };
    A.auditLog = function (u, a) { need(u, ['admin']); return T('audit').slice(-(a && a.limit || 200)).reverse(); };

    // ===== Danh mục đơn vị, nhóm nơi nhận, danh bạ =====
    A.listUnits = function (u) { return T('units'); };
    A.saveUnit = function (u, a) { need(u, ['admin', 'chuyenvien']); var o = a.id ? must('units', a.id) : { id: uid('un') }; o.name = clean(a.name, 100); o.kind = a.kind || 'chibo'; o.phone = clean(a.phone, 20); o.contact = clean(a.contact, 80); if (!o.name) throw err('Thiếu tên đơn vị.'); store.put('units', o); audit(u, 'unit_save', o.name); return o; };
    A.listGroups = function (u) { need(u, ['admin', 'vanthu', 'chuyenvien', 'thuongtruc']); return T('groups'); };
    A.saveGroup = function (u, a) { need(u, ['admin', 'vanthu', 'chuyenvien']); var o = a.id ? must('groups', a.id) : { id: uid('g') }; o.name = clean(a.name, 80); o.unitIds = arr(a.unitIds).filter(function (id) { return byId('units', id); }); if (!o.name || !o.unitIds.length) throw err('Nhóm cần có tên và ít nhất một đơn vị.'); store.put('groups', o); audit(u, 'group_save', o.name); return o; };
    var CGROUPS = { coquan: 'Cán bộ cơ quan Đảng ủy', thon: 'Chi bộ thôn', truong: 'Chi bộ, đảng bộ trường học', doanhnghiep: 'Doanh nghiệp, ngân hàng', khac: 'Chi bộ, cơ quan khác' };
    A.directory = function (u) {
      var cs = store.all('contacts');
      if (cs.length) return cs.slice().sort(function (a, b) { return (a.ord || 0) - (b.ord || 0); }).map(function (c) { return { id: c.id, group: c.group, groupName: CGROUPS[c.group] || 'Khác', name: c.name, chucVu: c.chucVu || '', unit: c.unit || '', phone: c.phone || '', note: c.note || '' }; });
      return T('users').filter(function (x) { return x.active !== false && x.role !== 'admin'; }).map(function (x) { return { id: x.id, group: 'coquan', groupName: CGROUPS.coquan, name: x.name, chucVu: x.chucVu || '', unit: x.unitId ? unitName(x.unitId) : '', phone: x.dienThoai || '', note: '' }; });
    };
    A.importContacts = function (u, a) {
      need(u, ['admin', 'chuyenvien'], 'Chỉ quản trị hoặc chuyên viên được nhập danh bạ.');
      var rows = Array.isArray(a.rows) ? a.rows : []; if (!rows.length || rows.length > 400) throw err('Danh bạ nhập mỗi lần từ 1 đến 400 dòng.');
      var planned = [], skipped = [];
      rows.forEach(function (r, i) {
        var name = clean(r.name, 80), grp = CGROUPS[r.group] ? r.group : 'khac', ph = String(r.phone || '').replace(/[^\d+]/g, '');
        if (!name) return skipped.push({ row: i, why: 'Thiếu họ tên.' });
        if (ph && (ph.replace(/\D/g, '').length < 8 || ph.replace(/\D/g, '').length > 11)) return skipped.push({ row: i, name: name, why: 'Số điện thoại không hợp lệ.' });
        planned.push({ id: uid('ct'), ord: i, group: grp, unit: clean(r.unit, 120), name: name, chucVu: clean(r.chucVu, 200), phone: ph, note: clean(r.note, 200) });
      });
      if (!a.dryRun) { if (a.mode !== 'merge') store.replaceAll('contacts', []); planned.forEach(function (c) { store.put('contacts', c); }); audit(u, 'importContacts', '', planned.length + ' mục'); }
      return { planned: planned.slice(0, 20), count: planned.length, skipped: skipped, dryRun: !!a.dryRun };
    };

    // ===== eParty Office: văn bản =====
    A.extractMeta = function (u, a) { need(u, ['admin', 'vanthu', 'chuyenvien']); return extractMeta(a.text); };
    function docKey(d) { return norm(d.so + '|' + d.kyHieu + '|' + d.ngay); }
    function sameIssuer(a, b) { return !a.coQuan || !b.coQuan || norm(a.coQuan) === norm(b.coQuan); }
    A.createDoc = function (u, a) {
      need(u, ['admin', 'vanthu', 'chuyenvien'].concat(PHANHE), 'Chỉ Văn thư/Chuyên viên được gửi văn bản.');
      var d = { id: uid('d'), owner: ownerOf(u), so: clean(a.so, 20), kyHieu: clean(a.kyHieu, 40), ngay: clean(a.ngay, 10), coQuan: clean(a.coQuan, 120), trichYeu: clean(a.trichYeu, 400), loai: clean(a.loai, 40), linhVuc: clean(a.linhVuc, 60), donViChuTri: clean(a.donViChuTri, 120), noiDung: clean(a.noiDung, 3000), hanBaoCao: clean(a.hanBaoCao, 10), sanPham: clean(a.sanPham, 200), files: arr(a.files).slice(0, 10).map(function (f) { return { name: clean(f.name, 120), ref: clean(f.ref, 200), size: +f.size || 0 }; }), createdBy: u.id, createdAt: stamp() };
      if (!d.trichYeu) throw err('Cần có trích yếu văn bản.');
      if (d.ngay && !parseISO(d.ngay)) throw err('Ngày ban hành không hợp lệ.');
      var units = {}; arr(a.unitIds).forEach(function (id) { if (byId('units', id)) units[id] = 1; }); arr(a.groupIds).forEach(function (gid) { var g = byId('groups', gid); if (g) g.unitIds.forEach(function (id) { units[id] = 1; }); });
      d.recipients = Object.keys(units); if (!d.recipients.length) throw err('Chưa chọn nơi nhận.');
      if (d.so || d.kyHieu) { var k = docKey(d); var dup = T('docs').filter(function (x) { return (x.so || x.kyHieu) && docKey(x) === k && sameIssuer(x, d); })[0]; if (dup && !a.allowDuplicate) { var e = err('Văn bản này đã được gửi trước đó (số ' + dup.so + '/' + dup.kyHieu + ', ngày ' + dup.ngay + '). Không gửi trùng.', 'DUPLICATE'); e.dupId = dup.id; throw e; } }
      store.put('docs', d);
      d.recipients.forEach(function (id) { store.put('recv', { id: d.id + ':' + id, docId: d.id, unitId: id, status: 'sent', readAt: '', ackAt: '', doneAt: '', readBy: '' }); notify(usersOfUnit(id), 'Văn bản mới: ' + d.trichYeu, 'doc:' + d.id); });
      audit(u, 'doc_create', d.so + '/' + d.kyHieu + ' → ' + d.recipients.length + ' đơn vị'); return docOut(u, d);
    };
    function docVisible(u, d) { return isStaff(u) || (unitLike(u) && (d.owner === u.unitId || d.recipients.indexOf(u.unitId) >= 0)); }
    function docOut(u, d) {
      var rv = T('recv').filter(function (x) { return x.docId === d.id; }); var o = clone(d);
      if (isPH(u) && !ownerView(u, d)) rv = rv.filter(function (x) { return x.unitId === u.unitId; });
      if (ownerView(u, d)) { o.recv = rv.map(function (x) { return { unitId: x.unitId, unit: unitName(x.unitId), status: x.status, readAt: x.readAt, ackAt: x.ackAt, doneAt: x.doneAt }; }); o.stat = { total: rv.length, read: rv.filter(function (x) { return x.status !== 'sent'; }).length, ack: rv.filter(function (x) { return x.status === 'ack' || x.status === 'done'; }).length, done: rv.filter(function (x) { return x.status === 'done'; }).length }; }
      if (!isStaff(u)) { var m = rv.filter(function (x) { return x.unitId === u.unitId; })[0]; o.my = m ? { status: m.status, readAt: m.readAt, ackAt: m.ackAt, doneAt: m.doneAt } : null; if (!ownerView(u, d)) delete o.recipients; }
      o.tasks = T('tasks').filter(function (t) { return t.sourceRef === d.id && taskVisible(u, t); }).map(function (t) { return { id: t.id, ma: t.ma }; });
      return o;
    }
    A.listDocs = function (u, a) {
      a = a || {}; var q = norm(a.q), res = T('docs').filter(function (d) { return docVisible(u, d); });
      if (q) res = res.filter(function (d) { return norm([d.so, d.kyHieu, d.coQuan, d.trichYeu, d.loai, d.linhVuc, d.noiDung, d.ngay].join(' ')).indexOf(q) >= 0; });
      if (a.loai) res = res.filter(function (d) { return d.loai === a.loai; });
      if (a.from) res = res.filter(function (d) { return d.ngay >= a.from; }); if (a.to) res = res.filter(function (d) { return d.ngay <= a.to; });
      if (a.status && isUnit(u)) res = res.filter(function (d) { var m = T('recv').filter(function (x) { return x.docId === d.id && x.unitId === u.unitId; })[0]; return m && m.status === a.status; });
      if (a.status === 'unread' && isStaff(u)) res = res.filter(function (d) { return T('recv').some(function (x) { return x.docId === d.id && x.status === 'sent'; }); });
      res.sort(function (x, y) { return (y.createdAt || '').localeCompare(x.createdAt || ''); });
      return res.slice(0, a.limit || 200).map(function (d) { return docOut(u, d); });
    };
    A.getDoc = function (u, a) { var d = must('docs', a.id); if (!docVisible(u, d)) throw err('Không có quyền xem văn bản này.', 'FORBIDDEN'); return docOut(u, d); };
    A.docProgress = function (u, a) {
      need(u, UNITROLE.concat(PHANHE), 'Chỉ đơn vị nhận văn bản mới cập nhật tình trạng tiếp nhận.');
      var d = must('docs', a.id); var rv = byId('recv', d.id + ':' + u.unitId); if (!rv) throw err('Văn bản không gửi đến đơn vị của bạn.', 'FORBIDDEN');
      var order = ['sent', 'read', 'ack', 'done'], to = a.to; if (order.indexOf(to) < 0) throw err('Trạng thái không hợp lệ.');
      if (order.indexOf(to) <= order.indexOf(rv.status)) return docOut(u, d);
      if (to === 'done' && rv.status === 'sent') to = 'done';
      rv.status = to; var n = stamp(); if (!rv.readAt) { rv.readAt = n; rv.readBy = u.id; } if ((to === 'ack' || to === 'done') && !rv.ackAt) rv.ackAt = n; if (to === 'done') rv.doneAt = n;
      store.put('recv', rv); audit(u, 'doc_' + to, d.id); return docOut(u, d);
    };

    // ===== eParty Task =====
    var SOURCES = SOURCES_ALL;
    function taskVisible(u, t) { if (isStaff(u)) return true; return unitLike(u) && (t.owner === u.unitId || t.chuTri === u.unitId || arr(t.phoiHop).indexOf(u.unitId) >= 0); }
    function derive(t) {
      var o = clone(t); o.statusName = TASK_STATUS[t.status]; o.chuTriName = unitName(t.chuTri); o.phoiHopNames = arr(t.phoiHop).map(unitName); o.phuTrachName = (byId('users', t.phuTrach) || {}).name || '';
      var td = today(); o.overdue = t.status !== 'hoanthanh' && t.han && t.han < td; o.dueSoon = !o.overdue && t.status !== 'hoanthanh' && t.han && daysBetween(td, t.han) <= 3; o.daysLeft = t.han ? daysBetween(td, t.han) : null;
      o.waiting = t.status === 'baocao'; return o;
    }
    A.createTask = function (u, a) {
      need(u, ['admin', 'thuongtruc', 'chuyenvien'].concat(PHANHE), 'Chỉ Thường trực/Chuyên viên được giao nhiệm vụ.');
      var nd = clean(a.noiDung, 1500); if (!nd) throw err('Thiếu nội dung chỉ đạo.'); if (!byId('units', a.chuTri)) throw err('Chưa chọn cơ quan/đơn vị chủ trì.');
      if (!a.han || !parseISO(a.han)) throw err('Thiếu thời hạn hợp lệ.'); var ng = a.ngayGiao || today(); if (a.han < ng) throw err('Thời hạn không thể trước ngày giao.');
      if (a.sourceRef && a.source === 'vanban') { must('docs', a.sourceRef, 'Văn bản nguồn không tồn tại.'); }
      var dupe = T('tasks').filter(function (t) { return a.sourceRef && t.sourceRef === a.sourceRef && t.chuTri === a.chuTri && norm(t.noiDung) === norm(nd); })[0]; if (dupe) throw err('Nhiệm vụ này đã được tạo từ cùng nguồn cho đơn vị này (' + dupe.ma + ').', 'DUPLICATE');
      var n = raw('tasks').length + 1, ma = 'NV-' + ng.slice(0, 4) + '-' + ('000' + n).slice(-3);
      var t = { id: uid('tk'), owner: ownerOf(u), ma: ma, source: SOURCES[a.source] ? a.source : 'chidao', sourceRef: a.sourceRef || '', sourceNote: clean(a.sourceNote, 200), giaoBoi: clean(a.giaoBoi, 80) || u.name, noiDung: nd, chuTri: a.chuTri, phuTrach: a.phuTrach || '', phoiHop: arr(a.phoiHop).filter(function (id) { return byId('units', id) && id !== a.chuTri; }), ngayGiao: ng, han: a.han, sanPham: clean(a.sanPham, 300), status: 'giao', tienDo: 0, ketQua: '', minhChung: [], history: [], createdBy: u.id };
      t.history.push({ ts: stamp(), by: u.name, act: 'Giao nhiệm vụ', note: '' }); store.put('tasks', t);
      notify(usersOfUnit(t.chuTri).concat(t.phoiHop.reduce(function (s, id) { return s.concat(usersOfUnit(id)); }, [])), 'Nhiệm vụ mới ' + t.ma + ': ' + nd.slice(0, 80), 'task:' + t.id); audit(u, 'task_create', t.ma); return derive(t);
    };
    A.listTasks = function (u, a) {
      a = a || {}; var td = today(), res = T('tasks').filter(function (t) { return taskVisible(u, t); }).map(derive);
      if (a.filter === 'overdue') res = res.filter(function (t) { return t.overdue; }); else if (a.filter === 'dueSoon') res = res.filter(function (t) { return t.dueSoon; }); else if (a.filter === 'waiting') res = res.filter(function (t) { return t.waiting; });
      else if (a.filter === 'open') res = res.filter(function (t) { return t.status !== 'hoanthanh'; }); else if (a.filter === 'doing') res = res.filter(function (t) { return t.status === 'tiepnhan' || t.status === 'trienkhai' || t.status === 'bosung'; });
      else if (a.status) res = res.filter(function (t) { return t.status === a.status; });
      if (a.chuTri) res = res.filter(function (t) { return t.chuTri === a.chuTri; }); if (a.giaoBoi) res = res.filter(function (t) { return norm(t.giaoBoi).indexOf(norm(a.giaoBoi)) >= 0; });
      if (a.source) res = res.filter(function (t) { return t.source === a.source; }); if (a.q) res = res.filter(function (t) { return norm(t.noiDung + t.ma).indexOf(norm(a.q)) >= 0; });
      res.sort(function (x, y) { return (x.han || '').localeCompare(y.han || ''); }); return res;
    };
    A.getTask = function (u, a) { var t = must('tasks', a.id); if (!taskVisible(u, t)) throw err('Không có quyền xem nhiệm vụ này.', 'FORBIDDEN'); return derive(t); };
    A.taskAction = function (u, a) {
      var t = must('tasks', a.id); if (!taskVisible(u, t)) throw err('Không có quyền với nhiệm vụ này.', 'FORBIDDEN'); var act = a.act, note = clean(a.note, 1500), mine = unitLike(u) && t.chuTri === u.unitId, lead = ['admin', 'thuongtruc', 'chuyenvien'].indexOf(u.role) >= 0 || (isPH(u) && t.owner === u.unitId);
      function log(s) { t.history.push({ ts: stamp(), by: u.name, act: s, note: note }); }
      if (act === 'tiepnhan') { if (!mine) throw err('Chỉ đơn vị chủ trì mới tiếp nhận nhiệm vụ.', 'FORBIDDEN'); if (t.status !== 'giao') throw err('Nhiệm vụ không ở trạng thái chờ tiếp nhận.'); t.status = 'tiepnhan'; log('Tiếp nhận'); }
      else if (act === 'tiendo') { if (!mine && !lead) throw err('Chỉ đơn vị chủ trì cập nhật tiến độ.', 'FORBIDDEN'); if (t.status === 'hoanthanh' || t.status === 'giao') throw err('Chưa thể cập nhật tiến độ ở trạng thái hiện tại.'); var p = Math.round(+a.tienDo); if (!(p >= 0 && p <= 99)) throw err('Tiến độ từ 0 đến 99% (100% chỉ do lãnh đạo xác nhận hoàn thành).'); t.tienDo = p; if (t.status === 'tiepnhan' || t.status === 'bosung') t.status = 'trienkhai'; log('Cập nhật tiến độ ' + p + '%'); }
      else if (act === 'baocao') { if (!mine) throw err('Chỉ đơn vị chủ trì báo cáo kết quả.', 'FORBIDDEN'); if (['tiepnhan', 'trienkhai', 'bosung'].indexOf(t.status) < 0) throw err('Cần tiếp nhận nhiệm vụ trước khi báo cáo kết quả.'); if (!note) throw err('Cần nêu kết quả thực hiện.'); t.ketQua = note; t.minhChung = t.minhChung.concat(arr(a.files).map(function (f) { return { name: clean(f.name, 120), ref: clean(f.ref, 200) }; })); t.status = 'baocao'; log('Báo cáo kết quả (chờ lãnh đạo xem xét)'); notify(usersOfRoles(['thuongtruc', 'chuyenvien']), 'Kết quả ' + t.ma + ' chờ xem xét', 'task:' + t.id); }
      else if (act === 'duyet') { need(u, ['admin', 'thuongtruc'], 'Chỉ Thường trực xác nhận hoàn thành nhiệm vụ.'); if (t.status !== 'baocao') throw err('Chỉ xác nhận hoàn thành khi đơn vị đã báo cáo kết quả.'); t.status = 'hoanthanh'; t.tienDo = 100; t.doneAt = stamp(); log('Xác nhận hoàn thành'); notify(usersOfUnit(t.chuTri), t.ma + ' đã được xác nhận hoàn thành', 'task:' + t.id); }
      else if (act === 'bosung') { need(u, ['admin', 'thuongtruc', 'chuyenvien'], 'Không có quyền yêu cầu bổ sung.'); if (t.status !== 'baocao') throw err('Chỉ yêu cầu bổ sung khi nhiệm vụ đang chờ xem xét.'); if (!note) throw err('Cần nêu nội dung yêu cầu bổ sung.'); t.status = 'bosung'; log('Yêu cầu bổ sung'); notify(usersOfUnit(t.chuTri), t.ma + ' cần bổ sung: ' + note.slice(0, 80), 'task:' + t.id); }
      else if (act === 'chidao') { need(u, ['admin', 'thuongtruc', 'chuyenvien', 'lanhdao'], 'Không có quyền ghi chỉ đạo.'); if (!note) throw err('Thiếu nội dung.'); log('Ý kiến chỉ đạo bổ sung'); notify(usersOfUnit(t.chuTri), 'Chỉ đạo bổ sung ' + t.ma, 'task:' + t.id); }
      else if (act === 'giahan') { need(u, ['admin', 'thuongtruc'], 'Chỉ Thường trực gia hạn.'); if (!a.han || a.han < today() || !parseISO(a.han)) throw err('Hạn mới không hợp lệ.'); log('Gia hạn từ ' + t.han + ' đến ' + a.han); t.han = a.han; }
      else throw err('Thao tác không hợp lệ.');
      store.put('tasks', t); audit(u, 'task_' + act, t.ma); return derive(t);
    };

    // ===== eParty Report =====
    var FTYPES = ['number', 'text', 'yesno', 'select', 'date', 'formula', 'file'];
    var FKINDS = { nen: 'Số liệu nền (kế thừa)', dinhky: 'Dữ liệu định kỳ', phatsinh: 'Dữ liệu phát sinh' }, FKINDS_ALL = FKINDS;
    function validateFields(fields) {
      var keys = {}; fields = arr(fields).map(function (f) {
        var o = { key: clean(f.key, 30), label: clean(f.label, 120), type: f.type, kind: f.kind || 'dinhky', required: !!f.required, options: arr(f.options).map(function (x) { return clean(x, 60); }).filter(Boolean), formula: clean(f.formula, 120) };
        if (!/^[a-z][a-z0-9_]{0,29}$/.test(o.key)) throw err('Mã trường "' + o.key + '" không hợp lệ (chữ thường, số, gạch dưới).'); if (keys[o.key]) throw err('Trùng mã trường ' + o.key); keys[o.key] = 1;
        if (FTYPES.indexOf(o.type) < 0) throw err('Kiểu trường không hợp lệ: ' + o.type); if (!o.label) throw err('Trường ' + o.key + ' thiếu nhãn.'); if (!FKINDS[o.kind]) o.kind = 'dinhky';
        if (o.type === 'select' && !o.options.length) throw err('Trường danh sách "' + o.label + '" cần có lựa chọn.'); if (o.type === 'formula' && !/^[a-z0-9_+\-*\/(). ]+$/.test(o.formula)) throw err('Công thức "' + o.label + '" không hợp lệ.');
        if (o.type === 'formula') o.required = false; return o;
      });
      fields.forEach(function (f) { if (f.type === 'formula') { (f.formula.match(/[a-z][a-z0-9_]*/g) || []).forEach(function (k) { if (!keys[k]) throw err('Công thức "' + f.label + '" dùng trường không tồn tại: ' + k); }); } });
      return fields;
    }
    function evalFormula(expr, vals) {
      // bộ phân tích biểu thức riêng (+ - * / ngoặc, số, tên trường) – không dùng eval/Function
      var missing = false, tok = expr.match(/[a-z][a-z0-9_]*|\d+(?:\.\d+)?|[-+*\/()]/g) || [], pos = 0;
      function peek() { return tok[pos]; }
      function prim() {
        var t = tok[pos++]; if (t === undefined) throw 0;
        if (t === '(') { var v = add(); if (tok[pos++] !== ')') throw 0; return v; }
        if (t === '-') return -prim(); if (t === '+') return prim();
        if (/^\d/.test(t)) return +t;
        var x = vals[t]; if (x === '' || x == null || isNaN(+x)) { missing = true; return 0; } return +x;
      }
      function mul() { var v = prim(); while (peek() === '*' || peek() === '/') { var o = tok[pos++], r = prim(); if (o === '*') v *= r; else { if (r === 0) { missing = true; return 0; } v /= r; } } return v; }
      function add() { var v = mul(); while (peek() === '+' || peek() === '-') { var o = tok[pos++], r = mul(); v = o === '+' ? v + r : v - r; } return v; }
      try { var res = add(); if (pos !== tok.length || missing || !isFinite(res)) return null; return Math.round(res * 100) / 100; } catch (e) { return null; }
    }
    A.saveForm = function (u, a) { need(u, ['admin', 'chuyenvien']); var o = a.id ? must('forms', a.id) : { id: uid('f') }; o.name = clean(a.name, 120); if (!o.name) throw err('Thiếu tên biểu mẫu.'); o.periodType = ['thang', 'quy', 'nam', 'chuyende', 'dotxuat'].indexOf(a.periodType) >= 0 ? a.periodType : 'thang'; o.fields = validateFields(a.fields); if (!o.fields.length) throw err('Biểu mẫu cần ít nhất một trường.'); o.updatedAt = stamp(); store.put('forms', o); audit(u, 'form_save', o.name); return o; };
    A.listForms = function (u) { need(u, ['admin', 'chuyenvien', 'thuongtruc', 'lanhdao', 'ldcq']); return T('forms'); };
    A.createReportReq = function (u, a) {
      need(u, ['admin', 'chuyenvien', 'thuongtruc', 'ldcq']); var f = must('forms', a.formId, 'Biểu mẫu không tồn tại.'); var units = {}; arr(a.unitIds).forEach(function (id) { if (byId('units', id)) units[id] = 1; }); arr(a.groupIds).forEach(function (gid) { var g = byId('groups', gid); if (g) g.unitIds.forEach(function (id) { units[id] = 1; }); });
      var ids = Object.keys(units); if (!ids.length) throw err('Chưa chọn đơn vị báo cáo.'); var period = clean(a.period, 30); if (!period) throw err('Thiếu kỳ báo cáo (ví dụ 2026-11 hoặc Quý IV/2026).'); if (!a.han || !parseISO(a.han)) throw err('Thiếu hạn nộp hợp lệ.');
      if (T('reqs').some(function (r) { return r.formId === f.id && r.period === period; })) throw err('Đã có yêu cầu báo cáo cùng biểu mẫu và kỳ này.', 'DUPLICATE');
      var r = { id: uid('rq'), owner: ownerOf(u), formId: f.id, formName: f.name, period: period, han: a.han, unitIds: ids, createdBy: u.id, createdAt: stamp(), note: clean(a.note, 300), closed: false };
      store.put('reqs', r); ids.forEach(function (id) { notify(usersOfUnit(id), 'Yêu cầu cập nhật: ' + f.name + ' kỳ ' + period + ', hạn ' + a.han, 'req:' + r.id); }); audit(u, 'req_create', f.name + '/' + period); return r;
    };
    function subOf(reqId, unitId) { return byId('subs', reqId + ':' + unitId); }
    function baseKey(unitId, formId, key) { return unitId + ':' + formId + ':' + key; }
    function reqOut(u, r) {
      var o = clone(r); var subs = T('subs').filter(function (s) { return s.reqId === r.id; }); var td = today();
      var per = r.unitIds.map(function (id) { var s = subs.filter(function (x) { return x.unitId === id; })[0]; var st = s ? s.status : 'none'; return { unitId: id, unit: unitName(id), status: st, statusName: s ? REPORT_STATUS[st] : 'Chưa báo cáo', late: st !== 'approved' && st !== 'submitted' && r.han < td, submittedAt: s ? s.submittedAt : '' }; });
      if (unitLike(u) && !ownerView(u, r)) { per = per.filter(function (x) { return x.unitId === u.unitId; }); }
      o.units = per; o.stat = { total: r.unitIds.length, none: 0, draft: 0, submitted: 0, returned: 0, approved: 0, late: 0 };
      if (ownerView(u, r)) r.unitIds.forEach(function (id) { var s = subs.filter(function (x) { return x.unitId === id; })[0]; var st = s ? s.status : 'none'; o.stat[st]++; if (st !== 'approved' && st !== 'submitted' && r.han < td) o.stat.late++; });
      return o;
    }
    A.listReportReqs = function (u, a) { a = a || {}; var res = T('reqs').filter(function (r) { return isStaff(u) || r.owner === u.unitId || r.unitIds.indexOf(u.unitId) >= 0; }); if (a.notReported && (isStaff(u) || isPH(u))) res = res.filter(function (r) { return reqOut(u, r).stat.none + reqOut(u, r).stat.draft + reqOut(u, r).stat.returned > 0; }); res.sort(function (x, y) { return y.createdAt.localeCompare(x.createdAt); }); return res.map(function (r) { return reqOut(u, r); }); };
    A.getSubmission = function (u, a) {
      var r = must('reqs', a.reqId), unitId = isUnit(u) ? u.unitId : (isPH(u) && !(a.unitId && r.owner === u.unitId) ? u.unitId : a.unitId); if (r.unitIds.indexOf(unitId) < 0) throw err('Đơn vị không thuộc yêu cầu này.', 'FORBIDDEN'); var f = must('forms', r.formId); var s = subOf(r.id, unitId);
      var base = {}; f.fields.forEach(function (fl) { if (fl.kind === 'nen') { var b = byId('baseline', baseKey(unitId, f.id, fl.key)); if (b) base[fl.key] = { value: b.value, period: b.period }; } });
      var prev = null; T('subs').filter(function (x) { return x.unitId === unitId && x.formId === f.id && x.status === 'approved' && x.reqId !== r.id; }).forEach(function (x) { if (!prev || x.approvedAt > prev.approvedAt) prev = x; });
      return { req: reqOut(u, r), form: f, unitId: unitId, unitName: unitName(unitId), sub: s ? clone(s) : null, baseline: base, prev: prev ? { period: prev.period, data: prev.data } : null };
    };
    function readySub(f, data) {
      var errors = [], d = {}; f.fields.forEach(function (fl) {
        var v = data[fl.key]; if (fl.type === 'formula') return; if (v === undefined || v === null) v = '';
        if (fl.type === 'number') { if (v !== '' && (isNaN(+v) || !isFinite(+v))) errors.push(fl.label + ': phải là số'); else if (v !== '') v = +v; }
        else if (fl.type === 'yesno') { if (v !== '' && v !== 'co' && v !== 'khong') errors.push(fl.label + ': chọn Có/Không'); }
        else if (fl.type === 'select') { if (v !== '' && fl.options.indexOf(v) < 0) errors.push(fl.label + ': lựa chọn không hợp lệ'); }
        else if (fl.type === 'date') { if (v !== '' && !parseISO(v)) errors.push(fl.label + ': ngày không hợp lệ'); }
        else if (fl.type === 'file') { v = arr(v).slice(0, 10).map(function (x) { return { name: clean(x.name, 120), ref: clean(x.ref, 200) }; }); }
        else v = clean(v, 3000);
        d[fl.key] = v;
      });
      f.fields.forEach(function (fl) { if (fl.type === 'formula') d[fl.key] = evalFormula(fl.formula, d); });
      return { data: d, errors: errors };
    }
    A.saveDraft = function (u, a) { return saveSub(u, a, false); };
    A.submitReport = function (u, a) { return saveSub(u, a, true); };
    function saveSub(u, a, submit) {
      need(u, UNITROLE.concat(PHANHE), 'Chỉ đơn vị cơ sở được nhập báo cáo.'); var r = must('reqs', a.reqId); if (r.unitIds.indexOf(u.unitId) < 0) throw err('Yêu cầu báo cáo này không gửi đến đơn vị của bạn.', 'FORBIDDEN'); if (r.closed) throw err('Yêu cầu báo cáo đã đóng.');
      var f = must('forms', r.formId), s = subOf(r.id, u.unitId); if (s && (s.status === 'submitted' || s.status === 'approved')) throw err('Báo cáo đã ' + (s.status === 'approved' ? 'được duyệt' : 'gửi chờ duyệt') + ', không thể sửa.');
      var chk = readySub(f, a.data || {}); if (chk.errors.length) throw err('Dữ liệu chưa hợp lệ: ' + chk.errors.join('; '));
      if (submit) {
        var miss = f.fields.filter(function (fl) { var v = chk.data[fl.key]; return fl.required && (v === '' || v == null || (Array.isArray(v) && !v.length)); }).map(function (fl) { return fl.label; });
        if (miss.length) throw err('Còn thiếu nội dung bắt buộc: ' + miss.join(', ') + '. Hệ thống không tự điền 0 cho số liệu chưa báo cáo.');
        if (!a.confirm) throw err('Cần tích xác nhận số liệu trước khi gửi.');
      }
      s = s || { id: r.id + ':' + u.unitId, reqId: r.id, formId: f.id, unitId: u.unitId, period: r.period, history: [] };
      s.data = chk.data; s.status = submit ? 'submitted' : 'draft'; s.updatedAt = stamp(); s.updatedBy = u.name; if (submit) { s.submittedAt = stamp(); s.submittedBy = u.name; s.returnNote = ''; }
      s.history.push({ ts: stamp(), by: u.name, act: submit ? 'Xác nhận và gửi báo cáo' : 'Lưu nháp' }); store.put('subs', s);
      if (submit) { notify(usersOfRoles(['chuyenvien']), unitName(u.unitId) + ' đã gửi báo cáo ' + f.name, 'req:' + r.id); } audit(u, submit ? 'report_submit' : 'report_draft', r.id + '/' + u.unitId); return clone(s);
    }
    A.reviewReport = function (u, a) {
      need(u, ['admin', 'chuyenvien', 'ldcq'], 'Chỉ Chuyên viên kiểm tra, duyệt báo cáo.'); var s = must('subs', a.subId); if (isPH(u) && (rawBy('reqs', s.reqId) || {}).owner !== u.unitId) throw err('Chỉ duyệt báo cáo do đơn vị mình yêu cầu.', 'FORBIDDEN'); if (s.status !== 'submitted') throw err('Báo cáo không ở trạng thái chờ duyệt.'); var r = must('reqs', s.reqId), f = must('forms', s.formId), note = clean(a.note, 500);
      if (a.decision === 'approve') {
        s.status = 'approved'; s.approvedAt = stamp(); s.approvedBy = u.name; s.history.push({ ts: stamp(), by: u.name, act: 'Duyệt', note: note });
        f.fields.forEach(function (fl) { if (fl.kind === 'nen' && s.data[fl.key] !== '' && s.data[fl.key] != null) store.put('baseline', { id: baseKey(s.unitId, f.id, fl.key), value: s.data[fl.key], period: s.period, updatedAt: stamp() }); });
        notify(usersOfUnit(s.unitId), 'Báo cáo ' + f.name + ' (' + s.period + ') đã được duyệt', 'req:' + r.id);
      } else if (a.decision === 'return') { if (!note) throw err('Cần ghi lý do trả lại.'); s.status = 'returned'; s.returnNote = note; s.history.push({ ts: stamp(), by: u.name, act: 'Trả lại', note: note }); notify(usersOfUnit(s.unitId), 'Báo cáo ' + f.name + ' bị trả lại: ' + note.slice(0, 80), 'req:' + r.id); }
      else throw err('Quyết định không hợp lệ.'); store.put('subs', s); audit(u, 'report_' + a.decision, s.id); return clone(s);
    };
    A.aggregate = function (u, a) {
      need(u, ['admin', 'chuyenvien', 'thuongtruc', 'lanhdao', 'ldcq']); var r = must('reqs', a.reqId), f = must('forms', r.formId), subs = T('subs').filter(function (s) { return s.reqId === r.id; }); if (isPH(u) && r.owner !== u.unitId) throw err('Chỉ xem tổng hợp báo cáo do đơn vị mình yêu cầu.', 'FORBIDDEN');
      var approved = subs.filter(function (s) { return s.status === 'approved'; }); var rep = approved.length, total = r.unitIds.length;
      var cols = f.fields.map(function (fl) {
        var o = { key: fl.key, label: fl.label, type: fl.type, reported: 0, missing: [] };
        r.unitIds.forEach(function (id) { var s = approved.filter(function (x) { return x.unitId === id; })[0]; var v = s ? s.data[fl.key] : undefined; if (v === '' || v == null || (Array.isArray(v) && !v.length)) o.missing.push(unitName(id)); else o.reported++; });
        if (fl.type === 'number' || fl.type === 'formula') { var vals = approved.map(function (s) { return s.data[fl.key]; }).filter(function (v) { return v !== '' && v != null && !isNaN(+v); }).map(Number); o.sum = vals.reduce(function (x, y) { return x + y; }, 0); o.n = vals.length; o.avg = vals.length ? Math.round(o.sum / vals.length * 100) / 100 : null; }
        if (fl.type === 'yesno') { o.co = approved.filter(function (s) { return s.data[fl.key] === 'co'; }).length; o.khong = approved.filter(function (s) { return s.data[fl.key] === 'khong'; }).length; }
        if (fl.type === 'select') { o.dist = {}; approved.forEach(function (s) { var v = s.data[fl.key]; if (v) o.dist[v] = (o.dist[v] || 0) + 1; }); }
        if (fl.type === 'text') { o.items = approved.filter(function (s) { return s.data[fl.key]; }).map(function (s) { return { unit: unitName(s.unitId), text: s.data[fl.key] }; }); }
        return o;
      });
      var rows = r.unitIds.map(function (id) { var s = subs.filter(function (x) { return x.unitId === id; })[0]; return { unitId: id, unit: unitName(id), status: s ? s.status : 'none', statusName: s ? REPORT_STATUS[s.status] : 'Chưa báo cáo', data: s && s.status === 'approved' ? s.data : null, submittedAt: s ? s.submittedAt : '', approvedAt: s ? s.approvedAt : '', approvedBy: s ? s.approvedBy : '' }; });
      return { req: reqOut(u, r), form: f, cols: cols, rows: rows, reported: rep, total: total, note: 'Chỉ tổng hợp báo cáo đã được duyệt (' + rep + '/' + total + ' đơn vị). Đơn vị chưa có báo cáo duyệt không được tính là 0.', source: 'Nguồn: báo cáo kỳ ' + r.period + ', tổng hợp lúc ' + stamp() };
    };
    A.compare = function (u, a) {
      need(u, ['admin', 'chuyenvien', 'thuongtruc', 'lanhdao']); var f = must('forms', a.formId); var reqs = T('reqs').filter(function (r) { return r.formId === f.id; }).sort(function (x, y) { return x.createdAt.localeCompare(y.createdAt); });
      var nums = f.fields.filter(function (x) { return x.type === 'number' || x.type === 'formula'; });
      return { form: f, periods: reqs.map(function (r) { var ap = T('subs').filter(function (s) { return s.reqId === r.id && s.status === 'approved'; }); var o = { period: r.period, reported: ap.length, total: r.unitIds.length, sums: {} }; nums.forEach(function (fl) { var v = ap.map(function (s) { return s.data[fl.key]; }).filter(function (x) { return x !== '' && x != null; }).map(Number); o.sums[fl.key] = v.length ? v.reduce(function (x, y) { return x + y; }, 0) : null; }); return o; }), numFields: nums.map(function (x) { return { key: x.key, label: x.label }; }) };
    };

    A.listTemplates = function (u) { need(u, ['admin', 'chuyenvien']); return TEMPLATES.map(function (t) { var done = T('forms').some(function (f) { return f.name === t.name; }); return { id: t.id, group: t.group, name: t.name, periodType: t.periodType, fields: t.fields.length, installed: done, note: 'Mẫu tham khảo, cần rà soát theo hướng dẫn hiện hành' }; }); };
    A.installTemplate = function (u, a) { need(u, ['admin', 'chuyenvien']); var t = TEMPLATES.filter(function (x) { return x.id === a.id; })[0]; if (!t) throw err('Không có mẫu này.'); if (T('forms').some(function (f) { return f.name === t.name; })) throw err('Biểu mẫu này đã được cài.', 'DUPLICATE'); return A.saveForm(u, { name: t.name, periodType: t.periodType, fields: clone(t.fields) }); };
    /** Dự thảo báo cáo hành chính: chỉ ghép từ số liệu ĐÃ DUYỆT, ghi rõ nguồn, đơn vị thiếu số liệu; không suy diễn. */
    A.draftReport = function (u, a) {
      need(u, ['admin', 'chuyenvien']); var ag = A.aggregate(u, { reqId: a.reqId }), f = ag.form, r = ag.req, P = [], nm = function (arr) { return arr.length > 6 ? arr.slice(0, 6).join(', ') + ' và ' + (arr.length - 6) + ' đơn vị khác' : arr.join(', '); };
      var org = (byId('config', 'orgName') || {}).value || 'Đảng ủy';
      P.push({ h: 1, t: (/^báo cáo/i.test(f.name) ? '' : 'BÁO CÁO ') + f.name.toUpperCase() + ' – KỲ ' + r.period.toUpperCase() });
      P.push({ t: 'Căn cứ số liệu do các đơn vị báo cáo và đã được chuyên viên kiểm tra, duyệt tại ' + org + '. Đến thời điểm lập dự thảo có ' + ag.reported + '/' + ag.total + ' đơn vị có báo cáo đã duyệt.' + (ag.reported < ag.total ? ' Chưa tổng hợp số liệu của ' + (ag.total - ag.reported) + ' đơn vị chưa có báo cáo được duyệt.' : '') });
      var n = 0; ag.cols.forEach(function (c) {
        var tail = c.missing.length ? ' (chưa có số liệu duyệt của: ' + nm(c.missing) + ')' : '';
        if (c.type === 'number' || c.type === 'formula') { if (c.n) { n++; P.push({ t: n + '. ' + c.label + ': tổng ' + c.sum + (c.type === 'formula' ? '' : '') + ' (từ ' + c.n + ' đơn vị' + (c.type === 'formula' ? ', trung bình ' + c.avg : '') + ')' + tail + '.' }); } else P.push({ t: '• ' + c.label + ': chưa có số liệu được duyệt.' }); }
        else if (c.type === 'yesno') { if (c.reported) { n++; P.push({ t: n + '. ' + c.label + ': có ' + c.co + ' đơn vị, không ' + c.khong + ' đơn vị' + tail + '.' }); } }
        else if (c.type === 'select') { var k = Object.keys(c.dist); if (k.length) { n++; P.push({ t: n + '. ' + c.label + ': ' + k.map(function (x) { return x + ' – ' + c.dist[x] + ' đơn vị'; }).join('; ') + tail + '.' }); } }
        else if (c.type === 'text' && c.items.length) { n++; P.push({ t: n + '. ' + c.label + ':' }); c.items.forEach(function (i) { P.push({ t: '   - ' + i.unit + ': ' + i.text }); }); }
      });
      P.push({ t: '(Dự thảo tự động ghép từ số liệu đã duyệt, chưa gồm nhận định, đánh giá. Chuyên viên bổ sung phần đánh giá, phương hướng trước khi trình.)', i: true });
      audit(u, 'draft_report', r.id); return { title: f.name + ' – kỳ ' + r.period, paragraphs: P, source: ag.source, reported: ag.reported, total: ag.total };
    };
    /** Truy xuất nguồn gốc một chỉ tiêu: giá trị của từng đơn vị, ai gửi, ai duyệt, lúc nào. */
    A.traceField = function (u, a) {
      need(u, ['admin', 'chuyenvien', 'thuongtruc', 'lanhdao']); var r = must('reqs', a.reqId), f = must('forms', r.formId), fl = f.fields.filter(function (x) { return x.key === a.key; })[0]; if (!fl) throw err('Không có chỉ tiêu này.');
      var rows = r.unitIds.map(function (id) { var s = subOf(r.id, id); var counted = !!(s && s.status === 'approved'); return { unit: unitName(id), status: s ? s.status : 'none', statusName: s ? REPORT_STATUS[s.status] : 'Chưa báo cáo', value: s ? s.data[fl.key] : null, counted: counted, submittedBy: s ? s.submittedBy : '', submittedAt: s ? s.submittedAt : '', approvedBy: s ? s.approvedBy : '', approvedAt: s ? s.approvedAt : '', steps: s ? s.history.length : 0 }; });
      return { label: fl.label, kind: fl.kind, kindName: FKINDS_ALL[fl.kind], period: r.period, formula: fl.type === 'formula' ? fl.formula : '', rows: rows, note: 'Chỉ các dòng “được tính” (đã duyệt) nằm trong số tổng hợp.' };
    };

    // ===== eParty Calendar =====
    A.addEvent = function (u, a) {
      need(u, ['admin', 'chuyenvien', 'vanthu', 'thuongtruc'].concat(PHANHE)); if (!parseISO(a.ngay)) throw err('Ngày không hợp lệ.'); if (!clean(a.noiDung)) throw err('Thiếu nội dung làm việc.');
      var e = { id: uid('ev'), owner: ownerOf(u), ngay: a.ngay, buoi: clean(a.buoi, 20), gio: clean(a.gio, 40), noiDung: clean(a.noiDung, 500), chuTri: clean(a.chuTri, 100), diaDiem: clean(a.diaDiem, 100), chuanBi: clean(a.chuanBi, 100), thanhPhan: clean(a.thanhPhan, 300), ghiChu: clean(a.ghiChu, 300), hoiNghiUrl: /^https:\/\/[^\s]{4,290}$/.test(String(a.hoiNghiUrl || '')) ? String(a.hoiNghiUrl) : '', unitIds: arr(a.unitIds).length || !isPH(u) ? arr(a.unitIds) : [u.unitId], status: 'binhthuong', source: 'thucong', updatedAt: stamp() }; e.key = calKey(e);
      if (T('events').some(function (x) { return x.key === e.key && x.status !== 'huy'; })) throw err('Lịch này đã có (trùng ngày và nội dung).', 'DUPLICATE'); store.put('events', e); audit(u, 'event_add', e.ngay); return e;
    };
    function eventVisible(u, e) { return isStaff(u) || e.owner === u.unitId || (!e.owner && !e.unitIds.length) || e.unitIds.indexOf(u.unitId) >= 0; }
    A.listEvents = function (u, a) { a = a || {}; var from = a.from || today(), to = a.to || addDays(from, 6); return T('events').filter(function (e) { return e.ngay >= from && e.ngay <= to && eventVisible(u, e) && (a.includeCancelled || e.status !== 'huy'); }).sort(function (x, y) { return (x.ngay + (x.gio || '')).localeCompare(y.ngay + (y.gio || '')); }); };
    A.syncCalendar = function (u, a) {
      need(u, ['admin', 'chuyenvien', 'vanthu'], 'Không có quyền đồng bộ lịch.'); var p = a.parsed || parseWeekGrid(a.values || [], { year: a.year }); var res = { added: 0, changed: 0, cancelled: 0, unchanged: 0, warnings: p.warnings || [], range: p.range };
      var existing = T('events').filter(function (e) { return e.source === 'sheet'; }), seen = {}, dates = {};
      p.events.forEach(function (n) {
        n.key = calKey(n); dates[n.ngay] = 1; if (seen[n.key]) { res.warnings.push('Dòng ' + n._row + ': trùng lịch trong bảng, bỏ qua'); return; } seen[n.key] = 1;
        var ex = existing.filter(function (e) { return e.key === n.key; })[0];
        if (!ex) { store.put('events', { id: uid('ev'), ngay: n.ngay, buoi: n.buoi, gio: n.gio, noiDung: n.noiDung, chuTri: n.chuTri, diaDiem: n.diaDiem, chuanBi: n.chuanBi, thanhPhan: n.thanhPhan, ghiChu: n.ghiChu, unitIds: [], status: existing.length ? 'bosung' : 'binhthuong', source: 'sheet', key: n.key, updatedAt: stamp() }); res.added++; }
        else { var ch = ['buoi', 'gio', 'chuTri', 'diaDiem', 'chuanBi', 'thanhPhan', 'ghiChu'].some(function (k) { return (ex[k] || '') !== (n[k] || ''); }); if (ch || ex.status === 'huy') { ['buoi', 'gio', 'chuTri', 'diaDiem', 'chuanBi', 'thanhPhan', 'ghiChu'].forEach(function (k) { ex[k] = n[k] || ''; }); ex.status = 'thaydoi'; ex.updatedAt = stamp(); store.put('events', ex); res.changed++; } else res.unchanged++; }
      });
      existing.forEach(function (e) { if (dates[e.ngay] && !seen[e.key] && e.status !== 'huy') { e.status = 'huy'; e.updatedAt = stamp(); store.put('events', e); res.cancelled++; } });
      var lg = { id: uid('sy'), ts: stamp(), by: u.name, ok: true, summary: res.added + ' thêm, ' + res.changed + ' đổi, ' + res.cancelled + ' hủy, ' + res.unchanged + ' giữ nguyên', warnings: res.warnings.length };
      store.put('synclog', lg); store.put('config', { id: 'lastSync', value: lg.ts }); audit(u, 'cal_sync', lg.summary); res.summary = lg.summary; return res;
    };
    A.syncLog = function (u) { need(u, ['admin', 'chuyenvien', 'vanthu']); return T('synclog').slice(-30).reverse(); };

    // ===== Chỉ tiêu (eParty Data) =====
    A.saveIndicator = function (u, a) { need(u, ['admin', 'chuyenvien']); var o = a.id ? must('indic', a.id) : { id: uid('ci') }; o.name = clean(a.name, 160); o.unitLabel = clean(a.unitLabel, 20); o.target = +a.target; o.period = clean(a.period, 30); o.formId = a.formId || ''; o.fieldKey = a.fieldKey || ''; o.reqId = a.reqId || ''; if (!o.name || !(o.target > 0)) throw err('Chỉ tiêu cần tên và mục tiêu lớn hơn 0.'); if (o.reqId) { var rq = must('reqs', o.reqId); o.formId = rq.formId; } store.put('indic', o); audit(u, 'indic_save', o.name); return o; };
    A.listIndicators = function (u) {
      need(u, STAFF); return T('indic').map(function (i) {
        var o = clone(i), cur = null, rep = 0, tot = 0; if (i.reqId && i.fieldKey) { var ag = A.aggregate(u, { reqId: i.reqId }); var c = ag.cols.filter(function (x) { return x.key === i.fieldKey; })[0]; cur = c && c.sum != null ? c.sum : 0; rep = ag.reported; tot = ag.total; }
        o.current = cur; o.reportedUnits = rep; o.totalUnits = tot; o.pct = cur == null ? null : Math.round(cur / i.target * 1000) / 10; o.note = cur == null ? 'Chưa liên kết dữ liệu báo cáo' : 'Từ ' + rep + '/' + tot + ' đơn vị đã có báo cáo duyệt'; return o;
      });
    };

    // ===== Quyền truy cập tệp đính kèm =====
    A.fileAccess = function (u, a) {
      var ref = clean(a.ref, 200); if (!ref) throw err('Thiếu tệp.');
      var ok = T('docs').some(function (d) { return docVisible(u, d) && d.files.some(function (f) { return f.ref === ref; }); }) ||
        T('tasks').some(function (t) { return taskVisible(u, t) && t.minhChung.some(function (f) { return f.ref === ref; }); }) ||
        T('subs').some(function (s) { return (isStaff(u) || s.unitId === u.unitId) && JSON.stringify(s.data).indexOf('"ref":"' + ref + '"') >= 0; }) ||
        T('petitions').some(function (p) { return false; });
      if (!ok) throw err('Không có quyền tải tệp này.', 'FORBIDDEN'); audit(u, 'file_open', ref); return { ok: true };
    };

    // ===== Kiến nghị =====
    A.submitPetition = function (u, a) {
      var tl = clean(a.tieuDe, 200), nd = clean(a.noiDung, 3000); if (!tl || !nd) throw err('Cần có tiêu đề và nội dung kiến nghị.'); var p = { id: uid('kn'), ma: 'KN-' + ('0000' + (T('petitions').length + 1)).slice(-4), unitId: isUnit(u) ? u.unitId : (a.unitId || ''), userId: u.id, nguoiGui: u.name, loai: ['kiennghi', 'khokhan', 'dexuat'].indexOf(a.loai) >= 0 ? a.loai : 'kiennghi', tieuDe: tl, noiDung: nd, status: 'moi', assignee: '', reply: '', history: [{ ts: stamp(), by: u.name, act: 'Tiếp nhận' }], createdAt: stamp() };
      store.put('petitions', p); notify(usersOfRoles(['chuyenvien', 'thuongtruc']), 'Kiến nghị mới: ' + tl, 'pet:' + p.id); audit(u, 'pet_submit', p.ma); return p;
    };
    function petOut(p) { var o = clone(p); o.unitName = unitName(p.unitId); o.assigneeName = p.assignee ? (unitName(p.assignee)) : ''; o.statusName = { moi: 'Mới tiếp nhận', phancong: 'Đã phân công', xuly: 'Đang xử lý', phanhoi: 'Đã phản hồi, chờ xác nhận', xacnhan: 'Đã xác nhận kết quả' }[p.status]; return o; }
    A.listPetitions = function (u, a) { return T('petitions').filter(function (p) { return isStaff(u) || p.userId === u.id || p.unitId === u.unitId && isUnit(u); }).filter(function (p) { return !(a && a.status) || p.status === a.status; }).sort(function (x, y) { return y.createdAt.localeCompare(x.createdAt); }).map(petOut); };
    A.petitionAction = function (u, a) {
      var p = must('petitions', a.id), note = clean(a.note, 1500), mine = p.userId === u.id || (isUnit(u) && p.unitId === u.unitId); if (!isStaff(u) && !mine) throw err('Không có quyền với kiến nghị này.', 'FORBIDDEN');
      function log(s) { p.history.push({ ts: stamp(), by: u.name, act: s, note: note }); }
      if (a.act === 'phancong') { need(u, ['admin', 'chuyenvien', 'thuongtruc']); if (!byId('units', a.assignee)) throw err('Chọn đơn vị xử lý.'); p.assignee = a.assignee; p.status = 'phancong'; log('Phân công cho ' + unitName(a.assignee)); notify(usersOfUnit(a.assignee), 'Được phân công xử lý kiến nghị ' + p.ma, 'pet:' + p.id); }
      else if (a.act === 'xuly') { need(u, ['admin', 'chuyenvien', 'thuongtruc']); if (p.status !== 'phancong') throw err('Chỉ chuyển xử lý sau khi phân công.'); p.status = 'xuly'; log('Đang xử lý'); }
      else if (a.act === 'phanhoi') { need(u, ['admin', 'chuyenvien', 'thuongtruc']); if (['phancong', 'xuly'].indexOf(p.status) < 0) throw err('Chưa thể phản hồi ở trạng thái hiện tại.'); if (!note) throw err('Cần nội dung phản hồi.'); p.reply = note; p.status = 'phanhoi'; log('Phản hồi'); notify([p.userId], 'Kiến nghị ' + p.ma + ' đã có phản hồi', 'pet:' + p.id); }
      else if (a.act === 'xacnhan') { if (!mine) throw err('Chỉ người gửi xác nhận kết quả.', 'FORBIDDEN'); if (p.status !== 'phanhoi') throw err('Chưa có phản hồi để xác nhận.'); p.status = 'xacnhan'; log('Người gửi xác nhận kết quả'); }
      else if (a.act === 'tuchoi') { if (!mine) throw err('Chỉ người gửi.', 'FORBIDDEN'); if (p.status !== 'phanhoi') throw err('Chưa có phản hồi.'); if (!note) throw err('Nêu lý do chưa đồng ý.'); p.status = 'xuly'; log('Chưa đồng ý kết quả, đề nghị xử lý tiếp'); }
      else throw err('Thao tác không hợp lệ.'); store.put('petitions', p); audit(u, 'pet_' + a.act, p.ma); return petOut(p);
    };

    // ===== Thông báo, Hôm nay, Hub =====
    A.listNotifs = function (u) { return T('notifs').filter(function (n) { return n.userId === u.id; }).sort(function (x, y) { return y.ts.localeCompare(x.ts); }).slice(0, 60); };
    A.setNotifPref = function (u, a) { var x = must('users', u.id); x.notifOn = !!(a && a.on); store.put('users', x); return { notifOn: x.notifOn }; };
    // Nhắc việc buổi sáng (gọi từ trình kích hoạt 6h): mỗi người một thông báo/ngày, theo đúng quyền xem của vai trò, bỏ qua người đã tắt thông báo
    A.dailyDigest = function (u) {
      need(u, ['admin']); var td = today(), made = 0, skipped = 0;
      T('users').forEach(function (x) {
        if (x.active === false || x.notifOn === false || !x.role) { if (x.notifOn === false) skipped++; return; }
        var nid = 'nd_' + x.id + '_' + td; if (byId('notifs', nid)) return;
        var parts = [];
        try {
          var tasks = A.listTasks(x, { filter: 'open' }), late = tasks.filter(function (t) { return t.overdue; }).length, soon = tasks.filter(function (t) { return t.dueSoon; }).length, fresh = tasks.filter(function (t) { return t.status === 'giao'; }).length, wait = tasks.filter(function (t) { return t.waiting; }).length;
          if (isStaff(x)) {
            var mine = tasks.filter(function (t) { return t.phuTrach === x.id; }), ml = mine.filter(function (t) { return t.overdue; }).length, ms = mine.filter(function (t) { return t.dueSoon; }).length;
            if (mine.length) parts.push('việc của tôi: ' + mine.length + ' đang mở' + (ml ? ', ' + ml + ' quá hạn' : '') + (ms ? ', ' + ms + ' sắp đến hạn' : ''));
            if (x.role !== 'chuyenvien' && x.role !== 'vanthu') { if (late) parts.push(late + ' nhiệm vụ quá hạn toàn hệ thống'); if (soon) parts.push(soon + ' sắp đến hạn'); if (wait && (x.role === 'admin' || x.role === 'thuongtruc')) parts.push(wait + ' chờ xem xét'); }
          } else { if (fresh) parts.push(fresh + ' nhiệm vụ mới chờ tiếp nhận'); if (late) parts.push(late + ' quá hạn'); if (soon) parts.push(soon + ' sắp đến hạn'); }
          if (isUnit(x)) {
            var dn = A.listDocs(x, { limit: 100 }).filter(function (d) { return d.my && d.my.status === 'sent'; }).length; if (dn) parts.push(dn + ' văn bản chưa đọc');
            var rq = A.listReportReqs(x).filter(function (r) { return r.units[0] && ['none', 'draft', 'returned'].indexOf(r.units[0].status) >= 0 && !r.closed; }).length; if (rq) parts.push(rq + ' báo cáo cần gửi');
          }
          var ev = A.listEvents(x, { from: td, to: td }).filter(function (e) { return e.status !== 'huy'; }).length; if (ev) parts.push(ev + ' lịch trong ngày');
        } catch (e) { return; }
        if (!parts.length) return;
        store.put('notifs', { id: nid, userId: x.id, text: clean('Nhắc việc sáng ' + td.slice(8) + '/' + td.slice(5, 7) + ': ' + parts.join(' · '), 200), link: 'today', ts: stamp(), read: false }); made++;
      });
      return { created: made, turnedOff: skipped };
    };
    A.readNotifs = function (u) { T('notifs').forEach(function (n) { if (n.userId === u.id && !n.read) { n.read = true; store.put('notifs', n); } }); return { ok: true }; };
    A.today = function (u) {
      var td = today(), tasks = A.listTasks(u, { filter: 'open' }).filter(function (t) { return t.overdue || t.dueSoon || t.status === 'giao' || t.status === 'bosung'; });
      var docs = A.listDocs(u, { limit: 100 }).filter(function (d) { return isUnit(u) ? d.my && d.my.status === 'sent' : false; });
      var reqs = A.listReportReqs(u).filter(function (r) { return r.units[0] && ['none', 'draft', 'returned'].indexOf(r.units[0].status) >= 0 && !r.closed; });
      var ev = A.listEvents(u, { from: td, to: addDays(td, 2) }); var pets = A.listPetitions(u).filter(function (p) { return p.status === 'phanhoi'; });
      return { date: td, tasks: tasks, docs: docs, reqs: reqs, events: ev, petitions: pets, unread: A.listNotifs(u).filter(function (n) { return !n.read; }).length };
    };
    A.hub = function (u) {
      need(u, STAFF.concat(PHANHE), 'Dashboard dành cho khối lãnh đạo, tham mưu.'); var td = today(), tasks = T('tasks').map(derive);
      var cnt = function (f) { return tasks.filter(f).length; };
      var reqs = T('reqs').filter(function (r) { return !r.closed; }).map(function (r) { return reqOut(u, r); }); var notRep = 0, late = 0; reqs.forEach(function (r) { notRep += r.stat.none + r.stat.draft + r.stat.returned; late += r.stat.late; });
      var docs = T('docs'), unreadAll = T('recv').filter(function (x) { return x.status === 'sent'; }).length;

      var done = tasks.filter(function (t) { return t.status === 'hoanthanh'; }), withDate = done.filter(function (t) { return t.doneAt; });
      var onTime = withDate.filter(function (t) { return t.doneAt.slice(0, 10) <= t.han; }).length, days = withDate.map(function (t) { return daysBetween(t.ngayGiao, t.doneAt.slice(0, 10)); });
      var bs = tasks.filter(function (t) { return t.history.some(function (h) { return h.act === 'Yêu cầu bổ sung'; }); }).length, subs = T('subs').filter(function (s) { return s.submittedAt; }), reqMap = {}; T('reqs').forEach(function (r) { reqMap[r.id] = r; });
      var subOn = subs.filter(function (s) { return reqMap[s.reqId] && s.submittedAt.slice(0, 10) <= reqMap[s.reqId].han; }).length, subRet = subs.filter(function (s) { return s.history.some(function (h) { return h.act === 'Trả lại'; }); }).length;
      var late = {}; tasks.filter(function (t) { return t.overdue; }).forEach(function (t) { late[t.chuTriName] = (late[t.chuTriName] || 0) + 1; });
      var bySrc = {}; tasks.forEach(function (t) { var k = SOURCES[t.source]; bySrc[k] = bySrc[k] || { total: 0, done: 0, overdue: 0 }; bySrc[k].total++; if (t.status === 'hoanthanh') bySrc[k].done++; if (t.overdue) bySrc[k].overdue++; });
      var quality = { tasksDone: done.length, doneWithDate: withDate.length, onTimeRate: withDate.length ? Math.round(onTime / withDate.length * 100) : null, avgDays: days.length ? Math.round(days.reduce(function (x, y) { return x + y; }, 0) / days.length * 10) / 10 : null, needSupplement: bs, supplementRate: tasks.length ? Math.round(bs / tasks.length * 100) : null, reportsOnTimeRate: subs.length ? Math.round(subOn / subs.length * 100) : null, reportsReturned: subRet, reportsSubmitted: subs.length, lateByUnit: Object.keys(late).map(function (k) { return { unit: k, n: late[k] }; }).sort(function (x, y) { return y.n - x.n; }).slice(0, 5), bySource: bySrc, note: 'Chỉ tính nhiệm vụ có ghi nhận thời điểm hoàn thành; đúng hạn = lãnh đạo xác nhận hoàn thành không muộn hơn hạn giao.' };
      return {
        quality: quality, date: td, tasks: { total: tasks.length, doing: cnt(function (t) { return ['tiepnhan', 'trienkhai', 'bosung'].indexOf(t.status) >= 0; }), assigned: cnt(function (t) { return t.status === 'giao'; }), done: cnt(function (t) { return t.status === 'hoanthanh'; }), dueSoon: cnt(function (t) { return t.dueSoon; }), overdue: cnt(function (t) { return t.overdue; }), waiting: cnt(function (t) { return t.waiting; }) },
        docs: { total: docs.length, month: docs.filter(function (d) { return (d.createdAt || '').slice(0, 7) === td.slice(0, 7); }).length, unreadDeliveries: unreadAll }, reports: { open: reqs.length, notReported: notRep, late: late, awaitingReview: T('subs').filter(function (s) { return s.status === 'submitted'; }).length, reqs: reqs.map(function (r) { return { id: r.id, formName: r.formName, period: r.period, han: r.han, stat: r.stat }; }) },
        petitions: { open: T('petitions').filter(function (p) { return p.status !== 'xacnhan'; }).length, unassigned: T('petitions').filter(function (p) { return p.status === 'moi'; }).length },
        events: A.listEvents(u, { from: td, to: td }), eventsWeek: A.listEvents(u, { from: td, to: addDays(td, 6) }).length, attention: tasks.filter(function (t) { return t.overdue || t.waiting; }).slice(0, 8)
      };
    };

    // ===== Nhân sự & tài khoản (mỗi người một tài khoản; CHỈ lưu thông tin tối thiểu, không lưu hồ sơ cá nhân) =====
    function plain(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
    // Quy tắc tên đăng nhập: chữ cái đầu họ + đệm + tên đầy đủ, không dấu, thêm _vt. VD: Lê Quang Phúc -> lqphuc_vt; trùng thì thêm số: lqphuc2_vt
    function ruleUsername(name) {
      var w = plain(name).replace(/\(.*?\)/g, ' ').replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean); if (!w.length) return '';
      return w.slice(0, -1).map(function (x) { return x[0]; }).join('') + w[w.length - 1];
    }
    function genUsername(name, taken) {
      var b = ruleUsername(name); if (!b) return ''; var un = b + '_vt', i = 1;
      while (taken[un]) { i++; un = b + i + '_vt'; } taken[un] = 1; return un;
    }
    /** Đổi tên đăng nhập hàng loạt theo quy tắc. dryRun=true chỉ xem trước. Mật khẩu giữ nguyên; phiên đăng nhập của người bị đổi bị thu hồi (trừ phiên đang dùng). */
    /** Đặt mật khẩu mặc định chung cho các tài khoản CHƯA đổi mật khẩu lần đầu (mustChange). Không đụng tài khoản đã tự đổi, không đụng chính người thực hiện. Buộc đổi ở lần đăng nhập đầu. Mật khẩu do quản trị nhập khi thao tác, không lưu trong mã. */
    A.setDefaultPasswords = function (u, a) {
      need(u, ['admin']); a = a || {}; var pw = String(a.password || ''); if (pw.length < 8 || !/[a-zA-Z]/.test(pw) || !/\d/.test(pw)) throw err('Mật khẩu cần ít nhất 8 ký tự, gồm chữ và số.');
      var targets = T('users').filter(function (x) { return x.id !== u.id && x.active !== false && x.mustChange === true; });
      if (!a.dryRun) { targets.forEach(function (x) { x.salt = newSalt(); x.passHash = hashPw(pw, x.salt, opts.rounds); x.mustChange = true; store.put('users', x); revokeSessions(x.id); }); if (targets.length) audit(u, 'user_default_pw', targets.length + ' tài khoản'); }
      return { dryRun: !!a.dryRun, count: targets.length };
    };
    A.renameUsersByRule = function (u, a) {
      need(u, ['admin']); a = a || {}; var users = T('users'), taken = {}, plan = [];
      users.forEach(function (x) { taken[x.username] = 1; });
      users.forEach(function (x) {
        var b = ruleUsername(x.name); if (!b) return; var ok = x.username === b + '_vt' || new RegExp('^' + b + '[0-9]+_vt$').test(x.username); if (ok) return;
        delete taken[x.username]; var un = genUsername(x.name, taken); if (un) plan.push({ id: x.id, name: x.name, roleName: ROLES[x.role] || x.role, old: x.username, 'new': un }); else taken[x.username] = 1;
      });
      if (!a.dryRun) { plan.forEach(function (p) { var x = must('users', p.id); x.username = p['new']; store.put('users', x); revokeSessions(x.id, x.id === u.id); }); if (plan.length) audit(u, 'user_rename_rule', plan.length + ' tài khoản'); }
      return { dryRun: !!a.dryRun, count: plan.length, items: plan };
    };
    function genPassword() {
      var LO = 'abcdefghjkmnpqrstuvwxyz', UP = 'ABCDEFGHJKLMNPQRSTUVWXYZ', DG = '23456789', ALL = LO + UP + DG, h = secureHex(24), by = function (i) { return parseInt(h.substr(i * 2, 2), 16); }, out = [], pos = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], i, j, t;
      for (i = 0; i < 10; i++) out.push(ALL[by(i) % ALL.length]);
      for (i = 9; i > 0; i--) { j = by(10 + i) % (i + 1); t = pos[i]; pos[i] = pos[j]; pos[j] = t; }   // vị trí ngẫu nhiên cho 3 ký tự bảo đảm
      out[pos[0]] = DG[by(20) % DG.length]; out[pos[1]] = UP[by(21) % UP.length]; out[pos[2]] = LO[by(22) % LO.length];
      return out.join('');
    }
    var ROLE_BY_NAME = {}; Object.keys(ROLES).forEach(function (k) { ROLE_BY_NAME[plain(ROLES[k])] = k; ROLE_BY_NAME[k] = k; });
    var LOAI_BY_NAME = {}; Object.keys(LOAI).forEach(function (k) { LOAI_BY_NAME[plain(LOAI[k])] = k; LOAI_BY_NAME[k] = k; });
    /** Nhập hàng loạt: hàng {name, username?, role?, loai?, unit (tên) | unitId, chucVu?, dienThoai?, maCB?}. dryRun=true chỉ kiểm tra, không ghi. Mật khẩu ban đầu chỉ trả về MỘT LẦN. */
    A.importUsers = function (u, a) {
      need(u, ['admin']); var rows = a.rows || []; if (!rows.length) throw err('Danh sách trống.'); if (rows.length > 40) throw err('Mỗi lần nhập tối đa 40 người (chia nhỏ danh sách).');
      var taken = {}, unitsByName = {}, ok = [], bad = [];
      T('users').forEach(function (x) { taken[x.username] = 1; }); T('units').forEach(function (x) { unitsByName[plain(x.name)] = x; });
      rows.forEach(function (r, i) {
        var name = clean(r.name, 80); if (!name) return bad.push({ row: i + 1, name: '', reason: 'Thiếu họ tên.' });
        var un = r.unitId ? byId('units', r.unitId) : unitsByName[plain(r.unit)]; var loai = LOAI_BY_NAME[plain(r.loai)] || '';
        var role = r.role ? ROLE_BY_NAME[plain(r.role)] : null; if (r.role && !role) return bad.push({ row: i + 1, name: name, reason: 'Vai trò “' + r.role + '” không hợp lệ.' });
        if (!role) { if (un && un.kind === 'mttq') role = 'mttq'; else if (un && un.kind === 'doanthe') role = 'doanthe'; else if (un && un.kind === 'chibo') role = 'bithu'; else role = loai === 'congchuc' ? 'chuyenvien' : 'lanhdao'; }
        if ((UNITROLE.indexOf(role) >= 0 || PHANHE.indexOf(role) >= 0) && !un) return bad.push({ row: i + 1, name: name, reason: 'Vai trò cấp cơ sở cần đơn vị hợp lệ (không tìm thấy “' + (r.unit || r.unitId || '') + '”).' });
        var uname = r.username ? clean(r.username, 40).toLowerCase() : ''; if (uname) { if (!/^[a-z0-9._-]{3,40}$/.test(uname)) return bad.push({ row: i + 1, name: name, reason: 'Tên đăng nhập không hợp lệ.' }); if (taken[uname]) return bad.push({ row: i + 1, name: name, reason: 'Tên đăng nhập “' + uname + '” đã tồn tại.' }); taken[uname] = 1; } else uname = genUsername(name, taken);
        if (!uname || uname.length < 3) return bad.push({ row: i + 1, name: name, reason: 'Không tạo được tên đăng nhập từ họ tên.' });
        ok.push({ row: i + 1, name: name, username: uname, role: role, roleName: ROLES[role], unitId: un ? un.id : '', unit: un ? un.name : '', loai: loai, chucVu: clean(r.chucVu, 80), dienThoai: clean(r.dienThoai, 20), maCB: clean(r.maCB, 20) });
      });
      if (a.dryRun) return { created: [], planned: ok, skipped: bad };
      var out = ok.map(function (o) { var pw = genPassword(), salt = newSalt(), x = { id: uid('u'), active: true, username: o.username, name: o.name, role: o.role, unitId: o.unitId, loai: o.loai, chucVu: o.chucVu, dienThoai: o.dienThoai, maCB: o.maCB, salt: salt, passHash: hashPw(pw, salt, opts.rounds), mustChange: true }; store.put('users', x); return { row: o.row, name: o.name, username: o.username, password: pw, role: o.roleName, unit: o.unit, chucVu: o.chucVu }; });
      audit(u, 'user_import', out.length + ' tài khoản'); return { created: out, skipped: bad, planned: [], note: 'Mật khẩu ban đầu chỉ hiển thị một lần; người dùng bị buộc đổi ở lần đăng nhập đầu.' };
    };
    A.resetPassword = function (u, a) { need(u, ['admin']); var x = must('users', a.id), pw = genPassword(); x.salt = newSalt(); x.passHash = hashPw(pw, x.salt, opts.rounds); x.mustChange = true; store.put('users', x); revokeSessions(x.id); audit(u, 'user_reset_pw', x.username); return { username: x.username, name: x.name, password: pw }; };
    A.personnelStats = function (u) {
      need(u, STAFF, 'Thống kê nhân sự dành cho khối lãnh đạo, tham mưu.'); var us = T('users').filter(function (x) { return x.active !== false; }), byLoai = {}, byRole = {}, perUnit = {};
      us.forEach(function (x) { var l = LOAI[x.loai] || 'Chưa phân loại'; byLoai[l] = (byLoai[l] || 0) + 1; byRole[ROLES[x.role]] = (byRole[ROLES[x.role]] || 0) + 1; if (x.unitId) { var p = perUnit[x.unitId] = perUnit[x.unitId] || { n: 0 }; p.n++; } });
      var uncovered = T('units').filter(function (x) { return !us.some(function (y) { return y.unitId === x.id && UNITROLE.indexOf(y.role) >= 0; }); }).map(function (x) { return x.name; });
      return { total: us.length, locked: T('users').length - us.length, mustChange: us.filter(function (x) { return x.mustChange; }).length, with2fa: us.filter(function (x) { return x.totp && x.totp.enabled; }).length, byLoai: byLoai, byRole: byRole, units: T('units').length, unitsWithoutAccount: uncovered };
    };
    /** Bảng phân quyền theo chức năng (đối chiếu tự động với mã trong kiểm thử). */
    var PERMS = [
      ['Văn bản', 'Gửi/phát hành văn bản; đọc gợi ý thông tin', 'createDoc', ['admin', 'vanthu', 'chuyenvien'].concat(PHANHE)],
      ['Văn bản', 'Cập nhật tình trạng tiếp nhận (đã đọc, xác nhận, thực hiện)', 'docProgress', UNITROLE.concat(PHANHE)],
      ['Nhiệm vụ', 'Giao nhiệm vụ, ghi ý kiến chỉ đạo', 'createTask', ['admin', 'thuongtruc', 'chuyenvien'].concat(PHANHE)],
      ['Báo cáo', 'Nhập và gửi báo cáo của đơn vị', 'submitReport', UNITROLE.concat(PHANHE)],
      ['Báo cáo', 'Kiểm tra, duyệt, trả lại báo cáo', 'reviewReport', ['admin', 'chuyenvien', 'ldcq']],
      ['Báo cáo', 'Tạo yêu cầu báo cáo', 'createReportReq', ['admin', 'chuyenvien', 'thuongtruc', 'ldcq']],
      ['Báo cáo', 'Tổng hợp, so sánh, truy xuất nguồn số liệu', 'aggregate', ['admin', 'chuyenvien', 'thuongtruc', 'lanhdao', 'ldcq']],
      ['Báo cáo', 'Dự thảo báo cáo từ số liệu đã duyệt', 'draftReport', ['admin', 'chuyenvien']],
      ['Biểu mẫu', 'Tạo/sửa biểu mẫu, cài mẫu', 'saveForm', ['admin', 'chuyenvien']],
      ['Lịch', 'Thêm lịch, đồng bộ lịch', 'addEvent', ['admin', 'chuyenvien', 'vanthu', 'thuongtruc'].concat(PHANHE)],
      ['Kiến nghị', 'Phân công, xử lý kiến nghị (người gửi vẫn xem/bổ sung kiến nghị của mình)', 'petitionAction', ['admin', 'chuyenvien', 'thuongtruc'], 'skip'],
      ['Điều hành', 'Xem bảng điều hành (dashboard)', 'hub', STAFF.concat(PHANHE)],
      ['Danh bạ', 'Nhập, cập nhật danh bạ cá nhân', 'importContacts', ['admin', 'chuyenvien']],
      ['Điều hành', 'Xem chỉ tiêu', 'listIndicators', STAFF],
      ['Điều hành', 'Thống kê nhân sự', 'personnelStats', STAFF],
      ['Danh mục', 'Sửa đơn vị, nhóm đơn vị', 'saveUnit', ['admin', 'chuyenvien']],
      ['Hệ thống', 'Tài khoản: tạo, nhập hàng loạt, khóa, cấp lại mật khẩu, đặt lại 2FA', 'saveUser', ['admin']],
      ['Hệ thống', 'Cấu hình, nhật ký, sao lưu/khôi phục', 'auditLog', ['admin']]
    ];
    A.permMatrix = function (u) { var roles = Object.keys(ROLES); return { roles: roles.map(function (k) { return { key: k, name: ROLES[k] }; }), rows: PERMS.map(function (p) { return { group: p[0], label: p[1], fn: p[2], allow: roles.filter(function (k) { return p[3].indexOf(k) >= 0; }) }; }), note: 'Vai trò cấp cơ sở (Bí thư chi bộ, MTTQ, Đoàn thể) chỉ thấy và thao tác dữ liệu của đơn vị mình. Mọi kiểm tra thực hiện ở máy chủ.' }; };
    A.permProbe = function (u) { need(u, ['admin']); return PERMS.filter(function (p) { return !p[4]; }).map(function (p) { return { fn: p[2], allow: p[3] }; }); };

    // ===== Ghi chú cá nhân (riêng từng người, không ai khác xem) =====
    A.getNote = function (u, a) { var ref = String(a.ref || ''); if (!/^[a-z]+:[\w-]{1,60}$/.test(ref)) throw err('Đối tượng ghi chú không hợp lệ.'); var n = byId('notes', u.id + ':' + ref); return { text: n ? n.text : '', at: n ? n.at : '' }; };
    A.saveNote = function (u, a) {
      var ref = String(a.ref || ''); if (!/^[a-z]+:[\w-]{1,60}$/.test(ref)) throw err('Đối tượng ghi chú không hợp lệ.'); var text = String(a.text || '').slice(0, 1500), id = u.id + ':' + ref;
      if (!text.trim()) { store.del('notes', id); return { text: '', at: '' }; } var n = { id: id, userId: u.id, ref: ref, text: text, at: stamp() }; store.put('notes', n); return { text: n.text, at: n.at };
    };
    // ===== Báo cáo từ Google Sheet: nhận bảng số liệu (CSV đã đọc ở trình duyệt hoặc Apps Script), lưu bản chụp để hiện dashboard =====
    A.importSheetReport = function (u, a) {
      need(u, ['admin', 'chuyenvien'], 'Chỉ Quản trị/Chuyên viên được cập nhật báo cáo từ Google Sheet.'); var nguon = clean(a.nguon, 80) || 'Google Sheet', rows = arr(a.rows), ok = [], bad = 0;
      if (rows.length > 500) throw err('Tối đa 500 dòng mỗi lần.');
      rows.forEach(function (r) { var gt = parseFloat(String(r.giaTri == null ? '' : r.giaTri).replace(/\s/g, '').replace(',', '.')), mt = r.mucTieu === '' || r.mucTieu == null ? null : parseFloat(String(r.mucTieu).replace(',', '.')), dv = clean(r.donVi, 80), ct = clean(r.chiTieu, 80); if (!dv || !ct || isNaN(gt)) { bad++; return; } ok.push({ donVi: dv, chiTieu: ct, ky: clean(r.ky, 30), giaTri: gt, mucTieu: mt == null || isNaN(mt) ? null : mt }); });
      if (!ok.length) throw err('Không có dòng hợp lệ. Bảng cần các cột: Đơn vị, Chỉ tiêu, Giá trị (và tùy chọn: Mục tiêu, Kỳ).');
      T('sheetrep').filter(function (x) { return x.nguon === nguon; }).forEach(function (x) { store.del('sheetrep', x.id); }); var at = stamp();
      ok.forEach(function (r) { store.put('sheetrep', { id: uid('sr'), nguon: nguon, donVi: r.donVi, chiTieu: r.chiTieu, ky: r.ky, giaTri: r.giaTri, mucTieu: r.mucTieu, at: at }); });
      audit(u, 'sheet_report_import', nguon + ': ' + ok.length + ' dòng'); return { n: ok.length, skipped: bad, at: at };
    };
    A.sheetReport = function (u) {
      need(u, STAFF, 'Báo cáo từ Google Sheet dành cho khối lãnh đạo, tham mưu.'); var rows = T('sheetrep'), g = {}, at = '', nguon = '';
      rows.forEach(function (r) { var k = r.chiTieu + '|' + r.ky; var x = g[k] = g[k] || { chiTieu: r.chiTieu, ky: r.ky, items: [], tong: 0 }; x.items.push({ donVi: r.donVi, giaTri: r.giaTri, mucTieu: r.mucTieu }); x.tong += r.giaTri; if (r.at > at) { at = r.at; nguon = r.nguon; } });
      var groups = Object.keys(g).map(function (k) { g[k].items.sort(function (a, b) { return b.giaTri - a.giaTri; }); return g[k]; });
      return { updated: at, nguon: nguon, groups: groups.slice(0, 12), rows: rows.length };
    };

    // ===== Dashboard trực quan =====
    A.dashboard = function (u) {
      var hub = A.hub(u), tasks = T('tasks').map(derive), td = today(), st = {};
      Object.keys(TASK_STATUS).forEach(function (k) { st[k] = 0; }); var late = 0, soon = 0; tasks.forEach(function (t) { st[t.status]++; if (t.overdue) late++; else if (t.dueSoon && t.status !== 'hoanthanh') soon++; });
      var months = [], i, d; for (i = 5; i >= 0; i--) { d = new Date(td.slice(0, 4), +td.slice(5, 7) - 1 - i, 1); months.push(d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2)); }
      var docs = T('docs'), perMonth = months.map(function (m) { return { m: m.slice(5) + '/' + m.slice(2, 4), n: docs.filter(function (x) { return (x.createdAt || '').slice(0, 7) === m; }).length }; });
      var reqs = T('reqs').filter(function (r) { return !r.closed; }).map(function (r) { return reqOut(u, r); }), rq = reqs[0] || null;
      var recv = T('recv'), rs = { sent: 0, read: 0, ack: 0, done: 0 }; recv.forEach(function (x) { rs[x.status] = (rs[x.status] || 0) + 1; });
      var per = {}; reqs.forEach(function (r) { r.units.forEach(function (x) { var k = x.unit; per[k] = per[k] || { unit: k, approved: 0, total: 0 }; per[k].total++; if (x.status === 'approved' || x.status === 'submitted') per[k].approved++; }); });
      var worst = Object.keys(per).map(function (k) { return per[k]; }).sort(function (a, b) { return (a.approved / a.total) - (b.approved / b.total); }).slice(0, 8);
      return { date: td, hub: hub, taskStatus: st, taskStatusNames: TASK_STATUS, late: late, soon: soon, docsPerMonth: perMonth, recv: rs, openReq: rq ? { name: rq.formName, period: rq.period, han: rq.han, stat: rq.stat } : null, unitsReport: worst, people: isPH(u) ? { total: usersOfUnit(u.unitId).length, units: 1, unitsWithoutAccount: [], byLoai: {}, byRole: {} } : A.personnelStats(u), sheet: isPH(u) ? { updated: '', nguon: '', groups: [], rows: 0 } : A.sheetReport(u) };
    };

    // ===== Sao lưu / phục hồi =====
    var TABLES = ['users', 'units', 'groups', 'docs', 'recv', 'tasks', 'forms', 'reqs', 'subs', 'baseline', 'events', 'indic', 'petitions', 'notifs', 'audit', 'config', 'synclog', 'sheetrep', 'notes', 'contacts'];
    A.backup = function (u) { need(u, ['admin']); var o = { version: 1, at: stamp(), tables: {} }; TABLES.filter(function (t) { return t !== 'notes'; }).forEach(function (t) { o.tables[t] = T(t); }); audit(u, 'backup', ''); return o; };
    A.restore = function (u, a) { need(u, ['admin']); if (!a.backup || a.backup.version !== 1) throw err('Tệp sao lưu không hợp lệ.'); var keepMe = byId('users', u.id); TABLES.forEach(function (t) { if (a.backup.tables[t]) store.replaceAll(t, a.backup.tables[t]); }); if (!byId('users', u.id) && keepMe) store.put('users', keepMe); store.replaceAll('sessions', []); audit(u, 'restore', a.backup.at); return { ok: true }; };

    var PUBLIC = { login: 1 };
    function call(token, fn, args) {
      if (fn === 'login') return login(args && args.username, args && args.password, args && args.code);
      if (!A[fn]) throw err('Chức năng không tồn tại.', 'NOFN');
      var u = auth(token); curTokId = tokenId(String(token)); if (u.mustChange && fn !== 'changePassword' && fn !== 'me') throw err('Cần đổi mật khẩu trước khi sử dụng.', 'MUSTCHANGE');
      if (must2fa(u) && ['me', 'changePassword', 'totpSetup', 'totpEnable'].indexOf(fn) < 0) throw err('Vai trò của bạn bắt buộc bật xác thực hai lớp. Hãy cài đặt trước khi sử dụng.', 'MUST2FA');
      CUR = isPH(u) ? (u.unitId || '~') : null;
      try { return A[fn](u, args || {}); } finally { CUR = null; }
    }
    function logout(token) { if (token) store.del('sessions', tokenId(String(token))); return { ok: true }; }
    return { call: call, logout: logout, A: A, TABLES: TABLES, today: today };
  }

  // kho dữ liệu trong bộ nhớ (Node, kiểm thử, chế độ trình diễn)
  function MemStore(initial, onChange) {
    var d = initial || {};
    return {
      data: d,
      all: function (t) { return (d[t] = d[t] || []).slice(); },
      put: function (t, o) { var a = (d[t] = d[t] || []); for (var i = 0; i < a.length; i++) if (a[i].id === o.id) { a[i] = JSON.parse(JSON.stringify(o)); onChange && onChange(t); return; } a.push(JSON.parse(JSON.stringify(o))); onChange && onChange(t); },
      del: function (t, id) { d[t] = (d[t] || []).filter(function (x) { return x.id !== id; }); onChange && onChange(t); },
      replaceAll: function (t, rows) { d[t] = JSON.parse(JSON.stringify(rows)); onChange && onChange(t); }
    };
  }
  var api = { create: create, MemStore: MemStore, extractMeta: extractMeta, parseWeekGrid: parseWeekGrid, hashPw: hashPw, sha256: sha256, secureHex: secureHex, totpAt: totpAt, b32enc: b32enc, pbkdf2: pbkdf2, DEFAULT_ROUNDS: DEFAULT_ROUNDS, newSalt: newSalt, ROLES: ROLES, STAFF: STAFF, UNITROLE: UNITROLE, TASK_STATUS: TASK_STATUS, RECV_STATUS: RECV_STATUS, REPORT_STATUS: REPORT_STATUS, SOURCES: SOURCES_ALL, FKINDS: { nen: 'Số liệu nền (kế thừa)', dinhky: 'Dữ liệu định kỳ', phatsinh: 'Dữ liệu phát sinh' }, norm: norm, addDays: addDays, isoDate: isoDate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.EPartyCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

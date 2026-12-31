/* Tiếp nhận văn bản (v1.0): kéo-thả/chọn nhiều tệp, đọc PDF/Word/ảnh NGAY TRÊN THIẾT BỊ (thư viện nằm trong ứng dụng, không gửi tài liệu ra dịch vụ bên ngoài),
   gợi ý số, ký hiệu, ngày, trích yếu, hạn… để Văn thư kiểm tra rồi mới phát hành. */
(function () {
  var h = UI.h, V = EP.V;
  var loaded = {};
  function loadScript(src) { return loaded[src] || (loaded[src] = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { delete loaded[src]; rej({ userMessage: 'Không tải được thành phần đọc tệp (' + src + '). Kiểm tra kết nối lần đầu.' }); }; document.head.appendChild(s); })); }
  function readAs(file, how) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = function () { rej({ userMessage: 'Không đọc được tệp ' + file.name }); }; fr[how](file); }); }
  var ext = function (n) { return (/\.([a-z0-9]+)$/i.exec(n) || [, ''])[1].toLowerCase(); };

  // ---- Word (.docx): giải nén và lấy chữ trong word/document.xml ----
  function docxText(file) {
    return Promise.all([loadScript('vendor/fflate/fflate.min.js'), readAs(file, 'readAsArrayBuffer')]).then(function (r) {
      var z = fflate.unzipSync(new Uint8Array(r[1]), { filter: function (f) { return /^word\/(document|header\d*|footer\d*)\.xml$/.test(f.name); } }), x = z['word/document.xml'];
      if (!x) throw { userMessage: 'Tệp Word không đọc được (có thể bị đặt mật khẩu hoặc hỏng).' };
      var xml = fflate.strFromU8(x);
      xml = xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<[^>]+>/g, '');
      return xml.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, function (m, d) { return String.fromCharCode(+d); }).replace(/\n{3,}/g, '\n\n').trim();
    });
  }
  // ---- OCR cục bộ (Tesseract + dữ liệu tiếng Việt nằm trong ứng dụng) ----
  var ocrWorker = null, curP = null;
  function ocrInit(onp) {
    if (ocrWorker) return ocrWorker;
    return ocrWorker = loadScript('vendor/tesseract/tesseract.min.js').then(function () {
      return Tesseract.createWorker('vie', 1, { workerPath: 'vendor/tesseract/worker.min.js', corePath: 'vendor/tesseract/', langPath: 'vendor/tesseract/lang', gzip: true, workerBlobURL: false, logger: function (m) { if (curP && m.status === 'recognizing text') curP(Math.round(m.progress * 100)); } });
    }).catch(function (e) { ocrWorker = null; throw e.userMessage ? e : { userMessage: 'Không khởi động được bộ nhận dạng chữ (OCR) trên thiết bị này.' }; });
  }
  var ocrQ = Promise.resolve();   // một bộ OCR chỉ xử lý lần lượt từng ảnh; chạy chồng sẽ treo
  function ocrImage(src, onp) { var job = ocrQ.then(function () { return ocrInit(onp); })
    .then(function (w) { curP = onp; return w.recognize(src); }).then(function (r) { curP = null; return r.data.text; }, function (e) { curP = null; throw e; }); ocrQ = job.then(function () { }, function () { }); return job; }
  // ---- PDF ----
  function pdfText(file, onp) {
    return Promise.all([loadScript('vendor/pdf/pdf.min.js'), readAs(file, 'readAsArrayBuffer')]).then(function (r) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf/pdf.worker.min.js';
      return pdfjsLib.getDocument({ data: new Uint8Array(r[1]) }).promise;
    }).then(function (pdf) {
      var n = Math.min(pdf.numPages, 6), out = [], i = 1, ocrUsed = false;
      function page() {
        if (i > n) return { text: out.join('\n\n').trim(), pages: pdf.numPages, ocr: ocrUsed };
        return pdf.getPage(i).then(function (p) {
          return p.getTextContent().then(function (tc) { var t = tc.items.map(function (it) { return it.str + (it.hasEOL ? '\n' : ' '); }).join('').replace(/[ \t]+\n/g, '\n').trim(); if (t.length >= 40) return t; return renderOcr(p); });
        }).then(function (t) { out.push(t); i++; return page(); });
      }
      function renderOcr(p) { ocrUsed = true; var vp = p.getViewport({ scale: 2 }), cv = document.createElement('canvas'); cv.width = vp.width; cv.height = vp.height; return p.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise.then(function () { return ocrImage(cv, onp); }); }
      return page();
    });
  }
  /** Đọc một tệp → { text, method, note } ; không bao giờ ném lỗi ra ngoài (tệp không đọc được vẫn đính kèm được). */
  function extract(file, onp) {
    var e = ext(file.name), p;
    if (e === 'txt') p = readAs(file, 'readAsText').then(function (t) { return { text: t, method: 'Văn bản thuần' }; });
    else if (e === 'docx') p = docxText(file).then(function (t) { return { text: t, method: 'Đọc trực tiếp tệp Word' }; });
    else if (e === 'pdf') p = pdfText(file, onp).then(function (r) { return { text: r.text, method: r.ocr ? 'PDF dạng ảnh – nhận dạng chữ (OCR) trên thiết bị' : 'Đọc trực tiếp chữ trong PDF' }; });
    else if (/^(png|jpe?g|webp)$/.test(e)) p = ocrImage(file, onp).then(function (t) { return { text: t, method: 'Ảnh – nhận dạng chữ (OCR) trên thiết bị' }; });
    else p = Promise.resolve({ text: '', method: 'Định dạng ' + e.toUpperCase() + ' chưa tự đọc được', note: 'Văn thư nhập thông tin thủ công.' });
    return p.catch(function (er) { return { text: '', method: 'Không đọc được', note: er.userMessage || 'Lỗi đọc tệp' }; });
  }
  EP.Intake = { extract: extract, loadScript: loadScript };

  // ---- Giao diện hàng đợi tiếp nhận ----
  var FIELDS = [['so', 'Số'], ['kyHieu', 'Ký hiệu'], ['ngay', 'Ngày ban hành', 'date'], ['coQuan', 'Cơ quan ban hành'], ['loai', 'Loại'], ['hanBaoCao', 'Hạn báo cáo', 'date']];
  V.intake = function (files, done) {
    var rows = [], list = h('div'), msg = h('div', { class: 'err' }), picker = EP.unitPicker([]), m;
    var dz = h('div', { class: 'dropzone', tabindex: '0', on: { dragover: function (e) { e.preventDefault(); dz.classList.add('over'); }, dragleave: function () { dz.classList.remove('over'); }, drop: function (e) { e.preventDefault(); dz.classList.remove('over'); add(e.dataTransfer.files); } } },
      h('b', null, '📥 Kéo thả nhiều tệp vào đây'), h('div', { class: 'hint' }, 'hoặc'), h('button', { class: 'btn pri', on: { click: function () { inp.click(); } } }, 'Chọn tệp từ điện thoại / máy tính'), h('div', { class: 'hint' }, 'PDF, Word (.docx), ảnh chụp, TXT. Hệ thống tự đọc ngay trên thiết bị và gợi ý thông tin; tài liệu không gửi ra dịch vụ bên ngoài.'));
    var inp = h('input', { type: 'file', multiple: true, accept: '.pdf,.doc,.docx,.xls,.xlsx,.txt,.png,.jpg,.jpeg,.webp', style: 'display:none', on: { change: function () { add(inp.files); inp.value = ''; } } });
    function add(fl) { Array.prototype.forEach.call(fl, function (f) { if (rows.length >= 20) return UI.toast('Tối đa 20 tệp mỗi lần.', 'bad'); addRow(f); }); }
    function addRow(file) {
      var r = { file: file, f: {}, ok: h('input', { type: 'checkbox' }), st: h('div', { class: 'hint' }, '⏳ Đang đọc tệp…'), att: null, pub: false };
      rows.push(r); var meta = h('div', { class: 'grid g3' });
      FIELDS.forEach(function (x) { r.f[x[0]] = h('input', { type: x[2] || 'text' }); meta.appendChild(UI.field(x[1], r.f[x[0]])); });
      r.f.trichYeu = h('textarea', { style: 'min-height:56px' }); r.f.sanPham = h('input', { type: 'text' }); r.f.donViChuTri = h('input', { type: 'text' }); r.f.noiDung = h('textarea', { style: 'display:none' });
      r.el = h('div', { class: 'card' }, h('div', { class: 'row' }, h('b', { class: 'sp' }, '📎 ' + file.name + ' (' + Math.round(file.size / 1024) + ' KB)'), h('button', { class: 'btn sm', on: { click: function () { rows.splice(rows.indexOf(r), 1); r.el.remove(); } } }, 'Bỏ')), r.st, UI.field('Trích yếu', r.f.trichYeu), meta, UI.field('Đơn vị chủ trì', r.f.donViChuTri), UI.field('Sản phẩm yêu cầu', r.f.sanPham), r.f.noiDung, h('label', { style: 'display:flex;gap:8px;align-items:center;margin-top:6px' }, r.ok, h('b', null, 'Văn thư đã kiểm tra thông tin của văn bản này')));
      list.appendChild(r.el);
      API.saveFile(file).then(function (a) { r.att = a; }, function (e) { r.st.textContent = '⚠ ' + (e.userMessage || 'Không lưu được tệp'); r.err = true; });
      var t0 = Date.now(); EP.Intake.extract(file, function (p) { r.st.textContent = '⏳ Nhận dạng chữ… ' + p + '%'; }).then(function (x) {
        r.text = x.text; if (x.text.length > 20) { r.f.noiDung.value = x.text.slice(0, 3000); return API.call('extractMeta', { text: x.text.slice(0, 20000) }).then(function (s) { ['so', 'kyHieu', 'ngay', 'coQuan', 'loai', 'hanBaoCao', 'trichYeu', 'sanPham', 'donViChuTri'].forEach(function (k) { if (s[k]) r.f[k].value = s[k]; }); r.st.textContent = '✔ ' + x.method + ' · ' + x.text.length + ' ký tự · ' + Math.round((Date.now() - t0) / 100) / 10 + ' giây. Thông tin dưới đây là GỢI Ý, cần kiểm tra.'; }); }
        r.st.textContent = '⚠ ' + x.method + (x.note ? ' – ' + x.note : ' – không có chữ để gợi ý.') + ' Nhập thông tin thủ công.'; if (!r.f.trichYeu.value) r.f.trichYeu.value = file.name.replace(/\.[^.]+$/, '');
      }).catch(function (e) { r.st.textContent = '⚠ ' + (e.userMessage || 'Không gợi ý được') + ' Nhập thủ công.'; });
    }
    var go = h('button', { class: 'btn pri big', on: { click: publish } }, 'Phát hành các văn bản đã kiểm tra');
    function publish() {
      msg.textContent = ''; var todo = rows.filter(function (r) { return !r.pub; }), bad = todo.filter(function (r) { return !r.ok.checked; });
      if (!todo.length) return UI.toast('Chưa có văn bản nào.'); if (bad.length) { msg.textContent = 'Còn ' + bad.length + ' văn bản chưa được đánh dấu “đã kiểm tra”. Hệ thống không tự phát hành khi Văn thư chưa xác nhận.'; return; }
      var un = picker.get(); if (!un.length) { msg.textContent = 'Chọn nơi nhận ở phần cuối.'; return; }
      if (todo.some(function (r) { return !r.att; })) { msg.textContent = 'Tệp còn đang được lưu, thử lại sau vài giây.'; return; }
      go.disabled = true; var done_ = [], seq = Promise.resolve();
      todo.forEach(function (r) { seq = seq.then(function () { var a = { files: [r.att], unitIds: un }; Object.keys(r.f).forEach(function (k) { a[k] = r.f[k].value; }); return API.call('createDoc', a).then(function (d) { r.pub = true; r.el.style.opacity = .55; r.st.textContent = '✔ Đã phát hành tới ' + d.recipients.length + ' đơn vị'; done_.push(d); r.doc = d; r.el.appendChild(shareBtn(d)); }, function (e) { r.st.textContent = e.code === 'DUPLICATE' ? '⚠ Trùng văn bản đã gửi (số/ký hiệu/ngày). Sửa thông tin hoặc bỏ.' : '⚠ ' + e.userMessage; }); }); });
      seq.then(function () { go.disabled = false; if (done_.length) UI.toast('Đã phát hành ' + done_.length + ' văn bản', 'ok'); if (done) done(); });
    }
    m = UI.modal('Tiếp nhận văn bản', h('div', null, dz, inp, list, h('h3', null, 'Nơi nhận (áp dụng cho các văn bản trong lần này)'), picker.el, msg, go), { wide: true, sticky: true });
    if (files && files.length) add(files);
    return m;
  };
  /** Nút chia sẻ liên kết mở thẳng văn bản (dán vào Zalo): người nhận bấm là vào đúng văn bản, không nhập lại. */
  function shareBtn(d) { var url = location.origin + location.pathname + '#/docs?open=' + d.id, txt = (d.loai ? d.loai + ' ' : '') + (d.so ? 'số ' + d.so + '/' + d.kyHieu + ' ' : '') + '– ' + d.trichYeu; return h('button', { class: 'btn sm', on: { click: function () { EP.shareLink(txt, url); } } }, '↗ Chia sẻ liên kết (Zalo…)'); }
  EP.shareDocBtn = shareBtn;
  EP.shareLink = function (text, url) { if (navigator.share) navigator.share({ title: 'Văn bản', text: text, url: url }).catch(function () {}); else { var s = text + '\n' + url; if (navigator.clipboard) navigator.clipboard.writeText(s).then(function () { UI.toast('Đã sao chép liên kết, dán vào Zalo.', 'ok'); }); else prompt('Sao chép nội dung này:', s); } };
  // ---- nhận tệp chia sẻ từ điện thoại (Web Share Target, Android/Chrome) ----
  EP.takeShared = function () { if (!('caches' in window)) return Promise.resolve([]); return caches.open('ep-share').then(function (c) { return c.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return c.match(k).then(function (r) { return r.blob().then(function (b) { return new File([b], decodeURIComponent((r.headers.get('x-name') || 'tep')), { type: b.type }); }); }); })).then(function (fs) { return Promise.all(ks.map(function (k) { return c.delete(k); })).then(function () { return fs; }); }); }); }).catch(function () { return []; }); };
})();

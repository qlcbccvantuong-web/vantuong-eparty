/* Tiện ích giao diện dùng chung (không dùng innerHTML với dữ liệu người dùng → chống XSS) */
(function (g) {
  function h(tag, attrs) {
    var el = document.createElement(tag), kids = Array.prototype.slice.call(arguments, 2);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k]; if (v == null || v === false) return;
      if (k === 'class') el.className = v; else if (k === 'on') Object.keys(v).forEach(function (ev) { el.addEventListener(ev, v[ev]); });
      else if (k === 'value') el.value = v; else if (k === 'checked') el.checked = !!v; else if (k === 'disabled') el.disabled = !!v; else el.setAttribute(k, v === true ? '' : v);
    });
    (function add(list) { list.forEach(function (c) { if (c == null || c === false) return; if (Array.isArray(c)) return add(c); el.appendChild(c.nodeType ? c : document.createTextNode(String(c))); }); })(kids);
    return el;
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function toast(msg, kind) { var t = h('div', { class: 'toast ' + (kind || '') }, msg); document.body.appendChild(t); setTimeout(function () { t.remove(); }, kind === 'bad' ? 5200 : 2600); }
  function modal(title, body, opts) {
    opts = opts || {}; var m = h('div', { class: 'modal', on: { mousedown: function (e) { if (e.target === m && !opts.sticky) close(); } } });
    function close() { m.remove(); opts.onClose && opts.onClose(); }
    var box = h('div', { class: 'box', style: opts.wide ? 'max-width:980px' : null }, h('div', { class: 'hd' }, h('h2', null, title), h('button', { class: 'btn sm', on: { click: close }, 'aria-label': 'Đóng' }, '✕')), body);
    m.appendChild(box); document.body.appendChild(m); m.close = close; return m;
  }
  function fmtDate(s) { if (!s) return ''; var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); return m ? m[3] + '/' + m[2] + '/' + m[1] : s; }
  function fmtTs(s) { if (!s) return ''; return fmtDate(s) + ' ' + String(s).slice(11, 16); }
  function chip(text, kind) { return h('span', { class: 'chip ' + (kind || '') }, text); }
  function field(label, input, hint) { if (input && input.tagName === 'INPUT' && input.type === 'password') { var pin = input; input = h('span', { class: 'pwwrap' }, pin, h('button', { type: 'button', class: 'pweye', title: 'Hiện hoặc ẩn mật khẩu', 'aria-label': 'Hiện hoặc ẩn mật khẩu', on: { click: function (e) { var hide = pin.type === 'password'; pin.type = hide ? 'text' : 'password'; e.currentTarget.textContent = hide ? '🙈' : '👁'; } } }, '👁')); } return h('label', { class: 'f' }, h('span', null, label), input, hint ? h('div', { class: 'hint' }, hint) : null); }
  function bar(pct, cls) { return h('div', { class: 'bar ' + (cls || '') }, h('i', { style: 'width:' + Math.max(0, Math.min(100, pct || 0)) + '%' })); }
  function download(name, mime, text, bom) { var b = new Blob([bom ? '\ufeff' + text : text], { type: mime + ';charset=utf-8' }); var a = h('a', { href: URL.createObjectURL(b), download: name }); document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); URL.revokeObjectURL(a.href); }, 500); }
  function csv(rows) { return rows.map(function (r) { return r.map(function (c) { c = c == null ? '' : String(c); return /[",\n;]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n'); }
  function htmlTable(title, rows) { var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }; return '<html><head><meta charset="utf-8"><title>' + esc(title) + '</title></head><body style="font-family:Times New Roman;font-size:13pt"><h2 style="text-align:center">' + esc(title) + '</h2><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;width:100%">' + rows.map(function (r, i) { return '<tr>' + r.map(function (c) { return (i ? '<td>' : '<th>') + esc(c) + (i ? '</td>' : '</th>'); }).join('') + '</tr>'; }).join('') + '</table></body></html>'; }
  g.UI = { h: h, $: $, toast: toast, modal: modal, fmtDate: fmtDate, fmtTs: fmtTs, chip: chip, field: field, bar: bar, download: download, csv: csv, htmlTable: htmlTable };
})(window);

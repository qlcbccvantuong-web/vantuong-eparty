/* Biểu đồ SVG thuần, không thư viện. Màu theo bộ nhận diện dashboard tối (xanh đậm – cam). */
(function (g) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg', PAL = ['#FF8A3D', '#4DA3FF', '#3DDC97', '#B28DFF', '#FFD166', '#FF6B8B'];
  function s(tag, at, kids) { var e = document.createElementNS(NS, tag); for (var k in at) if (at[k] != null) e.setAttribute(k, at[k]); (kids || []).forEach(function (c) { if (c) e.appendChild(c); }); return e; }
  function t(x, y, txt, at) { var e = s('text', Object.assign({ x: x, y: y }, at || {})); e.textContent = txt; return e; }
  var uid = 0;
  function grad(defs, id, c1, c2, vert) { defs.appendChild(s('linearGradient', { id: id, x1: 0, y1: 0, x2: vert ? 0 : 1, y2: vert ? 1 : 0 }, [s('stop', { offset: '0%', 'stop-color': c1 }), s('stop', { offset: '100%', 'stop-color': c2 })])); }
  function svg(w, h, label) { return s('svg', { viewBox: '0 0 ' + w + ' ' + h, width: '100%', role: 'img', 'aria-label': label || '', class: 'ch' }); }
  var C = g.EPCharts = {
    PAL: PAL,
    /** Vòng tròn phần trăm: value 0..100 */
    ring: function (value, label, color) {
      var v = Math.max(0, Math.min(100, value || 0)), r = 42, c = 2 * Math.PI * r, id = 'rg' + (++uid), el = svg(120, 120, label + ' ' + Math.round(v) + '%'), d = s('defs');
      grad(d, id, color || PAL[0], '#FFC27A'); el.appendChild(d);
      el.appendChild(s('circle', { cx: 60, cy: 60, r: r, fill: 'none', stroke: 'rgba(255,255,255,.12)', 'stroke-width': 12 }));
      el.appendChild(s('circle', { cx: 60, cy: 60, r: r, fill: 'none', stroke: 'url(#' + id + ')', 'stroke-width': 12, 'stroke-linecap': 'round', 'stroke-dasharray': (c * v / 100) + ' ' + c, transform: 'rotate(-90 60 60)' }));
      el.appendChild(t(60, 66, Math.round(v) + '%', { 'text-anchor': 'middle', class: 'big' })); return el;
    },
    /** Bánh vòng nhiều phần: items [{label,value,color}] */
    donut: function (items, centerTop, centerSub) {
      var tot = items.reduce(function (a, b) { return a + b.value; }, 0), el = svg(140, 140, 'Biểu đồ vòng: ' + items.map(function (i) { return i.label + ' ' + i.value; }).join(', ')), r = 52, c = 2 * Math.PI * r, off = 0;
      el.appendChild(s('circle', { cx: 70, cy: 70, r: r, fill: 'none', stroke: 'rgba(255,255,255,.1)', 'stroke-width': 18 }));
      if (tot) items.forEach(function (it, i) { var len = c * it.value / tot; if (!it.value) return; el.appendChild(s('circle', { cx: 70, cy: 70, r: r, fill: 'none', stroke: it.color || PAL[i % PAL.length], 'stroke-width': 18, 'stroke-dasharray': Math.max(0, len - 2) + ' ' + (c - Math.max(0, len - 2)), 'stroke-dashoffset': -off, transform: 'rotate(-90 70 70)' }, [s('title', {}, [document.createTextNode(it.label + ': ' + it.value)])])); off += len; });
      el.appendChild(t(70, 72, String(centerTop == null ? tot : centerTop), { 'text-anchor': 'middle', class: 'big' })); if (centerSub) el.appendChild(t(70, 90, centerSub, { 'text-anchor': 'middle', class: 'sm' })); return el;
    },
    /** Cột gradient: items [{label,value}] */
    bars: function (items, o) {
      o = o || {}; var W = 360, H = 190, pl = 28, pb = 28, pt = 18, n = items.length || 1, max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1])), bw = Math.min(34, (W - pl) / n * .55), id = 'bg' + (++uid), el = svg(W, H, o.label || 'Biểu đồ cột'), d = s('defs'); grad(d, id, o.color || PAL[0], 'rgba(255,138,61,.15)', true); el.appendChild(d);
      (max < 4 ? Array.apply(null, Array(max + 1)).map(function (_, i) { return i / max; }) : [0, .5, 1]).forEach(function (f) { var y = pt + (H - pt - pb) * (1 - f); el.appendChild(s('line', { x1: pl, x2: W, y1: y, y2: y, stroke: 'rgba(255,255,255,.1)' })); el.appendChild(t(pl - 4, y + 3, Math.round(max * f), { 'text-anchor': 'end', class: 'sm' })); });
      items.forEach(function (it, i) { var x = pl + (W - pl) / n * (i + .5), hh = (H - pt - pb) * it.value / max; el.appendChild(s('rect', { x: x - bw / 2, y: H - pb - hh, width: bw, height: Math.max(hh, it.value ? 2 : 0), rx: 5, fill: 'url(#' + id + ')' }, [s('title', {}, [document.createTextNode(it.label + ': ' + it.value)])])); el.appendChild(t(x, H - pb - hh - 5, it.value, { 'text-anchor': 'middle', class: 'sm hi' })); el.appendChild(t(x, H - 10, it.label, { 'text-anchor': 'middle', class: 'sm' })); });
      return el;
    },
    /** Đường + vùng: items [{label,value}] */
    area: function (items, o) {
      o = o || {}; var W = 360, H = 170, pl = 26, pb = 26, pt = 14, n = items.length, max = Math.max.apply(null, items.map(function (i) { return i.value; }).concat([1])), id = 'ar' + (++uid), el = svg(W, H, o.label || 'Biểu đồ đường'), d = s('defs'); grad(d, id, 'rgba(77,163,255,.55)', 'rgba(77,163,255,0)', true); el.appendChild(d);
      var X = function (i) { return pl + (W - pl - 8) * (n > 1 ? i / (n - 1) : .5); }, Y = function (v) { return pt + (H - pt - pb) * (1 - v / max); };
      (max < 4 ? Array.apply(null, Array(max + 1)).map(function (_, i) { return i / max; }) : [0, .5, 1]).forEach(function (f) { var y = pt + (H - pt - pb) * (1 - f); el.appendChild(s('line', { x1: pl, x2: W, y1: y, y2: y, stroke: 'rgba(255,255,255,.1)' })); el.appendChild(t(pl - 4, y + 3, Math.round(max * f), { 'text-anchor': 'end', class: 'sm' })); });
      if (n) { var pts = items.map(function (it, i) { return X(i) + ',' + Y(it.value); }); el.appendChild(s('polygon', { points: X(0) + ',' + (H - pb) + ' ' + pts.join(' ') + ' ' + X(n - 1) + ',' + (H - pb), fill: 'url(#' + id + ')' })); el.appendChild(s('polyline', { points: pts.join(' '), fill: 'none', stroke: PAL[1], 'stroke-width': 3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })); items.forEach(function (it, i) { el.appendChild(s('circle', { cx: X(i), cy: Y(it.value), r: 4, fill: '#0B1E46', stroke: PAL[1], 'stroke-width': 2.5 }, [s('title', {}, [document.createTextNode(it.label + ': ' + it.value)])])); el.appendChild(t(X(i), H - 8, it.label, { 'text-anchor': 'middle', class: 'sm' })); }); }
      return el;
    },
    /** Thanh viên thuốc: items [{label,value,total}] -> HTML */
    pills: function (items) {
      var box = document.createElement('div'); box.className = 'pills';
      items.forEach(function (it) { var p = it.total ? Math.round(100 * it.value / it.total) : 0, row = document.createElement('div'); row.className = 'pl'; row.innerHTML = '<span class="pn"></span><span class="pt"><i></i></span><b></b>'; row.firstChild.textContent = it.label; row.querySelector('i').style.width = p + '%'; row.querySelector('b').textContent = it.value + '/' + it.total; box.appendChild(row); });
      return box;
    },
    legend: function (items) { var d = document.createElement('div'); d.className = 'lg'; items.forEach(function (it, i) { var sp = document.createElement('span'); sp.innerHTML = '<i></i>'; sp.firstChild.style.background = it.color || PAL[i % PAL.length]; sp.appendChild(document.createTextNode(' ' + it.label + ' · ' + it.value)); d.appendChild(sp); }); return d; }
  };
})(typeof window !== 'undefined' ? window : this);

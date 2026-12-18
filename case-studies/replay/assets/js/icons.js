/* Artifact Archives — original isometric SVG icons.
 * Each icon is drawn around (0,0) and returns an SVG markup string.
 * Faces use classes so CSS controls the palette (.f-top / .f-left / .f-right).
 */
(function () {
  'use strict';
  var C = 0.866, S = 0.5;
  function iso(x, y, z) { return [(x - y) * C, (x + y) * S - z]; }
  function pts(list) { return list.map(function (p) { var q = iso(p[0], p[1], p[2]); return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' '); }

  function box(w, d, h, o, cls) {
    o = o || [0, 0, 0]; cls = cls || '';
    var P = function (x, y, z) { return [x + o[0], y + o[1], z + o[2]]; };
    return '<g class="' + cls + '">' +
      '<polygon class="f-right" points="' + pts([P(w, 0, 0), P(w, d, 0), P(w, d, h), P(w, 0, h)]) + '"/>' +
      '<polygon class="f-left" points="' + pts([P(0, d, 0), P(w, d, 0), P(w, d, h), P(0, d, h)]) + '"/>' +
      '<polygon class="f-top" points="' + pts([P(0, 0, h), P(w, 0, h), P(w, d, h), P(0, d, h)]) + '"/>' +
      '</g>';
  }
  function line(a, b, cls) {
    var p = iso.apply(null, a), q = iso.apply(null, b);
    return '<line class="' + (cls || 'f-line') + '" x1="' + p[0].toFixed(1) + '" y1="' + p[1].toFixed(1) + '" x2="' + q[0].toFixed(1) + '" y2="' + q[1].toFixed(1) + '"/>';
  }
  function dot(a, r, cls) {
    var p = iso.apply(null, a);
    return '<circle class="' + (cls || 'f-led') + '" cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="' + r + '"/>';
  }
  function wrap(inner, dx, dy) { return '<g transform="translate(' + dx + ',' + dy + ')">' + inner + '</g>'; }

  var icons = {
    /* rack-mounted cluster node: three stacked chassis */
    server: function () {
      var s = '';
      for (var i = 0; i < 3; i++) {
        var z = i * 13;
        s += box(30, 30, 11, [0, 0, z]);
        s += line([4, 30, z + 5.5], [20, 30, z + 5.5]);
        s += dot([25, 30, z + 5.5], 1.6, 'f-led');
      }
      return wrap(s, 0, 0);
    },
    /* top-of-rack switch: wide, flat, row of ports */
    switch: function () {
      var s = box(58, 22, 10);
      for (var x = 5; x <= 47; x += 6) {
        var a = iso(x, 22, 2.5), b = iso(x + 3.5, 22, 2.5), c = iso(x + 3.5, 22, 7), d = iso(x, 22, 7);
        s += '<polygon class="f-port" points="' + [a, b, c, d].map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>';
      }
      s += dot([53, 22, 5], 1.4, 'f-led');
      return wrap(s, 8, -6);
    },
    /* a single VM tile */
    vm: function () { return wrap(box(14, 14, 9), 0, -2); },
    /* stack of tickets */
    tickets: function () {
      var s = '';
      for (var i = 0; i < 4; i++) s += box(30, 22, 2.4, [i * 1.2, -i * 1.2, i * 3.6]);
      s += line([6, 6, 16.8], [24, 6, 16.8]) + line([6, 11, 16.8], [20, 11, 16.8]) + line([6, 16, 16.8], [16, 16, 16.8]);
      return wrap(s, 0, 2);
    },
    /* responder console: desk + monitor */
    console: function () {
      var s = box(34, 22, 7);
      s += box(26, 3, 20, [4, 4, 7], 'screen');
      s += line([8, 7, 16], [24, 7, 16], 'f-line light') + line([8, 7, 21], [19, 7, 21], 'f-line light');
      return wrap(s, 2, 4);
    },
    /* network plate with linked nodes */
    network: function () {
      var s = box(40, 40, 4);
      var a = [8, 10, 4], b = [32, 12, 4], c = [18, 32, 4];
      s += line(a, b, 'f-wire') + line(b, c, 'f-wire') + line(c, a, 'f-wire');
      [a, b, c].forEach(function (p) {
        s += box(6, 6, 6, [p[0] - 3, p[1] - 3, 4], 'nodebox');
      });
      return wrap(s, 0, -2);
    },
    /* database cylinder (isometric) */
    database: function () {
      var r = 15, rx = r * 1.2247, ry = r * 0.7071, s = '';
      for (var i = 0; i < 2; i++) {
        var top = -i * 15;
        s += '<path class="f-left" d="M' + (-rx) + ',' + top + ' v-12 a' + rx + ',' + ry + ' 0 0 0 ' + (2 * rx) + ',0 v12 a' + rx + ',' + ry + ' 0 0 1 ' + (-2 * rx) + ',0z"/>';
      }
      s += '<ellipse class="f-top" cx="0" cy="' + (-27) + '" rx="' + rx + '" ry="' + ry + '"/>';
      s += '<path class="f-line" fill="none" d="M' + (-rx) + ',-12 a' + rx + ',' + ry + ' 0 0 0 ' + (2 * rx) + ',0"/>';
      return wrap(s, 0, 18);
    },
    /* support building */
    support: function () {
      var s = box(30, 30, 34);
      for (var z = 8; z <= 26; z += 9) {
        for (var x = 5; x <= 21; x += 8) {
          var a = iso(x, 30, z), b = iso(x + 4.5, 30, z), c = iso(x + 4.5, 30, z + 5), d = iso(x, 30, z + 5);
          s += '<polygon class="f-port" points="' + [a, b, c, d].map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '"/>';
        }
      }
      s += box(10, 10, 6, [10, 10, 34]);
      return wrap(s, 0, 4);
    }
  };

  window.ArtifactArchivesIcons = icons;
})();

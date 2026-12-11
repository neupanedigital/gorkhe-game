(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const randomAt = (x, y) => {
    const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return value - Math.floor(value);
  };
  const rgb = (r, g, b) => `rgb(${r | 0},${g | 0},${b | 0})`;
  const load = path => {
    const image = new Image();
    image.src = path;
    return image;
  };

  window.createGorkheScene = (ctx, { world, roads, places, buildings }) => {
    const sprites = load('assets/people.png');
    const skyline = load('assets/sky.png');
    const flora = load('assets/flora.png');
    const walkCycle = load('assets/walk.png');
    const houseAtlas = load('assets/nepali-house-materials.png');
    const roadAtlas = load('assets/road-materials.png');
    const fightAtlas = load('assets/fight-poses.png');
    const wildlifeAtlas = load('assets/wildlife.png');
    const forestAtlas = load('assets/forest-animals.png');
    const adventure = window.GorkheAdventure;
    let frame;
    let objects = [];
    let personFrames, floraFrames, walkFrames, fightFrames, wildlifeFrames, forestFrames;
    const ground = [];
    const roadMesh = [];
    const streets = [];
    const roadside = [];
    const vegetation = [];
    const structures = [];
    const cell = 64;
    const far = 1600;
    const riverX = y => 1590 + y * .075 + Math.sin(y / 220) * 84;

    function height(x, y) {
      const wave = Math.sin(x / 280 + y / 690) * 24 + Math.sin(y / 280 - x / 690) * 29;
      const hills = Math.sin(x / 430 - y / 600) * 25 + Math.sin(y / 124 + x / 220) * 6;
      const valley = 17 * Math.exp(-Math.pow((x - riverX(y)) / 115, 2));
      return wave + hills - valley + adventure.relief(x, y);
    }
    const at = (x, y, offset = 0) => [x, y, height(x, y) + offset];

    function segmentDistance(x, y, a, b) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    }
    const segments = roads.flatMap(road => road.points.slice(1).map((b, i) => [road.points[i], b, road.width]));
    const vergeDistance = (x, y) => Math.min(...segments.map(([a, b, width]) => segmentDistance(x, y, a, b) - width));
    const nearby = (x, y, range) => Math.abs(x - frame.x) < range && Math.abs(y - frame.y) < range;

    for (let x = -1000; x < world.w + 1000; x += cell) {
      for (let y = -1000; y < world.h + 1000; y += cell) {
        const a = at(x, y), b = at(x + cell, y), c = at(x + cell, y + cell), d = at(x, y + cell);
        const light = (a[2] - c[2]) * .55 + randomAt(x, y) * 9;
        const dry = (Math.sin(x / 190 + y / 160) + 1) * 8;
        const ridge = adventure.relief(x + cell/2, y + cell/2);
        const rock = clamp((ridge - 71) / 113, 0, .75);
        ground.push({ x: x + cell/2, y: y + cell/2, pts: [a, b, c, d],
          color: rgb(74 + dry + light + rock*58, 102 + light + rock*23, 49 + light*.6 + rock*62) });
      }
    }

    function ribbon(path, width, color, offset) {
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1], b = path[i];
        const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const nx = -(b[1] - a[1]) / length, ny = (b[0] - a[0]) / length;
        const steps = Math.ceil(length / 32);
        for (let j = 0; j < steps; j++) {
          const ax = mix(a[0], b[0], j / steps), ay = mix(a[1], b[1], j / steps);
          const bx = mix(a[0], b[0], (j + 1) / steps), by = mix(a[1], b[1], (j + 1) / steps);
          const side = (x, y, w) => at(x + nx * w, y + ny * w, offset);
          const tint = typeof color === 'function' ? color(ax, ay) : color;
          roadMesh.push({ x: ax, y: ay, pts: [side(ax, ay, -width), side(bx, by, -width), side(bx, by, width), side(ax, ay, width)], color: tint });
        }
      }
    }

    const river = Array.from({ length: 79 }, (_, i) => {
      const y = i * 45 - 500;
      return [riverX(y), y];
    });
    ribbon(river, 43, (x, y) => rgb(49, 102 + 11 * randomAt(x, y), 110 + 17 * randomAt(y, x)), 2);
    const style = {
      highway: { fill: '#626666', edge: '#827c6b', material: 0, markings: true },
      gravel: { fill: '#ac8e62', edge: '#796d4d', material: 1 },
      runway: { fill: '#737879', edge: '#9a9a81', material: 0, markings: true },
      apron: { fill: '#a3a29b', edge: '#807d72', material: 3 }
    };
    for (const { points, surface, width } of roads) {
      const paved = style[surface];
      const sides = points.map(([x, y], i) => {
        const before = points[i - 1] || points[i], after = points[i + 1] || points[i];
        const len = Math.hypot(after[0] - before[0], after[1] - before[1]);
        const nx = (before[1] - after[1]) / len, ny = (after[0] - before[0]) / len;
        return (offset, lift = 0) => at(x + nx * offset, y + ny * offset, 3.8 + lift);
      });
      for (let i = 0; i < sides.length - 1; i++) {
        const a = sides[i], b = sides[i + 1];
        const [x, y] = points[i];
        const strip = (left, right, lift = 0) => [a(left, lift), a(right, lift), b(right, lift), b(left, lift)];
        const paint = [];
        if (paved.markings) {
          paint.push({ points: strip(-width + 3, -width + 4.6, .2), color: '#e6e1ce' },
            { points: strip(width - 4.6, width - 3, .2), color: '#e6e1ce' });
          if (i % 3 === 0) paint.push({ points: strip(-.85, .85, .25), color: surface === 'runway' ? '#efede4' : '#e1bb55' });
          if (surface === 'runway' && (i === 1 || i === sides.length - 3)) {
            for (const lane of [-.72, -.48, -.24, .24, .48, .72]) {
              paint.push({ points: strip(lane * width - 2, lane * width + 2, .25), color: '#f5f2e3' });
            }
          }
        }
        streets.push({ x, y, edge: strip(-width - 6, width + 6, -.2), surface: strip(-width, width),
          material: paved.material, fill: paved.fill, edgeColor: paved.edge, paint });
        if (surface === 'highway' && (Math.abs(x - riverX(y)) < 110 || i % 12 === 3)) {
          for (const side of [-1, 1]) {
            const edge = width * side + 6 * side;
            roadside.push({ x, y, pts: [a(edge, 2), a(edge, 13), b(edge, 13), b(edge, 2)] });
          }
        }
      }
    }
    ribbon([[520, 1510], [522, 1380], [520, 1292]], 30, '#927d63', 4.1);
    for (const hill of adventure.hills) ribbon(hill.path, 9, '#95845d', 6);
    const square = [at(465, 1300, 4), at(566, 1300, 4), at(563, 1373, 4), at(474, 1378, 4)];

    for (let i = 0; i < 1250; i++) {
      const x = randomAt(i, 26) * world.w, y = randomAt(i, 323) * world.h;
      if (vergeDistance(x, y) < 14 || Math.abs(x - riverX(y)) < 55
        || window.GorkheTravel.pads.some(p => Math.hypot(x-p.x, y-p.y) < 50)
        || (Math.abs(x - 520) < 68 && y > 1280 && y < 1510)) continue;
      const roll = randomAt(i, 55);
      const tree = roll > .73 && !buildings.some(b => Math.abs(x - b.x) < b.w/2 + 10 && Math.abs(y - b.y) < b.h/2 + 10);
      vegetation.push({ x, y, size: tree ? 42 + roll * 55 + randomAt(i, 91) * 46 : 7 + roll * 12, tree, roll });
    }

    for (const b of buildings) {
      if (vergeDistance(b.x, b.y) < 25 || window.GorkheTravel.pads.some(p => Math.hypot(b.x-p.x, b.y-p.y) < 62)
        || (Math.abs(b.x - 520) < 145 && b.y > 1230 && b.y < 1570)) continue;
      const village = b.pi === 6 || b.pi === 8 ? 'brick' : b.pi === 4 || b.pi === 3 ? 'stone' : null;
      const style = village || ['stone', 'plaster', 'brick'][Math.floor(randomAt(b.x, b.y) * 3)];
      structures.push({ x: b.x, y: b.y, w: b.w, l: b.h * .78, h: 30 + b.h * .46, angle: b.rot, style });
    }
    structures.push(
      { x: 419, y: 1404, w: 108, l: 68, h: 84, angle: -.08, style: 'stone' },
      { x: 618, y: 1374, w: 91, l: 66, h: 76, angle: .09, style: 'plaster' },
      { x: 458, y: 1232, w: 90, l: 62, h: 87, angle: .13, style: 'brick' },
      { x: 576, y: 1200, w: 89, l: 65, h: 69, angle: -.12, style: 'stone' }
    );
    for (const [cx, cy] of [[2070, 1450], [1870, 720]]) {
      for (let i = 0; i < 13; i++) {
        const x = cx + ((i % 5) - 2) * 73, y = cy + 87 + Math.floor(i / 5) * 72;
        if (vergeDistance(x, y) < 25) continue;
        structures.push({ x, y, w: 56, l: 54, h: 84 + 36 * randomAt(x, y), angle: .05, style: i % 3 === 0 ? 'brick' : 'plaster', urban: true });
      }
    }
    vegetation.push(
      { x: 365, y: 1330, size: 129, tree: true, roll: .88 },
      { x: 652, y: 1360, size: 107, tree: true, roll: .77 },
      { x: 459, y: 1430, size: 16, tree: false, roll: .45 },
      { x: 563, y: 1440, size: 13, tree: false, roll: .5 }
    );
    for (const tree of adventure.trees) vegetation.push({ ...tree, tree: true, roll: .82 });
    for (const forest of adventure.forests) {
      for (let i = 0; i < 27; i++) {
        const a = i * 2.399, r = 76 + randomAt(forest.x, i) * 125;
        const x = forest.x + Math.cos(a) * r, y = forest.y + Math.sin(a) * r;
        if (vergeDistance(x, y) < 17 || adventure.trees.some(tree => Math.hypot(x-tree.x,y-tree.y) < 38)) continue;
        vegetation.push({ x, y, tree: true, roll: randomAt(forest.y, i), size: 57 + 60*randomAt(i, forest.y) });
      }
    }
    for (const p of places.filter(place => place.landmark)) {
      const tiers = p.landmark === 'सीमा चौकी' ? 1 : 3;
      for (let i = 0; i < tiers; i++) {
        structures.push({ x: p.x, y: p.y, w: 122 - i * 32, l: 72 - i * 17, h: 30, lift: i * 29, angle: .07, style: 'brick', tier: tiers > 1 });
      }
    }

    function readAtlas(image, columns, rowEdges, columnEdges = null) {
      if (!image.complete || !image.naturalWidth) return null;
      const atlas = document.createElement('canvas');
      atlas.width = image.naturalWidth;
      atlas.height = image.naturalHeight;
      const pixels = atlas.getContext('2d', { willReadFrequently: true });
      pixels.drawImage(image, 0, 0);
      const { data } = pixels.getImageData(0, 0, atlas.width, atlas.height);
      const frames = [];
      for (let row = 0; row < rowEdges.length - 1; row++) {
        const views = [];
        for (let col = 0; col < columns; col++) {
          const x0 = Math.floor((columnEdges?.[col] ?? col / columns) * atlas.width);
          const x1 = Math.floor((columnEdges?.[col + 1] ?? (col + 1) / columns) * atlas.width);
          const y0 = Math.floor(rowEdges[row] * atlas.height), y1 = Math.floor(rowEdges[row + 1] * atlas.height);
          let left = x1, right = x0, top = y1, bottom = y0;
          for (let y = y0; y < y1; y++) {
            for (let x = x0; x < x1; x++) {
              if (data[(y * atlas.width + x) * 4 + 3] < 90) continue;
              left = Math.min(left, x); right = Math.max(right, x);
              top = Math.min(top, y); bottom = Math.max(bottom, y);
            }
          }
          views.push(right > left && bottom > top ? [left, top, right - left + 1, bottom - top + 1] : null);
        }
        frames.push(views);
      }
      return frames;
    }

    function cameraPoint([x, y, z]) {
      const dx = x - frame.x, dy = y - frame.y;
      const along = dx * frame.cos + dy * frame.sin;
      const down = frame.z - z;
      return [-dx * frame.sin + dy * frame.cos, down * frame.cosTilt - along * frame.sinTilt,
        along * frame.cosTilt + down * frame.sinTilt];
    }

    function screen([x, y, depth]) {
      return { x: frame.w * .5 + x * frame.f / depth, y: frame.h * .46 + y * frame.f / depth, scale: frame.f / depth };
    }

    function project(x, y, z) {
      const point = cameraPoint([x, y, z]);
      return point[2] > 12 ? screen(point) : null;
    }

    function polygon(points, color, solid = false) {
      const vertices = points.map(cameraPoint);
      const clipped = [];
      for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i], b = vertices[(i + 1) % vertices.length];
        if (a[2] >= 12) clipped.push(a);
        if ((a[2] < 12) !== (b[2] < 12)) {
          const t = (12 - a[2]) / (b[2] - a[2]);
          clipped.push([mix(a[0], b[0], t), mix(a[1], b[1], t), 12]);
        }
      }
      if (clipped.length < 3) return;
      const path = clipped.map(screen);
      if (path.every(p => p.x < 0) || path.every(p => p.x > frame.w) || path.every(p => p.y > frame.h)) return;
      ctx.beginPath();
      ctx.moveTo(path[0].x, path[0].y);
      for (let i = 1; i < path.length; i++) ctx.lineTo(path[i].x, path[i].y);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      if (solid) {
        ctx.strokeStyle = color;
        ctx.lineWidth = .6;
        ctx.stroke();
      }
    }

    function texturedFace(points, material, shade = 0, atlas = houseAtlas, detail = true) {
      if (!atlas.complete || !atlas.naturalWidth) return;
      const projected = points.map(point => project(...point));
      if (projected.some(point => point === null)) return;
      if (projected.every(p => p.x < 0) || projected.every(p => p.x > frame.w)
        || projected.every(p => p.y < 0) || projected.every(p => p.y > frame.h)) return;
      const width = Math.floor(atlas.naturalWidth / 2);
      const height = Math.floor(atlas.naturalHeight / 2);
      const sx = material % 2 * width + 3;
      const sy = Math.floor(material / 2) * height + 3;
      const interpolate = (u, v) => points[0].map((a, i) => mix(mix(a, points[1][i], u), mix(points[3][i], points[2][i], u), v));
      const span = Math.max(...projected.map(p => p.x)) - Math.min(...projected.map(p => p.x));
      const subdivisions = detail && span > 190 ? 3 : detail && span > 75 ? 2 : 1;
      const grid = Array.from({ length: subdivisions + 1 }, (_, row) =>
        Array.from({ length: subdivisions + 1 }, (_, col) => project(...interpolate(col / subdivisions, row / subdivisions))));
      const sw = (width - 6) / subdivisions;
      const sh = (height - 6) / subdivisions;
      function triangle(a, b, c, col, row, flip) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        ctx.clip();
        ctx.transform(b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y, a.x, a.y);
        if (flip) {
          ctx.translate(1, 1);
          ctx.scale(-1, -1);
        }
        ctx.drawImage(atlas, sx + col * sw, sy + row * sh, sw, sh, 0, 0, 1, 1);
        ctx.restore();
      }
      for (let row = 0; row < subdivisions; row++) {
        for (let col = 0; col < subdivisions; col++) {
          const [a, b] = [grid[row][col], grid[row][col + 1]];
          const [d, c] = [grid[row + 1][col], grid[row + 1][col + 1]];
          triangle(a, b, d, col, row, false);
          triangle(c, d, b, col, row, true);
        }
      }
      if (shade) polygon(points, `rgba(27,23,19,${shade})`);
    }

    function sky() {
      const { w, h, yaw } = frame;
      const gradient = ctx.createLinearGradient(0, 0, 0, h * .7);
      gradient.addColorStop(0, '#809fa8');
      gradient.addColorStop(.65, '#d2d9c8');
      gradient.addColorStop(1, '#a2ae87');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      if (skyline.complete && skyline.naturalWidth) {
        const iw = skyline.naturalWidth, ih = skyline.naturalHeight;
        const sw = iw * .63;
        const offset = (Math.sin(yaw * .5) + 1) * .5 * (iw - sw);
        ctx.drawImage(skyline, offset, 0, sw, ih, 0, -h * .04, w, h * .56);
      } else {
        for (let layer = 0; layer < 4; layer++) {
          ctx.fillStyle = ['#b6c6c2', '#9db2ae', '#879f97', '#6f8c76'][layer];
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let x = 0; x <= w + 15; x += 14) {
            const a = x / w * 7 + yaw + layer * 2;
            ctx.lineTo(x, h * (.26 + layer * .035 + Math.sin(a) * .058 + Math.sin(a * 2.3) * .025));
          }
          ctx.lineTo(w, h);
          ctx.fill();
        }
      }
    }

    function shadow(x, y, radius, z) {
      const p = project(x, y, z + 1);
      if (!p) return;
      const r = clamp(radius * p.scale, 1, 200);
      const ink = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      ink.addColorStop(0, 'rgba(14,23,15,.42)');
      ink.addColorStop(1, 'rgba(14,23,15,0)');
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(1, .36);
      ctx.translate(-p.x, -p.y);
      ctx.fillStyle = ink;
      ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      ctx.restore();
    }

    function plant(o) {
      const z = height(o.x, o.y), p = project(o.x, o.y, z), top = project(o.x, o.y, z + o.size);
      if (!p || !top || p.x < -85 || p.x > frame.w + 85) return;
      const span = p.y - top.y, w = span * (o.tree ? .56 : .43);
      if (span < 2 || span > frame.h * 2) return;
      const image = floraFrames?.[0]?.[o.tree ? (o.roll > .87 ? 1 : 0) : 2];
      if (image) {
        const width = span * image[2] / image[3];
        if (o.tree) shadow(o.x, o.y, o.size * .27, z);
        ctx.drawImage(flora, ...image, p.x - width / 2, top.y, width, span);
        return;
      }
      if (o.tree) {
        ctx.fillStyle = '#55432e';
        ctx.fillRect(p.x - w * .09, p.y - span * .57, w * .18, span * .57);
      }
      for (let i = 0; i < (o.tree ? 10 : 4); i++) {
        const jitter = randomAt(o.x, i), rise = randomAt(o.y, i);
        const px = p.x + (jitter - .5) * w * 1.5, py = top.y + rise * span * .53;
        const r = Math.max(1, w * (.23 + rise * .20));
        ctx.fillStyle = rgb(43 + rise * 41, 72 + rise * 47, 38 + rise * 24);
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * .81, jitter - .5, 0, TAU);
        ctx.fill();
      }
    }

    function houseWall(face, i, h, style, close, front) {
      const panel = (a, b, lo, hi, color) => polygon([face(a, lo), face(b, lo), face(b, hi), face(a, hi)], color);
      const surface = (a, b, lo, hi, color, tile, shade) => {
        const points = [face(a, hi), face(b, hi), face(b, lo), face(a, lo)];
        polygon(points, color);
        texturedFace(points, tile, shade);
      };
      const shade = [.21, .12, .055, .27][i];
      const brick = style === 'brick';
      const plaster = style === 'plaster';
      const color = brick ? '#a5654d' : plaster ? '#c29a66' : '#887b68';
      const base = plaster ? h * .14 : h * .08;
      surface(0, 1, -9, base, '#72695b', 0, shade + .15);
      surface(0, 1, base, h, color, brick ? 1 : plaster ? 3 : 0, shade);
      panel(0, 1, h * .46, h * .49, brick ? '#423027' : '#87482e');
      panel(0, 1, h * .88, h * .965, '#1e17144d');
      if (plaster) panel(0, 1, base, base + h * .055, '#8f3e28');
      const timber = brick ? '#38251b' : '#493126';
      const trim = plaster ? '#ded2af' : brick ? '#6d402c' : '#8a6b4c';

      function window(a, b, lo, hi) {
        panel(a - .022, b + .022, lo - .025*h, hi + .032*h, trim);
        panel(a, b, lo, hi, '#271d16');
        panel(a + .018, b - .018, lo + .027*h, hi - .018*h, '#191816');
        panel(a - .029, b + .029, lo - .036*h, lo - .017*h, timber);
        if (!close) return;
        for (let col = 1; col <= 3; col++) {
          const t = mix(a, b, col / 4);
          panel(t - .004, t + .004, lo, hi, '#76583e');
        }
        for (let row = 1; row <= 2; row++) {
          const t = mix(lo, hi, row / 3);
          panel(a, b, t - .004*h, t + .004*h, '#76583e');
        }
      }
      if (h >= 51 && front) {
        window(.13, .29, h * .60, h * .80);
        window(.42, .57, h * .60, h * .80);
        window(.70, .86, h * .60, h * .80);
        window(.14, .28, h * .20, h * .35);
        window(.71, .86, h * .20, h * .35);
      } else {
        window(.16, .31, h * .43, h * .71);
        window(.69, .84, h * .43, h * .71);
      }
      if (front) {
        panel(.382, .618, .01*h, .415*h, trim);
        panel(.406, .594, .01*h, .383*h, timber);
        panel(.428, .571, .01*h, .364*h, '#241b16');
        panel(.493, .506, .02*h, .363*h, '#71533c');
        if (close) panel(.524, .539, h * .165, h * .186, '#bc9656');
      }
    }

    function box(o, palette, outfit) {
      const { x, y, w, l, h, angle } = o;
      const z = height(x, y) + (o.lift || 0), c = Math.cos(angle), s = Math.sin(angle);
      const p = (u, v, k) => [x + u * c - v * s, y + u * s + v * c, z + k];
      const faces = [
        (a, b) => p((a - .5) * w, -l/2, b),
        (a, b) => p(w/2, (a - .5) * l, b),
        (a, b) => p((.5 - a) * w, l/2, b),
        (a, b) => p(-w/2, (.5 - a) * l, b)
      ];
      const isVisible = face => {
        const a = face(0, 0), b = face(1, 0);
        return (b[0] - a[0]) * (frame.y - a[1]) - (b[1] - a[1]) * (frame.x - a[0]) <= 0;
      };
      const close = nearby(x, y, 485);
      for (const [i, face] of faces.entries()) {
        if (!isVisible(face)) continue;
        if (outfit === 'house') {
          houseWall(face, i, h, o.style, close, i % 2 === 0);
        } else {
          const panel = (a, b, low, hi, color) => polygon([face(a, low), face(b, low), face(b, hi), face(a, hi)], color);
          panel(0, 1, -8, h, palette[i]);
          panel(.13, .87, h * .50, h * .86, '#a9c3c5');
          panel(0, 1, 0, h * .24, '#232523');
        }
      }
      if (outfit !== 'house') {
        polygon([p(-w/2,-l/2,h),p(w/2,-l/2,h),p(w/2,l/2,h),p(-w/2,l/2,h)], '#777a73');
        return;
      }
      if (o.urban) {
        polygon([p(-w*.53,-l*.54,h),p(w*.53,-l*.54,h),p(w*.53,l*.54,h),p(-w*.53,l*.54,h)], '#867f6e');
        for (const v of [-l*.54, l*.54]) {
          polygon([p(-w*.54,v,h-3),p(w*.54,v,h-3),p(w*.54,v,h+4),p(-w*.54,v,h+4)], '#b9ab8f');
        }
        return;
      }
      const eaves = h - (o.tier ? 5 : 2);
      const peak = h + Math.min(w, l) * (o.tier ? .22 : .39);
      const hip = w * (o.style === 'plaster' || o.tier ? .37 : .53);
      const nw = p(-w*.62, -l*.67, eaves), ne = p(w*.62, -l*.67, eaves);
      const sw = p(-w*.62, l*.67, eaves), se = p(w*.62, l*.67, eaves);
      const rw = p(-hip, 0, peak), re = p(hip, 0, peak);
      if (isVisible(faces[3])) polygon([sw, nw, rw], '#534337');
      if (isVisible(faces[1])) polygon([ne, se, re], '#58483c');
      for (const [edgeA, edgeB] of [[nw, ne], [sw, se]]) {
        const lower = point => [point[0], point[1], point[2] - 4];
        polygon([edgeA, edgeB, lower(edgeB), lower(edgeA)], '#302820');
        if (!close) continue;
        for (let i = 1; i < 11; i++) {
          const u = (i / 11 - .5) * w;
          const side = edgeA === nw ? -1 : 1;
          polygon([p(u,side*l*.51,h-4),p(u+1.4,side*l*.51,h-4),p(u+1.4,side*l*.62,eaves-3),p(u,side*l*.62,eaves-3)], '#382c22');
        }
      }
      for (const [roof, bright] of [[[rw, re, ne, nw], false], [[rw, re, se, sw], true]]) {
        polygon(roof, bright ? '#6c645a' : '#514941');
        texturedFace(roof, 2, bright ? .10 : .29);
      }
      polygon([p(-hip,-1.1,peak),p(hip,-1.1,peak),p(hip,1.1,peak+1),p(-hip,1.1,peak+1)], '#86796a');
      if (!o.lift && close) {
        for (const sign of [-1, 1]) {
          if (!isVisible(faces[sign < 0 ? 0 : 2])) continue;
          polygon([p(-w*.17,sign*l*.50,1),p(w*.17,sign*l*.50,1),p(w*.19,sign*l*.66,1),p(-w*.19,sign*l*.66,1)], '#9d8f77');
          if (h < 60 || o.style !== 'brick') continue;
          const v = sign * l * .59;
          const base = h * .51;
          polygon([p(-w*.44,sign*l/2,base),p(w*.44,sign*l/2,base),p(w*.44,v,base),p(-w*.44,v,base)], '#725340');
          polygon([p(-w*.44,v,base-3),p(w*.44,v,base-3),p(w*.44,v,base),p(-w*.44,v,base)], '#3c2a21');
          polygon([p(-w*.44,v,base+h*.095),p(w*.44,v,base+h*.095),p(w*.44,v,base+h*.12),p(-w*.44,v,base+h*.12)], '#513626');
          for (let i = 0; i < 13; i++) {
            const u = (i / 12 - .5) * w * .87;
            polygon([p(u,v,base),p(u+1,v,base),p(u+1,v,base+h*.10),p(u,v,base+h*.10)], '#674935');
          }
        }
      }
    }

    function paintVehicle(v) {
      const helicopter = v.kind === 'heli';
      const plane = v.kind === 'plane';
      const a = v.a, c = Math.cos(a), s = Math.sin(a);
      const z = height(v.x, v.y) + (v.altitude || 0);
      const point = (x, y, up) => [v.x + x*c - y*s, v.y + x*s + y*c, z + up + x*(v.pitch || 0) + y*(v.bank || 0)];
      const plot = (color, ...points) => polygon(points.map(p => point(...p)), color);
      if (!v.altitude || v.altitude < 245) shadow(v.x, v.y, v.w*.55, height(v.x, v.y));
      if (helicopter || plane) {
        if (plane) {
          plot('#cbd9d9', [14,-4,21], [1,-66,17], [-10,-66,17], [-9,-4,21]);
          plot('#d9e5e2', [14,4,21], [1,66,17], [-10,66,17], [-9,4,21]);
          plot('#ad4e3d', [-35,-31,18], [-51,-24,20], [-51,24,20], [-35,31,18]);
          plot('#d27558', [-42,0,15], [-54,0,16], [-51,0,47], [-32,0,30]);
        } else {
          plot('#c38759', [-11,-9,23], [-59,-2,20], [-60,2,29], [-14,9,32]);
          plot('#bc6045', [-54,0,19], [-63,0,22], [-64,0,44], [-57,0,42]);
          for (const side of [-1, 1]) {
            const rail = side * 14;
            plot('#292b29', [-21,rail-1,4], [22,rail-1,4], [22,rail+1,5], [-21,rail+1,5]);
            plot('#404b46', [-11,rail,4], [-8,rail,4], [-7,rail*.67,13], [-10,rail*.67,13]);
            plot('#404b46', [10,rail,4], [13,rail,4], [13,rail*.67,13], [10,rail*.67,13]);
          }
        }
        const back = plane ? -44 : -22, nose = plane ? 37 : 29, width = plane ? 9 : 14;
        plot('#637373', [back,0,15], [-17,-width,10], [19,-width,10], [nose,0,18], [19,width,10], [-17,width,10]);
        plot(v.color, [back,0,27], [-17,-width,30], [16,-width,30], [nose,0,22], [16,width,30], [-17,width,30]);
        for (const side of [-1, 1]) {
          const b = width * side;
          plot(side < 0 ? '#9a9f9b' : '#b7c0b8', [-17,b,10], [19,b,10], [16,b,30], [-17,b,30]);
          plot('#375966', [-4,b*1.01,21], [15,b*1.01,21], [13,b*1.01,30], [-6,b*1.01,30]);
        }
        plot('#426675', [11,-width,30], [11,width,30], [nose-5,0,25]);
        if (helicopter) {
          plot('#3a3b35', [-3,-3,31], [3,-3,31], [3,2,41], [-3,2,41]);
          const spin = v.rotor || .65;
          for (const angle of [spin, spin + Math.PI / 2]) {
            const dx = Math.cos(angle) * 56, dy = Math.sin(angle) * 56;
            plot('#343630d9', [-dx,-dy,41], [dx,dy,41], [dx-2,dy+3,41], [-dx-2,-dy+3,41]);
          }
        } else {
          plot('#363e3c', [38,-9,19], [39,-1,33], [38,9,24], [38,0,11]);
          for (const side of [-1, 1]) {
            plot('#333d3d', [-10,side*7,13], [-8,side*13,5], [1,side*13,5], [2,side*9,13]);
          }
        }
        return;
      }
      if (v.type === 'मोटरसाइकल') {
        for (const dx of [-16,16]) {
          plot('#292b29', [dx-7,-3,4], [dx+7,-3,4], [dx+7,-3,15], [dx-7,-3,15]);
          plot('#343935', [dx-7,3,4], [dx+7,3,4], [dx+7,3,15], [dx-7,3,15]);
        }
        plot(v.color, [-17,-5,13], [15,-5,12], [9,-4,23], [-10,-4,21]);
        plot('#252a28', [-14,-5,21], [-2,-5,21], [-2,5,21], [-14,5,21]);
        return;
      }
      for (const x of [-17, 17]) for (const y of [-v.h*.52, v.h*.52]) {
        plot('#242828', [x-7,y,2], [x+7,y,2], [x+7,y,14], [x-7,y,14]);
      }
      box({ ...v, l: v.h, h: 18, angle: a, lift: 7 }, [v.color,v.color,v.color,v.color], 'vehicle');
      plot('#394f56', [-20,-v.h*.48,26], [8,-v.h*.48,26], [2,-v.h*.38,36], [-17,-v.h*.38,35]);
      plot('#58737b', [-20,v.h*.48,26], [8,v.h*.48,26], [2,v.h*.38,36], [-17,v.h*.38,35]);
      plot('#bac6bb', [-17,-v.h*.38,35], [2,-v.h*.38,36], [2,v.h*.38,36], [-17,v.h*.38,35]);
      plot('#92aeb4', [2,-v.h*.38,36], [8,-v.h*.48,26], [8,v.h*.48,26], [2,v.h*.38,36]);
      plot('#5d706e', [-20,-v.h*.48,26], [-17,-v.h*.38,35], [-17,v.h*.38,35], [-20,v.h*.48,26]);
    }

    function paintPad(pad) {
      const { x, y } = pad;
      const quad = (a, b, c, d) => [at(x+a,y+b,4.4),at(x+c,y+b,4.4),at(x+c,y+d,4.4),at(x+a,y+d,4.4)];
      const points = quad(-30,-29,30,29);
      polygon(points, '#898986');
      texturedFace(points, 3, .17, roadAtlas, false);
      const rim = '#edcd67';
      for (const strip of [quad(-29,-28,29,-26),quad(-29,26,29,28),quad(-29,-28,-27,28),quad(27,-28,29,28)]) polygon(strip, rim);
      for (const strip of [quad(-9,-12,-6,12),quad(6,-12,9,12),quad(-7,-1,7,2)]) polygon(strip, '#fff3d1');
    }

    const signs = [
      { x: 660, y: 1417, name: 'त्रिशूली सहर' }, { x: 744, y: 1504, name: 'हवाई मैदान' },
      { x: 437, y: 1840, name: 'आरुघाट गाउँ' }, { x: 1280, y: 1835, name: 'बारपाक गाउँ' },
      { x: 2043, y: 1390, name: 'त्रिशूली सहर' }, { x: 1888, y: 772, name: 'विदुर सहर' },
      ...adventure.hills.map(hill => ({ x: hill.x, y: hill.y + 9, name: 'उकालो · B' })),
      ...adventure.forests.map(forest => ({ x: forest.x + 72, y: forest.y + 25, name: forest.label }))
    ];
    function paintSign(sign) {
      const z = height(sign.x, sign.y);
      const foot = project(sign.x, sign.y, z);
      const top = project(sign.x, sign.y, z + 43);
      if (!foot || !top || top.scale < .40) return;
      const size = Math.min(1.6, top.scale);
      ctx.fillStyle = '#4e4c42';
      ctx.fillRect(foot.x - 1.5 * size, top.y, 3 * size, foot.y - top.y);
      ctx.fillStyle = '#173e37';
      ctx.fillRect(top.x - 30*size, top.y - 8*size, 60*size, 16*size);
      ctx.strokeStyle = '#f5ead2';
      ctx.lineWidth = size * .7;
      ctx.strokeRect(top.x - 28*size, top.y - 6*size, 56*size, 12*size);
      ctx.fillStyle = '#fff3d1';
      ctx.font = `bold ${Math.max(8, size*6.6)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.fillText(sign.name, top.x, top.y + 2.1*size, 53*size);
    }

    function person(o, row, direction, moving, time, enemy, isPlayer = false) {
      const groundZ = height(o.x, o.y);
      const z = groundZ + (o.lift || 0);
      const p = project(o.x, o.y, z);
      const size = enemy && o.boss ? 81 : 65;
      const step = moving ? Math.sin(time * (isPlayer ? 17 : 10) + (isPlayer ? 0 : o.x * .13)) : 0;
      const head = project(o.x, o.y, z + size);
      if (!p || !head || p.x < -130 || p.x > frame.w + 130) return;
      const view = Math.round((Math.atan2(frame.y - o.y, frame.x - o.x) - direction) / (Math.PI/2));
      const index = (view + 8) % 4;
      const frameIndex = Math.floor(time * 8) % 4;
      const strike = o.strike;
      const phase = strike ? 1 - strike.left / strike.duration : 0;
      const extension = strike ? Math.sin(Math.PI * phase) : 0;
      const recoil = o.hit ? o.hit / .22 : 0;
      const sideward = Math.sin(direction - frame.yaw);
      const hitSide = Math.sin((o.hitAngle || 0) - frame.yaw);
      const guard = o.target && Math.hypot(o.x - o.target.x, o.y - o.target.y) < 56;
      const fightPose = !o.dead && (row === 0 || enemy) && (strike || (guard && !moving))
        ? fightFrames?.[index === 2 ? 1 : 0]?.[Number(phase > .36 && phase < .77)] : null;
      const walkFrame = isPlayer && !strike && moving && index === 2 && walkFrames?.[0]?.[frameIndex];
      const crop = fightPose || walkFrame || personFrames?.[row]?.[index];
      const ph = p.y - head.y;
      if (ph < 3 || ph > frame.h * 1.4) return;
      if (!o.lift || o.lift < 55) shadow(o.x, o.y, o.dead ? 28 : 19, groundZ);
      const pw = ph * (crop ? crop[2] / crop[3] : .36);
      ctx.save();
      ctx.translate(p.x + ph * (step * .016 + sideward * extension * .11 + hitSide * recoil * .10),
        p.y - Math.abs(step) * ph * .025 + recoil * ph * .025);
      const fall = o.dead ? Math.min(1, o.knockout * 3.8) * 1.48 : 0;
      ctx.rotate(step * .023 + sideward * extension * .12 + hitSide * recoil * .20 + (hitSide < 0 ? -fall : fall));
      if (enemy) {
        ctx.filter = o.side ? 'sepia(.36) hue-rotate(322deg) saturate(1.5) brightness(.91)' : 'saturate(.72) brightness(.82)';
      }
      if (crop) {
        if (fightPose) {
          const mirror = index !== 2 && sideward < 0;
          if (mirror) ctx.scale(-1, 1);
          const center = index === 2 || phase < .35 || phase >= .77 ? .5 : .37;
          ctx.drawImage(fightAtlas, ...crop, -pw * center, -ph, pw, ph);
          if (mirror) ctx.scale(-1, 1);
        } else if (walkFrame) {
          if (frameIndex >= 2) ctx.scale(-1, 1);
          ctx.drawImage(walkCycle, ...crop, -pw / 2, -ph, pw, ph);
          if (frameIndex >= 2) ctx.scale(-1, 1);
        } else if (moving) {
          const [sx, sy, sw, sh] = crop, split = Math.round(sh * .57), lower = sh - split;
          const gait = step * ph * .029;
          ctx.drawImage(sprites, sx, sy + split, sw / 2, lower, -pw / 2 + gait, -ph * .43, pw / 2, ph * .43);
          ctx.drawImage(sprites, sx + sw / 2, sy + split, sw / 2, lower, -gait, -ph * .43, pw / 2, ph * .43);
          ctx.drawImage(sprites, sx, sy, sw, split, -pw / 2, -ph, pw, ph * .574);
        } else {
          ctx.drawImage(sprites, ...crop, -pw / 2, -ph, pw, ph);
        }
      } else {
        ctx.fillStyle = '#172322';
        ctx.fillRect(-pw*.43, -ph*.51, pw*.32, ph*.51);
        ctx.fillRect(pw*.11, -ph*.51, pw*.32, ph*.51);
        ctx.fillStyle = '#354f47';
        ctx.fillRect(-pw*.51, -ph*.82, pw*1.02, ph*.37);
        ctx.fillStyle = '#ac7e62';
        ctx.beginPath();
        ctx.ellipse(0, -ph*.89, pw*.28, ph*.11, 0, 0, TAU);
        ctx.fill();
      }
      if (strike && !fightPose && !isPlayer) {
        const side = sideward < 0 ? -1 : 1;
        drawArm({ x: side * pw * .25, y: -ph * .66 }, { x: side * pw * .65, y: -ph * (.54 + .12 * extension) },
          { x: side * (pw * .34 + ph * .22 * extension), y: -ph * (.60 + .09 * extension) },
          ph * .064, sleeveColors[row], '#b78460');
      }
      if (o.treeClimb) {
        const wave = Math.sin(o.treeClimb.step);
        for (const side of [-1,1]) {
          drawArm({ x: pw*.29*side, y: -ph*.71 }, { x: pw*.55*side, y: -ph*.81 },
            { x: pw*.43*side, y: -ph*(.92 + wave*side*.085) }, ph*.061, sleeveColors[0], '#b78460');
        }
      }
      if (isPlayer && !o.gesturing && !o.treeClimb && strike?.kind !== 'fist' && (strike || o.weapon === 2)) {
        const weapon = strike?.weapon ?? o.weapon;
        const side = index === 3 ? -1 : 1;
        const swing = weapon === 2 ? -.2 : -.9 + phase * 2.1;
        ctx.translate(side * pw * .28, -ph * .49);
        ctx.rotate(side * swing);
        ctx.fillStyle = weapon === 2 ? '#252724' : '#c0c3b6';
        if (weapon === 2) {
          ctx.fillRect(0, -ph * .10, side * ph * .11, ph * .038);
          ctx.fillRect(0, -ph * .077, side * ph * .037, ph * .06);
        } else {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(side * ph * .14, -ph * .065, side * ph * (weapon ? .18 : .075), -ph * (weapon ? .31 : .17));
          ctx.quadraticCurveTo(side * ph * .05, -ph * .09, -side * ph * .017, 0);
          ctx.fill();
        }
      }
      if (o.seated && !o.dead) {
        ctx.fillStyle = '#8e4639';
        ctx.beginPath();
        ctx.ellipse(0, -ph * .18, pw * .42, ph * .12, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#efcf74';
        for (let i = 0; i < 3; i++) {
          const noteY = -ph * (.55 + (time * .42 + i * .3) % .34);
          ctx.font = `${Math.max(10, ph * .15)}px sans-serif`;
          ctx.fillText('♪', pw * (.28 + i * .08), noteY);
        }
      }
      ctx.restore();
      if ((enemy || o.provokedUntil > time) && !o.dead && !o.gesturing) {
        const bw = clamp(ph * .44, 18, 55);
        ctx.fillStyle = '#251b18';
        ctx.fillRect(p.x - bw/2, head.y - 10, bw, 4);
        ctx.fillStyle = o.side ? '#e1a56d' : '#87b1b4';
        ctx.fillRect(p.x - bw/2, head.y - 10, bw * o.health / o.maxHealth, 4);
      }
    }

    const forestRows = { tiger:[0,0], bear:[0,2], fox:[1,0], monkey:[1,2] };
    function drawAnimal(animal, player, time) {
      const z = height(animal.x, animal.y);
      const feet = project(animal.x, animal.y, z);
      const top = project(animal.x, animal.y, z + animal.height);
      if (!feet || !top || feet.x < -120 || feet.x > frame.w + 120) return;
      const scale = feet.y - top.y;
      if (scale < 3 || scale > frame.h * .65) return;
      const facing = Math.atan2(frame.y-animal.y, frame.x-animal.x);
      const toward = Math.cos(facing-animal.angle);
      const flip = Math.sin(animal.angle-frame.yaw) < 0;
      const other = forestRows[animal.kind];
      const atlas = other ? forestAtlas : wildlifeAtlas;
      const crop = other
        ? forestFrames?.[other[0]]?.[other[1] + Number(!animal.down && toward > .72)]
        : wildlifeFrames?.[animal.kind === 'boar' ? 1 : 0]?.[animal.down ? 1 : toward > .72 ? 0 : toward < -.76 ? 2 : animal.alerted ? 3 : 1];
      shadow(animal.x, animal.y, animal.r * 1.4, z);
      ctx.save();
      const bounce = animal.moving ? Math.abs(Math.sin(time * (animal.alerted ? 15 : 5) + animal.phase))*scale*.09 : 0;
      ctx.translate(feet.x, feet.y-bounce);
      if (flip) ctx.scale(-1,1);
      if (animal.down) ctx.rotate(Math.PI*.32);
      if (animal.hit) ctx.filter = 'brightness(1.17)';
      if (crop) {
        const w = scale * crop[2]/crop[3];
        ctx.drawImage(atlas,...crop,-w/2,-scale,w,scale);
      } else {
        ctx.fillStyle = animal.kind === 'boar' || animal.kind === 'bear' ? '#52483c' : '#9a744b';
        ctx.beginPath();
        ctx.ellipse(0,-scale*.45,scale*.63,scale*.27,0,0,TAU);
        ctx.fill();
        ctx.fillRect(-scale*.37,-scale*.35,scale*.08,scale*.35);
        ctx.fillRect(scale*.32,-scale*.35,scale*.08,scale*.35);
      }
      ctx.restore();
      if (!animal.down && Math.hypot(animal.x-player.x,animal.y-player.y) < 195) {
        ctx.textAlign = 'center';
        ctx.font = 'bold 12px system-ui';
        ctx.strokeStyle = '#17221b';
        ctx.lineWidth = 3;
        ctx.strokeText(animal.name, top.x, top.y - 6);
        ctx.fillStyle = '#f2deb7';
        ctx.fillText(animal.name,top.x,top.y-6);
      }
    }

    const sleeveColors = ['#42514e', '#713c41', '#776450'];
    function drawArm(shoulder, elbow, hand, width, sleeve, skin) {
      const wrist = { x: mix(elbow.x, hand.x, .78), y: mix(elbow.y, hand.y, .78) };
      const arm = (end, color, size) => {
        ctx.beginPath();
        ctx.moveTo(shoulder.x, shoulder.y);
        ctx.quadraticCurveTo(elbow.x, elbow.y, end.x, end.y);
        ctx.strokeStyle = color;
        ctx.lineWidth = size;
        ctx.stroke();
      };
      ctx.save();
      ctx.lineCap = 'round';
      arm(hand, '#221b16', width + 1.4);
      arm(wrist, sleeve, width);
      ctx.beginPath();
      ctx.ellipse(hand.x, hand.y, width * .47, width * .57, -.4, 0, TAU);
      ctx.fillStyle = skin;
      ctx.fill();
      ctx.restore();
    }

    function drawGesture(player, action, time) {
      const partner = action.person;
      const row = partner.model ?? (partner.boss ? 2 : 0);
      const hugging = action.kind === 'hug';
      const gap = Math.hypot(partner.x - player.x, partner.y - player.y);
      const step = (gap - (hugging ? 20 : 38)) * .5 * action.amount;
      const dx = Math.cos(action.direction) * step, dy = Math.sin(action.direction) * step;
      const figures = [
        { ...player, x: player.x + dx, y: player.y + dy, gesturing: true, row: 0, partner: false },
        { ...partner, x: partner.x - dx, y: partner.y - dy, gesturing: true, row, partner: true }
      ];
      const depth = o => cameraPoint([o.x, o.y, height(o.x, o.y)])[2];
      for (const figure of [...figures].sort((a, b) => depth(b) - depth(a))) {
        person(figure, figure.row, figure.angle, false, time, figure.partner && !partner.civilian);
      }
      if (action.amount < .14) return;
      const anchors = figures.map(figure => {
        const z = height(figure.x, figure.y);
        const size = figure.boss ? 81 : 65;
        const shoulder = project(figure.x, figure.y, z + size * .72);
        const head = project(figure.x, figure.y, z + size);
        const foot = project(figure.x, figure.y, z);
        return shoulder && head && foot ? { ...shoulder, body: foot.y - head.y } : null;
      });
      if (anchors.some(anchor => !anchor)) return;
      const [a, b] = anchors;
      const toward = b.x >= a.x ? 1 : -1;
      const grip = {
        x: (a.x + b.x) * .5,
        y: (a.y + b.y) * .5 + Math.min(a.body, b.body) * (hugging ? .03 : .22)
      };
      if (!hugging && action.elapsed > .3 && action.elapsed < .85) {
        grip.y += Math.sin(action.elapsed * 25) * Math.min(a.body, b.body) * .019;
      }
      ctx.save();
      ctx.globalAlpha *= clamp(action.amount * 1.3, 0, 1);
      for (const [i, origin] of anchors.entries()) {
        const other = anchors[1 - i];
        const side = i === 0 ? toward : -toward;
        const shoulder = { x: origin.x + side * origin.body * .092, y: origin.y };
        const end = hugging ? {
          x: other.x + side * other.body * .095, y: other.y + other.body * (i === 0 ? .12 : .085)
        } : grip;
        const elbow = { x: mix(shoulder.x, end.x, .45), y: mix(shoulder.y, end.y, .50) + origin.body * .08 };
        drawArm(shoulder, elbow, end, clamp(origin.body * .058, 2, 11), sleeveColors[figures[i].row], '#b78460');
      }
      ctx.restore();
    }

    function markPerson(person) {
      if (!person) return;
      const p = project(person.x, person.y, height(person.x, person.y) + (person.boss ? 91 : 77));
      if (!p || p.x < 0 || p.x > frame.w || p.y < 8 || p.y > frame.h) return;
      ctx.beginPath();
      ctx.moveTo(p.x - 5, p.y);
      ctx.lineTo(p.x, p.y + 4);
      ctx.lineTo(p.x + 5, p.y);
      ctx.strokeStyle = '#e5f0d1';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    function missionMark(target, time, tint = '#f5bd51') {
      if (!target) return;
      const p = project(target.x, target.y, height(target.x, target.y) + 103);
      if (!p || p.y > frame.h * .82 || p.x < 30 || p.x > frame.w - 30) return;
      ctx.save();
      ctx.translate(p.x, p.y + Math.sin(time * 3) * 3);
      ctx.rotate(Math.PI/4);
      ctx.fillStyle = tint;
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#282a29';
      ctx.lineWidth = 2;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
    }

    function draw(state) {
      const { player, yaw, w, h, time } = state;
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const aircraft = player.inVehicle?.kind ? player.inVehicle : null;
      const altitude = aircraft?.altitude || player.lift || 0;
      const follow = aircraft ? 257 : player.inVehicle ? 215 : state.climb?.spot.kind === 'tree' ? 140 : 172;
      const side = state.aiming ? 42 : aircraft ? 0 : 16;
      const tilt = aircraft ? .20 + Math.min(.14, altitude * .00035) : state.climb ? .26 : .20;
      const shake = state.shake * Math.sin(time * 58) * .65;
      frame = { x: player.x - cos * follow + sin * side, y: player.y - sin * follow - cos * side,
        z: height(player.x, player.y) + altitude + (aircraft ? 125 : player.inVehicle ? 103 : 91) + shake,
        cos, sin, yaw, sinTilt: Math.sin(tilt), cosTilt: Math.cos(tilt), f: Math.max(h * .89, w * .47), w, h };
      personFrames ??= readAtlas(sprites, 4, [0, .32, .66, 1]);
      floraFrames ??= readAtlas(flora, 3, [0, 1]);
      walkFrames ??= readAtlas(walkCycle, 4, [0, 1]);
      fightFrames ??= readAtlas(fightAtlas, 2, [0, .5, 1]);
      wildlifeFrames ??= readAtlas(wildlifeAtlas, 4, [0, .5, 1]);
      forestFrames ??= readAtlas(forestAtlas, 4, [0, .5, 1], [0, .335, .496, .825, 1]);
      sky();
      const inFrame = (x, y, margin = 0) => {
        if (!nearby(x, y, far + margin)) return false;
        const dx = x - frame.x, dy = y - frame.y;
        const depth = dx * cos + dy * sin;
        return depth > -margin && Math.abs(-dx * sin + dy * cos) < Math.max(90, depth * (w / (2 * frame.f) + .13)) + margin;
      };
      const order = (x, y) => (x - frame.x) * cos + (y - frame.y) * sin;
      const tiles = ground.filter(o => inFrame(o.x, o.y, 100)).sort((a, b) => order(b.x,b.y) - order(a.x,a.y));
      for (const tile of tiles) polygon(tile.pts, tile.color, true);
      for (const road of roadMesh) if (inFrame(road.x, road.y, 55)) polygon(road.pts, road.color);
      for (const road of streets) {
        if (!inFrame(road.x, road.y, 58)) continue;
        polygon(road.edge, road.edgeColor, true);
      }
      for (const road of streets) {
        if (!inFrame(road.x, road.y, 58)) continue;
        polygon(road.surface, road.fill, true);
        if (nearby(road.x, road.y, 570)) texturedFace(road.surface, road.material, 0, roadAtlas, false);
        for (const paint of road.paint) polygon(paint.points, paint.color);
      }
      if (inFrame(520, 1338, 72)) {
        polygon(square, '#918471');
        texturedFace(square, 2, .12, roadAtlas);
      }
      for (const pad of window.GorkheTravel.pads) if (inFrame(pad.x, pad.y, 42)) paintPad(pad);
      objects = [];
      function add(o, margin, paint) {
        if (inFrame(o.x, o.y, margin)) objects.push({ depth: order(o.x, o.y), paint });
      }
      const cameraLine = [[frame.x, frame.y], [player.x, player.y]];
      const blocksPlayer = (o, width) => order(o.x, o.y) < order(player.x, player.y) + 8
        && segmentDistance(o.x, o.y, ...cameraLine) < width;
      for (const o of vegetation) add(o, 54, () => {
        if (o.tree && blocksPlayer(o, o.size * .25)) ctx.globalAlpha *= .24;
        plant(o);
      });
      for (const o of structures) add(o, 90, () => {
        if (blocksPlayer(o, Math.hypot(o.w, o.l) * .56)) ctx.globalAlpha *= .25;
        box(o, null, 'house');
      });
      for (const post of roadside) add(post, 55, () => {
        const [a,b,c,d] = post.pts;
        polygon([b,c,c.map((v,i)=>i===2?v-3:v),b.map((v,i)=>i===2?v-3:v)], '#b7b9ad');
        polygon([a,b,[b[0]+1.3,b[1]+1.3,b[2]],[a[0]+1.3,a[1]+1.3,a[2]]], '#838771');
        polygon([d,c,[c[0]+1.3,c[1]+1.3,c[2]],[d[0]+1.3,d[1]+1.3,d[2]]], '#838771');
      });
      for (const sign of signs) add(sign, 25, () => paintSign(sign));
      for (const v of state.vehicles) add(v, 75, () => paintVehicle(v));
      for (const animal of state.wildlife) if (!animal.collected) add(animal, 29, () => drawAnimal(animal, player, time));
      for (const n of state.npcs) {
        if (n === state.gesture?.person) continue;
        add(n, 28, () => person(n, n.model, n.angle, n.moving, time, false));
      }
      for (const e of state.enemies) if (!e.dead || e.knockout < 3.8) {
        if (e === state.gesture?.person) continue;
        add(e, 32, () => {
          if (e.dead) ctx.globalAlpha *= clamp((3.8 - e.knockout) * 2.5, 0, 1);
          person(e, e.boss ? 2 : 0, e.angle, e.moving, time, true);
        });
      }
      for (const spark of state.particles) add(spark, 10, () => {
        const p = project(spark.x, spark.y, height(spark.x, spark.y) + 30 + spark.life * 25);
        if (!p) return;
        ctx.globalAlpha *= clamp(spark.life * 2.2, 0, 1);
        ctx.fillStyle = spark.color;
        const size = clamp(spark.size * p.scale * .45, 1, 8);
        ctx.fillRect(p.x, p.y, size, size * .56);
      });
      for (const b of state.bullets) add(b, 10, () => {
        const p = project(b.x, b.y, height(b.x, b.y) + 37);
        if (!p) return;
        ctx.fillStyle = '#ffe69b';
        ctx.fillRect(p.x - 1, p.y - 1, 3, 3);
      });
      for (const pickup of state.pickups) if (pickup.active) add(pickup, 10, () => {
        const p = project(pickup.x, pickup.y, height(pickup.x, pickup.y) + 13 + Math.sin(time * 3) * 3);
        if (!p) return;
        ctx.fillStyle = pickup.type === 'ammo' ? '#efbd59' : '#a0d582';
        const r = clamp(p.scale * 3, 2, 10);
        ctx.fillRect(p.x-r, p.y-r, r*2, r*2);
      });
      if (state.gesture) {
        add(player, 32, () => drawGesture(player, state.gesture, time));
      } else if (!player.inVehicle) {
        const treeClimb = state.climb?.spot.kind === 'tree' ? state.climb : null;
        add(player, 20, () => person(treeClimb ? { ...player, treeClimb } : player, 0, player.angle, state.walking, time, false, true));
      }
      objects.sort((a, b) => b.depth - a.depth);
      for (const o of objects) {
        ctx.globalAlpha = clamp((far - o.depth) / 470, 0, 1);
        o.paint();
      }
      ctx.globalAlpha = 1;
      missionMark(state.target, time);
      missionMark(state.waypoint, time, '#8dd8f6');
      markPerson(state.socialTarget);
      for (const tree of adventure.trees) {
        if (Math.hypot(tree.x-player.x,tree.y-player.y) < 125 && !state.climb) missionMark(tree, time, '#bfe49e');
      }
    }

    return { draw };
  };
})();

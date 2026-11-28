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
    let frame;
    let objects = [];
    let personFrames, floraFrames, walkFrames;
    const ground = [];
    const roadMesh = [];
    const vegetation = [];
    const structures = [];
    const pathStones = [];
    const cell = 64;
    const far = 1600;
    const tilt = .20;
    const sinTilt = Math.sin(tilt);
    const cosTilt = Math.cos(tilt);
    const riverX = y => 1590 + y * .075 + Math.sin(y / 220) * 84;

    function height(x, y) {
      const wave = Math.sin(x / 280 + y / 690) * 24 + Math.sin(y / 280 - x / 690) * 29;
      const hills = Math.sin(x / 430 - y / 600) * 25 + Math.sin(y / 124 + x / 220) * 6;
      const valley = 17 * Math.exp(-Math.pow((x - riverX(y)) / 115, 2));
      return wave + hills - valley;
    }
    const at = (x, y, offset = 0) => [x, y, height(x, y) + offset];

    function segmentDistance(x, y, a, b) {
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
      return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
    }
    const segments = roads.flatMap(road => road.slice(1).map((b, i) => [road[i], b]));
    const roadDistance = (x, y) => Math.min(...segments.map(([a, b]) => segmentDistance(x, y, a, b)));
    const nearby = (x, y, range) => Math.abs(x - frame.x) < range && Math.abs(y - frame.y) < range;

    for (let x = -1000; x < world.w + 1000; x += cell) {
      for (let y = -1000; y < world.h + 1000; y += cell) {
        const a = at(x, y), b = at(x + cell, y), c = at(x + cell, y + cell), d = at(x, y + cell);
        const light = (a[2] - c[2]) * .55 + randomAt(x, y) * 9;
        const dry = (Math.sin(x / 190 + y / 160) + 1) * 8;
        ground.push({ x: x + cell/2, y: y + cell/2, pts: [a, b, c, d], color: rgb(74 + dry + light, 102 + light, 49 + light * .6) });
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
          if (width === 24) {
            for (let k = 0; k < 5; k++) {
              const t = randomAt(ax + k, ay), cross = (randomAt(ay + k, ax) - .5) * 45;
              const point = side(mix(ax, bx, t), mix(ay, by, t), cross);
              pathStones.push({ point, size: 1 + randomAt(ax + k, ay + k) * 3, color: k % 2 ? '#665c4828' : '#e2d0aa66' });
            }
          }
        }
      }
    }

    const river = Array.from({ length: 79 }, (_, i) => {
      const y = i * 45 - 500;
      return [riverX(y), y];
    });
    ribbon(river, 43, (x, y) => rgb(49, 102 + 11 * randomAt(x, y), 110 + 17 * randomAt(y, x)), 2);
    for (const road of roads) {
      ribbon(road, 31, '#726958', 2.6);
      ribbon(road, 24, (x, y) => {
        const light = randomAt(x, y) * 6;
        return rgb(150 + light, 133 + light, 102 + light);
      }, 3.2);
    }

    for (let i = 0; i < 1250; i++) {
      const x = randomAt(i, 26) * world.w, y = randomAt(i, 323) * world.h;
      const nearRoad = roadDistance(x, y);
      if (nearRoad < 36 || Math.abs(x - riverX(y)) < 55) continue;
      const roll = randomAt(i, 55);
      const tree = roll > .73 && !buildings.some(b => Math.abs(x - b.x) < b.w/2 + 10 && Math.abs(y - b.y) < b.h/2 + 10);
      vegetation.push({ x, y, size: tree ? 42 + roll * 55 + randomAt(i, 91) * 46 : 7 + roll * 12, tree, roll });
    }

    for (const b of buildings) {
      if (roadDistance(b.x, b.y) < 30) continue;
      structures.push({ x: b.x, y: b.y, w: b.w, l: b.h * .78, h: 27 + b.h * .35, angle: b.rot, type: 'house', stone: b.pi % 3 === 0 });
    }
    structures.push(
      { x: 425, y: 1410, w: 91, l: 64, h: 55, angle: .12, stone: true },
      { x: 593, y: 1383, w: 64, l: 52, h: 48, angle: -.2, stone: false },
      { x: 477, y: 1260, w: 75, l: 55, h: 60, angle: .10, stone: true }
    );
    vegetation.push(
      { x: 365, y: 1330, size: 129, tree: true, roll: .88 },
      { x: 652, y: 1360, size: 107, tree: true, roll: .77 },
      { x: 459, y: 1430, size: 16, tree: false, roll: .45 },
      { x: 563, y: 1440, size: 13, tree: false, roll: .5 }
    );
    for (const p of places.filter(place => place.landmark)) {
      const tiers = p.landmark === 'सीमा चौकी' ? 1 : 3;
      for (let i = 0; i < tiers; i++) {
        structures.push({ x: p.x, y: p.y, w: 122 - i * 32, l: 72 - i * 17, h: 30, lift: i * 28, angle: .07, type: 'house', stone: false });
      }
    }

    function readAtlas(image, columns, rowEdges) {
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
          const x0 = Math.floor(col * atlas.width / columns), x1 = Math.floor((col + 1) * atlas.width / columns);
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
      return [-dx * frame.sin + dy * frame.cos, down * cosTilt - along * sinTilt, along * cosTilt + down * sinTilt];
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
      const visible = faces.map((face, i) => {
        const a = face(0, 0), b = face(1, 0);
        const front = (b[0] - a[0]) * (frame.y - a[1]) - (b[1] - a[1]) * (frame.x - a[0]);
        return { face, i, front };
      }).filter(f => f.front <= 0);
      const panel = (face, a, b, low, hi, color) => polygon([face(a, low), face(b, low), face(b, hi), face(a, hi)], color);
      for (const { face, i } of visible) {
        panel(face, 0, 1, -8, h, palette[i]);
        if (outfit === 'house') {
          const close = Math.hypot(x - frame.x, y - frame.y) < 445;
          const courses = close ? 8 : 4;
          for (let k = 1; k <= courses; k++) {
            const low = h * k / (courses + 1);
            panel(face, 0, 1, low, low + .5, '#28221b3c');
            if (close) {
              for (let j = 1; j < 8; j++) {
                const a = (j - (k % 2) * .5) / 8;
                panel(face, a, a + .008, low - h / (courses + 1), low, '#32282044');
              }
            }
          }
          panel(face, .12, .31, h * .46, h * .78, '#ddc096');
          panel(face, .15, .28, h * .50, h * .74, '#39322a');
          panel(face, .67, .85, h * .46, h * .78, '#ddc096');
          panel(face, .70, .82, h * .50, h * .74, '#39322a');
          panel(face, .42, .58, 0, h * .59, '#3b281f');
        } else {
          panel(face, .13, .87, h * .50, h * .86, '#a9c3c5');
          panel(face, 0, 1, 0, h * .24, '#232523');
        }
      }
      if (outfit === 'house') {
        const eaves = h - 2, peak = h + Math.min(w, l) * .29;
        const left = [p(-w*.58,-l*.61,eaves), p(w*.58,-l*.61,eaves), p(w*.53,0,peak), p(-w*.53,0,peak)];
        const right = [p(-w*.53,0,peak), p(w*.53,0,peak), p(w*.58,l*.61,eaves), p(-w*.58,l*.61,eaves)];
        polygon([p(-w*.51,-l*.51,h-2),p(-w*.51,l*.51,h-2),p(-w*.51,0,peak)], '#554034');
        polygon([p(w*.51,-l*.51,h-2),p(w*.51,l*.51,h-2),p(w*.51,0,peak)], '#6e4e3c');
        for (const [roof, tone] of [[left, '#55463f'], [right, '#796457']]) {
          polygon(roof, tone);
          for (let k = 1; k < 6; k++) {
            const atRoof = (a,b,t) => a.map((v, i) => mix(v,b[i],t));
            const t = k / 6;
            polygon([atRoof(roof[0],roof[3],t),atRoof(roof[1],roof[2],t),atRoof(roof[1],roof[2],t+.014),atRoof(roof[0],roof[3],t+.014)], '#131a1948');
          }
        }
      } else {
        polygon([p(-w/2,-l/2,h),p(w/2,-l/2,h),p(w/2,l/2,h),p(-w/2,l/2,h)], '#777a73');
      }
    }

    function person(o, row, direction, moving, time, enemy, isPlayer = false) {
      const z = height(o.x, o.y);
      const p = project(o.x, o.y, z);
      const size = enemy && o.boss ? 81 : 65;
      const step = moving ? Math.sin(time * (isPlayer ? 17 : 10) + (isPlayer ? 0 : o.x * .13)) : 0;
      const head = project(o.x, o.y, z + size);
      if (!p || !head || p.x < -130 || p.x > frame.w + 130) return;
      const view = Math.round((Math.atan2(frame.y - o.y, frame.x - o.x) - direction) / (Math.PI/2));
      const index = (view + 8) % 4;
      const frameIndex = Math.floor(time * 8) % 4;
      const walkFrame = isPlayer && moving && index === 2 && walkFrames?.[0]?.[frameIndex];
      const crop = walkFrame || personFrames?.[row]?.[index];
      const ph = p.y - head.y;
      if (ph < 3 || ph > frame.h * 1.4) return;
      shadow(o.x, o.y, 19, z);
      const pw = ph * (crop ? crop[2] / crop[3] : .36);
      ctx.save();
      ctx.translate(p.x + step * ph * .016, p.y - Math.abs(step) * ph * .025);
      ctx.rotate(step * .023 + (isPlayer && o.attackCd > .2 ? .07 : 0));
      if (enemy) ctx.filter = o.hit > 0 ? 'sepia(.35) saturate(1.5) brightness(1.24)' : 'sepia(.12) hue-rotate(320deg) brightness(.82)';
      if (crop) {
        if (walkFrame) {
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
      if (isPlayer && (o.attackCd > .08 || o.weapon === 2)) {
        const side = index === 3 ? -1 : 1;
        const swing = o.weapon === 2 ? -.2 : -.55 + o.attackCd * 2.3;
        ctx.translate(side * pw * .28, -ph * .49);
        ctx.rotate(side * swing);
        ctx.fillStyle = o.weapon === 2 ? '#252724' : '#c0c3b6';
        if (o.weapon === 2) {
          ctx.fillRect(0, -ph * .10, side * ph * .11, ph * .038);
          ctx.fillRect(0, -ph * .077, side * ph * .037, ph * .06);
        } else {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.quadraticCurveTo(side * ph * .14, -ph * .065, side * ph * (o.weapon ? .18 : .075), -ph * (o.weapon ? .31 : .17));
          ctx.quadraticCurveTo(side * ph * .05, -ph * .09, -side * ph * .017, 0);
          ctx.fill();
        }
      }
      ctx.restore();
      if (enemy) {
        const bw = clamp(ph * .44, 18, 55);
        ctx.fillStyle = '#251b18';
        ctx.fillRect(p.x - bw/2, head.y - 10, bw, 4);
        ctx.fillStyle = '#d0654a';
        ctx.fillRect(p.x - bw/2, head.y - 10, bw * o.health / o.maxHealth, 4);
      }
    }

    function missionMark(target, time) {
      if (!target) return;
      const p = project(target.x, target.y, height(target.x, target.y) + 103);
      if (!p || p.y > frame.h * .82 || p.x < 30 || p.x > frame.w - 30) return;
      ctx.save();
      ctx.translate(p.x, p.y + Math.sin(time * 3) * 3);
      ctx.rotate(Math.PI/4);
      ctx.fillStyle = '#f5bd51';
      ctx.fillRect(-6, -6, 12, 12);
      ctx.strokeStyle = '#282a29';
      ctx.lineWidth = 2;
      ctx.strokeRect(-6, -6, 12, 12);
      ctx.restore();
    }

    function draw(state) {
      const { player, yaw, w, h, time } = state;
      const cos = Math.cos(yaw), sin = Math.sin(yaw);
      const follow = player.inVehicle ? 225 : 172, side = state.aiming ? 42 : 16;
      const shake = state.shake * Math.sin(time * 58) * .65;
      frame = { x: player.x - cos * follow + sin * side, y: player.y - sin * follow - cos * side,
        z: height(player.x, player.y) + (player.inVehicle ? 103 : 91) + shake,
        cos, sin, yaw, f: Math.max(h * .89, w * .47), w, h };
      personFrames ??= readAtlas(sprites, 4, [0, .32, .66, 1]);
      floraFrames ??= readAtlas(flora, 3, [0, 1]);
      walkFrames ??= readAtlas(walkCycle, 4, [0, 1]);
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
      for (const stone of pathStones) {
        const [x, y, z] = stone.point;
        if (!nearby(x, y, 530) || !inFrame(x, y)) continue;
        const p = project(x, y, z + .5);
        if (!p || p.scale > 9) continue;
        const radius = Math.max(.55, p.scale * stone.size);
        ctx.fillStyle = stone.color;
        ctx.fillRect(p.x, p.y, radius, radius * .35);
      }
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
        const palette = o.stone ? ['#b2a58d','#978973','#8e8270','#a99a83'] : ['#a9765a','#925b48','#794e3c','#99604a'];
        box(o, palette, 'house');
      });
      for (const v of state.vehicles) add(v, 35, () => {
        shadow(v.x, v.y, v.w*.62, height(v.x, v.y));
        box({ ...v, l:v.h, h:v.type === 'मोटरसाइकल' ? 20 : 29, angle:v.a, lift:5 }, [v.color,v.color,v.color,v.color], 'vehicle');
      });
      for (const [i, n] of state.npcs.entries()) add(n, 24, () => person(n, n.model ?? (i % 3), n.walk || 0, !n.stationary, time, false));
      for (const e of state.enemies) if (!e.dead) add(e, 20, () => {
        const angle = Math.atan2(player.y - e.y, player.x - e.x);
        const moving = Math.hypot(player.y - e.y, player.x - e.x) > 48;
        person(e, e.boss ? 2 : 0, angle, moving, time, true);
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
      if (!player.inVehicle) add(player, 15, () => person(player, 0, player.angle, state.walking, time, false, true));
      objects.sort((a, b) => b.depth - a.depth);
      for (const o of objects) {
        ctx.globalAlpha = clamp((far - o.depth) / 470, 0, 1);
        o.paint();
      }
      ctx.globalAlpha = 1;
      missionMark(state.target, time);
    }

    return { draw };
  };
})();

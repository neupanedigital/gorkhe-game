(() => {
  'use strict';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const hills = [
    { kind: 'hill', label: 'देउरालीको उकालो', x: 341, y: 1370, peak: [233, 1138], radius: 250, rise: 204,
      path: [[341,1370], [305,1330], [324,1284], [262,1250], [277,1198], [233,1138]] },
    { kind: 'hill', label: 'बारपाकको उकालो', x: 1135, y: 1790, peak: [1050, 1600], radius: 211, rise: 187,
      path: [[1135,1790], [1091,1752], [1121,1710], [1068,1677], [1085,1643], [1050,1600]] }
  ];
  const trees = [
    { kind: 'tree', label: 'बजारछेउको रुख', x: 586, y: 1451, size: 112, rise: 85 },
    { kind: 'tree', label: 'देउरालीको रुख', x: 283, y: 1494, size: 124, rise: 95 },
    { kind: 'tree', label: 'बारपाकको रुख', x: 1065, y: 1840, size: 125, rise: 94 }
  ];
  const forests = [
    { kind: 'forest', label: 'देउरालीको जंगल', x: 239, y: 1533 },
    { kind: 'forest', label: 'बारपाकको जंगल', x: 980, y: 1720 }
  ];
  const destinations = [...hills, ...trees, ...forests];
  const species = {
    deer: { name: 'मृग', health: 48, r: 15, speed: 167, height: 39 },
    boar: { name: 'बँदेल', health: 65, r: 17, speed: 132, height: 33 },
    tiger: { name: 'बाघ', health: 104, r: 22, speed: 155, height: 48 },
    bear: { name: 'भालु', health: 116, r: 23, speed: 119, height: 51 },
    fox: { name: 'स्याल', health: 42, r: 13, speed: 159, height: 29 },
    monkey: { name: 'बाँदर', health: 39, r: 12, speed: 145, height: 27 }
  };

  function relief(x, y) {
    let elevation = 0;
    for (const hill of hills) {
      const distance = Math.hypot((x - hill.peak[0]) * 1.08, y - hill.peak[1]);
      const slope = clamp(1 - distance / hill.radius, 0, 1);
      elevation += hill.rise * slope * slope * (3 - 2 * slope);
    }
    return elevation;
  }

  function climbPoint(spot, fraction, facing) {
    if (spot.kind === 'tree') return { x: spot.x - Math.cos(facing) * 13, y: spot.y - Math.sin(facing) * 13, lift: spot.rise * fraction, angle: facing };
    const index = fraction * (spot.path.length - 1);
    const a = spot.path[Math.min(Math.floor(index), spot.path.length - 2)];
    const b = spot.path[Math.min(Math.floor(index) + 1, spot.path.length - 1)];
    const t = fraction === 1 ? 1 : index - Math.floor(index);
    return { x: a[0] + (b[0]-a[0])*t, y: a[1] + (b[1]-a[1])*t, lift: 0, angle: Math.atan2(b[1]-a[1], b[0]-a[0]) };
  }

  function createWildlife() {
    const residents = [
      ['deer', -40, -39], ['boar', 35, 27], ['tiger', -96, -59],
      ['bear', -112, 80], ['fox', 53, -73], ['monkey', -15, 77]
    ];
    return forests.flatMap((forest, i) => residents.map(([kind, dx, dy], index) => {
      const x = forest.x + dx, y = forest.y + dy;
      const animal = species[kind];
      return { ...animal, kind, maxHealth: animal.health, x, y, homeX: x, homeY: y, angle: index * 1.31 + i,
        phase: index * 1.7, hit: 0, down: false, collected: false, respawnAt: 0, moving: false, alerted: false };
    }));
  }

  function updateWildlife(animals, player, time, dt) {
    for (const animal of animals) {
      if (animal.down) {
        if (time < animal.respawnAt || Math.hypot(animal.homeX-player.x, animal.homeY-player.y) < 145) continue;
        Object.assign(animal, { x: animal.homeX, y: animal.homeY, health: animal.maxHealth, down: false, collected: false, alerted: false, hit: 0 });
      }
      animal.hit = Math.max(0, animal.hit - dt);
      const gap = Math.hypot(animal.x-player.x, animal.y-player.y);
      animal.alerted = gap < 170 && (gap < 98 || animal.alerted || animal.hit > 0) && !player.inVehicle?.altitude;
      animal.moving = animal.alerted || Math.sin(time * .8 + animal.phase) > -.35;
      if (!animal.moving) continue;
      const farFromHome = Math.hypot(animal.x-animal.homeX, animal.y-animal.homeY);
      if (farFromHome > 220 || (farFromHome > 135 && !animal.alerted)) {
        animal.angle = Math.atan2(animal.homeY-animal.y, animal.homeX-animal.x);
      } else if (animal.alerted) {
        animal.angle = Math.atan2(animal.y-player.y, animal.x-player.x) + Math.sin(time*2.5 + animal.phase) * .12;
      } else {
        animal.angle += Math.sin(time * .37 + animal.phase) * dt * .88;
      }
      const speed = animal.alerted ? animal.speed : 13;
      animal.x = clamp(animal.x + Math.cos(animal.angle) * speed * dt, 36, 3564);
      animal.y = clamp(animal.y + Math.sin(animal.angle) * speed * dt, 36, 2364);
    }
  }

  window.GorkheAdventure = { hills, trees, forests, destinations, relief, climbPoint, createWildlife, updateWildlife };
})();

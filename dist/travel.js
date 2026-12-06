(() => {
  'use strict';
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const approach = (value, target, factor) => value + (target - value) * clamp(factor, 0, 1);

  function curve(anchors) {
    const points = [anchors[0]];
    for (let i = 0; i < anchors.length - 1; i++) {
      const a = anchors[i - 1] || anchors[i], b = anchors[i];
      const c = anchors[i + 1], d = anchors[i + 2] || c;
      const steps = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 28);
      for (let j = 1; j <= steps; j++) {
        const t = j / steps;
        points.push(b.map((v, k) => .5 * (2*v + (-a[k]+c[k])*t
          + (2*a[k]-5*v+4*c[k]-d[k])*t*t + (-a[k]+3*v-3*c[k]+d[k])*t*t*t)));
      }
    }
    return points;
  }
  const routes = [
    { surface: 'highway', anchors: [[130,1570],[520,1510],[692,1460],[835,1360],[943,1220],[1090,1030],[1260,1125],[1440,1230],[1640,1380],[1870,1490],[2070,1450],[2205,1300],[2140,1050],[1870,720]] },
    { surface: 'highway', anchors: [[2070,1450],[2315,1540],[2550,1735],[2740,1920],[3010,1890],[3380,1820]] },
    { surface: 'highway', anchors: [[1870,720],[2130,735],[2310,630],[2470,560],[2680,630],[2960,815],[3190,1120],[3300,1410],[3380,1820]] },
    { surface: 'gravel', anchors: [[420,2050],[456,1895],[414,1790],[470,1670],[520,1510],[576,1330],[545,1130],[670,947],[593,784],[670,625],[650,410]] },
    { surface: 'gravel', anchors: [[420,2050],[615,2170],[840,2070],[1040,1935],[1310,1880],[1430,1760],[1295,1600],[1480,1490],[1640,1380]] },
    { surface: 'gravel', anchors: [[1090,1030],[1110,820],[1290,715],[1420,785],[1605,760],[1870,720]] },
    { surface: 'apron', anchors: [[692,1460],[735,1510],[746,1575],[746,1652]] },
    { surface: 'apron', anchors: [[2205,1300],[2290,1250],[2325,1200]] },
    { surface: 'runway', width: 33, anchors: [[735,1652],[1240,1652]] },
    { surface: 'runway', width: 33, anchors: [[2314,1200],[2825,1200]] }
  ].map(route => ({ ...route, width: route.width || (route.surface === 'highway' ? 35 : route.surface === 'gravel' ? 22 : 18), points: curve(route.anchors) }));
  const pads = [{ x: 710, y: 1531 }, { x: 2292, y: 1251 }];
  const destinations = [
    { label: 'गोरखा बजार', x: 520, y: 1510, type: 'town' },
    { label: 'आरुघाट गाउँ', x: 420, y: 2050, type: 'village' },
    { label: 'बारपाक गाउँ', x: 1310, y: 1880, type: 'village' },
    { label: 'त्रिशूली सहर', x: 2070, y: 1450, type: 'town' },
    { label: 'विदुर सहर', x: 1870, y: 720, type: 'town' },
    { label: 'गोरखा हवाई मैदान', x: 782, y: 1652, type: 'plane' },
    { label: 'गोरखा हेलिप्याड', x: 710, y: 1531, type: 'heli' },
    { label: 'त्रिशूली हवाई मैदान', x: 2370, y: 1200, type: 'plane' },
    { label: 'त्रिशूली हेलिप्याड', x: 2292, y: 1251, type: 'heli' }
  ];

  function aircraft() {
    return destinations.filter(d => d.type === 'plane' || d.type === 'heli').map(d => ({
      x: d.x, y: d.y, a: 0, kind: d.type, type: d.type === 'plane' ? 'प्लेन' : 'हेलिकप्टर',
      speed: 0, altitude: 0, climbRate: 0, bank: 0, pitch: 0, rotor: 0,
      max: d.type === 'plane' ? 690 : 520, w: d.type === 'plane' ? 77 : 64, h: 34,
      color: d.type === 'plane' ? '#e4eee6' : '#b65433'
    }));
  }

  function advanceAir(v, input, world, dt) {
    const plane = v.kind === 'plane';
    const airborne = v.altitude > 1;
    const minSpeed = 160;
    const thrust = plane && airborne ? Math.max(0, input.forward) : input.forward;
    const drag = plane && airborne ? .19 + (input.forward < 0 ? .90 : .0) : plane ? .67 : 1.15;
    v.speed = clamp((v.speed + thrust * (plane ? 392 : 510) * dt) * Math.exp(-drag * dt), plane ? (airborne ? 0 : -45) : -85, v.max);
    const turnRate = plane ? (airborne ? 1.10 : 1.58) : 1.68;
    v.a += input.turn * turnRate * dt;
    let targetRate = input.lift * (plane ? 90 : 112);
    if (plane && v.speed < minSpeed) targetRate = airborne ? Math.min(-52, targetRate) : 0;
    v.climbRate = approach(v.climbRate, targetRate, dt * 3.8);
    v.altitude = clamp(v.altitude + v.climbRate * dt, 0, 520);
    if (v.altitude === 0 && v.climbRate < 0) v.climbRate = 0;
    v.bank = approach(v.bank, input.turn * (airborne ? .40 : .05), dt * 4);
    v.pitch = approach(v.pitch, airborne ? clamp(v.climbRate * .0035, -.22, .23) : plane && v.speed >= minSpeed && input.lift > 0 ? .11 : 0, dt * 4);
    v.rotor = (v.rotor + dt * (plane ? 29 : 33)) % (2 * Math.PI);
    const travel = v.speed * dt * (plane || airborne ? 1 : .24);
    v.x = clamp(v.x + Math.cos(v.a) * travel, 30, world.w - 30);
    v.y = clamp(v.y + Math.sin(v.a) * travel, 30, world.h - 30);
  }

  window.GorkheTravel = { routes, pads, destinations, aircraft, advanceAir };
})();

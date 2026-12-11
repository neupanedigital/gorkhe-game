(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const mapCanvas = document.getElementById('map-canvas');
  const mapCtx = mapCanvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const travel = window.GorkheTravel;
  const adventure = window.GorkheAdventure;
  const dialogue = window.GorkheDialogue;
  const dialogueAudio = $('dialogue-audio');
  const dialogueClips = new Map(Object.entries(dialogue).map(([id, clip]) => [clip.text, clip.file || id]));
  const destinations = [...travel.destinations, ...adventure.destinations];
  let muted = false, lastSpoken = null, engine = null, waypoint = null;
  let conversation = null, conversationTimer = 0, climb = null, wildlife = [], gathered = 0;
  const touchLift = { up: false, down: false };
  const ui = {
    start: $('start-screen'), help: $('help-screen'), pause: $('pause-screen'), map: $('map-screen'), ending: $('ending'),
    hud: $('hud'), mission: $('mission-box'), healthBar: $('health-bar'), healthText: $('health-text'),
    armorBar: $('armor-bar'), armorText: $('armor-text'), weaponName: $('weapon-name'), weaponIcon: $('weapon-icon'),
    ammo: $('ammo-text'), cash: $('cash'), place: $('place-name'), wanted: $('wanted'),
    missionTitle: $('mission-title'), missionText: $('mission-text'), missionProgress: $('mission-progress'),
    subtitle: $('subtitle'), prompt: $('prompt'), toast: $('toast'), crosshair: $('crosshair')
  };

  const DPR = Math.min(devicePixelRatio || 1, 2);
  const WORLD = { w: 3600, h: 2400 };
  let viewW = innerWidth, viewH = innerHeight;
  let running = false, paused = false, mapOpen = false, last = 0, gameTime = 0;
  const camera = { yaw: -Math.PI / 2, shake: 0 };
  const mouse = { x: innerWidth / 2, down: false, dragging: null };
  let walking = false;
  let subtitleTimer = 0, toastTimer = 0, audioCtx = null;
  const keys = Object.create(null);
  const bullets = [], particles = [], npcs = [], enemies = [], vehicles = [], pickups = [];
  const socialPanel = $('people-actions');
  const socialName = $('people-name');
  const socialStatus = $('people-status');
  let gesture = null, socialTarget = null;
  const SOCIAL_RANGE = 88;
  const FIST_RANGE = 63;

  const nepaliDigits = ['०','१','२','३','४','५','६','७','८','९'];
  const ne = n => String(Math.max(0, Math.round(n))).replace(/\d/g, d => nepaliDigits[d]);
  const money = n => 'रु. ' + ne(n).replace(/(?=(...)+$)/g, ',');
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const rand = (a, b) => a + Math.random() * (b - a);
  const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);

  const player = {
    x: 520, y: 1510, r: 18, angle: -Math.PI / 2, speed: 230, health: 100, armor: 50,
    cash: 1500, weapon: 0, ammo: 45, attackCd: 0, inVehicle: null, wanted: 0,
    wantedTimer: 0, honor: 0, invincible: 0, hit: 0, strike: null, lift: 0
  };
  const weapons = [
    { name: 'खुकुरी', icon: '🔪', damage: 42, range: 68, cooldown: .38, label: 'परम्परागत' },
    { name: 'तरबार', icon: '⚔️', damage: 58, range: 88, cooldown: .58, label: 'लामो धार' },
    { name: 'बन्दुक', icon: '🔫', damage: 30, range: 780, cooldown: .24, label: '' }
  ];

  const places = [
    { name: 'गोरखा बजार', district: 'गोरखा जिल्ला', x: 510, y: 1510, r: 430, color: '#728f5c' },
    { name: 'गोरखा दरबार', district: 'गोरखा जिल्ला', x: 650, y: 410, r: 260, color: '#607c4e', landmark: 'दरबार' },
    { name: 'मनकामना', district: 'गोरखा जिल्ला', x: 1110, y: 820, r: 300, color: '#7b935d', landmark: 'मन्दिर' },
    { name: 'आरुघाट', district: 'गोरखा जिल्ला', x: 420, y: 2050, r: 300, color: '#6f8b58' },
    { name: 'बारपाक', district: 'गोरखा जिल्ला', x: 1310, y: 1880, r: 300, color: '#71875b' },
    { name: 'त्रिशूली बजार', district: 'नुवाकोट जिल्ला', x: 2070, y: 1450, r: 380, color: '#718e61' },
    { name: 'नुवाकोट दरबार', district: 'नुवाकोट जिल्ला', x: 2470, y: 560, r: 300, color: '#5f7e56', landmark: 'साततले दरबार' },
    { name: 'ककनी', district: 'नुवाकोट जिल्ला', x: 2740, y: 1920, r: 330, color: '#69895a' },
    { name: 'विदुर', district: 'नुवाकोट जिल्ला', x: 1870, y: 720, r: 300, color: '#77945f' },
    { name: 'तुवे बजार', district: 'तुवे क्षेत्र', x: 3190, y: 1120, r: 400, color: '#788b55' },
    { name: 'तुवे नाका', district: 'तुवे क्षेत्र', x: 3380, y: 1820, r: 340, color: '#6c7c4d', landmark: 'सीमा चौकी' }
  ];

  const roads = travel.routes;

  const buildings = [];
  function seedBuildings() {
    let seed = 17;
    const rng = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    places.forEach((p, pi) => {
      const count = p.landmark ? 10 : 15;
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2, rr = 90 + rng() * Math.max(100, p.r - 90);
        buildings.push({ x:p.x + Math.cos(a)*rr, y:p.y + Math.sin(a)*rr, w:32+rng()*60, h:28+rng()*48, rot:(rng()-.5)*.5, c:['#7a5439','#985d3e','#5f4937','#876a4c'][Math.floor(rng()*4)], roof:rng()>.38, pi });
      }
    });
  }
  seedBuildings();
  function hitsHouse(x, y, radius) {
    return buildings.some(house => {
      const dx = x - house.x, dy = y - house.y;
      const c = Math.cos(house.rot), s = Math.sin(house.rot);
      const localX = dx * c + dy * s, localY = -dx * s + dy * c;
      return Math.abs(localX) < house.w / 2 + radius && Math.abs(localY) < house.h / 2 + radius;
    });
  }
  const scene = window.createGorkheScene(ctx, { world: WORLD, roads, places, buildings });

  const missions = [
    { title:'दरबारको बोलावट', text:'गोरखा दरबारमा दुर्गा दाइलाई भेट्नुहोस्।', target:{x:650,y:410}, radius:75, type:'talk' },
    { title:'मनकामनाको बाटो', text:'मनकामना नजिकका लुटेराहरूलाई परास्त गर्नुहोस्।', target:{x:1110,y:820}, radius:230, type:'fight', total:4 },
    { title:'त्रिशूलीतिर दौड', text:'जीप चढेर त्रिशूली बजार पुग्नुहोस्।', target:{x:2070,y:1450}, radius:130, type:'drive' },
    { title:'साततले दरबारको छाया', text:'नुवाकोट दरबारका तस्करहरूलाई रोक्नुहोस्।', target:{x:2470,y:560}, radius:240, type:'fight', total:6 },
    { title:'तुवेको अन्तिम भिडन्त', text:'तुवे नाकामा भीमसेनलाई हराएर खुकुरी फिर्ता ल्याउनुहोस्।', target:{x:3380,y:1820}, radius:260, type:'boss', total:1 }
  ];
  let missionIndex = 0, missionKills = 0, missionSpawned = false, finished = false;
  let marketRestart = 0;
  const marketRing = [
    { x: 482, y: 1331, side: 0, name: 'सुमन' },
    { x: 552, y: 1324, side: 1, name: 'किरण' }
  ];

  const npcLines = [
    ['माया आमा','maya'], ['चिया साहु','tea'], ['लाहुरे दाइ','laure'], ['सानी','sani'],
    ['ट्याक्सी गुरु','taxi'], ['बाजे','elder'], ['दिदी','didi'], ['किसान','farmer']
  ].map(([name, id]) => [name, dialogue[id].text]);

  function resetEntities() {
    bullets.length = particles.length = npcs.length = enemies.length = vehicles.length = pickups.length = 0;
    npcLines.forEach((line, i) => {
      const p = places[i % places.length];
      npcs.push({ x:p.x+rand(-170,170), y:p.y+rand(-170,170), r:14, name:line[0], line:line[1], color:['#d77a45','#4f8c91','#b78c45','#7d5a9c'][i%4], walk:rand(0,6.28), step:rand(0,3) });
    });
    for (let i=0;i<16;i++) {
      const p=places[i%places.length];
      npcs.push({x:p.x+rand(-240,240),y:p.y+rand(-230,230),r:13,name:'स्थानीय बासिन्दा',line:npcLines[i%npcLines.length][1],color:['#cb754e','#4f7d68','#ba9b52'][i%3],walk:rand(0,6.28),step:rand(0,3)});
    }
    for (let i = npcs.length - 1; i >= 0; i--) {
      const { x, y } = npcs[i];
      if (Math.abs(x - 520) < 84 && y > 1260 && y < 1530) npcs.splice(i, 1);
    }
    npcs.push(
      { x: 580, y: 1415, r: 14, name: 'माया आमा', line: npcLines[0][1], model: 1, walk: Math.PI * .66, stationary: true },
      { x: 484, y: 1449, r: 14, name: 'चिया साहु', line: npcLines[1][1], model: 2, walk: .9, stationary: true },
      { x: 550, y: 1495, r: 14, name: 'गीत गाउने गायिका', line: 'गोरखाको डाँडैमा जून झुल्कियो, गाउँको माया मनमा फुल्यो।', model: 1, walk: 2.1, stationary: true, singer: true, seated: true },
      { x: 610, y: 1360, r: 14, name: 'विष्णु', line: 'सहिष्णु, गाउँका मान्छेहरू तिमीलाई पर्खिरहेका छन्।', model: 2, walk: 2.9, stationary: true },
      { x: 2450, y: 570, r: 15, name: 'पृथ्वीनारायण शाह', line: 'नेपालका पहाडी राज्यलाई एकताबद्ध पार्ने हाम्रो सपना हो।', model: 2, walk: 1.5, stationary: true },
      { x: 2490, y: 610, r: 15, name: 'भीमसेन थापा', line: 'देशको रक्षा र स्वाभिमानका लागि एकजुट भएर अघि बढ्नुपर्छ।', model: 0, walk: 2.7, stationary: true },
      { x: 650, y: 459, r: 14, name: 'दुर्गा दाइ', line: dialogue.durga.text, model: 2, walk: Math.PI / 2, stationary: true },
      { x: 729, y: 1575, r: 14, name: 'विमान चालक', line: dialogue.pilot.text, model: 2, walk: 2.4, stationary: true },
      { x: 2088, y: 1488, r: 14, name: 'स्थानीय बासिन्दा', line: dialogue.city.text, model: 1, walk: 1.6, stationary: true }
    );
    for (const [index, npc] of npcs.entries()) {
      const state = makeFighter({ ...npc, side: index % 2, civilian: true });
      Object.assign(npc, state, { angle: npc.walk, model: npc.model ?? index % 3 });
    }
    vehicles.push(
      {x:610,y:1534,a:-.34,color:'#a22931',type:'जीप',speed:0,max:480,w:58,h:32},
      {x:990,y:910,a:-.5,color:'#315b76',type:'मोटरसाइकल',speed:0,max:520,w:45,h:20},
      {x:1980,y:1500,a:.2,color:'#d2a033',type:'ट्याक्सी',speed:0,max:400,w:56,h:30},
      {x:2700,y:1850,a:1.2,color:'#2f6b49',type:'जीप',speed:0,max:440,w:58,h:32},
      ...travel.aircraft()
    );
    for(let i=0;i<12;i++) pickups.push({x:rand(150,WORLD.w-150),y:rand(150,WORLD.h-150),type:i%3===0?'ammo':'cash',active:true});
    for (const position of marketRing) {
      enemies.push(makeFighter({ ...position, market: true }));
    }
  }

  function resetGame() {
    Object.assign(player,{x:520,y:1510,angle:-Math.PI/2,health:100,armor:50,cash:1500,weapon:0,ammo:45,attackCd:0,inVehicle:null,wanted:0,wantedTimer:0,honor:0,invincible:0});
    missionIndex=0; missionKills=0; missionSpawned=false; finished=false; gameTime=0;
    marketRestart = 0;
    closeConversation();
    climb = null;
    player.lift = 0;
    wildlife = adventure.createWildlife();
    gathered = 0;
    gesture = socialTarget = null;
    socialPanel.hidden = true;
    socialStatus.textContent = '';
    dialogueAudio.pause();
    lastSpoken = null;
    waypoint = null;
    $('travel-target').value = '';
    player.strike = null;
    player.hit = 0;
    camera.yaw=-Math.PI / 2; mouse.x=viewW / 2; walking=false;
    resetEntities(); updateMissionUI(); updateHud();
  }
  function resize() {
    viewW = innerWidth; viewH = innerHeight;
    canvas.width = Math.floor(viewW * DPR); canvas.height = Math.floor(viewH * DPR);
    canvas.style.width = viewW+'px'; canvas.style.height = viewH+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  addEventListener('resize', resize); resize();

  function initAudio() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!audioCtx && Audio) audioCtx = new Audio();
    if (audioCtx?.state === 'suspended') audioCtx.resume().catch(() => {});
  }
  function tone(freq=220, duration=.08, type='triangle', volume=.05) {
    if (!audioCtx || muted) return;
    const o=audioCtx.createOscillator(), g=audioCtx.createGain();
    o.type=type; o.frequency.value=freq; g.gain.setValueAtTime(volume,audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration); o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime+duration);
  }
  function speak(name, line, subtitle = true) {
    lastSpoken = { name, line };
    if (subtitle) {
      const speaker = document.createElement('strong');
      speaker.textContent = name + ': ';
      ui.subtitle.replaceChildren(speaker, line);
      ui.subtitle.classList.add('show');
      subtitleTimer = 5.7;
    }
    const clip = dialogueClips.get(line);
    if (!clip) {
      if (!muted && 'speechSynthesis' in window) {
        speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(line);
        utterance.lang = 'ne-NP';
        utterance.rate = .88;
        utterance.onend = advanceConversation;
        speechSynthesis.speak(utterance);
      }
      return;
    }
    dialogueAudio.pause();
    dialogueAudio.removeAttribute('data-play-failed');
    const url = 'assets/voice/' + clip + '.wav';
    if (dialogueAudio.getAttribute('src') !== url) dialogueAudio.setAttribute('src', url);
    dialogueAudio.currentTime = 0;
    if (!muted) dialogueAudio.play().catch(() => { dialogueAudio.dataset.playFailed = 'true'; });
  }
  dialogueAudio.addEventListener('loadedmetadata', () => {
    if (ui.subtitle.classList.contains('show')) subtitleTimer = Math.max(subtitleTimer, dialogueAudio.duration + .6);
  });
  dialogueAudio.addEventListener('ended', advanceConversation);
  $('sound-toggle').onclick = () => {
    muted = !muted;
    dialogueAudio.muted = muted;
    $('sound-toggle').textContent = muted ? 'आवाज खोल्नुहोस्' : 'आवाज बन्द गर्नुहोस्';
    $('sound-toggle').setAttribute('aria-pressed', String(muted));
    if (!muted) {
      initAudio();
      if (lastSpoken) speak(lastSpoken.name, lastSpoken.line);
    }
  };
  $('repeat-voice').onclick = () => {
    initAudio();
    if (lastSpoken) speak(lastSpoken.name, lastSpoken.line);
  };
  $('dialogue-sample').onclick = () => {
    const preview = $('voice-preview');
    preview.currentTime = 0;
    preview.play().catch(() => {});
  };

  function updateMotor() {
    if (!audioCtx) return;
    const v = running && !paused && !mapOpen && !muted ? player.inVehicle : null;
    if (!engine && !v) return;
    if (!engine) {
      const gain = audioCtx.createGain(), filter = audioCtx.createBiquadFilter();
      const motor = audioCtx.createOscillator(), pulse = audioCtx.createOscillator();
      filter.type = 'lowpass';
      motor.type = 'sawtooth';
      pulse.type = 'triangle';
      gain.gain.value = 0;
      motor.connect(filter);
      pulse.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);
      motor.start();
      pulse.start();
      engine = { gain, filter, motor, pulse };
    }
    const now = audioCtx.currentTime;
    const speed = v ? Math.abs(v.speed) / v.max : 0;
    engine.gain.gain.setTargetAtTime(v ? .024 + speed * .048 : 0, now, .11);
    if (!v) return;
    engine.motor.frequency.setTargetAtTime((v.kind === 'heli' ? 24 : v.kind === 'plane' ? 76 : 42) + speed * 100, now, .16);
    engine.pulse.frequency.setTargetAtTime((v.kind === 'heli' ? 12 : 29) + speed * 28, now, .11);
    engine.filter.frequency.setTargetAtTime(v.kind === 'heli' ? 110 : 162 + speed * 240, now, .14);
  }
  function toast(msg) { ui.toast.textContent=msg; ui.toast.classList.add('show'); toastTimer=2.5; }

  function startGame() {
    $('voice-preview').pause();
    initAudio(); ui.start.classList.remove('visible'); ui.help.classList.remove('visible'); ui.ending.classList.remove('visible');
    $('game-shell').classList.add('playing');
    ui.hud.classList.add('visible'); ui.mission.classList.add('visible'); running=true; paused=false; last=performance.now();
    speak('सहिष्णु', dialogue.intro.text); requestAnimationFrame(loop);
  }
  $('start-btn').onclick=startGame;
  $('how-btn').onclick=()=>{ui.start.classList.remove('visible');ui.help.classList.add('visible');};
  $('help-back').onclick=()=>{ui.help.classList.remove('visible');ui.start.classList.add('visible');};
  $('resume-btn').onclick=togglePause;
  $('restart-btn').onclick=()=>{resetGame();ui.pause.classList.remove('visible');paused=false;last=performance.now();};
  $('ending-restart').onclick=()=>{resetGame();ui.ending.classList.remove('visible');last=performance.now();};
  $('free-roam').onclick=()=>{finished=true;ui.ending.classList.remove('visible');last=performance.now();};
  $('map-close').onclick=toggleMap;

  function togglePause() {
    if(!running || mapOpen || conversation) return; paused=!paused; ui.pause.classList.toggle('visible',paused); if(!paused) last=performance.now();
    updateMotor();
  }
  function toggleMap() {
    if(!running || paused || conversation) return; mapOpen=!mapOpen; ui.map.classList.toggle('visible',mapOpen); if(mapOpen) drawMap(); else last=performance.now();
    updateMotor();
  }
  const targetSelect = $('travel-target');
  for (const [index, site] of destinations.entries()) targetSelect.add(new Option(site.label, String(index)));
  targetSelect.onchange = () => {
    waypoint = targetSelect.value === '' ? null : destinations[Number(targetSelect.value)];
    drawMap();
  };

  addEventListener('keydown', e=>{
    if (!running || e.target instanceof HTMLSelectElement) return;
    if (conversation) {
      if (e.code === 'Escape') closeConversation();
      return;
    }
    if (paused || mapOpen) {
      if (!e.repeat && e.code === 'KeyM') toggleMap();
      if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) {
        if (mapOpen) toggleMap();
        else togglePause();
      }
      return;
    }
    keys[e.code]=true;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if(e.code==='Digit1') setWeapon(0); if(e.code==='Digit2') setWeapon(1); if(e.code==='Digit3') setWeapon(2);
    if(e.code==='KeyE') interact(); if(e.code==='KeyF') toggleVehicle(); if(e.code==='KeyM') toggleMap(); if(e.code==='KeyP'||e.code==='Escape') togglePause();
    if (e.code === 'KeyH') startGesture('handshake');
    if (e.code === 'KeyG') startGesture('hug');
    if (e.code === 'KeyX') punch();
    if (e.code === 'KeyB') toggleClimb();
  });
  addEventListener('keyup',e=>keys[e.code]=false);
  addEventListener('blur', () => {
    for (const key of Object.keys(keys)) delete keys[key];
    mouse.down = false;
    mouse.dragging = null;
    touchLift.up = touchLift.down = false;
  });
  canvas.addEventListener('pointermove', e => {
    if (!running || paused || mapOpen) return;
    if (mouse.dragging?.id === e.pointerId) {
      if (!player.inVehicle) camera.yaw += (e.clientX - mouse.dragging.x) * .008;
      mouse.dragging.x = e.clientX;
      mouse.x = viewW / 2;
    } else if (e.pointerType === 'mouse') {
      mouse.x = e.clientX;
    }
  });
  canvas.addEventListener('pointerdown', e => {
    if (!running || paused || mapOpen) return;
    if (e.button === 2 || e.pointerType === 'touch') {
      mouse.dragging = { id: e.pointerId, x: e.clientX };
      canvas.setPointerCapture(e.pointerId);
    } else if (e.button === 0) {
      mouse.x = e.clientX;
      mouse.down = true;
      if (!player.inVehicle?.kind) attack();
    }
  });
  const releasePointer = e => {
    if (mouse.dragging?.id === e.pointerId) mouse.dragging = null;
    if (e.button === 0 || e.type === 'pointercancel') mouse.down = false;
  };
  addEventListener('pointerup', releasePointer);
  addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('contextmenu',e=>e.preventDefault());

  function setWeapon(i) { player.weapon=i; ui.crosshair.style.display=i===2?'block':'none'; updateHud(); tone(190+i*55,.05); }
  function nearbyVehicle() {
    let closest = null, distance = 86;
    for (const candidate of vehicles) {
      const gap = dist(player, candidate);
      if (gap < distance) { closest = candidate; distance = gap; }
    }
    return closest;
  }

  function toggleVehicle() {
    if (!running || paused || mapOpen || gesture || climb || conversation) return;
    const current = player.inVehicle;
    if (current) {
      if (current.kind && (current.altitude > 1 || Math.abs(current.speed) > 72)) {
        toast('झर्नुअघि जमिनमा ओर्लेर गति घटाउनुहोस्।');
        return;
      }
      current.speed = 0;
      player.inVehicle = null;
      player.x = clamp(current.x - Math.sin(current.a) * 52, 20, WORLD.w - 20);
      player.y = clamp(current.y + Math.cos(current.a) * 52, 20, WORLD.h - 20);
      toast(`${current.type}बाट झर्नुभयो`);
      return;
    }
    const v = nearbyVehicle();
    if (!v) return;
    initAudio();
    player.inVehicle = v;
    player.strike = null;
    player.x = v.x; player.y = v.y;
    camera.yaw = v.a;
    toast(`${v.type} चढ्नुभयो`);
  }

  function attack() {
    if(!running||paused||mapOpen||gesture||climb||conversation||player.attackCd>0||player.inVehicle?.kind) return;
    const w=weapons[player.weapon]; player.attackCd=w.cooldown;
    player.angle = aimAngle();
    if(player.weapon===2){
      if(player.ammo<=0){toast('गोली सकियो!');tone(90,.1);return;}
      player.ammo--; bullets.push({x:player.x+Math.cos(player.angle)*28,y:player.y+Math.sin(player.angle)*28,vx:Math.cos(player.angle)*920,vy:Math.sin(player.angle)*920,life:1,damage:w.damage});
      camera.shake=5; tone(90,.09,'square',.09); spawnParticles(player.x+Math.cos(player.angle)*30,player.y+Math.sin(player.angle)*30,'#ffd36a',5);
    } else {
      player.strike = { duration: .36, left: .36, impact: .23, landed: false, weapon: player.weapon, damage: w.damage, range: w.range };
      tone(player.weapon === 0 ? 180 : 140, .12, 'sawtooth', .035);
    }
    updateHud();
  }
  function canInteractOnFoot() {
    return running && !paused && !mapOpen && !player.inVehicle && !climb && !conversation;
  }

  function nearbyPerson(maxDistance, people = [...npcs, ...enemies]) {
    let target = null, score = Infinity;
    for (const person of people) {
      if (person.dead) continue;
      const distance = dist(player, person);
      if (distance > maxDistance) continue;
      const facing = Math.abs(wrapAngle(angleTo(player, person) - camera.yaw));
      const candidate = distance + (facing > Math.PI / 2 ? 22 : 0);
      if (candidate < score) { target = person; score = candidate; }
    }
    return target;
  }

  function reportSocial(message) {
    socialStatus.textContent = message;
  }

  function startGesture(kind) {
    if (!canInteractOnFoot() || gesture || player.strike) return;
    const person = nearbyPerson(SOCIAL_RANGE);
    if (!person) return;
    const direction = angleTo(player, person);
    const duration = kind === 'hug' ? 1.45 : 1.18;
    person.strike = null;
    person.target = null;
    person.provokedUntil = 0;
    person.calmUntil = gameTime + duration + (person.civilian ? 0 : 3.3);
    person.moving = false;
    person.hit = 0;
    player.hit = 0;
    player.angle = direction;
    person.angle = wrapAngle(direction + Math.PI);
    const side = wrapAngle(camera.yaw - direction) < 0 ? -1 : 1;
    gesture = { kind, person, duration, elapsed: 0, direction, side, amount: 0 };
    reportSocial(kind === 'hug' ? `${person.name} र सहिष्णुले अँगालो हाले।` : `${person.name} र सहिष्णुले हात मिलाए।`);
    tone(kind === 'hug' ? 304 : 380, .2, 'sine', .035);
  }

  function updateGesture(dt) {
    const action = gesture;
    if (!action) return;
    action.elapsed += dt;
    if (action.elapsed >= action.duration || action.person.dead) {
      gesture = null;
      return;
    }
    const phase = action.elapsed / action.duration;
    action.amount = clamp(Math.min(phase / .24, (1 - phase) / .25), 0, 1);
    const nextAngle = action.direction + action.side * .95;
    camera.yaw = wrapAngle(camera.yaw + wrapAngle(nextAngle - camera.yaw) * Math.min(1, dt * 5.5));
  }

  function punch() {
    if (!canInteractOnFoot() || gesture || player.attackCd > 0) return;
    const person = nearbyPerson(SOCIAL_RANGE);
    player.angle = person ? angleTo(player, person) : camera.yaw;
    player.attackCd = .48;
    player.strike = {
      kind: 'fist', target: person, duration: .37, left: .37, impact: .20, landed: false,
      damage: 23, approach: person ? clamp(dist(player, person) - 46, 0, 43) : 0
    };
    tone(139, .08, 'triangle', .025);
  }

  function updateSocialPanel() {
    socialTarget = canInteractOnFoot() && !gesture ? nearbyPerson(SOCIAL_RANGE) : null;
    socialPanel.hidden = !socialTarget;
    $('game-shell').classList.toggle('near-person', !!socialTarget);
    if (!socialTarget) return;
    if (socialName.textContent !== socialTarget.name) socialName.textContent = socialTarget.name;
  }
  function aimAngle() {
    const focal = Math.max(viewH * .89, viewW * .47);
    const offset = player.weapon === 2 ? 42 : 16;
    const follow = player.inVehicle ? 225 : 172;
    return camera.yaw + Math.atan2(mouse.x - viewW / 2, focal) - Math.atan2(offset, follow + 200);
  }
  function wrapAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a;}
  function damageEnemy(enemy, amount, attacker = player) {
    if (enemy.dead) return false;
    const floor = !enemy.civilian && !enemy.market && attacker !== player ? Math.ceil(enemy.maxHealth * .35) : 0;
    const damage = Math.max(0, Math.min(amount, enemy.health - floor));
    if (damage > 0) enemy.health -= damage;
    enemy.hit = .22;
    enemy.hitAngle = angleTo(attacker, enemy);
    spawnParticles(enemy.x, enemy.y, damage ? '#f4ca88' : '#d9d3b3', damage ? 8 : 4);
    if (attacker === player) {
      const wasCalm = enemy.provokedUntil <= gameTime;
      enemy.calmUntil = 0;
      enemy.provokedUntil = gameTime + (enemy.civilian ? 9 : 3);
      if (enemy.civilian && wasCalm) {
        enemy.attackCd = .28;
        reportSocial(`${enemy.name} प्रतिकार गर्न अघि सर्नुभयो।`);
      }
      for (const bystander of npcs) {
        if (bystander === enemy || bystander.dead || dist(bystander, enemy) > 210) continue;
        bystander.target = enemy;
        bystander.provokedUntil = Math.max(bystander.provokedUntil, gameTime + 6);
      }
    }
    if (enemy.health > 0) return damage > 0;
    enemy.dead = true;
    enemy.knockout = 0;
    enemy.strike = null;
    if (enemy.civilian) {
      enemy.recoverAt = gameTime + 5;
      enemy.target = null;
      reportSocial(`${enemy.name} ढल्नुभयो।`);
    } else if (enemy.market) {
      marketRestart = gameTime + 4;
    } else {
      missionKills++;
      player.cash += enemy.boss ? 1000 : 180;
      player.honor += enemy.boss ? 500 : 75;
      toast(enemy.boss ? 'भीमसेन परास्त!' : 'शत्रु परास्त');
    }
    tone(70, .16, 'triangle', .05);
    return true;
  }

  function interact() {
    if (!canInteractOnFoot() || gesture) return;
    const animal = wildlife.find(a => a.down && !a.collected && dist(player,a) < 63);
    if (animal) {
      animal.collected = true;
      gathered++;
      player.cash += 75;
      toast(`${animal.name}को सिकार सङ्कलन भयो`);
      tone(344, .18, 'triangle', .055);
      return;
    }
    const guide = missionGuide();
    const person = guide || nearbyPerson(75);
    if (person) { openConversation(person, !!guide); return; }
    const p=pickups.find(p=>p.active&&dist(player,p)<55);
    if(p){collectPickup(p);return;}
  }
  function missionGuide() {
    const mission = missions[missionIndex];
    if (mission?.type !== 'talk' || dist(player, mission.target) >= 105) return null;
    return npcs.find(n => n.line === dialogue.durga.text && !n.dead && dist(player,n) < 115) || null;
  }

  function openConversation(person, canAdvance) {
    const story = Object.entries(dialogue).find(([, clip]) => clip.text === person.line)?.[0] || 'answerBrief';
    conversation = { name: person.name, next: null };
    const options = [
      ['askNews', story, false], ['askHill', 'answerHill', false], ['askForest', 'answerForest', false]
    ];
    if (canAdvance) options.unshift(['askKnife', 'mission', true]);
    const panel = $('conversation-screen');
    $('conversation-title').textContent = person.name + 'सँग संवाद';
    $('arjun-line').textContent = '';
    $('reply-line').textContent = '';
    ui.subtitle.classList.remove('show');
    const choices = $('conversation-options');
    choices.replaceChildren();
    if (person.singer) {
      const song = document.createElement('button');
      song.type = 'button';
      song.textContent = 'गोर्खाली गीत सुनौँ';
      song.addEventListener('click', () => playFolkSong(person, song));
      choices.append(song);
    }
    for (const [question, answer, isMission] of options) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = dialogue[question].text;
      button.addEventListener('click', () => chooseConversation(question, answer, isMission, button));
      choices.append(button);
    }
    panel.classList.add('visible');
    choices.firstElementChild.focus();
    if (person.singer) playFolkSong(person, choices.firstElementChild);
    for (const key of Object.keys(keys)) delete keys[key];
    mouse.down = false;
  }

  function playFolkSong(person, button) {
    if (!conversation) return;
    for (const option of $('conversation-options').children) option.disabled = true;
    $('reply-line').textContent = person.name + ' · सारङ्गीमा रेशम फिरिरी';
    const player = document.createElement('iframe');
    player.title = 'सारङ्गीमा रेशम फिरिरी';
    player.allow = 'autoplay; encrypted-media; picture-in-picture';
    player.allowFullscreen = true;
    player.src = 'https://www.youtube-nocookie.com/embed/5TFV_5bYXXI?autoplay=1&playsinline=1&rel=0';
    $('song-player').replaceChildren(player);
  }

  function chooseConversation(question, answer, isMission, button) {
    if (!conversation || conversation.next) return;
    const options = $('conversation-options');
    for (const option of options.children) option.disabled = true;
    $('arjun-line').textContent = 'सहिष्णु · ' + dialogue[question].text;
    $('reply-line').textContent = '';
    $('song-player').replaceChildren();
    playConversation('सहिष्णु', question, () => {
      const name = conversation.name;
      $('reply-line').textContent = name + ' · ' + dialogue[answer].text;
      if (isMission && !button.dataset.completed) {
        button.dataset.completed = 'true';
        completeMission();
      }
      playConversation(name, answer, () => {
        for (const option of options.children) option.disabled = false;
      });
    });
  }

  function playConversation(name, clip, next) {
    const line = dialogue[clip].text;
    conversation.next = next;
    speak(name, line, false);
    // Keeps the conversation usable with muted audio or an unavailable recording.
    conversationTimer = setTimeout(advanceConversation, muted ? 1400 : Math.max(4600, line.length * 135));
  }

  function advanceConversation() {
    const next = conversation?.next;
    if (!next) return;
    clearTimeout(conversationTimer);
    conversation.next = null;
    next();
  }

  function closeConversation() {
    if (conversation) dialogueAudio.pause();
    clearTimeout(conversationTimer);
    conversation = null;
    $('song-player').replaceChildren();
    $('conversation-screen').classList.remove('visible');
  }
  $('conversation-close').onclick = closeConversation;

  function nearbyClimb() {
    return [...adventure.hills, ...adventure.trees].filter(spot => dist(player, spot) < (spot.kind === 'tree' ? 74 : 88))
      .sort((a, b) => dist(player, a) - dist(player, b))[0];
  }

  function toggleClimb() {
    if (climb) {
      if (climb.spot.kind === 'hill' && climb.fraction > .99) {
        climb = null;
      } else if (climb.fraction === 0) {
        stopClimb();
      } else {
        climb.lowering = !climb.lowering;
      }
      return;
    }
    if (!canInteractOnFoot() || gesture || player.strike) return;
    const spot = nearbyClimb();
    if (!spot) return;
    climb = { spot, fraction: 0, lowering: false, facing: angleTo(player, spot), step: 0, reached: false };
    updateClimb(0);
  }

  function stopClimb() {
    if (climb?.spot.kind === 'tree') {
      player.x -= Math.cos(climb.facing) * 22;
      player.y -= Math.sin(climb.facing) * 22;
    }
    player.lift = 0;
    climb = null;
  }

  function updateClimb(dt) {
    const action = climb;
    const up = keys.KeyW || keys.ArrowUp || touchLift.up;
    const down = keys.KeyS || keys.ArrowDown || touchLift.down;
    const intent = action.lowering ? -1 : clamp(Number(!!up) - Number(!!down) - mobileMove.y, -1, 1);
    const before = action.fraction;
    action.fraction = clamp(before + intent * dt * (action.spot.kind === 'tree' ? .42 : .22), 0, 1);
    action.step += Math.abs(action.fraction - before) * 34;
    const pos = adventure.climbPoint(action.spot, action.fraction, action.facing);
    Object.assign(player, { x: pos.x, y: pos.y, angle: pos.angle, lift: pos.lift });
    const cameraAngle = action.spot.kind === 'tree' ? pos.angle + .57 : pos.angle;
    camera.yaw = wrapAngle(camera.yaw + wrapAngle(cameraAngle - camera.yaw) * Math.min(1, dt * 3.4));
    walking = action.spot.kind === 'hill' && before !== action.fraction;
    if (action.fraction === 1 && !action.reached) {
      action.reached = true;
      toast(action.spot.kind === 'tree' ? 'सहिष्णु हाँगामा पुग्यो।' : 'सहिष्णु चुचुरोमा पुग्यो।');
    }
    if (action.fraction === 0 && intent < 0) stopClimb();
  }

  function updateAdventureHud() {
    const control = $('climb-control'), info = $('climb-status');
    const spot = climb?.spot || (canInteractOnFoot() && nearbyClimb());
    control.hidden = !spot;
    info.hidden = !climb && !gathered;
    $('game-shell').classList.toggle('climbing-controls', !!climb);
    if (climb) {
      control.textContent = climb.spot.kind === 'hill' && climb.fraction === 1 ? 'चुचुरोमा उभिनुहोस् · B' : climb.lowering ? 'ओर्लिन रोक्नुहोस् · B' : 'ओर्लिनुहोस् · B';
      info.textContent = `${climb.spot.label} · ${ne(climb.fraction * 100)}% · W / S`;
    } else {
      if (spot) control.textContent = `${spot.kind === 'hill' ? 'पहाड' : 'रुख'} चढ्नुहोस् · B`;
      if (gathered) info.textContent = `सङ्कलित सिकार · ${ne(gathered)}`;
    }
  }
  $('climb-control').onclick = toggleClimb;
  function collectPickup(p){p.active=false;if(p.type==='ammo'){player.ammo+=18;toast('+१८ गोली');}else{player.cash+=350;toast('+ रु. ३५०');}tone(540,.12);updateHud();}

  function makeFighter({ x, y, side, name, market = false, boss = false, mission = -1, civilian = false, r = boss ? 26 : 17 }) {
    const maxHealth = boss ? 320 : civilian ? 86 : market ? 72 : 75;
    return {
      x, y, side, name, market, boss, mission, civilian, r, health: maxHealth, maxHealth,
      speed: boss ? 125 : civilian ? 79 : market ? 72 : 105, attackCd: side ? .82 : .32,
      angle: side ? Math.PI : 0, moving: false, dead: false, knockout: 0,
      hit: 0, provokedUntil: 0, calmUntil: 0, recoverAt: 0, strike: null, target: null
    };
  }

  function spawnMissionEnemies() {
    const m=missions[missionIndex]; if(!m||missionSpawned||!['fight','boss'].includes(m.type))return;
    missionSpawned=true; missionKills=0;
    const count=m.total;
    for(let i=0;i<count;i++){
      const a = i / count * Math.PI * 2;
      const radius = 100 + i * 12;
      enemies.push(makeFighter({
        x: m.target.x + Math.cos(a) * radius,
        y: m.target.y + Math.sin(a) * radius,
        side: i % 2,
        mission: missionIndex,
        boss: m.type === 'boss',
        name: m.type === 'boss' ? 'भीमसेन' : i % 2 ? 'रातो दल' : 'कालो दल'
      }));
    }
    speak(m.type==='boss'?'भीमसेन':'तस्कर', dialogue.rival.text);
  }
  function completeMission() {
    const old=missions[missionIndex]; player.cash+=600;player.honor+=200;toast(`मिसन पूरा: ${old.title}`);tone(660,.25);setTimeout(()=>tone(880,.3),140);
    missionIndex++;missionKills=0;missionSpawned=false;
    if(missionIndex>=missions.length){missionIndex=missions.length;finished=true;setTimeout(()=>{ui.ending.classList.add('visible');$('final-score').textContent=`सम्मान: ${ne(player.honor)} · कमाइ: ${money(player.cash)}`;speak('सहिष्णु', dialogue.ending.text);},1200);}
    updateMissionUI();
  }

  function updateMissionUI(){
    const m=missions[missionIndex];
    if(!m){ui.missionTitle.textContent='स्वतन्त्र यात्रा';ui.missionText.textContent='नेपालका पहाडी बाटाहरू खुला छन्।';ui.missionProgress.style.width='100%';return;}
    ui.missionTitle.textContent=m.title;ui.missionText.textContent=m.text;ui.missionProgress.style.width=(m.total?clamp(missionKills/m.total*100,0,100):0)+'%';
  }
  function currentPlace(){let best=places[0],bd=Infinity;places.forEach(p=>{const d=Math.hypot(player.x-p.x,player.y-p.y);if(d<bd){bd=d;best=p;}});return best;}
  function updateHud(){
    ui.healthBar.style.width=clamp(player.health,0,100)+'%';ui.healthText.textContent=ne(player.health);ui.armorBar.style.width=clamp(player.armor*2,0,100)+'%';ui.armorText.textContent=ne(player.armor);
    const w=weapons[player.weapon];ui.weaponName.textContent=w.name;ui.weaponIcon.textContent=w.icon;ui.ammo.textContent=player.weapon===2?`${ne(player.ammo)} गोली`:w.label;ui.cash.textContent=money(player.cash);
    ui.wanted.textContent='★ '.repeat(player.wanted)+'☆ '.repeat(5-player.wanted);ui.place.textContent=currentPlace().name;
  }

  function update(dt){
    gameTime+=dt;player.attackCd=Math.max(0,player.attackCd-dt);player.invincible=Math.max(0,player.invincible-dt);
    if(subtitleTimer>0){subtitleTimer-=dt;if(subtitleTimer<=0)ui.subtitle.classList.remove('show');}
    if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove('show');}
    if (climb) updateClimb(dt);
    else if (player.inVehicle) updateVehicle(player.inVehicle, dt);
    else updatePlayer(dt);
    if((keys.Space||mouse.down)&&player.attackCd<=0) attack();
    player.hit = Math.max(0, player.hit - dt);
    updateGesture(dt);
    if (player.strike && tickStrike(player, dt)) resolvePlayerStrike();
    updateBullets(dt);updateEnemies(dt);updateNPCs(dt);updateParticles(dt);updatePickups();updateMission();
    adventure.updateWildlife(wildlife, player, gameTime, dt);
    updatePrompt();
    updateSocialPanel();
    updateAdventureHud();
    camera.shake=Math.max(0,camera.shake-dt*22);
    ui.crosshair.style.left=mouse.x+'px';
    ui.crosshair.style.top=viewH*.52+'px';
    ui.crosshair.style.display = player.weapon === 2 && !player.inVehicle?.kind && !climb ? 'block' : 'none';
    updateHud();
    updateTravelHud();
    updateMotor();
  }
  function updatePlayer(dt){
    if (gesture) {
      walking = false;
      return;
    }
    const strike = player.strike;
    if (strike?.kind === 'fist' && !strike.landed) {
      const stride = Math.min(strike.approach, dt * 258);
      strike.approach -= stride;
      const x = clamp(player.x + Math.cos(player.angle) * stride, 22, WORLD.w - 22);
      const y = clamp(player.y + Math.sin(player.angle) * stride, 22, WORLD.h - 22);
      if (!hitsHouse(x, player.y, 13)) player.x = x;
      if (!hitsHouse(player.x, y, 13)) player.y = y;
      walking = false;
      return;
    }
    const turn = Number(!!(keys.KeyR || keys.ArrowRight)) - Number(!!(keys.KeyQ || keys.ArrowLeft));
    camera.yaw = wrapAngle(camera.yaw + turn * dt * 1.76);
    const right = Number(!!keys.KeyD) - Number(!!keys.KeyA) + mobileMove.x;
    const forward = Number(!!(keys.KeyW || keys.ArrowUp)) - Number(!!(keys.KeyS || keys.ArrowDown)) - mobileMove.y;
    const c = Math.cos(camera.yaw), s = Math.sin(camera.yaw);
    const dx = c * forward - s * right, dy = s * forward + c * right;
    const length = Math.hypot(dx, dy);
    walking = length > .08;
    if (player.attackCd <= 0) player.angle = walking ? Math.atan2(dy, dx) : camera.yaw;
    const speed = player.speed * (keys.ShiftLeft ? 1.35 : 1) * dt / Math.max(1, length);
    const x = clamp(player.x + dx * speed, 22, WORLD.w - 22);
    const y = clamp(player.y + dy * speed, 22, WORLD.h - 22);
    if (!hitsHouse(x, player.y, 13)) player.x = x;
    if (!hitsHouse(player.x, y, 13)) player.y = y;
  }
  function updateVehicle(v,dt){
    const throttle=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-mobileMove.y;
    const steer=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+mobileMove.x;
    if (v.kind) {
      const lift = Number(!!keys.Space || touchLift.up) - Number(!!keys.KeyC || touchLift.down);
      travel.advanceAir(v, { forward: clamp(throttle, -1, 1), turn: clamp(steer, -1, 1), lift }, WORLD, dt);
      player.x = v.x; player.y = v.y; player.angle = v.a;
      camera.yaw = wrapAngle(camera.yaw + wrapAngle(v.a - camera.yaw) * Math.min(1, dt * 5));
      return;
    }
    v.speed+=throttle*560*dt;v.speed*=Math.pow(.36,dt);v.speed=clamp(v.speed,-v.max*.38,v.max);v.a+=steer*2.15*dt*clamp(Math.abs(v.speed)/90,.25,1)*(v.speed>=0?1:-1);
    const nextX=clamp(v.x+Math.cos(v.a)*v.speed*dt,30,WORLD.w-30), nextY=clamp(v.y+Math.sin(v.a)*v.speed*dt,30,WORLD.h-30);
    if (hitsHouse(nextX, nextY, 37)) {
      const impact = Math.abs(v.speed);
      v.speed *= -.16;
      camera.shake = Math.min(12, 4 + impact * .025);
      if (!v.lastHouseImpact || gameTime - v.lastHouseImpact > 1.4) {
        toast('गाडी घरको भित्तामा ठोक्कियो');
        v.lastHouseImpact = gameTime;
      }
      tone(82, .14, 'triangle', .07);
    } else {
      v.x=nextX;v.y=nextY;
    }
    player.x=v.x;player.y=v.y;player.angle=v.a;
    camera.yaw = wrapAngle(camera.yaw + wrapAngle(v.a - camera.yaw) * Math.min(1, dt * 6));
    enemies.forEach(en=>{if(!en.dead&&dist(v,en)<40&&Math.abs(v.speed)>130){damageEnemy(en,Math.abs(v.speed)*.17);v.speed*=.6;camera.shake=7;}});
  }
  function updateTravelHud() {
    const v = player.inVehicle;
    const hud = $('vehicle-status');
    hud.hidden = !v;
    $('game-shell').classList.toggle('flying-controls', !!v?.kind);
    if (v) {
      const label = v.kind
        ? `${v.type} · ${ne(Math.abs(v.speed) / v.max * (v.kind === 'plane' ? 270 : 190))} किमि/घ · ${ne(v.altitude * .33)} मि.`
        : `${v.type} · ${ne(Math.abs(v.speed) / v.max * 108)} किमि/घ`;
      $('vehicle-readout').textContent = label;
      $('vehicle-tip').textContent = v.kind ? (v.kind === 'plane' && v.altitude < 2
        ? 'पहिले W ले गति बढाउनुहोस्, त्यसपछि Space ले उडाउनुहोस्।'
        : 'Space ले माथि · C ले तल · A / D ले मोड्नुहोस्') : 'W / S गति · A / D मोड्ने · F झर्ने';
    }
    const navigation = $('travel-direction');
    navigation.hidden = !waypoint;
    if (!waypoint) return;
    const angle = wrapAngle(angleTo(player, waypoint) - camera.yaw);
    const side = Math.abs(angle) > 2.2 ? 'पछाडि' : angle < -.28 ? 'बायाँ' : angle > .28 ? 'दायाँ' : 'अगाडि';
    navigation.textContent = dist(player, waypoint) < 32 ? `${waypoint.label} पुग्नुभयो।` : `${waypoint.label} · ${side} · ${ne(dist(player, waypoint) * .33)} मि.`;
  }
  function updateBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i], oldX = b.x, oldY = b.y;
      b.x += b.vx * dt;b.y += b.vy * dt;b.life -= dt;
      const dx = b.x-oldX, dy = b.y-oldY, length = dx*dx+dy*dy;
      let hit = null, first = Infinity;
      for (const actor of [...enemies, ...wildlife]) {
        if (actor.dead || actor.down) continue;
        const along = length > 0 ? clamp(((actor.x-oldX)*dx+(actor.y-oldY)*dy)/length,0,1) : 0;
        if (along < first && Math.hypot(oldX+dx*along-actor.x,oldY+dy*along-actor.y) < actor.r+5) {
          hit = actor;
          first = along;
        }
      }
      if (hit?.kind) damageAnimal(hit,b.damage);
      else if (hit) damageEnemy(hit,b.damage);
      if (hit || b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD.w || b.y > WORLD.h) bullets.splice(i,1);
    }
  }

  function damageAnimal(animal, damage) {
    if (animal.down) return false;
    animal.health -= damage;
    animal.hit = .24;
    animal.alerted = true;
    spawnParticles(animal.x, animal.y, '#d2bb7b', 6);
    if (animal.health <= 0) {
      animal.down = true;
      animal.moving = false;
      animal.respawnAt = gameTime + 45;
      toast(`${animal.name} ढल्यो · E ले सिकार सङ्कलन गर्नुहोस्`);
    }
    return true;
  }
  function tickStrike(fighter, dt) {
    const strike = fighter.strike;
    strike.left -= dt;
    if (!strike.landed && strike.left <= strike.impact) {
      strike.landed = true;
      return true;
    }
    if (strike.left <= 0) fighter.strike = null;
    return false;
  }

  function resolvePlayerStrike() {
    const { damage, range, kind, target } = player.strike;
    let landed = false;
    if (kind === 'fist') {
      if (target && dist(player, target) <= FIST_RANGE) landed = damageEnemy(target, damage);
    } else {
      for (const enemy of enemies) {
        if (enemy.dead || dist(player, enemy) >= range + enemy.r) continue;
        const bearing = Math.abs(wrapAngle(angleTo(player, enemy) - player.angle));
        if (bearing < 1) landed = damageEnemy(enemy, damage) || landed;
      }
      for (const person of npcs) {
        if (person.dead || dist(player, person) >= range + person.r) continue;
        if (Math.abs(wrapAngle(angleTo(player, person) - player.angle)) < 1) landed = damageEnemy(person, damage) || landed;
      }
      for (const animal of wildlife) {
        if (!animal.down && dist(player,animal) < range+animal.r && Math.abs(wrapAngle(angleTo(player,animal)-player.angle)) < 1) {
          landed = damageAnimal(animal, damage) || landed;
        }
      }
    }
    if (landed) {
      camera.shake = 5;
      tone(112, .10, 'triangle', .065);
    }
  }

  function chooseOpponent(fighter) {
    const distance = dist(fighter, player);
    if (fighter.civilian) {
      if (fighter.target && !fighter.target.dead && dist(fighter, fighter.target) < 245) return fighter.target;
      return !player.inVehicle && fighter.provokedUntil > gameTime && distance < 245 ? player : null;
    }
    if ((!fighter.market && distance < 92) || (distance < 240 && fighter.provokedUntil > gameTime)) return player;
    let opponent = null;
    let closest = 235;
    for (const candidate of enemies) {
      if (candidate.dead || candidate.calmUntil > gameTime || candidate.side === fighter.side ||
        candidate.market !== fighter.market || candidate.mission !== fighter.mission) continue;
      const gap = dist(fighter, candidate);
      if (gap < closest) {
        opponent = candidate;
        closest = gap;
      }
    }
    return opponent || (!fighter.market && distance < 650 ? player : null);
  }

  function updateEnemies(dt) {
    if (marketRestart && gameTime >= marketRestart) {
      for (const position of marketRing) {
        const fighter = enemies.find(enemy => enemy.market && enemy.side === position.side);
        Object.assign(fighter, makeFighter({ ...position, market: true }));
      }
      marketRestart = 0;
    }
    for (const fighter of enemies) updateFighter(fighter, dt);
  }

  function updateFighter(fighter, dt) {
    fighter.moving = false;
    if (fighter.dead) {
      fighter.knockout += dt;
      if (!fighter.civilian || gameTime < fighter.recoverAt) return true;
      fighter.dead = false;
      fighter.health = fighter.maxHealth;
      fighter.hit = 0;
      fighter.calmUntil = gameTime + 1.5;
      fighter.provokedUntil = 0;
    }
    fighter.hit = Math.max(0, fighter.hit - dt);
    fighter.attackCd = Math.max(0, fighter.attackCd - dt);
    if (fighter.calmUntil > gameTime || fighter === gesture?.person) return true;
    if (fighter.strike) {
      if (tickStrike(fighter, dt)) {
        const { target, damage, range } = fighter.strike;
        if (!target.dead && dist(fighter, target) <= range + 9) {
          if (target === player) hurtPlayer(damage, fighter);
          else damageEnemy(target, damage, fighter);
        }
      }
      return true;
    }
    if (dist(fighter, player) > (fighter.market ? 420 : 680) || fighter.hit > .14) return true;
    const target = chooseOpponent(fighter);
    fighter.target = target;
    if (!target) return false;
    const gap = dist(fighter, target);
    const range = fighter.r + target.r + 10;
    fighter.angle = angleTo(fighter, target);
    if (gap > range + .25) {
      const step = Math.min(gap - range, fighter.speed * dt);
      fighter.x += Math.cos(fighter.angle) * step;
      fighter.y += Math.sin(fighter.angle) * step;
      fighter.moving = true;
    } else if (fighter.attackCd === 0) {
      fighter.attackCd = (fighter.boss ? .72 : .97) + fighter.side * .16;
      fighter.strike = { target, damage: fighter.boss ? 18 : fighter.market ? 14 : 11, range, duration: .48, left: .48, impact: .26, landed: false };
    }
    return true;
  }

  function hurtPlayer(damage, attacker) {
    if (player.invincible > 0 || player.inVehicle?.altitude > 10 || player.lift > 24) return;
    gesture = null;
    player.invincible = .22;
    player.hit = .22;
    player.hitAngle = angleTo(attacker, player);
    const absorb = Math.min(player.armor, damage * .7);
    player.armor -= absorb;
    player.health -= damage - absorb;
    camera.shake = 8;
    spawnParticles(player.x, player.y, '#e5c58c', 6);
    tone(65, .13, 'triangle', .07);
    if (player.health <= 0) respawnPlayer();
  }
  function respawnPlayer(){climb=null;player.lift=0;player.health=100;player.armor=25;player.hit=0;player.strike=null;player.cash=Math.max(0,player.cash-500);player.x=520;player.y=1510;if(player.inVehicle)player.inVehicle=null;toast('तपाईंलाई गोरखा अस्पताल ल्याइयो (-रु. ५००)');}
  function updateNPCs(dt) {
    for (const npc of npcs) {
      if (updateFighter(npc, dt) || npc.stationary) continue;
      npc.step -= dt;
      if (npc.step <= 0) {
        npc.step = rand(1.8, 4.2);
        npc.walk += rand(-1.6, 1.6);
      }
      npc.angle = npc.walk;
      npc.x = clamp(npc.x + Math.cos(npc.walk) * 9 * dt, 30, WORLD.w - 30);
      npc.y = clamp(npc.y + Math.sin(npc.walk) * 9 * dt, 30, WORLD.h - 30);
      npc.moving = true;
    }
  }
  function updateParticles(dt){for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.94;p.vy*=.94;p.life-=dt;if(p.life<=0)particles.splice(i,1);}}
  function updatePickups(){pickups.forEach(p=>{if(p.active&&dist(player,p)<30)collectPickup(p);});}
  function updateMission(){
    const m=missions[missionIndex];if(!m)return;const d=Math.hypot(player.x-m.target.x,player.y-m.target.y);
    if(['fight','boss'].includes(m.type)&&d<m.radius+180)spawnMissionEnemies();
    if(m.type==='fight'&&missionSpawned&&missionKills>=m.total)completeMission();
    if(m.type==='boss'&&missionSpawned&&missionKills>=1)completeMission();
    if(m.type==='drive'&&d<m.radius&&player.inVehicle&&!player.inVehicle.kind)completeMission();
    if(m.total)ui.missionProgress.style.width=clamp(missionKills/m.total*100,0,100)+'%';
  }
  function updatePrompt(){
    if (climb) {
      ui.prompt.textContent = climb.fraction === 1 ? 'माथि पुग्नुभयो' : 'W माथि · S तल';
      ui.prompt.classList.add('show');
      return;
    }
    if (gesture) {
      ui.prompt.textContent = gesture.kind === 'hug' ? 'अँगालो' : 'हात मिलाउँदै';
      ui.prompt.classList.add('show');
      return;
    }
    let text = '';
    const animal = wildlife.find(a => a.down && !a.collected && dist(player,a) < 63);
    if (animal) text = `E · ${animal.name}को सिकार सङ्कलन`;
    const person = missionGuide() || nearbyPerson(75);
    if (!text && person) text = `E · ${person.name}सँग कुरा गर्नुहोस्`;
    if(!text){const v=nearbyVehicle();if(v&&!player.inVehicle)text=`F — ${v.type} चढ्नुहोस्`;}
    if (player.inVehicle) {
      const v = player.inVehicle;
      text = v.altitude > 2 ? '' : v.kind && Math.abs(v.speed) > 72
        ? 'S — झर्नुअघि गति घटाउनुहोस्' : `F — ${v.type}बाट झर्नुहोस्`;
    }
    ui.prompt.textContent=text;ui.prompt.classList.toggle('show',!!text);
  }
  function spawnParticles(x,y,color,n){for(let i=0;i<n;i++)particles.push({x,y,vx:rand(-110,110),vy:rand(-110,110),life:rand(.25,.65),color,size:rand(2,6)});}

  function draw(){
    const target = missions[missionIndex]?.target;
    scene.draw({
      player, yaw:camera.yaw, w:viewW, h:viewH, time:gameTime, shake:camera.shake,
      target, waypoint, walking, gesture, socialTarget, climb, wildlife,
      aiming: player.weapon === 2 && !player.inVehicle && !gesture && !climb,
      vehicles, npcs, enemies, bullets, pickups, particles
    });
    const distance = $('mission-distance');
    if (!target) {
      distance.textContent = '';
      return;
    }
    const bearing = wrapAngle(angleTo(player, target) - camera.yaw);
    const way = Math.abs(bearing) > 2.2 ? 'पछाडि' : bearing < -.28 ? 'बायाँ' : bearing > .28 ? 'दायाँ' : 'अगाडि';
    const label = `${way} · ${ne(dist(player, target) * .33)} मि.`;
    if (distance.textContent !== label) distance.textContent = label;
  }

  function drawMap(){
    const w=mapCanvas.width,h=mapCanvas.height,s=Math.min(w/WORLD.w,h/WORLD.h),ox=(w-WORLD.w*s)/2,oy=(h-WORLD.h*s)/2;mapCtx.fillStyle='#14241a';mapCtx.fillRect(0,0,w,h);mapCtx.save();mapCtx.translate(ox,oy);mapCtx.scale(s,s);
    mapCtx.fillStyle='#496b45';mapCtx.fillRect(0,0,WORLD.w,WORLD.h);mapCtx.strokeStyle='#2f6786';mapCtx.lineWidth=80;mapCtx.beginPath();mapCtx.moveTo(1600,0);mapCtx.bezierCurveTo(1480,700,1780,1300,1740,2400);mapCtx.stroke();
    for (const road of roads) {
      mapCtx.strokeStyle = road.surface === 'highway' ? '#e8d8a7' : road.surface === 'runway' ? '#bed9ea' : '#ad976d';
      mapCtx.lineWidth = road.surface === 'highway' ? 31 : 22;
      pathLineMap(road.points); mapCtx.stroke();
    }
    for (const air of travel.destinations.filter(d => d.type === 'plane' || d.type === 'heli')) {
      mapCtx.fillStyle = '#b8e1f2';
      mapCtx.fillRect(air.x - 27, air.y - 27, 54, 54);
      mapCtx.fillStyle = '#1b3e54';
      mapCtx.font = 'bold 39px system-ui';
      mapCtx.fillText(air.type === 'plane' ? '✈' : 'H', air.x - 18, air.y + 13);
    }
    for (const spot of adventure.destinations) {
      mapCtx.fillStyle = '#c7e3a4';
      mapCtx.beginPath();
      mapCtx.moveTo(spot.x-23,spot.y+19);mapCtx.lineTo(spot.x,spot.y-23);mapCtx.lineTo(spot.x+23,spot.y+19);
      mapCtx.closePath();mapCtx.fill();
    }
    places.forEach(p=>{mapCtx.fillStyle='#f1d17b';mapCtx.beginPath();mapCtx.arc(p.x,p.y,23,0,Math.PI*2);mapCtx.fill();mapCtx.fillStyle='#fff';mapCtx.font='700 54px sans-serif';mapCtx.fillText(p.name,p.x+35,p.y+17);});
    const m=missions[missionIndex];if(m){mapCtx.fillStyle='#ffd23f';mapCtx.beginPath();mapCtx.arc(m.target.x,m.target.y,44,0,Math.PI*2);mapCtx.fill();mapCtx.strokeStyle='#7d3a15';mapCtx.lineWidth=10;mapCtx.stroke();}
    if (waypoint) {
      mapCtx.strokeStyle = '#8fecf6'; mapCtx.lineWidth = 14;
      mapCtx.beginPath(); mapCtx.arc(waypoint.x, waypoint.y, 51, 0, Math.PI * 2); mapCtx.stroke();
    }
    mapCtx.fillStyle='#d51f37';mapCtx.beginPath();mapCtx.arc(player.x,player.y,38,0,Math.PI*2);mapCtx.fill();mapCtx.strokeStyle='white';mapCtx.lineWidth=9;mapCtx.stroke();mapCtx.restore();
  }
  function pathLineMap(path){mapCtx.beginPath();path.forEach((p,i)=>i?mapCtx.lineTo(p[0],p[1]):mapCtx.moveTo(p[0],p[1]));}

  function loop(t){
    if(!running)return;const dt=Math.min(.033,(t-last)/1000||0);last=t;
    if(!paused&&!mapOpen&&!conversation){update(dt);draw();}
    requestAnimationFrame(loop);
  }

  const mobileMove={x:0,y:0};
  const stick=$('stick-zone'),knob=$('stick-knob');let stickTouch=null;
  function setStick(e){const r=stick.getBoundingClientRect(),touch=[...e.touches].find(t=>t.identifier===stickTouch)||e.touches[0];if(!touch)return;let x=touch.clientX-(r.left+r.width/2),y=touch.clientY-(r.top+r.height/2);const m=Math.hypot(x,y),max=r.width*.34;if(m>max){x=x/m*max;y=y/m*max;}mobileMove.x=x/max;mobileMove.y=y/max;knob.style.transform=`translate(${x}px,${y}px)`;}
  stick.addEventListener('touchstart',e=>{stickTouch=e.changedTouches[0].identifier;setStick(e);e.preventDefault();},{passive:false});
  stick.addEventListener('touchmove',e=>{setStick(e);e.preventDefault();},{passive:false});
  stick.addEventListener('touchend',e=>{if([...e.changedTouches].some(t=>t.identifier===stickTouch)){mobileMove.x=mobileMove.y=0;knob.style.transform='';stickTouch=null;}},{passive:true});
  document.querySelectorAll('.action-buttons button').forEach(button => {
    button.addEventListener('click', () => {
      const action = button.dataset.action;
      if (action === 'attack') attack();
      if (action === 'interact') interact();
      if (action === 'vehicle') toggleVehicle();
      if (action === 'weapon') setWeapon((player.weapon + 1) % 3);
      if (action === 'map') toggleMap();
      if (action === 'pause') togglePause();
    });
  });
  for (const button of socialPanel.querySelectorAll('[data-social]')) {
    button.addEventListener('click', () => {
      const action = button.dataset.social;
      if (action === 'punch') punch();
      else startGesture(action);
    });
  }
  for (const button of document.querySelectorAll('[data-lift]')) {
    const direction = button.dataset.lift;
    button.addEventListener('pointerdown', e => {
      button.setPointerCapture(e.pointerId);
      touchLift[direction] = true;
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(event, () => { touchLift[direction] = false; });
    }
  }

  resetGame();
})();

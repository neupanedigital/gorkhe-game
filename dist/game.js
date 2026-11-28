(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const mapCanvas = document.getElementById('map-canvas');
  const mapCtx = mapCanvas.getContext('2d');
  const $ = id => document.getElementById(id);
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
    wantedTimer: 0, honor: 0, invincible: 0, hit: 0, strike: null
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

  const roads = [
    [[120,1570],[520,1510],[800,1210],[1110,820],[1450,1010],[1780,720],[2070,1450],[2470,560],[3010,890],[3190,1120],[3380,1820]],
    [[420,2050],[520,1510],[1310,1880],[2070,1450],[2740,1920],[3380,1820]],
    [[650,410],[800,1210],[1870,720],[2470,560]],
    [[2070,1450],[1870,720],[1450,1010]]
  ];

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
    ['माया आमा','बाटो लामो छ बाबु, तर हिम्मत नहार।'],
    ['चिया साहु','एक कप चिया खाएर जानुस्, गोर्खेको जाँगर बढ्छ।'],
    ['लाहुरे दाइ','खुकुरी रिसले होइन, न्यायका लागि चलाउनू।'],
    ['सानी','हाम्रो गाउँको नाम नक्साभरि चिनाउनु है!'],
    ['ट्याक्सी गुरु','त्रिशूलीको बाटो घुमाउरो छ, बिस्तारै चलाउनुस्।'],
    ['बाजे','इतिहास जोगाउने मान्छे नै साँचो गोर्खे हो।'],
    ['दिदी','नुवाकोट दरबारमाथि आजकल शंकास्पद मान्छे देखिन्छन्।'],
    ['किसान','हाम्रो माटोको गन्ध संसारमै बेग्लै छ।']
  ];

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
      { x: 474, y: 1432, r: 14, name: 'चिया साहु', line: npcLines[1][1], model: 2, walk: .9, stationary: true },
      { x: 650, y: 459, r: 14, name: 'दुर्गा दाइ', line: 'दरबारको खुकुरी हरायो, अर्जुन।', model: 2, walk: Math.PI / 2, stationary: true }
    );
    vehicles.push(
      {x:610,y:1550,a:0,color:'#a22931',type:'जीप',speed:0,max:440,w:58,h:32},
      {x:990,y:910,a:-.5,color:'#315b76',type:'मोटरसाइकल',speed:0,max:520,w:45,h:20},
      {x:1980,y:1500,a:.2,color:'#d2a033',type:'ट्याक्सी',speed:0,max:400,w:56,h:30},
      {x:2700,y:1850,a:1.2,color:'#2f6b49',type:'जीप',speed:0,max:440,w:58,h:32}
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
  }
  function tone(freq=220, duration=.08, type='triangle', volume=.05) {
    if (!audioCtx) return;
    const o=audioCtx.createOscillator(), g=audioCtx.createGain();
    o.type=type; o.frequency.value=freq; g.gain.setValueAtTime(volume,audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+duration); o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime+duration);
  }
  function speak(name, line) {
    ui.subtitle.innerHTML = `<strong>${name}:</strong> ${line}`;
    ui.subtitle.classList.add('show'); subtitleTimer=4.5;
    if ('speechSynthesis' in window) {
      speechSynthesis.cancel(); const utter=new SpeechSynthesisUtterance(line); utter.lang='ne-NP'; utter.rate=.92; utter.pitch=1; speechSynthesis.speak(utter);
    }
  }
  function toast(msg) { ui.toast.textContent=msg; ui.toast.classList.add('show'); toastTimer=2.5; }

  function startGame() {
    initAudio(); ui.start.classList.remove('visible'); ui.help.classList.remove('visible'); ui.ending.classList.remove('visible');
    $('game-shell').classList.add('playing');
    ui.hud.classList.add('visible'); ui.mission.classList.add('visible'); running=true; paused=false; last=performance.now();
    speak('अर्जुन','गोरखाको माटो छोएर कसम—हराएको खुकुरी फिर्ता ल्याएरै छाड्छु।'); requestAnimationFrame(loop);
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
    if(!running || mapOpen) return; paused=!paused; ui.pause.classList.toggle('visible',paused); if(!paused) last=performance.now();
  }
  function toggleMap() {
    if(!running || paused) return; mapOpen=!mapOpen; ui.map.classList.toggle('visible',mapOpen); if(mapOpen) drawMap(); else last=performance.now();
  }

  addEventListener('keydown', e=>{
    keys[e.code]=true;
    if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    if(e.code==='Digit1') setWeapon(0); if(e.code==='Digit2') setWeapon(1); if(e.code==='Digit3') setWeapon(2);
    if(e.code==='KeyE') interact(); if(e.code==='KeyF') toggleVehicle(); if(e.code==='KeyM') toggleMap(); if(e.code==='KeyP'||e.code==='Escape') togglePause();
  });
  addEventListener('keyup',e=>keys[e.code]=false);
  addEventListener('blur', () => {
    for (const key of Object.keys(keys)) delete keys[key];
    mouse.down = false;
    mouse.dragging = null;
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
      attack();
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
  function toggleVehicle() {
    if(!running||paused||mapOpen) return;
    if(player.inVehicle){ const v=player.inVehicle; player.inVehicle=null; player.x=clamp(v.x+Math.cos(v.a+Math.PI/2)*48,20,WORLD.w-20); player.y=clamp(v.y+Math.sin(v.a+Math.PI/2)*48,20,WORLD.h-20); toast('गाडीबाट झर्नुभयो'); return; }
    const v=vehicles.find(v=>dist(player,v)<85); if(v){player.inVehicle=v;player.x=v.x;player.y=v.y;toast(`${v.type} चलाउनुभयो`);tone(100,.16,'sawtooth');}
  }

  function attack() {
    if(!running||paused||mapOpen||player.attackCd>0) return;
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
  function aimAngle() {
    const focal = Math.max(viewH * .89, viewW * .47);
    const offset = player.weapon === 2 ? 42 : 16;
    const follow = player.inVehicle ? 225 : 172;
    return camera.yaw + Math.atan2(mouse.x - viewW / 2, focal) - Math.atan2(offset, follow + 200);
  }
  function wrapAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a;}
  function damageEnemy(enemy, amount, attacker = player) {
    if (enemy.dead) return false;
    const floor = !enemy.market && attacker !== player ? Math.ceil(enemy.maxHealth * .35) : 0;
    const damage = Math.max(0, Math.min(amount, enemy.health - floor));
    if (damage > 0) enemy.health -= damage;
    enemy.hit = .22;
    enemy.hitAngle = angleTo(attacker, enemy);
    spawnParticles(enemy.x, enemy.y, damage ? '#f4ca88' : '#d9d3b3', damage ? 8 : 4);
    if (attacker === player) enemy.provokedUntil = gameTime + 3;
    if (enemy.health > 0) return damage > 0;
    enemy.dead = true;
    enemy.knockout = 0;
    enemy.strike = null;
    if (enemy.market) {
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
    if(!running||paused||mapOpen) return;
    const mission=missions[missionIndex];
    if(mission&&mission.type==='talk'&&Math.hypot(player.x-mission.target.x,player.y-mission.target.y)<95){
      speak('दुर्गा दाइ','अर्जुन, ऐतिहासिक खुकुरी तुवेतिर लगिएको छ। पहिले मनकामनाको बाटो सुरक्षित गर।'); completeMission(); return;
    }
    const n=npcs.reduce((best,n)=>dist(player,n)<dist(player,best)?n:best,{x:1e9,y:1e9});
    if(dist(player,n)<75){speak(n.name,n.line);return;}
    const p=pickups.find(p=>p.active&&dist(player,p)<55);
    if(p){collectPickup(p);return;}
  }
  function collectPickup(p){p.active=false;if(p.type==='ammo'){player.ammo+=18;toast('+१८ गोली');}else{player.cash+=350;toast('+ रु. ३५०');}tone(540,.12);updateHud();}

  function makeFighter({ x, y, side, name, market = false, boss = false, mission = -1 }) {
    const maxHealth = boss ? 320 : market ? 72 : 75;
    return {
      x, y, side, name, market, boss, mission, r: boss ? 26 : 17, health: maxHealth, maxHealth,
      speed: boss ? 125 : market ? 72 : 105, attackCd: side ? .82 : .32,
      angle: side ? Math.PI : 0, moving: false, dead: false, knockout: 0,
      hit: 0, provokedUntil: 0, strike: null, target: null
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
    speak(m.type==='boss'?'भीमसेन':'तस्कर','यो बाटो अब हाम्रो हो! फर्केर जा!');
  }
  function completeMission() {
    const old=missions[missionIndex]; player.cash+=600;player.honor+=200;toast(`मिसन पूरा: ${old.title}`);tone(660,.25);setTimeout(()=>tone(880,.3),140);
    missionIndex++;missionKills=0;missionSpawned=false;
    if(missionIndex>=missions.length){missionIndex=missions.length;finished=true;setTimeout(()=>{ui.ending.classList.add('visible');$('final-score').textContent=`सम्मान: ${ne(player.honor)} · कमाइ: ${money(player.cash)}`;},1200);}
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
    if(player.inVehicle) updateVehicle(player.inVehicle,dt); else updatePlayer(dt);
    if((keys.Space||mouse.down)&&player.attackCd<=0) attack();
    player.hit = Math.max(0, player.hit - dt);
    if (player.strike && tickStrike(player, dt)) resolvePlayerStrike();
    updateBullets(dt);updateEnemies(dt);updateNPCs(dt);updateParticles(dt);updatePickups();updateMission();updatePrompt();
    camera.shake=Math.max(0,camera.shake-dt*22);
    ui.crosshair.style.left=mouse.x+'px';
    ui.crosshair.style.top=viewH*.52+'px';
    updateHud();
  }
  function updatePlayer(dt){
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
    player.x = clamp(player.x + dx * speed, 22, WORLD.w - 22);
    player.y = clamp(player.y + dy * speed, 22, WORLD.h - 22);
  }
  function updateVehicle(v,dt){
    const throttle=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-mobileMove.y;
    const steer=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+mobileMove.x;
    v.speed+=throttle*560*dt;v.speed*=Math.pow(.36,dt);v.speed=clamp(v.speed,-v.max*.38,v.max);v.a+=steer*2.15*dt*clamp(Math.abs(v.speed)/90,.25,1)*(v.speed>=0?1:-1);
    v.x=clamp(v.x+Math.cos(v.a)*v.speed*dt,30,WORLD.w-30);v.y=clamp(v.y+Math.sin(v.a)*v.speed*dt,30,WORLD.h-30);player.x=v.x;player.y=v.y;player.angle=v.a;
    camera.yaw = wrapAngle(camera.yaw + wrapAngle(v.a - camera.yaw) * Math.min(1, dt * 6));
    enemies.forEach(en=>{if(!en.dead&&dist(v,en)<40&&Math.abs(v.speed)>130){damageEnemy(en,Math.abs(v.speed)*.17);v.speed*=.6;camera.shake=7;}});
  }
  function updateBullets(dt){
    for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;let hit=false;for(const en of enemies){if(!en.dead&&Math.hypot(b.x-en.x,b.y-en.y)<en.r+5){damageEnemy(en,b.damage);hit=true;break;}}if(hit||b.life<=0||b.x<0||b.y<0||b.x>WORLD.w||b.y>WORLD.h)bullets.splice(i,1);}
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
    const { damage, range } = player.strike;
    let landed = false;
    for (const enemy of enemies) {
      if (enemy.dead || dist(player, enemy) >= range + enemy.r) continue;
      const bearing = Math.abs(wrapAngle(angleTo(player, enemy) - player.angle));
      if (bearing < 1) landed = damageEnemy(enemy, damage) || landed;
    }
    if (landed) {
      camera.shake = 5;
      tone(112, .10, 'triangle', .065);
    }
  }

  function chooseOpponent(fighter) {
    const distance = dist(fighter, player);
    if ((!fighter.market && distance < 92) || (distance < 240 && fighter.provokedUntil > gameTime)) return player;
    let opponent = null;
    let closest = 235;
    for (const candidate of enemies) {
      if (candidate.dead || candidate.side === fighter.side || candidate.market !== fighter.market || candidate.mission !== fighter.mission) continue;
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
    for (const fighter of enemies) {
      if (fighter.dead) {
        fighter.knockout += dt;
        continue;
      }
      fighter.moving = false;
      fighter.hit = Math.max(0, fighter.hit - dt);
      fighter.attackCd = Math.max(0, fighter.attackCd - dt);
      if (fighter.strike) {
        if (tickStrike(fighter, dt)) {
          const { target, damage, range } = fighter.strike;
          if (!target.dead && dist(fighter, target) <= range + 9) {
            if (target === player) hurtPlayer(damage, fighter);
            else damageEnemy(target, damage, fighter);
          }
        }
        continue;
      }
      if (dist(fighter, player) > (fighter.market ? 420 : 680) || fighter.hit > .14) continue;
      const target = chooseOpponent(fighter);
      fighter.target = target;
      if (!target) continue;
      const gap = dist(fighter, target);
      const range = fighter.r + target.r + 10;
      fighter.angle = angleTo(fighter, target);
      if (gap > range) {
        const step = Math.min(gap - range, fighter.speed * dt);
        fighter.x += Math.cos(fighter.angle) * step;
        fighter.y += Math.sin(fighter.angle) * step;
        fighter.moving = true;
      } else if (fighter.attackCd === 0) {
        fighter.attackCd = (fighter.boss ? .72 : .97) + fighter.side * .16;
        fighter.strike = { target, damage: fighter.boss ? 18 : fighter.market ? 14 : 11, range, duration: .48, left: .48, impact: .26, landed: false };
      }
    }
  }

  function hurtPlayer(damage, attacker) {
    if (player.invincible > 0) return;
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
  function respawnPlayer(){player.health=100;player.armor=25;player.hit=0;player.strike=null;player.cash=Math.max(0,player.cash-500);player.x=520;player.y=1510;if(player.inVehicle)player.inVehicle=null;toast('तपाईंलाई गोरखा अस्पताल ल्याइयो (-रु. ५००)');}
  function updateNPCs(dt){npcs.forEach(n=>{if(n.stationary)return;n.step-=dt;if(n.step<=0){n.step=rand(1.8,4.2);n.walk+=rand(-1.6,1.6);}n.x=clamp(n.x+Math.cos(n.walk)*9*dt,30,WORLD.w-30);n.y=clamp(n.y+Math.sin(n.walk)*9*dt,30,WORLD.h-30);});}
  function updateParticles(dt){for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=.94;p.vy*=.94;p.life-=dt;if(p.life<=0)particles.splice(i,1);}}
  function updatePickups(){pickups.forEach(p=>{if(p.active&&dist(player,p)<30)collectPickup(p);});}
  function updateMission(){
    const m=missions[missionIndex];if(!m)return;const d=Math.hypot(player.x-m.target.x,player.y-m.target.y);
    if(['fight','boss'].includes(m.type)&&d<m.radius+180)spawnMissionEnemies();
    if(m.type==='fight'&&missionSpawned&&missionKills>=m.total)completeMission();
    if(m.type==='boss'&&missionSpawned&&missionKills>=1)completeMission();
    if(m.type==='drive'&&d<m.radius&&player.inVehicle)completeMission();
    if(m.total)ui.missionProgress.style.width=clamp(missionKills/m.total*100,0,100)+'%';
  }
  function updatePrompt(){
    let text='';const m=missions[missionIndex];if(m&&m.type==='talk'&&Math.hypot(player.x-m.target.x,player.y-m.target.y)<95)text='E — दुर्गा दाइसँग कुरा गर्नुहोस्';
    if(!text){const n=npcs.find(n=>dist(player,n)<70);if(n)text=`E — ${n.name}सँग कुरा गर्नुहोस्`;}
    if(!text){const v=vehicles.find(v=>dist(player,v)<80);if(v&&!player.inVehicle)text=`F — ${v.type} चढ्नुहोस्`;}
    if(player.inVehicle)text='F — गाडीबाट झर्नुहोस्';ui.prompt.textContent=text;ui.prompt.classList.toggle('show',!!text);
  }
  function spawnParticles(x,y,color,n){for(let i=0;i<n;i++)particles.push({x,y,vx:rand(-110,110),vy:rand(-110,110),life:rand(.25,.65),color,size:rand(2,6)});}

  function draw(){
    const target = missions[missionIndex]?.target;
    scene.draw({
      player, yaw:camera.yaw, w:viewW, h:viewH, time:gameTime, shake:camera.shake,
      target, walking, aiming:player.weapon === 2, vehicles, npcs, enemies, bullets, pickups, particles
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
    mapCtx.fillStyle='#496b45';mapCtx.fillRect(0,0,WORLD.w,WORLD.h);mapCtx.strokeStyle='#2f6786';mapCtx.lineWidth=80;mapCtx.beginPath();mapCtx.moveTo(1600,0);mapCtx.bezierCurveTo(1480,700,1780,1300,1740,2400);mapCtx.stroke();roads.forEach(path=>{mapCtx.strokeStyle='#b19b72';mapCtx.lineWidth=35;pathLineMap(path);mapCtx.stroke();});
    places.forEach(p=>{mapCtx.fillStyle='#f1d17b';mapCtx.beginPath();mapCtx.arc(p.x,p.y,23,0,Math.PI*2);mapCtx.fill();mapCtx.fillStyle='#fff';mapCtx.font='700 54px sans-serif';mapCtx.fillText(p.name,p.x+35,p.y+17);});
    const m=missions[missionIndex];if(m){mapCtx.fillStyle='#ffd23f';mapCtx.beginPath();mapCtx.arc(m.target.x,m.target.y,44,0,Math.PI*2);mapCtx.fill();mapCtx.strokeStyle='#7d3a15';mapCtx.lineWidth=10;mapCtx.stroke();}
    mapCtx.fillStyle='#d51f37';mapCtx.beginPath();mapCtx.arc(player.x,player.y,38,0,Math.PI*2);mapCtx.fill();mapCtx.strokeStyle='white';mapCtx.lineWidth=9;mapCtx.stroke();mapCtx.restore();
  }
  function pathLineMap(path){mapCtx.beginPath();path.forEach((p,i)=>i?mapCtx.lineTo(p[0],p[1]):mapCtx.moveTo(p[0],p[1]));}

  function loop(t){
    if(!running)return;const dt=Math.min(.033,(t-last)/1000||0);last=t;if(!paused&&!mapOpen){update(dt);draw();}requestAnimationFrame(loop);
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

  resetGame();
})();

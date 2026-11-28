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
  let camera = { x: 0, y: 0, shake: 0 };
  let mouse = { x: innerWidth / 2, y: innerHeight / 2, worldX: 0, worldY: 0, down: false };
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
    wantedTimer: 0, honor: 0, invincible: 0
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

  const missions = [
    { title:'दरबारको बोलावट', text:'गोरखा दरबारमा दुर्गा दाइलाई भेट्नुहोस्।', target:{x:650,y:410}, radius:75, type:'talk' },
    { title:'मनकामनाको बाटो', text:'मनकामना नजिकका लुटेराहरूलाई परास्त गर्नुहोस्।', target:{x:1110,y:820}, radius:230, type:'fight', total:4 },
    { title:'त्रिशूलीतिर दौड', text:'जीप चढेर त्रिशूली बजार पुग्नुहोस्।', target:{x:2070,y:1450}, radius:130, type:'drive' },
    { title:'साततले दरबारको छाया', text:'नुवाकोट दरबारका तस्करहरूलाई रोक्नुहोस्।', target:{x:2470,y:560}, radius:240, type:'fight', total:6 },
    { title:'तुवेको अन्तिम भिडन्त', text:'तुवे नाकामा भीमसेनलाई हराएर खुकुरी फिर्ता ल्याउनुहोस्।', target:{x:3380,y:1820}, radius:260, type:'boss', total:1 }
  ];
  let missionIndex = 0, missionKills = 0, missionSpawned = false, finished = false;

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
    vehicles.push(
      {x:610,y:1550,a:0,color:'#a22931',type:'जीप',speed:0,max:440,w:58,h:32},
      {x:990,y:910,a:-.5,color:'#315b76',type:'मोटरसाइकल',speed:0,max:520,w:45,h:20},
      {x:1980,y:1500,a:.2,color:'#d2a033',type:'ट्याक्सी',speed:0,max:400,w:56,h:30},
      {x:2700,y:1850,a:1.2,color:'#2f6b49',type:'जीप',speed:0,max:440,w:58,h:32}
    );
    for(let i=0;i<12;i++) pickups.push({x:rand(150,WORLD.w-150),y:rand(150,WORLD.h-150),type:i%3===0?'ammo':'cash',active:true});
  }

  function resetGame() {
    Object.assign(player,{x:520,y:1510,angle:-Math.PI/2,health:100,armor:50,cash:1500,weapon:0,ammo:45,attackCd:0,inVehicle:null,wanted:0,wantedTimer:0,honor:0,invincible:0});
    missionIndex=0; missionKills=0; missionSpawned=false; finished=false; gameTime=0;
    resetEntities(); updateMissionUI(); updateHud();
  }
  resetEntities();

  function resize() {
    viewW = innerWidth; viewH = innerHeight;
    canvas.width = Math.floor(viewW * DPR); canvas.height = Math.floor(viewH * DPR);
    canvas.style.width = viewW+'px'; canvas.style.height = viewH+'px';
    ctx.setTransform(DPR,0,0,DPR,0,0);
  }
  addEventListener('resize', resize); resize();

  function initAudio() {
    if (audioCtx) return;
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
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
    if(e.code==='Digit1') setWeapon(0); if(e.code==='Digit2') setWeapon(1); if(e.code==='Digit3') setWeapon(2);
    if(e.code==='KeyE') interact(); if(e.code==='KeyF') toggleVehicle(); if(e.code==='KeyM') toggleMap(); if(e.code==='KeyP'||e.code==='Escape') togglePause();
  });
  addEventListener('keyup',e=>keys[e.code]=false);
  canvas.addEventListener('mousemove',e=>{mouse.x=e.clientX;mouse.y=e.clientY;ui.crosshair.style.left=e.clientX+'px';ui.crosshair.style.top=e.clientY+'px';});
  canvas.addEventListener('mousedown',e=>{mouse.down=true;attack();});
  addEventListener('mouseup',()=>mouse.down=false);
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
    const targetAngle=Math.atan2(mouse.worldY-player.y,mouse.worldX-player.x);
    if(Number.isFinite(targetAngle)) player.angle=targetAngle;
    if(player.weapon===2){
      if(player.ammo<=0){toast('गोली सकियो!');tone(90,.1);return;}
      player.ammo--; bullets.push({x:player.x+Math.cos(player.angle)*28,y:player.y+Math.sin(player.angle)*28,vx:Math.cos(player.angle)*920,vy:Math.sin(player.angle)*920,life:1,damage:w.damage});
      camera.shake=5; tone(90,.09,'square',.09); spawnParticles(player.x+Math.cos(player.angle)*30,player.y+Math.sin(player.angle)*30,'#ffd36a',5);
    } else {
      tone(player.weapon===0?180:140,.12,'sawtooth',.045); camera.shake=2;
      enemies.forEach(en=>{if(!en.dead&&dist(player,en)<w.range+en.r){const da=Math.abs(wrapAngle(angleTo(player,en)-player.angle));if(da<1.0) damageEnemy(en,w.damage);}});
      spawnParticles(player.x+Math.cos(player.angle)*35,player.y+Math.sin(player.angle)*35,'#e9d090',4);
    }
    updateHud();
  }
  function wrapAngle(a){while(a>Math.PI)a-=Math.PI*2;while(a<-Math.PI)a+=Math.PI*2;return a;}
  function damageEnemy(en,dmg){en.health-=dmg;en.hit=.15;spawnParticles(en.x,en.y,'#b72f37',6);if(en.health<=0&&!en.dead){en.dead=true;missionKills++;player.cash+=en.boss?1000:180;player.honor+=en.boss?500:75;toast(en.boss?'भीमसेन परास्त!':'शत्रु परास्त');tone(70,.2,'square');}}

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

  function spawnMissionEnemies() {
    const m=missions[missionIndex]; if(!m||missionSpawned||!['fight','boss'].includes(m.type))return;
    missionSpawned=true; missionKills=0;
    const count=m.total;
    for(let i=0;i<count;i++){
      const a=(i/count)*Math.PI*2; enemies.push({x:m.target.x+Math.cos(a)*(100+i*12),y:m.target.y+Math.sin(a)*(100+i*12),r:m.type==='boss'?26:17,health:m.type==='boss'?320:75,maxHealth:m.type==='boss'?320:75,speed:m.type==='boss'?125:105,attackCd:rand(0,.8),dead:false,hit:0,boss:m.type==='boss',name:m.type==='boss'?'भीमसेन':'तस्कर'});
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
    mouse.worldX=mouse.x+camera.x;mouse.worldY=mouse.y+camera.y;
    if(player.inVehicle) updateVehicle(player.inVehicle,dt); else updatePlayer(dt);
    if((keys.Space||mouse.down)&&player.attackCd<=0) attack();
    updateBullets(dt);updateEnemies(dt);updateNPCs(dt);updateParticles(dt);updatePickups();updateMission();updatePrompt();
    const focus=player.inVehicle||player;camera.x+=(clamp(focus.x-viewW/2,0,Math.max(0,WORLD.w-viewW))-camera.x)*Math.min(1,dt*5);camera.y+=(clamp(focus.y-viewH/2,0,Math.max(0,WORLD.h-viewH))-camera.y)*Math.min(1,dt*5);camera.shake=Math.max(0,camera.shake-dt*22);
    updateHud();
  }
  function updatePlayer(dt){
    let dx=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0);let dy=(keys.KeyS||keys.ArrowDown?1:0)-(keys.KeyW||keys.ArrowUp?1:0);
    dx+=mobileMove.x;dy+=mobileMove.y;const len=Math.hypot(dx,dy)||1;dx/=len;dy/=len;
    const aim=Math.atan2(mouse.worldY-player.y,mouse.worldX-player.x);if(Math.hypot(mouse.x-viewW/2,mouse.y-viewH/2)>20)player.angle=aim;else if(dx||dy)player.angle=Math.atan2(dy,dx);
    const sp=player.speed*(keys.ShiftLeft?1.35:1);player.x=clamp(player.x+dx*sp*dt,22,WORLD.w-22);player.y=clamp(player.y+dy*sp*dt,22,WORLD.h-22);
  }
  function updateVehicle(v,dt){
    const throttle=(keys.KeyW||keys.ArrowUp?1:0)-(keys.KeyS||keys.ArrowDown?1:0)-mobileMove.y;
    const steer=(keys.KeyD||keys.ArrowRight?1:0)-(keys.KeyA||keys.ArrowLeft?1:0)+mobileMove.x;
    v.speed+=throttle*560*dt;v.speed*=Math.pow(.36,dt);v.speed=clamp(v.speed,-v.max*.38,v.max);v.a+=steer*2.15*dt*clamp(Math.abs(v.speed)/90,.25,1)*(v.speed>=0?1:-1);
    v.x=clamp(v.x+Math.cos(v.a)*v.speed*dt,30,WORLD.w-30);v.y=clamp(v.y+Math.sin(v.a)*v.speed*dt,30,WORLD.h-30);player.x=v.x;player.y=v.y;player.angle=v.a;
    enemies.forEach(en=>{if(!en.dead&&dist(v,en)<40&&Math.abs(v.speed)>130){damageEnemy(en,Math.abs(v.speed)*.17);v.speed*=.6;camera.shake=7;}});
  }
  function updateBullets(dt){
    for(let i=bullets.length-1;i>=0;i--){const b=bullets[i];b.x+=b.vx*dt;b.y+=b.vy*dt;b.life-=dt;let hit=false;for(const en of enemies){if(!en.dead&&Math.hypot(b.x-en.x,b.y-en.y)<en.r+5){damageEnemy(en,b.damage);hit=true;break;}}if(hit||b.life<=0||b.x<0||b.y<0||b.x>WORLD.w||b.y>WORLD.h)bullets.splice(i,1);}
  }
  function updateEnemies(dt){
    for(const en of enemies){if(en.dead){en.fade=(en.fade||1)-dt*.45;continue;}en.hit=Math.max(0,en.hit-dt);en.attackCd-=dt;const d=dist(en,player);if(d<650){const a=angleTo(en,player);if(d>48){en.x+=Math.cos(a)*en.speed*dt;en.y+=Math.sin(a)*en.speed*dt;}else if(en.attackCd<=0){en.attackCd=en.boss?.65:1.05;hurtPlayer(en.boss?18:11);}}
    }
  }
  function hurtPlayer(damage){if(player.invincible>0)return;player.invincible=.22;let left=damage;if(player.armor>0){const absorb=Math.min(player.armor,left*.7);player.armor-=absorb;left-=absorb;}player.health-=left;camera.shake=8;tone(65,.16,'square');if(player.health<=0)respawnPlayer();}
  function respawnPlayer(){player.health=100;player.armor=25;player.cash=Math.max(0,player.cash-500);player.x=520;player.y=1510;if(player.inVehicle)player.inVehicle=null;toast('तपाईंलाई गोरखा अस्पताल ल्याइयो (-रु. ५००)');}
  function updateNPCs(dt){npcs.forEach(n=>{n.step-=dt;if(n.step<=0){n.step=rand(1.8,4.2);n.walk+=rand(-1.6,1.6);}n.x=clamp(n.x+Math.cos(n.walk)*9*dt,30,WORLD.w-30);n.y=clamp(n.y+Math.sin(n.walk)*9*dt,30,WORLD.h-30);});}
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
    ctx.clearRect(0,0,viewW,viewH);const sx=camera.shake?rand(-camera.shake,camera.shake):0,sy=camera.shake?rand(-camera.shake,camera.shake):0;
    ctx.save();ctx.translate(-camera.x+sx,-camera.y+sy);drawWorld();drawMissionMarker();drawPickups();drawBuildings();drawVehicles();drawNPCs();drawEnemies();drawBullets();drawParticles();drawPlayer();ctx.restore();drawVignette();
  }
  function drawWorld(){
    ctx.fillStyle='#496b45';ctx.fillRect(0,0,WORLD.w,WORLD.h);
    const grad=ctx.createLinearGradient(0,0,WORLD.w,WORLD.h);grad.addColorStop(0,'rgba(176,151,79,.18)');grad.addColorStop(.5,'rgba(20,79,54,.12)');grad.addColorStop(1,'rgba(151,119,58,.2)');ctx.fillStyle=grad;ctx.fillRect(0,0,WORLD.w,WORLD.h);
    ctx.fillStyle='rgba(42,91,137,.7)';ctx.beginPath();ctx.moveTo(1540,0);ctx.bezierCurveTo(1430,430,1730,770,1560,1160);ctx.bezierCurveTo(1410,1510,1850,1790,1700,2400);ctx.lineTo(1825,2400);ctx.bezierCurveTo(1970,1790,1540,1520,1700,1160);ctx.bezierCurveTo(1870,770,1570,420,1660,0);ctx.closePath();ctx.fill();
    roads.forEach(path=>{ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#5d4936';ctx.lineWidth=62;pathLine(path);ctx.stroke();ctx.strokeStyle='#b19b72';ctx.lineWidth=42;pathLine(path);ctx.stroke();ctx.setLineDash([22,26]);ctx.strokeStyle='rgba(246,226,166,.45)';ctx.lineWidth=3;pathLine(path);ctx.stroke();ctx.setLineDash([]);});
    places.forEach(p=>{ctx.fillStyle=p.color;ctx.globalAlpha=.34;ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle='rgba(5,13,8,.68)';ctx.font='800 19px "Noto Sans Devanagari",sans-serif';ctx.textAlign='center';ctx.fillText(p.name,p.x,p.y-p.r*.72);ctx.fillStyle='rgba(247,218,145,.82)';ctx.font='13px sans-serif';ctx.fillText(p.district,p.x,p.y-p.r*.72+22);});
    for(let x=70;x<WORLD.w;x+=115){for(let y=70;y<WORLD.h;y+=125){if(((x*13+y*7)%11)>3){ctx.fillStyle='rgba(20,59,31,.36)';ctx.beginPath();ctx.arc(x+((y/125)%2)*24,y,9,0,Math.PI*2);ctx.fill();}}}
  }
  function pathLine(path){ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(p[0],p[1]):ctx.moveTo(p[0],p[1]));}
  function drawBuildings(){
    buildings.forEach(b=>{ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.rot);ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(-b.w/2+7,-b.h/2+9,b.w,b.h);ctx.fillStyle=b.c;ctx.fillRect(-b.w/2,-b.h/2,b.w,b.h);if(b.roof){ctx.fillStyle='#5e3027';ctx.beginPath();ctx.moveTo(-b.w*.62,-b.h/2);ctx.lineTo(0,-b.h*.88);ctx.lineTo(b.w*.62,-b.h/2);ctx.lineTo(b.w*.48,b.h/2);ctx.lineTo(-b.w*.48,b.h/2);ctx.closePath();ctx.fill();}ctx.fillStyle='#e7c67b';ctx.fillRect(-4,b.h/2-12,8,12);ctx.restore();});
    places.filter(p=>p.landmark).forEach(p=>{ctx.save();ctx.translate(p.x,p.y);ctx.fillStyle='#3a2019';ctx.fillRect(-58,-40,116,82);ctx.fillStyle='#9b3b2e';for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-72+i*8,-40-i*25);ctx.lineTo(0,-68-i*25);ctx.lineTo(72-i*8,-40-i*25);ctx.closePath();ctx.fill();}ctx.fillStyle='#efc96c';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText(p.landmark,0,64);ctx.restore();});
  }
  function drawMissionMarker(){const m=missions[missionIndex];if(!m)return;const pulse=20+Math.sin(gameTime*4)*7;ctx.strokeStyle='#ffd351';ctx.lineWidth=4;ctx.beginPath();ctx.arc(m.target.x,m.target.y,pulse,0,Math.PI*2);ctx.stroke();ctx.fillStyle='rgba(255,211,81,.22)';ctx.beginPath();ctx.arc(m.target.x,m.target.y,pulse+10,0,Math.PI*2);ctx.fill();ctx.fillStyle='#ffd351';ctx.font='900 14px sans-serif';ctx.textAlign='center';ctx.fillText('मिसन',m.target.x,m.target.y-38);}
  function drawPerson(o,enemy=false){ctx.save();ctx.translate(o.x,o.y);const a=enemy?angleTo(o,player):(o.walk||0);ctx.rotate(a);ctx.globalAlpha=o.dead?Math.max(0,o.fade||1):1;ctx.fillStyle=enemy?(o.boss?'#4a1521':'#6e2228'):o.color;ctx.beginPath();ctx.arc(0,0,o.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d3a378';ctx.beginPath();ctx.arc(o.r*.55,0,o.r*.42,0,Math.PI*2);ctx.fill();ctx.strokeStyle=enemy?'#2a1013':'#efe3b4';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-2,-o.r*.65);ctx.lineTo(-2,o.r*.65);ctx.stroke();ctx.restore();}
  function drawNPCs(){npcs.forEach(n=>drawPerson(n));}
  function drawEnemies(){enemies.forEach(en=>{if(en.dead&&(en.fade||1)<=0)return;drawPerson(en,true);if(!en.dead){ctx.fillStyle='rgba(0,0,0,.7)';ctx.fillRect(en.x-24,en.y-en.r-13,48,5);ctx.fillStyle=en.boss?'#e1b438':'#c73b45';ctx.fillRect(en.x-24,en.y-en.r-13,48*(en.health/en.maxHealth),5);if(en.boss){ctx.fillStyle='#fff0c3';ctx.font='bold 14px sans-serif';ctx.textAlign='center';ctx.fillText(en.name,en.x,en.y-en.r-20);}}});}
  function drawPlayer(){if(player.inVehicle)return;ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.angle);ctx.fillStyle=player.invincible>0&&Math.floor(gameTime*15)%2?'#fff':'#173c2c';ctx.beginPath();ctx.arc(0,0,player.r,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d6a47b';ctx.beginPath();ctx.arc(10,0,8,0,Math.PI*2);ctx.fill();ctx.strokeStyle=player.weapon===2?'#333':player.weapon===1?'#d7d9cb':'#d5c29a';ctx.lineWidth=player.weapon===1?5:4;ctx.beginPath();ctx.moveTo(10,0);ctx.lineTo(player.weapon===2?35:31,0);ctx.stroke();ctx.restore();ctx.fillStyle='#fff2c9';ctx.font='900 12px sans-serif';ctx.textAlign='center';ctx.fillText('अर्जुन',player.x,player.y-27);}
  function drawVehicles(){vehicles.forEach(v=>{ctx.save();ctx.translate(v.x,v.y);ctx.rotate(v.a);ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(-v.w/2+5,-v.h/2+6,v.w,v.h);ctx.fillStyle=v.color;ctx.fillRect(-v.w/2,-v.h/2,v.w,v.h);ctx.fillStyle='#9cc0c7';ctx.fillRect(-8,-v.h/2+3,22,v.h-6);ctx.fillStyle='#171b18';ctx.fillRect(-v.w/2+4,-v.h/2-4,12,5);ctx.fillRect(v.w/2-17,-v.h/2-4,12,5);ctx.fillRect(-v.w/2+4,v.h/2-1,12,5);ctx.fillRect(v.w/2-17,v.h/2-1,12,5);if(player.inVehicle===v){ctx.strokeStyle='#ffd351';ctx.lineWidth=3;ctx.strokeRect(-v.w/2-5,-v.h/2-5,v.w+10,v.h+10);}ctx.restore();});}
  function drawBullets(){ctx.fillStyle='#ffe174';bullets.forEach(b=>{ctx.beginPath();ctx.arc(b.x,b.y,4,0,Math.PI*2);ctx.fill();});}
  function drawParticles(){particles.forEach(p=>{ctx.globalAlpha=clamp(p.life*2,0,1);ctx.fillStyle=p.color;ctx.fillRect(p.x-p.size/2,p.y-p.size/2,p.size,p.size);});ctx.globalAlpha=1;}
  function drawPickups(){pickups.forEach(p=>{if(!p.active)return;const bob=Math.sin(gameTime*3+p.x)*5;ctx.fillStyle=p.type==='ammo'?'#e9bd4c':'#68d676';ctx.beginPath();ctx.arc(p.x,p.y+bob,10,0,Math.PI*2);ctx.fill();ctx.fillStyle='#182015';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(p.type==='ammo'?'गो':'रु',p.x,p.y+bob+4);});}
  function drawVignette(){const g=ctx.createRadialGradient(viewW/2,viewH/2,Math.min(viewW,viewH)*.24,viewW/2,viewH/2,Math.max(viewW,viewH)*.68);g.addColorStop(0,'transparent');g.addColorStop(1,'rgba(0,0,0,.55)');ctx.fillStyle=g;ctx.fillRect(0,0,viewW,viewH);const day=(Math.sin(gameTime*.025)+1)/2;ctx.fillStyle=`rgba(18,29,65,${.24*(1-day)})`;ctx.fillRect(0,0,viewW,viewH);}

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
  document.querySelectorAll('.action-buttons button').forEach(b=>b.addEventListener('pointerdown',e=>{e.preventDefault();const a=b.dataset.action;if(a==='attack')attack();if(a==='interact')interact();if(a==='vehicle')toggleVehicle();if(a==='weapon')setWeapon((player.weapon+1)%3);}));

  resetGame();
})();

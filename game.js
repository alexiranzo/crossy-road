(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const scoreEl = document.getElementById('score');
  const intro = document.getElementById('intro');
  const warning = document.getElementById('warning');
  const gameOverEl = document.getElementById('gameOver');
  const gameOverText = document.getElementById('gameOverText');
  const panel = document.getElementById('characterPanel');
  const grid = document.getElementById('characterGrid');
  const icon = document.getElementById('characterIcon');
  const hint = document.getElementById('hint');
  const characters = [
    {name:'Gato',emoji:'🐱',body:'#bc7b38',top:'#e7a65a',face:'#f5d6aa',detail:'#7e4a27'},
    {name:'Gallina',emoji:'🐔',body:'#f4f1d4',top:'#ffffff',face:'#fff8e4',detail:'#e64232'},
    {name:'Zorro',emoji:'🦊',body:'#df7730',top:'#f5a444',face:'#fff0cc',detail:'#8b421e'},
    {name:'Rana',emoji:'🐸',body:'#35b34b',top:'#65df5b',face:'#a5ee70',detail:'#1d6e34'},
    {name:'Pingüino',emoji:'🐧',body:'#253949',top:'#344b62',face:'#f4f4e3',detail:'#eea945'},
    {name:'Cerdito',emoji:'🐷',body:'#e986a6',top:'#ffadc0',face:'#ffd1d6',detail:'#ad5a76'},
    {name:'Perro',kind:'dog',emoji:'🐶',body:'#b57949',top:'#dca878',face:'#d6a475',detail:'#75492f'}
  ];
  let W=640,H=1000,scale=1;
  const newPlayer=()=>({x:4,row:0,drawRow:0,steps:0,leg:0,move:null,impact:null});
  let player=newPlayer();
  let cameraRow=0, started=false, sound=true, last=performance.now(), elapsed=0, railOffset=0;
  let pendingMoves=[];
  let particles=[],lastWarningBeep=-2;
  let audio;
  const laneH=72,tile=71;
  const carWidth=94,trainWidth=158,trainSpacing=2.35,trainCars=5;
  const stepTime=.19,impactTime=.44;
  const rng=n=>{let v=Math.sin(n*127.1+78.233)*43758.5453;return v-Math.floor(v)};
  const shade=(hex,amount)=>{
    const n=parseInt(hex.slice(1),16);
    const channel=shift=>Math.max(0,Math.min(255,((n>>shift)&255)+amount));
    return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
  };
  const laneType=row=>{
    if(row<0)return 'grass';
    if(row<2)return 'grass';
    const m=row%14;
    if(m===2)return 'rail';
    if(m===4||m===5||m===10)return 'road';
    if(m===7||m===8)return 'water';
    return 'grass';
  };
  const railState=(row,time)=>{
    const cycle=(time + Math.floor(row/14)*2.7 + railOffset)%10.2;
    return {cycle,red:cycle>=5.4&&cycle<9.5,train:cycle>=7.0&&cycle<9.1,progress:(cycle-7)/2.1};
  };
  const trainHead=progress=>-2+progress*22;
  const trafficDirection=row=>row%2?1:-1;
  const carPosition=(row,time,index)=>((index*3.4+time*(.9+(row%3)*.4)*trafficDirection(row)+30)%17+17)%17-5;
  const logSpeed=row=>(.48+(row%4)*.1)*trafficDirection(row);
  const logPosition=(row,time,index)=>((index*4.2+time*logSpeed(row)+20)%16+16)%16-4;
  const logLength=index=>2.7+(index%2)*.7;
  const sx=(x,row)=>W/2+(x-4)*tile+(row-cameraRow)*9;
  const sy=row=>H*.76-(row-cameraRow)*laneH;
  function resize(){
    const rect=canvas.getBoundingClientRect();
    W=640;H=rect.height/rect.width*W;scale=rect.width/W;
    const dpr=Math.min(devicePixelRatio||1,2);
    canvas.width=Math.round(rect.width*dpr);canvas.height=Math.round(rect.height*dpr);
    ctx.setTransform(scale*dpr,0,0,scale*dpr,0,0);
    ctx.imageSmoothingEnabled=false;
  }
  const rect=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),Math.ceil(w),Math.ceil(h));};
  function poly(points,color){ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);ctx.closePath();ctx.fill();}
  function box(x,y,w,h,depth,top,front,side){
    poly([[x,y],[x+w,y],[x+w-depth,y-depth*.55],[x-depth,y-depth*.55]],top);
    poly([[x,y],[x+w,y],[x+w,y+h],[x,y+h]],front);
    poly([[x+w,y],[x+w-depth,y-depth*.55],[x+w-depth,y+h-depth*.55],[x+w,y+h]],side);
  }
  function lane(row){
    const type=laneType(row),y=sy(row),left=sx(-2,row),right=sx(10,row),h=laneH+2;
    const colors={grass:['#b8f45b','#a8e94e'],road:['#687488','#5d697d'],rail:['#778497','#6c798e'],water:['#86edfa','#79e5f5']};
    rect(left,y-h/2,right-left,h,colors[type][row%2===0?0:1]);
    if(type==='grass'){
      rect(left,y-h/2,right-left,5,'#c7fa73');
      rect(left,y+h/2-7,right-left,7,row%2?'#8dcc3a':'#9dde42');
      for(let x=-2;x<11;x++){
        const px=sx(x,row),seed=rng(row*59+x*13);
        if(seed>.24)rect(px+6+seed*17,y-13,25,5,seed>.68?'#c3f86b':'#b0ee54');
        if(seed>.57){rect(px+19,y+15,14,4,'#98db44');rect(px+25,y+19,6,3,'#8fd540');}
        if(seed>.9){rect(px+45,y-12,5,6,'#ffe87d');rect(px+46,y-17,3,7,'#f8f6df');}
      }
    }
    if(type==='road'){
      rect(left,y-h/2,right-left,9,'#455267');
      rect(left,y-h/2+8,right-left,4,'#8a96a7');
      rect(left,y+h/2-10,right-left,10,'#414d60');
      rect(left,y+h/2-11,right-left,3,'#9aa3ae');
      for(let x=-2;x<11;x++){
        const px=sx(x,row);
        rect(px+11,y-1,39,6,'#e5e1b5');rect(px+11,y+5,39,2,'#b9bd9e');
        if(rng(row*71+x*19)>.72)rect(px+34,y-23,13,3,'#738095');
      }
    }
    if(type==='rail'){
      rect(left,y-33,right-left,66,'#667488');
      for(let x=-2;x<11;x++){
        const px=sx(x,row);
        rect(px+5,y-25,24,4,'#84909e');rect(px+40,y+1,12,4,'#8997a4');
        rect(px+10,y-35,17,68,'#493843');rect(px+13,y-35,17,68,'#835443');rect(px+13,y-35,17,6,'#aa7050');
        rect(px+14,y+26,15,4,'#593d3c');
      }
      rect(left,y-24,right-left,11,'#232a36');rect(left,y-25,right-left,6,'#bdc1ce');rect(left,y-19,right-left,3,'#8b94a5');
      rect(left,y+14,right-left,11,'#232a36');rect(left,y+13,right-left,6,'#bdc1ce');rect(left,y+19,right-left,3,'#8b94a5');
    }
    if(type==='water'){
      rect(left,y-h/2,right-left,6,'#a4f6fd');
      for(let x=-2;x<11;x++){
        const px=sx(x,row),wave=(elapsed*.7+x*.5)%1;
        if(rng(row*31+x*7)>.32){rect(px+8+wave*8,y-20+(x%3)*16,22,4,'#d2ffff');rect(px+31+wave*8,y-16+(x%3)*16,9,3,'#b1f8fd');}
        if(rng(row*71+x*11)>.7)rect(px+40,y+21,13,3,'#70d6ee');
      }
      rect(left,y+h/2-7,right-left,7,'#60d4eb');
    }
  }
  function tree(x,row,kind=0){
    const px=sx(x,row),py=sy(row)+9;
    rect(px+6,py+23,51,13,'#6caf3599');
    box(px+18,py+1,13,31,7,'#a56b3d','#83502d','#694126');
    if(kind===1){
      box(px+2,py-27,43,35,12,'#d6f74c','#98c925','#6f9e19');
      box(px+8,py-43,31,21,8,'#e7ff60','#b7df34','#88b223');
      rect(px+11,py-39,15,5,'#f3ff82');rect(px+33,py-18,8,7,'#7ca923');
    }else{
      box(px-2,py-28,49,39,13,'#c7f54b','#8bcf35','#65a72c');
      box(px+6,py-45,35,23,9,'#defe67','#aae446','#7cba32');
      rect(px+12,py-39,16,5,'#ecff85');rect(px+36,py-18,7,8,'#6daf2f');
    }
  }
  function bush(x,row){
    const px=sx(x,row),py=sy(row)+9;
    rect(px+5,py+13,33,7,'#70b63688');
    box(px,py-9,32,20,8,'#9af04e','#51bf3c','#339d32');
    box(px+8,py-17,19,10,5,'#b9fa64','#6ad945','#43b63a');
    rect(px+6,py-7,8,4,'#b6f766');
  }
  function decor(row){
    if(laneType(row)!=='grass')return;
    for(let x=-1;x<10;x++){
      const r=rng(row*83+x*19);
      if(Math.abs(row-player.row)<=1&&x>=3&&x<=5)continue;
      if(r>.87)tree(x+.15,row,r>.95?1:0);
      else if(r>.77)bush(x+.2,row);
      else if(r>.72){const px=sx(x,row)+26,py=sy(row)+12;rect(px+4,py+3,17,5,'#70b73d88');box(px,py-3,20,11,5,'#b7b2ac','#8f9692','#717d7d');}
    }
  }
  function log(x,row,len){
    const px=sx(x,row),py=sy(row),w=len*tile;
    rect(px+10,py+17,w,14,'#438fb4aa');
    rect(px+3,py+21,w+8,4,'#e6ffff');
    box(px,py-10,w,28,17,'#a36151','#834641','#643831');
    rect(px+4,py+14,w-8,4,'#613a35');
    for(let i=0;i<Math.floor(len*5);i++){
      const dx=rng(i*29+row*7)*(w-26),dy=(i%3)*7;
      rect(px+dx,py-8+dy,17+(i%3)*7,5,i%2?'#b46c58':'#8c4c43');
      if(i%4===0)rect(px+dx+6,py-6+dy,8,3,'#784039');
    }
    rect(px+w-8,py-7,7,19,'#b5765e');rect(px+w-7,py-2,5,8,'#78443d');
  }
  function car(x,row,color,dir){
    const px=sx(x,row),py=sy(row),w=carWidth;
    rect(px+8,py+19,w-4,9,'#26344888');
    rect(px+12,py+13,18,18,'#252b37');rect(px+64,py+13,18,18,'#252b37');
    rect(px+16,py+17,9,9,'#828795');rect(px+68,py+17,9,9,'#828795');
    box(px,py-13,w,31,13,shade(color,29),color,shade(color,-50));
    box(px+20,py-31,54,23,11,shade(color,43),shade(color,13),shade(color,-28));
    rect(px+26,py-27,19,12,'#a5e3f2');rect(px+48,py-27,18,12,'#83c6e7');
    rect(px+26,py-27,19,3,'#d8fbff');rect(px+48,py-27,18,3,'#c7f4ff');
    rect(px+(dir>0?84:2),py-5,9,8,'#fff7b2');
    rect(px+(dir>0?2:84),py-5,7,8,'#e6444b');
    rect(px+34,py+11,25,4,shade(color,-38));
  }
  function crossing(row,time){
    const state=railState(row,time),px=sx(2.05,row),py=sy(row)-23;
    const flash=Math.floor(time*5)%2===0;
    rect(px+4,py+57,51,10,'#303a43');
    rect(px+19,py+4,13,55,'#2d343b');
    for(let i=0;i<5;i++)rect(px+20,py+7+i*10,12,5,'#e7443b');
    box(px+8,py-30,39,34,8,'#343941','#15191f','#0a0e12');
    rect(px+12,py-25,13,13,state.red&&flash?'#ff4a36':'#6d2927');
    rect(px+29,py-25,13,13,state.red&&!flash?'#ff4a36':'#6d2927');
    rect(px+16,py-10,23,5,state.red?'#d4453a':'#49d96c');
    const down=state.red?Math.min(1,(state.cycle-5.4)*3):0;
    const angle=-.85*(1-down);
    ctx.save();ctx.translate(px+36,py+8);ctx.rotate(angle);
    rect(0,-7,132,15,'#272e37');rect(0,-9,131,12,'#f4f3e7');
    for(let i=0;i<7;i++)rect(i*19+5,-9,10,12,'#df4b42');
    rect(126,-11,11,16,'#f6eecc');ctx.restore();
    const rx=sx(7.5,row);
    rect(rx+4,py+56,43,9,'#303a43');
    rect(rx+17,py-1,12,59,'#3a4148');
    for(let i=0;i<5;i++)rect(rx+18,py+4+i*10,11,5,'#e7443b');
    box(rx+7,py-28,34,29,8,'#343941','#171b20','#0b0e13');
    rect(rx+13,py-21,10,10,state.red&&flash?'#ff4a36':'#6d2927');
    rect(rx+27,py-21,10,10,state.red&&!flash?'#ff4a36':'#6d2927');
  }
  function train(row,time){
    const state=railState(row,time);if(!state.train)return;
    const x=trainHead(state.progress);
    for(let i=trainCars-1;i>=0;i--){
      const px=sx(x-i*trainSpacing,row),py=sy(row),w=trainWidth;
      rect(px+9,py+31,w-5,13,'#28344688');
      rect(px-11,py+7,15,12,'#32383d');
      box(px,py-38,w,69,18,i===0?'#fae77c':'#f4f1dc',i===0?'#e8c751':'#e2e8e1',i===0?'#9c7d39':'#879497');
      rect(px+5,py-39,w-12,7,i===0?'#fff39b':'#ffffff');
      rect(px+10,py-26,32,25,'#263f59');rect(px+54,py-26,32,25,'#263f59');rect(px+99,py-26,32,25,'#263f59');
      rect(px+13,py-23,26,4,'#7ec2db');rect(px+57,py-23,26,4,'#7ec2db');rect(px+102,py-23,26,4,'#7ec2db');
      rect(px+4,py+10,w-8,11,i===0?'#ef743b':'#db5452');
      rect(px+4,py+24,w-8,4,'#a5abad');
      rect(px+16,py+31,24,10,'#252b33');rect(px+117,py+31,24,10,'#252b33');
      rect(px+23,py+33,9,7,'#697078');rect(px+124,py+33,9,7,'#697078');
      if(i===0){
        box(px+w-17,py-31,20,54,9,'#fbe884','#d4a642','#8c7539');
        rect(px+w-4,py-19,9,9,'#fff6bb');rect(px+w-4,py+11,8,7,'#d94d3b');
      }
    }
  }
  function obstacles(row,time){
    const type=laneType(row);
    if(type==='water'){
      for(let i=-1;i<4;i++)log(logPosition(row,time,i),row,logLength(i));
    }else if(type==='road'){
      const colors=['#e85b3f','#ffd347','#6a9cf4','#f39fca'];
      for(let i=-1;i<5;i++)car(carPosition(row,time,i),row,colors[(row+i+12)%4],trafficDirection(row));
    }else if(type==='rail'){crossing(row,time);train(row,time);}
  }
  function drawPlayer(){
    const x=sx(player.x,player.drawRow)+14;
    const y=sy(player.drawRow)+3;
    const impact=player.impact;
    const phase=player.move?Math.sin(player.move.age/stepTime*Math.PI):0;
    const bob=impact?impact.bob:phase*10;
    ctx.save();
    if(impact){
      const progress=Math.min(1,impact.age/impactTime);
      if(impact.kind==='water'){
        ctx.beginPath();
        ctx.rect(0,0,W,y+34);
        ctx.clip();
        ctx.translate(0,86*progress);
      }else{
        const slide=1-(1-progress)**3;
        const distance=impact.kind==='rail'?78:44;
        ctx.translate(x+27+impact.direction*distance*slide,y+34-18*Math.sin(Math.PI*progress));
        ctx.rotate(impact.direction*.62*slide);
        ctx.translate(-x-27,-y-34);
      }
      ctx.globalAlpha=Math.min(1,(1-progress)*4);
    }else{
      rect(x-1,y+32,56,11,'#40682f88');rect(x+8,y+39,36,4,'#49783055');
    }
    drawCharacter(x,y,bob,phase*8);
    ctx.restore();
  }
  function drawCharacter(px,py,bob,stride){
    const c=characters[characterIndex],side=player.leg?1:-1;
    const isDog=c.kind==='dog';
    const leftLift=side>0?stride:0,rightLift=side<0?stride:0;
    box(px+7+stride*side*.45,py+17-bob-leftLift,13,16,5,c.top,c.detail,shade(c.detail,-24));
    box(px+31-stride*side*.45,py+17-bob-rightLift,13,16,5,c.top,c.detail,shade(c.detail,-24));
    rect(px+7+stride*side*.45,py+31-bob-leftLift,14,5,shade(c.detail,-34));
    rect(px+31-stride*side*.45,py+31-bob-rightLift,14,5,shade(c.detail,-34));
    if(characterIndex===0||characterIndex===2){
      rect(px+48,py-10-bob,10,9,c.body);rect(px+54,py-21-bob,8,18,c.detail);
    }else if(isDog){
      const wag=stride*side*.4;
      box(px+45,py-9-bob,12,8,4,c.top,c.body,c.detail);
      box(px+52+wag,py-18-bob,10,12,4,c.top,c.detail,'#573822');
    }
    box(px+3,py-19-bob,47,38,12,shade(c.top,15),c.body,c.detail);
    rect(px+7,py+9-bob,38,5,shade(c.body,-17));
    if(characterIndex===4){rect(px+13,py-13-bob,27,24,'#f7f7e8');}
    box(px+6,py-36-bob,41,33,12,shade(c.top,12),c.face,c.body);
    rect(px+9,py-2-bob,35,5,shade(c.face,-11));
    if(characterIndex===0||characterIndex===2){
      box(px+7,py-47-bob,11,16,5,c.top,c.body,c.detail);
      box(px+36,py-47-bob,11,16,5,c.top,c.body,c.detail);
      rect(px+10,py-44-bob,5,8,characterIndex===0?'#e98d86':'#a74536');
      rect(px+39,py-44-bob,5,8,characterIndex===0?'#e98d86':'#a74536');
    }else if(characterIndex===1){
      rect(px+20,py-47-bob,12,15,'#e74535');rect(px+28,py-44-bob,9,10,'#f25d3f');
    }else if(characterIndex===3){
      box(px+7,py-45-bob,15,14,4,'#8aef67','#f4f9e3','#4aab4b');
      box(px+32,py-45-bob,15,14,4,'#8aef67','#f4f9e3','#4aab4b');
    }else if(characterIndex===5){
      box(px+7,py-44-bob,11,14,4,c.top,c.body,c.detail);
      box(px+36,py-44-bob,11,14,4,c.top,c.body,c.detail);
    }else if(isDog){
      box(px+1,py-35-bob,11,28,5,c.body,c.detail,'#573822');
      box(px+43,py-35-bob,11,28,5,c.body,c.detail,'#573822');
      rect(px+12,py+1-bob,32,5,'#189e9e');
      rect(px+25,py+5-bob,6,6,'#ffd44e');
    }
    rect(px+15,py-25-bob,6,9,'#26303b');rect(px+34,py-25-bob,6,9,'#26303b');
    rect(px+16,py-24-bob,2,3,'#ffffff');rect(px+35,py-24-bob,2,3,'#ffffff');
    if(characterIndex===1||characterIndex===4){
      box(px+23,py-15-bob,10,7,4,'#ffcb52','#eea239','#c77c2c');
    }else if(characterIndex===5){
      box(px+21,py-16-bob,15,11,5,'#ffbccb','#db849c','#b66886');
      rect(px+25,py-13-bob,3,4,'#b36378');rect(px+31,py-13-bob,3,4,'#b36378');
    }else if(isDog){
      box(px+18,py-13-bob,21,11,4,'#fff0d6','#f3dbb7','#c5966b');
      rect(px+24,py-14-bob,9,5,'#282936');
      rect(px+27,py-6-bob,5,4,'#dd8e89');
    }else{
      rect(px+25,py-14-bob,6,5,c.detail);
      if(characterIndex===0){rect(px+8,py-10-bob,12,2,'#fff5dc');rect(px+35,py-10-bob,12,2,'#fff5dc');}
    }
  }
  let characterIndex=0;
  function spawnFootfall(){
    const water=laneType(player.row)==='water';
    for(let i=0;i<6;i++){
      const direction=rng(player.steps*17+i*31)*2-1;
      particles.push({x:player.x,row:player.row,ox:25+direction*15,oy:26,
        vx:direction*(18+i*4),vy:-24-rng(i*9+player.steps)*22,
        life:.32+i*.025,max:.32+i*.025,color:water?(i%2?'#e7ffff':'#aaf4ff'):(i%2?'#d4f386':'#8fcf48')});
    }
    if(particles.length>80)particles.splice(0,particles.length-80);
  }
  function updateParticles(dt){
    for(const p of particles){p.ox+=p.vx*dt;p.oy+=p.vy*dt;p.vy+=100*dt;p.life-=dt;}
    particles=particles.filter(p=>p.life>0);
  }
  function drawParticles(){
    for(const p of particles){const size=p.life/p.max>.55?6:4;rect(sx(p.x,p.row)+p.ox,sy(p.row)+p.oy,size,size,p.color);}
  }
  function render(time){
    ctx.clearRect(0,0,W,H);rect(0,0,W,H,'#85eff9');
    const min=Math.floor(cameraRow-H*.8/laneH)-2,max=Math.ceil(cameraRow+H*.8/laneH)+3;
    for(let row=max;row>=min;row--){lane(row);obstacles(row,time);decor(row);}
    drawParticles();
    if(!player.impact||player.impact.age<impactTime)drawPlayer();
    const railNear=[player.row,player.row+1,player.row+2,player.row+3].find(r=>laneType(r)==='rail');
    warning.classList.toggle('visible',Boolean(railNear!==undefined&&railState(railNear,time).red&&started&&!player.impact));
  }
  function hazardAt(time){
    const row=Math.round(player.drawRow);
    const type=laneType(row);
    const offset=Math.abs(player.drawRow-row);
    const left=player.x+21/tile,right=player.x+60/tile;
    if(type==='rail'){
      const state=railState(row,time);
      if(state.train&&offset<=.46){
        const head=trainHead(state.progress);
        const tail=head-(trainCars-1)*trainSpacing;
        if(right>tail&&left<head+(trainWidth+5)/tile)return {kind:'rail',direction:1};
      }
    }
    if(type==='road'&&offset<=.38){
      for(let i=-1;i<5;i++){
        const x=carPosition(row,time,i);
        if(right>x&&left<x+carWidth/tile)return {kind:'road',direction:trafficDirection(row)};
      }
    }
    if(type==='water'&&!player.move){
      const feet=(left+right)/2;
      if(player.x>=-.6&&player.x<=8.6){
        for(let i=-1;i<4;i++){
          const x=logPosition(row,time,i);
          if(feet>=x&&feet<=x+logLength(i))return null;
        }
      }
      return {kind:'water',direction:0};
    }
    return null;
  }
  function beep(freq,duration=.08,type='square'){
    if(!sound)return;
    try{audio ||= new (window.AudioContext||window.webkitAudioContext)();const osc=audio.createOscillator(),gain=audio.createGain();osc.type=type;osc.frequency.value=freq;gain.gain.setValueAtTime(.055,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+duration);osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+duration);}catch{}
  }
  function step(dx=0,dy=1){
    if(player.impact||!panel.hidden)return;
    pendingMoves.push({dx,dy});
    processMove();
  }
  function processMove(){
    if(player.impact||player.move||!panel.hidden||pendingMoves.length===0)return;
    const {dx,dy}=pendingMoves.shift();
    const x=dx?Math.max(0,Math.min(8,Math.round(player.x)+dx)):player.x;
    const row=Math.max(0,player.row+dy);
    if(x===player.x&&row===player.row)return;
    if(!started){
      started=true;
      intro.classList.add('hide');
      hint.textContent='↑ AVANZA  ·  ← → MUEVEN';
    }
    player.move={fromX:player.x,fromRow:player.row,x,row,age:0};
    player.steps++;scoreEl.textContent=player.steps;
    player.leg=1-player.leg;
    beep(330+player.leg*65,.055);
  }
  function die(hazard){
    const bob=player.move?Math.sin(player.move.age/stepTime*Math.PI)*10:0;
    player.impact={...hazard,age:0,bob};
    player.move=null;
    pendingMoves=[];
    if(hazard.kind==='water')spawnFootfall();
    beep(hazard.kind==='water'?150:110,.3,hazard.kind==='water'?'sine':'sawtooth');
    gameOverText.textContent=`Has dado ${player.steps} ${player.steps===1?'paso':'pasos'}`;
  }
  function reset(){
    gameOverEl.hidden=true;
    player=newPlayer();
    pendingMoves=[];
    particles=[];
    cameraRow=0;
    started=false;
    intro.classList.remove('hide');
    scoreEl.textContent='0';
    hint.textContent='CLIC = 1 PASO';
    railOffset=Math.random()*3;
  }
  function tick(dt){
    elapsed+=dt;
    if(player.impact){
      player.impact.age+=dt;
      if(player.impact.age>=impactTime)gameOverEl.hidden=false;
      return;
    }
    let landed=false;
    const move=player.move;
    if(move){
      move.age=Math.min(stepTime,move.age+dt);
      const fraction=move.age/stepTime;
      player.x=move.fromX+(move.x-move.fromX)*fraction;
      player.drawRow=move.fromRow+(move.row-move.fromRow)*fraction;
      if(move.age===stepTime){
        player.row=move.row;
        player.move=null;
        landed=true;
      }
    }else if(laneType(player.row)==='water'){
      player.x+=logSpeed(player.row)*dt;
    }
    if(started){
      const hazard=hazardAt(elapsed);
      if(hazard){die(hazard);return;}
    }
    if(landed)spawnFootfall();
    processMove();
  }
  function frame(now){
    const dt=Math.min((now-last)/1000,.05);
    last=now;
    // Keep fast trains and the player moving in small increments between collision checks.
    const ticks=Math.max(1,Math.ceil(dt*120));
    for(let i=0;i<ticks;i++)tick(dt/ticks);
    updateParticles(dt);
    if(started&&!player.impact){
      cameraRow+=(player.drawRow-cameraRow)*Math.min(1,dt*3.5);
      const nextRail=[player.row,player.row+1,player.row+2,player.row+3].find(r=>laneType(r)==='rail');
      if(nextRail!==undefined&&railState(nextRail,elapsed).red&&elapsed-lastWarningBeep>.72){beep(720,.13);lastWarningBeep=elapsed;}
    }
    render(elapsed);requestAnimationFrame(frame);
  }
  let pointerStart=null;
  canvas.addEventListener('pointerdown',e=>{pointerStart={x:e.clientX,y:e.clientY,id:e.pointerId};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointerup',e=>{if(!pointerStart||e.pointerId!==pointerStart.id)return;const dx=e.clientX-pointerStart.x,dy=e.clientY-pointerStart.y;pointerStart=null;if(Math.abs(dx)>40||Math.abs(dy)>40){if(Math.abs(dx)>Math.abs(dy))step(dx>0?1:-1,0);else step(0,dy>0?-1:1);}else step();});
  canvas.addEventListener('pointercancel',()=>pointerStart=null);
  window.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' ','w','a','s','d'].includes(e.key)){e.preventDefault();if(e.key==='ArrowLeft'||e.key==='a')step(-1,0);else if(e.key==='ArrowRight'||e.key==='d')step(1,0);else step(0,e.key==='ArrowDown'||e.key==='s'?-1:1);}});
  document.getElementById('restart').addEventListener('click',reset);
  document.getElementById('soundButton').addEventListener('click',e=>{sound=!sound;e.currentTarget.textContent=sound?'♪':'×';e.currentTarget.setAttribute('aria-label',sound?'Desactivar sonido':'Activar sonido');});
  document.getElementById('charactersButton').addEventListener('click',()=>{panel.hidden=false;grid.innerHTML='';characters.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.className='character-choice'+(i===characterIndex?' selected':'');b.innerHTML=`<span class="emoji">${c.emoji}</span>${c.name}`;b.addEventListener('click',()=>{characterIndex=i;icon.textContent=c.emoji;panel.hidden=true;beep(500,.1);});grid.append(b);});});
  document.getElementById('closeCharacters').addEventListener('click',()=>panel.hidden=true);
  panel.addEventListener('click',e=>{if(e.target===panel)panel.hidden=true;});
  window.addEventListener('resize',resize);resize();requestAnimationFrame(frame);
})();

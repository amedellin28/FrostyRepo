'use strict';

// Presentation only: the game still resolves every action using its existing rules.
let actionContext=null, actionBusy=false, resultOverlay=null, resultTimer=null, rollTimer=null;
let sfxOn=true;
try{sfxOn=JSON.parse(localStorage.getItem('long-night-sfx')||'true')!==false}catch{}
const sfxSources={select:'sfx/select.mp3',roll:'sfx/roll.mp3',success:'sfx/success.mp3',failure:'sfx/failure.mp3'};
const sfxPlayers={};
function prepareSfx(){for(const [key,src] of Object.entries(sfxSources)){const a=new Audio(src);a.preload='auto';a.volume=.5;sfxPlayers[key]=a}document.addEventListener?.('keydown',feedbackKeydown,true)}
// Stop a previous cue instead of layering the dice rattle over a success/failure sound.
function stopSfx(){for(const a of Object.values(sfxPlayers)){try{a.pause();a.currentTime=0}catch{}}}
function playSfx(key){if(!sfxOn)return;const a=sfxPlayers[key];if(!a)return;stopSfx();try{a.currentTime=0;a.play().catch(()=>{})}catch{}}
function toggleSfx(){sfxOn=!sfxOn;try{localStorage.setItem('long-night-sfx',JSON.stringify(sfxOn))}catch{};if(sfxOn)playSfx('select');else stopSfx();render()}
function sfxControl(){return '<button type="button" class="nav sfx-toggle" data-act="sfx" aria-pressed="'+sfxOn+'" aria-label="'+(sfxOn?'Mute sound effects':'Enable sound effects')+'" title="Sound effects are separate from music">SFX '+(sfxOn?'on':'off')+'</button>'}

const checkStories={
 'Search quietly':['Moving with the snowfall, you recover the outrider’s lantern before the presence notices you.','A branch cracks beneath your boot. The pale presence turns toward the sound, cutting off your search.'],
 'Slip past the dark shapes':['You time your steps between the shifting shadows. The Candle-Eater loses your trail, and you slip through unharmed.','Your boot slides against frozen bark. The Candle-Eater drops from the branches and blocks the road.'],
 'Read the signs of its hunting ground':['You recognize the old hunting tracks and follow a route outside the creature’s reach. No lantern oil is spent.','The tracks lead you into the creature’s hunting ground. Its eyes open in the branches directly above you.'],
 'Study the symbol':['The fractured sun reveals a pattern: this is a thinning of the veil. You carry that knowledge toward the ritual.','The symbol refuses to make sense, and its sight unsettles you. You still record the mark, but lose a little resolve.'],
 'Approach cautiously':['You steady your breathing and recognize a frightened human voice. Edrin emerges with a warning about the well.','The whisper seems to change as you approach. The terror bites into your resolve and corruption rises; you find only the warning on the door.'],
 'Search the pantry':['Behind a warped shelf, you uncover two measures of lantern oil and a healing draught.','You search the ruined shelves, but the stores have already been emptied. Nothing useful remains.'],
 'Climb down in darkness':['You endure the cold descent, holding your nerve. The dark still leaves a small trace of corruption.','The rope twists beneath you and the voices overwhelm your senses. You reach the chamber shaken and more corrupted.'],
 'Hold up the lantern and seal the breach':['The words of the ritual align with the light. The breach contracts, and the voices fall silent.','The ritual breaks before the seal can take hold. The darkness surges through you, and the Hollow Mother advances.'],
 'Listen to the creature’s bargain':['You keep control of the exchange. The creature yields its forbidden knowledge, but the bargain marks you with corruption.','The creature twists your words against you. Its promise turns into a chorus of whispers, and it attacks.'],
 'Attempt to flee':['You find an opening and lead your party out before the creature can strike again.','The creature cuts across your escape route. You are forced to remain in combat.']
};
const choiceStories={
 'Hold the lantern high':'The lantern flares. The creature recoils from the light, and you cross the road before its courage returns.',
 'Raise your lantern':'The light drives the apparition back. Beneath the broken wagon, the lost lantern waits.',
 'Descend with a lit lantern':'The steady flame keeps the immediate darkness at bay as you descend into the flooded chamber.',
 'Read the diary':'The bell keeper’s final warning is yours. The Broken Sun is recorded in your journal.',
 'Accept the mission':'Garran places the dispatch in your hand. Your investigation of Greymire begins.',
 'Promise to search for the outrider':'Edda presses her hands together in quiet gratitude. You have accepted her request.',
 'Return the lost lantern':'Edda recognizes the familiar lantern. You have given her an answer, even if it is not the one she hoped for.',
 'Ask how to survive the road':'Garran tells you to conserve your lantern oil and refuse familiar voices in the dark.',
 'Confront whatever is watching':'You draw your weapon. The Candle-Eater unfolds its limbs and descends toward you.',
 'Challenge the Hollow Mother':'You refuse the invitation and take your stance. The Hollow Mother drops its disguise.',
 'Seal the chamber and return':'You gather the evidence while the lantern holds the last shadows at bay.',
 'Report to the warden':'Garran receives your findings. Your expedition is recorded and your reward granted.',
 'Rest by the hearth':'The fire and a night of safety restore your strength and steady your resolve.',
 'Recover at Veyrholm':'The settlement shelters you again. Your wounds and abilities are restored, but recovery has cost you gold.'
};
function captureState(){
 const p=s?.player;
 return p?{hp:p.hp,resolve:p.resolve,corruption:s.corruption,uses:p.uses,gold:s.gold,oil:s.oil,potions:s.potions,xp:p.xp,level:p.level,party:s.party.length,pets:s.pets.length,quest:s.quest,side:s.side,scene:s.scene,enemy:s.combat?.name||null,enemyHP:s.combat?.hp??null}:null
}
const statChanges=[
 ['hp','HP'],['resolve','Resolve'],['corruption','Corruption'],['uses','Ability uses'],['gold','Gold'],['oil','Lantern oil'],['potions','Draughts'],['xp','XP'],['level','Level'],['party','Companions'],['pets','Owned pets']
];
function difference(before,after,victory){
 if(!before||!after)return [];
 const result=[];
 for(const [key,label] of statChanges){const change=after[key]-before[key];if(Number.isFinite(change)&&change!==0){const beneficial=key==='corruption'?change<0:change>0;result.push({label,value:(change>0?'+':'')+change,tone:beneficial?'gain':'loss'})}}
 if(before.enemy){const hp=after.enemy===before.enemy?after.enemyHP:victory===before.enemy?0:null;if(hp!==null&&hp<before.enemyHP)result.unshift({label:before.enemy+' HP',value:String(hp-before.enemyHP),tone:'gain'})}
 return result;
}
function noteActionEvent(text,type){if(actionContext?.resolving)actionContext.events.push({t:String(text),type})}
function noteActionBlocked(text){if(actionContext?.resolving)actionContext.blocked=String(text)}
function noteCheckOutcome({k,dc,roll,bonus,ok,forced,override}){
 if(!actionContext)return;const label=fullStats[stats.indexOf(k)]+' check';
 const story=checkStories[actionContext.choice.text]?.[ok?0:1]??(ok?'Your approach works, and the expedition moves forward.':'Your approach fails, forcing you to deal with the consequences.');
 actionContext.result={tone:ok?'success':'failure',title:ok?'CHECK PASSED':'CHECK FAILED',rollTitle:ok?'CHECK PASSED':'CHECK FAILED',label,roll,bonus,target:dc,targetLabel:'DC',total:roll+bonus,story,forced,override}
}
function noteAttackOutcome({roll,bonus,target,hit,damage,critical,forced,override,enemyName,attackName}){
 if(!actionContext)return;
 const story=hit?(critical?'A decisive opening! Your strike lands for '+damage+' damage against '+enemyName+'.':attackName+' connects, dealing '+damage+' damage to '+enemyName+'.'):(roll===1?'Your strike goes wide at the worst moment. '+enemyName+' remains beyond your reach.':'Your strike fails to penetrate '+enemyName+'’s defenses.');
 actionContext.result={tone:critical?'critical':hit?'success':'failure',title:critical?'CRITICAL HIT':hit?'HIT':'MISS',rollTitle:critical?'CRITICAL HIT':hit?'HIT':'MISS',naturalRule:roll===20?'Natural 20: automatic hit':roll===1?'Natural 1: automatic miss':'',label:attackName,roll,bonus,target,targetLabel:'AC',total:roll+bonus,story,forced,override}
}
function noteVictory(enemy){if(actionContext)actionContext.victory=enemy}
function checkUsesDice(c){return stats.includes(c.tag)||['Attack','Ability'].includes(c.tag)}
function clearPresentation(){
 clearTimeout(resultTimer);clearInterval(rollTimer);
 if(resultOverlay){resultOverlay.remove();resultOverlay=null}
 app.removeAttribute('inert');
}
function pulseOverlay(c,rolling){
 clearPresentation();const node=document.createElement('section');
 node.className='result-overlay';node.setAttribute('role','status');node.setAttribute('aria-live','polite');
 node.innerHTML='<div class="result-float rolling" aria-label="Rolling d20"><div class="result-mini-label">'+safe(c.text)+'</div><div class="roll-die rolling-die"><span id="spinningDie">◆</span></div><div class="result-headline">ROLLING D20</div><div class="small">The dice decide your fate…</div></div>';
 document.body.append(node);resultOverlay=node;app.setAttribute('inert','');
 if(rolling&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches){
  const faces=[7,13,2,17,5,19,9,12];let i=0;rollTimer=setInterval(()=>{const f=node.querySelector('#spinningDie');if(f)f.textContent=faces[i++%faces.length]},75)
 }
}
function resultIcon(tone){return tone==='failure'?'×':tone==='critical'||tone==='victory'?'✦':tone==='success'?'✓':'◆'}
function formattedTotal(r){
 if(r.roll===undefined)return '';
 // The arithmetic never changes to fit a special rule or forced sandbox outcome.
 const meets=Number(r.total)>=Number(r.target),comparison=meets?'≥':'&lt;';
 return '<div class="result-math"><span class="roll-label">D20</span><strong>'+safe(r.roll)+'</strong><span>'+safe(sign(r.bonus))+' modifier</span><span class="equation">= <b>'+safe(r.total)+'</b></span><span class="target-label">'+comparison+' '+safe(r.targetLabel)+' '+safe(r.target)+'</span></div>'+
 (r.naturalRule?'<div class="result-rule">'+safe(r.naturalRule)+'</div>':'')+
 (r.rollTitle&&r.rollTitle!==r.title?'<div class="result-rule">Your roll: '+safe(r.rollTitle.toLowerCase())+'</div>':'')
}
function outcomeEffects(r){return (r.changes?.length?'<div class="effect-chips">'+r.changes.map(x=>'<span class="effect-chip '+x.tone+'"><b>'+safe(x.value)+'</b> '+safe(x.label)+'</span>').join('')+'</div>':'')}
function focusFeedbackTarget(fallback){
 const card=document.querySelector?.('.outcome-card');
 const target=card||document.querySelector?.('.action:not([disabled])')||fallback||document.querySelector?.('nav .active')||document.querySelector?.('[data-act="continue"]');
 target?.focus?.({preventScroll:true});
 // The player's last action can have been below the fold. Keep the result heading
 // clear of the sticky navigation rather than leaving half of the card offscreen.
 const rect=card?.getBoundingClientRect?.();
 const headerBottom=Math.max(0,document.querySelector?.('.top')?.getBoundingClientRect?.().bottom||0);
 if(rect&&(rect.top<headerBottom+12||rect.top>window.innerHeight-100)){
  card.scrollIntoView?.({block:'start',behavior:'instant'});
 }
}
function dismissOutcome(){
 if(!resultOverlay?.classList.contains('revealed'))return;
 clearPresentation();actionBusy=false;app.removeAttribute('aria-busy');focusFeedbackTarget()
}
function showResultOverlay(r,keyboard=false){
 clearPresentation();
 const node=document.createElement('section');node.className='result-overlay revealed';node.setAttribute('role','dialog');node.setAttribute('aria-modal','true');node.setAttribute('aria-labelledby','resultHeadline');node.setAttribute('aria-describedby','resultStory');
 node.innerHTML='<div class="result-float tone-'+safe(r.tone)+'"><div class="result-mini-label">'+safe(r.choice||r.label)+'</div><div class="result-medallion"><span>'+safe(r.roll===undefined?resultIcon(r.tone):r.roll)+'</span></div><div class="result-headline" id="resultHeadline"><span class="result-emblem" aria-hidden="true">'+resultIcon(r.tone)+'</span> '+safe(r.title)+'</div>'+(r.roll!==undefined?formattedTotal(r):'')+(r.forced?'<div class="dev-adjusted">TEST ROLL'+(r.override?' · outcome overridden':'')+'</div>':'')+'<p id="resultStory">'+safe(r.story)+'</p>'+outcomeEffects(r)+'<button type="button" class="result-dismiss">Continue <span aria-hidden="true">↵</span></button></div>';
 document.body.append(node);resultOverlay=node;app.setAttribute('inert','');
 const dismiss=node.querySelector('.result-dismiss');
 dismiss?.addEventListener('click',dismissOutcome);dismiss?.focus?.({preventScroll:true});
 node.addEventListener('click',e=>{if(e.target===node)dismissOutcome()});
 // Keyboard interaction and focus-sensitive reading are never time-limited.
 // Pointer users can keep playing quickly; the result stays in the adventure below.
 if(!keyboard)resultTimer=setTimeout(dismissOutcome,r.tone==='victory'||r.tone==='critical'?2500:1950);
 node.addEventListener('keydown',e=>{if(e.key==='Tab'||e.key==='ArrowDown'||e.key==='ArrowUp')clearTimeout(resultTimer)});
}
function outcomeHTML(){
 const r=s?.lastOutcome;if(!r)return '';
 const tone=['success','failure','critical','victory','choice'].includes(r.tone)?r.tone:'choice';
 return '<section class="outcome-card tone-'+tone+'" role="status" aria-label="Last action outcome" tabindex="-1">'+
 '<div class="outcome-top"><span class="outcome-mark" aria-hidden="true">'+resultIcon(tone)+'</span><div class="outcome-heading"><strong>'+safe(r.title)+'</strong><span>'+safe(r.choice||r.label)+'</span></div>'+(r.roll!==undefined?'<span class="outcome-d20">D20 <b>'+safe(r.roll)+'</b></span>':'')+'</div>'+
 (r.roll!==undefined?formattedTotal(r):'')+(r.forced?'<span class="dev-adjusted">TEST ROLL'+(r.override?' · outcome overridden':'')+'</span>':'')+
 '<p class="outcome-narrative">'+safe(r.story)+'</p>'+outcomeEffects(r)+
 (r.events?.length?'<details class="outcome-events"><summary>Action details</summary><ul>'+r.events.map(e=>'<li class="'+safe(e.type)+'">'+safe(e.t)+'</li>').join('')+'</ul></details>':'')+'</section>'
}
function finalizeOutcome(ctx){
 if(!s||screen!=='game')return null;
 const after=captureState(),before=ctx.before,c=ctx.choice;
 let r=ctx.result?{...ctx.result}:null;
 const level=after.level>before.level,questDone=after.quest==='complete'&&before.quest!=='complete',sideDone=after.side==='complete'&&before.side!=='complete';
 if(ctx.blocked){r={tone:'failure',title:'ACTION BLOCKED',label:c.text,story:ctx.blocked}}
 else if(ctx.victory){const baseStory=r?.story?r.story+' ':'';r={...(r||{}),tone:'victory',title:'VICTORY',label:ctx.victory+' defeated',story:baseStory+ctx.victory+' falls. Your expedition earns its reward.'+(level?' You ascend to level '+after.level+'!':'')}}
 else if(after.scene==='defeat'&&before.scene!=='defeat'){r={...(r||{}),tone:'failure',title:'DEFEATED',label:c.text,story:(r?.story?r.story+' ':'')+'Your last strength fails. You may recover at Veyrholm.'}}
 else if(!r&&(questDone||sideDone||level)){r={tone:'victory',title:questDone?'CHAPTER COMPLETE':sideDone?'QUEST COMPLETE':'LEVEL UP',label:c.text,story:choiceStories[c.text]||ctx.events.find(x=>x.type==='good')?.t||'Your expedition has made meaningful progress.'}}
 if(!r){
  const important=ctx.events.find(x=>x.type==='good'&&!/^You spend/.test(x.t));
  const combatStart=!before.enemy&&after.enemy;
  const story=choiceStories[c.text]||important?.t||(combatStart?after.enemy+' confronts you. Combat has begun.':before.scene!==after.scene?'You make your way to '+scenes[after.scene].title+'.':c.tag==='Guard'?'You brace yourself for the next strike.':ctx.events[0]?.t||'Your decision has been carried out.');
  r={tone:important&&!combatStart?'success':'choice',title:combatStart?'ENCOUNTER STARTED':important?'ACTION COMPLETE':'CHOICE MADE',label:c.text,story}
 }
 const events=ctx.events.filter(e=>!e.t.includes(' check: ')&&e.t!==r.story);
 r.choice=c.text;r.changes=difference(before,after,ctx.victory);r.events=events.slice(0,8);
 s.lastOutcome=r;return r;
}
function performChoice(c,button){
 if(!c||actionBusy)return;
 const keyboard=!!button?.matches?.(':focus-visible'),isRoll=checkUsesDice(c),ctx={choice:c,before:captureState(),events:[],result:null,victory:null,blocked:null,resolving:false};
 actionBusy=true;actionContext=ctx;
 button?.classList?.add('decision-picked');app.setAttribute('aria-busy','true');
 const execute=()=>{
  clearInterval(rollTimer);ctx.resolving=true;
  let outcome=null;
  try{c.run();if(devMode&&screen==='title')leaveDev();else outcome=finalizeOutcome(ctx)}catch(err){actionBusy=false;clearPresentation();app.removeAttribute('aria-busy');console.error(err);notify('This action could not be completed. See the browser console.')}
  finally{ctx.resolving=false;actionContext=null;save();render()}
  if(outcome&&(isRoll||outcome.tone==='victory'||outcome.tone==='critical'||outcome.tone==='failure'||(tab!=='adventure'&&outcome.tone==='success'))){
   playSfx(outcome.tone==='failure'?'failure':'success');showResultOverlay(outcome,keyboard);
  }else{
   clearPresentation();actionBusy=false;app.removeAttribute('aria-busy');
   if(outcome?.tone==='success')playSfx('success')
  }
 };
 if(isRoll){playSfx('roll');pulseOverlay(c,true);const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;setTimeout(execute,reduce?40:650)}
 else{playSfx('select');execute()}
}
function closeOutcomeEarly(){dismissOutcome()}

// Developer tools are an isolated, temporary test session. No production save is written.
let devMode=false,devOpen=false,devReturn=null,devScene='hub',devEnemy='Candle-Eater',devNextRoll='normal';
const devEnemyOptions={'Candle-Eater':['road','greymire','hub'],'Road Wraith':['woods','woodsFound','hub'],'The Hollow Mother':['crypt','cryptVictory','greymire']};
function devButton(){return '<button type="button" class="nav dev-toggle" data-act="dev-open" aria-haspopup="dialog" aria-expanded="'+devOpen+'" title="Open developer test tools">'+(devMode?'DEV MODE':'Dev tools')+'</button>'}
function devBanner(){return devMode?'<div class="dev-banner"><span><b>DEVELOPER SANDBOX</b> · Temporary test state; normal save protected'+(devNextRoll!=='normal'?' · Next roll: '+safe(devNextRoll):'')+'</span><div>'+devButton()+' <button type="button" class="nav" data-act="dev-exit">Exit sandbox</button></div></div>':''}
function devFixture(){
 const d={name:'Test Hunter',race:'Human',class:'Fighter',background:'Outrider',relic:'Wick of Embers',base:[15,14,13,12,10,8],abilityMethod:'array'},hp=maxHP(d);
 return {version:1,player:{...d,hp,maxHP:hp,resolve:10,maxResolve:10,ac:armor(d),uses:3,xp:0,level:3},scene:'hub',gold:100,oil:20,potions:10,corruption:0,party:[],pets:[],activePet:null,quest:'not started',side:'not started',flags:{},log:[],combat:null,ending:null}
}
function enterDev(useCurrent=true){
 if(devMode)return;save();
 devReturn={s,screen,tab};const base=useCurrent?(screen==='game'?s:getSave()):null;
 s=base?JSON.parse(JSON.stringify(base)):devFixture();
 s.lastOutcome=null;devMode=true;devOpen=true;devScene=s.scene;devNextRoll='normal';screen='game';tab='adventure';render()
}
function leaveDev(){if(!devMode){devOpen=false;render();return}const back=devReturn;devMode=false;devOpen=false;devNextRoll='normal';devReturn=null;s=back?.s??null;screen=back?.screen||'title';tab=back?.tab||'adventure';render();window.scrollTo(0,0)}
function devJump(scene){
 if(!devMode||!scenes[scene])return;
 s.combat=null;s.lastOutcome=null;if(s.player.hp===0&&scene!=='defeat')s.player.hp=s.player.maxHP;
 if(['road','greymire','tower','towerClue','house','houseClue','well','crypt','cryptVictory'].includes(scene))s.quest='active';
 if(scene==='towerClue')s.flags.bell=true;
 if(scene==='houseClue')s.flags.house=true;
 if(scene==='woods')s.side='active';
 if(scene==='woodsFound')s.side='found';
 if(scene==='return'){s.quest='resolved';s.ending=s.ending||'sealed'}
 if(scene==='finale'){s.quest='complete';s.ending=s.ending||'sealed'}
 if(scene==='defeat')s.player.hp=0;
 devOpen=false;move(scene);
}
function devSpawn(){
 if(!devMode||!devEnemyOptions[devEnemy])return;const [scene,win,lose]=devEnemyOptions[devEnemy];
 s.combat=null;s.lastOutcome=null;s.player.hp=Math.max(1,s.player.hp);if(scene==='woods')s.side='active';else s.quest='active';
 s.scene=scene;devOpen=false;tab='adventure';const e=devEnemy==='Candle-Eater'?swarm:devEnemy==='Road Wraith'?wraith:hollow;
 beginCombat(e,win,lose);window.scrollTo(0,0)
}
function playerRoll({bonus,target,attack=false}){
 // Enemy and ally rolls are untouched; this override consumes one player d20 in sandbox only.
 if(!devMode||devNextRoll==='normal')return {roll:die(20),forced:false,override:null};
 const mode=devNextRoll;devNextRoll='normal';let result,override=null;
 if(mode==='pass'||mode==='fail'){
  const desired=mode==='pass';
  const test=n=>attack?(n===20||(n!==1&&n+bonus>=target)):n+bonus>=target;
  const legal=Array.from({length:20},(_,i)=>i+1).filter(n=>test(n)===desired);
  if(legal.length)result=legal[Math.floor((legal.length-1)/2)];else{result=desired?20:1;override=desired}
 }else result=Math.max(1,Math.min(20,Number(mode)||1));
 return {roll:result,forced:true,override}
}
function devOption(value,label,selected){return '<option value="'+safe(value)+'" '+(String(value)===String(selected)?'selected':'')+'>'+safe(label)+'</option>'}
function devField(name,label,value,min,max){return '<label class="dev-field">'+safe(label)+'<input type="number" min="'+min+'" max="'+max+'" step="1" value="'+safe(value)+'" data-dev-number="'+safe(name)+'"></label>'}
function devToolsHTML(){
 if(!devOpen)return '';
 const base='<div class="dev-dialog-backdrop" role="dialog" aria-modal="true" aria-label="Developer tools"><section class="dev-dialog"><header class="dev-dialog-head"><div><div class="eyebrow">TEST ENVIRONMENT</div><h2>Developer tools</h2></div><button type="button" class="btn ghost" data-act="dev-close" aria-label="Close developer tools">×</button></header>';
 if(!devMode)return base+'<p>Create a temporary test copy of your game or start a fresh test hunter. Changes never touch your normal saved adventure.</p><div class="dev-actions"><button class="btn primary" data-act="dev-start">Copy adventure into sandbox</button><button class="btn ghost" data-act="dev-fresh">Start fresh sandbox</button></div></section></div>';
 const p=s.player,rolls=[['normal','Normal random roll'],['pass','Force next check / attack to pass'],['fail','Force next check / attack to fail'],['20','Natural 20'],['1','Natural 1'],...Array.from({length:18},(_,i)=>[String(i+2),'Fixed d20: '+(i+2)])];
 return base+'<div class="dev-status">Sandbox active. Changes are temporary. <b>Normal save protected.</b></div>'+
 '<div class="dev-section"><h3>Jump to a scene</h3><p class="small">The scene jump clears any current encounter.</p><div class="dev-control-line"><select aria-label="Target scene" data-dev-select="scene">'+Object.entries(scenes).map(([id,scene])=>devOption(id,scene.title+(Object.values(scenes).filter(other=>other.title===scene.title).length>1?' — '+(scene.area||id):''),devScene)).join('')+'</select><button class="btn primary" data-act="dev-jump">Jump</button></div>'+
 '<div class="dev-control-line"><select aria-label="Combat encounter" data-dev-select="enemy">'+Object.keys(devEnemyOptions).map(n=>devOption(n,n,devEnemy)).join('')+'</select><button class="btn" data-act="dev-spawn">Start combat</button></div></div>'+
 '<div class="dev-section"><h3>Next player roll</h3><select aria-label="Force next player roll" data-dev-select="roll">'+rolls.map(([id,label])=>devOption(id,label,devNextRoll)).join('')+'</select><p class="small">Applies once to the next player ability check or attack. Enemy and companion rolls stay random.</p></div>'+
 '<div class="dev-section"><h3>Character & supplies</h3><div class="dev-grid">'+
 '<label class="dev-field">Class<select data-dev-select="class" aria-label="Test class">'+Object.keys(classes).map(n=>devOption(n,n,p.class)).join('')+'</select></label>'+
 '<label class="dev-field">Race<select data-dev-select="race" aria-label="Test race">'+Object.keys(races).map(n=>devOption(n,n,p.race)).join('')+'</select></label>'+
 devField('hp','Health',p.hp,0,p.maxHP)+devField('resolve','Resolve',p.resolve,0,p.maxResolve)+devField('corruption','Corruption',s.corruption,0,100)+devField('gold','Gold',s.gold,0,9999)+devField('oil','Lantern oil',s.oil,0,999)+devField('potions','Healing draughts',s.potions,0,999)+
 '</div><div class="dev-actions"><button class="btn" data-act="dev-refill">Refill all resources</button><button class="btn" data-act="dev-party">Add all companions & pets</button><button class="btn" data-act="dev-xp">Grant 300 XP</button></div></div>'+
 '<div class="dev-section"><h3>Quest state</h3><div class="dev-grid"><label class="dev-field">Main quest<select data-dev-select="quest">'+['not started','active','resolved','complete'].map(n=>devOption(n,n,s.quest)).join('')+'</select></label><label class="dev-field">Side quest<select data-dev-select="side">'+['not started','active','found','complete'].map(n=>devOption(n,n,s.side)).join('')+'</select></label></div>'+
 '<div class="dev-flags">'+[['bell','Broken Sun clue'],['house','House searched'],['survivor','Survivor found'],['lit','Lantern lit for ritual']].map(([id,l])=>'<label><input type="checkbox" data-dev-flag="'+id+'" '+(s.flags[id]?'checked':'')+'> '+l+'</label>').join('')+'</div></div>'+
 '<div class="dev-actions dev-footer"><button class="btn primary" data-act="dev-close">Return to test adventure</button><button class="btn danger" data-act="dev-reset">Reset test hunter</button><button class="btn ghost" data-act="dev-exit">Exit sandbox</button></div></section></div>'
}
function syncDevDialogFocus(previous=null,scrollTop=0){
 const panel=document.querySelector?.('.dev-dialog');if(!panel)return;
 const backdrop=panel.parentElement;
 if(app.children)for(const child of app.children)if(child!==backdrop)child.setAttribute('inert','');
 panel.scrollTop=scrollTop;
 const match=previous&&Array.from(panel.querySelectorAll('button, select, input')).find(el=>Object.entries(previous).every(([k,v])=>el.dataset[k]===v));
 (match||panel.querySelector('[data-act="dev-close"]'))?.focus?.({preventScroll:true})
}
function refreshDevDialog(el=document.activeElement){
 const panel=document.querySelector?.('.dev-dialog'),scrollTop=panel?.scrollTop||0;
 const previous=el?.dataset&&Object.keys(el.dataset).length?{...el.dataset}:null;
 render();syncDevDialogFocus(previous,scrollTop)
}
function feedbackKeydown(e){
 if(e.key==='Escape'&&devOpen&&!actionBusy){e.preventDefault();e.stopImmediatePropagation();devAction('dev-close');return}
 if(e.key!=='Tab')return;
 const modal=resultOverlay?.classList.contains('revealed')?resultOverlay:devOpen?document.querySelector?.('.dev-dialog'):null;
 if(!modal)return;
 if(modal===resultOverlay)clearTimeout(resultTimer);
 const controls=Array.from(modal.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex="0"]'));
 if(!controls.length)return;
 const first=controls[0],last=controls.at(-1),active=document.activeElement;
 if(e.shiftKey&&(active===first||!modal.contains(active))){e.preventDefault();last.focus()}
 else if(!e.shiftKey&&(active===last||!modal.contains(active))){e.preventDefault();first.focus()}
}
function devChange(el){
 if(!devMode)return;
 const d=el.dataset;
 if(d.devSelect){
  const v=el.value;switch(d.devSelect){case'scene':devScene=v;return;case'enemy':devEnemy=v;return;case'roll':devNextRoll=v;refreshDevDialog(el);return;case'class':if(classes[v])s.player.class=v;break;case'race':if(races[v])s.player.race=v;break;case'quest':s.quest=v;refreshDevDialog(el);return;case'side':s.side=v;refreshDevDialog(el);return}
  s.player.maxHP=maxHP(s.player)+(s.player.level>=4?6:0);s.player.hp=s.player.maxHP;s.player.ac=armor(s.player);s.player.uses=3;refreshDevDialog(el)
 }else if(d.devNumber){
  const old=['hp','resolve'].includes(d.devNumber)?s.player[d.devNumber]:s[d.devNumber];if(!String(el.value).trim()||!Number.isFinite(Number(el.value))){el.value=old;return}const n=Number(el.value);const value=Math.max(Number(el.min),Math.min(Number(el.max),Math.round(n)));if(['hp','resolve'].includes(d.devNumber))s.player[d.devNumber]=value;else if(['corruption','gold','oil','potions'].includes(d.devNumber))s[d.devNumber]=value;el.value=value
 }else if(d.devFlag){s.flags[d.devFlag]=el.checked;refreshDevDialog(el)}
}
function devAction(act){
 switch(act){
 case'dev-open':if(devMode)devScene=s.scene;devOpen=true;render();syncDevDialogFocus();break;
 case'dev-close':devOpen=false;render();document.querySelector?.('[data-act="dev-open"]')?.focus?.({preventScroll:true});break;
 case'dev-start':enterDev(true);syncDevDialogFocus();break;
 case'dev-fresh':enterDev(false);syncDevDialogFocus();break;
 case'dev-jump':devJump(devScene);break;
 case'dev-spawn':devSpawn();break;
 case'dev-exit':leaveDev();break;
 case'dev-reset':if(devMode){s=devFixture();devScene='hub';devNextRoll='normal';refreshDevDialog()}break;
 case'dev-refill':if(devMode){s.player.hp=s.player.maxHP;s.player.resolve=s.player.maxResolve;s.player.uses=3;s.gold=Math.max(s.gold,100);s.oil=Math.max(s.oil,20);s.potions=Math.max(s.potions,10);s.party.forEach(p=>p.hp=p.maxHP);recoverPets();s.corruption=0;refreshDevDialog()}break;
 case'dev-party':if(devMode){s.party=companions.map(p=>({...p,maxHP:p.hp}));s.pets=pets.map(p=>({...p,maxHP:p.hp}));s.activePet=s.activePet||s.pets[0].id;refreshDevDialog()}break;
 case'dev-xp':if(devMode){give(300,0);refreshDevDialog()}break;
 }
}

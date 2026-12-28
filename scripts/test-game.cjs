#!/usr/bin/env node
'use strict';

// No dependencies: load the same classic scripts as the deployed HTML in a VM.
// The DOM and audio doubles exercise rendering and event dispatch, not browser layout,
// actual sound playback, assistive technology, or hosting infrastructure.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
const files = ['feedback.js', 'game.js'];
const codes = files.map(file => fs.readFileSync(path.join(dist, file), 'utf8'));
const SAVE = 'long-night-v1';

function harness(previous = {}, seed = 42) {
  const storage = new Map(Object.entries(previous));
  const timeouts = new Map();
  const errors = [];
  const random = [];
  let nextTimer = 1, state = seed >>> 0;
  const maths = Object.create(Math);
  maths.random = () => {
    if (random.length) return random.shift();
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
  class Element {
    constructor(tag = '') {
      this.tagName = tag.toUpperCase();
      this.className = '';
      this.dataset = {};
      this.style = {};
      this.children = [];
      this.attributes = new Map();
      this.events = {};
      this.innerHTML = '';
      this.classList = {
        add: (...names) => { this.className = [...new Set([...this.className.split(/\s+/), ...names])].join(' '); },
        contains: name => this.className.split(/\s+/).includes(name),
        remove: (...names) => { this.className = this.className.split(/\s+/).filter(n => !names.includes(n)).join(' '); },
      };
    }
    setAttribute(name, value) { this.attributes.set(name, String(value)); }
    getAttribute(name) { return this.attributes.get(name) ?? null; }
    removeAttribute(name) { this.attributes.delete(name); }
    addEventListener(name, handler) { (this.events[name] ||= []).push(handler); }
    dispatch(name, event) { for (const fn of this.events[name] || []) fn(event); }
    remove() { this.removed = true; }
    append(...nodes) { this.children.push(...nodes); }
    insertAdjacentHTML(_position, markup) { this.innerHTML += markup; }
    querySelector() { return null; }
    querySelectorAll() { return []; }
    matches() { return false; }
    closest() { return this; }
    focus() {}
    scrollIntoView() {}
    getBoundingClientRect() { return {left: 0, top: 0, bottom: 10, width: 10, height: 10}; }
  }
  const app = new Element('div');
  let body = new Element('body');
  const document = {
    body,
    querySelector: selector => selector === '#app' ? app : null,
    querySelectorAll: () => [],
    createElement: tag => new Element(tag),
    addEventListener: (...args) => body.addEventListener(...args),
  };
  class Audio {
    constructor(src = '') { this.src = src; this.paused = true; this.currentTime = 0; this.volume = 1; }
    play() { this.paused = false; return Promise.resolve(); }
    pause() { this.paused = true; }
  }
  const setTimeout = fn => { const id = nextTimer++; timeouts.set(id, fn); return id; };
  const clearTimeout = id => timeouts.delete(id);
  const window = {
    scrollTo() {}, addEventListener() {},
    matchMedia: () => ({matches: true, addEventListener() {}, removeEventListener() {}}),
    innerWidth: 1280, innerHeight: 900,
  };
  const localStorage = {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: key => storage.delete(key),
  };
  const context = vm.createContext({
    console: {...console, error: (...args) => errors.push(args.map(String).join(' '))},
    document, window, localStorage, Audio, Math: maths,
    setTimeout, clearTimeout, setInterval: () => nextTimer++, clearInterval() {},
    requestAnimationFrame: fn => setTimeout(fn), cancelAnimationFrame: clearTimeout,
    performance: {now: () => 0}, URL,
  });
  const run = source => vm.runInContext(source, context, {filename: 'test-evaluation.js'});
  codes.forEach((code, i) => vm.runInContext(code, context, {filename: files[i]}));
  function flush() {
    for (let i = 0; timeouts.size; i++) {
      assert.ok(i < 200, 'timers must settle');
      const [id, callback] = timeouts.entries().next().value;
      timeouts.delete(id);
      callback();
    }
    assert.deepEqual(errors, [], 'No game console errors');
    assert.equal(run('actionBusy'), false, 'Action lock released after result');
  }
  function json(expression) { return JSON.parse(run('JSON.stringify(' + expression + ')')); }
  function start(name = 'Regression Hunter', charClass = 'Fighter', race = 'Human', relic = 'Wick of Embers') {
    run(`screen='create';draft.name=${JSON.stringify(name)};draft.class=${JSON.stringify(charClass)};draft.race=${JSON.stringify(race)};draft.relic=${JSON.stringify(relic)};switchAbilityMethod('array');start()`);
    assert.equal(run('screen'), 'game');
    assert.equal(run('s.player.name'), name);
  }
  function click(act) {
    const button = new Element('button');
    button.dataset.act = act;
    app.dispatch('click', {target: button});
    flush();
  }
  function choose(name) {
    const choices = json('renderedChoices.map(c=>c.text)');
    const i = choices.findIndex(c => c === name || c.startsWith(name));
    assert.ok(i !== -1, `Missing choice "${name}" in ${choices.join(', ')}`);
    click('choice:' + i);
  }
  function force(mode) { run('devNextRoll=' + JSON.stringify(String(mode))); }
  function sandbox(scene) {
    run('enterDev(false)');
    if (scene) run('devJump(' + JSON.stringify(scene) + ')');
    assert.equal(run('devMode'), true);
  }
  return {run, json, app, storage, start, click, choose, force, sandbox, flush,
    rng(...values) { random.push(...values); }, setRandom(d20) { random.push((d20 - .5) / 20); }};
}

const results = [];
function test(name, fn) {
  try { fn(); results.push({name, pass: true}); console.log('PASS  ' + name); }
  catch (error) { results.push({name, pass: false}); console.error('FAIL  ' + name + '\n' + error.stack); }
}

test('All ability methods, ranges, assignment, and point-buy budget', () => {
  const h = harness();
  h.run("screen='create';render()");
  assert.match(h.app.innerHTML, /Ability scores/);
  assert.equal(h.run('abilityReady()'), false);
  h.rng(0, .2, .4, .8);
  h.run('rollAbility(1)');
  assert.deepEqual(h.json('generation.rolls[0]'), {dice: [1, 2, 3, 5], low: 0, total: 10});
  h.run('rollAbility(99)');
  assert.equal(h.run('generation.rolls.length'), 6);
  assert.equal(h.run('abilityReady()'), true);
  const rolled = h.json('abilityBase()');
  h.run('assignAbility(0,5)');
  assert.equal(h.run('abilityBase()[0]'), rolled[5]);
  assert.equal(h.run('abilityBase()[5]'), rolled[0]);
  assert.equal(h.run('generation.rolls.every(r=>r.total===r.dice.reduce((a,b)=>a+b,0)-Math.min(...r.dice)&&r.total>=3&&r.total<=18)'), true);
  h.run("switchAbilityMethod('manual');setManual(0,'19');setManual(1,'2');setManual(2,'10.5');setManual(3,'')");
  assert.deepEqual(h.json('abilityBase()'), [null, null, null, null, null, null]);
  h.run("[3,18,10,14,12,8].forEach((v,i)=>setManual(i,String(v)))");
  assert.equal(h.run('abilityReady()'), true);
  h.run("switchAbilityMethod('array');assignAbility(0,5)");
  assert.deepEqual(h.json('abilityBase()'), [8, 14, 13, 12, 10, 15]);
  h.run("switchAbilityMethod('buy');for(let i=0;i<3;i++)for(let j=0;j<7;j++)adjustPoint(i,1)");
  assert.deepEqual(h.json('abilityBase()'), [15,15,15,8,8,8]);
  assert.equal(h.run('remainingPoints()'), 0);
  assert.equal(h.run('abilityReady()'), true);
  h.run('adjustPoint(3,1);adjustPoint(0,1);adjustPoint(5,-1)');
  assert.deepEqual(h.json('abilityBase()'), [15,15,15,8,8,8]);
  h.run('resetPoints()');
  assert.equal(h.run('remainingPoints()'), 27);
  assert.equal(h.run('abilityReady()'), false);
});

test('Character creation, racial bonuses, relics, and persistent save', () => {
  const h = harness();
  h.start('Elven Scholar', 'Wizard', 'Elf', 'Wardstone');
  assert.deepEqual(h.json('score(s.player)'), [15,16,13,12,11,8]);
  assert.equal(h.run('s.player.maxResolve'), 12);
  assert.equal(h.run('s.player.ac'), 12);
  assert.equal(h.run('s.oil'), 4);
  assert.equal(h.run('s.gold'), 15);
  const saved = h.storage.get(SAVE);
  assert.ok(saved);
  const restored = harness({[SAVE]:saved});
  restored.click('continue');
  assert.equal(restored.run("s.player.name"), 'Elven Scholar');
  assert.deepEqual(restored.json('s'), JSON.parse(saved));
  const old = JSON.parse(saved);
  delete old.pets; delete old.activePet;
  const migration = harness({[SAVE]:JSON.stringify(old)});
  migration.click('continue');
  assert.deepEqual(migration.json('s.pets'), []);
  assert.equal(migration.run('s.activePet'), null);
});

test('Sandbox copy/fresh, one-shot override, and original save isolation', () => {
  const h = harness();
  h.start();
  h.run("move('tavern');recruit('maera');move('stable');adoptPet('wolf');s.player.hp-=3;save();openTab('journal')");
  const original = h.storage.get(SAVE);
  const snapshot = h.json('s');
  h.run('enterDev(true)');
  assert.equal(h.run('s.player.name'), 'Regression Hunter');
  h.run("s.gold=900;s.party[0].hp=1;s.pets[0].hp=1;s.flags.bell=true;save()");
  assert.equal(h.storage.get(SAVE), original);
  h.run('devAction("dev-party");devAction("dev-refill");devAction("dev-xp")');
  assert.equal(h.run('s.party.length'), 4);
  assert.equal(h.run('s.pets.length'), 5);
  assert.equal(h.run('s.player.level'), 4);
  h.run('devJump("road")');
  h.force('pass');
  h.choose('Slip past the dark shapes');
  assert.equal(h.run('s.scene'), 'greymire');
  assert.equal(h.run('s.lastOutcome.forced'), true);
  assert.equal(h.run('devNextRoll'), 'normal');
  assert.equal(h.run('playerRoll({bonus:0,target:10}).forced'), false);
  h.force('20');
  assert.equal(h.run('playerRoll({bonus:0,target:30}).roll'), 20);
  assert.equal(h.run('devNextRoll'), 'normal');
  h.run('leaveDev()');
  assert.deepEqual(h.json('s'), snapshot);
  assert.equal(h.run('tab'), 'journal');
  assert.equal(h.storage.get(SAVE), original);
  h.force('20');
  assert.equal(h.run('playerRoll({bonus:0,target:10}).forced'), false);
  h.run('enterDev(false)');
  assert.notEqual(h.run('s.player.name'), 'Regression Hunter');
  h.run('leaveDev()');
  assert.deepEqual(h.json('s'), snapshot);
  assert.equal(h.storage.get(SAVE), original);
});

const checks = [
  ['woods','Search quietly', h => {assert.equal(h.run('s.scene'),'woodsFound');assert.equal(h.run('s.side'),'found');},h => assert.equal(h.run('s.combat.name'),'Road Wraith')],
  ['road','Slip past the dark shapes', h => assert.equal(h.run('s.scene'),'greymire'),h => assert.equal(h.run('s.combat.name'),'Candle-Eater')],
  ['road','Read the signs of its hunting ground', h => {assert.equal(h.run('s.scene'),'greymire');assert.equal(h.run('s.oil'),20);},h => assert.equal(h.run('s.combat.name'),'Candle-Eater')],
  ['tower','Study the symbol', h => {assert.equal(h.run('s.scene'),'towerClue');assert.equal(h.run('s.flags.bell'),true);},h => {assert.equal(h.run('s.scene'),'towerClue');assert.equal(h.run('s.player.resolve'),9);}],
  ['house','Approach cautiously', h => {assert.equal(h.run('s.flags.survivor'),true);assert.equal(h.run('s.scene'),'houseClue');},h => {assert.equal(h.run('s.scene'),'houseClue');assert.equal(h.run('s.corruption'),7);assert.equal(h.run('s.player.resolve'),8);}],
  ['house','Search the pantry', h => {assert.equal(h.run('s.oil'),22);assert.equal(h.run('s.potions'),11);},h => {assert.equal(h.run('s.oil'),20);assert.equal(h.run('s.potions'),10);}],
  ['well','Climb down in darkness', h => {assert.equal(h.run('s.scene'),'crypt');assert.equal(h.run('s.corruption'),5);},h => {assert.equal(h.run('s.scene'),'crypt');assert.equal(h.run('s.corruption'),12);assert.equal(h.run('s.player.resolve'),7);}],
  ['crypt','Hold up the lantern and seal the breach', h => {assert.equal(h.run('s.scene'),'return');assert.equal(h.run('s.ending'),'sealed');}, h => {assert.equal(h.run('s.combat.name'),'The Hollow Mother');assert.equal(h.run('s.corruption'),10);}],
  ['crypt','Listen to the creature’s bargain', h => {assert.equal(h.run('s.scene'),'return');assert.equal(h.run('s.ending'),'bargain');assert.equal(h.run('s.corruption'),18);}, h => {assert.equal(h.run('s.combat.name'),'The Hollow Mother');assert.equal(h.run('s.corruption'),10);}],
  ['combat','Attempt to flee', h => {assert.equal(h.run('s.scene'),'hub');assert.equal(h.run('s.combat'),null);}, h => assert.equal(h.run('s.combat.name'),'Candle-Eater')],
];
for (const [scene, description, success, failure] of checks) {
  for (const [mode, expected, outcome] of [['pass','CHECK PASSED',success],['fail','CHECK FAILED',failure]]) {
    test(description + ' — ' + mode, () => {
      const h = harness();
      h.sandbox(scene === 'combat' ? 'road' : scene);
      if (scene === 'combat') h.run("devEnemy='Candle-Eater';devSpawn()");
      h.force(mode);
      h.choose(description);
      const r = h.json('s.lastOutcome');
      assert.equal(r.title, expected);
      assert.equal(r.forced, true);
      assert.equal(r.total, r.roll+r.bonus);
      assert.equal(r.targetLabel,'DC');
      assert.equal(h.run('devNextRoll'),'normal');
      assert.match(h.app.innerHTML, new RegExp(expected));
      outcome(h);
    });
  }
}

test('Combat attack, critical hit, miss, guard, victory rewards', () => {
  const h = harness(); h.sandbox('road');
  h.run("devEnemy='Candle-Eater';devSpawn()");
  h.force('1');
  h.choose('Attack with');
  assert.equal(h.run('s.lastOutcome.title'), 'MISS');
  assert.equal(h.run('s.lastOutcome.roll'), 1);
  assert.equal(h.run('s.combat.hp'), 21);
  h.force('20');
  h.choose('Attack with');
  assert.equal(h.run('s.lastOutcome.title'),'CRITICAL HIT');
  assert.equal(h.run('s.lastOutcome.roll'),20);
  assert.ok(h.run('s.combat.hp') < 21);
  h.run('s.combat.hp=1;render()');
  h.force('20');
  h.choose('Attack with');
  assert.equal(h.run('s.lastOutcome.title'),'VICTORY');
  assert.equal(h.run('s.scene'),'greymire');
  assert.equal(h.run('s.combat'),null);
  assert.equal(h.run('s.player.xp'),55);
  assert.equal(h.run('s.gold'),102);
});

test('All 8 class specials consume a use and hit; Warlock and recovery effects', () => {
  const h = harness(); h.sandbox('road');
  const names = h.json('Object.keys(classes)');
  assert.equal(names.length,8);
  for (const name of names) {
    h.run(`s=devFixture();devChange({dataset:{devSelect:'class'},value:${JSON.stringify(name)}});devEnemy='The Hollow Mother';devSpawn();s.player.resolve=6;s.player.hp-=5;render()`);
    h.force('20'); h.choose(h.run('classes[s.player.class].skill'));
    assert.equal(h.run('s.player.uses'),2);
    assert.equal(h.run('s.lastOutcome.title'),'CRITICAL HIT');
    assert.ok(h.run('s.combat.hp')<39);
    if(name==='Warlock'){assert.equal(h.run('s.player.resolve'),5);assert.equal(h.run('s.corruption'),4);}
    if(['Cleric','Bard'].includes(name)) assert.equal(h.run('s.player.resolve'),8);
    if(name==='Paladin') assert.ok(h.run('s.player.hp') <= h.run('s.player.maxHP'));
  }
});

test('Summon lifetime and cost; cannot summon twice in an encounter', () => {
  const h = harness(); h.sandbox('crypt');
  h.run("devEnemy='The Hollow Mother';devSpawn()");
  h.rng(0, .9, 0); // Summon misses, enemy selects player and misses.
  h.choose('Summon ');
  assert.equal(h.run('s.player.resolve'),7);
  assert.equal(h.run('s.combat.summoned'),true);
  assert.equal(h.run('s.combat.summon.rounds'),2);
  const resolve = h.run('s.player.resolve');
  h.run('summonAlly()');
  assert.equal(h.run('s.player.resolve'),resolve);
  h.rng(.9,0,.9,0);
  h.choose('Defensive stance');
  h.choose('Defensive stance');
  assert.equal(h.run('s.combat.summon'),null);
  assert.equal(h.run('s.combat.summoned'),true);
});

test('Pet ownership, active selection, companion limits, rest and resource spending', () => {
  const h = harness();h.start();h.run("move('stable')");
  h.choose('Adopt Ash Wolf'); assert.equal(h.run('s.gold'),10); assert.equal(h.run('s.activePet'),'wolf');
  h.choose('Adopt Lantern Raven'); assert.equal(h.run('s.gold'),6); assert.equal(h.run('s.pets.length'),2);
  h.choose('Bring Ash Wolf'); assert.equal(h.run('s.activePet'),'wolf');
  h.choose('Leave Ash Wolf'); assert.equal(h.run('s.activePet'),null);
  h.run("adoptPet('wolf')"); assert.equal(h.run('s.pets.length'),2);
  h.run("move('tavern');companions.forEach(c=>recruit(c.id));recruit('maera')");
  assert.equal(h.run('s.party.length'),4);
  h.run('s.party[0].hp=1;s.pets[0].hp=1;s.player.hp=2;s.player.resolve=0;s.player.uses=0;s.corruption=17;render()');
  h.choose('Rest by the hearth');
  assert.equal(h.run('s.gold'),4);
  assert.equal(h.run('s.player.hp===s.player.maxHP&&s.player.resolve===s.player.maxResolve&&s.player.uses===3'),true);
  assert.equal(h.run('s.party[0].hp===s.party[0].maxHP&&s.pets[0].hp===s.pets[0].maxHP'),true);
  assert.equal(h.run('s.corruption'),7);
  h.run("dismiss('maera');move('shop')");
  assert.equal(h.run('s.party.length'),3);
  h.choose('Buy lantern oil'); assert.equal(h.run('s.gold'),1);assert.equal(h.run('s.oil'),7);
  h.run("buy('potion')");assert.equal(h.run('s.gold'),1);assert.equal(h.run('s.potions'),2);
});

test('Pactfire at zero resolve is disabled and cannot consume a turn or a forced roll', () => {
  const h=harness();h.sandbox('crypt');
  h.run("devChange({dataset:{devSelect:'class'},value:'Warlock'});devEnemy='The Hollow Mother';devSpawn();s.player.resolve=0;render()");
  assert.match(h.app.innerHTML,/Requires 1 resolve to cast/);
  assert.match(h.app.innerHTML,/data-act="choice:1" disabled/);
  h.force('20');
  const before=h.json('[s.player,s.combat,s.corruption]');
  h.run("attack('special')");
  assert.deepEqual(h.json('[s.player,s.combat,s.corruption]'),before);
  assert.equal(h.run('devNextRoll'),'20');
  h.flush();
});

test('Potion and corruption logs display actual capped effect', () => {
  const h=harness();h.sandbox();
  h.run("s.player.hp=s.player.maxHP-1;render()");
  const potions=h.run('s.potions');
  h.click('potion');
  assert.equal(h.run('s.player.hp'),h.run('s.player.maxHP'));
  assert.equal(h.run('s.potions'),potions-1);
  assert.match(h.run('s.log[0].t'),/\(\+1 HP\)/);
  h.run('s.corruption=97;corrupt(5)');
  assert.equal(h.run('s.corruption'),100);
  assert.ok(h.run("s.log.some(x=>x.t==='Corruption rises by 3.')"));
});

test('Road Wraith victory awards the lantern immediately, including older saves', () => {
  const h=harness();h.sandbox('woods');
  h.run("devEnemy='Road Wraith';devSpawn();s.combat.hp=1;render()");
  h.force('20');h.choose('Attack with');
  assert.equal(h.run('s.side'),'found');
  assert.equal(h.run('s.scene'),'woodsFound');
  h.run("openTab('inventory')");
  assert.match(h.app.innerHTML,/Lost outrider’s lantern/);
  const old=h.json('s');old.side='active';
  const restore=harness({[SAVE]:JSON.stringify(old)});
  restore.click('continue');
  assert.equal(restore.run('s.side'),'found');
});

test('Main and side quest rewards cannot be repeatedly redeemed; resolved map route is unavailable', () => {
  const h=harness();h.sandbox('crypt');
  h.run("end('sealed')");
  const first=h.json('[s.player.xp,s.gold,s.ending]');
  h.run("end('bargain')");
  assert.deepEqual(h.json('[s.player.xp,s.gold,s.ending]'),first);
  h.choose('Report to the warden');
  const complete=h.json('[s.player.xp,s.gold,s.ending,s.quest]');
  h.run("reward();end('defeated')");
  assert.deepEqual(h.json('[s.player.xp,s.gold,s.ending,s.quest]'),complete);
  h.run("s.quest='resolved';move('hub');openTab('map')");
  assert.match(h.app.innerHTML,/data-act="travel:road" disabled/);
  h.run("devJump('woodsFound');move('widow');sideReturn()");
  const side=h.json('[s.player.xp,s.gold,s.side]');
  h.run('sideReturn()');
  assert.deepEqual(h.json('[s.player.xp,s.gold,s.side]'),side);
});

test('Defeat routes to adventure even when drinking a potion from inventory', () => {
  const h=harness();h.sandbox('road');
  h.run("devEnemy='Candle-Eater';devSpawn();s.player.hp=1;openTab('inventory')");
  h.run('hurt(2);track()');
  assert.equal(h.run('s.scene'),'defeat');
  assert.equal(h.run('s.player.hp'),0);
  assert.equal(h.run('s.combat'),null);
  assert.equal(h.run('tab'),'adventure');
  assert.match(h.app.innerHTML,/Lost to the Night/);
  h.choose('Recover at Veyrholm');
  assert.equal(h.run('s.scene'),'hub');
  assert.equal(h.run('s.player.hp'),h.run('s.player.maxHP'));
});

test('All scenes, portraits, summoned creatures, and interface art files resolve', () => {
  const h = harness(); h.sandbox();
  h.run('devAction("dev-party")');
  let assetCount = 0;
  function verify(markup) {
    for (const [,src] of markup.matchAll(/\bsrc="([^"]+)"/g)) {
      assert.ok(fs.existsSync(path.join(dist,src.split('?')[0])), src);
      assetCount++;
    }
  }
  const scenes = h.json('Object.keys(scenes)');
  assert.ok(scenes.length>=20);
  for (const scene of scenes) {
    h.run('devJump('+JSON.stringify(scene)+')');
    verify(h.app.innerHTML);
    assert.ok(h.run('renderedChoices.length') > 0, scene);
    assert.equal(h.run('s.scene'),scene);
  }
  for (const enemy of h.json('Object.keys(devEnemyOptions)')) {
    h.run('devEnemy='+JSON.stringify(enemy)+';devSpawn()'); verify(h.app.innerHTML);
    assert.equal(h.run('s.combat.name'),enemy);
  }
  for (const cls of h.json('Object.keys(classes)')) {
    h.run('devChange({dataset:{devSelect:"class"},value:'+JSON.stringify(cls)+'})');
    verify(h.app.innerHTML);
  }
  for (const tab of ['character','inventory','map','journal']) {
    h.run('openTab('+JSON.stringify(tab)+')'); verify(h.app.innerHTML);
  }
  assert.ok(assetCount>100);
});

test('Static deployment root and dist entries load the same existing scripts in order; referenced assets and CSS resolve', () => {
  for (const entry of [path.join(root,'index.html'),path.join(dist,'index.html')]) {
    const doc=fs.readFileSync(entry,'utf8');
    const base=doc.match(/<base\s+href="([^"]+)"/)?.[1] || './';
    const baseDir=path.resolve(path.dirname(entry),base);
    assert.equal(baseDir,dist);
    const scripts=[...doc.matchAll(/<script\s+src="([^"]+)"/g)].map(m=>m[1].split('?')[0]);
    assert.deepEqual(scripts,files);
    for(const [,src] of doc.matchAll(/(?:src|href)="([^"]+\?v=[^"]+)"/g)) assert.ok(fs.existsSync(path.join(baseDir,src.split('?')[0])),src);
  }
  assert.ok(fs.existsSync(path.join(root,'.nojekyll')));
  for(const [,src] of fs.readFileSync(path.join(dist,'style.css'),'utf8').matchAll(/url\(['"]?([^)'"]+)['"]?\)/g)) assert.ok(fs.existsSync(path.join(dist,src.split('?')[0])),src);
  for(const asset of ['music/explore.mp3','music/combat.mp3','sfx/select.mp3','sfx/roll.mp3','sfx/success.mp3','sfx/failure.mp3']) assert.ok(fs.statSync(path.join(dist,asset)).size>100,asset);
});

const passed=results.filter(r=>r.pass).length;
console.log(`\n${passed}/${results.length} regression tests passed.`);
if(passed!==results.length) process.exitCode=1;

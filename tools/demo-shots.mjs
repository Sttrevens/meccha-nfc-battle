#!/usr/bin/env node
// Shoot the scripted demo states (shoot mode, friend duel, 2v2, ranked, rank-up, board climb).
// node tools/demo-shots.mjs <built html> [--size 844x390] [--out /tmp/pi-demo/shots]
import fs from 'node:fs';
import path from 'node:path';
import {launch, address, parseArgs, consoleChecks, delay} from './shot.mjs';

const OUT = '/tmp/pi-demo/shots';
const args = parseArgs(process.argv.slice(2));
const target = args._[0];
const outDir = args.out || OUT;
if (!target) throw Error('usage: node tools/demo-shots.mjs <built html> [--size 844x390] [--out dir]');

const fail = msg => { throw Error(msg); };
const expect = (ok, msg) => { if (!ok) fail(msg); };

async function main() {
  fs.mkdirSync(outDir, {recursive: true});
  const {browser, page} = await launch(args.size || '844x390');
  const messages = consoleChecks(page);
  const shots = [];
  const shot = async name => {
    const file = path.join(outDir, name + '.png');
    await page.screenshot({path: file});
    shots.push(file);
  };
  const ev = (fn, ...a) => page.evaluate(fn, ...a);
  const until = async (fn, arg, ms = 20000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(fn, arg)) return true; await delay(40); } return false; };
  const closeSheet = () => ev(() => document.querySelector('#sheet [data-close]').click());
  const blur = () => ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
  let error = null;
  try {
    await page.goto(address(target), {waitUntil: 'load'});
    await delay(900);

    // SHOT 1 · fake NFC wait on the scan screen
    await ev(() => {
      const M = window.__mecha;
      M.shoot.on = true;
      M.shoot.cues = ['w3', 'h3', 't3', 'l3'];
      M.shoot.delay = 0;
      M.shoot.reveal = 'NEW CARD';
      M.saveShoot();
      M.goRoot('scan');
    });
    await delay(350);
    await ev(() => document.querySelector('#btn-nfc').click());
    await delay(350);
    expect(await ev(() => window.__mecha.shoot.waiting), 'scan screen did not enter the fake NFC wait');
    await shot('01-scan-waiting');

    // SHOT 2 · shoot panel (default 2 s auto-fire)
    await ev(() => { window.__mecha.shoot.delay = 2; window.__mecha.saveShoot(); window.__mecha.goRoot('hub'); });
    await delay(250);
    await ev(() => document.querySelector('#btn-settings').click());
    await delay(250);
    await ev(() => document.querySelector('[data-shoot="panel"]').click());
    await delay(350);
    expect(await ev(() => !!document.querySelector('#sheet [data-shoot="preset"]')), 'shoot panel did not open');
    await shot('02-shoot-panel');

    // SHOT 3 · friends: empty list, phones back to back, friend added, then the full list
    await closeSheet();
    await ev(() => { window.__mecha.shoot.friends = []; window.__mecha.goRoot('friend'); });
    await delay(500);
    expect(await ev(() => !!document.querySelector('.fr-empty') && !document.querySelector('.fr-row')), 'friend list does not start empty');
    await shot('03a-friend-empty');
    await ev(() => document.querySelector('#fr-add').click());
    await delay(400);
    expect(await ev(() => document.querySelector('#ov-friend').classList.contains('show') && /BACK TO BACK/.test(document.querySelector('#fr-title').textContent)), 'add-friend wait is not visible');
    await shot('03b-friend-tap');
    await blur();
    await page.keyboard.press('Space');
    await delay(700);
    expect(await ev(() => /ADDED/.test(document.querySelector('#fr-title').textContent)), 'trigger did not add the friend');
    await shot('03c-friend-added');
    await delay(1900);
    expect((await ev(() => document.querySelectorAll('.fr-row').length)) === 1, 'added friend is not listed');
    await ev(() => { window.__mecha.shoot.friends = ['mate', 'o1', 'o2']; window.__mecha.goRoot('friend'); });
    await delay(750);
    expect((await ev(() => document.querySelectorAll('.fr-row').length)) === 3, 'friend list is not 3 rows');
    await shot('03-friend-list');

    // SHOT 4 · challenge sent
    await ev(() => document.querySelector('[data-challenge="0"]').click());
    await delay(650);
    expect(await ev(() => document.querySelector('#ov-friend').classList.contains('show')), 'challenge overlay is not visible');
    await shot('04-challenge-sent');
    await ev(() => window.__mecha.goRoot('hub'));   // cancel the scripted accept

    // SHOT 5 · incoming invite banner (shoot-mode trigger on the hub)
    await delay(350);
    await blur();
    await page.keyboard.press('Space');
    await delay(300);
    expect(await ev(() => document.querySelector('#invite').classList.contains('show')), 'trigger did not show the invite banner');
    await shot('05-incoming-invite');
    await ev(() => document.querySelector('#inv-decline').click());

    // SHOT 6 · 2v2 room, empty mate slot
    await ev(() => { window.__mecha.duo.mate = false; window.__mecha.goRoot('duo'); });
    await delay(600);
    expect((await ev(() => document.querySelectorAll('.duo-slot.empty').length)) === 1, 'duo room is not empty');
    await shot('06-duo-empty');

    // SHOT 7 · 2v2 room, teammate joined by the shoot trigger
    await blur();
    await page.keyboard.press('Space');
    await delay(450);
    expect((await ev(() => document.querySelectorAll('.duo-slot.empty').length)) === 0, 'trigger did not fill the mate slot');
    await shot('07-duo-full');

    // SHOT 8 · matchmaking (elapsed timer + radar)
    await ev(() => document.querySelector('#duo-find').click());
    await delay(1250);
    expect(await ev(() => document.querySelector('#ov-duo').classList.contains('show')), 'matchmaking overlay is not visible');
    expect(/SEARCHING FOR OPPONENTS/.test(await ev(() => document.querySelector('#duo-kicker').textContent)), 'matchmaking copy missing');
    await shot('08-matching');

    // SHOT 9 · 2v2 VS splash
    await delay(1750);
    expect(await ev(() => document.querySelector('#ov-duo').classList.contains('vs')), '2v2 VS splash did not appear');
    expect((await ev(() => document.querySelectorAll('.vs-card').length)) === 4, 'VS splash does not show four portraits');
    await shot('09-duo-vs');
    await ev(() => window.__mecha.goRoot('rank'));   // cancels the placeholder battle callback

    // SHOT 10 · ranked screen
    await delay(700);
    expect(await ev(() => document.querySelector('#rank-points').textContent) === '80', 'rank screen is not at 80 points');
    await shot('10-rank');

    // SHOT 11 · rank-up, mid badge flip
    await ev(() => {
      const M = window.__mecha;
      M.shoot.rank = {tier: 'SILVER', div: 1, pts: 80};
      M.saveShoot();
      M.duoResult(true);
    });
    await delay(2200);
    expect(await ev(() => document.querySelector('#ov-rank').classList.contains('show')), 'rank-up overlay is not visible');
    expect(await ev(() => document.querySelector('#rk-box').classList.contains('rk-go')), 'rank-up burst did not start');
    await shot('11-rankup');
    await delay(800);

    // SHOT 12 · leaderboard after the #14 → #9 climb
    await ev(() => document.querySelector('#rk-board').click());
    await delay(650);
    const climb = await ev(() => {
      const row = document.querySelector('.brow.me');
      return row ? {rank: row.querySelector('.br-no').textContent, anims: row.getAnimations().length} : null;
    });
    expect(climb && climb.anims > 0, 'leaderboard rows did not animate the climb: ' + JSON.stringify(climb));
    await delay(850);
    const me = await ev(() => {
      const row = document.querySelector('.brow.me');
      return row ? {rank: row.querySelector('.br-no').textContent, rank2: window.__mecha.shoot.rank} : null;
    });
    expect(me && me.rank === '#9', 'leaderboard player row did not climb to #9: ' + JSON.stringify(me));
    await shot('12-leaderboard');

    // SHOTS 13-17 · scripted 2v2: mid-fight, Overdrive moment, KO, victory, result (then cleanup checks)
    await ev(() => {
      const M = window.__mecha;
      M.shoot.rank = {tier: 'BRONZE', div: 3, pts: 0}; M.saveShoot();   // no rank-up overlay on top of the 2v2 result
      M.duo.mate = true; M.goRoot('duo');
    });
    await delay(400);
    const duoPayload = {
      team: [{name: 'HARRY', build: {weapon: 'w3', head: 'h3', torso: 't3', legs: 'l3'}, levels: {w3: 5, h3: 5, t3: 5, l3: 5}},
             {name: 'ALEX', build: {weapon: 'w2', head: 'h2', torso: 't2', legs: 'l2'}, levels: {w2: 5, h2: 5, t2: 5, l2: 5}}],
      foes: [{name: 'JAY', build: {weapon: 'w4', head: 'h1', torso: 't3', legs: 'l3'}, levels: {w4: 4, h1: 4, t3: 4, l3: 4}},
             {name: 'MIA', build: {weapon: 'w6', head: 'h3', torso: 't1', legs: 'l1'}, levels: {w6: 4, h3: 4, t1: 4, l1: 4}}],
    };
    await ev(p => { window.__duoErr = ''; window.__duoBattle(p).catch(e => { window.__duoErr = String((e && e.stack) || e); }); }, duoPayload);
    if (!await until(w => window.__mecha.duoPhase() === w, 'mid')) fail('2v2 never reached the mid-fight beat: ' + JSON.stringify(await ev(() => ({err: window.__duoErr, phase: window.__mecha.duoPhase(), nav: window.__mecha.NAV.cur, duo: document.querySelector('#s-battle').classList.contains('duo'), hud: document.querySelectorAll('#hud-duo .hpbox').length, tok: window.__mecha.BT.token, s: !!window.__mecha.BT.S}))));
    await delay(700);
    expect(await ev(() => document.querySelectorAll('#hud-duo .hpbox').length) === 4, '2v2 HUD is not four plates');
    expect(await ev(() => window.MECHA3D.stage('arena').rigs.size) === 4, '3D arena does not hold four rigs');
    await shot('13-duo-mid');
    expect(await until(w => window.__mecha.duoPhase() === w, 'skill'), '2v2 never reached the Overdrive beat');
    await delay(520);
    await shot('14-duo-skill');
    expect(await until(w => window.__mecha.duoPhase() === w, 'ko'), '2v2 never reached the KO beat');
    await delay(240);
    await shot('15-duo-ko');
    expect(await until(w => window.__mecha.duoPhase() === w, 'victory'), '2v2 never reached the victory beat');
    await delay(420);
    await shot('16-duo-victory');
    expect(await until(() => document.querySelector('#ov-result').classList.contains('show'), null, 6000), '2v2 result layer never appeared');
    await delay(260);
    expect(await ev(() => document.querySelector('#res-title').textContent) === 'VICTORY', '2v2 result is not a victory');
    await shot('17-duo-result');
    expect(!(await ev(() => document.querySelector('#s-battle').classList.contains('duo'))), '2v2 cleanup left the battle in duo mode');
    expect(await ev(() => document.querySelectorAll('#hud-duo .hpbox').length) === 0, '2v2 HUD left behind after the battle');
    expect(await ev(() => window.MECHA3D.stage('arena').rigs.size) === 0, '2v2 rigs left behind after the battle');
    expect(!(await ev(() => document.querySelector('#mw-p2').innerHTML)), '2v2 partner DOM left behind');

    // SHOT 18 · same battle in the ?gl=0 SVG fallback, mid-fight with four DOM mechs
    const p2 = await browser.newPage();
    const msgs2 = consoleChecks(p2);
    await p2.setViewport({width: 844, height: 390, deviceScaleFactor: 1});
    try {
      await p2.goto(address(target) + (address(target).includes('?') ? '&' : '?') + 'gl=0', {waitUntil: 'load'});
      await delay(900);
      await p2.evaluate(() => { const M = window.__mecha; M.shoot.rank = {tier: 'BRONZE', div: 3, pts: 0}; M.saveShoot(); M.duo.mate = true; M.goRoot('duo'); });
      await delay(400);
      await p2.evaluate(p => { window.__duoErr = ''; window.__duoBattle(p).catch(e => { window.__duoErr = String((e && e.stack) || e); }); }, duoPayload);
      const t0 = Date.now(); let mid = false;
      while (Date.now() - t0 < 20000) { if (await p2.evaluate(() => window.__mecha.duoPhase() === 'mid')) { mid = true; break; } await delay(40); }
      if (!mid) fail('2v2 (?gl=0) never reached the mid-fight beat: ' + JSON.stringify(await p2.evaluate(() => ({err: window.__duoErr, phase: window.__mecha.duoPhase(), nav: window.__mecha.NAV.cur, duo: document.querySelector('#s-battle').classList.contains('duo'), hud: document.querySelectorAll('#hud-duo .hpbox').length, gl: window.MECHA3D && window.MECHA3D.supported, err3d: window.MECHA3D && window.MECHA3D.error, s: !!window.__mecha.BT.S}))));
      await delay(700);
      expect(await p2.evaluate(() => document.querySelectorAll('.fighters.duo4 .fighter .mecha-svg').length) === 4, '?gl=0 2v2 does not draw four SVG mechs');
      const f18 = path.join(outDir, '18-duo-mid-2d.png');
      await p2.screenshot({path: f18}); shots.push(f18);
      await p2.evaluate(() => window.__mecha.goRoot('hub'));   // abort mid-battle: no leftover rigs / HUD
      await delay(250);
      expect(!(await p2.evaluate(() => document.querySelector('#s-battle').classList.contains('duo'))), '?gl=0 abort left the duo layout behind');
      expect(await p2.evaluate(() => document.querySelectorAll('#hud-duo .hpbox').length) === 0, '?gl=0 abort left the 2v2 HUD behind');
    } finally { await p2.close(); messages.push(...msgs2); }
  } catch (e) {
    error = e;
  } finally {
    await browser.close();
  }
  const result = {shots, messages, error: error ? error.message : null};
  console.log(JSON.stringify(result));
  if (error || messages.length) process.exitCode = 1;
}

main().catch(e => { console.error(e.stack || e.message); process.exitCode = 1; });
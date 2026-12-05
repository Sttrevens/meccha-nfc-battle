// Storyboard for tools/record.mjs: the real UI, driven by real taps, from a fixed save and a fixed seed.
// A scene is plain data + a few waits; everything the viewer sees is the game itself.
export const SEED = 11;
export const MAX_SECONDS = 160;

// Save the recording starts from: the Venom Blade set is built and equipped, so the very first frame (title) is the Venom Blade.
// The scan scene collects a card the player does not own yet (Hive Missiles).
export const SAVE = {
  owned: ['w1', 'h1', 't1', 'l1', 'w2', 'h2', 't2', 'l2', 'w3', 'h3', 't3', 'l3', 'w4', 'w5'],
  xp: {w3: 9999, h3: 9999, t3: 9999, l3: 9999, w1: 9999, t1: 9999, l1: 9999, h1: 9999},
  build: {weapon: 'w3', head: 'h3', torso: 't3', legs: 'l3'},
  mapId: 'acid', oppId: 'fold', wins: {}, fast: false,
  settings: {sfx: true, music: true, haptics: true, muted: false},
};

const battleState = () => {
  const m = window.__mecha, S = m.BT.S;
  return {
    over: !!(S && S.over), busy: !!m.BT.busy, round: S ? S.round : 0,
    hp: S ? S.p.hp / S.p.stats.maxHp : 1,
    acts: Object.fromEntries([...document.querySelectorAll('#action-bar .act')].map(b => [b.dataset.act, !b.disabled])),
  };
};

export async function story(S) {
  const pause = ms => S.adv(ms);

  // 1. Title: logo, rain, the Venom Blade under its spotlight.
  await pause(3600);
  await S.click('#btn-start');
  await pause(2600);                                   // hub: the current build, power, stats

  // 2. Scan: the NFC idea. A physical card = a part. Tap a card, flip it, keep it in the collection.
  await S.click('#tile-scan');
  await pause(1800);
  await S.click('[data-scan="w6"]', {wait: 3000});
  if (!await S.until(() => !!document.querySelector('#ov-reveal.show'), 5000)) throw new Error('scan did not reveal a card');
  await pause(1500);
  if (await S.center('#rv-flip')) await S.click('#rv-flip');
  await pause(2800);
  await S.click('#rv-keep');
  await pause(1200);

  // 3. Hangar: the Venom Blade set slot by slot (head, torso, legs, weapon), each card with its stats.
  await S.eval(() => window.__mecha.goRoot('hub'));
  await pause(700);
  await S.click('[data-go="hangar"]');
  await pause(1800);
  for (const [tab, id] of [['head', 'h3'], ['torso', 't3'], ['legs', 'l3'], ['weapon', 'w3']]) {
    await S.click(`[data-tab="${tab}"]`);
    await pause(800);
    await S.click(`#hg-grid [data-id="${id}"]`, {wait: 2000});
    await pause(1700);
  }
  await pause(1200);

  // 4. Sortie: pick the map and the rival, then fight.
  await S.click('#hg-go');
  await pause(2000);
  await S.click('[data-map="acid"]', {wait: 2000});
  await pause(900);
  await S.click('[data-opp="fold"]', {wait: 2000});
  await pause(1800);
  await S.click('#so-go');

  // 5. Battle: a policy, not a script: ultimate when ready, skill when affordable, guard when low, else attack.
  if (!await S.until(() => !!document.querySelector('#s-battle.active') && !!window.__mecha.BT.S, 8000)) throw new Error('sortie did not enter battle');
  await pause(2600);                                   // VS intro
  let guard = 0;
  for (let i = 0; i < 400; i++) {
    const st = await S.eval(battleState);
    if (st.over) break;
    if (!st.busy) {
      const act = st.acts.ult ? 'ult' : st.acts.skill ? 'skill' : (st.hp < 0.32 && guard++ < 2 && st.acts.defend) ? 'defend' : 'attack';
      await S.click(`#action-bar [data-act="${act}"]`);
      await pause(400);
    } else await pause(150);
  }
  if (!await S.until(() => !!document.querySelector('#ov-result.show'), 9000)) throw new Error('battle did not reach its result');
  await pause(4200);                                   // result: victory, XP bars

  // 6. Back home with the new set, hold the last frame.
  await S.click('#res-home');
  await pause(3200);
}

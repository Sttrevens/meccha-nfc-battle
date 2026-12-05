// 规则引擎测试：数据完整性、数值公式、状态与灾害、成长（等级 / 经验 / 掉落）、读卡解析，
// 再加上随机对局的不变量检查和左右对称检查。
// 用法：node tools/engine.test.js [index.html | 拆分后的源目录]      默认测上一级的 index.html
const fs = require('fs'), path = require('path'), vm = require('vm');

function load(target) {
  const ctx = { module: { exports: {} }, console };
  vm.createContext(ctx);
  let codes;
  if (fs.statSync(target).isDirectory()) {
    codes = ['core.js', 'art.js'].map(f => fs.readFileSync(path.join(target, f), 'utf8'));
  } else {
    const h = fs.readFileSync(target, 'utf8');
    const m = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]);
    codes = [m[0], m[1]];
  }
  const out = {};
  for (const c of codes) {
    ctx.module.exports = {};
    vm.runInContext(c, ctx);
    Object.assign(out, ctx.module.exports);
  }
  return out;
}
const target = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..', 'index.html');
const E = load(target);
const { TUNE, PARTS, PART_BY_ID, SLOTS, ELEMENTS, ELEMENT_IDS, MAPS, MAP_IDS, OPPONENTS, OPPONENT_IDS, SETS } = E;

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('  ✗ ' + msg); } };
const eq = (a, b, msg) => ok(a === b, msg + '（实际 ' + a + '，期望 ' + b + '）');
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, msg + '（实际 ' + a + '，期望 ' + b + ' ±' + tol + '）');
const section = t => console.log('· ' + t);

const STARTER = { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' };
function duel(a, b, o) {
  o = o || {};
  const S = E.newBattle({ playerBuild: a, enemyBuild: b, mapId: o.map || 'acid', rng: o.rng || E.mulberry32(o.seed || 1),
    playerLevels: o.la, enemyLevels: o.lb, ai: o.aiE, aiPlayer: o.aiP });
  const events = [];
  let guard = 0;
  while (!S.over && guard++ < 60) events.push(...E.playRound(S, E.chooseAI(S, 'p')));
  return { S, events };
}

/* ---------------- 1. 数据完整性 ---------------- */
section('数据完整性');
eq(PARTS.length, 18, '部件总数');
eq(new Set(PARTS.map(p => p.id)).size, 18, '部件 id 唯一');
eq(PARTS.filter(p => p.slot === 'weapon').length, 9, '武器数量');
for (const s of ['head', 'torso', 'legs']) eq(PARTS.filter(p => p.slot === s).length, 3, s + ' 数量');
for (const p of PARTS) {
  ok(['common', 'rare'].includes(p.rarity), p.id + ' 有稀有度');
  ok(SLOTS.includes(p.slot) && ELEMENTS[p.element], p.id + ' 槽位与属性有效');
  if (p.slot === 'weapon') ok(p.skill && p.skill.cost > 0 && p.skill.name && p.skill.desc, p.id + ' 技能完整');
}
ok(['w1', 'h1', 't1', 'l1'].every(id => PART_BY_ID[id].rarity === 'common'), '起始四件都是普通部件');
for (const el of ELEMENT_IDS) {
  const w = PARTS.filter(p => p.slot === 'weapon' && p.element === el && p.rarity === 'common');
  ok(w.length >= 1, el + ' 至少有一把普通武器（保证克制关系只靠对战就能凑齐）');
}
for (const id of OPPONENT_IDS) {
  const o = OPPONENTS[id];
  if (o.build) for (const s of SLOTS) ok(PART_BY_ID[o.build[s]] && PART_BY_ID[o.build[s]].slot === s, id + ' 机体 ' + s + ' 有效');
  ok(o.lv >= 1 && o.lv <= 5, id + ' 等级有效');
  if (o.drops) for (const d of o.drops) ok(PART_BY_ID[d] && PART_BY_ID[d].rarity === 'common', id + ' 掉落 ' + d + ' 是普通部件');
}
eq(OPPONENTS.fold.lv, 2, '折域为 2 级（3 级时免费构筑在 STORM GRID 无解）');
ok(!/EN regeneration/.test(E.SLOT_INFO.head.role), '头部槽位职责不写死 EN regeneration（三头各异）');
ok(/until end of next round/.test(PART_BY_ID.w6.skill.desc), 'w6 WEAKEN 文案写明持续到下回合结束');
ok(/\/ round/.test(SETS.electric.desc) && /\/ round/.test(SETS.chem.desc), '套装文案统一用 round');
// R5 文案纪律：界面可见数据串用美式拼写 armor、用 round 不用 turn、伤害统一 DMG
const copyBlob = JSON.stringify([PARTS.map(p => [p.name, p.blurb, p.skill && p.skill.desc]), E.SLOT_INFO, SETS, MAPS, OPPONENTS]);
ok(!/armour/i.test(copyBlob), '数据文案统一美式拼写 armor');
ok(!/\bturn\b/i.test(copyBlob.replace(/until end of next round/g, '')), '数据文案不用 turn（用 round）');
ok(!/\bdamage\b/i.test(PARTS.map(p => (p.skill && p.skill.desc) || '').join(' ')), '技能描述统一用 DMG');

/* ---------------- 2. 机体数值 ---------------- */
section('机体数值与等级缩放');
const s1 = E.computeStats(STARTER);
eq(s1.maxHp, 880, '起始机体 HP'); eq(s1.atk, 196, '起始机体 ATK'); eq(s1.def, 40, '起始机体 DEF');
eq(s1.spd, 106, '起始机体 SPD'); eq(s1.enRegen, 20, '起始机体 EN 回复'); eq(s1.set, 'thermal', '起始机体凑成熔火套');
near(s1.mitigation, 100 / 140, 1e-9, 'DEF 按比例减伤');
const lv3 = { w1: 3, h1: 3, t1: 3, l1: 3 }, s3 = E.computeStats(STARTER, lv3);
ok(s3.atk > s1.atk && s3.def > s1.def && s3.maxHp > s1.maxHp && s3.spd >= s1.spd, '3 级各项数值不低于 1 级且攻防提高');
const s9 = E.computeStats(STARTER, { w1: 9, h1: 9, t1: 9, l1: 9 });
eq(s9.atk, s3.atk, '普通部件等级被上限（3 级）截断');
const rareB = { weapon: 'w8', head: 'h2', torso: 't2', legs: 'l2' };
const r1 = E.computeStats(rareB), r5 = E.computeStats(rareB, { w8: 5, h2: 5, t2: 5, l2: 5 }), r9 = E.computeStats(rareB, { w8: 9, h2: 9, t2: 9, l2: 9 });
ok(r5.atk > r1.atk && r5.spd > r1.spd, '稀有部件 5 级更强');
eq(r9.atk, r5.atk, '稀有部件等级被上限（5 级）截断');
near(E.lvMult(5), 1.16, 1e-9, '5 级倍率 +16%'); eq(E.lvMult(1), 1, '1 级倍率 1');
eq(E.levelCap(PART_BY_ID.w1), 3, '普通上限'); eq(E.levelCap(PART_BY_ID.t2), 5, '稀有上限');
eq(E.visualTier(PART_BY_ID.w1, 2), 0, '普通 2 级无外观变化'); eq(E.visualTier(PART_BY_ID.w1, 3), 2, '普通满级（3 级）= 满级外观');
eq(E.visualTier(PART_BY_ID.t2, 3), 1, '稀有 3 级 = 微光'); eq(E.visualTier(PART_BY_ID.t2, 5), 2, '稀有满级 = 满级外观');
// R1 契约：visualTier 规则表锁定（3D 侧由 ui.js 的 lvMap3D 按 rig tierFor 换算，浏览器回归里有一致性检查）
let tierMismatch = 0;
for (const p of PARTS) for (let lv = 1; lv <= 6; lv++) {
  const cap = E.levelCap(p), want = lv >= cap && lv >= 3 ? 2 : lv >= 3 ? 1 : 0;
  if (E.visualTier(p, lv) !== want) tierMismatch++;
}
eq(tierMismatch, 0, 'visualTier 规则表（18 部件 × 6 级）');

/* ---------------- 3. 等级与经验 ---------------- */
section('等级与经验');
const w1 = PART_BY_ID.w1, t2 = PART_BY_ID.t2;
eq(E.levelFromXp(w1, 0), 1, '0 经验 1 级'); eq(E.levelFromXp(w1, 49), 1, '49 经验仍 1 级'); eq(E.levelFromXp(w1, 50), 2, '50 经验 2 级');
eq(E.levelFromXp(w1, 130), 3, '130 经验 3 级'); eq(E.levelFromXp(w1, 9999), 3, '普通部件经验再多也只到 3 级');
eq(E.levelFromXp(t2, 250), 4, '稀有 250 经验 4 级'); eq(E.levelFromXp(t2, 420), 5, '稀有 420 经验 5 级');
const li = E.levelInfo(w1, 90);
ok(li.lv === 2 && !li.max && li.cur === 40 && li.need === 80 && Math.abs(li.pct - 0.5) < 1e-9, '等级进度');
ok(E.levelInfo(w1, 400).max && E.levelInfo(w1, 400).pct === 1, '满级进度条满');
{
  const win = duel(STARTER, OPPONENTS.toxin.build, { seed: 5, la: {}, lb: E.levelsFor(OPPONENTS.toxin.build, 2) });
  const g = E.xpGain(win.S, 'p');
  const G = TUNE.level.gain;
  ok(g.weapon >= (win.S.winner === 'p' ? G.win : G.lose) && g.weapon <= G.win + G.maxBonus, '武器经验在合理范围');
  eq(g.head, g.torso, '装甲三件经验相同'); eq(g.torso, g.legs, '装甲三件经验相同');
  const lose = { winner: 'e', p: { dealt: 0, taken: 0 }, e: {} }, win0 = { winner: 'p', p: { dealt: 0, taken: 0 } }, dr = { winner: 'draw', p: { dealt: 0, taken: 0 } };
  eq(E.xpGain(win0, 'p').weapon, G.win, '胜利基础经验'); eq(E.xpGain(lose, 'p').weapon, G.lose, '失败基础经验'); eq(E.xpGain(dr, 'p').weapon, G.draw, '平局基础经验');
  const big = { winner: 'p', p: { dealt: 99999, taken: 99999 } };
  eq(E.xpGain(big, 'p').weapon, G.win + G.maxBonus, '伤害加成封顶'); eq(E.xpGain(big, 'p').torso, G.win + G.maxBonus, '承伤加成封顶');
  const xm = {};
  const ch1 = E.applyXp(xm, STARTER, { weapon: 60, head: 10, torso: 10, legs: 10 });
  ok(ch1[0].up && ch1[0].from === 1 && ch1[0].to === 2 && !ch1[1].up, '武器升到 2 级，其余不变');
  const ch2 = E.applyXp(xm, STARTER, { weapon: 500, head: 0, torso: 0, legs: 0 });
  ok(ch2[0].to === 3 && ch2[0].max, '普通武器封顶 3 级并标记满级'); eq(xm.w1, 560, '经验照常累计');
}

/* ---------------- 4. 掉落 ---------------- */
section('掉落');
const owned = new Set(['w1', 'h1', 't1', 'l1']);
ok(E.dropPool('toxin', owned).every(id => PART_BY_ID[id].rarity === 'common'), '掉落池只含普通部件');
eq(E.rollReward('toxin', owned, {}, () => 0.99), 'w3', '毒刃首胜必掉酸蚀毒爪（克制折域的武器）');
eq(E.rollReward('fold', owned, {}, () => 0.99), 'w2', '折域首胜必掉震荡战锤（克制急救师的武器）');
eq(E.rollReward('fold', owned, { fold: 1 }, () => 0.99), null, '非首胜按概率，不中则空');
ok(E.rollReward('fold', owned, { fold: 1 }, () => 0.0) !== null, '非首胜命中则掉落');
const all = new Set(PARTS.map(p => p.id));
eq(E.rollReward('toxin', all, {}, () => 0), null, '全部拥有时无掉落');
const commonsOnly = new Set(PARTS.filter(p => p.rarity === 'common').map(p => p.id));
eq(E.rollReward('rookie', commonsOnly, {}, () => 0), null, '普通部件集齐后，对战不再掉落（稀有部件只能靠卡包）');
for (let i = 0; i < 300; i++) {
  const r = E.rollReward('rookie', owned, { rookie: 1 }, E.mulberry32(i));
  ok(r === null || PART_BY_ID[r].rarity === 'common', '随机掉落不出稀有部件');
}
// 学习链：起始 → 毒刃（被热能克制）→ w3（克制电磁）→ 折域 → w2（克制热能核心）→ 急救师
ok(E.matchup(E.computeStats(STARTER), E.computeStats(OPPONENTS.toxin.build)) === 'strong', '起始机体克制毒刃');
ok(E.matchup(E.computeStats({ ...STARTER, weapon: 'w3' }), E.computeStats(OPPONENTS.fold.build)) === 'strong', '毒爪克制折域');
ok(E.matchup(E.computeStats({ ...STARTER, weapon: 'w2' }), E.computeStats(OPPONENTS.medic.build)) === 'strong', '战锤克制急救师');

/* ---------------- 5. 读卡解析 ---------------- */
section('读卡解析');
const J = a => JSON.stringify(a);
eq(J(E.parseCardPayload('https://example.com/play/index.html?card=w3')), '["w3"]', '链接里的单张卡');
eq(J(E.parseCardPayload('https://example.com/index.html?x=1&card=W3,h2&y=2')), '["w3","h2"]', '多张卡、大小写、夹杂其他参数');
eq(J(E.parseCardPayload('file:///a/index.html#card=t3')), '["t3"]', 'hash 形式');
eq(J(E.parseCardPayload('mecha:l2')), '["l2"]', 'mecha: 前缀'); eq(J(E.parseCardPayload('h1')), '["h1"]', '直接写 id');
eq(J(E.parseCardPayload('w1 w1,w1')), '["w1"]', '去重');
eq(J(E.parseCardPayload('card=zz9')), '[]', '无效 id'); eq(J(E.parseCardPayload('')), '[]', '空串'); eq(J(E.parseCardPayload(null)), '[]', 'null');
eq(J(E.parseCardPayload('__proto__')), '[]', '原型属性名不会被当成卡'); eq(J(E.parseCardPayload('?card=constructor')), '[]', 'constructor 不会被当成卡');

/* ---------------- 6. 战斗规则 ---------------- */
section('战斗规则');
{
  const S = E.newBattle({ playerBuild: STARTER, enemyBuild: OPPONENTS.fold.build, mapId: 'acid', rng: () => 0.5 });
  const r = E.calcDamage(S, S.p, S.e, 1);
  eq(r.counter, 'weak', '热能武器打电磁核心：被抗');
  // rng=0.5 → 浮动为 1
  const expect = Math.round(S.p.stats.atk * 1 * TUNE.resist * S.e.stats.mitigation);
  eq(r.dmg, expect, '伤害 = ATK × 克制 × 比例减伤');
  S.e.st.guard = true;
  eq(E.calcDamage(S, S.p, S.e, 1).dmg, Math.round(expect * TUNE.guardMult), '防御减伤 50%');
  S.e.st.guard = false; S.e.st.poison = { stacks: 3, turns: 3 };
  eq(E.calcDamage(S, S.p, S.e, 1).dmg, Math.round(S.p.stats.atk * TUNE.resist * S.e.stats.mitigation * (1 + 3 * TUNE.poison.vulnPerStack)), '中毒易伤');
}
{
  // 眩晕对称：敌我双方被眩晕后都失去下一次行动，随后一回合免疫
  for (const target of ['p', 'e']) {
    const S = E.newBattle({ playerBuild: STARTER, enemyBuild: STARTER, mapId: 'storm', rng: () => 0.5 });
    S[target].st.stun = 1;
    const ev = E.playRound(S, 'attack');
    ok(ev.some(e => e.type === 'skip' && e.actor === target), target + ' 被眩晕会跳过行动');
    eq(S[target].st.stun, 0, target + ' 眩晕消耗'); ok(S[target].st.stunImmune > 0, target + ' 获得眩晕免疫');
  }
}
{
  const S = E.newBattle({ playerBuild: { ...STARTER, weapon: 'w8' }, enemyBuild: STARTER, mapId: 'acid', rng: () => 0.5 });
  S.p.en = 100; S.e.st.stunImmune = 2;
  const ev = E.playRound(S, 'skill');
  ok(ev.some(e => e.type === 'resist'), '免疫期内眩晕无效');
}
{
  // 中毒：叠层上限、治疗减半
  const S = E.newBattle({ playerBuild: { ...STARTER, weapon: 'w3' }, enemyBuild: STARTER, mapId: 'storm', rng: () => 0.5 });
  for (let i = 0; i < 8; i++) { S.p.en = 100; E.playRound(S, 'skill'); if (S.over) break; }
  ok(!S.e.st.poison || S.e.st.poison.stacks <= TUNE.poison.maxStacks, '中毒不超过层数上限');
}
{
  // 战场灾害：同属性核心免疫并受益，其他核心掉血
  const S = E.newBattle({ playerBuild: OPPONENTS.toxin.build, enemyBuild: STARTER, mapId: 'acid', rng: () => 0.5 });
  S.round = 3; S.p.hp -= 100;
  const hp0 = S.p.hp, he0 = S.e.hp;
  const ev = E.playRound(S, 'defend');
  const hz = ev.find(e => e.type === 'hazard');
  ok(hz, '第 3 回合触发酸雨');
  ok(hz.results.find(r => r.target === 'p').kind === 'heal', '生化核心免疫酸雨并回血');
  ok(hz.results.find(r => r.target === 'e').kind === 'dmg', '非生化核心受伤');
}
{
  // 持续伤害和灾害伤害只算实际扣掉的生命，溢出部分不进伤害统计（它们决定经验）
  const mk = map => E.newBattle({ playerBuild: STARTER, enemyBuild: STARTER, mapId: map, rng: () => 0.5, ai: { skill: 0, defend: 1, ult: 0 } });
  const S = mk('storm');
  S.e.hp = 3; S.e.st.poison = { stacks: 5, turns: 3 };
  const p0 = S.p.dealt, e0 = S.e.taken;
  E.playRound(S, 'defend');
  ok(S.over && S.winner === 'p' && S.e.hp === 0, '毒伤可以致死');
  eq(S.e.taken - e0, 3, '毒伤溢出部分不计入承受伤害');
  eq(S.p.dealt - p0, 3, '毒伤溢出部分不计入造成伤害');
  const H = mk('acid'); H.round = 3; H.e.hp = 2;
  const h0 = H.e.taken;
  const ev = E.playRound(H, 'defend');
  const hz = ev.find(e => e.type === 'hazard');
  ok(hz && H.e.hp === 0, '灾害可以致死');
  eq(H.e.taken - h0, 2, '灾害溢出部分不计入承受伤害');
  const r = hz.results.find(x => x.target === 'e'); ok(r.value > 2 && r.lost === 2, '灾害事件同时带名义伤害和实际损失');
}
{
  // 过载：第 10 回合起攻击伤害递增
  const S = E.newBattle({ playerBuild: STARTER, enemyBuild: OPPONENTS.fold.build, mapId: 'acid', rng: () => 0.5 });
  const a = E.calcDamage(S, S.p, S.e, 1).dmg; S.round = 12;
  ok(E.calcDamage(S, S.p, S.e, 1).dmg > a, '过载使伤害变高');
}
{
  // 等级影响伤害
  const mk = lv => E.newBattle({ playerBuild: STARTER, enemyBuild: OPPONENTS.fold.build, mapId: 'acid', rng: () => 0.5, playerLevels: lv });
  ok(E.calcDamage(mk(lv3), mk(lv3).p, mk(lv3).e, 1).dmg > E.calcDamage(mk(), mk().p, mk().e, 1).dmg, '3 级武器造成更多伤害');
}

/* ---------------- 7. 随机对局：不变量 ---------------- */
section('随机对局不变量');
{
  const rng = E.mulberry32(20261013);
  const N = 4000; let rounds = 0, timeouts = 0, draws = 0, bad = 0;
  const badMsg = m => { bad++; if (bad <= 8) console.log('  ✗ ' + m); };
  const lvRand = b => { const o = {}; for (const id of Object.values(b)) o[id] = 1 + Math.floor(rng() * 5); return o; };
  for (let i = 0; i < N; i++) {
    const a = E.randomBuild(rng), b = E.randomBuild(rng), map = MAP_IDS[Math.floor(rng() * 3)];
    const S = E.newBattle({ playerBuild: a, enemyBuild: b, mapId: map, rng, playerLevels: lvRand(a), enemyLevels: lvRand(b), aiPlayer: { skill: 0.7, defend: 0.1, ult: 0.9 }, ai: { skill: 0.5, defend: 0.2, ult: 0.9 } });
    let ends = 0, g = 0, lastRound = 0;
    while (!S.over && g++ < 60) {
      const ev = E.playRound(S, E.chooseAI(S, 'p'));
      for (const e of ev) {
        for (const side of ['p', 'e']) {
          const f = e.snap[side];
          if (!(f.hp >= 0 && f.hp <= f.maxHp)) badMsg('HP 越界 ' + f.hp + '/' + f.maxHp);
          if (!(f.en >= 0 && f.en <= TUNE.enMax)) badMsg('EN 越界 ' + f.en);
          if (f.st.poison && f.st.poison.stacks > TUNE.poison.maxStacks) badMsg('毒层越界');
          if (Number.isNaN(f.hp) || Number.isNaN(f.en)) badMsg('NaN');
        }
        if (e.type === 'hit' && !(e.lost >= 0 && e.lost <= e.dmg)) badMsg('lost 与 dmg 关系错误');
        if (e.type === 'end') ends++;
        if (e.type === 'round') { if (e.round !== lastRound + 1) badMsg('回合号不连续 ' + lastRound + '→' + e.round); lastRound = e.round; }
      }
    }
    if (!S.over) badMsg('对局没有结束');
    if (ends !== 1) badMsg('end 事件数量 ' + ends);
    if (S.round > TUNE.maxRounds + 1) badMsg('回合数超过上限');
    if (S.winner === 'p' && S.p.hp <= 0) badMsg('胜者已倒下');
    if (S.winner === 'draw') draws++;
    if (S.reason === 'timeout') timeouts++;
    rounds += S.round;
  }
  ok(bad === 0, '不变量违例 ' + bad + ' 次');
  console.log(`  ${N} 场，平均 ${(rounds / N).toFixed(1)} 回合，超时 ${(timeouts / N * 100).toFixed(2)}%，平局 ${(draws / N * 100).toFixed(2)}%`);
  ok(timeouts / N < 0.02, '超时对局低于 2%');
}

/* ---------------- 8. 左右对称：同一对机体，换边后胜率一致 ---------------- */
section('左右对称');
{
  const rng = E.mulberry32(777), ai = { skill: 0.6, defend: 0.1, ult: 0.9 };
  let checked = 0, flagged = 0;
  for (let i = 0; i < 40; i++) {
    const a = E.randomBuild(rng), b = E.randomBuild(rng), map = MAP_IDS[i % 3];
    if (E.computeStats(a).spd === E.computeStats(b).spd) continue;      // 速度相同时我方先手，属于规则本身的不对称
    let wa = 0, wb = 0; const M = 600;
    for (let k = 0; k < M; k++) {
      const r1 = duel(a, b, { map, seed: 1000 + k, aiP: ai, aiE: ai }).S.winner, r2 = duel(b, a, { map, seed: 5000 + k, aiP: ai, aiE: ai }).S.winner;
      wa += (r1 === 'p' ? 1 : r1 === 'draw' ? 0.5 : 0); wb += (r2 === 'e' ? 1 : r2 === 'draw' ? 0.5 : 0);
    }
    checked++;
    const sigma = Math.sqrt(0.25 / M) * Math.SQRT2;
    if (Math.abs(wa - wb) / M > 4 * sigma) flagged++;
  }
  ok(flagged === 0, `左右互换后 A 的胜率应一致（检查 ${checked} 对，偏差超 4σ 的 ${flagged} 对）`);
}

/* ---------------- 9. NFC 写入页：英文、与当前部件表一致 ---------------- */
section('NFC 写入页');
{
  const tmp = path.join(require('os').tmpdir(), 'nfc-writer-test.html');
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'make-writer.js'), target, tmp], { stdio: 'pipe' });
  const w = fs.readFileSync(tmp, 'utf8');
  ok(w.includes('lang="en"'), '写入页 lang=en');
  ok(!/[\u4E00-\u9FFF]/.test(w), '写入页无中文');
  ok(w.includes('Android Chrome over https is required.'), '写入页说明要求的浏览器环境');
  ok(w.includes("'?card=' + id"), '写入页链接形如 <游戏地址>?card=<id>');
  ok(PARTS.every(p => w.includes(p.name) && w.includes('"id":"' + p.id + '"')), '写入页列出全部 ' + PARTS.length + ' 张卡（当前英文名 + id）');
  // R5-C 回归：非法 URL / 写入中锁选择 / 可取消 / 剪贴板提示指向 / 真按钮无嵌套
  ok(w.includes('Enter a full https:// URL'), '写入页对非法 URL 有明文提示');
  ok(w.includes('function parseHttpUrl') && w.includes('baseInvalid'), '写入页校验 http(s) URL');
  ok(w.includes('id="cancel"') && w.includes('AbortController') && w.includes('signal: writeCtl.signal'), '写入可用 AbortController 取消');
  ok(w.includes('busy ? \' disabled\' : \'\'') && w.includes('if (!c || busy) return;'), '写入进行中锁定选卡');
  ok(w.includes('The link is listed below.'), '剪贴板被挡时提示指向下方链接');
  ok(!/role="button"/.test(w) && /<button type="button" class="c"/.test(w) && !w.includes("'<button class=\"cp\""), '卡片是真 button 且不再嵌套交互控件');
}

console.log(`\n合计：${pass} 项通过，${fail} 项失败`);
process.exit(fail ? 1 : 0);

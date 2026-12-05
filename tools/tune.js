// 数值记分牌：用自动对战统计各武器 / 套装 / 等级 / 对手的胜率和对局长度。
// 用法：node tools/tune.js [index.html | 源目录] [每组对局数，默认 1500]
const fs = require('fs'), path = require('path'), vm = require('vm');
function load(target) {
  const ctx = { module: { exports: {} }, console }; vm.createContext(ctx);
  const codes = fs.statSync(target).isDirectory()
    ? ['core.js', 'art.js'].map(f => fs.readFileSync(path.join(target, f), 'utf8'))
    : [...fs.readFileSync(target, 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].slice(0, 2).map(x => x[1]);
  const out = {}; for (const c of codes) { ctx.module.exports = {}; vm.runInContext(c, ctx); Object.assign(out, ctx.module.exports); } return out;
}
const E = load(process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..', 'index.html'));
const N = +process.argv[3] || 1500;
const rng = E.mulberry32(424242);
const AI = { skill: 0.7, defend: 0.1, ult: 0.9 };
const maps = E.MAP_IDS;
function fight(a, b, la, lb, map) {
  const S = E.newBattle({ playerBuild: a, enemyBuild: b, mapId: map || maps[Math.floor(rng() * 3)], rng, playerLevels: la, enemyLevels: lb, aiPlayer: AI, ai: AI });
  let g = 0; while (!S.over && g++ < 60) E.playRound(S, E.chooseAI(S, 'p'));
  return S;
}
const pct = x => (x * 100).toFixed(1) + '%';
const uniformLv = (b, n) => E.levelsFor(b, n);
const slots = E.SLOTS;
const build = (w, h, t, l) => ({ weapon: w, head: h, torso: t, legs: l });
const wins = (fn, n) => { let w = 0, r = 0, to = 0; for (let i = 0; i < n; i++) { const S = fn(); w += S.winner === 'p' ? 1 : S.winner === 'draw' ? 0.5 : 0; r += S.round; if (S.reason === 'timeout') to++; } return { wr: w / n, rounds: r / n, to: to / n }; };
// 全部 1 级、随机对手：各武器胜率
console.log('— 全部 1 级，随机对手：武器胜率');
for (const p of E.PARTS.filter(p => p.slot === 'weapon')) {
  const r = wins(() => { const a = E.randomBuild(rng); a.weapon = p.id; return fight(a, E.randomBuild(rng)); }, N);
  console.log('  ' + p.id.padEnd(3) + p.name.padEnd(8, '　') + pct(r.wr) + '  ' + (p.rarity === 'rare' ? '稀有' : '普通'));
}
console.log('— 全部 1 级：套装 / 混搭胜率');
const setW = {}; for (const el of E.ELEMENT_IDS) setW[el] = 0;
{
  let sets = { thermal: [0, 0], electric: [0, 0], chem: [0, 0], none: [0, 0] };
  for (let i = 0; i < N * 6; i++) {
    const a = E.randomBuild(rng), b = E.randomBuild(rng), sa = E.computeStats(a).set || 'none';
    const S = fight(a, b); sets[sa][1]++; sets[sa][0] += S.winner === 'p' ? 1 : S.winner === 'draw' ? 0.5 : 0;
  }
  for (const k of Object.keys(sets)) console.log('  ' + k.padEnd(9) + pct(sets[k][0] / sets[k][1]) + '  (n=' + sets[k][1] + ')');
}
console.log('— 等级效应（同一机体，对手相同，只改我方等级）');
const lvTests = [
  ['起始机体 vs 随机对手(1级)', () => STARTER, 'rand'],
];
const STARTER = build('w1', 'h1', 't1', 'l1');
for (const lv of [1, 2, 3]) {
  const r = wins(() => fight(STARTER, E.randomBuild(rng), uniformLv(STARTER, lv), {}), N);
  console.log('  起始机体 ' + lv + ' 级 vs 随机 1 级对手：' + pct(r.wr));
}
const RARE = build('w8', 'h2', 't2', 'l2');
for (const lv of [1, 3, 5]) {
  const r = wins(() => fight(RARE, E.randomBuild(rng), uniformLv(RARE, lv), {}), N);
  console.log('  折域机体 ' + lv + ' 级 vs 随机 1 级对手：' + pct(r.wr));
}
console.log('— 等级差的净影响：两边机体随机，换边各打一半，高等级方的胜率');
function netLevel(hi, lo, n) {
  let w = 0, c = 0;
  for (let i = 0; i < n; i++) {
    const a = E.randomBuild(rng), b = E.randomBuild(rng);
    const s1 = fight(a, b, uniformLv(a, hi), uniformLv(b, lo)); w += s1.winner === 'p' ? 1 : s1.winner === 'draw' ? .5 : 0;
    const s2 = fight(b, a, uniformLv(b, lo), uniformLv(a, hi)); w += s2.winner === 'e' ? 1 : s2.winner === 'draw' ? .5 : 0; c += 2;
  }
  return w / c;
}
for (const [hi, lo] of [[1, 1], [2, 1], [3, 1], [3, 2], [5, 1], [5, 3]]) console.log('  ' + hi + ' 级 vs ' + lo + ' 级：' + pct(netLevel(hi, lo, N)));
console.log('— 起始机体 vs 三个预设对手（对手按自身等级）');
for (const id of ['toxin', 'medic', 'fold']) {
  const o = E.OPPONENTS[id];
  const row = [1, 2, 3].map(lv => pct(wins(() => fight(STARTER, o.build, uniformLv(STARTER, lv), uniformLv(o.build, o.lv)), N).wr));
  console.log('  vs ' + o.name + '(Lv' + o.lv + ')  我方 1/2/3 级：' + row.join(' / '));
}
console.log('— 掉落学习链：每一步换上刚拿到的克制武器');
{
  const steps = [['起始 vs 毒刃', STARTER, 'toxin'], ['毒爪 vs 折域', build('w3', 'h1', 't1', 'l1'), 'fold'], ['战锤 vs 急救师', build('w2', 'h1', 't1', 'l1'), 'medic']];
  for (const [t, b, id] of steps) {
    const o = E.OPPONENTS[id]; const r = wins(() => fight(b, o.build, uniformLv(b, 1), uniformLv(o.build, o.lv)), N);
    console.log('  ' + t.padEnd(10, '　') + pct(r.wr) + '，平均 ' + r.rounds.toFixed(1) + ' 回合');
  }
}
const all = wins(() => fight(E.randomBuild(rng), E.randomBuild(rng)), N * 2);
console.log('— 全部对局：平均 ' + all.rounds.toFixed(1) + ' 回合，超时 ' + pct(all.to));

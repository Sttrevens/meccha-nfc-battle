// 页面内检查：在浏览器里打开 index.html，把这个文件的内容粘进控制台（或用浏览器自动化执行），
// 然后运行  await __regress()  和  await __audit()。
//   __regress()：加速计时器，自动打 N 场随机对局，逐回合核对界面与引擎一致，并检查经验 / 掉落 / 撤退 / 随机战场 / NFC / 存档。
//   __audit()：逐个界面和弹层检查是否超出画面、文字是否被截断或过小（换不同窗口尺寸多跑几遍）。
// 注意：会改写浏览器里的存档，跑完需要的话用 ?reset=1 恢复。

window.__regress = async function (N) {
  N = N || 36;
  const M = window.__mecha, $ = s => document.querySelector(s), errs = [], fails = [];
  const fail = m => { if (fails.length < 25) fails.push(m); };
  window.addEventListener('error', e => errs.push(String(e.message)));
  window.addEventListener('unhandledrejection', e => errs.push('rej:' + e.reason));
  // 计时器加速（隐藏窗口里原生定时器会被限速）
  const mc = new MessageChannel(), q = []; mc.port1.onmessage = () => { const f = q.shift(); if (f) f(); };
  const realST = window.setTimeout;
  window.setTimeout = (fn, ms, ...a) => { q.push(() => fn(...a)); mc.port2.postMessage(0); return 0; };
  const tick = () => new Promise(r => setTimeout(r, 1));
  const waitUntil = async (c, max = 20000) => { for (let i = 0; i < max; i++) { if (c()) return true; await tick(); } return false; };
  const qa = s => [...document.querySelectorAll(s)];
  const hudOk = () => { const S = M.BT.S, t = s => $(s).textContent; return t('#hpt-p') === `${S.p.hp} / ${S.p.stats.maxHp}` && t('#hpt-e') === `${S.e.hp} / ${S.e.stats.maxHp}` && t('#ent-p') === `EN ${S.p.en}` && t('#ent-e') === `EN ${S.e.en}`; };
  const dismissReveals = async () => { let c = 0; while ($('#ov-reveal').classList.contains('show') && c++ < 10) { $('#rv-keep').click(); await tick(); } };
  try {
    const st = { battles: 0, rounds: 0, wins: 0, hudMismatch: 0, noResult: 0, timeouts: 0, titleBad: 0, levelUps: 0, rewards: 0, randomMaps: new Set() };
    const maps = ['acid', 'storm', 'lava', 'random'], opps = ['toxin', 'medic', 'fold', 'rookie'];
    for (let i = 0; i < N; i++) {
      if (i % 2 === 0) PARTS.forEach(p => M.G.owned.add(p.id)); else M.G.owned = new Set(['w1', 'h1', 't1', 'l1']);   // 偶数局全拥有；奇数局只有起始卡，用来检查掉落
      // 随机机体与随机成长
      M.G.build = randomBuild(Math.random); M.G.xp = {};
      for (const id of Object.values(M.G.build)) if (Math.random() < 0.7) M.G.xp[id] = Math.floor(Math.random() * 520);
      M.G.mapId = maps[i % 4]; M.G.oppId = opps[(i >> 1) % 4]; M.G.wins = i % 3 === 0 ? {} : { [M.G.oppId]: 1 };
      M.goRoot('hub'); M.go('sortie'); M.startBattle();
      if (window.MECHA3D && MECHA3D.supported && !document.querySelector('#arena canvas')) fail('GL: 战斗画布未挂载');
      const S = M.BT.S, xpBefore = { ...M.G.xp }, build = { ...M.G.build }, ownedBefore = new Set(M.G.owned), wasFirstWin = !M.G.wins[M.G.oppId];
      if (M.G.mapId === 'random') st.randomMaps.add(M.BT.mapId); else if (M.BT.mapId !== M.G.mapId) fail('地图不一致');
      if (!MAP_IDS.includes(M.BT.mapId)) fail('战斗地图无效 ' + M.BT.mapId);
      let g = 0;
      while (!S.over && g++ < 60) {
        if (!await waitUntil(() => S.over || (!M.BT.busy && ![...document.querySelectorAll('#action-bar .act')].every(b => b.disabled)))) { st.timeouts++; break; }
        if (S.over) break;
        const en = t => !$(`[data-act=${t}]`).disabled, r = Math.random();
        await M.doAction(en('ult') && r < .5 ? 'ult' : en('skill') && r < .6 ? 'skill' : r < .78 ? 'defend' : 'attack'); st.rounds++;
        if (!S.over && !hudOk()) st.hudMismatch++;
      }
      await waitUntil(() => $('#ov-result').classList.contains('show'), 3000);
      if (!$('#ov-result').classList.contains('show')) { st.noResult++; continue; }
      const w = S.winner, tt = $('#res-title').textContent;
      if ((w === 'p' && tt !== 'VICTORY') || (w === 'e' && tt !== 'DEFEAT') || (w === 'draw' && tt !== 'DRAW')) st.titleBad++;
      if (w === 'p') st.wins++;
      if (!hudOk()) st.hudMismatch++;
      // 经验：只有出战的 4 个部件变化，数值 = xpGain
      const g0 = xpGain(S, 'p');
      for (const sl of SLOTS) { const id = build[sl]; if ((M.G.xp[id] || 0) - (xpBefore[id] || 0) !== g0[sl]) fail('经验不符 ' + id + ' ' + ((M.G.xp[id] || 0) - (xpBefore[id] || 0)) + ' vs ' + g0[sl]); }
      for (const id of Object.keys(M.G.xp)) if (!Object.values(build).includes(id) && M.G.xp[id] !== xpBefore[id]) fail('未出战部件经验变化 ' + id);
      for (const id of Object.values(build)) if (M.lvOf(id) > levelCap(PART_BY_ID[id])) fail('等级超过上限 ' + id);
      st.levelUps += qa('#res-xp .xr.up').length;
      // 掉落：只有胜利才有；只会是普通部件；之前没有的
      const gained = [...M.G.owned].filter(id => !ownedBefore.has(id));
      if (w !== 'p' && gained.length) fail('未获胜却有掉落');
      for (const id of gained) { st.rewards++; if (PART_BY_ID[id].rarity !== 'common') fail('掉落了稀有部件 ' + id); }
      if (w === 'p' && (M.G.wins[M.G.oppId] || 0) < 1) fail('胜场未记录');
      if (w === 'p' && wasFirstWin && dropPool(M.G.oppId, ownedBefore).length && gained.length !== 1) fail('首胜应该必掉 1 件 ' + M.G.oppId + ' ' + gained.length);
      $('#res-home').click(); await tick(); await dismissReveals();
      if (window.MECHA3D && MECHA3D.supported && document.querySelector('#s-battle canvas')) fail('GL: 离开战斗后画布未卸载');
      st.battles++;
    }
    // 撤退：不给经验、不给掉落
    M.G.build = { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' }; M.G.xp = {}; M.G.mapId = 'acid'; M.G.oppId = 'toxin'; M.G.wins = {};
    M.goRoot('hub'); M.go('sortie'); M.startBattle();
    await waitUntil(() => !M.BT.busy);
    M.back(); await tick();
    const sheetOpen = $('#modal').classList.contains('show'); if (!sheetOpen) fail('撤退确认弹窗没出现');
    $('[data-flee-yes]').click(); await tick();
    if (Object.keys(M.G.xp).length) fail('撤退后不应有经验'); if (M.NAV.cur !== 's-sortie') fail('撤退后应回到出击准备，实际 ' + M.NAV.cur);
    // NFC（用模拟的 NDEFReader）
    const nfc = {};
    class FakeReader { constructor() { FakeReader.last = this; } async scan(o) { this.signal = o && o.signal; if (FakeReader.deny) { const e = new Error('x'); e.name = 'NotAllowedError'; throw e; } } }
    window.NDEFReader = FakeReader;
    M.G.owned = new Set(['w1', 'h1', 't1', 'l1']); M.goRoot('scan');
    await M.startNfc(); nfc.active = M.NFC.active; if (!nfc.active) fail('NFC 未开启');
    const rec = txt => ({ message: { records: [{ recordType: 'url', data: new TextEncoder().encode(txt) }] } });
    FakeReader.last.onreading(rec('https://example.com/play/index.html?card=w4,t2')); await tick();
    if (!M.G.owned.has('w4') || !M.G.owned.has('t2')) fail('NFC 读到卡后没有录入');
    await dismissReveals();
    FakeReader.last.onreading(rec('https://example.com/other')); await tick();
    if ($('#toast').textContent.indexOf('UNKNOWN CARD') < 0) fail('无关标签应提示');
    const sig = FakeReader.last.signal; M.goRoot('hub'); await tick();
    if (!sig.aborted || M.NFC.active) fail('离开扫描页应停止感应');
    FakeReader.deny = true; M.goRoot('scan'); await M.startNfc(); if (M.NFC.active) fail('被拒绝时不应进入感应状态');
    delete window.NDEFReader; M.goRoot('scan'); await M.startNfc(); if (M.NFC.active) fail('无 NFC 支持时不应进入感应状态');
    // R5-B: BATTLE splash 不叠层（撤退后 1.5 s 内重开）；战斗 HUD 的 FAST 切换与设置同源
    M.goRoot('hub'); M.go('sortie'); M.startBattle();
    M.startBattle();      // 立即重开：第二个 splash 出现时第一个必须已被移除
    const splashes = qa('.vs-splash').length;
    if (splashes !== 1) fail('BATTLE splash 叠层: ' + splashes);
    const fb = $('#btn-fast');
    if (!fb) fail('战斗 HUD 缺少 FAST 切换');
    else { const f0 = M.G.fast; fb.click(); if (M.G.fast !== !f0) fail('FAST 切换未改 G.fast'); if (fb.textContent !== (M.G.fast ? '2×' : '1×')) fail('FAST 按钮文案未同步: ' + fb.textContent); fb.click(); if (M.G.fast !== f0) fail('FAST 二次切换未还原'); }
    // GL 专享：战斗编排（F2/F3）、升级光柱（G3）、上下文事件（G2/C3/F4）、图片缓存（F1）
    if (window.MECHA3D && MECHA3D.supported) {
      const ast = MECHA3D.stage('arena');
      if (ast && !ast.__fxSpy) { const ofx = ast.fx.bind(ast); ast.__fxSpy = { names: [] }; ast.fx = (n, p) => { ast.__fxSpy.names.push(n); return ofx(n, p); }; }
      const ready = () => waitUntil(() => M.BT.S && (M.BT.S.over || (!M.BT.busy && ![...document.querySelectorAll('#action-bar .act')].every(b => b.disabled))));
      // F3 + F2：OVERDRIVE（特殊武器 w8）必须出 3D 特效；目标侧的 2D DOM 特效不再播放
      ['w8', 'h2', 't2', 'l2'].forEach(id => M.G.owned.add(id));
      M.G.build = { weapon: 'w8', head: 'h2', torso: 't2', legs: 'l2' }; M.G.xp = {}; M.G.wins = { medic: 1 }; M.G.oppId = 'medic'; M.G.mapId = 'acid';
      M.goRoot('hub'); M.go('sortie'); M.startBattle();
      await ready();
      M.BT.S.p.en = 100;
      ast.__fxSpy.names = [];
      const domFx = [];
      const obs = new MutationObserver(ms => ms.forEach(x => x.addedNodes.forEach(n => { if (n && n.className && /fxs/.test(String(n.className))) domFx.push(String(n.className)); })));
      obs.observe(document.querySelector('#fx'), { childList: true });
      await M.doAction('ult');
      obs.disconnect();
      if (!ast.__fxSpy.names.some(n => ['lightning', 'poison', 'shockwave'].includes(n))) fail('OVERDRIVE(w8) 没有 3D 特效: ' + ast.__fxSpy.names.join(','));
      if (domFx.some(c => /\b(zap|slash|shot)\b/.test(c))) fail('GL 模式下目标侧 2D 特效应停播: ' + domFx.join(','));
      // R5-B：技能必须与普攻区分开（元素轨迹 trail），OVERDRIVE 之后战斗继续时检查
      if (!M.BT.S.over) {
        M.BT.S.p.en = 100; ast.__fxSpy.names = [];
        await M.doAction('skill');
        if (!ast.__fxSpy.names.includes('trail')) fail('技能缺少元素轨迹 trail FX: ' + ast.__fxSpy.names.join(','));
      }
      // G2/C3/F4：上下文丢失退回 2D；恢复后清掉 2D，不能共存
      window.dispatchEvent(new CustomEvent('mecha3dcontext', { detail: { supported: false } })); await tick(); await tick();
      if (document.querySelector('#arena canvas') || document.querySelectorAll('#arena .mecha svg').length < 2) fail('上下文丢失后没有退回 2D');
      window.dispatchEvent(new CustomEvent('mecha3dcontext', { detail: { supported: true } }));
      await waitUntil(() => !!document.querySelector('#arena canvas'), 3000);
      await tick();
      const svgN = document.querySelectorAll('#arena .mecha svg').length;
      if (svgN > 0 || !document.querySelector('#mw-p').classList.contains('gl3') || !document.querySelector('#mw-e').classList.contains('gl3')) fail('上下文恢复后 2D/3D 共存 svg=' + svgN);
      M.back(); await tick();
      const fleeBtn = document.querySelector('[data-flee-yes]'); if (fleeBtn) { fleeBtn.click(); await tick(); }
      // G3：升级光柱在结算层弹出前播放
      M.G.owned = new Set(['w1', 'h1', 't1', 'l1']); M.G.xp = { w1: 40, h1: 40, t1: 40, l1: 40 };
      M.G.build = { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' }; M.G.oppId = 'rookie'; M.G.mapId = 'acid'; M.G.wins = { rookie: 1 };
      M.goRoot('sortie'); M.startBattle();
      await ready();
      ast.__fxSpy.names = [];
      M.BT.S.e.hp = 1; await M.doAction('attack');
      await waitUntil(() => document.querySelector('#ov-result').classList.contains('show'), 3000);
      if (!ast.__fxSpy.names.includes('levelup')) fail('升级时 3D 光柱没有播放: ' + ast.__fxSpy.names.join(','));
      document.querySelector('#res-home').click(); await tick(); await dismissReveals();
      // F1：重渲染时缓存图片同步就位，不应从占位重新淡出（图片生成需要真实时间，先恢复原生定时器预热缓存）
      M.REV.deferred.splice(0);
      window.setTimeout = realST;
      try {
        M.goRoot('sortie');
        const primed = await waitUntil(() => { const i = document.querySelector('#so-mecha img.gl-img'); return i && i.classList.contains('on'); }, 4000);
        if (!primed) fail('3D 机体图长时间没有生成');
        M.RENDER.sortie();
        const reImg = document.querySelector('#so-mecha img.gl-img');
        if (reImg && !reImg.classList.contains('on')) fail('重渲染后缓存图片不应重新淡出');
        M.goRoot('hub');
      } finally { window.setTimeout = (fn, ms, ...a) => { q.push(() => fn(...a)); mc.port2.postMessage(0); return 0; }; }
    }
    // 存档：旧版（v2）存档迁移 + 脏数据清洗
    const SAVE = 'mecha_nfc_demo_v3', OLD = 'mecha_nfc_demo_v2'; const keep = [localStorage.getItem(SAVE), localStorage.getItem(OLD)];
    localStorage.removeItem(SAVE);
    localStorage.setItem(OLD, JSON.stringify({ owned: ['w1', 'h1', 't1', 'l1', 'w3', 'bogus'], build: { weapon: 'w3', head: 'h1', torso: 't1', legs: 'l1' }, mapId: 'storm', oppId: 'fold', wins: { toxin: 1 }, fast: true }));
    M.G.owned = new Set(); M.G.xp = {}; M.load();
    if (!M.G.owned.has('w3') || M.G.owned.has('bogus') || M.G.build.weapon !== 'w3' || M.G.mapId !== 'storm' || M.G.oppId !== 'fold' || !M.G.fast) fail('v2 存档迁移失败');
    localStorage.setItem(SAVE, JSON.stringify({ owned: 'x', xp: { w1: 'abc', zz: 5, w9: -3, h1: 77.9 }, build: { weapon: 'w9' }, mapId: 'nope', oppId: '__proto__', wins: [], fast: 0 }));
    M.G.owned = new Set(); M.G.xp = {}; M.G.build = { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' }; M.G.mapId = 'acid'; M.G.oppId = 'toxin'; M.load();
    if (M.G.build.weapon !== 'w1' || M.G.xp.h1 !== 77 || M.G.xp.w1 || M.G.xp.zz || M.G.xp.w9 || M.G.mapId !== 'acid' || M.G.oppId !== 'toxin') fail('脏存档没有被清洗 ' + JSON.stringify(M.G.xp));
    localStorage.setItem(SAVE, JSON.stringify({ owned: ['w1', 'h1', 't1', 'l1'], build: {}, mapId: 'random' })); M.load(); if (M.G.mapId !== 'random') fail('随机战场没有被保存');
    // G7：wins 只接受已知对手的正整数普通对象；fast 必须是布尔 true；经验按满级截断
    localStorage.setItem(SAVE, JSON.stringify({ owned: ['w1', 'h1', 't1', 'l1'], wins: [1, 2], fast: 'false', xp: { w1: 99999 } }));
    M.G.wins = {}; M.G.fast = false; M.load();
    if (Array.isArray(M.G.wins) || Object.keys(M.G.wins).length) fail('wins 数组不应被接受');
    if (M.G.fast !== false) fail('fast 字符串不应为真');
    if (M.G.xp.w1 !== TUNE.level.xp[levelCap(PART_BY_ID.w1) - 1]) fail('经验应按满级截断，实际 ' + M.G.xp.w1);
    localStorage.setItem(SAVE, JSON.stringify({ owned: ['w1', 'h1', 't1', 'l1'], wins: { toxin: 2, bogus: 5, medic: 'x', fold: -1, '__proto__': 3 } }));
    M.load();
    if (M.G.wins.toxin !== 2 || Object.keys(M.G.wins).length !== 1) fail('wins 清洗失败 ' + JSON.stringify(M.G.wins));
    // G1/C2：save() 与存档里已有的数据合并（别的标签页可能扫过卡），本地更新赢；reset 覆盖不合并
    localStorage.setItem(SAVE, JSON.stringify({ owned: ['w1', 'h1', 't1', 'l1', 'w3', 'h2'], xp: { w3: 60 }, wins: { medic: 2 }, fast: false }));
    M.G.owned = new Set(['w1', 'h1', 't1', 'l1']); M.G.xp = { w1: 20 }; M.G.wins = {};
    M.save();
    const mg = JSON.parse(localStorage.getItem(SAVE));
    if (!['w3', 'h2'].every(id => mg.owned.includes(id))) fail('save 合并丢失部件 ' + mg.owned);
    if (mg.xp.w3 !== 60 || mg.xp.w1 !== 20) fail('save 合并 xp 错误 ' + JSON.stringify(mg.xp));
    if ((mg.wins.medic || 0) !== 2) fail('save 合并 wins 错误 ' + JSON.stringify(mg.wins));
    M.G.xp = { w1: 80 }; M.save();
    if (JSON.parse(localStorage.getItem(SAVE)).xp.w1 !== 80) fail('save 合并：本地更高的 xp 应保留');
    M.G.fast = true; M.resetAll();
    const rs = JSON.parse(localStorage.getItem(SAVE));
    if (rs.owned.length !== 4) fail('reset 应覆盖存档而不是合并：' + rs.owned.length);
    if (rs.fast !== true) fail('reset 不应改动 FAST BATTLE 设置');
    M.G.fast = false;
    // storage 事件：另一个标签页写入后，本标签页要重新载入
    M.goRoot('hub'); await tick();
    localStorage.setItem(SAVE, JSON.stringify({ owned: ['w1', 'h1', 't1', 'l1', 'w9'], xp: {}, wins: {}, fast: false }));
    window.dispatchEvent(new StorageEvent('storage', { key: SAVE_KEY }));
    await tick();
    if (!M.G.owned.has('w9')) fail('storage 事件后未载入新部件');
    // R1：3D 档位换算必须和 core.visualTier 一致（rig.js tierFor 契约: lv>=5→2, lv>=3→1, 否则 0）
    const tierFor3D = lv => lv >= 5 ? 2 : lv >= 3 ? 1 : 0;
    let tierBad = 0;
    for (const p of PARTS) for (let lv = 1; lv <= 6; lv++) {
      const b = { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' }; b[p.slot] = p.id;
      const mapped = M.lvMap3D(b, { [p.id]: lv })[p.id];
      if (tierFor3D(mapped) !== visualTier(p, lv)) tierBad++;
    }
    if (tierBad) fail('3D 档位与 visualTier 不一致 ' + tierBad + ' 处');
    // G4：多张翻牌时，第一张也要给出 QUEUED 提示
    await dismissReveals(); M.REV.queue.splice(0); M.REV.deferred.splice(0);
    M.queueReveal('w4', 'NEW CARD'); M.queueReveal('t2', 'NEW CARD');
    await tick();
    if (!/QUEUED · 1/.test(document.querySelector('#rv-note').innerHTML)) fail('多张翻牌时第一张缺少 QUEUED 提示');
    await dismissReveals();
    if (keep[0] === null) localStorage.removeItem(SAVE); else localStorage.setItem(SAVE, keep[0]);
    if (keep[1] === null) localStorage.removeItem(OLD); else localStorage.setItem(OLD, keep[1]);
    return JSON.stringify({ st: { ...st, randomMaps: [...st.randomMaps] }, fails, errs: errs.slice(0, 6) });
  } finally { window.setTimeout = realST; }
};

window.__audit = async function () {
  const M = window.__mecha, $ = s => document.querySelector(s), out = [], fonts = {};
  if (!document.getElementById('__noanim')) { const st = document.createElement('style'); st.id = '__noanim'; st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.appendChild(st); }
  const ph = () => $('#phone').getBoundingClientRect();
  const tick = () => new Promise(r => setTimeout(r, 20));
  const desc = e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : '');
  const scroller = el => { for (let e = el.parentElement; e && e.id !== 'phone'; e = e.parentElement) { const o = getComputedStyle(e); if (/(auto|scroll)/.test(o.overflowY)) return e; } return null; };
  const hit = (a, b) => !(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1);
  const CONTAINERS = '.hub-body,.scan-body,.hg-body,.so-body,.rules-wrap,.hub-side,.statrow,.tiles,.maps,.opps,.slot-tabs,#hg-grid,.desk,#lobby-body,.tb,.scan-left,.hg-left,.hg-right,.so-left,.so-mid,.so-right,.res-box,.rank-body,.duo-slots,.fr-list,.setrow';
  function siblings(label, root) {
    for (const c of root.querySelectorAll(CONTAINERS)) {
      const cs = getComputedStyle(c); if (cs.display === 'none') continue;
      const scrollX = /(auto|scroll)/.test(cs.overflowX);
      const kids = [...c.children].filter(k => { const ks = getComputedStyle(k); const r = k.getBoundingClientRect(); return ks.display !== 'none' && ks.position !== 'absolute' && ks.position !== 'fixed' && r.width > 0 && r.height > 0; });
      for (let i = 0; i < kids.length; i++) for (let j = i + 1; j < kids.length; j++) if (hit(kids[i].getBoundingClientRect(), kids[j].getBoundingClientRect())) out.push(label + ': 兄弟元素重叠 ' + desc(kids[i]) + ' × ' + desc(kids[j]));
      if (!scrollX && c.scrollWidth > c.clientWidth + 1) out.push(label + ': 容器内容超宽 ' + desc(c) + ' ' + c.scrollWidth + '>' + c.clientWidth);
    }
  }
  function check(label, root) {
    siblings(label, root);
    const copy = root.innerText.replace(/\bVS AI\b/g, '');
    const banned = /\b(?:placeholder|prototype|demo|coming soon|TODO|Steven|Jonathan|AI|lorem)\b/ig;
    for (const word of copy.match(banned) || []) out.push(label + ': banned copy "' + word + '"');
    const P = ph(), tol = 1.5;
    for (const e of root.querySelectorAll('*')) {
      if (e.closest('svg') && e.tagName.toLowerCase() !== 'svg') continue;
      if (e.classList.contains('tl-ring')) continue;
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const sc = scroller(e);
      if (sc) { const sr = sc.getBoundingClientRect(); if (r.right > sr.right + tol || r.left < sr.left - tol) out.push(label + ': 滚动区内水平溢出 ' + desc(e)); }
      else if (r.left < P.left - tol || r.right > P.right + tol || r.top < P.top - tol || r.bottom > P.bottom + tol) out.push(label + ': 超出画面 ' + desc(e) + ' [' + Math.round(r.left - P.left) + ',' + Math.round(r.top - P.top) + ' → ' + Math.round(r.right - P.left) + ',' + Math.round(r.bottom - P.top) + ']');
      if (cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) out.push(label + ': 文字被截断 "' + e.textContent.trim().slice(0, 14) + '"');
      if (!sc && (cs.overflowY === 'hidden' || cs.overflow === 'hidden') && e.scrollHeight > e.clientHeight + 2 && !e.classList.contains('bar') && !e.classList.contains('mecha') && !e.classList.contains('bg') && e.id !== 'arena' && e.id !== 'fx' && !e.classList.contains('fighters') && !e.classList.contains('pc-art')) out.push(label + ': 内容被裁 ' + desc(e) + ' ' + e.scrollHeight + '>' + e.clientHeight);
      if (e.children.length === 0 && e.textContent.trim()) {
        const fs = parseFloat(cs.fontSize); const k = Math.floor(fs * 2) / 2; fonts[k] = (fonts[k] || 0) + 1;
        if (fs < 8.4) out.push(label + ': 字号过小 ' + fs.toFixed(1) + 'px "' + e.textContent.trim().slice(0, 10) + '"');
        // 短标签（名称、数值）被挤得折行，通常说明这一列太窄
        const txt = e.textContent.trim(); const lh = parseFloat(cs.lineHeight) || fs * 1.3;
        if (txt.length <= 8 && cs.whiteSpace !== 'nowrap' && r.height > lh * 1.7 && e.tagName !== 'BUTTON') out.push(label + ': 短标签被折行 "' + txt + '" (' + Math.round(r.width) + '×' + Math.round(r.height) + 'px)');
      }
    }
    // SVG 文字（规则页属性三角）按渲染缩放折算有效字号，不得低于 9px
    for (const t of root.querySelectorAll('svg text')) {
      const svg = t.closest('svg'), vb = svg && svg.viewBox && svg.viewBox.baseVal;
      if (!vb || !vb.width) continue;
      const sr = svg.getBoundingClientRect(); if (!sr.width) continue;
      const efs = parseFloat(getComputedStyle(t).fontSize) * (sr.width / vb.width);
      if (efs > 0 && efs < 9) out.push(label + ': SVG 字号过小 ' + efs.toFixed(1) + 'px "' + t.textContent.trim().slice(0, 10) + '"');
    }
  }
  for (const n of ['hub', 'scan', 'hangar', 'sortie', 'rules', 'lobby', 'friend', 'duo', 'rank', 'board']) { M.goRoot(n); await tick(); check(n, $('#s-' + n)); }
  M.goRoot('hangar'); for (const s of ['weapon', 'head', 'torso', 'legs']) { M.G.slotTab = s; M.G.focus = null; M.RENDER.hangar(); await tick(); check('hangar:' + s, $('#s-hangar')); }
  // R5-D1: 出击页四个对手必须全部可见（不许滚动）、HOME 徽标不得压到 matchup 标签、地图说明必须完整、规则三角图必须可读
  M.goRoot('sortie'); await tick();
  const soOpps = $('#so-opps');
  if (soOpps && soOpps.scrollHeight > soOpps.clientHeight + 1) out.push('sortie: 对手列表需要滚动 ' + soOpps.scrollHeight + '>' + soOpps.clientHeight);
  for (const row of document.querySelectorAll('.opp.home')) {
    const hb = row.querySelector('.homebd');
    if (hb) { const hr = hb.getBoundingClientRect(); for (const m of row.querySelectorAll('.mu')) if (hit(hr, m.getBoundingClientRect())) out.push('sortie: HOME 徽标压到 matchup 标签'); }
  }
  const mapText = $('#map-text');
  if (mapText && mapText.scrollHeight > mapText.clientHeight + 1) out.push('sortie: 地图说明被裁 ' + mapText.scrollHeight + '>' + mapText.clientHeight);
  M.goRoot('rules'); await tick();
  const tri = document.querySelector('.tri');
  if (tri && tri.getBoundingClientRect().height < 120) out.push('rules: 克制三角图太矮 ' + Math.round(tri.getBoundingClientRect().height) + 'px');
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === 's-title')); await tick(); check('title', $('#s-title'));
  M.goRoot('lobby'); await tick();
  const dest = { duo: 's-duo', friend: 's-friend', rank: 's-rank', board: 's-board' };
  for (const k of Object.keys(dest)) {
    $(`[data-lobby=${k}]`).click(); await tick();
    if (M.NAV.cur !== dest[k]) out.push('lobby:' + k + ': 应进入 ' + dest[k] + '，实际 ' + M.NAV.cur);
    check('lobby:' + k, $('#' + dest[k]));
    M.goRoot('lobby'); await tick();
  }
  M.goRoot('hub'); $('#btn-settings').click(); await tick(); check('settings', $('#sheet')); $('#sheet [data-close]').click(); await tick();
  // R5-C：音频设置回归——静音按钮、三个开关、存档持久化，跑完恢复默认
  try {
    const S = window.SFX;
    if (!S || typeof S.play !== 'function' || typeof S.state !== 'function') out.push('audio: window.SFX 缺失或接口不全');
    else {
      const mb = $('#btn-mute');
      if (!mb) out.push('audio: 缺少 #btn-mute');
      else {
        mb.click(); await tick();
        if (S.state().muted !== true) out.push('audio: 静音按钮未生效');
        if (!mb.classList.contains('off')) out.push('audio: 静音没有视觉反馈');
        mb.click(); await tick();
        if (S.state().muted !== false) out.push('audio: 取消静音未生效');
        if (mb.classList.contains('off')) out.push('audio: 取消静音后仍显示 off');
      }
      $('#btn-settings').click(); await tick();
      for (const k of ['sfx', 'music', 'haptics']) {
        const b = $(`#sheet [data-set="${k}"]`);
        if (!b) { out.push('audio: 设置缺少 ' + k + ' 开关'); continue; }
        b.click(); await tick();
        if (S.state()[k] !== false) out.push('audio: ' + k + ' 关闭未生效');
        const b2 = $(`#sheet [data-set="${k}"]`);
        if (b2) { b2.click(); await tick(); }
        if (S.state()[k] !== true) out.push('audio: ' + k + ' 恢复未生效');
      }
      $('#sheet [data-close]').click(); await tick();
      M.G.settings.muted = true; M.save(); M.load();
      if (M.G.settings.muted !== true || S.state().muted !== true) out.push('audio: muted 未随存档持久化/同步');
      M.G.settings = { sfx: true, music: true, haptics: true, muted: false }; M.save(); M.load();
      if (S.state().muted !== false) out.push('audio: 恢复默认后仍静音');
    }
  } catch (e) { out.push('audio: 回归异常 ' + e.message); }
  M.G.owned.delete('t3'); M.scanCard('t3', 'desk'); await tick(); await tick(); check('reveal', $('#ov-reveal')); $('#rv-keep').click(); await tick();
  // 拍摄模式：假扫描、cue 触发、已拥有卡片仍翻牌、关闭后触发无效
  try {
    const t = M.shoot;
    M.goRoot('hub'); await tick();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); await tick();
    if ($('#invite').classList.contains('show')) out.push('shoot: 关闭状态下触发键仍然生效');
    $('#btn-settings').click(); await tick();
    $('#sheet [data-set="shoot"]').click(); await tick();
    if (!t.on) out.push('shoot: 模式开关未生效');
    $('#sheet [data-shoot="panel"]').click(); await tick();
    check('shoot', $('#sheet'));
    t.cues = ['w3']; t.delay = 0; t.reveal = 'NEW CARD';
    M.G.owned = new Set(['w1', 'h1', 't1', 'l1']);
    $('#sheet [data-close]').click(); await tick();
    M.goRoot('scan'); await tick();
    $('#btn-nfc').click(); await tick();
    if (!t.waiting) out.push('shoot: SCAN 未进入等待');
    if (!/HOLD CARD/.test($('#nfc-state').textContent)) out.push('shoot: 等待文案缺失');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true })); await tick();
    if (t.waiting) out.push('shoot: 触发键没有开火');
    if (!$('#ov-reveal').classList.contains('show')) out.push('shoot: cue 未翻牌');
    if (!M.G.owned.has('w3')) out.push('shoot: cue 未入库');
    $('#rv-keep').click(); await tick();
    t.cues = ['w1']; t.delay = 0;
    $('#btn-nfc').click(); await tick();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await tick();
    if (!$('#ov-reveal').classList.contains('show')) out.push('shoot: 已拥有 cue 未翻牌');
    if (/^OWNED/.test($('#toast').textContent)) out.push('shoot: 已拥有 cue 提示了 OWNED');
    $('#rv-keep').click(); await tick();
    M.goRoot('hub'); await tick(); $('#btn-settings').click(); await tick();
    $('#sheet [data-set="shoot"]').click(); await tick();
    if (t.on) out.push('shoot: 模式关闭失败');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await tick();
    if ($('#invite').classList.contains('show')) out.push('shoot: 关闭后触发键仍然生效');
  } catch (e) { out.push('shoot: 回归异常 ' + e.message); }
  M.goRoot('hub');
  const info = { vp: [innerWidth, innerHeight], rem: +parseFloat(getComputedStyle(document.documentElement).fontSize).toFixed(2), phone: [Math.round(ph().width), Math.round(ph().height)], framed: document.body.classList.contains('framed'), portrait: document.body.classList.contains('portrait') };
  // C1：无框模式下 #phone 必须落在安全区内（刘海 / 横条通过 CDP safe-area override 或真机注入 env()）
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;top:0;left:0;visibility:hidden;pointer-events:none;padding-top:env(safe-area-inset-top,0px);padding-right:env(safe-area-inset-right,0px);padding-bottom:env(safe-area-inset-bottom,0px);padding-left:env(safe-area-inset-left,0px)';
  document.body.appendChild(probe);
  const pcs = getComputedStyle(probe);
  const ins = { t: parseFloat(pcs.paddingTop) || 0, r: parseFloat(pcs.paddingRight) || 0, b: parseFloat(pcs.paddingBottom) || 0, l: parseFloat(pcs.paddingLeft) || 0 };
  probe.remove();
  info.insets = ins;
  if (!info.framed && !info.portrait) {
    const P = ph();
    if (P.width > innerWidth - ins.l - ins.r + 1.5) out.push('phone 宽度超出安全区 ' + Math.round(P.width) + '>' + Math.round(innerWidth - ins.l - ins.r));
    if (P.height > innerHeight - ins.t - ins.b + 1.5) out.push('phone 高度超出安全区 ' + Math.round(P.height) + '>' + Math.round(innerHeight - ins.t - ins.b));
  }
  return JSON.stringify({ info, issues: [...new Set(out)].slice(0, 40), nIssues: new Set(out).size, minFont: Math.min(...Object.keys(fonts).map(Number)) });
};

// 战斗界面：在极端状态（双方同时挂满状态标签、回合横幅最长）下，检查各块 UI 是否互相重叠或超出画面。
window.__battleAudit = async function () {
  const M = window.__mecha, $ = s => document.querySelector(s);
  const mc = new MessageChannel(), q = []; mc.port1.onmessage = () => { const f = q.shift(); if (f) f(); };
  const realST = window.setTimeout; window.setTimeout = (fn, ms, ...a) => { q.push(() => fn(...a)); mc.port2.postMessage(0); return 0; };
  const tick = () => new Promise(r => setTimeout(r, 1));
  const out = [];
  try {
    if (!document.getElementById('__noanim')) { const st = document.createElement('style'); st.id = '__noanim'; st.textContent = '*,*::before,*::after{animation:none!important;transition:none!important}'; document.head.appendChild(st); }
    PARTS.forEach(p => M.G.owned.add(p.id));
    M.G.build = { weapon: 'w3', head: 'h3', torso: 't3', legs: 'l3' }; M.G.xp = { w3: 200, t3: 450, h3: 200, l3: 200 };
    M.G.oppId = 'medic'; M.G.mapId = 'storm'; M.goRoot('hub'); M.go('sortie'); M.startBattle();
    for (let i = 0; i < 400; i++) await tick();
    if (window.MECHA3D && MECHA3D.supported) {
      if (!document.querySelector('#arena canvas')) out.push('GL: arena 画布缺失');
      if (MECHA3D.error) out.push('GL: 渲染错误 ' + MECHA3D.error);
      const __st = MECHA3D.stage('arena');
      if (__st && __st.env && __st.env.reflectors && __st.env.reflectors.length > 4) out.push('GL: 反射材质泄漏 ' + __st.env.reflectors.length);
      if (__st && __st.fxPool && __st.fxPool.pool.some(e => e.age < e.life && !e.group.visible)) out.push('GL: FX 池状态异常');
      const r3 = $('#mw-p').getBoundingClientRect();
      if (r3.width < 20 || r3.height < 20) out.push('GL: 锚点未随 3D 机体定位 ' + Math.round(r3.width) + 'x' + Math.round(r3.height));
    }
    const S = M.BT.S;
    for (const f of [S.p, S.e]) { f.st.stun = 1; f.st.poison = { stacks: 3, turns: 2 }; f.st.weaken = { pct: .4, turns: 2 }; f.st.empower = { pct: .2, turns: 2 }; f.st.guard = true; }
    M.applySnap({ p: { hp: S.p.hp, maxHp: S.p.stats.maxHp, en: S.p.en, st: S.p.st }, e: { hp: S.e.hp, maxHp: S.e.stats.maxHp, en: S.e.en, st: S.e.st } });
    $('#round-banner').textContent = 'ROUND 12 · ENEMY FIRST';
    $('#bt-alerts').innerHTML = '<span class="al hz">TURN END · ' + S.map.hazard.name + '</span><span class="al ov">OVERLOAD +45%</span>';
    await tick();
    const ph = $('#phone').getBoundingClientRect();
    const ids = ['#hud-p', '#hud-e', '.bt-top', '#battle-log', '#action-bar', '#battle-skill'];
    const R = Object.fromEntries(ids.map(s => [s, $(s).getBoundingClientRect()]));
    for (const s of ids) { const r = R[s]; if (r.left < ph.left - 1 || r.right > ph.right + 1 || r.top < ph.top - 1 || r.bottom > ph.bottom + 1) out.push('超出画面 ' + s); }
    const hit = (a, b) => !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (hit(R[ids[i]], R[ids[j]])) out.push('重叠 ' + ids[i] + ' × ' + ids[j]);
    const mw = { p: $('#mw-p').getBoundingClientRect(), e: $('#mw-e').getBoundingClientRect() };
    const info = {};
    for (const side of ['p', 'e']) for (const s of ['#hud-p', '#hud-e', '#battle-log', '#action-bar', '#battle-skill', '.bt-top']) if (hit(mw[side], R[s])) info['机体' + side + '压到' + s] = Math.round(Math.min(mw[side].bottom, R[s].bottom) - Math.max(mw[side].top, R[s].top)) + 'px 高';
    for (const side of ['p', 'e']) { const c = $('#chips-' + side).getBoundingClientRect(); if (c.right > ph.right + 1 || c.left < ph.left - 1) out.push('状态标签超出画面 ' + side); }
    for (const e of document.querySelectorAll('#s-battle *')) { const cs = getComputedStyle(e); if (cs.display === 'none') continue; if (cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) out.push('文字被截断 "' + e.textContent.trim().slice(0, 12) + '"'); }
    const hudH = Math.round($('#hud-p').getBoundingClientRect().height);
    M.goRoot('hub');
    return JSON.stringify({ vp: [innerWidth, innerHeight], rem: +parseFloat(getComputedStyle(document.documentElement).fontSize).toFixed(2), out, info, hudH });
  } finally { window.setTimeout = realST; }
};

// 回归：赢了拿到掉落后，立刻点"再战一局"——战利品翻牌不能盖在新战斗上，也不能让经验记到没出战的部件上。
window.__regressReveal = async function () {
  const M = window.__mecha, $ = s => document.querySelector(s), fails = [];
  const mc = new MessageChannel(), q = [], held = [];
  mc.port1.onmessage = () => { const f = q.shift(); if (f) f(); };
  const realST = window.setTimeout;
  window.setTimeout = (fn, ms, ...a) => { if (ms === 950) { held.push(() => fn(...a)); return 0; } q.push(() => fn(...a)); mc.port2.postMessage(0); return 0; };   // 950ms 的计时器是战利品翻牌（界面里独有的数值），先扣住，模拟玩家手快
  const tick = () => new Promise(r => setTimeout(r, 1));
  const waitUntil = async (c, max = 20000) => { for (let i = 0; i < max; i++) { if (c()) return true; await tick(); } return false; };
  const ready = () => waitUntil(() => !M.BT.busy && ![...document.querySelectorAll('#action-bar .act')].every(b => b.disabled));
  try {
    M.G.owned = new Set(['w1', 'h1', 't1', 'l1']); M.G.xp = {}; M.G.wins = {}; M.G.fast = false;
    M.G.build = { weapon: 'w1', head: 'h1', torso: 't1', legs: 'l1' }; M.G.oppId = 'toxin'; M.G.mapId = 'acid';
    M.goRoot('hub'); M.go('sortie'); M.startBattle(); await ready();
    M.BT.S.e.hp = 1; await M.doAction('attack');
    await waitUntil(() => $('#ov-result').classList.contains('show'), 3000);
    if (!M.G.owned.has('w3')) fails.push('首胜没有掉落酸蚀毒爪');
    $('#res-again').click(); await tick();                      // 玩家在翻牌出现之前就点了再战一局
    held.splice(0).forEach(f => f()); await tick();             // 现在放出翻牌计时器
    if ($('#ov-reveal').classList.contains('show')) fails.push('战利品翻牌盖在了新战斗上');
    if (M.REV.deferred.length !== 1) fails.push('战利品应该被存起来，实际 ' + M.REV.deferred.length);
    M.G.build = { ...M.G.build, weapon: 'w3' };                 // 极端情况：战斗中途出战部件被改（不应该影响这场的经验归属）
    await ready(); M.BT.S.e.hp = 1; await M.doAction('attack');
    await waitUntil(() => $('#ov-result').classList.contains('show'), 3000);
    if (!(M.G.xp.w1 > 0)) fails.push('经验应记在开战时的武器 w1'); if (M.G.xp.w3) fails.push('没出战的 w3 不该有经验：' + M.G.xp.w3);
    $('#res-home').click(); await tick();
    held.splice(0).forEach(f => f());
    await waitUntil(() => $('#ov-reveal').classList.contains('show'), 3000);
    if (!$('#ov-reveal').classList.contains('show')) fails.push('回到主页后，存着的战利品应该翻出来');
    else if ($('#rv-title').textContent !== 'LOOT') fails.push('翻牌标题不对：' + $('#rv-title').textContent);
    let c = 0; while ($('#ov-reveal').classList.contains('show') && c++ < 5) { $('#rv-keep').click(); await tick(); }
    // 结算幂等：同一场战斗重复调用 showResult，经验和胜场不能翻倍
    M.startBattle(); await ready(); M.BT.S.e.hp = 1; await M.doAction('attack'); await waitUntil(() => $('#ov-result').classList.contains('show'), 3000);
    const xp1 = JSON.stringify(M.G.xp), wins1 = JSON.stringify(M.G.wins);
    M.showResult({ winner: M.BT.S.winner }); M.showResult({ winner: M.BT.S.winner });
    if (JSON.stringify(M.G.xp) !== xp1 || JSON.stringify(M.G.wins) !== wins1) fails.push('重复调用 showResult 不应该再次入账');
    held.splice(0).forEach(f => f()); await tick(); c = 0; while ($('#ov-reveal').classList.contains('show') && c++ < 5) { $('#rv-keep').click(); await tick(); }
    $('#res-home').click(); await tick();
  } finally { window.setTimeout = realST; }
  return JSON.stringify({ fails });
};

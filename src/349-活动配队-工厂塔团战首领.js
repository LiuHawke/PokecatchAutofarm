  /* ====================== 活动配队（二）：糖果工厂、对战塔、团体战、世界首领（只推荐，不出击） ====================== */
  /*
   * 糖果工厂：每天一个属性，一层 6 只同属性训练家宝可梦（Lv.80 起，第 56 层到 Lv.100），每 5 层回满血。
   *   在游戏沙盒里用 Adventure.startTower 原样开一趟，打到全倒为止，按层数比较阵容。
   * 对战塔：队伍不能选 —— 游戏把全部宝可梦按能力总和排好依次上场（每种只算一只，低于本层 10 级的不上），
   *   血量整周不回。这里只预测按现在的宝可梦能打到第几层、谁先上场。
   * 两者共用一个注意点：游戏在模块里缓存了出场宝可梦（uid 带 c: / t: 前缀），沙盒里开跑前、结束后都调一次
   *   finish() 把缓存清掉，否则真实存档会拿到沙盒里的对象。沙盒里本周最高层设成极大，免得触发里程碑奖励和动态分享。
   * 团体战：带 2 只自己的 + 队友。用战斗模型单挑首领（血量按游戏的 hpPower 和 6 人加成放大）比打掉的血量。
   * 世界首领：伤害 = 全队攻击力之和 × 时长（时长随总攻击力增长），每只每天只能出一次，每天 3 次
   *   → 每次都派剩下最强的 6 只（同一家族只一只）就是最优，和游戏的「自动选队」同一规则，这里把 3 次都排出来。
   */

  const EV_RUN_STEP_MAX = 40000;
  const EV_RUN_FLOOR_MAX = 250;

  /** 沙盒底稿：去掉主线进度里会干扰的部分 */
  function evRunBase(G, save, extra = []) {
    const base = nrClone({ ...G.freshState(), ...pick(save, ['trainer', 'link', 'buffs', 'items', ...extra]) });
    const adv = nrClone(save.adv);
    Object.assign(adv, {
      nodes: [], node: 0, battle: null, pending: null, event: null, zone: null, tower: null, league: null, loops: [],
      capture: { ...(adv.capture || {}), on: false },
    });
    base.adv = adv;
    return base;
  }

  /**
   * 在沙盒里跑一趟塔类玩法。setup(state) 在沙盒里准备好 run，返回 { mod, kind }；
   * 返回 { floor: 最后打过的层, from: 起始层, steps, error }
   */
  function evTowerRun(state, setup, seed) {
    const ns = NS(), G = ns.Game, A = ns.Adventure;
    if (G.inSandbox()) return null;
    const M = PAGE_WIN.Math, rand = M.random;
    const seeded = nrSeedable();
    let s = seed >>> 0 || 1;
    if (seeded) M.random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const out = { floor: 0, from: 1, steps: 0, error: null };
    const t0 = performance.now();
    try {
      G.sandbox(state, () => {
        const { mod, kind, store } = setup(state);
        try {
          const run = store().run;
          out.from = run.floor;
          if (!A.startTower(true, kind, run.floor)) { out.error = '游戏没让进入'; return; }
          let last = run.floor;
          for (; out.steps < EV_RUN_STEP_MAX; out.steps++) {
            A.step();
            const r = store().run;
            if (!r || !state.adv.tower) break;
            last = r.floor;
            if (state.adv.pending) state.adv.pending = null;
            if (last - out.from > EV_RUN_FLOOR_MAX) break;
          }
          out.floor = last - 1;
        } finally {
          if (store().run) mod.finish();
        }
      });
    } catch (e) {
      out.error = String((e && e.message) || e);
    } finally {
      if (seeded) M.random = rand;
      perfAdd(PERF.nr, performance.now() - t0);
    }
    return out;
  }

  /** 清掉模块里缓存的出场宝可梦：finish() 只在有 run 时清，先塞一个空 run */
  function evClearRunCache(mod, store) {
    store().run = store().run || { mons: [], floor: 1, week: null, day: null };
    mod.finish();
  }

  /* ---------- 糖果工厂 ---------- */

  function candyInfo() {
    if (!nsOk()) return { error: nsWhy() || '没接入游戏内部接口' };
    const ns = NS(), CR = ns.CandyRun, G = ns.Game;
    if (!CR || typeof CR.floorNode !== 'function' || typeof CR.finish !== 'function' || typeof ns.Adventure.startTower !== 'function') return { error: '这个游戏版本没有糖果工厂接口' };
    try { if (!CR.unlocked()) return { error: '糖果工厂还没解锁' }; } catch { return { error: '糖果工厂还没解锁' }; }
    const save = G.S;
    const real = save.candy && save.candy.run;
    let today = null;
    try { today = CR.today(); } catch { /* 忽略 */ }
    const day = (today && today.day) || (real && real.day);
    const type = (today && today.type) || (real && real.type);
    if (!type) return { error: '还没拿到今天的属性：先在游戏里打开一次糖果工厂页面' };
    const pool = (save.mons || []).filter((m) => { try { return BT_DEX[m.id] && CR.allowed(m); } catch { return false; } });
    const size = (ns.CONFIG.CANDY_RUN && ns.CONFIG.CANDY_RUN.TEAM) || 6;
    const curUids = ((save.eventTeams || {})[CR.TEAM_KEY] || []).map(String);
    let played = false;
    try { played = !!CR.playedToday(); } catch { /* 忽略 */ }
    return { ns, CR, G, save, day, type, pool, size, curUids, played, running: !!real, best: (save.candy && save.candy.best) || 0 };
  }

  function candyRunOnce(I, base, lineup, seed) {
    const { CR, G, day, type } = I;
    const state = nrClone(base);
    state.mons = lineup.map((m) => { const c = nrClone(m); for (const k of NR_DROP) delete c[k]; return c; });
    const uids = state.mons.map((m) => m.uid);
    state.team = uids.slice();
    state.road = uids.slice();
    state.eventTeams = { [CR.TEAM_KEY]: uids.slice() };
    state.candy = { v: (I.save.candy && I.save.candy.v) || 3, played: null, best: 0, total: {}, run: null, last: null, kept: {} };
    return evTowerRun(state, () => {
      const store = () => state.candy;
      evClearRunCache(CR, store);
      state.candy.run = {
        day, type, from: 1, floor: 1, ms: 0, at: G.time(), got: {}, skipPaid: true,
        mons: state.mons.map((m) => ({
          uid: 'c:' + m.uid, src: m.uid, id: m.id, level: Math.min(m.level || 1, 100), xp: 0, shiny: !!m.shiny,
          ...(m.rank ? { rank: m.rank } : {}), ...(m.taste ? { taste: m.taste } : {}), ...(m.ban && m.ban.length ? { ban: [...m.ban] } : {}),
        })),
      };
      state.candy.played = day;
      return { mod: CR, kind: 'candy', store };
    }, seed);
  }

  async function candyPick() {
    const I = candyInfo();
    if (I.error) return { error: I.error };
    const { CR, G, pool, size, curUids, save, type, day } = I;
    if (!pool.length) return { error: '没有能参加糖果工厂的宝可梦' };
    const t0 = performance.now(), deadline = t0 + EV_BUDGET_MS * 2;
    const base = evRunBase(G, save);
    // 预筛：用战斗模型单挑第 15、40 层的对手
    const foesAt = (fl) => {
      try {
        const f = CR.floorOf(fl, { day, type });
        return f.team.map(([id, lv]) => btUnit({ id, level: lv, rank: f.rank, statMult: f.statMult }, { foe: true })).filter(Boolean);
      } catch { return []; }
    };
    const foes = [foesAt(15), foesAt(40)].filter((x) => x.length);
    const ctx = { kind: 'trainer', dmgMul: BC.ENEMY_DAMAGE.trainer || 1 };
    const solo = [];
    for (const m of pool) {
      const u = btUnit({ ...m, level: Math.min(m.level || 1, 100) });
      if (!u) continue;
      let s = 0;
      for (const f of foes) s += btSim([u], f, ctx, 6, 3).ko;
      solo.push({ m, s });
      if (solo.length % 40 === 0) await idle();
    }
    solo.sort((a, b) => b.s - a.s);
    const short = solo.slice(0, 14).map((x) => x.m);
    const runs = nrSeedable() ? 2 : 3;
    const cache = new Map();
    let sims = 0, lastErr = null;
    const evalTeam = async (team) => {
      const k = team.map((m) => m.uid).join('|');
      if (cache.has(k)) return cache.get(k);
      let fl = 0, n = 0;
      for (let i = 0; i < runs; i++) {
        const r = candyRunOnce(I, base, team, 11 + i * 7919);
        sims++;
        if (!r) break;
        if (r.error) { lastErr = r.error; break; }
        fl += r.floor; n++;
        await nrFrame();
      }
      const res = n ? { floor: fl / n, s: fl / n, n } : { floor: 0, s: -1, n: 0 };
      cache.set(k, res);
      return res;
    };
    let team = short.slice(0, size);
    let cur = await evalTeam(team);
    if (!cur.n) return { error: `沙盒里跑不起来：${lastErr || '未知原因'}` };
    for (let round = 0; round < 3 && performance.now() < deadline; round++) {
      let improved = false;
      for (let i = team.length - 1; i >= 0 && performance.now() < deadline; i--) {
        for (const m of short) {
          if (team.includes(m) || performance.now() > deadline) continue;
          const t = team.slice(); t[i] = m;
          const r = await evalTeam(t);
          if (r.s > cur.s) { team = t; cur = r; improved = true; }
        }
      }
      if (!improved) break;
    }
    const byUid = new Map((save.mons || []).map((m) => [String(m.uid), m]));
    const curTeam = curUids.map((u) => byUid.get(u)).filter(Boolean).slice(0, size);
    const curR = curTeam.length ? await evalTeam(curTeam) : null;
    return {
      kind: 'candy', at: now(), type, day, played: I.played, running: I.running, best: I.best,
      team, r: cur, curTeam, cur: curR, sims, ms: Math.round(performance.now() - t0), saveRef: save,
    };
  }

  /* ---------- 对战塔 ---------- */

  function towerInfo() {
    if (!nsOk()) return { error: nsWhy() || '没接入游戏内部接口' };
    const ns = NS(), T = ns.Tower, G = ns.Game;
    if (!T || typeof T.floorNode !== 'function' || typeof T.finish !== 'function' || typeof ns.Adventure.startTower !== 'function') return { error: '这个游戏版本没有对战塔接口' };
    try { if (!T.unlocked()) return { error: '对战塔还没解锁' }; } catch { return { error: '对战塔还没解锁' }; }
    const save = G.S, tw = save.tower || {};
    const week = T.weekKey();
    const real = tw.run && tw.run.week === week ? tw.run : null;
    const best = tw.best && tw.best.week === week ? tw.best.floor | 0 : 0;
    return { ns, T, G, save, week, real, best };
  }

  function towerRunOnce(I, base, seed) {
    const { T, week, real } = I;
    const state = nrClone(base);
    state.tower = { best: { week, floor: 1e9, ms: 0 }, run: null, top: 0, paid: { [week]: 1e9, [week + ':r']: 1 }, bp: 0, bpSince: { at: 0, bp: 0 }, bpIn: 0, bpOut: 0 };
    return evTowerRun(state, () => {
      const store = () => state.tower;
      evClearRunCache(T, store);
      if (real) state.tower.run = nrClone(real);
      else T.newRun();
      return { mod: T, kind: 'tower', store };
    }, seed);
  }

  async function towerPick() {
    const I = towerInfo();
    if (I.error) return { error: I.error };
    const { T, G, save, real } = I;
    const t0 = performance.now();
    const base = evRunBase(G, save, ['mons', 'under', 'pension', 'team', 'road']);
    const runs = nrSeedable() ? 3 : 4;
    const floors = [];
    let lastErr = null;
    for (let i = 0; i < runs; i++) {
      const r = towerRunOnce(I, base, 23 + i * 7919);
      if (!r) break;
      if (r.error) { lastErr = r.error; break; }
      floors.push(r.floor);
      await nrFrame();
    }
    if (!floors.length) return { error: `沙盒里跑不起来：${lastErr || '未知原因'}` };
    // 出场顺序：游戏按能力总和排，每种只算一只（读 run 的 mons，没开跑时按同一规则从存档排）
    let order = [];
    const src = real ? real.mons : null;
    const statSum = (m) => { try { const s = G.statsOf(m); return s.hp + s.atk + s.def + s.spa + s.spd + s.spe; } catch { return 0; } };
    if (src) order = src.filter((m) => G.curHp(m) > 0).map((m) => ({ id: m.id, level: m.level, uid: m.src, shiny: m.shiny }));
    else {
      const seen = new Set();
      order = (save.mons || []).filter((m) => { try { return G.groupOf(m.reg) !== 'to'; } catch { return true; } })
        .map((m) => ({ m, s: statSum({ ...m, level: Math.min(m.level || 1, 100) }) })).sort((a, b) => b.s - a.s)
        .filter(({ m }) => { let k = m.id; try { k = G.singleOf(m.id) || m.id; } catch { /* 忽略 */ } return !seen.has(k) && seen.add(k); })
        .map(({ m }) => ({ id: m.id, level: m.level, uid: m.uid, shiny: m.shiny }));
    }
    const avg = floors.reduce((a, b) => a + b, 0) / floors.length;
    const lvAt = (fl) => { try { return T.levelOf(fl); } catch { return 0; } };
    const from = real ? real.floor : 1;
    const margin = (I.ns.CONFIG.TOWER && I.ns.CONFIG.TOWER.MARGIN) || 10;
    order = order.filter((x) => Math.min(x.level || 1, 100) >= lvAt(from) - margin);
    return {
      kind: 'tower', at: now(), avg, min: Math.min(...floors), max: Math.max(...floors), runs: floors.length,
      from, best: I.best, running: !!real, order: order.slice(0, 9), alive: order.length,
      lvEnd: lvAt(Math.round(avg) + 1), team: order.slice(0, 6).map((x) => ({ ...x, uid: x.uid })),
      ms: Math.round(performance.now() - t0), saveRef: save,
    };
  }

  /* ---------- 团体战 ---------- */

  function raidBossUnit(ns, id) {
    const C = ns.CONFIG.RAID, B = C.BOSS;
    const bst = (BASE[id] || []).reduce((a, v) => a + v, 0) || 500;
    const un = B.BST_REF / bst, adj = (B.ADJ && B.ADJ[id]) || 1;
    const size = ns.CONFIG.TEAM_SIZE || 6;
    const hpMult = B.HP * Math.pow(un, B.HP_EXP) * adj * (1 + (ns.CONFIG.ENEMY_HP_PER_ALLY || 0) * (size - 1));
    const power = B.POWER * Math.pow(un, B.POWER_EXP) * adj;
    return { u: btUnit({ id, level: C.LEVEL || 100, shiny: true }, { foe: true, hpMult }), power };
  }

  /** 每只单挑首领能打掉的血量比例，从高到低 */
  async function raidRank(ns, pool, bossId) {
    const { u: boss, power } = raidBossUnit(ns, bossId);
    if (!boss) return null;
    const ctx = { kind: 'static', dmgMul: (BC.ENEMY_DAMAGE.static || 1) * power };
    const rows = [];
    for (const m of pool) {
      const u = btUnit(m);
      if (!u) continue;
      const r = btSim([u], [boss], ctx, 8, 5);
      rows.push({ m, dealt: 1 - r.foeHp, turns: r.turns });
      if (rows.length % 40 === 0) await idle();
    }
    return rows.sort((a, b) => b.dealt - a.dealt);
  }

  /** 按顺序取不重复家族的前 n 只（同一家族的进化型算一个，teamApart 的不同队） */
  function evDistinct(G, list, n, skip = null) {
    const team = [], beings = new Set();
    for (const m of list) {
      if (skip && skip.has(m.uid)) continue;
      let k = m.id;
      try { k = G.beingOf(m); } catch { /* 忽略 */ }
      if (beings.has(k)) continue;
      try { if (team.some((t) => G.teamApart(m, t))) continue; } catch { /* 忽略 */ }
      beings.add(k);
      team.push(m);
      if (team.length >= n) break;
    }
    return team;
  }

  async function raidPick() {
    if (!nsOk()) return { error: nsWhy() || '没接入游戏内部接口' };
    const ns = NS(), R = ns.Raids, G = ns.Game;
    if (!R || !ns.CONFIG.RAID || !ns.CONFIG.RAID.BOSS) return { error: '这个游戏版本没有团体战接口' };
    try { if (!R.unlocked()) return { error: '团体战还没解锁' }; } catch { return { error: '团体战还没解锁' }; }
    const lanes = raidToday();
    if (!lanes || !lanes.length) return { error: '还没拿到今天的首领：先在游戏里打开一次团体战页面' };
    const save = G.S, t0 = performance.now();
    const mine = ns.CONFIG.RAID.MINE || 2;
    const pool = (save.mons || []).filter((m) => BT_DEX[m.id]);
    const out = [];
    for (const lane of lanes) {
      if (!lane.boss || !BT_DEX[lane.boss]) continue;
      const rows = await raidRank(ns, pool, lane.boss);
      if (!rows) continue;
      const team = evDistinct(G, rows.map((x) => x.m), mine).map((m) => rows.find((x) => x.m === m));
      let curUids = [];
      try { curUids = (G.eventTeam('raid:' + lane.key) || []).map(String); } catch { /* 忽略 */ }
      const byUid = new Map(rows.map((x) => [String(x.m.uid), x]));
      out.push({
        key: lane.key, name: lane.name, boss: lane.boss, won: lane.won,
        team: team.map((x) => x.m), dealt: team.map((x) => x.dealt),
        cur: curUids.map((u) => byUid.get(u)).filter(Boolean).map((x) => ({ m: x.m, dealt: x.dealt })),
      });
    }
    if (!out.length) return { error: '今天的首领不在战斗数据里' };
    return { kind: 'raid', at: now(), lanes: out, mine, team: out.flatMap((l) => l.team), ms: Math.round(performance.now() - t0), saveRef: save };
  }

  /* ---------- 世界首领 ---------- */

  /** 依次排 n 次出击：每次取剩下攻击力最高、家族不重复的 size 只 */
  function wbossAttacks(W, G, mons, n, size, boost) {
    const ranked = mons.map((m) => ({ m, p: W.power(m) })).sort((a, b) => b.p - a.p).map((x) => x.m);
    const taken = new Set();
    const attacks = [];
    for (let a = 0; a < n; a++) {
      const team = evDistinct(G, ranked, size, taken);
      if (!team.length) break;
      team.forEach((m) => taken.add(m.uid));
      let dmg = 0;
      try { dmg = W.plan(team, boost, 0.5).dmg; } catch { /* 忽略 */ }
      attacks.push({ team, dmg });
    }
    return attacks;
  }

  function wbossPick() {
    if (!nsOk()) return { error: nsWhy() || '没接入游戏内部接口' };
    const ns = NS(), W = ns.WorldBoss, G = ns.Game, C = ns.CONFIG.WORLDBOSS;
    if (!W || typeof W.power !== 'function' || typeof W.plan !== 'function' || !C) return { error: '这个游戏版本没有世界首领接口' };
    try { if (!W.open()) return { error: '世界首领还没解锁（要打赢神奥联盟）' }; } catch { return { error: '世界首领还没解锁' }; }
    const save = G.S, st = W.state() || {};
    const wb = save.wb || {};
    const today = st.phase === 'shield' && wb.ed === st.n && wb.day === st.day;
    const used = today ? wb.used || {} : {};
    const done = today ? wb.n || 0 : 0;
    const left = Math.max(0, (C.PER_DAY || 3) - done);
    const attacks = wbossAttacks(W, G, (save.mons || []).filter((m) => !used[m.uid]), left || C.PER_DAY || 3, C.TEAM || 6, st.boost || 1);
    return {
      kind: 'wboss', at: now(), phase: st.phase, boost: st.boost || 1, left, done, attacks,
      team: (attacks[0] || { team: [] }).team, saveRef: save,
    };
  }

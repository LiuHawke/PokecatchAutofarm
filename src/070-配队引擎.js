  /* ====================== 配队引擎：按目标模拟对战，挑出胜率最高的 6 只 ====================== */
  /*
   * 目标（target）：
   *   gym    下一道馆（本地区下一个有馆主的章节）
   *   league 整个联盟（各间连打，输了从第 1 间重来；冠军权重更高）
   *   zone   当前区域的野怪（读右侧「此处出没」）；只在配队页点「刷级稳定度」时算
   *   auto   推进目标：联盟章节用 league，否则 gym（配队页和后台都用它）
   * 锁定的队员与练级新人永远在队里；其余位置先贪心、再逐个替换改进。
   */

  const TEAM_KEY = 'pcauto.team.v4';
  const EVO = (__DATA__.evo && __DATA__.evo.evo) || {};
  const EVO_ITEMS = (__DATA__.evo && __DATA__.evo.items) || {};
  /** 传说 / 幻兽（来自游戏的 legendary / mythical 标记）：野外抓不到，不出现在「还没获得的推荐」里 */
  const LEGEND = new Set((__DATA__.legend && __DATA__.legend.ids) || []);
  // 040 的种族值表只到 493 号，之后的按战斗数据补上（潜力、培育屋、评级都读它）
  for (const [id, d] of Object.entries(BT_DEX)) if (!BASE[id]) BASE[id] = d.base;

  /**
   * 游戏的组队规则（holdsOne）：同一种（beingOf：同图鉴号，异色另算，超级进化算一种）只能上一只，
   * teamApart 的两只不能同队。违反时游戏会把拖进来的那只顶掉队里同种的，所以推荐和换人都得先过这一关。
   */
  function teamClash(m, list) {
    const G = nsOk() ? NS().Game : null;
    const fam = (x) => { try { return G && G.beingOf ? G.beingOf(x) : x.id; } catch { return x.id; } };
    const apart = (a, b) => { try { return !!(G && G.teamApart && G.teamApart(a, b)); } catch { return false; } };
    const k = fam(m);
    return list.some((x) => x && String(x.uid) !== String(m.uid) && (fam(x) === k || apart(m, x)));
  }
  const teamValid = (list) => list.every((m, i) => !teamClash(m, list.slice(0, i)));
  function taMonName(mon) {
    return TA_NAME[mon.id - 1] || `#${mon.id}`;
  }
  const typesCn = (id) => ((BT_DEX[id] || {}).types || []).map((x) => TA_TYPE_CN[TA_TYPES[x]] || '').join('/');

  /* ---------- 锁定与练级新人 ---------- */

  function teamPrefs() {
    if (!S.teamPrefs) {
      const p = safeParse(lsGet(TEAM_KEY), null) || safeParse(storeGet(TEAM_KEY, null), null) || {};
      S.teamPrefs = { pins: [] /* 界面已去掉📌锁定入口，旧的锁定数据不再生效 */, trainee: p.trainee != null ? String(p.trainee) : null,
        coreOff: Array.isArray(p.coreOff) ? p.coreOff.map(String) : [], traineeAuto: !!p.traineeAuto,
        traineeNo: Array.isArray(p.traineeNo) ? p.traineeNo.map(String) : [], traineeAt: +p.traineeAt || 0 };
    }
    return S.teamPrefs;
  }
  function saveTeamPrefs() {
    lsSet(TEAM_KEY, JSON.stringify(teamPrefs()));
    storeSet(TEAM_KEY, JSON.stringify(teamPrefs()));
    S.teamPlanSig = {};
  }
  function togglePin(uid) {
    const p = teamPrefs();
    uid = String(uid);
    p.pins = p.pins.includes(uid) ? p.pins.filter((u) => u !== uid) : [...p.pins, uid].slice(-5);
    saveTeamPrefs();
  }
  function setTrainee(uid) {
    const p = teamPrefs();
    // 玩家取消了自动选的新人：以后不再自动选它
    if (p.trainee && p.traineeAuto && (uid == null || p.trainee === String(uid))) p.traineeNo = [...(p.traineeNo || []), p.trainee].slice(-20);
    p.trainee = uid == null || p.trainee === String(uid) ? null : String(uid);
    p.traineeAuto = false;
    saveTeamPrefs();
  }

  /** 核心等级位：现队里等级最高的几只自动算核心（玩家可以逐只取消） */
  const TEAM_CORE_TOP = 4;
  /** 推荐和卡关补位最多改动的非核心位置数 */
  const TEAM_MAX_SWAPS = 2;
  /*
   * 以前是「新推荐比旧的高出 5 个百分点才换」，但 32 次重放里赢 1 场就是 3 个百分点，
   * 5 分大约等于 1 个标准差，运气一动就翻盘。现在改成两比例 z 检验：差得超过 2 个标准误才换。
   */
  const SIG_Z = 1.96;

  /**
   * a 是不是在统计上确实比 b 强（通关率的两比例 z 检验，95%）。
   * 32 次样本里多赢 1 场（3 个百分点）z≈0.47，明显不算；多赢 4 场 z≈2.1 才算。
   * 样本数缺失时退回分数差 2 分。
   */
  function sigBetter(a, b) {
    const na = ((a && a.runs) | 0), nb = ((b && b.runs) | 0);
    if (!na || !nb) return ((a && a.score) || 0) > ((b && b.score) || 0) + 0.02;
    const p1 = a.clear || 0, p2 = b.clear || 0;
    if (p1 <= p2) return false;
    const p = (p1 * na + p2 * nb) / (na + nb);
    const se = Math.sqrt(Math.max(1e-9, p * (1 - p)) * (1 / na + 1 / nb));
    return (p1 - p2) / se > SIG_Z;
  }

  /**
   * 核心队员（永远不会被自动换下）：锁定 + 练级新人 + 开了保护时的现役异色/传说
   * + 现队等级前 4 名（玩家取消过的除外）。返回 [{ uid, why }]。
   */
  function teamCoreInfo(save, pool) {
    const p = teamPrefs();
    const byUid = new Map(pool.map((m) => [String(m.uid), m]));
    const team = (save.team || []).map(String).filter((u) => byUid.has(u));
    const out = [];
    const add = (u, why) => { if (byUid.has(u) && !out.some((x) => x.uid === u)) out.push({ uid: u, why }); };
    for (const u of p.pins) add(u, '锁定');
    if (p.trainee) add(p.trainee, '练级新人');
    if (S.cfg.autoTeamProtect) for (const u of team) if (monProtected(byUid.get(u))) add(u, byUid.get(u).shiny ? '异色' : '传说级');
    const off = new Set(p.coreOff || []);
    // 主力按「练到上限后有多强」排；还没算过潜力（或队伍变了）时退回按等级
    const pot = teamPotFor(save);
    const byPot = pot && team.every((u) => pot.s[u] != null);
    const rank = byPot ? (u) => pot.s[u] : (u) => byUid.get(u).level || 1;
    team.filter((u) => !off.has(u)).sort((a, b) => rank(b) - rank(a))
      .slice(0, TEAM_CORE_TOP).forEach((u) => add(u, '主力'));
    return out.slice(0, 6);
  }

  /** 当前地区算好的潜力表；换了地区返回 null */
  function teamPotFor(save) {
    const pot = S.teamPot;
    if (!pot || !save || !save.adv) return null;
    const f = facts(save);
    return f && pot.region === f.region ? pot : null;
  }

  /**
   * 潜力：单只按最终形态（会按等级进化的先进化）、不带禁招，逐间练到本地区联盟该间的上限去打，取平均得分。
   * 目标固定成联盟，拿徽章、换道馆、改禁招都不影响；同一只（种类不变）算过就沿用。
   * 现队 + PC 里种族值最高的 14 只，在配队计算里顺带算。
   */
  async function teamPotCompute(save, f, pool, tgt, cap, unit) {
    const team = new Set((save.team || []).map(String));
    const G = nsOk() ? NS().Game : null;
    const bst = (id) => (BASE[id] || []).reduce((a, v) => a + v, 0);
    const lg = CH.filter((c) => c.lg && c.r === f.region && c.g);
    const rooms = lg.length
      ? lg.map((c) => ({ cap: Math.min(100, c.cap || 100), tgt: { kind: 'gym', rooms: [gymRoom(c)] } }))
      : [{ cap, tgt }];
    // 升级进化 + 道具/亲密/通信进化（安抚之铃、光之石等），分支取种族值最高的那支。
    // 不看游戏的 evoBlocked：那是自动进化为图鉴收藏做的避让，不代表练不出来
    const grown = (m) => {
      let cur = { ...m, level: 100, ban: [] };
      const items = [];
      for (let i = 0; i < 3; i++) {
        let evs = [];
        try { evs = G && typeof G.levelEvolutions === 'function' ? (G.levelEvolutions(cur) || []).map((e) => [e.to, null]) : []; } catch { /* 忽略 */ }
        evs = evs.concat(EVO[cur.id] || []);
        const pick = evs.filter(([id]) => btKnown(id)).sort((a, b) => bst(b[0]) - bst(a[0]))[0];
        if (!pick) break;
        cur = { ...cur, id: pick[0] };
        if (pick[1]) items.push(pick[1]);
      }
      cur.evoItems = items;
      return cur;
    };
    const cands = pool.filter((m) => !team.has(String(m.uid)))
      .map((m) => ({ m, g: grown(m) })).sort((a, b) => bst(b.g.id) - bst(a.g.id)).slice(0, 14);
    const list = [...pool.filter((m) => team.has(String(m.uid))).map((m) => ({ m, g: grown(m) })), ...cands];
    const old = S.teamPot && S.teamPot.region === f.region && S.teamPot.v === 3 ? S.teamPot : null;
    const s = {}, to = {}, key = {}, need = {};
    for (const { m, g } of list) {
      const uid = String(m.uid), k = `${m.id}>${g.id}`;
      if (g.id !== m.id) to[uid] = g.id;
      if (g.evoItems.length) need[uid] = g.evoItems.map((it) => EVO_ITEMS[it] || it);
      key[uid] = k;
      if (old && old.key[uid] === k) { s[uid] = old.s[uid]; continue; }
      let sum = 0, n = 0;
      for (const r of rooms) {
        const u = unit({ ...g, uid: `${uid}@pot` }, r.cap);
        if (!u) continue;
        sum += teamEval([u], r.tgt, 10, 5).score; n++;
      }
      if (n) s[uid] = sum / n;
      await idle();
    }
    if (old) for (const u of Object.keys(old.s)) if (!(u in s)) { s[u] = old.s[u]; key[u] = old.key[u]; if (old.to[u]) to[u] = old.to[u]; if (old.need[u]) need[u] = old.need[u]; }
    S.teamPot = { v: 3, at: now(), region: f.region, caps: rooms.map((r) => r.cap), tgt: lg.length ? `${f.regionZh}联盟 ${lg.length} 间` : tgt.label, s, to, key, need };
    return S.teamPot;
  }
  /** 固定在队里的 uid：就是核心队员 */
  function teamFixed(save, pool) {
    return teamCoreInfo(save, pool).map((x) => x.uid);
  }
  /** 取消 / 恢复某只的「主力」核心身份（锁定、新人、异色传说不受影响） */
  function toggleCore(uid) {
    const p = teamPrefs();
    uid = String(uid);
    p.coreOff = (p.coreOff || []).includes(uid) ? p.coreOff.filter((u) => u !== uid) : [...(p.coreOff || []), uid].slice(-40);
    saveTeamPrefs();
  }

  /** 新阵容相对现队换下了几只（现队有空位时，补空位不算） */
  function teamSwapCount(curUids, uids) {
    const now = new Set(uids.map(String));
    return curUids.filter((u) => !now.has(String(u))).length;
  }

  /**
   * 把推荐限制在最多 maxSwaps 处改动：从现队出发，先补空位，再贪心地做收益最大的单个替换。
   * score(list) 越大越好。
   */
  async function teamLimitSwaps(curMons, bestMons, fixed, maxSwaps, score) {
    const curU = curMons.map((m) => String(m.uid));
    if (teamSwapCount(curU, bestMons.map((m) => String(m.uid))) <= maxSwaps) return bestMons;
    const fixedSet = new Set(fixed);
    const ins = bestMons.filter((m) => !curU.includes(String(m.uid)));
    const trial = curMons.slice();
    for (const f of fixed) if (!trial.some((m) => String(m.uid) === f)) {
      const m = bestMons.find((x) => String(x.uid) === f);
      if (!m) continue;
      // 锁定了 PC 里的宝可梦：有同种的就顶掉它，否则顶掉等级最低的非核心队员
      const same = trial.findIndex((x) => teamClash(m, [x]));
      if (same >= 0) { trial[same] = m; continue; }
      if (trial.length < 6) { trial.push(m); continue; }
      const outs = trial.map((x, i) => [x, i]).filter(([x]) => !fixedSet.has(String(x.uid))).sort((a, b) => (a[0].level || 1) - (b[0].level || 1));
      if (outs.length) trial[outs[0][1]] = m;
    }
    while (trial.length < Math.min(6, bestMons.length)) {
      let pick = null, bs = -Infinity;
      for (const m of ins) {
        if (trial.includes(m) || teamClash(m, trial)) continue;
        const s = score([...trial, m]);
        if (s > bs) { bs = s; pick = m; }
      }
      if (!pick) break;
      trial.push(pick);
      await idle();
    }
    let cur = score(trial);
    for (let n = 0; n < maxSwaps; n++) {
      let bestTry = null, bs = cur + 0.004;
      for (let i = 0; i < trial.length; i++) {
        if (fixedSet.has(String(trial[i].uid)) || !curU.includes(String(trial[i].uid))) continue;
        for (const m of ins) {
          if (trial.includes(m) || teamClash(m, trial.filter((_, j) => j !== i))) continue;
          const t = trial.slice();
          t[i] = m;
          const s = score(t);
          if (s > bs) { bs = s; bestTry = t; }
        }
        await idle();
      }
      if (!bestTry) break;
      trial.splice(0, trial.length, ...bestTry);
      cur = bs;
    }
    return trial;
  }

  /* ---------- 目标 ---------- */

  /** 当前区域敌人池：读右侧「此处出没」格子（图鉴号、等级区间、出现率） */
  function taEnemyPool() {
    const pool = [];
    for (const cell of $$('.zone-cell[data-id]')) {
      const id = +cell.dataset.id;
      if (!id || !btKnown(id)) continue;
      const title = cell.getAttribute('title') || '';
      const lm = title.match(/Lv\.(\d+)\s*[-–]\s*(\d+)/);
      const lv = lm ? Math.round((+lm[1] + +lm[2]) / 2) : 5;
      const pm = (cell.innerText || '').match(/(\d+)%/);
      pool.push({ id, level: lv, w: Math.max(0.02, pm ? +pm[1] / 100 : 0.1) });
    }
    return pool;
  }

  function gymRoom(c) {
    const g = c.g;
    const hm = btGymHpMul(g.pw, g.team.length);
    return {
      ch: c.c, name: c.lg ? `第 ${c.room} 间 · ${g.l}` : `${g.l}（${c.n}）`, short: g.l, champ: !!g.champ,
      ids: g.team, kind: 'gym', dmgMul: btFoeDmgMul('gym', g.pw), w: g.champ ? 1.5 : 1,
      foes: g.team.map(([id, level]) => btUnit({ id, level }, { foe: true, hpMult: hm })).filter(Boolean),
    };
  }

  /** 解析目标 → { key, label, kind, rooms } */
  function teamTarget(key, f) {
    if (!f) return null;
    const leagueChs = CH.filter((c) => c.lg && c.r === f.region && c.g);
    const gymC = f.gymCh >= 0 ? CH[f.gymCh] : null;
    if (key === 'auto') key = (gymC && gymC.lg) || (f.cur && f.cur.lg) ? 'league' : 'gym';
    if (key === 'league') {
      if (!leagueChs.length) return null;
      return { key, label: `${f.regionZh}联盟（${leagueChs.length} 间）`, kind: 'gym', region: f.region, rooms: leagueChs.map(gymRoom) };
    }
    if (key === 'gym') {
      if (!gymC || !gymC.g) return null;
      return { key, label: gymC.lg ? `联盟第 ${gymC.room} 间 · ${gymC.g.l}` : `道馆 · ${gymC.g.l}`, kind: 'gym', rooms: [gymRoom(gymC)] };
    }
    if (key === 'zone') {
      const pool = taEnemyPool();
      if (!pool.length) return null;
      return {
        key, label: '当前区域野怪', kind: 'wild',
        rooms: pool.map((e) => ({ name: `${TA_NAME[e.id - 1] || e.id} Lv.${e.level}`, short: TA_NAME[e.id - 1] || String(e.id), ids: [[e.id, e.level]], kind: 'wild', dmgMul: btFoeDmgMul('wild'), w: e.w, foes: [btUnit({ id: e.id, level: e.level }, { foe: true })] })),
      };
    }
    return null;
  }

  /** 候选池：本地区能上场、图鉴有数据的宝可梦 */
  function teamPool(save, region) {
    return (save.mons || []).filter((m) => m && m.id && btKnown(m.id) && (!m.reg || m.reg === region));
  }

  /* ---------- 评估 ---------- */

  /**
   * 一支队伍对目标的表现。score 用于比较（胜率为主，打倒比例为辅），clear = 通关率。
   * 联盟按各间独立估算：每间前有宝可梦中心回满，道中训练师未计入。
   */
  function teamEval(units, tgt, runs = 40, seed = 11) {
    if (!units.length) return { score: 0, clear: 0, rooms: tgt.rooms.map(() => ({ win: 0, ko: 0, lostTo: [] })) };
    let sum = 0, wsum = 0, clear = 1, wwin = 0;
    const rooms = [];
    for (const r of tgt.rooms) {
      const res = btSim(units, r.foes, { kind: r.kind, dmgMul: r.dmgMul }, runs, seed);
      rooms.push(res);
      const s = tgt.kind === 'wild' ? res.win - 0.5 * (1 - res.myHp) - 0.005 * res.turns : res.win + 0.35 * res.ko;
      sum += r.w * s; wsum += r.w;
      clear *= res.win; wwin += r.w * res.win;
    }
    return { score: sum / (wsum || 1), clear: tgt.kind === 'wild' ? wwin / (wsum || 1) : clear, rooms, runs };
  }

  const idle = () => new Promise((r) => setTimeout(r, 0));
  function unitCache() {
    const map = new Map();
    return (m, lv) => {
      const k = `${m.uid}|${lv || m.level}|${m.id}|${(m.ban || []).join(',')}`;
      let u = map.get(k);
      if (!u) { u = btUnit(lv ? { ...m, level: lv } : m); map.set(k, u); }
      return u;
    };
  }

  /**
   * 搜索最优阵容：固定的先放；其余从预筛后的候选里贪心加入，再逐个位置尝试替换。
   * opts = { fixed, size, runs, levelAt }（levelAt：把候选按某等级评估，用于「升到上限后」）
   */
  async function teamSearch(tgt, pool, opts = {}) {
    const unit = opts.unit || unitCache();
    const lvOf = (m) => (opts.levelAt ? Math.max(m.level || 1, opts.levelAt) : m.level || 1);
    const U = (m) => unit(m, lvOf(m));
    const size = opts.size || 6, runs = opts.runs || 30;
    const byUid = new Map(pool.map((m) => [String(m.uid), m]));
    const fixed = (opts.fixed || []).filter((u) => byUid.has(u));
    // 预筛：单只对目标的表现，同一物种最多留 2 只
    const pre = [];
    for (let i = 0; i < pool.length; i++) {
      const m = pool[i];
      if (fixed.includes(String(m.uid))) continue;
      pre.push({ m, s: teamEval([U(m)], tgt, 8, 5).score });
      if (i % 25 === 24) await idle();
    }
    pre.sort((a, b) => b.s - a.s);
    const perId = {};
    const short = [];
    for (const p of pre) {
      if ((perId[p.m.id] = (perId[p.m.id] || 0) + 1) > 2) continue;
      short.push(p.m);
      if (short.length >= (opts.width || 18)) break;
    }
    const chosen = fixed.map((u) => byUid.get(u));
    const score = (list) => teamEval(list.map(U), tgt, runs, 17).score;
    let cur = chosen.length ? score(chosen) : 0;
    while (chosen.length < size) {
      let best = null, bs = -Infinity;
      for (const m of short) {
        if (chosen.includes(m) || teamClash(m, chosen)) continue;
        const s = score([...chosen, m]);
        if (s > bs) { bs = s; best = m; }
        await idle();
      }
      if (!best) break;
      chosen.push(best);
      cur = bs;
    }
    for (let i = fixed.length; i < chosen.length; i++) {
      for (const m of short.slice(0, 12)) {
        if (chosen.includes(m) || teamClash(m, chosen.filter((_, j) => j !== i))) continue;
        const trial = chosen.slice();
        trial[i] = m;
        const s = score(trial);
        if (s > cur + 0.004) { chosen[i] = m; cur = s; }
        await idle();
      }
    }
    return { mons: chosen, pre, short };
  }

  /* ---------- 原生复核：用游戏原版战斗重放挑最终阵容 ---------- */

  /** 道馆目标每间一份重放底稿；联盟目标优先用一份整轮连打的底稿（069）；不支持时返回 null */
  function teamNativePlans(tgt) {
    if (!nsOk() || tgt.kind !== 'gym') return null;
    if (tgt.key === 'league' && tgt.region) {
      const lp = nrPlanLeague(tgt.region, 0);
      if (lp && lp.course.length === tgt.rooms.length && lp.course.every((s, i) => s.ch === tgt.rooms[i].ch)) return [lp];
    }
    const plans = tgt.rooms.map((r) => nrPlanChapter(r.ch));
    return plans.every(Boolean) ? plans : null;
  }

  /** 一支阵容按原版战斗的表现：各间胜率、进馆剩余血量、输给谁 */
  async function teamNativeEval(plans, tgt, mons, runs, deadline, pace = 'full') {
    const live = [];
    for (const m of mons) {
      const lm = nrMons([m.uid])[0];
      if (!lm) return { error: '内存存档里找不到队员' };
      let x = m._lv ? { ...lm, level: Math.max(lm.level || 1, m._lv) } : lm;
      if (m._ban) x = { ...x, ban: m._ban.slice() };
      live.push(x);
    }
    const valid = () => liveSave() === plans[0].save;
    if (plans[0].kind === 'league') {
      const r = await nrEvalLeague(plans[0], live, { runs, seed: 101, deadline, valid, pace });
      return r.error && !r.runs ? { error: r.error } : { clear: r.clear, score: r.score, rooms: r.rooms, runs: r.runs };
    }
    const rooms = [];
    let clear = 1, sum = 0, wsum = 0, n = 0;
    for (let i = 0; i < plans.length; i++) {
      const r = await nrEval(plans[i], live, { runs, seed: 101 + i, deadline, valid, pace });
      if (r.error && !r.runs) return { error: r.error };
      rooms.push(r);
      n = Math.max(n, r.runs);
      clear *= r.win;
      sum += tgt.rooms[i].w * r.win; wsum += tgt.rooms[i].w;
    }
    return { clear, score: sum / (wsum || 1), rooms, runs: n };
  }

  /**
   * 候选阵容：模型推荐、现队、以及把推荐队每个非固定位置换成预筛靠前者的变体。
   * 先每套少量重放粗筛，再把前两名和现队各跑多次定胜负。
   * 后台档：最多 6 套 × 4 次、决赛 16 次，重放之间留出空闲（见 nrEval 的 pace）。
   */
  async function teamNativePick(tgt, curMons, bestMons, search, fixed, tier = 'full', prevMons = null) {
    const plans = teamNativePlans(tgt);
    if (!plans) return null;
    const bg = tier === 'bg';
    const maxCands = bg ? 6 : 7, quick = bg ? 4 : 5, final = bg ? 16 : 20;
    const t0 = performance.now(), deadline = t0 + (bg ? 60000 : 22000);
    // 去重按「顺序」算：同一批宝可梦换个上场顺序是两套不同的阵容，不能用集合去重（现队会被当成推荐队丢掉）
    const key = (l) => l.map((m) => String(m.uid)).join(',');
    const curU = curMons.map((m) => String(m.uid));
    const cands = [], seen = new Set();
    const add = (l, tag) => {
      const k = key(l);
      if (!l.length || seen.has(k)) return;
      if (tag !== 'cur' && !teamValid(l)) return;
      if (tag !== 'cur' && curMons.length >= 6 && teamSwapCount(curU, l.map((m) => String(m.uid))) > TEAM_MAX_SWAPS) return;
      seen.add(k);
      cands.push({ mons: l, tag });
    };
    add(bestMons, 'best');
    add(curMons, 'cur');
    if (prevMons) add(prevMons, 'prev');
    const fixedSet = new Set(fixed);
    for (const alt of search.short.filter((m) => !bestMons.includes(m)).slice(0, 4)) {
      for (let i = 0; i < bestMons.length && cands.length < maxCands; i++) {
        if (fixedSet.has(String(bestMons[i].uid)) || bestMons[i].id === alt.id) continue;
        const trial = bestMons.slice();
        trial[i] = alt;
        add(trial, 'alt');
      }
    }
    let firstErr = null, ok = 0;
    for (const c of cands) {
      if (ok >= 3 && performance.now() > deadline) break;   // 已经有足够样本就别把时间耗光
      c.r = await teamNativeEval(plans, tgt, c.mons, quick, deadline, tier);
      if (c.r.error) { firstErr = firstErr || c.r.error; c.r = null; }   // 某一套跑不出来就跳过它，不能连累整次计算
      else ok++;
    }
    const good = cands.filter((c) => c.r);
    if (good.length < 2) return { error: firstErr || '原版重放没跑出可用结果' };
    good.sort((a, b) => b.r.score - a.r.score);
    const finals = good.slice(0, 2);
    // 现队的顺序如果正好和某套候选一模一样（比如推荐就是它），直接借那份结果，别当没测到
    const curKey = curU.join(',');
    const curC = cands.find((c) => c.tag === 'cur') || cands.find((c) => key(c.mons) === curKey) || null;
    if (curC && !finals.includes(curC)) finals.push(curC);
    const prevC = cands.find((c) => c.tag === 'prev');
    if (prevC && !finals.includes(prevC)) finals.push(prevC);
    for (const c of finals) {
      const r = await teamNativeEval(plans, tgt, c.mons, final, deadline + (bg ? 30000 : 10000), tier);
      if (r.error) { if (c === curC || c === prevC) c.r = null; continue; }
      c.r = r;
    }
    const ranked = finals.filter((c) => c.r);
    if (!ranked.length) return { error: firstErr || '原版重放没跑出可用结果' };
    ranked.sort((a, b) => b.r.score - a.r.score);
    let top = ranked[0];
    // 上一次的推荐没被「统计上更好」的队伍打败就沿用；现队本来就是第一时不动
    if (prevC && prevC.r && top !== prevC && top !== curC && !sigBetter(top.r, prevC.r)) top = prevC;
    return { plans, top, cur: curC && curC.r ? curC : null, tried: cands.length, ms: Math.round(performance.now() - t0) };
  }

  /* ---------- 配招建议 ---------- */

  const LOADOUT_DOT = new Set(['poison', 'toxic', 'burn']);

  /**
   * 针对一组敌人属性给出要禁用的招式（mon.ban 的格式：招式 key 数组）。
   * 规则：留下威力 ≥ 70 的本系招；再按「对每个敌人的最好一击」贪心补最多 3 个攻击招；
   * 其余攻击招禁用；变化招全禁，打首领时持续伤害类（中毒 / 剧毒 / 灼伤）保留。
   * 返回 { ban, keep } 或 null（招式太少、没必要禁）。
   */
  function loadoutFor(m, foeTypes, boss) {
    const d = BT_DEX[m.id];
    if (!d) return null;
    const seen = new Set(), atk = [], status = [];
    for (const [lv, key] of d.learn) {
      if (lv > (m.level || 1) || seen.has(key)) continue;
      seen.add(key);
      if (BT_MV[key] && BT_MV[key].p > 0) atk.push(BT_MV[key]);
      else if (BT.st[key]) status.push(key);
    }
    if (atk.length <= 1) return null;
    const st = btStats({ id: m.id, level: m.level || 1, rank: m.rank || 0, shiny: !!m.shiny });
    const val = (mv, types) => mv.p * (mv.acc || 100) / 100 * (mv.phys ? st.atk : st.spa) * (d.types.includes(mv.t) ? 1.5 : 1) * btEff(mv.t, types);
    const keep = atk.filter((mv) => d.types.includes(mv.t) && mv.p >= 70);
    const bestOf = (list) => foeTypes.reduce((s, types) => s + Math.max(0, ...list.map((mv) => val(mv, types))), 0);
    for (let n = 0; n < 3; n++) {
      let pick = null, gain = 0;
      const base = bestOf(keep);
      for (const mv of atk) {
        if (keep.includes(mv)) continue;
        const g = bestOf([...keep, mv]) - base;
        if (g > gain + 1e-9) { gain = g; pick = mv; }
      }
      if (!pick || (keep.length && gain < base * 0.03)) break;
      keep.push(pick);
    }
    if (!keep.length) return null;
    const keepKeys = new Set(keep.map((mv) => mv.key));
    const ban = [
      ...atk.filter((mv) => !keepKeys.has(mv.key)).map((mv) => mv.key),
      ...status.filter((k) => !(boss && LOADOUT_DOT.has(BT.st[k][0]))),
    ];
    return ban.length ? { ban: [...new Set(ban)].sort(), keep: [...keepKeys] } : null;
  }

  /** 推荐配招对现阵容的提示：只按规则（loadoutFor）给出建议，不跑模拟搜索、不做重放复核，几乎没有计算开销 */
  function teamLoadoutHint(mons, tgt) {
    const foeTypes = [];
    for (const r of tgt.rooms) for (const [id] of r.ids || []) if (BT_DEX[id]) foeTypes.push(BT_DEX[id].types);
    if (!foeTypes.length) return { none: true, sug: [] };
    const sug = [];
    for (const m of mons) {
      const lo = loadoutFor(m, foeTypes, true);
      if (!lo) continue;
      const was = (m.ban || []).slice().sort();
      if (was.join(',') === lo.ban.join(',')) continue;
      sug.push({ uid: String(m.uid), m, ban: lo.ban, keep: lo.keep, add: lo.ban.filter((k) => !was.includes(k)), enable: was.filter((k) => !lo.ban.includes(k)) });
    }
    return sug.length ? { sug, rule: true } : { none: true, sug: [] };
  }

  /** 原生重放下「差多少」：全队 +5 / +10 级（不超过上限）后的通关率 */
  async function teamNativeWhatIf(plans, tgt, mons, cap) {
    const out = [];
    const deadline = performance.now() + 12000;
    for (const add of [5, 10]) {
      const lv = (m) => Math.min(cap, (m.level || 1) + add);
      if (mons.every((m) => lv(m) === (m.level || 1))) continue;
      const r = await teamNativeEval(plans, tgt, mons.map((m) => ({ ...m, _lv: lv(m) })), 16, deadline);
      if (r.error) break;
      out.push({ add, clear: r.clear, arrive: r.rooms[0] && r.rooms[0].arrive });
    }
    return out;
  }

  /** 每个队员对每个敌人的 1 对 1 胜率，以及游戏会派谁上（自动换人打分最高者） */
  function teamMatrix(units, tgt) {
    return tgt.rooms.map((r) => ({
      name: r.name, short: r.short,
      cols: r.foes.map((f, j) => {
        let sent = -1, bs = -Infinity;
        units.forEach((u, i) => { const s = btSwitchScore(u, f) - i * 1e-6; if (s > bs) { bs = s; sent = i; } });
        return {
          id: r.ids[j][0], lv: r.ids[j][1], sent,
          cells: units.map((u) => btSim([u], [f], { kind: r.kind, dmgMul: r.dmgMul }, 24, 3).win),
        };
      }),
    }));
  }

  /** 全队升到 lv（不低于现有等级）后的表现 */
  function teamAtLevel(mons, tgt, lv, unit, runs = 120) {
    return teamEval(mons.map((m) => unit(m, Math.max(m.level || 1, lv))), tgt, runs, 23);
  }

  /** 至少练到几级，通关率才能达到 goal（二分；升满也不够返回 null） */
  async function teamLevelNeeded(mons, tgt, from, cap, unit, goal = 0.6) {
    if (teamAtLevel(mons, tgt, cap, unit, 80).clear < goal) return null;
    await idle();
    let lo = Math.max(1, from), hi = cap;
    if (teamAtLevel(mons, tgt, lo, unit, 80).clear >= goal) return lo;
    while (hi - lo > 1) {
      await idle();
      const mid = (lo + hi) >> 1;
      if (teamAtLevel(mons, tgt, mid, unit, 80).clear >= goal) hi = mid; else lo = mid;
    }
    return hi;
  }

  /** 道具进化：背包里有道具、进化后图鉴有数据的队员与候选 */
  function evoOptions(mons, items) {
    const out = [];
    for (const m of mons) {
      for (const [to, item] of EVO[m.id] || []) {
        if ((items[item] || 0) <= 0 || !btKnown(to)) continue;
        out.push({ uid: String(m.uid), m, to, item, itemZh: EVO_ITEMS[item] || item, have: items[item] });
      }
    }
    return out;
  }

  /* ---------- 方案（缓存 + 后台计算） ---------- */

  /**
   * 方案签名：只放会改变结论的东西。等级按 5 级分档，候选池只看等级最高的 18 只，
   * 挂机时每升一级、每抓一只低级宝可梦都不会触发重算。「此处出没」只有刷级稳定度（zone）用。
   */
  /**
   * 游戏里真正上场的顺序。战斗打的是「上路队伍」(Game.activeTeam / save.road)：进宝可梦中心、
   * 换章节、倒下、开活动时才从队伍栏复制一次，所以队伍栏改了顺序不会马上生效。
   */
  function roadUids(save) {
    // 塔 / 活动 / 联盟有各自临时队伍，别拿它们当「现队」，否则签名会一直抖
    if (save && save.adv && (save.adv.tower || save.adv.event || save.adv.league)) return null;
    const r = save && Array.isArray(save.road) ? save.road.map(String).filter(Boolean) : [];
    if (r.length) return r;
    try {
      const ns = NS();
      if (ns && ns.Game && typeof ns.Game.activeTeam === 'function') {
        const list = ns.Game.activeTeam().map((m) => String(m.uid));
        if (list.length) return list;
      }
    } catch { /* 拿不到接口就退回存档 */ }
    return null;
  }

  function teamSig(save, key) {
    const p = teamPrefs();
    const team = new Set((save.team || []).map(String));
    const ord = roadUids(save) || (save.team || []).map(String);
    const lv = (m) => ((m.level || 1) / 5) | 0;
    const ban = (m) => (m.ban && m.ban.length ? ':' + m.ban.join('/') : '');
    const top = (save.mons || []).filter((m) => m && !team.has(String(m.uid))).sort((a, b) => (b.level || 0) - (a.level || 0)).slice(0, 18);
    const mons = [...(save.mons || []).filter((m) => m && team.has(String(m.uid))), ...top].map((m) => `${m.uid}:${m.id}:${lv(m)}${ban(m)}`).join(',');
    const zone = key === 'zone' ? taEnemyPool().map((e) => e.id + ':' + e.level).join(',') : '';
    let h = 0;
    const s = `${key}|${save.adv && save.adv.unlocked}|${(save.trainer && (save.trainer.id || save.trainer.since)) || ''}|${[...team].sort().join(',')}|${ord.join(',')}|${p.pins.join(',')}|${p.trainee}|${zone}|${mons}`;
    for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
    return h;
  }

  /**
   * 算一份完整方案。返回：
   * { key, label, cur, best, bestUids, matrix, cap, atCap, needLv, trainee, evo, verdict }
   */
  async function teamPlanCompute(key, tier = 'full') {
    const bg = tier === 'bg';
    const save = S.save;
    const f = facts(save);
    const tgt = teamTarget(key, f);
    if (!tgt) return { key, error: key === 'zone' ? '读不到「此处出没」：先回到冒险界面' : '本地区没有可用的道馆数据' };
    const pool = teamPool(save, f.region);
    if (!pool.length) return { key, error: '没有可上场的宝可梦' };
    const unit = unitCache();
    const byUid = new Map(pool.map((m) => [String(m.uid), m]));
    const curOrder = (roadUids(save) || []).filter((u) => byUid.has(u));
    const curMons = (curOrder.length ? curOrder : (save.team || []).map(String)).map((u) => byUid.get(u)).filter(Boolean);
    const fixed = teamFixed(save, pool);
    const search = await teamSearch(tgt, pool, bg ? { fixed, unit, runs: 16, width: 12 } : { fixed, unit });
    const U = (list) => list.map((m) => unit(m));
    const quickScore = (list) => teamEval(U(list), tgt, bg ? 16 : 30, 17).score;
    // 核心队员不动，其余最多改 2 处
    let bestMons = await teamLimitSwaps(curMons, search.mons, fixed, TEAM_MAX_SWAPS, quickScore);
    // 上一次的推荐还成立、新推荐又没高出 5 分时沿用上一次的，免得推荐来回变
    const prevPlan = S.teamPlans && S.teamPlans[key];
    let prevMons = prevPlan && !prevPlan.error && !prevPlan.keep && prevPlan.best ? prevPlan.best.uids.map((u) => byUid.get(u)) : null;
    if (prevMons && (prevMons.some((m) => !m) || fixed.some((u) => !prevPlan.best.uids.includes(u))
        || (curMons.length >= 6 && teamSwapCount(curMons.map((m) => String(m.uid)), prevPlan.best.uids) > TEAM_MAX_SWAPS))) prevMons = null;
    let cur = teamEval(U(curMons), tgt, bg ? 80 : 200, 29);
    await idle();
    let best = teamEval(U(bestMons), tgt, bg ? 80 : 200, 29);
    const setKey = (l) => l.map((m) => String(m.uid)).sort().join(',');
    if (prevMons && prevMons.map((m) => String(m.uid)).join() !== bestMons.map((m) => String(m.uid)).join()) {
      const prev = teamEval(U(prevMons), tgt, bg ? 80 : 200, 29);
      if (!sigBetter(best, prev)) { bestMons = prevMons; best = prev; }
    }
    const model = { cur: cur.clear, best: best.clear };
    // 现队只要不比新推荐「显著差」就不动它
    let keep = !sigBetter(best, cur) && curMons.length >= Math.min(6, pool.length);
    let useMons = keep ? curMons : bestMons;
    let engine = 'model', native = null;
    if (tgt.kind === 'gym' && nsOk()) {
      try {
        const np = await teamNativePick(tgt, curMons, bestMons, search, fixed, tier, prevMons);
        if (np && !np.error && np.top) {
          const toRooms = (r) => r.rooms.map((x, i) => {
            const top = Object.entries(x.lostTo).sort((a, b) => b[1] - a[1])[0];
            return { win: x.win, arrive: x.arrive, reached: x.reached, roadLoss: x.runs ? x.roadLoss / x.runs : 0, topLost: top ? +top[0] : null,
              lostTo: tgt.rooms[i].ids.map(([id]) => x.lostTo[id] || 0) };
          });
          const nCur = np.cur, nTop = np.top;
          keep = !!nCur && (nTop === nCur || !sigBetter(nTop.r, nCur.r)) && curMons.length >= Math.min(6, pool.length);
          const bestPick = keep ? nCur : nTop;
          useMons = bestPick.mons;
          bestMons = nTop.mons;
          // 现队没测到就别当成 0%：宁可标「没测到」，也不能拿 0 去骗人
          cur = nCur ? { score: nCur.r.score, clear: nCur.r.clear, rooms: toRooms(nCur.r) }
            : { score: 0, clear: 0, missing: true, rooms: tgt.rooms.map((r) => ({ win: null, lostTo: r.ids.map(() => 0) })) };
          best = { score: nTop.r.score, clear: nTop.r.clear, rooms: toRooms(nTop.r) };
          engine = 'native';
          native = { runs: bestPick.r.runs, tried: np.tried, ms: np.ms, plans: np.plans, league: np.plans[0].kind === 'league' };
        } else if (np && np.error) native = { error: np.error };
      } catch (e) { native = { error: String((e && e.message) || e) }; }
    }
    const use = keep ? cur : best;
    await idle();
    // 后台档只算结论要用的：单挑表、练级新人、进化、再升几级、配招都留给配队页的完整档
    const matrix = bg ? [] : teamMatrix(U(useMons), tgt);
    await idle();
    const cap = Math.max(f.cap || 1, ...useMons.map((m) => m.level || 1));
    const atCap = tgt.kind === 'wild' ? use : teamAtLevel(useMons, tgt, cap, unit, bg ? 40 : 150);
    await idle();
    if (key === 'auto' && tgt.kind !== 'wild') await teamPotCompute(save, f, pool, tgt, f.cap || cap, unit);
    // 现队和推荐队都练到上限时的对比：没到上限时两边现在可能都是 0%，提前补位看这个
    const capCmp = tgt.kind === 'wild' || setKey(curMons) === setKey(bestMons) ? null
      : { cur: teamAtLevel(curMons, tgt, cap, unit, 40).clear, best: teamAtLevel(bestMons, tgt, cap, unit, 40).clear };
    await idle();
    const minLv = Math.min(...useMons.map((m) => m.level || 1));
    const needLv = tgt.kind === 'wild' || use.clear >= 0.6 || (bg && engine === 'native') ? null : await teamLevelNeeded(useMons, tgt, minLv, cap, unit);
    await idle();
    // 练级新人：现队升到上限后，换进哪只（也升到上限）提升最大
    let trainee = null;
    const prefs = teamPrefs();
    if (tgt.kind !== 'wild' && !prefs.trainee && !bg) {
      const inTeam = new Set(useMons.map((m) => String(m.uid)));
      const fixedSet = new Set(fixed);
      const potential = pool.filter((m) => !inTeam.has(String(m.uid)) && (m.level || 1) < cap)
        .map((m) => ({ m, s: teamEval([unit(m, cap)], tgt, 8, 5).score }))
        .sort((a, b) => b.s - a.s).slice(0, 6);
      const baseCap = teamAtLevel(useMons, tgt, cap, unit, 60);
      for (const p of potential) {
        for (let i = 0; i < useMons.length; i++) {
          if (fixedSet.has(String(useMons[i].uid)) || teamClash(p.m, useMons.filter((_, j) => j !== i))) continue;
          const trial = useMons.slice();
          trial[i] = p.m;
          const r = teamAtLevel(trial, tgt, cap, unit, 60);
          const gain = r.clear - baseCap.clear + (r.score - baseCap.score) * 0.2;
          if (gain > 0.03 && (!trainee || gain > trainee.gain)) trainee = { uid: String(p.m.uid), m: p.m, out: String(useMons[i].uid), gain, clear: r.clear };
          if (tgt.rooms.length > 1) await idle();
        }
        await idle();
      }
    }
    // 未获得的角色：全部最终形态里没有的，练到上限换进推荐队后提升最大的几只（只提示）
    let missing = [];
    if (tgt.kind !== 'wild' && !bg) {
      try { missing = await teamMissing(useMons, tgt, new Set([...Object.keys(save.dex || {}).map(Number), ...(save.mons || []).map((m) => m.id)]), cap, unit, new Set(fixed), teamRegionWild(f.region)); } catch { missing = []; }
    }
    // 道具进化：对现队员估算进化后的变化
    const evo = bg ? [] : evoOptions([...useMons, ...search.pre.slice(0, 12).map((p) => p.m)], save.items || {});
    for (const e of evo) {
      const i = useMons.findIndex((m) => String(m.uid) === e.uid);
      if (i < 0) continue;
      const trial = useMons.slice();
      trial[i] = { ...e.m, id: e.to, uid: e.uid + '>' + e.to };
      e.delta = teamEval(U(trial), tgt, 120, 29).clear - teamEval(U(useMons), tgt, 120, 29).clear;
    }
    const pct = (x) => `${Math.round(x * 100)}%`;
    if (engine === 'native') {
      await idle();
      native.whatIf = bg ? [] : await teamNativeWhatIf(native.plans, tgt, useMons, cap);
      await idle();
      native.loadout = teamLoadoutHint(useMons, tgt);   // 只给规则版提示，不再自动搜索
      if (trainee) {
        const trial = useMons.map((m) => (String(m.uid) === trainee.out ? trainee.m : m)).map((m) => ({ ...m, _lv: cap }));
        const r = await teamNativeEval(native.plans, tgt, trial, 16, performance.now() + 8000);
        if (!r.error) trainee.nclear = r.clear;
      }
      const arrive = use.rooms[0] && use.rooms[0].arrive;
      native.arrive = arrive;
      delete native.plans;
    }
    let verdict;
    if (tgt.kind === 'wild') verdict = keep ? `现队对本区域野怪胜率 ${pct(cur.clear)}，不用换` : `推荐队对本区域野怪胜率 ${pct(best.clear)}（现队 ${pct(cur.clear)}）`;
    else if (use.clear >= 0.6) verdict = `${keep ? '现队' : '推荐队'}预计通关率 ${pct(use.clear)}`;
    else if (needLv != null) verdict = `${keep ? '现队' : '推荐队'}现在通关率 ${pct(use.clear)}，全队练到 Lv.${needLv} 约 60%（升到 Lv.${cap} 约 ${pct(atCap.clear)}）`;
    else verdict = `${keep ? '现队' : '推荐队'}升到 Lv.${cap} 也只有 ${pct(atCap.clear)}：需要换人或进化${trainee ? `，建议培养 ${taMonName(trainee.m)}` : ''}`;
    if (engine === 'native') {
      const who = keep ? '现队' : '推荐队';
      const wi = (native.whatIf || []).find((w) => w.clear >= 0.6);
      const r0 = use.rooms[0] || {};
      const road = tgt.rooms.length !== 1 ? ''
        : (r0.roadLoss || 0) >= 0.5 ? `，${pct(r0.roadLoss)} 的重放倒在馆主之前（路上训练家连战不回血）`
        : native.arrive != null ? `，走到馆主时平均剩 ${pct(native.arrive)} 血` : '';
      if (use.clear >= 0.6) verdict = `${who}按游戏原版战斗重放通关率 ${pct(use.clear)}${road}`;
      else if (wi) verdict = `${who}原版重放通关率 ${pct(use.clear)}${road}；全队再升 ${wi.add} 级约 ${pct(wi.clear)}`;
      else verdict = `${who}原版重放通关率 ${pct(use.clear)}${road}；${(native.whatIf || []).length ? `再升 ${native.whatIf[native.whatIf.length - 1].add} 级也只有 ${pct(native.whatIf[native.whatIf.length - 1].clear)}，` : ''}需要换人、进化或调整招式${trainee ? `，建议培养 ${taMonName(trainee.m)}` : ''}`;
    }
    // 队伍栏里的顺序和上路顺序不一致：改了队要等下次宝可梦中心才真的换
    const pending = (save.team || []).map(String).join() !== curMons.map((m) => String(m.uid)).join();
    return {
      key, label: tgt.label, kind: tgt.kind, at: now(), ch: save.adv.chapter | 0, keep, engine, native, model,
      rooms: tgt.rooms.map((r) => ({ name: r.name, short: r.short, ids: r.ids, champ: r.champ })), pending,
      cur: { uids: curMons.map((m) => String(m.uid)), ...cur }, best: { uids: bestMons.map((m) => String(m.uid)), ...best },
      useUids: useMons.map((m) => String(m.uid)), matrix, cap, atCap, capCmp, needLv, trainee, evo, missing, fixed, verdict,
    };
  }

  /** 本地区各章野外能遇到的物种 id 集合（游戏 zonePool，沙盒里逐章读，只读）；拿不到接口返回 null */
  function teamRegionWild(region) {
    if (!nsOk()) return null;
    const ns = NS(), G = ns.Game, A = ns.Adventure, save = G.S;
    if (!save || !save.adv || G.inSandbox()) return null;
    const cache = S.teamWild && S.teamWild.region === region ? S.teamWild : null;
    if (cache) return cache.ids;
    const ids = new Set();
    const [a, b] = regionRange(region);
    try {
      const base = nrClone({ ...G.freshState(), ...pick(save, ['trainer', 'link', 'buffs', 'items']) });
      const adv = nrClone(save.adv);
      Object.assign(adv, { nodes: [], node: 0, battle: null, pending: null, event: null, zone: null, tower: null, league: null, loops: [], kept: {}, capture: { ...(adv.capture || {}), on: false } });
      base.adv = adv;
      G.sandbox(base, () => {
        for (let ch = a; ch <= b; ch++) {
          if (!CH[ch] || CH[ch].lg) continue;   // 联盟间没有野外
          try {
            adv.chapter = ch;
            A.buildChapter(ch, true);
            for (const node of adv.nodes || []) {
              let pool;
              try { pool = A.zonePool(node, ch); } catch { continue; }
              for (const p of pool || []) if (p && p.id) ids.add(+p.id);
            }
          } catch { /* 这章读不出来就跳过 */ }
        }
      });
    } catch { return null; }
    S.teamWild = { region, ids };
    return ids;
  }

  /**
   * 还没获得的角色里，谁换进队伍（练到上限）提升最大。只看最终形态（不会再进化的），
   * 先按单只得分预筛 10 只，再逐个替换非核心位置比较。返回 [{ id, out, gain, clear }]，最多 3 只。
   */
  async function teamMissing(useMons, tgt, owned, cap, unit, fixedSet, wild) {
    if (!wild || !wild.size) return [];   // 读不到本地区野外物种时不提示，免得推荐抓不到的角色
    const G = nsOk() ? NS().Game : null;
    const isFinal = (id) => {
      if ((EVO[id] || []).length) return false;
      try { if (G && typeof G.levelEvolutions === 'function' && (G.levelEvolutions({ id, level: 100 }) || []).length) return false; } catch { /* 忽略 */ }
      return true;
    };
    const bst = (id) => (BASE[id] || []).reduce((a, v) => a + v, 0);
    const mk = (id) => ({ id, uid: `miss${id}`, level: cap });
    // 候选：本地区野外能遇到的物种及其进化后的最终形态（传说级不算，抓不到）
    const cand = new Set();
    for (const rawId of wild) {
      let cur = +rawId;
      for (let i = 0; i < 3; i++) {
        let evs = [];
        try { evs = G && typeof G.levelEvolutions === 'function' ? (G.levelEvolutions({ id: cur, level: 100 }) || []).map((e) => [e.to, null]) : []; } catch { /* 忽略 */ }
        evs = evs.concat(EVO[cur] || []);
        const nx = evs.filter(([x]) => btKnown(x)).sort((a, b) => bst(b[0]) - bst(a[0]))[0];
        if (!nx) break;
        cur = +nx[0];
      }
      if (btKnown(cur) && !LEGEND.has(cur)) cand.add(cur);
    }
    const solo = [...cand].filter((id) => !owned.has(id) && isFinal(id))
      .map((id) => ({ id, s: teamEval([unit(mk(id), cap)], tgt, 6, 5).score }))
      .sort((a, b) => b.s - a.s).slice(0, 10);
    await idle();
    const base = teamAtLevel(useMons, tgt, cap, unit, 50);
    const out = [];
    for (const c of solo) {
      let best = null;
      for (let i = 0; i < useMons.length; i++) {
        if (fixedSet.has(String(useMons[i].uid))) continue;
        const trial = useMons.slice();
        trial[i] = mk(c.id);
        const r = teamAtLevel(trial, tgt, cap, unit, 50);
        const gain = r.clear - base.clear + (r.score - base.score) * 0.2;
        if (!best || gain > best.gain) best = { id: c.id, out: String(useMons[i].uid), gain, clear: r.clear };
      }
      if (best && best.gain > 0.01) out.push(best);
      await idle();
    }
    return out.sort((a, b) => b.gain - a.gain).slice(0, 3);
  }

  /* ---------- 配队结果的持久化 ---------- */

  /*
   * 只按「签名」失效：签名里的东西（队伍、等级档、禁招、地区、目标）没变，就一直沿用上次的结果，
   * 不再按时间重算。以前 20 分钟到点就重算，重算又带随机样本，等于每 20 分钟重新抽一次签。
   * 结果存进扩展存储，刷新页面也接着用，3 天后才强制重算一次。
   */
  const TEAM_PLAN_STORE = 'pcauto.teamplan.v1';
  const TEAM_PLAN_TTL = 3 * 24 * 60 * 60 * 1000;
  const TEAM_PLAN_SAVE_MS = 2000;
  let teamPlanSaveTimer = 0;
  let teamPlanLoaded = false;

  /** 懒加载：本模块在 S / now 定义之前就执行了，不能放在文件顶层读 */
  function loadTeamPlans() {
    if (teamPlanLoaded) return;
    teamPlanLoaded = true;
    const d = storeGet(TEAM_PLAN_STORE, null);
    if (!d || !d.plans || !d.sig) return;
    if (!d.at || now() - d.at > TEAM_PLAN_TTL) return;
    if (S.teamPlans && Object.keys(S.teamPlans).length) return;
    S.teamPlans = d.plans;
    S.teamPlanSig = d.sig;
  }

  function saveTeamPlans(soon) {
    if (teamPlanSaveTimer) return;
    teamPlanSaveTimer = setTimeout(() => {
      teamPlanSaveTimer = 0;
      try {
        const plans = {};
        for (const [k, v] of Object.entries(S.teamPlans || {})) {
          if (!v || v.error || !v.at || now() - v.at > TEAM_PLAN_TTL) continue;
          plans[k] = v;
        }
        if (!Object.keys(plans).length) return;
        storeSet(TEAM_PLAN_STORE, { at: now(), sig: S.teamPlanSig || {}, plans });
      } catch { /* 存不下就算了，下次还会算 */ }
    }, soon ? 300 : TEAM_PLAN_SAVE_MS);
  }

  /**
   * 读缓存；需要时在后台重算，算完回调 onDone。
   * 只有签名变了（或超过 3 天）才重算，tier 只影响重算时的样本量，不参与失效判断。
   */
  function teamPlanGet(key, onDone, force = false, tier = 'full') {
    S.teamPlans = S.teamPlans || {};
    S.teamPlanSig = S.teamPlanSig || {};
    S.teamWait = S.teamWait || {};
    loadTeamPlans();
    const save = S.save;
    if (!save) return null;
    const sig = teamSig(save, key);
    const have = S.teamPlans[key];
    const busy = teamPlanBusy(key);
    const age = have && have.at ? now() - have.at : Infinity;
    const changed = S.teamPlanSig[key] !== sig;
    const stale = force || !have || changed || age > TEAM_PLAN_TTL;
    if (onDone && (busy || stale)) (S.teamWait[key] = S.teamWait[key] || []).push(onDone);
    if (stale && !busy) {
      S.teamWait[key] = S.teamWait[key] || [];
      S.teamWaitAt = S.teamWaitAt || {};
      S.teamWaitAt[key] = now();
      const why = force ? '手动' : !have ? '首次' : changed ? '存档变了' : '过期(3天)';
      PERF.plan.why[why] = (PERF.plan.why[why] || 0) + 1;
      S.teamPlanSig[key] = sig;
      const t0 = performance.now();
      const teamAt = (save.team || []).map(String).sort().join(',');
      teamPlanCompute(key, tier).then((r) => { r.tier = tier; S.teamPlans[key] = r; if (!r.error) saveTeamPlans(); })
        .finally(() => {
          perfAdd(PERF.plan, performance.now() - t0);
          // 算的过程中换了队：结果对应的是旧队，下次调用时重算
          if (((S.save && S.save.team) || []).map(String).sort().join(',') !== teamAt) S.teamPlanSig[key] = null;
        }).catch((e) => { S.teamPlans[key] = { key, error: String((e && e.message) || e), at: now() }; })
        .finally(() => {
          const list = S.teamWait[key] || [];
          S.teamWait[key] = null;
          if (S.teamWaitAt) delete S.teamWaitAt[key];
          for (const fn of list) { try { fn(S.teamPlans[key]); } catch { /* 忽略 */ } }
        });
    }
    return have || null;
  }
  /** 算方案要跑多久没人知道，卡住时别让面板永远转圈：超过 3 分钟就当没在算 */
  const TEAM_WAIT_MAX = 180000;
  function teamPlanWaitSec(key) {
    const t = S.teamWaitAt && S.teamWaitAt[key];
    return t ? Math.round((now() - t) / 1000) : 0;
  }
  function teamPlanBusy(key) {
    if (!(S.teamWait && S.teamWait[key])) return false;
    const t = S.teamWaitAt && S.teamWaitAt[key];
    if (t && now() - t > TEAM_WAIT_MAX) {
      S.teamWait[key] = null;
      if (S.teamWaitAt) delete S.teamWaitAt[key];
      log('warn', '配队模拟跑太久，先松开面板；点「重新计算」可以再跑一次');
      return false;
    }
    return true;
  }
  /** 队伍顺序被直接改过：签名作废，下次读方案时重算 */
  function teamPlanSigReset() { S.teamPlanSig = {}; }
  /** onDone 只在这次真的重算完才回调（面板拿它重绘，命中缓存时回调会无限递归） */
  function teamPlanAsync(key, force = false, tier = 'full') {
    return new Promise((res) => {
      const have = teamPlanGet(key, null, force, tier);
      if (teamPlanBusy(key)) S.teamWait[key].push(res);
      else res(have);
    });
  }

  /** 在队伍 / 电脑格子上标出 uid 的顺序 */
  function teamHighlight(uids) {
    $$('.pcauto-ta-mark').forEach((e) => e.remove());
    const order = new Map(uids.map((u, i) => [String(u), i + 1]));
    const done = new Set();
    let n = 0;
    for (const node of $$('.slot[data-uid], .pc-cell[data-uid], .tr-row[data-uid]')) {
      const uid = String(node.dataset.uid);
      const k = order.get(uid);
      if (!k || done.has(uid) || !node.getBoundingClientRect().width) continue;
      done.add(uid);
      const mark = document.createElement('span');
      mark.className = 'pcauto-ta-mark';
      mark.textContent = k;
      mark.style.cssText = 'position:absolute;left:2px;top:2px;z-index:7;min-width:14px;height:14px;border-radius:7px;background:#ffcb05;color:#12141c;font:700 10px/14px system-ui;text-align:center;padding:0 3px';
      node.style.position = 'relative';
      node.appendChild(mark);
      n++;
    }
    return n;
  }

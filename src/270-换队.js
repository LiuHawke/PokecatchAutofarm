  /* ====================== 自动化：换队 ====================== */

  function monByUid(uid, save = S.save) {
    return ((save && save.mons) || []).find((m) => String(m.uid) === String(uid)) || null;
  }
  function monLabel(uid) {
    const m = monByUid(uid);
    return m ? `${taMonName(m)}${m.shiny ? '✨' : ''} Lv.${m.level || 1}` : String(uid);
  }
  /** 异色与传说级（种族值 ≥ 580）：自动化不会把它换下、寄放 */
  function monProtected(m) {
    if (!m) return false;
    if (m.shiny) return true;
    const b = BASE[m.id];
    return !!b && b.reduce((a, v) => a + v, 0) >= 580;
  }

  /** 队伍格子的 uid，空格为 '' */
  function teamUidsDom() {
    return $$('#team-slots .slot').map((s) => (s.classList.contains('filled') && s.dataset.uid ? String(s.dataset.uid) : ''));
  }

  /**
   * 模拟一次拖拽。游戏的拖动只认 pointer 事件并按格子坐标算落点，没有检查 isTrusted；
   * 第一步位移要超过 6px 才会被当作拖动，落点要在视口内（先把目标格滚进来）。
   */
  async function dragTo(src, dst) {
    if (!src || !dst) return false;
    try { dst.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch { /* 忽略 */ }
    await wait(150);
    const a = src.getBoundingClientRect(), b = dst.getBoundingClientRect();
    if (!a.width || !b.width) return false;
    const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2;
    const x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
    const base = { bubbles: true, cancelable: true, composed: true, pointerId: 41, pointerType: 'mouse', isPrimary: true, button: 0 };
    try {
      src.dispatchEvent(new PointerEvent('pointerdown', { ...base, buttons: 1, clientX: x0, clientY: y0 }));
      for (let i = 1; i <= 5; i++) {
        const k = i / 5;
        const x = i === 1 ? x0 + 12 : x0 + (x1 - x0) * k;
        const y = i === 1 ? y0 + 12 : y0 + (y1 - y0) * k;
        document.dispatchEvent(new PointerEvent('pointermove', { ...base, buttons: 1, clientX: x, clientY: y }));
        await wait(30);
      }
      document.dispatchEvent(new PointerEvent('pointerup', { ...base, buttons: 0, clientX: x1, clientY: y1 }));
    } catch { return false; }
    await wait(400);
    return true;
  }

  /**
   * 把队伍换成 target（uid 数组，第一个当首发）。逐只拖进来：优先放空格，其次替掉不在目标里的队员。
   * 每次拖完都读队伍格子核对，没换上的最多重试 2 次。冒险途中的换人要到下一个宝可梦中心才生效。
   */
  async function applyTeam(target, reason = '一键换上') {
    target = [...new Set((target || []).map(String).filter(Boolean))].slice(0, 6);
    if (!target.length) return { ok: false, msg: '没有目标阵容' };
    const tm = target.map((u) => monByUid(u)).filter(Boolean);
    if (!teamValid(tm)) {
      const bad = tm.find((m, i) => teamClash(m, tm.slice(0, i)));
      return { ok: false, msg: `${monLabel(bad.uid)} 和队里另一只是同一种（或游戏不让同队），游戏只允许上一只，没有换` };
    }
    return runTask('team', async () => {
      // 侧边面板盖在 PC 格子上，拖拽期间先藏起来
      const panel = $('#pcauto-panel');
      if (panel) panel.style.visibility = 'hidden';
      try { return await applyTeamInner(target, reason); } finally { if (panel) panel.style.visibility = ''; }
    });
  }

  async function applyTeamInner(target, reason) {
    {
      gotoScreen('team');
      await wait(800);
      await settleModals();
      let cur = teamUidsDom();
      if (!cur.length) return { ok: false, msg: '找不到队伍格子（#team-slots）' };
      const before = cur.filter(Boolean);
      const want = new Set(target);
      for (const uid of target) {
        for (let tries = 0; tries < 3; tries++) {
          cur = teamUidsDom();
          if (cur.includes(uid)) break;
          let idx = cur.indexOf('');
          if (idx < 0) idx = cur.findIndex((u) => u && !want.has(u));
          if (idx < 0) break;
          const slot = $$('#team-slots .slot')[idx];
          const cell = $(`#pc-grid .pc-cell[data-uid="${CSS.escape(uid)}"]`);
          if (!cell) break;
          await dragTo(cell, slot);
          await settleModals(2);
        }
      }
      const ord = await applyTeamOrderInner(target);
      cur = ord.order;
      const after = cur.filter(Boolean);
      const added = after.filter((u) => !before.includes(u));
      const removed = before.filter((u) => !after.includes(u));
      if (added.length || removed.length) {
        S.teamUndo = before;
        S.tally.teamSwaps++;
        log('info', `${reason}：换上 ${added.map(monLabel).join('、') || '—'}；换下 ${removed.map(monLabel).join('、') || '—'}（冒险途中到下一个宝可梦中心生效）`);
      }
      const missing = target.filter((u) => !after.includes(u));
      if (missing.length) return { ok: false, msg: `${missing.length} 只没换上：${missing.map(monLabel).join('、')}`, added, removed };
      if (ord.bad.length) log('warn', `队伍顺序没排上（第 ${ord.bad.join('、')} 位），可能需要手动拖一下`);
      const synced = syncRoadToTeam();
      return { ok: true, added, removed, bad: ord.bad, synced };
    }
  }

  /**
   * 只调顺序：按 target 依次把那只拖到第 i 个格子（都在队里，不换人）。
   * 游戏里首发决定第一场对位，自动换人只在你倒下后按克制选，所以顺序值钱。
   */
  async function applyTeamOrderInner(target) {
    let cur = teamUidsDom();
    const bad = [];
    const n = Math.min(target.length, cur.length);
    for (let i = 0; i < n; i++) {
      const want = String(target[i]);
      for (let tries = 0; tries < 2 && cur[i] !== want; tries++) {
        const j = cur.indexOf(want);
        if (j < 0) break;
        const slots = $$('#team-slots .slot');
        if (!slots[j] || !slots[i]) break;
        await dragTo(slots[j], slots[i]);
        await settleModals(2);
        cur = teamUidsDom();
      }
      if (cur[i] !== want) bad.push(i + 1);
    }
    return { order: teamUidsDom().filter(Boolean), bad };
  }

  /**
   * 直接改游戏内存里的顺序（不靠拖拽，稳）。只在「同一批、只调顺序」时用。
   * 上路队伍（save.road）是战斗真正读的那份，集合一致就一起改，顺序立刻生效。
   */
  function reorderLive(order) {
    const ns = NS();
    const G = ns && ns.Game;
    const st = G && G.S;
    if (!st || !Array.isArray(st.team)) return null;
    const team = st.team.map(String);
    if (order.length !== team.length || new Set(order).size !== order.length) return null;
    if (order.some((u) => !team.includes(u))) return null;
    const road = Array.isArray(st.road) ? st.road.map(String) : null;
    const roadSame = !!road && road.length === order.length && road.every((u) => order.includes(u));
    st.team = order.slice();
    if (roadSame) st.road = order.slice();
    let saved = false;
    try { if (typeof G.save === 'function') { G.save(); saved = true; } } catch { /* 存不下来也能用 */ }
    // 面板读的是 localStorage 快照，立刻同步一份，免得刷新后还是旧数字
    if (S.save) { S.save.team = order.slice(); if (roadSame && Array.isArray(S.save.road)) S.save.road = order.slice(); }
    teamPlanSigReset();
    return { road: roadSame, saved };
  }

  /** 换完人把上路队伍也换成新队伍（不在战斗、不在塔 / 活动里时才动） */
  function syncRoadToTeam() {
    const ns = NS();
    const G = ns && ns.Game;
    const st = G && G.S;
    if (!st || !Array.isArray(st.team) || !Array.isArray(st.road)) return false;
    if (st.adv && (st.adv.battle || st.adv.tower || st.adv.event || st.adv.league)) return false;
    const team = st.team.map(String);
    const road = st.road.map(String);
    if (team.join() === road.join()) return false;
    st.road = team.slice();
    try { if (typeof G.save === 'function') G.save(); } catch { /* 忽略 */ }
    if (S.save) { S.save.team = team.slice(); S.save.road = team.slice(); }
    teamPlanSigReset();
    return true;
  }

  /** 供界面调用：按推荐顺序重排（同一批宝可梦，不换人） */
  async function applyTeamOrder(target, reason = '按推荐顺序重排') {
    target = [...new Set((target || []).map(String).filter(Boolean))].slice(0, 6);
    if (target.length < 2) return { ok: false, msg: '目标顺序太短' };
    const live = reorderLive(target);
    if (live) {
      try { const ns = NS(); if (ns && ns.App && typeof ns.App.refresh === 'function') ns.App.refresh(); } catch { /* 界面自己会重画 */ }
      log('info', `${reason}：${target.map((u) => monLabel(u)).join(' → ')}（${live.road ? '已经生效，不用等宝可梦中心' : '下次进宝可梦中心生效'}）`);
      return { ok: true, order: target, live: live.road };
    }
    return runTask('team', async () => {
      const panel = $('#pcauto-panel');
      if (panel) panel.style.visibility = 'hidden';
      try {
        gotoScreen('team');
        await wait(800);
        await settleModals();
        if (!teamUidsDom().length) return { ok: false, msg: '找不到队伍格子（#team-slots）' };
        const r = await applyTeamOrderInner(target);
        if (r.bad.length) return { ok: false, msg: `有 ${r.bad.length} 个位置没排上（第 ${r.bad.join('、')} 位），请手动拖一下` };
        syncRoadToTeam();
        log('info', `${reason}：${r.order.map((u) => monLabel(u)).join(' → ')}`);
        return { ok: true, order: r.order };
      } finally { if (panel) panel.style.visibility = ''; }
    });
  }

  /**
   * 培养新人：PC 里有只练满后明显比队里最弱的非核心队员强（按潜力），就换上它当练级新人，
   * 喂糖也优先它。一次只培养一只；它练到上限后不再算新人，按潜力自然进主力。
   */
  const TRAINEE_GAIN = 0.08;
  async function traineeTick() {
    if (!S.cfg.allowAutoTeam || !S.cfg.autoTrainee || !S.save) return;
    const save = S.save;
    const f = facts(save);
    if (!f || !f.team.length) return;
    const p = teamPrefs();
    if (p.trainee) {
      const m = monByUid(p.trainee);
      if (!m) { p.trainee = null; p.traineeAuto = false; saveTeamPrefs(); return; }
      // 自动选的新人被玩家手动换下了：当作不要它
      if (p.traineeAuto && !(save.team || []).map(String).includes(p.trainee) && now() - (p.traineeAt || 0) > 10 * 60000) {
        log('team', `培养新人：${monLabel(m.uid)} 被换出了队伍，以后不再自动选它`);
        setTrainee(null);
        return;
      }
      if (p.traineeAuto && (m.level || 1) >= f.cap) {
        p.trainee = null; p.traineeAuto = false; saveTeamPrefs();
        log('team', `培养新人：${monLabel(m.uid)} 练到上限 Lv.${f.cap}，不再算新人（按潜力排进主力）`);
      }
      return;
    }
    const pot = teamPotFor(save);
    if (!pot || progState().fill || now() - (p.traineeAt || 0) < 30 * 60000 || !autoIdle(15000)) return;
    const team = (save.team || []).map(String);
    if (team.length < 6) return;
    const fixed = new Set(teamFixed(save, teamPool(save, f.region)));
    const weak = team.filter((u) => !fixed.has(u) && pot.s[u] != null).sort((a, b) => pot.s[a] - pot.s[b])[0];
    const no = new Set(p.traineeNo || []);
    // 和留下的队员同种的不能选：拖进来会顶掉队里那只（比如 PC 里的低级暴鲤龙顶掉队里的高级暴鲤龙）
    const stay = team.filter((u) => u !== weak).map((u) => monByUid(u)).filter(Boolean);
    const cand = Object.keys(pot.s).filter((u) => !team.includes(u) && !no.has(u))
      .map((u) => ({ u, m: monByUid(u), s: pot.s[u] })).filter((x) => x.m && (x.m.level || 1) < f.cap && !teamClash(x.m, stay))
      .sort((a, b) => b.s - a.s)[0];
    if (!weak || !cand || cand.s < pot.s[weak] + TRAINEE_GAIN) return;
    p.traineeAt = now();
    const evo = pot.to[cand.u] ? `（练到 Lv.${f.cap} 会进化成 ${TA_NAME[pot.to[cand.u] - 1] || '#' + pot.to[cand.u]}）` : '';
    const sc = (x) => Math.round(x * 100);
    log('team', `培养新人：${monLabel(cand.u)}${evo} 练满后比 ${monLabel(weak)} 强（单挑${pot.tgt}得分 ${sc(cand.s)} 对 ${sc(pot.s[weak])}），换上它练级`);
    const r = await applyTeam(team.map((u) => (u === weak ? cand.u : u)), '培养新人');
    if (r && r.ok) { p.trainee = cand.u; p.traineeAuto = true; }
    else log('warn', `培养新人没换成：${(r && r.msg) || '未知原因'}，30 分钟后再看`);
    saveTeamPrefs();
  }

  async function undoTeam() {
    if (!S.teamUndo) return { ok: false, msg: '没有可撤销的换队' };
    const prev = S.teamUndo;
    const r = await applyTeam(prev, '撤销换队');
    if (r.ok) S.teamUndo = null;
    return r;
  }
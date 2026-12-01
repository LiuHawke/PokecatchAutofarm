  /* ====================== 每日 / 每周玩法：解锁与提醒 ====================== */

  /*
   * 攻略建议的顺序：进行中的团体战 > 宝可方块首领 > 糖果工厂 > 团体战 > 对战塔（有里程碑且临近周一 08:00）> 主线；
   * 地下通道不占队伍，随时可派。
   * 这些玩法要么要登录拿服务器数据，要么结果由服务器校验，脚本只提醒、不代打。
   */
  const MODE_ORDER = ['bloc', 'candy', 'raid', 'tower', 'under', 'wboss'];

  /** 巴黎时间的日期（团体战、糖果工厂等按巴黎日切换） */
  function parisDay(t = now()) {
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t));
    } catch { return dayKey(t); }
  }
  /** 距对战塔下次重置（周一 UTC 0 点）还有多少毫秒 */
  function towerResetIn(t = now()) {
    const d = new Date(t);
    const day = (d.getUTCDay() + 6) % 7;   // 周一 = 0
    const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day + 7);
    return next - t;
  }

  /** 今日团体战首领（只读游戏接口；拿不到返回 null）：[{ key, name, boss, won, tried }] */
  function raidToday() {
    try {
      const R = nsOk() && NS().Raids;
      if (!R || typeof R.lane !== 'function') return null;
      return R.lane().map((x) => ({ key: x.key, name: REGION_ZH[x.key] || x.name, boss: x.boss, won: !!x.won, tried: typeof R.tried === 'function' ? R.tried(x.key) : 0 }));
    } catch { return null; }
  }

  /** 游戏里各玩法的模块名（都有 unlocked()，存档带 ignoreLock 时也算开放） */
  const MODE_MOD = { raid: 'Raids', under: 'Underground', candy: 'CandyRun', tower: 'Tower', wboss: 'WorldBoss', bloc: 'BlocBoss' };
  const MODE_LOCK_HINT = {
    raid: '需要关都冠军徽章', under: '需要神奥森林徽章', candy: '需要丰缘冠军徽章',
    tower: '需要打赢丰缘联盟', wboss: '需要打赢神奥联盟', bloc: '需要打赢合众联盟',
  };
  /** 状态排序：能做的排前面 */
  const MODE_RANK = { '进行中': 0, '临近截止': 1, '可玩': 2, '今日已打': 3, '本周已打': 3, '今日已派完': 3, '本期已结束': 4, '未开始': 8, '未解锁': 9 };

  /** 只取日期部分，用来比「今天」；游戏里的 played / day 都是 YYYY-MM-DD */
  const dkey = (v) => (v == null ? '' : String(v).slice(0, 10));

  const modCall = (mod, fn, ...a) => {
    try { return mod && typeof mod[fn] === 'function' ? mod[fn](...a) : undefined; } catch { return undefined; }
  };
  /** 下次日切（团体战、糖果工厂、方块首领按游戏的日期键切换） */
  function modeDayResetIn() {
    const R = NS() && NS().Raids;
    const t = +modCall(R, 'nextDay');
    if (t > now()) return t - now();
    const d = new Date();
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - now();
  }

  /**
   * 每个玩法今天的状态：优先读游戏自己的 unlocked() / why() / 剩余次数，
   * 拿不到游戏接口时退回按徽章判断。返回按「能做的在前」排好的列表。
   */
  function modeStatus(save, f) {
    const out = [];
    const guess = Object.fromEntries((f.modes || []).map((m) => [m.key, m]));
    const ns = NS();
    const run = (save.adv || {}).tower;
    const day = fmtDur(modeDayResetIn());
    for (const key of MODE_ORDER) {
      const g = guess[key];
      if (!g) continue;
      const mod = ns && ns[MODE_MOD[key]];
      const real = modCall(mod, key === 'wboss' ? 'open' : 'unlocked');
      const open = typeof real === 'boolean' ? real : g.open;
      let state = open ? '可玩' : '未解锁';
      let hint = open ? '' : MODE_LOCK_HINT[key];
      if (open) {
        if (key === 'candy' || key === 'bloc') {
          const why = modCall(mod, 'why');
          const best = key === 'candy' ? +modCall(mod, 'best') || 0 : 0;
          const dk = modCall(mod, 'dayKey');
          const played = (save[key] || {}).played;
          if (why === 'running' || (key === 'candy' && run && run.kind === 'candy')) state = '进行中';
          // 服务器的「今天」没加载出来时 why() 只会给 day，这里按存档里记的日期兜底
          else if (why === 'played' || (dk && played && dkey(played) === dkey(dk))) state = '今日已打';
          hint = [best ? `最高第 ${best} 层` : '',
            why === 'day' ? '今天的关卡还没从服务器拿到（要登录）；状态先按存档判断' : why === 'team' ? '没有能上场的宝可梦' : '',
            state === '今日已打' ? `${day} 后刷新` : ''].filter(Boolean).join('，');
        } else if (key === 'tower') {
          // 直接读存档（游戏的 run() / best() 会顺手清理过期记录）
          const tw = save.tower || {}, week = modCall(mod, 'weekKey');
          const thisWeek = (x) => x && (week == null || x.week === week);
          const best = thisWeek(tw.best) ? tw.best.floor | 0 : 0;
          const cur = thisWeek(tw.run) ? tw.run : null;
          const left = towerResetIn();
          if (cur || (run && run.kind !== 'candy')) state = '进行中';
          else if (left < 24 * 3600000 && best % 10 !== 0) state = '临近截止';
          hint = `${cur && cur.floor ? `正在第 ${cur.floor} 层，` : ''}本周最高 ${best} 层（每 10 层一个里程碑），${fmtDur(left)} 后重置`;
        } else if (key === 'under') {
          const left = modCall(mod, 'left'), per = modCall(mod, 'perDay');
          const slots = modCall(mod, 'slots');
          const out2 = Array.isArray(slots) ? slots.length : 0;
          if (typeof left === 'number') {
            if (left <= 0) state = '今日已派完';
            hint = `今天还能派 ${left}${per ? `/${per}` : ''} 次${out2 ? `，${out2} 只在通道里` : ''}${left <= 0 ? `，${day} 后刷新` : ''}`;
          } else {
            const u = save.under || {};
            hint = u.day ? `今日已派 ${(u.sent | 0)} 次` : '';
          }
        } else if (key === 'raid') {
          const today = raidToday();
          if (today && today.length) {
            hint = today.map((x) => `${x.name}：${x.boss ? TA_NAME[x.boss - 1] || '#' + x.boss : '?'}${x.won ? '（已赢）' : x.tried ? `（今天试了 ${x.tried} 次）` : ''}`).join('；');
            if (today.every((x) => x.won)) { state = '今日已打'; hint += `；${day} 后刷新`; }
          } else {
            const r = save.raids || {};
            hint = r.last ? `上次 ${String(r.last).slice(0, 10)}` : '';
          }
        } else if (key === 'wboss') {
          // 世界首领的 state() 直接给阶段：shield = 本期可打，calm = 本期已倒下，soon = 还没开始
          const st2 = modCall(mod, 'state');
          const phase = st2 && st2.phase;
          const left = modCall(mod, 'left');
          if (phase === 'shield') {
            if (typeof left === 'number' && left <= 0) { state = '今日已打'; hint = '今天的次数用完了，明天再来（本期还能打）'; }
            else { state = '进行中'; hint = typeof left === 'number' ? `本期今天还能打 ${left} 次` : '现在可以打（读不到剩余次数）'; }
          } else if (phase === 'calm') {
            state = '本期已结束'; hint = '本期首领已经被打倒，等下一期';
          } else if (phase === 'soon') {
            state = '未开始'; hint = '每期从周五 18:00（巴黎时间）开始';
          } else {
            hint = typeof left === 'number' && left > 0 ? `本期今天还能打 ${left} 次` : '现在不在可出击阶段（每期从周五 18:00 巴黎时间开始）';
          }
        }
      }
      out.push({ key, zh: g.zh, cycle: g.cycle, open, state, hint });
    }
    return out.sort((a, b) => (MODE_RANK[a.state] ?? 5) - (MODE_RANK[b.state] ?? 5));
  }

  /** 新解锁的玩法提醒一次；对战塔临近截止且有里程碑没拿时提醒一次 */
  function modesTick() {
    const save = S.save;
    const f = facts(save);
    if (!f) return;
    const st = progState();
    st.modesSeen = st.modesSeen || {};
    for (const s of modeStatus(save, f)) {
      if (s.open && !st.modesSeen[s.key]) {
        st.modesSeen[s.key] = now();
        persistProg();
        if (S.modesPrimed) {
          log('badge', `新玩法解锁：${s.zh}（${s.cycle}）`);
          notify('新玩法解锁', s.zh, 'pcauto-mode');
        }
      }
      if (s.key === 'tower' && s.state === '临近截止') {
        tellOnce(`tower:${parisDay()}`, '对战塔快重置了', `对战塔 ${s.hint}，本周还有里程碑没拿`);
      }
    }
    S.modesPrimed = true;
  }

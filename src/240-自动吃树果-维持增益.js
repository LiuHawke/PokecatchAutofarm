  /* ====================== 模块：自动吃树果（维持增益） ====================== */

  function buffState(save) {
    const out = {};
    const now_ = now();
    for (const [family, b] of Object.entries(save.buffs || {})) {
      if (!b || !b.until) continue;
      const left = b.until - now_;
      if (left <= 0) continue;
      out[family] = { key: b.key, left, leftMin: Math.round(left / 60000) };
    }
    return out;
  }

  function useBerry(key) {
    // 背包格子在 #bag-panel 里，事件委托挂在 #bag-panel 上，隐藏状态也能触发
    const cell = document.querySelector(`#bag-panel .bag-cell[data-k="${key}"]`);
    if (!cell) return false;
    intent('berry');
    fire(cell);
    return true;
  }

  /** 树果的「使用」要看存档里数量真的少了才算，避免被替换弹窗「保留」掉的也计进战报 */
  function confirmBerry(save) {
    const p = S.berryPending;
    if (!p || !save) return;
    const have = (save.items || {})[p.key] || 0;
    if (have < p.have) {
      S.tally.berries++;
      S.berryPending = null;
    } else if (now() > p.until) {
      S.berryPending = null;
    }
  }

  /**
   * 推关 / 练级时捕获果值不值得吃：本区野怪里有队员（没到上限）的同家族，抓到重复的会化成那个家族的经验。
   * 游戏自动捕获只抓「新的」时，家族满了的重复不会去抓，用游戏的 fitsFamily 判断。结果缓存 5 分钟。
   */
  function berryCaptureHelps(save, f) {
    if (S.berryCapHelp && now() - S.berryCapHelp.at < 5 * 60000 && S.berryCapHelp.ch === (save.adv && save.adv.chapter)) return S.berryCapHelp;
    const out = { at: now(), ch: save.adv && save.adv.chapter, ok: false, names: [] };
    S.berryCapHelp = out;
    if (!nsOk() || !f) return out;
    const G = NS().Game;
    const wild = covWildIds(save);
    if (!wild || typeof G.candyFamily !== 'function') return out;
    const fams = new Set(f.team.filter((t) => t.lv < t.cap).map((t) => G.candyFamily(t.m.id)));
    const target = (save.adv.capture && save.adv.capture.target) || 'new';
    for (const [id, lv] of wild) {
      if (!fams.has(G.candyFamily(id))) continue;
      if (target !== 'all') {
        let fits = true;
        try { fits = !G.ownsHere(id) || G.fitsFamily({ id, level: lv, shiny: false, reg: f.region }, f.region); } catch { /* 判断不了就当能抓 */ }
        if (!fits) continue;
      }
      out.names.push(TA_NAME[id - 1] || `#${id}`);
    }
    out.ok = out.names.length > 0;
    return out;
  }

  /** 这一族现在该不该吃：null = 照设置；字符串 = 不吃的原因（只在 berrySmart 打开时判断） */
  function berrySkipWhy(family, save, f) {
    if (!S.cfg.berrySmart) return null;
    const capOn = !(save.adv && save.adv.capture && save.adv.capture.on === false);
    if (family === 'capture' && !capOn) return '游戏里的自动捕获关着，捕获果没用';
    if (family === 'xp' && f && f.team.length && f.team.every((t) => t.lv >= t.cap)) return '全队都到等级上限，经验果没用';
    return null;
  }

  function autoBerry() {
    if (!S.cfg.autoBerry) return;
    if (userBusy(2000)) return;
    const openModal = document.querySelector('.modal');
    if (openModal && !/mon-modal|bag-modal/.test(openModal.className || '')) return;
    if (isRealHidden() && !S.keepAliveOn) return;

    const save = S.save;
    if (!save) return;
    const items = save.items || {};
    const buffs = buffState(save);
    const lead = Math.max(5, S.cfg.berryLeadMin) * 60000;
    const reserve = Math.max(0, S.cfg.berryReserve | 0);

    // 优先级：闪光 > 图鉴 > 稀有 > 捕获(高rank优先) > 经验 > 金钱
    const order = Object.keys(BERRY_BUFFS).sort((a, b) => BERRY_BUFFS[b].rank - BERRY_BUFFS[a].rank);
    let f;
    const factsOnce = () => (f === undefined ? (f = facts(save) || null) : f);
    for (const key of order) {
      const meta = BERRY_BUFFS[key];
      const have = items[key] || 0;
      if (have <= reserve) continue;
      let why = '';
      if (!S.cfg.berryFamilies?.[meta.family]) {
        // 推关 / 练级没勾捕获：本区能抓到队员同家族时也吃，重复的会化成队员经验
        if (!(meta.family === 'capture' && S.cfg.berrySmart && S.cfg.preset !== 'dex')) continue;
        const h = berryCaptureHelps(save, factsOnce());
        if (!h.ok) continue;
        why = `（本区能抓到队员同家族的 ${h.names.slice(0, 3).join('、')}，抓到重复的会化成队员经验）`;
      }
      const skip = berrySkipWhy(meta.family, save, factsOnce());
      if (skip) { logOnce(`berry-skip-${meta.family}`, 'item', `先不吃${meta.label}果：${skip}`); continue; }
      logOnceReset(`berry-skip-${meta.family}`);
      if (now() - (S.berryAt[key] || 0) < 60000) continue;      // 每种一分钟一次

      const cur = buffs[meta.family];
      if (cur && cur.left >= lead) continue;                     // 还够用
      // 同族已有更高 rank 的增益：一律不吃低阶（这是「替换你的树果？」弹窗的唯一来源）
      if (cur && cur.key !== key) {
        const curRank = BERRY_BUFFS[cur.key]?.rank || 0;
        if (curRank > meta.rank) continue;
      }
      // 快到叠加上限就别浪费
      if (cur && cur.key === key && cur.left + BUFF_MIN_MS > BUFF_STACK * BUFF_MIN_MS) continue;

      if (useBerry(key)) {
        S.berryAt[key] = now();
        log('item', `使用 ${key} → ${meta.label} ×${meta.mult}（剩 ${cur ? cur.leftMin : 0} 分钟）${why}`);
        S.berryPending = { key, have, until: now() + 20000 };
        return;
      }
    }
  }

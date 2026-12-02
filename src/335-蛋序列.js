  /* ====================== 培育屋：蛋序列预测 ====================== */
  /*
   * 游戏里蛋的种类和闪不闪都不是服务器掷的，是存档里的确定性 hash：
   *   roll(k, x) = hash(`${trainer.since}:${trainer.id}|egg|${k}|${x}`)
   *   闪     = roll(k, 0) < 概率；概率 = 1/512，选中的父母是闪光 → 1/16，带贝鲁莓（bx）→ 再 ×2
   *   种类   = 用 roll(k, 1) 从「能下蛋的寄放」里挑一只，再取它家族的最初形态
   * k 是培育屋的全局计数 pension.laid：只有下蛋时 +1，孵化、放生、换队伍都不动它。
   * 所以整条序列可以提前算出来。优先用游戏自己的 fixedRoll / eggRate / pensionLayers，
   * 接口没接上时退回本地同一份 hash（并和游戏对一次，对不上就提示不要信）。
   */

  const EGG_SEEDS = [24348, 41597, 15337, 49222];

  /** 和游戏同源的 hash（murmur 变体，种子固定），返回 [0,1) */
  function eggHash(str) {
    let a = 1779033703 ^ ((EGG_SEEDS[0] << 16) | EGG_SEEDS[1]);
    let b = 3144134277 ^ ((EGG_SEEDS[2] << 16) | EGG_SEEDS[3]);
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)) / 9007199254740992;
  }

  function eggKeyOf(save) {
    const t = (save || {}).trainer || {};
    return `${t.since != null ? t.since : ''}:${t.id != null ? t.id : ''}`;
  }
  /** 本地算的 roll（x=0 闪、x=1 种类） */
  function eggRollLocal(save, k, x) {
    return eggHash(`${eggKeyOf(save)}|egg|${k}|${x}`);
  }

  /** 游戏接口里缺一不可的三个函数，齐了才用 */
  function eggApi() {
    const n = NS();
    const G = n && n.Game;
    if (!G || typeof G.fixedRoll !== 'function' || typeof G.eggRate !== 'function' || typeof G.pensionLayers !== 'function') return null;
    return G;
  }

  /** 能下蛋的寄放（游戏自己的过滤与顺序；第一只百变怪不在里面） */
  function eggPool(G) {
    try {
      const l = G.pensionLayers();
      return Array.isArray(l) ? l.filter((p) => p && p.mon) : [];
    } catch { return []; }
  }

  /** 蛋孵出来是什么：先问游戏的形态表，再顺着进化链走到最初形态 */
  function eggBabyOf(id) {
    const n = NS();
    try {
      const f = n && n.FORMS;
      if (f && typeof f.eggOf === 'function') { const e = f.eggOf(id); if (e) return e; }
    } catch { /* 忽略 */ }
    if (!S.eggFrom) {
      const ev = (n && n.EVOLUTIONS) || {};
      const from = {};
      for (const [a, list] of Object.entries(ev)) {
        for (const e of list || []) if (e && e.to != null && from[e.to] == null) from[e.to] = +a;
      }
      S.eggFrom = from;
    }
    let cur = +id, guard = 0;
    while (S.eggFrom[cur] != null && guard++ < 6) cur = S.eggFrom[cur];
    return cur;
  }

  /**
   * 接下来 n 个蛋：{k, id, pick, shiny, rate, bx}
   * pick = 抽中的寄放（决定蛋的种类）；id = 孵出来的最初形态
   */
  function eggForecast(save, n = 8) {
    const pen = (save && save.pension) || {};
    const G = eggApi();
    const pool = G ? eggPool(G) : [];
    if (!pool.length) return null;
    const laid = Number.isFinite(pen.laid) ? pen.laid
      : ((+(((save || {}).stats || {}).hatched) || 0) + ((pen.eggs || []).length));
    let bx = +pen.bx || 0;
    const out = [];
    for (let i = 0; i < n; i++) {
      const k = laid + i;
      const r1 = G ? G.fixedRoll('egg', k, 1) : eggRollLocal(save, k, 1);
      const r0 = G ? G.fixedRoll('egg', k, 0) : eggRollLocal(save, k, 0);
      const pick = pool[Math.floor(r1 * pool.length)].mon;
      const useBx = bx > 0 ? 1 : 0;
      const eggLike = { sp: pick && pick.shiny ? 2 : 0, bx: useBx };
      const rate = G ? G.eggRate(eggLike) : (pick && pick.shiny ? 1 / 16 : 1 / 512) * (useBx ? 2 : 1);
      out.push({ k, pick, id: eggBabyOf(pick.id), shiny: r0 < rate, rate, bx: useBx });
      if (bx > 0) bx--;
    }
    return out;
  }

  /** 蛋屋里现在的蛋：闪不闪同样算得出来（用的是蛋上记的 sp / bx） */
  function eggNowShiny(save, egg) {
    const G = eggApi();
    if (!egg) return null;
    const k = Number.isInteger(egg.k) ? egg.k : null;
    if (k == null) return null;
    const r0 = G ? G.fixedRoll('egg', k, 0) : eggRollLocal(save, k, 0);
    const rate = G ? G.eggRate(egg) : null;
    return rate == null ? null : { shiny: r0 < rate, rate };
  }

  /** 本地 hash 与游戏自己的实现是否一致（接口接上时才有意义） */
  function eggHashOk(save, k) {
    const G = eggApi();
    if (!G) return null;
    try { return Math.abs(G.fixedRoll('egg', k, 0) - eggRollLocal(save, k, 0)) < 1e-12; } catch { return null; }
  }

  function pctEgg(p) {
    if (!(p > 0)) return '';
    return `1/${Math.round(1 / p)}`;
  }

  function eggSeqSection(save) {
    const pen = (save || {}).pension || {};
    const eggs = (pen.eggs || []).filter(Boolean);
    const G = eggApi();
    const laid = Number.isFinite(pen.laid) ? pen.laid
      : ((+((save || {}).stats || {}).hatched) || 0) + eggs.length;
    const fc = eggForecast(save, 8);
    const name = (id) => TA_NAME[id - 1] || `#${id}`;
    const mark = (s) => (s ? '<b style="color:var(--pc-acc)">✨ 闪</b>' : '<span class="p-sub">不闪</span>');
    const nowRows = eggs.map((e) => {
      const s = eggNowShiny(save, e);
      const k = Number.isInteger(e.k) ? e.k : '?';
      const ready = e.hatchAt <= now();
      return `<div class="pa-row"><span>第 ${k} 号 · ${esc(name(e.id))}${e.sp ? ' <span class="p-sub">闪光亲本</span>' : ''}</span>
        <b style="font-weight:400">${s ? mark(s.shiny) : '<span class="p-sub">—</span>'}
        <span class="p-sub">${ready ? '可以孵化' : `${fmtDur(e.hatchAt - now())} 后`}</span></b></div>`;
    }).join('');
    if (!G) {
      return `<h4>蛋序列</h4>${nowRows}<div class="p-sub">要等游戏接口接上才能算（刷新页面再试）。</div>`;
    }
    if (!fc) return `<h4>蛋序列</h4>${nowRows}<div class="p-sub">寄放里暂时没有能下蛋的（要有能生蛋的宝可梦，第一只百变怪只负责造蛋）。</div>`;
    const ok = eggHashOk(save, fc[0].k);
    const rows = fc.map((x) => {
      const nm = x.id ? name(x.id) : (x.pick ? `（${esc(taMonName(x.pick))} 的蛋）` : '?');
      return `<div class="pa-row"><span>第 ${x.k} 号 · ${esc(nm)}${x.pick && x.pick.shiny ? ' <span class="p-sub">亲本闪</span>' : ''}${x.bx ? ' <span class="p-sub">莓 ×2</span>' : ''}</span>
        <b style="font-weight:400">${mark(x.shiny)} <span class="p-sub">${pctEgg(x.rate)}</span></b></div>`;
    }).join('');
    return `<h4>蛋序列</h4>
      ${nowRows}
      <div class="p-sub" style="margin-top:6px">接下来（按现在的寄放推）</div>
      ${rows}
      ${ok === false ? '<div class="pa-note bad">本地算法和游戏算出的不一致（游戏可能改版了），下面的预测不要信，报给我。</div>' : ''}
      <div class="p-sub">按当前寄放推的：父母、百变怪位置一变，后面整条都变。闪光只看序号，父母只决定 1/512 还是 1/16；贝鲁莓每个蛋 ×2。孵一个约 4 小时。</div>`;
  }

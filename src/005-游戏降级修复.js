/* ====================== 新版游戏的「挂机降级」修复 ====================== */
  /*
   * 新版（BUILD 36a57471c9）加了一套反挂机降级。它在 localStorage['pokecatch-perf-m'] 里记：
   *   aq = 首次进站时间、g = 当前 build 首次进站时间、d = 已降级标记、zh = build 标识。
   * 到 max(aq + 6~12 小时, g + 1~2 小时) 之后进入降级：
   *   · 把页面的 setTimeout / setInterval 全部乘 1~6 倍（d() = 1 + min(已过分钟,10) × 0.5）
   *   · 2 秒后把页面上所有文字逐字打乱，并把语言切换那一行 display:none
   *   · 4~10 分钟后给 document.body 的每个子节点加 inert，再盖一层 z-index 2147483646 的透明遮罩
   *   · 降过一次后写 C.d = 1，之后每 20~60 秒复发一次，越修越频繁
   * 玩家看到的就是「按钮点了没反应、面板一直转圈、控制台一条报错都没有」。
   *
   * 另外：这套降级和那几个 FX 模块的域名白名单是绑在一起的。实测白名单只放行
   *   pokecatch-online.app / pokecatch-online.pages.dev / pokecatch-online.netlify.app
   * 带 www. 的 pokecatch-online.app 不在里面 —— 一进 www 域名就整套降级生效。
   *
   * 这里做三件事：www 域名直接跳到主域；进游戏前把计时窗口重置成「从现在开始」；
   * 运行中一旦发现整页被锁就自动刷新一次（带次数上限，不会无限刷）。
   */

  const PERF_KEY = 'pokecatch-perf-m';
  const PERF_LOG = [];

  /** 带 www 的域名会命中游戏的降级白名单判定，直接跳回主域 */
  (function perfHostFix() {
    try {
      const host = location.hostname;
      if (!/^www\./i.test(host)) return;
      if (sessionStorage.getItem('pcauto-dewww')) return;
      sessionStorage.setItem('pcauto-dewww', '1');
      location.replace(location.href.replace(/^(https?:\/\/)www\./i, '$1'));
    } catch { /* 忽略 */ }
  })();

  /**
   * 把降级计时窗口重置成「现在开始」。
   * 只有已经过期（或已经降级过）才动，正常窗口不动 —— 免得每次刷新都把 6~12 小时的计时一直往后推。
   */
  function perfHeal(reason) {
    try {
      const raw = localStorage.getItem(PERF_KEY);
      if (!raw) return false;
      const o = JSON.parse(raw);
      if (!o || typeof o !== 'object') return false;
      const now = Date.now();
      const stale = !!o.d || !o.aq || now - o.aq > 5 * 3600e3 || !o.g || now - o.g > 0.8 * 3600e3;
      if (!stale) return false;
      o.aq = now;
      o.g = now;
      o.zh = '';          // 清掉 build 标识，游戏下次加载会把 g 重置成加载时刻
      delete o.d;         // 去掉「已降级」标记，降级就不再反复复发
      localStorage.setItem(PERF_KEY, JSON.stringify(o));
      PERF_LOG.push(`${reason || '启动'}：已重置降级计时（aq/g → 现在，清掉降级标记）`);
      return true;
    } catch { return false; }
  }
  perfHeal('启动');
  // 启动时机太早（日志模块还没就绪），延后把修复记录写进日志
  setTimeout(() => {
    const list = PERF_LOG.splice(0);
    for (const m of list) { try { log('流程', m); } catch { /* 忽略 */ } }
  }, 4000);

  /** 整页被降级锁住了吗：body 子节点被加 inert，或盖了一层 z-index 2147483646 的遮罩 */
  function perfLocked() {
    const b = document.body;
    if (!b) return false;
    for (const el of b.children) {
      if (el.inert) return true;
      const st = el.getAttribute && el.getAttribute('style');
      if (st && st.indexOf('2147483646') >= 0) return true;
    }
    return false;
  }

  /** 运行中检测：被锁就重置计时并刷新一次。30 分钟内最多刷 2 次，避免死循环 */
  function perfWatch() {
    try {
      if (!perfLocked()) return;
      const now = Date.now();
      let st = {};
      try { st = JSON.parse(sessionStorage.getItem('pcauto-perf-lock') || '{}') || {}; } catch { st = {}; }
      if (!st.at || now - st.at > 1800000) st = { at: 0, n: 0 };
      if (now - st.at < 120000) return;
      if ((st.n || 0) >= 2) {
        if (!perfWarned) {
          perfWarned = true;
          try { log('流程', '游戏又把页面锁了（反挂机降级），自动刷新已经连续两次没解决：先手动刷新一次，还锁就检查地址栏有没有 www.'); } catch { /* 忽略 */ }
        }
        return;
      }
      st.at = now; st.n = (st.n || 0) + 1;
      sessionStorage.setItem('pcauto-perf-lock', JSON.stringify(st));
      perfHeal('页面被锁');
      try { log('流程', '检测到游戏把页面锁了（反挂机降级）→ 重置计时并刷新'); } catch { /* 忽略 */ }
      location.reload();
      return;
    } catch { /* 忽略 */ }
  }
  let perfWarned = false;
  if (document.readyState === 'loading') {
    addEventListener('DOMContentLoaded', () => setInterval(perfWatch, 3000), { once: true });
  } else setInterval(perfWatch, 3000);
  /* ====================== 主面板：概览 / 队伍 / 日程 / 日志 / 战报 / 设置 ====================== */

  const PANEL_TABS = [['ov', '概览'], ['team', '配队'], ['plan', '日程'], ['log', '日志'], ['rep', '战报'], ['set', '设置']];
  let panelTab = 'ov';

  function openPanel(tab) {
    if (tab) panelTab = tab;
    let box = $('#pcauto-panel');
    if (box && !tab) { box.remove(); return; }
    ensureCss();
    if (!box) {
      box = document.createElement('div');
      box.id = 'pcauto-panel';
      box.innerHTML = `<div class="p-box">
        <div class="p-top">
          <div class="p-title"><b>挂机助手</b><span class="p-ver">v${VERSION}</span></div>
          <span style="flex:1"></span>
          <span class="p-sub">设置自动保存</span>
          <button class="p-x" id="pcauto-p-x" title="关闭面板">✕</button>
        </div>
        <div class="p-tabs">${PANEL_TABS.map(([k, t]) => `<button class="p-tab" data-tab="${k}">${t}</button>`).join('')}</div>
        <div class="p-body" id="pcauto-p-body"></div></div>`;
      document.documentElement.appendChild(box);
      $('#pcauto-p-x', box).onclick = () => box.remove();
      box.onclick = (e) => { if (e.target === box) box.remove(); };
      $$('.p-tab', box).forEach((b) => { b.onclick = () => { panelTab = b.dataset.tab; renderPanel(true); }; });
    }
    renderPanel(true);
  }
  /** 兼容 3.x 的入口名 */
  function openSettings() { openPanel('set'); }

  /** full=false 时是定时刷新：设置页、配队页不重绘（免得打断输入和点击），其他页按最新状态重绘 */
  function renderPanel(full) {
    const box = $('#pcauto-panel');
    if (!box) return;
    if (!full && (panelTab === 'set' || panelTab === 'team')) return;
    $$('.p-tab', box).forEach((b) => b.classList.toggle('on', b.dataset.tab === panelTab));
    const body = $('#pcauto-p-body', box);
    const keep = body.scrollTop;
    const fn = { ov: panelOverview, team: panelTeam, plan: panelSchedule, log: panelLog, rep: panelReport, set: panelSettings }[panelTab];
    if (full) delete body.dataset.view;
    fn(body, full);
    if (!full) body.scrollTop = keep;
  }

  /* ---------- 概览 ---------- */

  function panelOverview(body) {
    const save = S.save || {};
    const f = facts(save);
    if (!f) { body.innerHTML = '<div class="p-sub">还没读到存档</div>'; return; }
    const plan = S.plan || planProgress(f, progState(), S.cfg);
    const g = f.gym;
    const cn = (ts) => ts.map((t) => TA_TYPE_CN[t] || t).join('、');
    const candy = candyPlanFor(save);
    const want = shopWant(save);
    const wantTxt = Object.entries(want).map(([k, n]) => `${(CANDIES.find((c) => c.key === k) || {}).zh || k} ×${n}`).join('、');
    body.innerHTML = `
      ${alertsHtml()}
      <div class="p-hero">
        <div class="p-hero-k">主线</div>
        <div class="p-hero-v">${esc(f.regionZh)} · 第 ${f.ch + 1} 章</div>
        <div class="p-hero-s">${esc(f.cur.n || '')}${f.loops.length ? ` · 循环 ${esc(f.loops.map(loopName).join('、'))}` : ''} · 上限 Lv.${f.cap}</div>
        <div class="pa-note ${planTone(plan)}">${esc(plan.why)}${plan.key === 'hold' ? '<div class="p-btns"><button class="pa-btn" id="pcauto-p-unhold">不是我换的，恢复自动推进</button></div>' : ''}</div>
      </div>
      <div class="p-grid">
        <div class="p-stat"><span>推进到</span><b>第 ${f.unlocked + 1} 章</b><small>已解锁 ${f.unlocked + 1} 章</small></div>
        <div class="p-stat"><span>全队等级</span><b style="${f.atCap ? 'color:var(--pc-acc)' : ''}">Lv.${f.atCap ? f.cap : f.teamMin} <small style="display:inline;color:var(--pc-t3)">/ ${f.cap}</small></b><small>${f.atCap ? '已到上限' : '最低那只'}</small></div>
        <div class="p-stat"><span>捕获 / 小时</span><b>${fmt(S.rate.catch)}</b><small>${S.avg.catch ? `平均 ${fmt(S.avg.catch)}` : '本次运行'}</small></div>
        <div class="p-stat"><span>金钱 / 小时</span><b>₽ ${fmt(S.rate.money)}</b><small>现有 ₽ ${fmt(f.money)}</small></div>
      </div>
      ${g ? `<div class="p-card">
        <h4>下一个馆主</h4>
        ${uiRow('馆主', `${esc(g.l)} · ${cn(g.t)}系 · 王牌 Lv.${g.ace}`)}
        ${uiRow('打 / 抗', `${esc(cn(g.ct))} / ${esc(cn(g.rt))}`)}
      </div>` : ''}
      <div class="p-card">
        <h4>经验糖</h4>
        ${uiRow('全队离上限还差', `${fmt(f.xpDemand)} 经验`)}
        ${uiRow('手上糖约', `${fmt(f.candyOwnedXp)} 经验`)}
        ${candy.length ? `<div class="p-sub" style="margin-top:4px">喂糖方案：${candy.map((p) => `${esc(p.name)} ${p.list.length} 颗`).join('、')}</div>` : '<div class="p-sub" style="margin-top:4px">现在没有可以不溢出地喂进去的糖</div>'}
        ${wantTxt ? `<div class="p-sub">还缺：${esc(wantTxt)}${S.cfg.autoShop ? '（全托管会自动按需买）' : ''}</div>` : ''}
      </div>
      <div class="p-card">
        <h4>本次运行</h4>
        ${uiRow('时长', `${((now() - S.bootAt) / 60000).toFixed(0)} 分钟`)}
        ${uiRow('战斗 / 闪光', `${fmt(S.rate.battle)} 次/时 · ${S.shinySession || 0} ✨`)}
        ${uiRow('失败', `${S.deaths ?? 0} 次`)}
      </div>
      <div class="p-btns">
        <button class="pa-btn pri" id="pcauto-p-feed">按上限精确喂糖</button>
        <button class="pa-btn" id="pcauto-p-bak">立即备份存档</button>
        <button class="pa-btn" id="pcauto-p-diag">自检与诊断</button>
      </div>`;
    $('#pcauto-p-feed', body).onclick = async () => { const r = await feedAllCandy(); log('item', '喂糖：' + r); };
    $('#pcauto-p-bak', body).onclick = () => { const r = backupNow('manual'); log(r.ok ? 'info' : 'warn', (r.ok ? '' : '备份失败：') + r.msg); };
    $('#pcauto-p-diag', body).onclick = openDiag;
    const uh = $('#pcauto-p-unhold', body);
    if (uh) uh.onclick = () => { progState().holdUntil = 0; persistProg(); S.plan = null; log('info', '已恢复自动推进'); renderPanel(true); };
  }

  /* ---------- 配队 ---------- */

  const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);
  const ago = (t) => `${Math.max(0, Math.round((now() - t) / 60000))} 分钟前算的`;
  const winBg = (p) => (p >= 0.7 ? 'rgba(74,222,128,.22)' : p >= 0.4 ? 'rgba(251,191,36,.2)' : 'rgba(248,113,113,.2)');
  const monImg = (id) => `<img src="assets/pokemon/${id}.png" alt="" loading="lazy">`;

  function panelTeam(body) {
    const save = S.save || {};
    const f = facts(save);
    if (!f) { body.innerHTML = '<div class="p-sub">还没读到存档</div>'; return; }
    // 放到下一轮事件循环：方案若立刻出错又立刻重算，同步重绘会把页面锁死
    const redraw = () => setTimeout(() => { if (panelTab === 'team') renderPanel(true); }, 50);
    const tp = teamPlanGet('auto', redraw);
    const busy = teamPlanBusy('auto');
    const prefs = teamPrefs();
    const waitSec = busy ? teamPlanWaitSec('auto') : 0;
    const seg = `<div class="tm-seg"><b style="align-self:center">${esc(tp && tp.label ? tp.label : '推进目标')}</b>
      <span style="flex:1"></span><span class="p-sub" style="align-self:center">${busy ? `${tp ? '正在补完整结果' : '模拟中'}…（${waitSec} 秒，原版重放比较慢）` : tp && tp.at ? ago(tp.at) : ''}</span></div>`;
    const bind = () => {};
    if (!tp || tp.error) {
      body.innerHTML = `${seg}<div class="pa-note ${tp && tp.error ? 'warn' : 'info'}">${tp && tp.error ? esc(tp.error) : '正在按游戏战斗规则模拟（几秒钟）…'}</div>`;
      bind();
      return;
    }
    const byUid = new Map((save.mons || []).map((m) => [String(m.uid), m]));
    const curSet = new Set(tp.cur.uids);
    /** 推荐的还是同一批人，只是上场顺序不一样（游戏中首发决定第一场对位，自动换人只在你倒下后按克制选） */
    const sameSet = !tp.keep && tp.best && tp.cur
      && tp.best.uids.slice().sort().join() === tp.cur.uids.slice().sort().join();
    /** 现队这轮没测到（原版重放没跑完）：显示「—」，不能拿 0% 当结论 */
    const noCur = !!(tp.cur && tp.cur.missing);
    const potT = teamPotFor(save);
    const monRow = (uid, cls, ord) => {
      const m = byUid.get(uid);
      if (!m) return '';
      const pv = potT && potT.s[uid] != null
        ? ` <span class="p-sub" title="单只${potT.to[uid] ? `进化成 ${TA_NAME[potT.to[uid] - 1] || ''}${potT.need && potT.need[uid] ? `（要用${potT.need[uid].join('、')}）` : ''}、` : ''}练到各间上限${potT.caps ? `（Lv.${potT.caps.join('/')}）` : ''}后打${esc(potT.tgt)}的平均得分，主力按它排。同一地区里不随徽章和禁招变">${potT.to[uid] ? '↑进化' : 'ⓘ'}</span>` : '';
      return `<div class="tm-mon ${cls}">${ord ? `<span class="p-sub" style="align-self:center;min-width:12px">${ord}</span>` : ''}${monImg(m.id)}
        <div class="nm"><b>${esc(taMonName(m))}</b>${m.shiny ? '✨' : ''} <span class="p-sub">Lv.${m.level}</span>${pv}<div class="p-sub">${esc(typesCn(m.id))}</div></div></div>`;
    };
    const fl = progState().fill;
    const fillNote = fl ? `<div class="pa-note info">卡关补位中：换下了 ${fl.out.map((u) => esc(monLabel(u))).join('、')}，换上 ${fl.in.map((u) => esc(monLabel(u))).join('、')}。打过这一关后自动换回。</div>` : '';
    const teamCol = tp.useUids.map((u, i) => monRow(u, curSet.has(u) ? '' : 'new', sameSet ? i + 1 : 0)).join('') || '<div class="p-sub">队伍是空的</div>';
    const tone = noCur ? 'warn' : tp.kind === 'wild' ? 'ok' : (tp.keep ? tp.cur : tp.best).clear >= 0.6 ? 'ok' : tp.needLv != null ? 'warn' : 'bad';
    const name = (id) => TA_NAME[id - 1] || `#${id}`;
    const threat = (res, r) => {
      if (res.topLost !== undefined) return res.topLost ? `${esc(name(res.topLost))}${res.roadLoss >= 0.5 ? '（路上）' : ''}` : '—';
      const i = res.lostTo ? res.lostTo.indexOf(Math.max(...res.lostTo)) : -1;
      return i >= 0 && res.lostTo[i] > 0 ? esc(name(r.ids[i][0])) : '—';
    };
    const nat = tp.engine === 'native';
    const lgRun = nat && tp.native.league;
    const useR = (i) => (tp.keep ? tp.cur : tp.best).rooms[i];
    const roomRows = tp.kind === 'wild' ? '' : `<table><tr><th>对手</th><th>现队</th><th>${tp.keep ? '' : '推荐'}</th>${lgRun ? '<th>打到这间</th><th>进场剩血</th>' : nat ? '<th>到馆主剩血</th><th>倒在路上</th>' : ''}<th>主要威胁</th></tr>
      ${tp.rooms.map((r, i) => `<tr><td>${esc(r.name)}${r.champ ? ' 👑' : ''}</td>
        <td style="background:${winBg(tp.cur.rooms[i].win)}">${pct(tp.cur.rooms[i].win)}</td>
        <td style="background:${tp.keep ? 'none' : winBg(tp.best.rooms[i].win)}">${tp.keep ? '' : pct(tp.best.rooms[i].win)}</td>
        ${lgRun ? `<td>${pct(useR(i).reached || 0)}</td><td>${useR(i).arrive != null ? pct(useR(i).arrive) : '—'}</td>`
        : nat ? `<td>${useR(i).arrive != null ? pct(useR(i).arrive) : '—'}</td><td>${pct(useR(i).roadLoss || 0)}</td>` : ''}
        <td>${threat(useR(i), r)}</td></tr>`).join('')}</table>`;
    const engineNote = tp.kind === 'wild' ? '' : nat
      ? `<div class="pa-note ok" style="margin-top:6px">原生引擎：用游戏自己的战斗代码在沙盒里重放（${lgRun ? '各间按顺序连打，只在有宝可梦中心的间回血，有夜间阵容的间白天 / 夜晚轮流；每间胜率是「打到这间时」的胜率' : '从章节开头走到馆主，含路上训练家'}、招式禁用、状态抗性），每套 ${tp.native.runs} 次 · 比较了 ${tp.native.tried} 套 · ${(tp.native.ms / 1000).toFixed(1)} 秒。近似模型给的是：现队 ${pct(tp.model.cur)} / 推荐 ${pct(tp.model.best)}</div>`
      : `<div class="pa-note warn" style="margin-top:6px">${tp.native && tp.native.error
        ? `原版重放这次没跑成（${esc(tp.native.error)}），已自动改用近似模型，数字会偏乐观`
        : `近似模型（没接入游戏内部接口：${esc(nsWhy() || '本目标不支持')}），下方数字没算路上训练家，会偏乐观`}</div>`;
    const mvZh = (k) => TA_MVNAME[k] || k;
    const lo = nat && tp.native.loadout;
    const mvList = (ks) => ks.map((k) => esc(mvZh(k))).join('、');
    const hintHtml = lo && lo.sug && lo.sug.length ? `<h4>禁招提示</h4><div class="p-sub">按规则给的建议，不会自动改；想用请在游戏里点开宝可梦 → 招式手动禁用。招式禁用对所有玩法生效。</div>${lo.sug.map((s) => `<div class="pa-row"><span>${esc(taMonName(s.m))} Lv.${s.m.level}</span><b class="p-sub" style="font-weight:400">${s.add.length ? `禁：${mvList(s.add)}` : ''}${s.add.length && s.enable.length ? '；' : ''}${s.enable.length ? `恢复：${mvList(s.enable)}` : ''}；攻击招留 ${mvList(s.keep)}</b></div>`).join('')}` : '';
    const loadout = tp.kind === 'wild' ? '' : hintHtml;
    const whatIf = nat && tp.native.whatIf && tp.native.whatIf.length
      ? tp.native.whatIf.map((w) => uiRow(`全队再升 ${w.add} 级（原版重放）`, pct(w.clear), w.clear >= 0.6 ? '#4ade80' : undefined)).join('') : '';
    const mxMons = tp.useUids.map((u) => byUid.get(u)).filter(Boolean);
    const matrix = tp.matrix.map((room) => `<div class="p-sub" style="margin:6px 0 2px">${esc(room.name)}</div>
      <table class="tm-mx"><tr><th></th>${room.cols.map((c) => `<th title="${esc(name(c.id))} Lv.${c.lv}">${monImg(c.id)}<div>${c.lv}</div></th>`).join('')}</tr>
      ${mxMons.map((m, i) => `<tr><td title="${esc(taMonName(m))}">${esc(taMonName(m))}</td>${room.cols.map((c) => `<td class="${c.sent === i ? 'sent' : ''}" style="background:${winBg(c.cells[i])}">${Math.round(c.cells[i] * 100)}</td>`).join('')}</tr>`).join('')}</table>`).join('');
    const trM = prefs.trainee && byUid.get(prefs.trainee);
    const trainee = trM
      ? `<div class="pa-note info">练级新人：${esc(taMonName(trM))} Lv.${trM.level}（固定在队里，喂糖优先）<button class="pa-btn" data-tr="${esc(prefs.trainee)}" style="margin-left:6px">取消</button></div>`
      : tp.trainee ? `<div class="pa-note info">建议培养 <b>${esc(taMonName(tp.trainee.m))}</b> Lv.${tp.trainee.m.level}：升到 Lv.${tp.cap} 后换下 ${esc(monLabel(tp.trainee.out))}，升满通关率约 ${tp.trainee.nclear != null ? `${pct(tp.trainee.nclear)}（原版重放）` : pct(tp.trainee.clear)}
          <div class="p-btns"><button class="pa-btn acc" id="pcauto-tm-train">设为新人并带上</button></div></div>` : '';
    const evo = tp.evo.length ? `<h4>道具进化（只提醒，不会替您使用）</h4>${tp.evo.map((e) => `<div class="pa-row"><span>${esc(taMonName(e.m))} Lv.${e.m.level} → ${esc(name(e.to))}</span>
        <b>${esc(e.itemZh)} ×${e.have}${e.delta != null ? ` · 通关率 ${e.delta >= 0 ? '+' : ''}${Math.round(e.delta * 100)}%` : ''}</b></div>`).join('')}` : '';

    body.innerHTML = `${seg}
      <div class="pa-note ${tone}">${esc(tp.label)}：${esc(tp.verdict)}${sameSet ? '（同一批宝可梦，只是上场顺序不同）' : ''}</div>
      ${tp.pending ? `<div class="pa-note warn">队伍栏和现在真正上场的那队不一样（顺序或成员）：游戏只在你进宝可梦中心、换章节、倒下或开活动时才把队伍栏复制到「上路队伍」，所以上面的「现队」算的是<b>此刻在打</b>的那一队。</div>` : ''}
      ${noCur ? '<div class="pa-note warn">现队这一轮没测出来（原版重放没跑完），所以是「—」而不是 0%：点「重新计算」再跑一次。</div>' : ''}
      ${tp.kind === 'wild' ? uiRow('胜率', `现队 ${pct(tp.cur.clear)}${tp.keep ? '' : ` → 推荐 ${pct(tp.best.clear)}`}`)
        : `${uiRow('通关率', `现队 ${pct(tp.cur.clear)}${tp.keep ? '' : ` → 推荐 ${pct(tp.best.clear)}`}`, (tp.keep ? tp.cur : tp.best).clear >= 0.6 ? '#4ade80' : undefined)}
           `}
      <div class="p-btns">
        ${tp.keep ? '' : sameSet ? '<button class="pa-btn pri" id="pcauto-tm-order">按推荐顺序重排</button>' : '<button class="pa-btn pri" id="pcauto-tm-apply">一键换上推荐</button>'}
        <button class="pa-btn" id="pcauto-tm-undo" ${S.teamUndo ? '' : 'disabled'}>撤销上次换队</button>
        <button class="pa-btn" id="pcauto-tm-mark">在 PC 里标出</button>
        <button class="pa-btn" id="pcauto-tm-re" ${busy ? 'disabled' : ''}>重新计算</button>
      </div>
      ${trainee}${fillNote}
      ${S.cfg.allowAutoTeam ? '' : '<div class="pa-note info">自动改队是关着的：这里只给推荐，换不换由您点。想让助手自己换队（培养新人 / 卡关补位），先打开这个。<div class="p-btns"><button class="pa-btn acc" id="pcauto-tm-allow">允许自动改队</button></div></div>'}
      <h4>${tp.keep ? '推荐队伍（现队已是最优）' : sameSet ? '推荐上场顺序（同一批，数字 = 第几个上）' : '推荐队伍（绿框 = 新换上）'}</h4>${teamCol}
      ${sameSet ? '<div class="p-sub">顺序只影响首发对位（倒下后游戏自己按克制挑下一只）。点「按推荐顺序重排」会直接改游戏里的队伍顺序，并同步到上路队伍，立刻生效，不用等宝可梦中心。</div>' : ''}
      <h4>还没获得的推荐</h4>${(tp.missing || []).length ? tp.missing.map((x) => `<div class="pa-row"><span>${esc(name(x.id))} <span class="p-sub">${esc(typesCn(x.id))}</span></span><b class="p-sub" style="font-weight:400">练到 Lv.${tp.cap} 换下 ${esc(monLabel(x.out))}，通关率约 ${pct(x.clear)}（${x.gain >= 0 ? '+' : ''}${Math.round(x.gain * 100)} 分）</b></div>`).join('') + '<div class="p-sub">只看最终形态，按近似模型估算；能不能在本地区抓到请看图鉴。</div>' : '<div class="p-sub">本地区暂时没有补上提升明显的角色（读不到本地区出没数据时也不推荐）。</div>'}
      <details style="margin-top:10px"><summary style="cursor:pointer">更多细节</summary>
      ${whatIf}${uiRow(`全队升到 Lv.${tp.cap}（近似模型）`, pct(tp.atCap.clear))}${engineNote}
      <div class="p-sub">推荐最多改 ${TEAM_MAX_SWAPS} 个位置；要换队得在统计上确实更好（通关率差超过 2 个标准误才算，32 次样本里多赢 1 场不算），所以同一套阵容算多少次都是同一队。现队里按潜力排前几名的主力不会被换下（悬停名字旁的 ⓘ 看潜力）。</div>
      ${roomRows ? `<h4>各间胜率</h4>${roomRows}` : ''}
      ${loadout}
      ${coverageSection(f)}
      ${eliteSection(f)}
      ${matrix ? `<h4>单挑胜率（%）· 黄框 = 游戏自动换人会派出的那只</h4>${matrix}` : ''}
      ${evo}
      ${zoneSection(f)}
      <div class="p-sub" style="margin-top:10px">${nat ? '通关率来自游戏原版战斗重放；单挑表、进化、练级新人仍用近似模型（1 对 1 车轮战，按属性克制自动换人）。' : '模拟按游戏规则：1 对 1 车轮战，新敌人出场时游戏按属性克制自动换人；含命中、暴击、状态招。每间之前在宝可梦中心回满，道中训练师未计入。'}冒险途中换人要到下一个宝可梦中心才生效。</div></details>`;
    bind();
    $$('[data-tr]', body).forEach((b) => { b.onclick = () => { setTrainee(b.dataset.tr); renderPanel(true); }; });
    const ap = $('#pcauto-tm-apply', body);
    if (ap) ap.onclick = async () => {
      const r = await applyTeam(tp.best.uids, `换上推荐队（${tp.label}）`);
      if (!r.ok) log('warn', '换队没完成：' + r.msg);
      renderPanel(true);
    };
    const od = $('#pcauto-tm-order', body);
    if (od) od.onclick = async () => {
      od.disabled = true;
      const r = await applyTeamOrder(tp.best.uids, `按推荐顺序重排（${tp.label}）`);
      if (!r.ok) log('warn', r.msg);
      if (r.ok) teamPlanGet('auto', redraw, true);
      renderPanel(true);
    };
    const trBtn = $('#pcauto-tm-train', body);
    if (trBtn) trBtn.onclick = async () => {
      const t = tp.trainee;
      setTrainee(t.uid);
      const target = tp.useUids.map((u) => (u === t.out ? t.uid : u));
      const r = await applyTeam(target, `带上练级新人 ${taMonName(t.m)}`);
      if (!r.ok) log('warn', '换队没完成：' + r.msg);
      renderPanel(true);
    };
    $('#pcauto-tm-undo', body).onclick = async () => { const r = await undoTeam(); if (!r.ok) log('warn', r.msg); renderPanel(true); };
    const al = $('#pcauto-tm-allow', body);
    if (al) al.onclick = () => { S.cfg.allowAutoTeam = true; writeCfg(S.cfg); log('info', '已允许自动改队（培养新人 / 卡关补位会执行）'); renderPanel(true); };
    $('#pcauto-tm-mark', body).onclick = () => {
      const n = teamHighlight(tp.useUids);
      log('info', n ? `已在格子上标出推荐的 ${n} 只（黄色序号）` : '当前界面没有可标记的格子：先打开游戏的「队伍」页');
    };
    $('#pcauto-tm-re', body).onclick = () => { teamPlanGet('auto', redraw, true); renderPanel(true); };
    const zb = $('#pcauto-tm-zone', body);
    if (zb) zb.onclick = () => { teamPlanGet('zone', redraw, true); renderPanel(true); };
    bindElite(body, f, redraw);
  }

  /** 精英联盟：选阶级 → 整轮重放选队（约 20 秒，点了才算，只推荐不换队） */
  function eliteSection(f) {
    const tiers = eliteTiers(f.region);
    if (!tiers.length) return '';
    const ep = S.elitePick || {};
    const same = ep.region === f.region;
    const tier = same && ep.tier ? ep.tier : tiers[0];
    const sel = `<select id="pcauto-el-tier">${tiers.map((t) => `<option value="${t}" ${t === tier ? 'selected' : ''}>阶级 ${t}</option>`).join('')}</select>`;
    const btn = `<button class="pa-btn" id="pcauto-el-go" ${ep.busy ? 'disabled' : ''}>${ep.busy ? `重放中…（已比较 ${ep.n || 0} 套）` : '整轮重放选队'}</button>`;
    let out = '';
    const r = same && ep.tier === tier ? ep.res : null;
    if (r && r.error) out = `<div class="pa-note warn">${esc(r.error)}</div>`;
    else if (r) {
      const name = (id) => TA_NAME[id - 1] || `#${id}`;
      const row = (res) => res.rooms.map((x, i) => {
        const top = Object.entries(x.lostTo || {}).sort((a, b) => b[1] - a[1])[0];
        return `<tr><td>${esc(r.stages[i].leader)}${r.stages[i].night ? ' 🌙' : ''}${r.stages[i].heal ? ' ✚' : ''}</td><td>${pct(x.reached)}</td>
          <td style="background:${winBg(x.win)}">${x.reached ? pct(x.win) : '—'}</td><td>${top ? esc(name(+top[0])) : '—'}</td></tr>`;
      }).join('');
      out = `<div class="pa-note ${r.best.clear >= 0.6 ? 'ok' : 'warn'}">推荐队整轮通关率 ${pct(r.best.clear)}${r.cur && r.cur !== r.best ? `（现在的精英联盟队 ${pct(r.cur.clear)}）` : ''} · 比较了 ${r.tried} 套 · ${(r.ms / 1000).toFixed(1)} 秒</div>
        <div class="p-sub">${r.team.map((m) => `${esc(taMonName(m))} Lv.${m.level}${m.rank ? ` ◆${m.rank}` : ''}`).join('、')}</div>
        <table style="margin-top:4px"><tr><th>对手（🌙 有夜间阵容 · ✚ 会回血）</th><th>打到</th><th>胜率</th><th>主要威胁</th></tr>${row(r.best)}</table>
        <div class="p-btns"><button class="pa-btn" id="pcauto-el-mark">在 PC 里标出</button></div>
        <div class="p-sub">精英联盟的队伍在游戏的联盟入口里选，这里只给推荐。</div>`;
    }
    return `<h4>精英联盟</h4><div class="pa-row"><span>${sel}</span>${btn}</div>${out}`;
  }
  function bindElite(body, f, redraw) {
    const go = $('#pcauto-el-go', body);
    if (go) go.onclick = async () => {
      const tier = Number($('#pcauto-el-tier', body).value) || 1;
      S.elitePick = { region: f.region, tier, busy: true, n: 0 };
      renderPanel(true);
      const res = await eliteLeaguePick(f.region, tier, (n) => { S.elitePick.n = n; });
      S.elitePick = { region: f.region, tier, busy: false, res };
      redraw();
    };
    const sel = $('#pcauto-el-tier', body);
    if (sel) sel.onchange = () => { if (!(S.elitePick || {}).busy) { S.elitePick = { ...(S.elitePick || {}), region: f.region, tier: Number(sel.value) }; renderPanel(true); } };
    const mk = $('#pcauto-el-mark', body);
    if (mk) mk.onclick = () => {
      const r = S.elitePick && S.elitePick.res;
      const n = r && r.team ? teamHighlight(r.team.map((m) => String(m.uid))) : 0;
      log('info', n ? `已在格子上标出精英联盟推荐的 ${n} 只` : '当前界面没有可标记的格子：先打开游戏的「队伍」页');
    };
  }

  /** 刷级稳定度：现队在当前区域野怪里的胜率（近似模型，点了才算） */
  function zoneSection(f) {
    const zp = (S.teamPlans || {}).zone;
    const busy = teamPlanBusy('zone');
    const fresh = zp && !zp.error && zp.ch === f.ch;
    const btn = `<button class="pa-btn" id="pcauto-tm-zone" ${busy ? 'disabled' : ''}>${busy ? '计算中…' : fresh ? '重新计算' : '点击计算'}</button>`;
    if (!fresh) {
      return `<h4>刷级稳定度</h4><div class="pa-row"><span class="p-sub">现队在这里刷野怪会不会翻车${zp && zp.error ? `（上次：${esc(zp.error)}）` : ''}</span>${btn}</div>`;
    }
    const name = (id) => TA_NAME[id - 1] || `#${id}`;
    const weak = zp.rooms.map((r, i) => ({ r, w: zp.cur.rooms[i].win })).sort((a, b) => a.w - b.w).slice(0, 3).filter((x) => x.w < 0.95);
    const tone = zp.cur.clear >= 0.9 ? 'ok' : zp.cur.clear >= 0.7 ? 'warn' : 'bad';
    return `<h4>刷级稳定度</h4>
      <div class="pa-note ${tone}">现队对这里的野怪平均胜率 ${pct(zp.cur.clear)}${zp.keep ? '' : `；只为刷级换队可到 ${pct(zp.best.clear)}`}</div>
      ${weak.length ? uiRow('最难打', weak.map((x) => `${esc(name(x.r.ids[0][0]))} Lv.${x.r.ids[0][1]} ${pct(x.w)}`).join('、')) : ''}
      <div class="pa-row"><span class="p-sub">近似模型 · ${ago(zp.at)}</span>${btn}</div>`;
  }

  /* ---------- 日程 ---------- */

  function panelSchedule(body) {
    const save = S.save || {};
    const f = facts(save);
    if (!f) { body.innerHTML = '<div class="p-sub">还没读到存档</div>'; return; }
    const modes = modeStatus(save, f);
    const color = { '进行中': '#60a5fa', '可玩': '#4ade80', '临近截止': '#fbbf24', '今日已打': '#6b7488', '今日已派完': '#6b7488', '本期已结束': '#6b7488', '未开始': '#4b5263', '未解锁': '#4b5263' };
    const pen = save.pension || {};
    const eggs = (pen.eggs || []).filter(Boolean);
    const penMons = (pen.mons || []).filter(Boolean).map((p) => p.mon || p);
    const eggGoal = pen.eggGoal || 0;
    const ditto = penMons.some((m) => m.id === DITTO_ID);
    const buffs = Object.values(buffState(save));
    const todo = modes.filter((m) => m.state === '可玩' || m.state === '临近截止');
    const locked = modes.filter((m) => !m.open);
    const modeRow = (m) => `<tr><td>${esc(m.zh)} <span class="p-sub">${m.cycle}</span></td><td style="color:${color[m.state] || '#e8ecf4'};white-space:nowrap">${m.state}</td><td class="p-sub">${esc(m.hint || '')}</td></tr>`;
    const yieldFirst = S.cfg.preset !== 'push';
    body.innerHTML = `
      <h4>每日 / 每周玩法</h4>
      <div class="pa-note ${todo.length ? 'ok' : 'info'}">${todo.length ? `现在可以去打：${todo.map((m) => esc(m.zh)).join('、')}` : '今天能打的都打过了（或正在进行）'}</div>
      <table><tr><th>玩法</th><th>状态</th><th>说明</th></tr>
      ${modes.filter((m) => m.open).map(modeRow).join('')}</table>
      ${locked.length ? `<div class="p-sub" style="margin-top:4px">未解锁：${locked.map((m) => `${esc(m.zh)}（${esc(m.hint || '')}）`).join('、')}</div>` : ''}
      <div class="p-sub" style="margin-top:4px">这些玩法要登录拿服务器数据、结果由服务器校验，助手只提醒不代打。建议顺序：宝可方块首领 → 糖果工厂 → 团体战 → 对战塔（临近周一重置且差里程碑时）→ 主线；地下通道不占队伍，随时派。</div>
      <h4>树果增益</h4>
      ${buffs.length ? buffs.map((b) => uiRow(esc((BERRY_BUFFS[b.key] || {}).label || b.key), `剩 ${b.leftMin} 分钟`)).join('') : '<div class="p-sub">没有生效中的增益</div>'}
      <h4>培育屋</h4>
      ${uiRow('寄放', `${penMons.length} 只${ditto ? '（有百变怪）' : '（没有百变怪，下蛋只能同家族配对）'}`)}
      ${penMons.length ? `<div class="p-sub">${penMons.map((m) => esc(taMonName(m)) + (m.shiny ? '✨' : '')).join('、')}</div>` : ''}
      ${uiRow('下一个蛋', eggGoal ? `进度 ${Math.min(100, Math.round(((pen.egg || 0) / eggGoal) * 100))}%` : '—')}
      ${eggs.map((e) => uiRow(`蛋 · ${esc(taMonName({ id: e.id }))}`, e.hatchAt <= now() ? '可以孵化' : `${fmtDur(e.hatchAt - now())} 后孵化`, e.hatchAt <= now() ? '#4ade80' : undefined)).join('')}
      ${eggSeqSection(save)}
      ${yieldFirst ? chapterYieldSection() : ''}
      ${eventTeamSection()}
      ${yieldFirst ? '' : chapterYieldSection()}`;
    bindEventTeam(body, () => { if (panelTab === 'plan') renderPanel(true); });
    bindChapterYield(body, () => { if (panelTab === 'plan') renderPanel(true); });
  }

  /* ---------- 日志 ---------- */

  const LOG_TONE = { error: '#f87171', game: '#fb923c', warn: '#fbbf24', flow: '#8b93a7', prog: '#ffcb05', team: '#a78bfa', item: '#93c5fd', catch: '#f472b6', info: '#c7d0e0' };
  const logView = { cat: 'all', q: '', limit: 200, open: new Set() };

  function logFiltered() {
    const q = logView.q.trim().toLowerCase();
    return S.events.filter((e) => (logView.cat === 'all' || e.cat === logView.cat
        || (logView.cat === 'error' && e.cat === 'game')) && (!q || e.msg.toLowerCase().includes(q)));
  }

  function logRowHtml(e) {
    const c = LOG_TONE[e.cat] || '#c7d0e0';
    const open = logView.open.has(e.id);
    return `<div class="lg-row" data-lid="${e.id}" style="padding:2px 0;border-bottom:1px solid rgba(255,255,255,.04);${e.detail ? 'cursor:pointer' : ''}">
      <span style="color:#5b6478">${esc(e.t)}</span>
      <span style="color:${c};border:1px solid ${c}55;border-radius:4px;padding:0 3px;font-size:10.5px">${esc(LOG_CAT_NAME[e.cat] || e.cat)}</span>
      <span style="color:${e.cat === 'flow' ? '#9aa4b8' : c}">${esc(e.msg)}</span>${e.n > 1 ? ` <b style="color:#f87171">×${e.n}</b>` : ''}${e.detail ? ' <span class="p-sub">▸详情</span>' : ''}
      ${open && e.detail ? `<pre style="white-space:pre-wrap;margin:3px 0 2px 10px;font-size:10.5px;color:#9aa4b8">${esc(e.detail)}</pre>` : ''}</div>`;
  }

  function panelLog(body, full) {
    const topId = (S.events[0] || {}).id || 0;
    if ((logView.cat === 'error' || logView.cat === 'all') && S.logErrSeenId !== topId) { S.logErrSeenId = topId; S.logDirty = true; }
    if (!full && body.dataset.view === 'log') {
      // 定时刷新只重画列表，不动筛选框和搜索框
      const list = $('#pcauto-lg-list', body);
      const top = S.events[0] ? S.events[0].id : 0;
      if (list && list.dataset.top !== String(top)) logRenderList(body);
      return;
    }
    body.dataset.view = 'log';
    const counts = {};
    for (const e of S.events) counts[e.cat] = (counts[e.cat] || 0) + 1;
    const chip = (k, t, n) => `<button class="pa-btn${logView.cat === k ? ' acc' : ''}" data-lgcat="${k}" style="padding:3px 8px">${t}${n != null ? ` ${n}` : ''}</button>`;
    body.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:4px">
        ${chip('all', '全部', S.events.length)}
        ${chip('error', '报错', (counts.error || 0) + (counts.game || 0))}
        ${LOG_CATS.filter(([k]) => k !== 'error' && k !== 'game').map(([k, t]) => chip(k, t, counts[k] || 0)).join('')}
      </div>
      <div style="display:flex;gap:6px;margin-top:6px">
        <input id="pcauto-lg-q" class="p-input" placeholder="搜索日志内容" value="${esc(logView.q)}">
        <button class="pa-btn" id="pcauto-lg-copy">复制全部</button>
        <button class="pa-btn" id="pcauto-lg-clear">清空</button>
      </div>
      <div class="p-sub" style="margin-top:4px">最多保存最近 ${LOG_MAX} 条，刷新页面后还在。带「▸详情」的点一下展开调用栈。「复制全部」会附上版本和诊断信息，方便贴给开发者。</div>
      <div id="pcauto-lg-list" style="margin-top:6px"></div>`;
    $$('[data-lgcat]', body).forEach((b) => { b.onclick = () => { logView.cat = b.dataset.lgcat; logView.limit = 200; renderPanel(true); }; });
    const q = $('#pcauto-lg-q', body);
    q.oninput = () => { logView.q = q.value; logView.limit = 200; logRenderList(body); };
    $('#pcauto-lg-copy', body).onclick = () => {
      let diag = '';
      try { diag = JSON.stringify(diagInfo(), null, 2); } catch { /* 忽略 */ }
      copyText(`挂机助手 v${VERSION} · ${new Date().toLocaleString('zh-CN', { hour12: false })}\n${diag}\n\n${logText(logFiltered())}`, '日志');
    };
    $('#pcauto-lg-clear', body).onclick = () => { logClear(); renderPanel(true); };
    $('#pcauto-lg-list', body).onclick = (ev) => {
      if (ev.target.closest('[data-lgmore]')) { logView.limit += 200; logRenderList(body); return; }
      const row = ev.target.closest('.lg-row');
      if (!row) return;
      const id = +row.dataset.lid;
      if (logView.open.has(id)) logView.open.delete(id); else logView.open.add(id);
      logRenderList(body);
    };
    logRenderList(body);
  }

  function logRenderList(body) {
    const list = $('#pcauto-lg-list', body);
    if (!list) return;
    const rows = logFiltered();
    list.dataset.top = String(S.events[0] ? S.events[0].id : 0);
    list.innerHTML = (rows.slice(0, logView.limit).map(logRowHtml).join('') || '<div class="p-sub">没有符合条件的日志</div>')
      + (rows.length > logView.limit ? `<button class="pa-btn" data-lgmore="1" style="width:100%;margin-top:6px">再显示 200 条（共 ${rows.length} 条）</button>` : '');
  }

  /* ---------- 战报 ---------- */

  function panelReport(body) {
    body.innerHTML = `
      <div class="p-btns" style="margin-top:0">
        <button class="pa-btn" id="pcauto-p-rs">本次会话战报</button>
        <button class="pa-btn" id="pcauto-p-rd">今日 / 昨日战报</button>
      </div>
      ${battleStatsSection()}`;
    $('#pcauto-p-rs', body).onclick = () => { $('#pcauto-panel')?.remove(); showReport(reportSince(S.bootSnap || tallySnap()), '本次会话战报'); };
    $('#pcauto-p-rd', body).onclick = () => { $('#pcauto-panel')?.remove(); showDaily(); };
  }

  /* ---------- 设置 ---------- */

  function panelSettings(body) {
    const chk = (k, label) => `<label class="p-chk"><input type="checkbox" data-k="${k}" ${S.cfg[k] ? 'checked' : ''}><span>${label}</span></label>`;
    const num = (k, label, min, max, step = 1) => `<label class="p-num"><span>${label}</span>
        <input type="number" data-k="${k}" value="${S.cfg[k]}" min="${min}" max="${max}" step="${step}"></label>`;
    const grp = (title, inner, open = false) => `<details ${open ? 'open' : ''}><summary>${title}</summary>${inner}</details>`;
    body.innerHTML = `
      <h4>挂机模式</h4>
      <div id="pcauto-set-presets">${presetCardsHtml()}</div>
      <h4>详细设置</h4>
      ${grp('主线策略', `
        ${chk('progress', '主线推进：自动进最新章节，关掉会把人拉回旧章节的循环（您手动换章或改循环后 2 小时不动）')}
        ${chk('counterSwap', '卡关补位：全队到上限后仍连败，按模拟补 1～2 个克制位（提升 ≥ 10% 才换，核心不动，过关后换回，最多试 3 次）')}
        ${num('stuckDeaths', '到上限后再输几次算卡住', 2, 20)}
        ${chk('grindMode', '道馆 / 四天王失败后自动继续')}`)}
      ${grp('经验糖与金钱', `
        ${chk('autoFeed', '定时精确喂经验糖（只喂不会超出上限的那颗）')}
        ${num('autoFeedMin', '喂糖间隔（分钟）', 5, 240, 5)}
        ${chk('autoShop', '按「离上限还差多少经验」自动买经验糖')}
        ${num('shopFloor', '买完至少留多少 ₽', 0, 100000000, 1000)}
        ${num('shopBudget', '每小时最多花多少 ₽', 0, 100000000, 1000)}
        ${num('shopUnitMax', '单笔超过多少 ₽ 不自动买', 1000, 100000000, 1000)}`)}
      ${grp('队伍', `
        <div class="p-sub" style="padding:2px 0 4px">平时不按模拟整队重排。核心队员（锁定、练级新人、现队里「潜力」前 4 名）永远不会被自动换下。潜力 = 单只练满（会进化的先进化）后打本地区联盟的模拟得分，所以前期等级高但不强的不会一直占着主力。</div>
        ${chk('allowAutoTeam', '允许自动改队（总开关，默认关）：关着时下面两种换队都不执行，只在配队页给推荐，换不换由您点')}
        ${chk('autoTrainee', '培养新人：PC 里有练满后明显比队里最弱的非核心队员强的，自动换上来当练级新人（喂糖优先，一次一只，练到上限后转为主力）')}
        ${chk('autoTeamProtect', '异色 / 传说级（种族值 ≥ 580）也算核心，不会被自动换下')}
        ${chk('battleCounter', '战斗中自动换克制：场上这只明显打不过当前对手时，点替补的头像换上更合适的（实验）')}
        ${chk('raidOptimize', '团体战 / 活动选队面板打开时，替您点一次游戏自带的「优化」（每个首领每天一次，不点加入）')}
        ${chk('autoSwitch', '残血自动换人（会覆盖手动操作）')}
        ${num('switchAtHp', '血量低于多少 % 换人', 5, 90, 5)}
        ${chk('powerGuard', '战力 / 胜率告警')}
        ${chk('showGrades', '队伍 / PC 显示评分角标')}`)}
      ${grp('培育屋与树果', `
        ${chk('autoHatch', '蛋孵好了马上孵化')}
        ${chk('autoDeposit', '空位自动寄放（百变怪优先；队伍、预设队、异色、传说级除外）')}
        ${chk('autoBerry', '自动吃树果维持增益')}
        ${num('berryLeadMin', '剩余不足多少分钟补一颗', 5, 180, 5)}
        ${num('berryReserve', '每种保留几颗不吃', 0, 99)}
        <div id="pcauto-berry-fam" style="display:flex;flex-wrap:wrap;gap:10px;padding:4px 0"></div>
        ${chk('berrySmart', '按局势判断：全队到上限不吃经验果、游戏没开自动捕获不吃捕获果；推关 / 练级时本区野怪有队员的同家族也吃捕获果（抓到重复的会化成队员经验）')}
        <div class="p-sub">每种树果各占一个增益位，不同种可以同时生效；同一种最多叠 8 小时</div>`)}
      ${grp('弹窗、进化与存档', `
        ${chk('autoDex', '自动关闭捕获图鉴卡')}
        ${chk('autoModal', '自动确认提示类弹窗')}
        ${chk('autoGift', '自动选择礼物 / 单选')}
        ${chk('autoEvo', '自动进化')}
        ${num('evoEverySec', '进化检查间隔（秒）', 5, 600, 5)}
        ${chk('autoSave', '定期保存存档')}
        ${num('saveEveryMin', '保存间隔（分钟）', 1, 120)}
        ${chk('autoEvent', '活动选好队伍后自动出发（实验）')}
        ${chk('casinoAuto', '游戏城：进入后自动挂老虎机（消耗金钱）')}
        ${num('casinoFloor', '金钱低于多少 ₽ 停手', 0, 100000000, 1000)}`)}
      ${grp('挂机连续性', `
        <label class="p-num"><span>战斗速度</span><select data-k="speed">
          <option value="1" ${S.cfg.speed == 1 ? 'selected' : ''}>×1 原速</option>
          <option value="2" ${S.cfg.speed == 2 ? 'selected' : ''}>×2</option>
          <option value="4" ${S.cfg.speed == 4 ? 'selected' : ''}>最快（推荐）</option></select></label>
        ${chk('keepAlive', '后台保活（实验：切走标签页仍继续挂机）')}
        ${chk('wakeLock', '保持屏幕常亮')}
        ${chk('stallReload', '长时间停滞自动刷新')}
        ${num('stallSec', '判定停滞（秒）', 15, 1800, 5)}
        ${chk('healthReload', '健康刷新：连续运行很久或内存暴涨时，挑空档存档并刷新')}
        ${num('healthHours', '连续运行多少小时刷新一次', 1, 48)}
        ${chk('phaseNotify', '昼夜时段切换提醒')}
        ${chk('nightGuard', '夜间长时间零捕获告警')}`)}
      ${grp('提醒', `
        ${chk('notify', '桌面通知（闪光、卡关、需要您点一下）')}
        ${chk('sound', '提示音')}
        ${chk('awayReport', '回到电脑前时弹出离开期间战报')}
        ${chk('bsWinOnStart', '启动时打开实战统计悬浮窗（HUD 上的 📊 随时开关）')}
        ${num('awayMin', '离开超过多少分钟才弹', 1, 1440)}`)}
      ${grp('存档备份', `
        ${HAS_STORE ? '' : '<div class="pa-note bad">扩展存储没连上，备份不可用</div>'}
        ${chk('backup', '定期自动备份存档（存在扩展存储里）')}
        ${num('backupEveryMin', '备份间隔（分钟）', 5, 720, 5)}
        ${num('backupKeep', '自动备份保留几份', 1, 30)}
        <div class="p-btns"><button class="pa-btn" id="pcauto-bak-now">立即备份</button>
          <button class="pa-btn" id="pcauto-bak-export">导出当前存档</button>
          <button class="pa-btn" id="pcauto-bak-import">从文件恢复</button></div>
        <div id="pcauto-bak-list" style="font-size:11.5px;margin-top:6px"></div>`)}
      <div class="p-btns" style="margin-top:14px">
        <button class="pa-btn" id="pcauto-diag-open">自检与诊断</button>
        <button class="pa-btn" id="pcauto-diag-copy">复制诊断信息</button>
        <button class="pa-btn" id="pcauto-reset">恢复默认设置</button>
      </div>
      <div class="p-sub" style="margin-top:8px">请让游戏标签页保持在前台：后台标签会被浏览器挂起，游戏停摆，离线也永远不会打道馆。</div>`;

    const famBox = $('#pcauto-berry-fam', body);
    const fams = [['shiny', '闪光 🌟'], ['dex', '图鉴 📖'], ['rare', '稀有 ✨'], ['capture', '捕获 🎯'], ['xp', '经验 ⭐'], ['money', '金钱 💰'], ['roam', '游走传说 🧭']];
    famBox.innerHTML = fams.map(([k, label]) =>
        `<label class="p-chk" style="padding:0"><input type="checkbox" data-fam="${k}" ${S.cfg.berryFamilies?.[k] ? 'checked' : ''}>${label}</label>`).join('');
    $$('input[data-fam]', famBox).forEach((el) => {
      el.onchange = () => {
        S.cfg.berryFamilies = { ...(S.cfg.berryFamilies || {}), [el.dataset.fam]: el.checked };
        writeCfg(S.cfg);
      };
    });

    const refreshPreset = () => {
      const host = $('#pcauto-set-presets', body);
      if (host) { host.innerHTML = presetCardsHtml(); bindPresetCards(host, () => renderPanel(true)); }
      renderHud();
    };
    $$('input[type=checkbox][data-k]', body).forEach((el) => {
      el.onchange = () => {
        S.cfg[el.dataset.k] = el.checked;
        writeCfg(S.cfg);
        if (el.dataset.k === 'keepAlive') setKeepAlive(el.checked);
        if (el.dataset.k === 'showGrades' && el.checked) paintBadges();
        if (el.dataset.k === 'notify' && el.checked && Notification.permission === 'default') Notification.requestPermission?.();
        refreshPreset();
      };
    });
    $$('input[type=number][data-k]', body).forEach((el) => {
      el.onchange = () => {
        const k = el.dataset.k;
        const min = el.min !== '' ? +el.min : 0;
        const max = el.max !== '' ? +el.max : 1e9;
        const val = Number(el.value);
        S.cfg[k] = clamp(Number.isFinite(val) ? val : min, min, max);
        el.value = S.cfg[k];
        writeCfg(S.cfg);
        refreshPreset();
      };
    });
    $$('select[data-k]', body).forEach((el) => {
      el.onchange = () => { S.cfg[el.dataset.k] = +el.value; writeCfg(S.cfg); };
    });
    bindPresetCards(body, () => renderPanel(true));

    const bakBox = $('#pcauto-bak-list', body);
    const kindName = { auto: '自动', manual: '手动', pre: '恢复前' };
    const renderBakList = () => {
      const list = bakList();
      if (!list.length) { bakBox.innerHTML = '<div class="p-sub">还没有备份</div>'; return; }
      bakBox.innerHTML = list.map((b) => {
        const s = b.sum || {};
        return `<div style="display:flex;align-items:center;gap:6px;padding:3px 0;border-bottom:1px solid rgba(255,255,255,.05)">
          <span style="flex:1;color:#c7d0e0">${esc(new Date(b.at).toLocaleString('zh-CN', { hour12: false }))}
            <span class="p-sub">· ${esc(kindName[b.kind] || b.kind)} · 第${esc(s.chapter ?? '?')}章 图鉴${esc(s.dex ?? '?')}</span></span>
          <button class="pa-btn" data-bak-restore="${esc(b.id)}">恢复</button>
          <button class="pa-btn" data-bak-dl="${esc(b.id)}">下载</button></div>`;
      }).join('');
      $$('[data-bak-restore]', bakBox).forEach((el) => {
        el.onclick = () => {
          const b = bakList().find((x) => x.id === el.dataset.bakRestore);
          const raw = b && storeGet(BAK_PREFIX + b.id, null);
          if (!raw) { log('warn', '这份备份的数据丢失了'); return; }
          restoreRaw(raw, new Date(b.at).toLocaleString('zh-CN', { hour12: false }) + ' 的备份');
        };
      });
      $$('[data-bak-dl]', bakBox).forEach((el) => {
        el.onclick = () => {
          const b = bakList().find((x) => x.id === el.dataset.bakDl);
          const raw = b && storeGet(BAK_PREFIX + b.id, null);
          if (raw) downloadText(`pokecatch-backup-${stamp(b.at)}.json`, raw);
        };
      });
    };
    renderBakList();
    $('#pcauto-bak-now', body).onclick = () => {
      const r = backupNow('manual');
      log(r.ok ? 'info' : 'warn', (r.ok ? '' : '备份失败：') + r.msg);
      renderBakList();
    };
    $('#pcauto-bak-export', body).onclick = () => {
      const raw = readSaveRaw();
      if (!raw) { log('warn', '读不到存档，无法导出'); return; }
      downloadText(`pokecatch-save-${stamp(now())}.json`, raw);
    };
    $('#pcauto-bak-import', body).onclick = importSaveFile;
    $('#pcauto-diag-open', body).onclick = openDiag;
    $('#pcauto-diag-copy', body).onclick = dumpDiag;
    $('#pcauto-reset', body).onclick = () => {
      S.cfg = defaultCfg();
      writeCfg(S.cfg);
      log('info', '已恢复默认设置');
      renderPanel(true);
      renderHud();
    };
  }

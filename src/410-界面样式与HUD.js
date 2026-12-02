  /* ====================== 界面：样式 + 精简 HUD ====================== */

  const UI_CSS = `
  /* ---- 设计令牌：一个强调色（精灵球金）+ 一档中性灰阶，避免面板里颜色打架 ---- */
  #pcauto-hud,#pcauto-panel,#pcauto-preset-box{
    --pc-bg:#0b0e14; --pc-s1:#121722; --pc-s2:#171e2c; --pc-s3:#1d2536;
    --pc-line:rgba(255,255,255,.07); --pc-line2:rgba(255,255,255,.12);
    --pc-t1:#eef2fa; --pc-t2:#aab4c8; --pc-t3:#7f8a9f;
    --pc-acc:#ffcb05; --pc-acc-d:rgba(255,203,5,.14); --pc-ok:#3ddc84; --pc-warn:#f5a623; --pc-bad:#ff5d5d;
    --pc-r:14px;
    font:13px/1.55 system-ui,-apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;
    color:var(--pc-t1); -webkit-font-smoothing:antialiased;
  }
  #pcauto-hud *,#pcauto-panel *{box-sizing:border-box}

  /* ============ HUD ============ */
  #pcauto-hud{position:fixed;z-index:2147483000;top:64px;right:14px;width:250px;background:rgba(11,14,20,.9);
    border:1px solid var(--pc-line2);border-radius:var(--pc-r);box-shadow:0 16px 40px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.05);
    backdrop-filter:blur(14px) saturate(1.2);overflow:hidden;user-select:none}
  #pcauto-hud .h-head{display:flex;align-items:center;gap:7px;padding:9px 10px;cursor:move;
    background:linear-gradient(180deg,rgba(255,203,5,.10),rgba(255,203,5,0));border-bottom:1px solid var(--pc-line)}
  #pcauto-hud .h-dot{width:7px;height:7px;border-radius:50%;flex:none;transition:background .3s}
  #pcauto-hud .h-ib{all:unset;cursor:pointer;width:22px;height:22px;display:flex;align-items:center;justify-content:center;
    border-radius:7px;color:var(--pc-t2);font-size:12px;transition:background .15s,color .15s}
  #pcauto-hud .h-ib:hover{background:rgba(255,255,255,.08);color:var(--pc-t1)}
  #pcauto-hud .h-body{padding:9px 11px 11px}
  #pcauto-hud .h-err{all:unset;cursor:pointer;padding:0 7px;height:20px;display:inline-flex;align-items:center;
    border-radius:6px;background:rgba(255,93,93,.9);color:#fff;font-size:10.5px;font-weight:600}
  #pcauto-hud #pcauto-stats{display:flex;flex-direction:column;gap:2px}

  .pa-row{display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding:2px 0}
  .pa-row>span:first-child{color:var(--pc-t3);font-size:11.5px}
  .pa-row>b{font-weight:600;text-align:right;font-variant-numeric:tabular-nums}
  .pa-note{margin:6px 0;padding:7px 9px;border-radius:9px;font-size:11.5px;line-height:1.5;border:1px solid transparent}
  .pa-note.ok{background:rgba(61,220,132,.09);color:#a6f0c6;border-color:rgba(61,220,132,.16)}
  .pa-note.info{background:rgba(90,140,255,.10);color:#c3d6ff;border-color:rgba(90,140,255,.18)}
  .pa-note.warn{background:rgba(245,166,35,.10);color:#ffd48a;border-color:rgba(245,166,35,.20)}
  .pa-note.bad{background:rgba(255,93,93,.10);color:#ffb3b3;border-color:rgba(255,93,93,.22)}
  .pa-logs{max-height:56px;overflow:hidden;color:var(--pc-t3);font-size:11px;line-height:1.6;margin-top:7px;
    border-top:1px solid var(--pc-line);padding-top:6px}
  .pa-btn{padding:6px 10px;border-radius:9px;border:1px solid var(--pc-line2);background:rgba(255,255,255,.03);
    color:#cfd8e8;cursor:pointer;font:inherit;font-size:11.5px;transition:background .15s,border-color .15s,transform .1s}
  .pa-btn:hover{background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.2)}
  .pa-btn:active{transform:translateY(1px)}
  .pa-btn:disabled{opacity:.4;cursor:not-allowed}
  .pa-btn.pri{border:0;background:linear-gradient(180deg,#ffd633,#f2b800);color:#1a1400;font-weight:700;
    box-shadow:0 2px 10px rgba(255,203,5,.22)}
  .pa-btn.pri:hover{background:linear-gradient(180deg,#ffe066,#ffc400)}
  .pa-btn.acc{border-color:rgba(255,203,5,.4);background:var(--pc-acc-d);color:var(--pc-acc)}
  .pa-chip{display:inline-flex;align-items:center;gap:3px;font-size:10.5px;padding:2px 7px;border-radius:999px;
    background:rgba(255,255,255,.06);color:#c6d0e2;margin:2px 3px 0 0}

  /* ============ 面板外壳 ============ */
  #pcauto-panel{position:fixed;top:0;right:0;bottom:0;width:min(600px,100vw);z-index:2147483001;display:flex;
    background:rgba(0,0,0,.28);backdrop-filter:blur(2px)}
  #pcauto-panel .p-box{flex:1;display:flex;flex-direction:column;background:var(--pc-bg);
    border-left:1px solid var(--pc-line2);box-shadow:-24px 0 60px rgba(0,0,0,.55);overflow:hidden}
  #pcauto-panel .p-top{display:flex;align-items:center;gap:10px;padding:14px 18px 10px}
  #pcauto-panel .p-top .p-title{display:flex;align-items:baseline;gap:8px}
  #pcauto-panel .p-top b{font-size:16px;letter-spacing:.3px}
  #pcauto-panel .p-ver{font-size:10.5px;color:var(--pc-t3);border:1px solid var(--pc-line2);border-radius:999px;padding:1px 7px}
  #pcauto-panel .p-x{all:unset;cursor:pointer;width:28px;height:28px;display:flex;align-items:center;justify-content:center;
    border-radius:9px;color:var(--pc-t2);font-size:13px}
  #pcauto-panel .p-x:hover{background:rgba(255,255,255,.08);color:#fff}
  #pcauto-panel .p-tabs{display:flex;gap:4px;padding:0 14px 10px;border-bottom:1px solid var(--pc-line);overflow-x:auto;scrollbar-width:none}
  #pcauto-panel .p-tabs::-webkit-scrollbar{display:none}
  #pcauto-panel .p-tab{all:unset;cursor:pointer;padding:6px 13px;border-radius:999px;color:var(--pc-t2);font-size:12.5px;
    white-space:nowrap;transition:background .15s,color .15s}
  #pcauto-panel .p-tab:hover{background:rgba(255,255,255,.06);color:var(--pc-t1)}
  #pcauto-panel .p-tab.on{background:var(--pc-acc);color:#1a1400;font-weight:700}
  #pcauto-panel .p-body{flex:1;overflow:auto;padding:16px 18px 28px;font-size:13px;overscroll-behavior:contain}
  #pcauto-panel .p-body::-webkit-scrollbar{width:9px}
  #pcauto-panel .p-body::-webkit-scrollbar-thumb{background:rgba(255,255,255,.12);border-radius:9px;border:3px solid transparent;background-clip:content-box}

  /* ============ 分段 / 卡片 ============ */
  #pcauto-panel h4{margin:20px 0 8px;font-size:11px;color:var(--pc-t3);font-weight:600;letter-spacing:1px;
    display:flex;align-items:center;gap:7px}
  #pcauto-panel h4::before{content:"";width:3px;height:11px;border-radius:2px;background:var(--pc-acc);flex:none}
  #pcauto-panel h4:first-child{margin-top:2px}
  #pcauto-panel .p-card{background:var(--pc-s1);border:1px solid var(--pc-line);border-radius:var(--pc-r);padding:12px 14px;margin-top:8px}
  #pcauto-panel .p-card>h4:first-child{margin-top:0}
  #pcauto-panel .p-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}
  #pcauto-panel .p-stat{background:var(--pc-s1);border:1px solid var(--pc-line);border-radius:12px;padding:10px 12px;min-width:0}
  #pcauto-panel .p-stat span{display:block;font-size:10.5px;color:var(--pc-t3);letter-spacing:.4px}
  #pcauto-panel .p-stat b{display:block;font-size:16px;font-weight:650;margin-top:3px;font-variant-numeric:tabular-nums;
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  #pcauto-panel .tm-mon{transition:border-color .15s,background .15s}
  #pcauto-panel .tm-mon:hover{border-color:var(--pc-line2)}
  #pcauto-panel .p-stat small{display:block;font-size:10.5px;color:var(--pc-t3);margin-top:2px}
  #pcauto-panel .p-hero{position:relative;background:
      radial-gradient(120% 140% at 0% 0%,rgba(255,203,5,.13),rgba(255,203,5,0) 55%),var(--pc-s1);
    border:1px solid var(--pc-line);border-radius:var(--pc-r);padding:14px 16px;overflow:hidden}
  #pcauto-panel .p-hero .p-hero-k{font-size:10.5px;color:var(--pc-t3);letter-spacing:1px}
  #pcauto-panel .p-hero .p-hero-v{font-size:20px;font-weight:700;letter-spacing:.4px;margin-top:2px}
  #pcauto-panel .p-hero .p-hero-s{font-size:11.5px;color:var(--pc-t2);margin-top:3px}
  #pcauto-panel .p-hero .pa-note{margin:10px 0 0}

  /* ============ 表格 ============ */
  #pcauto-panel table{width:100%;border-collapse:separate;border-spacing:0;font-size:12px;margin-top:6px}
  #pcauto-panel td,#pcauto-panel th{padding:6px 7px;border-bottom:1px solid var(--pc-line);text-align:left}
  #pcauto-panel tr:last-child td{border-bottom:0}
  #pcauto-panel th{color:var(--pc-t3);font-weight:500;font-size:10.5px;letter-spacing:.4px;background:var(--pc-s1)}
  #pcauto-panel th:first-child{border-top-left-radius:8px}
  #pcauto-panel th:last-child{border-top-right-radius:8px}
  #pcauto-panel tbody tr:hover td,#pcauto-panel tr:hover td{background:rgba(255,255,255,.025)}
  #pcauto-panel .p-btns{display:flex;flex-wrap:wrap;gap:7px;margin-top:10px}

  /* ============ 表单 ============ */
  #pcauto-panel label.p-chk{display:flex;align-items:flex-start;gap:9px;padding:6px 0;cursor:pointer;line-height:1.45}
  #pcauto-panel label.p-chk:hover{color:#fff}
  #pcauto-panel label.p-num{display:flex;align-items:center;gap:8px;padding:6px 0;justify-content:space-between}
  #pcauto-panel input[type=number],#pcauto-panel select{width:104px;background:var(--pc-s2)!important;color:var(--pc-t1)!important;
    border:1px solid var(--pc-line2);border-radius:8px;padding:4px 8px;font:inherit;font-size:12px;outline:none}
  #pcauto-panel input[type=number]:focus,#pcauto-panel select:focus{border-color:rgba(255,203,5,.55);box-shadow:0 0 0 3px rgba(255,203,5,.12)}
  #pcauto-panel input[type=checkbox]{accent-color:var(--pc-acc);width:15px;height:15px;flex:none;margin-top:1px}
  #pcauto-panel textarea{background:var(--pc-s2);color:var(--pc-t1);border:1px solid var(--pc-line2);border-radius:9px;padding:8px;font:inherit}
  #pcauto-panel details{background:var(--pc-s1);border:1px solid var(--pc-line);border-radius:12px;padding:2px 14px;margin-top:10px}
  #pcauto-panel summary{cursor:pointer;padding:9px 0;color:var(--pc-t2);font-size:12px;list-style:none;display:flex;align-items:center;gap:7px}
  #pcauto-panel summary::-webkit-details-marker{display:none}
  #pcauto-panel summary::before{content:"▸";color:var(--pc-t3);transition:transform .15s}
  #pcauto-panel details[open]>summary::before{transform:rotate(90deg)}
  #pcauto-panel .p-sub,#pcauto-preset-box .p-sub{color:var(--pc-t3);font-size:11.5px;line-height:1.6}
  #pcauto-panel .p-input{flex:1;min-width:0;background:var(--pc-s2);border:1px solid var(--pc-line2);border-radius:9px;
    color:var(--pc-t1);padding:6px 10px;font:inherit;font-size:12.5px;outline:none}
  #pcauto-panel .p-input:focus{border-color:rgba(255,203,5,.5);box-shadow:0 0 0 3px rgba(255,203,5,.1)}
  #pcauto-panel .p-input::placeholder{color:var(--pc-t3)}
  #pcauto-panel .p-sep{height:1px;background:var(--pc-line);margin:14px 0}
  #pcauto-panel .p-preset,#pcauto-preset-box .p-preset{display:block;width:100%;text-align:left;margin-top:8px;padding:11px 13px;border-radius:12px;
    cursor:pointer;border:1px solid var(--pc-line);background:var(--pc-s1);color:var(--pc-t1);font:inherit;
    transition:border-color .15s,background .15s}
  #pcauto-panel .p-preset:hover,#pcauto-preset-box .p-preset:hover{border-color:var(--pc-line2);background:var(--pc-s2)}
  #pcauto-panel .p-preset.on,#pcauto-preset-box .p-preset.on{border-color:rgba(255,203,5,.5);background:var(--pc-acc-d)}
  #pcauto-panel .p-preset b,#pcauto-preset-box .p-preset b{font-size:13px;font-weight:650}
  #pcauto-panel .p-preset.on b,#pcauto-preset-box .p-preset.on b{color:var(--pc-acc)}
  #pcauto-panel .p-preset div,#pcauto-preset-box .p-preset div{font-size:11.5px;color:var(--pc-t3);margin-top:3px;line-height:1.5}
  #pcauto-panel .p-preset.on div,#pcauto-preset-box .p-preset.on div{color:#c9bd97}

  /* 挂机模式选择（独立弹层，不在面板里，所以单独给一份壳） */
  #pcauto-preset-box{position:fixed;inset:0;z-index:2147483002;background:rgba(4,6,10,.64);backdrop-filter:blur(3px);
    display:flex;align-items:center;justify-content:center;padding:16px}
  #pcauto-preset-box .p-modal{width:min(390px,100%);background:var(--pc-bg);border:1px solid var(--pc-line2);
    border-radius:16px;padding:16px 18px;box-shadow:0 24px 70px rgba(0,0,0,.62)}
  #pcauto-preset-box .p-modal>b{display:block;font-size:15px;margin-bottom:2px}
  #pcauto-preset-box .p-x2{width:100%;margin-top:12px;padding:9px;border-radius:10px;border:1px solid var(--pc-line2);
    background:transparent;color:var(--pc-t2);cursor:pointer;font:inherit;transition:background .15s,color .15s}
  #pcauto-preset-box .p-x2:hover{background:rgba(255,255,255,.06);color:var(--pc-t1)}

  /* ============ 配队 ============ */
  #pcauto-panel .tm-cols{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  #pcauto-panel .tm-mon{display:flex;align-items:center;gap:9px;padding:7px;border-radius:11px;border:1px solid var(--pc-line);
    background:var(--pc-s1);margin-bottom:6px}
  #pcauto-panel .tm-mon.new{border-color:rgba(61,220,132,.4);background:rgba(61,220,132,.07)}
  #pcauto-panel .tm-mon.out{opacity:.5}
  #pcauto-panel .tm-mon img{width:34px;height:34px;image-rendering:pixelated;flex:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))}
  #pcauto-panel .tm-mon .nm{flex:1;min-width:0;line-height:1.35}
  #pcauto-panel .tm-ic{all:unset;cursor:pointer;font-size:12px;padding:2px 5px;border-radius:6px;opacity:.35}
  #pcauto-panel .tm-ic.on{opacity:1;background:var(--pc-acc-d)}
  #pcauto-panel .tm-seg{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
  #pcauto-panel .tm-mx{table-layout:fixed}
  #pcauto-panel .tm-mx td,#pcauto-panel .tm-mx th{padding:3px 1px;text-align:center;font-size:10.5px}
  #pcauto-panel .tm-mx td:first-child,#pcauto-panel .tm-mx th:first-child{text-align:left;width:80px;white-space:nowrap;
    overflow:hidden;text-overflow:ellipsis}
  #pcauto-panel .tm-mx td.sent{box-shadow:inset 0 0 0 2px var(--pc-acc);border-radius:6px;font-weight:700}
  #pcauto-panel .tm-mx img{width:24px;height:24px;image-rendering:pixelated}

  @media (max-width:560px){
    #pcauto-panel{width:100vw}
    #pcauto-panel .p-body{padding:14px 12px 26px}
    #pcauto-panel .p-grid{grid-template-columns:1fr 1fr}
    #pcauto-hud{width:calc(100vw - 24px);max-width:270px}
  }
  `;
  function ensureCss() {
    if ($('#pcauto-style')) return;
    const st = document.createElement('style');
    st.id = 'pcauto-style';
    st.textContent = UI_CSS;
    document.documentElement.appendChild(st);
  }

  let hud, hudBody, hudStats, hudLogs, hudPauseBtn, hudDot, hudTitle;

  /** 把保存的坐标夹回当前视口内 */
  function applyHudPos() {
    if (!hud || S.cfg.hudX == null) return;
    const x = clamp(S.cfg.hudX, 0, Math.max(0, innerWidth - 140));
    const y = clamp(S.cfg.hudY == null ? 64 : S.cfg.hudY, 0, Math.max(0, innerHeight - 60));
    hud.style.left = x + 'px';
    hud.style.top = y + 'px';
    hud.style.right = 'auto';
  }

  /** HUD 刷新节流：日志和采样都会触发 */
  let hudTimer = 0, hudRenderAt = 0;
  function scheduleHud() {
    if (!hud || hudTimer) return;
    const ms = Math.max(0, 900 - (now() - hudRenderAt));
    hudTimer = setTimeout(() => {
      hudTimer = 0;
      hudRenderAt = now();
      try { renderHud(); } catch (e) { logError('HUD 刷新', e); }
      try { if ($('#pcauto-panel')) renderPanel(false); } catch (e) { logError('面板刷新', e); }
    }, ms);
  }

  function buildHud() {
    ensureCss();
    hud = document.createElement('div');
    hud.id = 'pcauto-hud';
    hud.innerHTML = `
      <div class="h-head" id="pcauto-head">
        <span class="h-dot" id="pcauto-dot"></span>
        <b id="pcauto-title" style="font-size:12.5px;letter-spacing:.3px">挂机助手</b>
        <span style="flex:1"></span>
        <button class="h-err" id="pcauto-errbtn" title="有新的报错，点开日志查看" style="display:none"></button>
        <button class="h-ib" id="pcauto-bsbtn" title="实战统计悬浮窗">📊</button>
        <button class="h-ib" id="pcauto-toggle" title="折叠 / 展开">–</button>
        <button class="h-ib" id="pcauto-gear" title="打开主面板">☰</button>
      </div>
      <div class="h-body" id="pcauto-body">
        <div id="pcauto-stats"></div>
        <div class="pa-logs" id="pcauto-logs"></div>
        <div style="display:flex;gap:6px;margin-top:8px">
          <button class="pa-btn pri" id="pcauto-oneclick" style="flex:2">一键挂机</button>
          <button class="pa-btn" id="pcauto-pause" style="flex:1">暂停</button>
        </div>
      </div>`;
    document.documentElement.appendChild(hud);

    hudBody = hud.querySelector('#pcauto-body');
    hudStats = hud.querySelector('#pcauto-stats');
    hudLogs = hud.querySelector('#pcauto-logs');
    hudPauseBtn = hud.querySelector('#pcauto-pause');
    hudDot = hud.querySelector('#pcauto-dot');
    hudTitle = hud.querySelector('#pcauto-title');

    applyHudPos();
    if (S.cfg.hudCollapsed) hudBody.style.display = 'none';

    hud.querySelector('#pcauto-toggle').onclick = () => {
      S.cfg.hudCollapsed = !S.cfg.hudCollapsed;
      hudBody.style.display = S.cfg.hudCollapsed ? 'none' : 'block';
      writeCfg(S.cfg);
    };
    hud.querySelector('#pcauto-gear').onclick = () => openPanel();
    hud.querySelector('#pcauto-bsbtn').onclick = () => bswToggle();
    hud.querySelector('#pcauto-errbtn').onclick = () => { logView.cat = 'error'; logView.limit = 200; openPanel('log'); renderHud(); };
    hudPauseBtn.onclick = () => { S.pausedByUser = !S.pausedByUser; renderHud(); };
    hud.querySelector('#pcauto-oneclick').onclick = openPresetPicker;

    const head = hud.querySelector('#pcauto-head');
    let drag = null;
    head.addEventListener('pointerdown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      const r = hud.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
      head.setPointerCapture?.(e.pointerId);
    });
    head.addEventListener('pointermove', (e) => {
      if (!drag) return;
      hud.style.left = clamp(e.clientX - drag.dx, 0, innerWidth - 140) + 'px';
      hud.style.top = clamp(e.clientY - drag.dy, 0, innerHeight - 60) + 'px';
      hud.style.right = 'auto';
    });
    // pointercancel 也要收尾，否则 drag 卡在非 null，之后鼠标一碰标题栏面板就跟着跑
    const endDrag = () => {
      if (!drag) return;
      drag = null;
      const r = hud.getBoundingClientRect();
      S.cfg.hudX = Math.round(r.left);
      S.cfg.hudY = Math.round(r.top);
      writeCfg(S.cfg);
    };
    head.addEventListener('pointerup', endDrag);
    head.addEventListener('pointercancel', endDrag);
    addEventListener('resize', applyHudPos);
  }

  const uiRow = (k, v, color) => `<div class="pa-row"><span>${k}</span><b${color ? ` style="color:${color}"` : ''}>${v}</b></div>`;
  /** 主线结论的提示级别 */
  function planTone(p) {
    if (!p) return 'info';
    return { stuck: 'bad', travel: 'warn', counter: 'warn', clearLoops: 'warn', hold: 'info', off: 'info', go: 'ok', farm: 'ok' }[p.key] || 'info';
  }

  /** 顶部的警示：后台停摆、卡弹窗、战力告警，HUD 和面板共用 */
  function alertsHtml() {
    const out = [];
    if (isRealHidden()) {
      const m = S.hiddenSince ? Math.round((now() - S.hiddenSince) / 60000) : 0;
      out.push(S.keepAliveOn
        ? `<div class="pa-note warn">标签页在后台（保活中）。看下方「实际倍率」确认游戏仍在跑</div>`
        : `<div class="pa-note bad">标签页在后台${m ? ` ${m} 分钟` : ''}，游戏已停摆；回到窗口才按离线规则结算</div>`);
    }
    if (S.unknownModal) out.push(`<div class="pa-note warn">需要您点一下：${esc(S.unknownModal.slice(0, 60))}</div>`);
    if (S.powerWarn) out.push(`<div class="pa-note warn">⚔ ${esc(S.powerWarn)}</div>`);
    const tp = (S.teamPlans || {}).auto;
    if (tp && !tp.error && !tp.keep && tp.best && tp.best.clear >= tp.cur.clear + 0.1) {
      out.push(`<div class="pa-note info">配队：推荐队对${esc(tp.label)}通关率 ${Math.round(tp.best.clear * 100)}%（现队 ${Math.round(tp.cur.clear * 100)}%），在面板「配队」页一键换上</div>`);
    }
    return out.join('');
  }

  function renderHud() {
    if (!hud) return;
    hudRenderAt = now();
    hud.style.display = S.cfg.hud ? '' : 'none';
    if (!S.cfg.hud) return;

    const idle = getIdleSec();
    const paused = !S.cfg.enabled || S.pausedByUser;
    const running = !paused && idle < S.cfg.stallSec;
    const color = paused ? '#64748b' : running ? '#4ade80' : '#f59e0b';
    hudDot.style.background = color;
    hudDot.style.boxShadow = `0 0 6px ${color}`;
    hudTitle.textContent = paused ? '已暂停' : running ? '挂机中' : '疑似停滞';
    hudPauseBtn.textContent = S.pausedByUser ? '继续' : '暂停';
    const p = PRESETS[detectPreset(S.cfg)];
    hud.querySelector('#pcauto-oneclick').textContent = p ? `模式 · ${p.label}` : '模式 · 自定义';

    const f = facts();
    const plan = S.plan || (f ? planProgress(f, progState(), S.cfg) : null);
    const speedLabel = esc(($('#speed-btns .on') || {}).textContent || '—');
    hudStats.innerHTML = `
      ${alertsHtml()}
      ${f ? uiRow(`${esc(f.regionZh)} 第 ${f.ch + 1} 章`, `上限 Lv.${f.cap} · 最低 Lv.${f.teamMin}`, f.atCap ? '#ffcb05' : undefined) : ''}
      ${plan ? `<div class="pa-note ${planTone(plan)}">${esc(plan.why)}</div>` : ''}
      ${uiRow('捕获 · 金钱 /时', `${fmt(S.rate.catch)} · ₽${fmt(S.rate.money)}`)}
      ${uiRow('速度', `${speedLabel}${S.speedRatio != null ? ` · 实际 ${S.speedRatio.toFixed(1)}x` : ''}`, S.speedRatio != null && S.speedRatio < speedFloor() ? '#f59e0b' : undefined)}
      ${(() => {
      const list = Object.values(buffState(S.save || {}));
      if (!list.length) return '';
      const icons = { shiny: '🌟', dex: '📖', rare: '✨', capture: '🎯', xp: '⭐', money: '💰' };
      return `<div style="margin-top:3px">${list.map((b) => `<span class="pa-chip" title="${esc(b.key)}">${icons[(BERRY_BUFFS[b.key] || {}).family] || '•'}${b.leftMin}m</span>`).join('')}</div>`;
    })()}`;

    if (S.logDirty) {
      S.logDirty = false;
      const seen = S.logErrSeenId || 0;
      let nErr = 0;
      for (const e of S.events) { if (e.id <= seen) break; if (e.cat === 'error' || e.cat === 'game') nErr++; }
      const eb = hud.querySelector('#pcauto-errbtn');
      eb.style.display = nErr ? '' : 'none';
      eb.textContent = `报错 ${nErr}`;
      hudLogs.innerHTML = S.events.slice(0, 3).map((e) => `<div><span style="color:#5b6478">${e.t}</span> ${esc(e.msg)}</div>`).join('') || '<div>等待事件…</div>';
    }
  }

  function dumpDiag() {
    copyText(JSON.stringify(diagInfo(), null, 2), '诊断信息');
  }

  function copyText(text, what) {
    const fallback = () => log('info', `${what}：` + text.replace(/\s+/g, ' ').slice(0, 120));
    try {
      // writeText 返回 Promise，光靠 try/catch 接不住被拒绝的情况（无权限 / 非安全上下文）
      const p = navigator.clipboard?.writeText(text);
      if (p && typeof p.then === 'function') p.then(() => log('info', `${what}已复制到剪贴板`)).catch(fallback);
      else fallback();
    } catch {
      fallback();
    }
  }

  function diagInfo() {
    const save = S.save || {};
    const adv = save.adv || {};
    const ph = phaseInfo();
    const node = adv.nodes && adv.nodes[adv.node];
    const f = facts(save);
    return {
      version: VERSION,
      href: location.href,
      perf: perfText(),
      phase: `${ph.icon} ${ph.name}（剩 ${ph.left}）`,
      scene: node ? `${node.name} · bg=${node.bg} · ${nodeIndoor(node) ? '室内（昼夜无效）' : '室外（昼夜生效）'}` : '未知',
      hidden: isRealHidden(),
      hiddenTotalMin: Math.round(S.hiddenTotalMs / 60000),
      keepAlive: !!S.keepAliveOn,
      speedBtn: ($('#speed-btns .on') || {}).textContent,
      chapter: adv.chapter, unlocked: adv.unlocked, loops: adv.loops, node: adv.node, pending: adv.pending && adv.pending.type,
      cap: f && f.cap, atCap: f && f.atCap, gymCh: f && f.gymCh, xpDemand: f && f.xpDemand,
      plan: S.plan, prog: progState(), teamPrefs: teamPrefs(),
      teamPlan: (() => { const t = (S.teamPlans || {}).auto; return t ? { label: t.label, verdict: t.verdict, error: t.error, cur: t.cur && t.cur.clear, best: t.best && t.best.clear, needLv: t.needLv } : null; })(),
      badges: (adv.badges || []).length,
      dex: Object.keys(save.dex || {}).length,
      mons: (save.mons || []).length,
      modal: S.unknownModal || null,
      rates: S.rate,
      idleSec: getIdleSec(),
      automation: Object.fromEntries(['progress', 'counterSwap', 'autoFeed', 'autoShop', 'battleCounter', 'autoHatch', 'autoDeposit', 'autoEvent'].map((k) => [k, !!S.cfg[k]])),
      busyTask: S.busyTask || null,
      taskFails: S.taskFails,
      teamUndo: S.teamUndo ? S.teamUndo.length : 0,
      catchup: S.catchup,
      unknownModalClasses: Object.keys(S.modalClsSeen),
      preset: detectPreset(S.cfg),
      uptimeMin: Math.round((now() - S.bootAt) / 60000),
      nextHealthReloadMin: S.cfg.healthReload ? Math.max(0, Math.round((S.bootAt + (S.cfg.healthHours || 6) * 3600000 - now()) / 60000)) : null,
      healthReloads: S.healthReloads || 0,
      today: (safeParse(lsGet(DAILY_KEY), null) || {}).t || null,
    };
  }

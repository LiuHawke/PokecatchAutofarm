  /* ====================== 模块：道馆 / 四天王死磕统计 ====================== */

  /** 输在哪一关：章节、对手、属性建议、队伍等级对上限 */
  function deathText(save, ch, here) {
    const c = CH[ch];
    if (!c) return `第 ${ch + 1} 章输了（这一关共输 ${here} 次）`;
    const g = c.g;
    const tn = (ts) => (ts || []).map((t) => TA_TYPE_CN[t] || t).join('/');
    const where = c.lg ? `${c.rz}联盟第 ${c.room} 间` : `第 ${ch + 1} 章「${c.n}」`;
    const foe = g ? `${g.l}（${tn(g.t)}系，王牌 Lv.${g.ace}）` : '路上的训练家';
    const ts = teamStatsCached();
    const cap = levelCap(ch, c.r);
    const team = ts ? `；队伍 Lv.${ts.min}～${ts.max}，上限 Lv.${cap}${ts.min >= cap ? '（已到上限）' : ''}` : '';
    const tip = g && g.ct && g.ct.length ? `；打它用${tn(g.ct)}系，耐打的是${tn(g.rt)}系` : '';
    return `${where}输给${foe}，这一关共输 ${here} 次${team}${tip}`;
  }

  function deathWatch(save) {
    const deaths = (save.adv && save.adv.deaths) || {};
    const total = Object.values(deaths).reduce((a, b) => a + (b || 0), 0);
    if (S.deaths == null) { S.deaths = total; S.deathsBy = { ...deaths }; return; }
    if (total > S.deaths) {
      const d = total - S.deaths;
      S.deaths = total;
      S.deathStreak = (S.deathStreak || 0) + d;
      S.lastDeathAt = now();
      S.tally.deaths += d;
      const prev = S.deathsBy || {};
      const ch = Object.keys(deaths).map(Number).find((k) => (deaths[k] | 0) > (prev[k] | 0));
      S.deathsBy = { ...deaths };
      if (ch != null) {
        const msg = deathText(save, ch, deaths[ch] | 0);
        // 同一关连输只留一条，次数累加，免得刷屏
        const last = S.deathLog;
        if (last && last.ch === ch && S.events.indexOf(last.e) >= 0 && S.events.indexOf(last.e) < 30) {
          last.e.n = (last.e.n || 1) + d;
          last.e.msg = msg;
          last.e.at = now();
          last.e.t = logTime(now());
          S.logDirty = true;
          logStoreDirty = true;
          scheduleHud();
        } else {
          const e = log('prog', msg);
          e.n = d;
          S.deathLog = { ch, e };
        }
      }
      if (S.cfg.grindMode) {
        // 死磕模式：失败后确保继续跑（游戏本身会自动重走路线），这里只按「您配置的」速度重设一次。
        // 原先取 #speed-btns 的最后一个按钮，会把手动设的 ×1 强行拉到最快。
        ensureSpeed(true);
      }
    } else if (total < S.deaths) {
      S.deaths = total;
      S.deathsBy = { ...deaths };
    }
    // 连续失败过多 → 战力告警
    if (S.deathStreak >= 3 && now() - (S.deathWarnAt || 0) > 15 * 60000) {
      S.deathWarnAt = now();
      log('warn', `已连续失败 ${S.deathStreak} 次${S.plan && S.plan.why ? `｜主线：${S.plan.why}` : ''}`);
    }
    // 按「距上次失败」清零：原先用 deathWarnAt，还没提醒过时它是 0，计数每次都当场被清掉
    if (S.deathStreak && now() - (S.lastDeathAt || 0) > 30 * 60000) S.deathStreak = 0;
  }

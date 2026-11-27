  /* ====================== 调度 ====================== */

  /**
   * 一次只启动一个长任务，按优先级：主线推进（含卡关补位）> 培养新人 > 喂糖 > 买糖 > 培育屋。
   * 平时不按模拟整队重排：核心队员不动，只有推关卡住时补位、PC 里有潜力明显更高的才换一只上来练。
   * 买糖排在喂糖后面：先用手上的，缺多少再买。
   * Cloud.hold / 云存档冲突时游戏会弹窗，autoIdle 里的 findModal 会让所有任务停下。
   */
  const AUTO_TASKS = [
    ['progress', () => progressTick()],
    ['trainee', () => traineeTick()],
    ['feed', () => autoFeedTick()],
    ['shop', () => shopTick()],
    ['pension', () => pensionTick()],
  ];

  function autoTick() {
    eventTick();
    if (now() - S.bootAt < 60000) return;   // 刚启动时游戏还在读档、弹每日奖励，先别切页面
    for (const [name, fn] of AUTO_TASKS) {
      if (isBusyTask()) return;
      fn().catch((e) => logError(`自动化「${name}」`, e));
    }
  }

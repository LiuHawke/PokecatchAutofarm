  /* ====================== 消耗品：树果增益表（对齐游戏 BUFF_BERRIES） ====================== */

  // 一棵树果 = 该 family 的限时增益，BUFF_MIN=60 分钟，同一种最多叠 8 小时。
  // 每个 family 各占一个增益位，不同 family 同时生效；同 family 换另一种才会弹「替换你的树果？」。
  // 游戏里各增益实际作用（app.js）：
  //   xp      战斗经验 ×（到上限的队员拿不到经验）
  //   money   训练家 / 馆主 / 路上拾到的钱 ×（野怪战本来就不给钱）
  //   capture 野怪、游走传说的捕获率 ×。先击倒拿经验再抓，不影响战斗经验；
  //           抓到重复的：自己有更低级的同种就直接升到抓到的等级，否则化成整个家族的经验（约 3 场战斗，平分给家族里没到上限的）
  //   rare    稀有档物种出现权重 ×；dex 本地还没抓过的物种出现权重 ×（活动、传说区、联盟里无效）
  //   shiny   野怪闪光率 ×；roam 游走传说出现 ×
  const BERRY_BUFFS = {
    'starf-berry':        { family: 'shiny',   mult: 2,    rank: 3, label: '闪光' },
    'enigma-berry':       { family: 'dex',     mult: 3,    rank: 3, label: '图鉴' },
    'nanab-berry':        { family: 'rare',    mult: 2,    rank: 3, label: '稀有' },
    'golden-razz-berry':  { family: 'capture', mult: 1.5,  rank: 2, label: '捕获' },
    'razz-berry':         { family: 'capture', mult: 1.25, rank: 1, label: '捕获' },
    'pinap-berry':        { family: 'xp',      mult: 1.25, rank: 1, label: '经验' },
    'lansat-berry':       { family: 'money',   mult: 1.25, rank: 1, label: '金钱' },
    'rowap-berry':        { family: 'roam',    mult: 2,    rank: 3, label: '游走传说' },
  };
  const BUFF_MIN_MS = 60 * 60 * 1000;
  const BUFF_STACK = 8;     // 游戏 BUFF_STACK：同一种最多叠 8 小时

  /* ====================== 挂机模式 ====================== */

  function presetCardsHtml() {
    const cur = detectPreset(S.cfg);
    const card = (name) => {
      const p = PRESETS[name], on = cur === name;
      return `<button class="p-preset${on ? ' on' : ''}" data-preset="${name}">
        <b>${p.label}${on ? ' · 当前' : ''}</b>
        <div>${esc(p.desc)}</div></button>`;
    };
    return `${['push', 'grind', 'dex'].map(card).join('')}
      <div class="p-sub" style="margin-top:10px">${cur === 'custom' ? '当前是「自定义」：开关被手动改过，不属于任何模式。' : '之后在设置里手动改任何一项，都会变成「自定义」。'}
      三种模式都会托管弹窗、进化、孵蛋、存档和精确喂糖。练级刷钱、抓宠图鉴不会自己换章：去日程页的「章节收益」看哪章合适，点「去这章并循环」。
      切到推关前会先跑一次自检，有失败项时改用练级刷钱；换队还要另外打开「允许自动改队」。</div>`;
  }

  function bindPresetCards(root, after) {
    $$('button[data-preset]', root).forEach((b) => {
      b.onclick = () => {
        applyPreset(b.dataset.preset);
        if (after) after();
      };
    });
  }

  function openPresetPicker() {
    ensureCss();
    $('#pcauto-preset-box')?.remove();
    const box = document.createElement('div');
    box.id = 'pcauto-preset-box';
    box.innerHTML = `<div class="p-modal">
      <b>挂机模式</b>
      <div id="pcauto-preset-cards">${presetCardsHtml()}</div>
      <button class="p-x2" id="pcauto-preset-x">关闭</button>
    </div>`;
    document.documentElement.appendChild(box);
    bindPresetCards(box, () => box.remove());
    $('#pcauto-preset-x', box).onclick = () => box.remove();
    box.onclick = (e) => { if (e.target === box) box.remove(); };
  }

// [Expedition] 界面：HUD、罗盘、雷达小地图、全屏地图、日志、车库、暂停菜单与提示
(function () {
  const C = FHX.clamp;
  const UI = (FHX.UI = {
    kind: null, root: null, els: {}, hudAcc: 0, bannerTimer: 0, prompt: null, actions: null,
    _styleInjected: false,
  });

  const T = FHX.ART.ui;
  const CSS = `
  :root{--fhx-ink:${T.ink};--fhx-panel:${T.panel};--fhx-text:${T.text};--fhx-text-dim:${T.textDim};--fhx-accent:${T.accent};--fhx-accent-soft:${T.accentSoft};--fhx-mint:${T.mint};--fhx-ok:${T.ok};--fhx-line:${T.line};--fhx-line-soft:${T.lineSoft}}
  .fhx-overlay{position:fixed;inset:0;z-index:70;display:none;background:rgba(8,14,20,.78);backdrop-filter:blur(14px) saturate(.9);-webkit-backdrop-filter:blur(14px);align-items:center;justify-content:center;padding:28px;color:var(--fhx-text)}
  .fhx-overlay.show{display:flex}
  .fhx-card{width:min(1120px,96vw);max-height:94vh;overflow:auto;scrollbar-width:thin;background:linear-gradient(160deg,rgba(20,31,42,.96),rgba(12,20,28,.97));border:1px solid var(--fhx-line);border-radius:18px;box-shadow:0 30px 90px rgba(0,0,0,.55);padding:20px 24px;font-family:Manrope,"Noto Sans SC",sans-serif}
  .fhx-card h2{margin:0 0 4px;font-family:"Noto Serif SC",serif;font-weight:300;font-size:30px;letter-spacing:.06em;color:#fff7ee}
  .fhx-card .sub{font-size:12px;letter-spacing:.22em;color:var(--fhx-accent-soft);margin-bottom:14px}
  .fhx-close{position:absolute;right:26px;top:22px;width:34px;height:34px;border-radius:50%;border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.06);color:#fff;font-size:18px;cursor:pointer}
  .fhx-map-wrap{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:16px;align-items:start}
  .fhx-map-canvas{width:100%;height:auto;border-radius:12px;border:1px solid rgba(255,255,255,.12);background:var(--fhx-panel)}
  .fhx-side h3{font-size:12px;letter-spacing:.18em;color:var(--fhx-text-dim);margin:12px 0 6px;font-weight:600}
  .fhx-pack{padding:10px 12px;border:1px solid rgba(255,255,255,.12);border-radius:10px;margin-bottom:8px;background:rgba(255,255,255,.04)}
  .fhx-pack.active{border-color:rgba(241,170,120,.7);background:rgba(241,170,120,.1)}
  .fhx-pack b{display:block;font-size:15px;margin-bottom:2px}.fhx-pack span{font-size:11px;color:var(--fhx-text-dim)}
  .fhx-btn{border:1px solid rgba(255,255,255,.22);background:rgba(255,255,255,.08);color:#fff;border-radius:8px;padding:7px 13px;font-size:12px;cursor:pointer;font-family:inherit;margin-top:8px}
  .fhx-btn:hover{background:rgba(255,255,255,.16)}.fhx-btn.primary{background:var(--fhx-accent);border-color:var(--fhx-accent);color:#1a0f08;font-weight:700}
  .fhx-btn:disabled{opacity:.4;cursor:default}
  .fhx-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}
  .fhx-item{padding:10px 12px;border:1px solid rgba(255,255,255,.1);border-radius:9px;background:rgba(255,255,255,.035);font-size:12px;line-height:1.5}
  .fhx-item.done{border-color:rgba(131,207,173,.45)}.fhx-item b{color:#fff;font-size:14px}
  .fhx-item .tag{float:right;font-size:10px;letter-spacing:.1em;color:var(--fhx-accent-soft)}
  .fhx-item.done .tag{color:var(--fhx-mint)}
  .fhx-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:8px}
  .fhx-photos figure{margin:0;background:var(--fhx-ink);border-radius:8px;overflow:hidden;border:1px solid rgba(255,255,255,.1)}
  .fhx-photos img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover}.fhx-photos figcaption{font-size:11px;padding:6px 8px;color:#b8c8d4}
  .fhx-row{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:9px 0;border-bottom:1px solid var(--fhx-line-soft);font-size:13px}
  .fhx-row small{color:var(--fhx-text-dim);display:block;margin-top:2px}
  #fhx-prompt{position:fixed;left:50%;bottom:96px;transform:translateX(-50%) translateY(10px);z-index:45;opacity:0;visibility:hidden;pointer-events:none;display:flex;align-items:center;gap:12px;max-width:min(640px,92vw);padding:11px 20px 11px 14px;border-radius:16px;background:linear-gradient(180deg,rgba(12,21,30,.94),rgba(7,13,19,.88));border:1px solid rgba(241,170,120,.6);box-shadow:0 16px 44px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.08);backdrop-filter:blur(12px);font-family:Manrope,"Noto Sans SC",sans-serif;font-size:14px;color:#fff8ef;letter-spacing:.03em;transition:opacity .2s ease,transform .25s ease,visibility 0s linear .2s}
  #fhx-prompt.show{opacity:1;visibility:visible;transform:translateX(-50%) translateY(0);transition:opacity .2s ease,transform .25s ease,visibility 0s}
  #fhx-prompt kbd{display:inline-flex;align-items:center;justify-content:center;flex:none;min-width:40px;height:38px;padding:0 12px;margin:0;border-radius:10px;background:linear-gradient(180deg,#f8c391,#e58a55);color:#1a1109;font-weight:800;font-size:16px;letter-spacing:.02em;box-shadow:0 2px 0 rgba(0,0,0,.28),0 0 20px rgba(229,138,85,.35)}
  #fhx-prompt .fhx-prompt-copy{display:flex;flex-direction:column;gap:2px;min-width:0}
  #fhx-prompt b{display:block;font-weight:700;color:#fff8ef;letter-spacing:.04em}
  #fhx-prompt em{display:block;font-style:normal;font-size:11.5px;line-height:1.45;color:var(--fhx-text-dim);letter-spacing:.03em}
  #fhx-prompt.alert{border-color:rgba(255,150,120,.75)}
  #hud .toast{bottom:clamp(174px,23vh,208px)!important;max-width:min(86vw,640px);white-space:normal;text-align:center;font-size:11.5px;line-height:1.5;padding:10px 18px;border-radius:14px}
  /* 常驻驾驶按键条：始终可见，窄屏自适应；触屏设备交给虚拟按键 */
  #hud .control-hint{display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:6px;opacity:1!important;transform:translateX(-50%)!important;left:50%;bottom:16px;max-width:min(900px,calc(100vw - 460px));padding:8px 14px;border-radius:14px;background:rgba(5,12,18,.62);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 30px rgba(0,0,0,.28);backdrop-filter:blur(14px);color:rgba(255,255,255,.72);font-size:10px;letter-spacing:.03em;white-space:normal;row-gap:6px;z-index:20}
  body.hint-hidden #hud .control-hint{opacity:1!important;transform:translateX(-50%)!important}
  #hud .control-hint .ch-row{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:5px 12px;width:100%}
  #hud .control-hint .ch-item{display:inline-flex!important;align-items:center;gap:4px;white-space:nowrap}
  #hud .control-hint .ch-item kbd{display:inline-flex;align-items:center;justify-content:center;height:19px;min-width:21px;padding:0 5px;border-radius:5px;background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.24);color:#fff;font-size:8px;font-weight:700;box-shadow:none;transition:background .12s,color .12s,border-color .12s}
  #hud .control-hint .ch-item b{color:rgba(255,255,255,.88);font-weight:600}
  #hud .control-hint .ch-item em{font-style:normal;color:var(--fhx-accent-soft);font-weight:700;margin-left:2px}
  #hud .control-hint .ch-item.on{color:#fff}
  #hud .control-hint .ch-item.on kbd{background:var(--fhx-accent);border-color:var(--fhx-accent);color:#1a0f08}
  #hud .control-hint .ch-item.on b{color:#fff}
  #hud .control-hint .ch-item.park.on em{color:var(--fhx-mint)}
  @media (max-width:1260px){#hud .control-hint{max-width:min(740px,calc(100vw - 400px));font-size:9px;padding:7px 11px;gap:4px 9px}#hud .control-hint .ch-item.opt{display:none!important}#hud .control-hint .ch-row{gap:4px 9px}}
  @media (max-width:1080px){#hud .control-hint{display:flex!important;max-width:calc(100vw - 300px);bottom:12px}#hud .control-hint .ch-row{gap:4px 7px}#hud .control-hint .ch-item.opt2{display:none!important}}
  @media (hover:none) and (pointer:coarse){#hud .control-hint{display:none!important}}
  .fhx-actions{display:flex;gap:10px;margin-top:16px;flex-wrap:wrap}
  .fhx-h3{margin:16px 0 6px;font-size:12px;letter-spacing:.18em;color:var(--fhx-accent-soft);font-weight:600}
  .fhx-inline{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .fhx-inline .fhx-btn{margin-top:0}
  .fhx-ctl{display:flex;align-items:center;gap:10px;min-width:170px;justify-content:flex-end}
  .fhx-ctl input[type=range]{width:120px;accent-color:var(--fhx-accent)}
  .fhx-ctl span{min-width:38px;text-align:right;font-size:12px;color:var(--fhx-text-dim)}
  .fhx-ctl select{background:rgba(255,255,255,.06);color:var(--fhx-text);border:1px solid var(--fhx-line);border-radius:8px;padding:6px 10px;font-family:inherit;font-size:12px}
  .fhx-ctl input[type=checkbox]{width:18px;height:18px;accent-color:var(--fhx-accent);cursor:pointer}
  .fhx-help-note{margin-top:12px;padding:10px 12px;border:1px solid var(--fhx-line-soft);border-radius:9px;font-size:12px;line-height:1.6;color:var(--fhx-text-dim);background:rgba(255,255,255,.03)}
  #fhx-slot-info{font-size:12px;line-height:1.8;color:var(--fhx-text-dim);margin-bottom:8px}
  @media (max-width:760px){.fhx-map-wrap{grid-template-columns:1fr}.fhx-card{padding:18px}.fhx-overlay{padding:10px}}
  `;

  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }

  UI.init = function () {
    if (!UI._styleInjected) {
      const st = document.createElement('style');
      st.id = 'fhx-style';
      st.textContent = CSS;
      document.head.appendChild(st);
      UI._styleInjected = true;
    }
    UI.root = el('div', 'fhx-overlay', '<div class="fhx-card" id="fhx-card" style="position:relative"></div>');
    document.body.appendChild(UI.root);
    UI.els.card = UI.root.querySelector('#fhx-card');
    UI.root.addEventListener('click', (e) => {
      if (e.target === UI.root || e.target.closest('.fhx-close')) UI.close();
    });
    UI.els.prompt = el('div', '', '');
    UI.els.prompt.id = 'fhx-prompt';
    document.body.appendChild(UI.els.prompt);

    // 把原版固定文案换成当前地图包与新的操作提示
    const rail = document.querySelector('.hud-left-rail .rail-label');
    if (rail) rail.textContent = 'EXPEDITION · 极地探索';
    const mapHead = document.querySelector('.minimap-head span:last-child');
    if (mapHead) mapHead.textContent = '探索测绘';
    const foot = document.querySelector('.minimap-foot span');
    if (foot) foot.textContent = '已记录';
    const hint = byId('controlHint');
    if (hint) {
      hint.setAttribute('aria-label', '驾驶按键提示');
      hint.innerHTML =
        '<div class="ch-row">' +
          '<span class="ch-item" data-ctrl="gas"><kbd>W</kbd><kbd>↑</kbd><b>前进</b></span>' +
          '<span class="ch-item" data-ctrl="brake"><kbd>S</kbd><kbd>↓</kbd><b>刹车 / 倒车</b></span>' +
          '<span class="ch-item" data-ctrl="steer"><kbd>A</kbd><kbd>D</kbd><b>转向</b></span>' +
          '<span class="ch-item park" data-ctrl="park"><kbd>空格</kbd><b>手刹 / 驻车</b><em id="hintPark">未驻车</em></span>' +
          '<span class="ch-item" data-ctrl="gear"><kbd>Q</kbd><b>档位</b><em id="hintGear">H · 高速</em></span>' +
        '</div>' +
        '<div class="ch-row">' +
          '<span class="ch-item"><kbd>E</kbd><b>交互 / 点亮</b></span>' +
          '<span class="ch-item opt2"><kbd>F</kbd><b>按住绞盘</b></span>' +
          '<span class="ch-item opt2"><kbd>G</kbd><b>断缆</b></span>' +
          '<span class="ch-item opt2"><kbd>R</kbd><b>呼救</b></span>' +
          '<span class="ch-item"><kbd>Tab</kbd><b>航线图</b></span>' +
          '<span class="ch-item opt"><kbd>C</kbd><b>视角</b></span>' +
          '<span class="ch-item opt"><kbd>P</kbd><b>拍照</b></span>' +
          '<span class="ch-item opt"><kbd>V</kbd><b>观景</b></span>' +
          '<span class="ch-item opt"><kbd>K</kbd><b>车库</b></span>' +
          '<span class="ch-item opt"><kbd>J</kbd><b>日志</b></span>' +
          '<span class="ch-item"><kbd>H</kbd><b>全键位</b></span>' +
        '</div>';
      UI.els.ctrl = {
        gas: hint.querySelector('[data-ctrl="gas"]'),
        brake: hint.querySelector('[data-ctrl="brake"]'),
        steer: hint.querySelector('[data-ctrl="steer"]'),
        park: hint.querySelector('[data-ctrl="park"]'),
        gear: hint.querySelector('[data-ctrl="gear"]'),
        hintPark: hint.querySelector('#hintPark'),
        hintGear: hint.querySelector('#hintGear'),
      };
    }
    const chips = document.querySelector('.status-chips');
    if (chips && !document.getElementById('chipPark')) {
      const parkChip = el('span', 'chip', '<i></i>未驻车');
      parkChip.id = 'chipPark';
      chips.insertBefore(parkChip, chips.firstChild);
    }
    const helpGrid = document.querySelector('#help .help-grid');
    if (helpGrid) {
      helpGrid.innerHTML = `<div class="help-col"><h3>驾驶</h3>
        <div class="keyrow"><div><kbd>W</kbd> / <kbd>↑</kbd></div><span>油门</span></div>
        <div class="keyrow"><div><kbd>S</kbd> / <kbd>↓</kbd></div><span>刹车 · 倒车</span></div>
        <div class="keyrow"><div><kbd>A</kbd><kbd>D</kbd> / <kbd>←</kbd><kbd>→</kbd></div><span>转向</span></div>
        <div class="keyrow"><div><kbd>空格</kbd></div><span>手刹 / 驻车（低速按住可停稳防溜车）</span></div>
        <div class="keyrow"><div><kbd>Q</kbd></div><span>档位：L 低速（更稳、少打滑）/ H 高速</span></div>
        <div class="keyrow"><div><kbd>F</kbd> 按住 / <kbd>G</kbd></div><span>绞盘收缆（陷车自救，Lv1 10 m → Lv3 30 m）/ G 断缆</span></div>
        <div class="keyrow"><div><kbd>E</kbd></div><span>交互：开到信标塔下（约 40 m）按 E 点亮 / 靠近委托物件按 E 接受</span></div>
        <div class="keyrow"><div><kbd>R</kbd></div><span>呼救：回到最近的已点亮信标 / 出发点</span></div></div>
        <div class="help-col"><h3>探索与镜头</h3>
        <div class="keyrow"><div><kbd>Tab</kbd></div><span>航线图：显影区域、已知点位；点击点位设目标 / 切换地图</span></div>
        <div class="keyrow"><div><kbd>P</kbd></div><span>拍照收入日志；在风景点停稳按 P 拍照打卡</span></div>
        <div class="keyrow"><div><kbd>V</kbd></div><span>观景位：等一场日落 / 恢复当前天气</span></div>
        <div class="keyrow"><div><kbd>J</kbd></div><span>行进日志：已知点位、成就、印样照片</span></div>
        <div class="keyrow"><div><kbd>K</kbd></div><span>车库：买配件 / 换胎 / 合成绞盘</span></div>
        <div class="keyrow"><div><kbd>C</kbd></div><span>切换视角（拖动环视 / 滚轮缩放 / 双击回正）</span></div>
        <div class="keyrow"><div><kbd>L</kbd> / <kbd>M</kbd></div><span>车灯 / 静音</span></div>
        <div class="keyrow"><div><kbd>H</kbd> / <kbd>Esc</kbd></div><span>操作指南 / 暂停 · 存档位 · 设置</span></div>
        <div class="fhx-help-note">雷达上的模糊信号靠近 220 m 识别点位、400 m 识别信标，再靠近会自动打卡或提示按 P；遗迹与挑战靠进即记录。每区信标需要前区信标点亮 + 本区 2 处中继打卡才会解锁；点亮后的信标可在地图上直接传送。天气、季节与时间会改变光照、路况与抓地力；顶部状态条显示当前季节/时间/天气。</div></div>`;
    }
  };

  UI.open = function (kind) {
    UI.kind = kind;
    UI.root.classList.add('show');
    UI.render();
  };
  UI.close = function () {
    if (!UI.kind) return;
    const prev = UI.kind;
    UI.kind = null;
    UI.root.classList.remove('show');
    if (UI.actions && UI.actions.onClose) UI.actions.onClose(prev);
  };
  UI.isOpen = function () {
    return !!UI.kind;
  };
  UI.render = function () {
    const card = UI.els.card;
    if (!card || !UI.kind || !UI.actions) return;
    const close = '<button class="fhx-close" type="button" aria-label="关闭">×</button>';
    if (UI.kind === 'map') {
      const packs = UI.actions.packs();
      const cur = UI.actions.currentPack();
      const sliceCur = UI.actions.slice(cur.id);
      const known = sliceCur.known || { sites: [], beacons: [] };
      const knownCount = (known.sites ? known.sites.length : 0) + (known.beacons ? known.beacons.length : 0);
      const knownBeacons = (known.beacons || []).length;
      const targetId = UI.actions.getTargetId ? UI.actions.getTargetId() : '';
      card.innerHTML =
        close +
        `<h2>极地航线图</h2><div class="sub">${cur.number} · ${cur.cn} — ${cur.en}</div>
        <div class="fhx-map-wrap"><canvas class="fhx-map-canvas" id="fhx-map-canvas" width="1000" height="720"></canvas>
        <div class="fhx-side"><h3>地图包 · MAP PACKS</h3>${packs
          .map(
            (p) =>
              `<div class="fhx-pack ${p.id === cur.id ? 'active' : ''}"><b>${p.cn}</b><span>${p.en} · ${p.subtitle || ''}</span><br><button class="fhx-btn ${p.id === cur.id ? '' : 'primary'}" data-pack="${p.id}" ${p.id === cur.id ? 'disabled' : ''}>${p.id === cur.id ? '当前所在' : '驱车前往'}</button></div>`
          )
          .join('')}
          <h3>区域 · REGIONS</h3>${(cur.regions || [])
            .map((r) => {
              const lock = UI.actions.regionLock ? UI.actions.regionLock(r.id) : { locked: false };
              return `<div class="fhx-item"><span class="tag">${lock.locked ? '未解锁' : '已开放'}</span><b>${r.cn}</b><br>${lock.locked ? lock.hint : r.en}</div>`;
            })
            .join('')}
          <h3>信标传送 · FAST TRAVEL</h3>${
            (sliceCur.beacons || []).length
              ? (sliceCur.beacons || [])
                  .map((id) => {
                    const b = cur.beacons.find((v) => v.id === id);
                    return b ? `<button class="fhx-btn" data-tp="${b.id}" style="width:100%;margin-bottom:6px">传送 · ${b.cn}</button>` : '';
                  })
                  .join('')
              : `<div class="fhx-item">点亮信标后，可在这里直接传送。</div>`
          }
          <h3>图例</h3><div class="fhx-item">● 已知点位（亮色 = 已记录）<br>◆ 已知信标（金色 = 已点亮 · 灰色 = 未解锁）<br>◇ 观景位 · 点击已知点位可设为当前目标<br>滚轮缩放 · 按住拖动平移 · 暗色遮罩 = 尚未探明</div>
          <div class="fhx-inline" style="margin:6px 0"><button class="fhx-btn" data-mapzoom="out">−</button><span id="fhx-map-zoom" style="min-width:46px;text-align:center">1.0×</span><button class="fhx-btn" data-mapzoom="in">＋</button><button class="fhx-btn" data-mapzoom="reset">居中</button></div>
          <div class="fhx-item">本图已记录 <b>${UI.actions.discoveredCount(cur.id)}</b> 处 · 已知 <b>${knownCount}</b> 处<br>信标 已点亮 <b>${UI.actions.beaconCount(cur.id)}</b> · 已知 <b>${knownBeacons}</b> · 观景 <b>${UI.actions.vistaCount(cur.id)}</b></div>
          ${targetId ? `<button class="fhx-btn" data-cleartarget="1">清除当前目标</button>` : `<div class="fhx-item">还未选择目标：在地图上点一个已知点位。</div>`}
        </div></div>`;
      const cv = card.querySelector('#fhx-map-canvas');
      drawPackMap(cv, cur);
      const view = ensureMapView(cur);
      const zoomEl = card.querySelector('#fhx-map-zoom');
      const redraw = () => {
        clampMapView(cur, view);
        drawPackMap(cv, cur);
        if (zoomEl) zoomEl.textContent = view.zoom.toFixed(1) + '×';
      };
      if (zoomEl) zoomEl.textContent = view.zoom.toFixed(1) + '×';
      if (cv) {
        cv.style.cursor = 'grab';
        let drag = null, moved = false;
        cv.addEventListener('wheel', (e) => {
          e.preventDefault();
          view.zoom = Math.max(1, Math.min(4, view.zoom * (e.deltaY < 0 ? 1.22 : 0.82)));
          redraw();
        }, { passive: false });
        cv.addEventListener('pointerdown', (e) => {
          if (e.button !== 0) return;
          drag = { sx: e.clientX, sy: e.clientY, cx: view.cx, cz: view.cz };
          moved = false;
          try { cv.setPointerCapture(e.pointerId); } catch {}
          cv.style.cursor = 'grabbing';
        });
        cv.addEventListener('pointermove', (e) => {
          if (!drag) return;
          const rect = cv.getBoundingClientRect();
          if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) moved = true;
          if (!moved) return;
          const pr = mapProjection(cv, cur);
          const wdx = ((e.clientX - drag.sx) / rect.width) * cv.width / pr.sc;
          const wdz = ((e.clientY - drag.sy) / rect.height) * cv.height / pr.sc;
          view.cx = drag.cx - wdx;
          view.cz = drag.cz - wdz;
          redraw();
        });
        const endDrag = () => { drag = null; cv.style.cursor = 'grab'; };
        cv.addEventListener('pointerup', endDrag);
        cv.addEventListener('pointercancel', endDrag);
        cv.addEventListener('click', (ev) => {
          if (moved) { moved = false; return; }
          const rect = cv.getBoundingClientRect();
          const px = ((ev.clientX - rect.left) / rect.width) * cv.width;
          const pz = ((ev.clientY - rect.top) / rect.height) * cv.height;
          const hit = mapHitTest(cur, px, pz);
          if (!hit) return;
          const curT = UI.actions.getTargetId ? UI.actions.getTargetId() : '';
          UI.actions.setTarget(hit === curT ? '' : hit);
          UI.render();
        });
      }
      card.querySelectorAll('[data-mapzoom]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const act = btn.dataset.mapzoom;
          if (act === 'reset') { view.zoom = 1; view.cx = (cur.bounds.x0 + cur.bounds.x1) / 2; view.cz = (cur.bounds.z0 + cur.bounds.z1) / 2; }
          else view.zoom = Math.max(1, Math.min(4, view.zoom * (act === 'in' ? 1.35 : 0.74)));
          redraw();
        })
      );
      card.querySelectorAll('[data-tp]').forEach((btn) =>
        btn.addEventListener('click', () => { if (UI.actions.teleportBeacon) UI.actions.teleportBeacon(btn.dataset.tp); })
      );
      const clearBtn = card.querySelector('[data-cleartarget]');
      if (clearBtn) clearBtn.addEventListener('click', () => { UI.actions.setTarget(''); UI.render(); });
      card.querySelectorAll('[data-pack]').forEach((btn) => btn.addEventListener('click', () => UI.actions.switchPack(btn.dataset.pack)));
    } else if (UI.kind === 'journal') {
      const p = UI.actions.currentPack();
      const snap = UI.actions.save();
      const slice = snap.packs[p.id] || { discovered: [], beacons: [], vistas: [], known: { sites: [], beacons: [] } };
      const known = slice.known || { sites: [], beacons: [] };
      const knownSites = p.sites.filter((s) => (known.sites || []).includes(s.id) || slice.discovered.includes(s.id));
      const knownBeacons = p.beacons.filter((b) => (known.beacons || []).includes(b.id) || slice.beacons.includes(b.id));
      const photos = (snap.photos || []).filter((x) => x.pack === p.id).slice().reverse();
      const defs = FHX.ACHIEVEMENTS || [];
      const unlocked = new Set(snap.profile.achievements || []);
      card.innerHTML =
        close +
        `<h2>行进日志 · ${p.cn}</h2><div class="sub">${p.en} · 金币 ${snap.profile.coins} · 已行驶 ${(slice.distance || 0).toFixed(2)} KM · 成就 ${unlocked.size}/${defs.length}</div>
        <h3 style="margin:6px 0 8px;font-size:12px;letter-spacing:.18em;color:var(--fhx-text-dim)">已识别点位 · KNOWN SITES (${knownSites.length})</h3>
        <div class="fhx-grid">${knownSites.length
          ? knownSites.map((s) => {
              const done = slice.discovered.includes(s.id);
              const vt = s.vista ? (slice.vistas.includes(s.id) ? ' · 已观景' : ' · 观景位') : '';
              return `<div class="fhx-item ${done ? 'done' : ''}"><span class="tag">${done ? '已记录' : '已识别'}${vt}</span><b>${s.cn}</b><br>${s.en}</div>`;
            }).join('')
          : '<div class="fhx-item">还没有识别到点位。驾驶时留意雷达上的模糊信号，靠近后会识别并出现在地图与日志里。</div>'}</div>
        ${knownBeacons.length ? `<h3 style="margin:16px 0 8px;font-size:12px;letter-spacing:.18em;color:var(--fhx-text-dim)">已知信标 · KNOWN BEACONS (${knownBeacons.length})</h3><div class="fhx-grid">${knownBeacons
          .map((b) => {
            const lit = slice.beacons.includes(b.id);
            return `<div class="fhx-item ${lit ? 'done' : ''}"><span class="tag">${lit ? '已点亮' : '未点亮'}</span><b>${b.cn}</b><br>${b.en}</div>`;
          })
          .join('')}</div>` : ''}
        <h3 style="margin:22px 0 6px;font-size:12px;letter-spacing:.18em;color:var(--fhx-text-dim)">成就 · ACHIEVEMENTS (${unlocked.size}/${defs.length})</h3>
        <div class="fhx-grid">${defs.map((a) => `<div class="fhx-item ${unlocked.has(a.id) ? 'done' : ''}"><span class="tag">${unlocked.has(a.id) ? '已解锁' : '+' + a.coins + ' 金币'}</span><b>${a.cn}</b><br>${a.desc}</div>`).join('')}</div>
        <h3 style="margin:22px 0 6px;font-size:12px;letter-spacing:.18em;color:var(--fhx-text-dim)">接触印样 · CONTACT SHEET (${photos.length})</h3>
        <div class="fhx-photos">${photos.map((ph) => `<figure><img src="${ph.data}" alt=""><figcaption>${escapeHtml(ph.cn || '沿途风景')}<a href="${ph.data}" download="${escapeHtml(ph.id || 'polar')}.jpg" style="float:right;color:var(--fhx-accent-soft);text-decoration:none">保存</a></figcaption></figure>`).join('') || '<div class="fhx-item">按 <b>P</b> 拍下沿途的风景，会自动收入这里；在风景点按 P 还可完成打卡。</div>'}</div>`;
    } else if (UI.kind === 'garage') {
      const snap = UI.actions.save();
      const parts = snap.profile.parts;
      const catalog = (typeof PARTS !== 'undefined' ? PARTS : []).filter((p) => p.kind === 'tires');
      const econ = FHX.ECONOMY || { winchPrice: 200, prices: { snorkel: 300 } };
      const stock = parts.winch || { 1: 0, 2: 0, 3: 0 };
      const tier = FHX.getWinchTier ? FHX.getWinchTier(parts) : parts.winchTier || 0;
      const mergeBtns = [1, 2].filter((t) => (stock[t] || 0) >= 2).map((t) => `<button class="fhx-btn primary" data-merge="${t}">合成 Lv${t + 1}（2 件 Lv${t}）</button>`).join(' ');
      card.innerHTML =
        close +
        `<h2>流动车库</h2><div class="sub">金币 ${snap.profile.coins} · 当前轮胎 ${parts.tires.toUpperCase()} · 绞盘 Lv${tier}${parts.snorkel ? ' · 涉水喉' : ''}</div>
        <div class="fhx-grid">${catalog
          .map((p) => {
            const owned = parts.owned.includes(p.id);
            const current = parts.tires === p.id;
            return `<div class="fhx-item ${current ? 'done' : ''}"><span class="tag">${current ? '在用' : owned ? '已拥有' : p.price + ' 金币'}</span><b>${p.cn}</b> <small>${p.en}</small><br>${p.desc}<br>极速 ×${p.speed}<br><button class="fhx-btn ${current ? '' : 'primary'}" data-buy="${p.id}" data-owned="${owned ? 1 : 0}" data-price="${p.price}" ${current || (!owned && snap.profile.coins < p.price) ? 'disabled' : ''}>${current ? '已装备' : owned ? '换上' : '购买'}</button></div>`;
          })
          .join('')}</div>
        <div class="fhx-row"><div><b>涉水喉</b><small>能把安全涉水深度从 1.05 m 提高到 1.75 m。</small></div><button class="fhx-btn ${parts.snorkel ? '' : 'primary'}" data-special="snorkel" ${parts.snorkel ? 'disabled' : ''}>${parts.snorkel ? '已安装' : '购买 · ' + (econ.prices.snorkel || 300) + ' 金币'}</button></div>
        <div class="fhx-row"><div><b>绞盘 Lv${tier}</b><small>库存：Lv1 ×${stock[1] || 0} · Lv2 ×${stock[2] || 0} · Lv3 ×${stock[3] || 0}。两件同阶可在车库合成升一阶；射程 ${tier >= 1 ? [0, 10, 20, 30][tier] : 0} m，陷车时靠近锚点按住 F 收缆，G 断缆。</small></div><div>${mergeBtns}<button class="fhx-btn ${tier >= 3 ? '' : 'primary'}" data-special="winch" ${tier >= 3 ? 'disabled' : ''}>${tier >= 3 ? '已满级' : '购买绞盘零件 · ' + econ.winchPrice + ' 金币'}</button></div></div>`;
      card.querySelectorAll('[data-buy]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const id = btn.dataset.buy;
          if (btn.dataset.owned === '1') UI.actions.equipPart(id);
          else UI.actions.buyPart(id);
          UI.render();
        })
      );
      card.querySelectorAll('[data-special]').forEach((btn) =>
        btn.addEventListener('click', () => {
          UI.actions.buySpecial(btn.dataset.special);
          UI.render();
        })
      );
      card.querySelectorAll('[data-merge]').forEach((btn) =>
        btn.addEventListener('click', () => {
          UI.actions.mergeWinch(Number(btn.dataset.merge));
          UI.render();
        })
      );
    } else if (UI.kind === 'pause') {
      const snap = UI.actions.save();
      const st = snap.profile.settings || {};
      const slot = UI.actions.currentSlot ? UI.actions.currentSlot() : 1;
      const px = (v) => Math.round((Number(v) || 0) * 100);
      card.innerHTML =
        close +
        `<h2>暂停</h2><div class="sub">存档位 ${slot} · ${UI.actions.currentPack().cn} · ${snap.profile.coins} 金币 · 已记录 ${UI.actions.discoveredCount(UI.actions.currentPack().id)} 处 · 成就 ${(snap.profile.achievements || []).length}/${(FHX.ACHIEVEMENTS || []).length}</div>
        <h3 class="fhx-h3">存档 · SAVE</h3>
        <div class="fhx-row"><div><b>存档位</b><small>切换存档位会先保存当前进度，再重新载入页面。</small></div><div class="fhx-inline">${[1, 2, 3].map((n) => `<button class="fhx-btn ${n === slot ? 'primary' : ''}" data-slot="${n}" ${n === slot ? 'disabled' : ''}>存档位 ${n}</button>`).join('')}</div></div>
        <div class="fhx-item" id="fhx-slot-info">正在读取存档位摘要…</div>
        <div class="fhx-row"><div><b>备份</b><small>${UI.actions.backendOnline() ? '本地服务存档；可导出 JSON 备份或导入覆盖当前存档位。' : '离线：暂存在浏览器本地；可导出 JSON 备份或导入覆盖。'}</small></div><div class="fhx-inline"><button class="fhx-btn primary" data-act="save">立即保存</button><button class="fhx-btn" data-act="export">导出存档</button><button class="fhx-btn" data-act="import">导入存档</button><input type="file" id="fhx-import-file" accept="application/json,.json" style="display:none"></div></div>
        <h3 class="fhx-h3">设置 · SETTINGS</h3>
        <div class="fhx-row"><div><b>主音量</b><small>所有声音的总音量</small></div><div class="fhx-ctl"><input type="range" min="0" max="1" step="0.05" value="${Number(st.volume ?? 0.82)}" data-setting="volume"><span data-out="volume">${px(st.volume ?? 0.82)}%</span></div></div>
        <div class="fhx-row"><div><b>音乐音量</b><small>B · 氛围电子配乐</small></div><div class="fhx-ctl"><input type="range" min="0" max="1" step="0.05" value="${Number(st.music ?? 0.8)}" data-setting="music"><span data-out="music">${px(st.music ?? 0.8)}%</span></div></div>
        <div class="fhx-row"><div><b>画质档位</b><small>影响渲染分辨率、阴影尺寸与地形半径；自动跟随设备</small></div><div class="fhx-ctl"><select data-setting="quality"><option value="auto" ${st.quality === 'auto' ? 'selected' : ''}>自动</option><option value="high" ${st.quality === 'high' ? 'selected' : ''}>高</option><option value="medium" ${st.quality === 'medium' ? 'selected' : ''}>中</option><option value="low" ${st.quality === 'low' ? 'selected' : ''}>低</option></select></div></div>
        <div class="fhx-row"><div><b>动态分辨率</b><small>帧率不足时自动降低渲染比例</small></div><div class="fhx-ctl"><input type="checkbox" data-setting="dynamicRes" ${st.dynamicRes !== false ? 'checked' : ''}></div></div>
        <div class="fhx-row"><div><b>显示行驶 HUD</b><small>隐藏画面上的速度表、罗盘与状态条</small></div><div class="fhx-ctl"><input type="checkbox" data-setting="hud" ${st.hud !== false ? 'checked' : ''}></div></div>
        <div class="fhx-row"><div><b>操作指南</b><small>所有按键与玩法提示。</small></div><button class="fhx-btn" data-act="help">查看指南</button></div>
        <div class="fhx-row"><div><b>返回驾驶</b><small>Esc 也可以关闭。</small></div><button class="fhx-btn primary" data-act="resume">继续探索</button></div>`;
      const slotInfo = card.querySelector('#fhx-slot-info');
      if (slotInfo && UI.actions.slotSummaries) {
        UI.actions.slotSummaries().then((list) => {
          if (!slotInfo.isConnected) return;
          if (!list || !list.length) { slotInfo.textContent = '离线模式：每个存档位保存在浏览器本地。'; return; }
          slotInfo.innerHTML = list.map((e) => {
            if (!e.exists) return `<div>存档位 ${e.slot} · 空</div>`;
            const s = e.summary || {};
            const wt = s.worldTime != null ? Math.floor(s.worldTime) % 24 : null;
            return `<div>存档位 ${e.slot} · ${s.coins ?? 0} 金币 · 记录 ${s.landmarks ?? 0} 处 · 信标 ${s.beacons ?? 0}${wt != null ? ` · 游戏时间 ${String(wt).padStart(2, '0')} 时` : ''}</div>`;
          }).join('');
        });
      }
      card.querySelectorAll('[data-slot]').forEach((btn) =>
        btn.addEventListener('click', () => { UI.actions.switchSlot && UI.actions.switchSlot(Number(btn.dataset.slot)); })
      );
      card.querySelectorAll('[data-setting]').forEach((inp) => {
        const read = () => (inp.type === 'checkbox' ? inp.checked : inp.type === 'range' ? Number(inp.value) : inp.value);
        if (inp.type === 'range') inp.addEventListener('input', () => { const out = card.querySelector(`[data-out="${inp.dataset.setting}"]`); if (out) out.textContent = Math.round(Number(inp.value) * 100) + '%'; });
        inp.addEventListener('change', () => UI.actions.updateSetting(inp.dataset.setting, read()));
      });
      const fileInput = card.querySelector('#fhx-import-file');
      if (fileInput) fileInput.addEventListener('change', () => {
        const f = fileInput.files && fileInput.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = () => { UI.actions.importSave(String(reader.result)).catch(() => {}); };
        reader.readAsText(f);
      });
      card.querySelectorAll('[data-act]').forEach((btn) =>
        btn.addEventListener('click', () => {
          const act = btn.dataset.act;
          if (act === 'save') {
            UI.actions.saveNow('manual');
            UI.render();
          } else if (act === 'export') {
            UI.actions.exportSave && UI.actions.exportSave();
          } else if (act === 'import') {
            if (fileInput) fileInput.click();
          } else if (act === 'help') {
            UI.close();
            toggleHelp(true);
          } else UI.close();
        })
      );
    }
  };
  function escapeHtml(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  }

  function ensureMapView(pack) {
    const b = pack.bounds;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    let v = UI._mapView;
    if (!v || v.pack !== pack.id) v = UI._mapView = { pack: pack.id, zoom: 1, cx, cz };
    return v;
  }
  function clampMapView(pack, v) {
    const b = pack.bounds;
    v.zoom = Math.max(1, Math.min(4, Number(v.zoom) || 1));
    const vw = (b.x1 - b.x0) / v.zoom, vh = (b.z1 - b.z0) / v.zoom;
    v.cx = Math.max(b.x0 + vw / 2, Math.min(b.x1 - vw / 2, v.cx));
    v.cz = Math.max(b.z0 + vh / 2, Math.min(b.z1 - vh / 2, v.cz));
    return v;
  }
  function mapProjection(canvas, pack) {
    const b = pack.bounds;
    const W = canvas.width, H = canvas.height;
    const pad = 46;
    const view = clampMapView(pack, ensureMapView(pack));
    const vw = (b.x1 - b.x0) / view.zoom, vh = (b.z1 - b.z0) / view.zoom;
    const x0 = view.cx - vw / 2, z0 = view.cz - vh / 2;
    const sc = Math.min((W - pad * 2) / vw, (H - pad * 2) / vh);
    const ox = (W - vw * sc) / 2, oz = (H - vh * sc) / 2;
    return { W, H, pad, sc, ox, oz, view, x0, z0, vw, vh, X: (x) => ox + (x - x0) * sc, Z: (z) => oz + (z - z0) * sc };
  }
  UI.resetMapView = function () {
    UI._mapView = null;
  };
  function mapMaskCanvas(pack, buf, version) {
    const key = pack.id + '|' + version;
    if (UI._mapMask && UI._mapMask.key === key) return UI._mapMask.canvas;
    const dims = FHX.revealDims(pack);
    const c = document.createElement('canvas');
    c.width = dims.cols; c.height = dims.rows;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(dims.cols, dims.rows);
    for (let i = 0; i < dims.cols * dims.rows; i++) {
      const rev = buf && buf[i];
      img.data[i * 4] = 6; img.data[i * 4 + 1] = 12; img.data[i * 4 + 2] = 18;
      img.data[i * 4 + 3] = rev ? 0 : 214;
    }
    ctx.putImageData(img, 0, 0);
    UI._mapMask = { key, canvas: c };
    return c;
  }
  function mapHitTest(pack, px, pz) {
    const cv = UI.els.card && UI.els.card.querySelector('#fhx-map-canvas');
    if (!cv) return '';
    const pr = mapProjection(cv, pack);
    let best = '', bd = 18;
    const slice = UI.actions.slice(pack.id);
    const known = FHX.ensureKnown(slice);
    for (const id of known.sites) {
      const s = pack.sites.find((v) => v.id === id);
      if (!s) continue;
      const d = Math.hypot(pr.X(s.x) - px, pr.Z(s.z) - pz);
      if (d < bd) { bd = d; best = id; }
    }
    for (const id of known.beacons) {
      const b = pack.beacons.find((v) => v.id === id);
      if (!b) continue;
      const d = Math.hypot(pr.X(b.x) - px, pr.Z(b.z) - pz);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  UI.mapHitTest = mapHitTest;
  function drawPackMap(canvas, pack) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const pr = mapProjection(canvas, pack);
    const { W, H, sc, X, Z, view } = pr;
    const b = pack.bounds;
    const mapStyle = FHX.artFor(pack).map;
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, mapStyle.bg0);
    g.addColorStop(1, mapStyle.bg1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(180,210,225,.06)'; ctx.lineWidth = 1;
    for (let x = 0; x < W; x += 50) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y < H; y += 50) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    const slice = UI.actions.slice(pack.id);
    const buf = UI.actions.revealBuffer ? UI.actions.revealBuffer() : null;
    const version = UI.actions.exploreVersion ? UI.actions.exploreVersion() : 0;
    const isRev = (x, z) => (buf ? FHX.isRevealed(pack, buf, x, z) : true);
    if (pack.regions && pack.regions.length > 1) {
      ctx.save();
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = 'rgba(180,210,225,.12)';
      ctx.lineWidth = 1;
      for (const rg of pack.regions) {
        const rb = rg.bounds;
        ctx.strokeRect(X(rb.x0), Z(rb.z0), (rb.x1 - rb.x0) * sc, (rb.z1 - rb.z0) * sc);
      }
      ctx.restore();
    }
    if (pack.rivers && pack.rivers.length) {
      ctx.strokeStyle = 'rgba(88,156,170,.5)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const rv of pack.rivers) {
        ctx.lineWidth = Math.max(3, rv.width * sc * 0.8);
        for (let i = 0; i + 1 < rv.points.length; i++) {
          const a = rv.points[i], c = rv.points[i + 1];
          if (!isRev((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)) continue;
          ctx.beginPath(); ctx.moveTo(X(a[0]), Z(a[1])); ctx.lineTo(X(c[0]), Z(c[1])); ctx.stroke();
        }
      }
    }
    if (pack.ponds) {
      for (const p of pack.ponds) {
        if (!isRev(p.x, p.z)) continue;
        ctx.fillStyle = 'rgba(78,146,164,.46)';
        ctx.beginPath(); ctx.ellipse(X(p.x), Z(p.z), p.rx * sc, p.rz * sc, 0, 0, 6.283); ctx.fill();
      }
    }
    ctx.lineCap = 'round';
    const roadColorFor = (reg) => {
      const rb = pack.regions.find((r) => r.id === reg);
      return (rb && FHX.ART.biomes[rb.biome] && FHX.ART.biomes[rb.biome].map.road) || mapStyle.road;
    };
    for (const r of pack.roads) {
      const mx = (r.a[0] + r.b[0]) / 2, mz = (r.a[1] + r.b[1]) / 2;
      if (!(isRev(mx, mz) || isRev(r.a[0], r.a[1]) || isRev(r.b[0], r.b[1]))) continue;
      const reg = pack.regionAt(mx, mz);
      ctx.strokeStyle = roadColorFor(reg);
      ctx.lineWidth = r.extra ? 3.2 : 2.2;
      ctx.beginPath(); ctx.moveTo(X(r.a[0]), Z(r.a[1])); ctx.lineTo(X(r.b[0]), Z(r.b[1])); ctx.stroke();
    }
    for (const br of pack.bridges || []) {
      if (!isRev((br.a[0] + br.b[0]) / 2, (br.a[1] + br.b[1]) / 2)) continue;
      ctx.strokeStyle = '#e58a55'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(X(br.a[0]), Z(br.a[1])); ctx.lineTo(X(br.b[0]), Z(br.b[1])); ctx.stroke();
    }
    if (buf) {
      const mask = mapMaskCanvas(pack, buf, version);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(mask, X(b.x0), Z(b.z0), (b.x1 - b.x0) * sc, (b.z1 - b.z0) * sc);
      ctx.restore();
    }
    const known = FHX.ensureKnown(slice);
    const discovered = new Set(slice.discovered || []);
    const lit = new Set(slice.beacons || []);
    const targetId = UI.actions.objectiveId();
    if (pack.regions && pack.regions.length > 1) {
      ctx.font = '600 15px Manrope, "Noto Sans SC", sans-serif';
      ctx.textAlign = 'center';
      for (const rg of pack.regions) {
        const rb = rg.bounds;
        const cx = (rb.x0 + rb.x1) / 2, cz = (rb.z0 + rb.z1) / 2;
        if (!isRev(cx, cz)) continue;
        ctx.fillStyle = 'rgba(232,242,250,.14)';
        ctx.fillText(rg.cn, X(cx), Z(cz) - 12);
      }
    }
    const showLabels = view.zoom >= 1.45;
    ctx.font = '13px Manrope, "Noto Sans SC", sans-serif';
    ctx.textBaseline = 'middle';
    for (const id of known.sites) {
      const s = pack.sites.find((v) => v.id === id);
      if (!s) continue;
      const x = X(s.x), z = Z(s.z);
      const done = discovered.has(s.id);
      ctx.beginPath(); ctx.arc(x, z, done ? 6 : 4.5, 0, 6.283);
      ctx.fillStyle = done ? mapStyle.dot : 'rgba(230,240,248,.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,16,22,.85)'; ctx.lineWidth = 1.5; ctx.stroke();
      if (s.vista) {
        ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = done ? 'rgba(255,225,170,.9)' : 'rgba(255,225,170,.55)'; ctx.lineWidth = 1.4;
        ctx.strokeRect(-9, -9, 18, 18); ctx.restore();
      }
      if (showLabels || done || s.id === targetId) {
        ctx.fillStyle = done ? '#f4f8fb' : 'rgba(244,248,251,.62)'; ctx.textAlign = 'left';
        ctx.fillText(s.cn, x + 11, z - 1);
      }
      if (s.id === targetId) {
        ctx.strokeStyle = '#ffb26a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, z, 12 + Math.sin(performance.now() / 300) * 2, 0, 6.283); ctx.stroke();
      }
    }
    for (const id of known.beacons) {
      const bcn = pack.beacons.find((v) => v.id === id);
      if (!bcn) continue;
      const x = X(bcn.x), z = Z(bcn.z), on = lit.has(bcn.id);
      const lock = !on && UI.actions.regionLock ? UI.actions.regionLock(bcn.region) : { locked: false };
      ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = on ? '#ffc36a' : lock.locked ? 'rgba(150,168,182,.42)' : 'rgba(255,205,140,.4)';
      ctx.strokeStyle = on ? '#fff' : lock.locked ? 'rgba(170,188,200,.65)' : 'rgba(255,220,170,.7)';
      ctx.lineWidth = 2; ctx.fillRect(-8, -8, 16, 16); ctx.strokeRect(-8, -8, 16, 16); ctx.restore();
      ctx.fillStyle = on ? '#ffd596' : lock.locked ? 'rgba(170,188,200,.7)' : 'rgba(255,214,160,.65)'; ctx.textAlign = 'center';
      ctx.fillText(bcn.cn + (lock.locked ? ' · 未解锁' : ''), x, z + 20);
      if (bcn.id === targetId) {
        ctx.strokeStyle = '#ffb26a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, z, 15 + Math.sin(performance.now() / 300) * 2, 0, 6.283); ctx.stroke();
      }
    }
    const task = UI.actions.activeTask ? UI.actions.activeTask() : null;
    if (task) {
      const x = X(task.tx), z = Z(task.tz);
      ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffb26a'; ctx.fillRect(-7, -7, 14, 14);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.strokeRect(-7, -7, 14, 14);
      ctx.restore();
      ctx.fillStyle = '#ffd596'; ctx.textAlign = 'center'; ctx.fillText(task.shortCn + ' · ' + task.targetCn, x, z + 20);
    }
    const pl = UI.actions.playerPos();
    if (pl && pl.x >= b.x0 && pl.x <= b.x1 && pl.z >= b.z0 && pl.z <= b.z1) {
      const x = X(pl.x), z = Z(pl.z), h = pl.heading;
      ctx.save(); ctx.translate(x, z); ctx.rotate(-h);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4.5); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e58a55'; ctx.lineWidth = 2; ctx.stroke();
      ctx.restore();
      const grd = ctx.createRadialGradient(x, z, 0, x, z, 70);
      grd.addColorStop(0, 'rgba(255,205,150,.22)'); grd.addColorStop(1, 'rgba(255,205,150,0)');
      ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(x, z, 70, 0, 6.283); ctx.fill();
    }
    ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(200,220,234,.62)'; ctx.font = '12px Manrope, sans-serif';
    ctx.fillText('N ↑   ' + pack.en, 22, 24);
  }

  UI.discover = function (site, total, extra) {
    const d = dom.discovery;
    if (!d) return;
    dom.discIndex.textContent = `已发现 · SITE RECORDED`;
    dom.discTitle.textContent = site.cn;
    dom.discTitleEn.textContent = site.en;
    dom.discDesc.textContent = (extra || '已收入行进日志') + (site.vista ? ' · 停稳后按 V 等一场日落' : '');
    d.classList.add('show');
    clearTimeout(UI.bannerTimer);
    UI.bannerTimer = setTimeout(() => d.classList.remove('show'), 5200);
  };

  UI.setPrompt = function (prompt) {
    UI.prompt = prompt;
    const e = UI.els.prompt;
    if (!e) return;
    if (!prompt) {
      e.classList.remove('show');
      return;
    }
    const html = `<div style="display:flex;align-items:center;gap:12px;min-width:0">${prompt.key ? `<kbd>${escapeHtml(String(prompt.key))}</kbd>` : ''}<div class="fhx-prompt-copy"><b>${escapeHtml(prompt.text || '')}</b>${prompt.sub ? `<em>${escapeHtml(prompt.sub)}</em>` : ''}</div></div>`;
    if (e._html !== html) {
      e.innerHTML = html;
      e._html = html;
    }
    e.classList.toggle('alert', !!prompt.alert);
    e.classList.add('show');
  };

  UI.update = function (dt, t) {
    if (!vehicle || !dom.speedVal) return;
    const kmh = Math.abs(vehicle.forwardSpeed) * 3.6;
    dom.speedVal.textContent = String(Math.round(kmh));
    if (dom.gaugeLive) dom.gaugeLive.style.strokeDashoffset = String(100 - C(kmh / 120, 0, 1) * 100);
    const reversing = vehicle.forwardSpeed < -0.35 && (vehicle.input.brake || vehicle.brake > 0.3);
    if (dom.gearVal) dom.gearVal.textContent = reversing ? 'R' : vehicle.gear || 'H';
    if (dom.odoVal) dom.odoVal.textContent = `${(vehicle.odometer / 1000).toFixed(2)} km`;
    // 常驻按键条：高亮当前操作与驻车状态
    const ctrl = UI.els.ctrl;
    if (ctrl) {
      const inp = vehicle.input || {};
      const handOn = !!inp.hand || !!inp.tHand || (vehicle.handbrake || 0) > 0.15;
      const parking = !!vehicle.parked || handOn;
      const setOn = (node, on) => { if (node) node.classList.toggle('on', !!on); };
      setOn(ctrl.gas, inp.gas || inp.tGas || (vehicle.throttle || 0) > 0.15);
      setOn(ctrl.brake, inp.brake || inp.tBrake || (vehicle.brake || 0) > 0.15);
      setOn(ctrl.steer, inp.left || inp.right || inp.tLeft || inp.tRight || Math.abs(vehicle.steerAngle || 0) > 0.04);
      setOn(ctrl.park, parking);
      if (ctrl.hintPark) ctrl.hintPark.textContent = parking ? '驻车中' : '未驻车';
      const gearTxt = vehicle.gear === 'L' ? 'L · 低速' : 'H · 高速';
      if (ctrl.hintGear && ctrl.hintGear.textContent !== gearTxt) ctrl.hintGear.textContent = gearTxt;
      const parkChip = document.getElementById('chipPark');
      if (parkChip) {
        const key = parking ? 'on' : 'off';
        if (UI._parkChip !== key) {
          UI._parkChip = key;
          parkChip.classList.toggle('active', parking);
          parkChip.innerHTML = `<i></i>${parking ? '驻车中' : '未驻车'}`;
          parkChip.title = parking ? '手刹 / 驻车已生效' : '按空格使用手刹 / 驻车';
        }
      }
    }
    const sd = FHX.SURFACES[vehicle.surface] || FHX.SURFACES.packed;
    const ri = FHX.riskInfo ? FHX.riskInfo(vehicle.riskLevel ?? 0) : null;
    if (dom.surfaceVal) dom.surfaceVal.textContent = `${sd.cn}${ri ? ' · ' + ri.cn : ''}`;
    const pack = FHX.pack;
    if (pack) {
      const slice = FHX.save ? FHX.save.packs[pack.id] : { discovered: [], beacons: [], known: { sites: [], beacons: [] } };
      const target = UI.actions ? UI.actions.objective() : null;
      const kicker = UI.els.kicker || (UI.els.kicker = document.querySelector('.obj-kicker'));
      if (target) {
        if (kicker) {
          const beaconDone = target.kind === 'beacon' && Array.isArray(slice.beacons) && slice.beacons.includes(target.id);
          kicker.textContent = target.kind === 'task'
            ? '途中委托  ·  COMMISSION'
            : target.kind === 'beacon'
              ? beaconDone ? '已点亮信标  ·  LIT BEACON' : '已知信标  ·  开到塔下停稳按 E 点亮'
              : '当前目标  ·  TARGET';
        }
        dom.objIndex.textContent = target.kind === 'task' ? '⚑' : target.kind === 'beacon' ? '◆' : String(target.index || 0).padStart(2, '0');
        dom.objTitle.textContent = target.cn;
        dom.objTitleEn.textContent = target.en || '';
        const dx = target.x - vehicle.x, dz = target.z - vehicle.z;
        const dist = Math.hypot(dx, dz);
        dom.objDist.textContent = (dist / 1000).toFixed(2);
        const bearing = ((Math.atan2(-dx, dz) * 180) / Math.PI + 360) % 360;
        dom.objBearing.textContent = `${String(Math.round(bearing)).padStart(3, '0')}°`;
      } else {
        if (kicker) kicker.textContent = '自由探索  ·  FREE ROAM';
        dom.objIndex.textContent = '◎';
        dom.objTitle.textContent = '自由探索';
        dom.objTitleEn.textContent = 'FREE ROAM';
        dom.objDist.textContent = '—';
        dom.objBearing.textContent = '自由';
      }
      const em = dom.objIndex.nextElementSibling;
      if (em) em.textContent = '';
      const knownSites = slice.known ? slice.known.sites : [];
      const knownBeacons = slice.known ? slice.known.beacons : [];
      const pips = dom.objPips;
      if (pips) {
        const items = knownSites.map((id) => ({ id, kind: 'site' })).concat(knownBeacons.map((id) => ({ id, kind: 'beacon' })));
        const key = items.map((x) => x.kind + ':' + x.id).join('|') + '#' + (target ? target.id : '');
        if (pips._key !== key) {
          pips._key = key;
          pips.innerHTML = '';
          for (let i = 0; i < items.length; i++) pips.appendChild(el('i', 'pip'));
        }
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const done = it.kind === 'site' ? slice.discovered.includes(it.id) : slice.beacons.includes(it.id);
          pips.children[i].classList.toggle('done', done);
          pips.children[i].classList.toggle('active', !!target && target.id === it.id);
        }
      }
      if (dom.foundCount) dom.foundCount.textContent = String(slice.discovered.length || 0);
      const chip = dom.chipSurface;
      if (chip) {
        const state = vehicle.stuck ? ' · 陷车' : vehicle.slipTimer > 0 ? ' · 打滑' : '';
        const surfKey = vehicle.surface + state;
        if (UI._lastSurf !== surfKey) {
          UI._lastSurf = surfKey;
          chip.classList.toggle('active', vehicle.surface === 'ice' || vehicle.surface === 'mud' || !!vehicle.stuck || vehicle.slipTimer > 0);
          chip.innerHTML = `<i></i>${sd.cn}${state}`;
        }
      }
    }
    UI.hudAcc += dt;
    if (UI.hudAcc > 1 / 20) {
      UI.hudAcc = 0;
      drawCompass(vehicle.heading);
      drawMinimap();
      if (UI.kind === 'map') {
        const cv = UI.els.card.querySelector('#fhx-map-canvas');
        if (cv) drawPackMap(cv, pack);
      }
    }
  };

  function drawCompass(heading) {
    const ctx = compassCtx;
    if (!ctx) return;
    const W = 420, H = 64;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, span = 150, pxPerRad = 130;
    ctx.textAlign = 'center';
    ctx.font = '600 11px Manrope, sans-serif';
    const labels = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
    // 当前车头朝向对应的罗盘角（0 = 北 = -z？游戏 +z 为南向，保持与原版一致的方位感）
    const facing = ((Math.atan2(Math.sin(heading), Math.cos(heading)) * 180) / Math.PI + 360) % 360;
    for (let deg = 0; deg < 360; deg += 15) {
      let delta = ((deg - facing + 540) % 360) - 180;
      const x = cx + (delta / 180) * span;
      if (x < 30 || x > W - 30) continue;
      const major = deg % 45 === 0;
      ctx.strokeStyle = major ? 'rgba(255,236,220,.85)' : 'rgba(220,232,242,.35)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.beginPath(); ctx.moveTo(x, 16); ctx.lineTo(x, major ? 28 : 23); ctx.stroke();
      if (labels[deg]) {
        ctx.fillStyle = labels[deg] === 'N' ? '#ffb383' : 'rgba(240,246,250,.82)';
        ctx.fillText(labels[deg], x, 42);
      }
    }
    // 目标方位标记
    const target = UI.actions ? UI.actions.objective() : null;
    if (target) {
      const dx = target.x - vehicle.x, dz = target.z - vehicle.z;
      const bearing = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;
      let delta = ((bearing - facing + 540) % 360) - 180;
      const x = C(cx + (delta / 180) * span, 26, W - 26);
      ctx.fillStyle = '#ffb383';
      ctx.beginPath(); ctx.moveTo(x, 6); ctx.lineTo(x - 6, 0); ctx.lineTo(x + 6, 0); ctx.closePath(); ctx.fill();
    }
    // 未知信号：只在罗盘上画淡波纹（不画箭头、不泄露类型）
    const signals = UI.actions && UI.actions.radarSignals ? UI.actions.radarSignals() : [];
    for (let i = 0; i < signals.length; i++) {
      const sig = signals[i];
      const bearing = ((sig.bearing * 180) / Math.PI + 360) % 360;
      let delta = ((bearing - (360 - facing) + 540) % 360) - 180;
      const x = C(cx + (delta / 180) * span, 24, W - 24);
      const a = 0.16 + sig.strength * 0.3 + 0.08 * Math.sin(performance.now() / 320 + i);
      ctx.strokeStyle = `rgba(255,214,160,${a.toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(x, 52, 5 + sig.strength * 4, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(x, 52, 9 + sig.strength * 6, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    }
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cx, 10); ctx.lineTo(cx - 4, 2); ctx.lineTo(cx + 4, 2); ctx.closePath(); ctx.fill();
  }

  function drawMinimap() {
    const ctx = minimapCtx;
    if (!ctx || !FHX.field || !vehicle || !UI.actions) return;
    const S = 420, cx = S / 2, range = 190, sc = (S * 0.46) / range;
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cx, S * 0.485, 0, 6.283); ctx.clip();
    const miniStyle = FHX.artFor(FHX.pack).map;
    const bg = ctx.createRadialGradient(cx, cx, 20, cx, cx, S * 0.5);
    bg.addColorStop(0, miniStyle.minimapBg);
    bg.addColorStop(1, 'rgba(8,14,20,.96)');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, S, S);
    const vx = vehicle.x, vz = vehicle.z;
    const X = (x) => cx + (x - vx) * sc, Z = (z) => cx + (z - vz) * sc;
    const pack = FHX.pack;
    const buf = UI.actions.revealBuffer ? UI.actions.revealBuffer() : null;
    const isRev = (x, z) => (buf && pack ? FHX.isRevealed(pack, buf, x, z) : true);
    // 已探明足迹（32 m 格）
    if (buf && pack) {
      const b = pack.bounds;
      const cs = FHX.EXPLORE ? FHX.EXPLORE.CELL : 32;
      const dims = FHX.revealDims(pack);
      const i0 = Math.max(0, Math.floor((vx - range - b.x0) / cs));
      const i1 = Math.min(dims.cols - 1, Math.floor((vx + range - b.x0) / cs));
      const j0 = Math.max(0, Math.floor((vz - range - b.z0) / cs));
      const j1 = Math.min(dims.rows - 1, Math.floor((vz + range - b.z0) / cs));
      ctx.fillStyle = 'rgba(165,200,220,.085)';
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          if (!buf[j * dims.cols + i]) continue;
          const wx = b.x0 + i * cs, wz = b.z0 + j * cs;
          ctx.fillRect(X(wx), Z(wz), cs * sc + 0.6, cs * sc + 0.6);
        }
      }
    }
    // 河道与湖（只显示已探明的片段）
    if (pack.rivers && pack.rivers.length) {
      ctx.strokeStyle = 'rgba(92,160,174,.5)'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const rv of pack.rivers) {
        ctx.lineWidth = Math.max(2, rv.width * sc * 0.7);
        for (let i = 0; i + 1 < rv.points.length; i++) {
          const a = rv.points[i], b = rv.points[i + 1];
          if (!isRev((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue;
          ctx.beginPath(); ctx.moveTo(X(a[0]), Z(a[1])); ctx.lineTo(X(b[0]), Z(b[1])); ctx.stroke();
        }
      }
    }
    if (pack.ponds) {
      ctx.fillStyle = 'rgba(80,150,166,.42)';
      for (const p of pack.ponds) {
        if (!isRev(p.x, p.z)) continue;
        ctx.beginPath(); ctx.ellipse(X(p.x), Z(p.z), p.rx * sc, p.rz * sc, 0, 0, 6.283); ctx.fill();
      }
    }
    // 路网（只画已探明区域内的路段）
    for (const r of FHX.field.roads) {
      const ax = r.ax, az = r.az, bx = r.bx, bz = r.bz;
      const mx = (ax + bx) / 2, mz = (az + bz) / 2;
      if (Math.abs(mx - vx) > range + Math.hypot(r.dx, r.dz) / 2 || Math.abs(mz - vz) > range + Math.hypot(r.dx, r.dz) / 2) continue;
      if (!(isRev(mx, mz) || isRev(ax, az) || isRev(bx, bz))) continue;
      ctx.strokeStyle = 'rgba(226,238,246,.42)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(X(ax), Z(az)); ctx.lineTo(X(bx), Z(bz)); ctx.stroke();
    }
    for (const br of FHX.field.bridges) {
      if (!isRev((br.ax + br.bx) / 2, (br.az + br.bz) / 2)) continue;
      ctx.strokeStyle = '#e58a55'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(X(br.ax), Z(br.az)); ctx.lineTo(X(br.bx), Z(br.bz)); ctx.stroke();
    }
    const slice = FHX.slice();
    const known = FHX.ensureKnown(slice);
    const discovered = new Set(slice.discovered);
    const lit = new Set(slice.beacons);
    const targetId = UI.actions.objectiveId();
    // 已知点位
    for (const id of known.sites) {
      const s = pack.sites.find((v) => v.id === id);
      if (!s) continue;
      const dx = s.x - vx, dz = s.z - vz;
      const dist = Math.hypot(dx, dz);
      if (dist > range * 1.05) {
        if (id !== targetId) continue;
        ctx.fillStyle = '#ffb383'; ctx.beginPath(); ctx.arc(cx + (dx / dist) * S * 0.44, cx + (dz / dist) * S * 0.44, 6, 0, 6.283); ctx.fill();
        continue;
      }
      const x = X(s.x), z = Z(s.z);
      const done = discovered.has(id);
      ctx.beginPath(); ctx.arc(x, z, done ? 5.5 : 4, 0, 6.283);
      ctx.fillStyle = done ? miniStyle.dot : 'rgba(225,236,244,.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,16,22,.8)'; ctx.lineWidth = 1.2; ctx.stroke();
      if (s.vista) {
        ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
        ctx.strokeStyle = done ? 'rgba(255,225,170,.9)' : 'rgba(255,225,170,.5)'; ctx.lineWidth = 1.2;
        ctx.strokeRect(-7, -7, 14, 14); ctx.restore();
      }
      if (id === targetId) {
        ctx.strokeStyle = '#ffb383'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, z, 10 + Math.sin(performance.now() / 280) * 1.5, 0, 6.283); ctx.stroke();
      }
    }
    // 已知信标
    for (const id of known.beacons) {
      const b = pack.beacons.find((v) => v.id === id);
      if (!b) continue;
      const dx = b.x - vx, dz = b.z - vz, dist = Math.hypot(dx, dz);
      if (dist > range * 1.05) {
        if (id !== targetId) continue;
        ctx.fillStyle = '#ffd08a'; ctx.beginPath(); ctx.arc(cx + (dx / dist) * S * 0.44, cx + (dz / dist) * S * 0.44, 6, 0, 6.283); ctx.fill();
        continue;
      }
      const x = X(b.x), z = Z(b.z), on = lit.has(id);
      ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = on ? '#ffd08a' : 'rgba(255,205,140,.4)';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeStyle = 'rgba(255,240,220,.85)'; ctx.lineWidth = 1.5; ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();
      if (id === targetId) {
        ctx.strokeStyle = '#ffb383'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, z, 11, 0, 6.283); ctx.stroke();
      }
    }
    // 活动委托目标
    const task = UI.actions.activeTask ? UI.actions.activeTask() : null;
    if (task) {
      const dx = task.tx - vx, dz = task.tz - vz, dist = Math.hypot(dx, dz);
      const k = dist > range * 1.02 ? (range * 1.02) / dist : 1;
      const x = cx + dx * sc * k, z = cx + dz * sc * k;
      ctx.save(); ctx.translate(x, z); ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffb26a'; ctx.fillRect(-6, -6, 12, 12);
      ctx.restore();
      ctx.strokeStyle = '#ffb26a'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, z, 12 + Math.sin(performance.now() / 280) * 1.5, 0, 6.283); ctx.stroke();
    }
    // 雷达未知信号：模糊光点，不给名字/类型/精确距离
    const signals = UI.actions.radarSignals ? UI.actions.radarSignals() : [];
    for (let i = 0; i < signals.length; i++) {
      const sig = signals[i];
      const dx = sig.x - vx, dz = sig.z - vz, dist = Math.hypot(dx, dz) || 1;
      const k = dist > range * 1.02 ? (range * 1.02) / dist : 1;
      const x = cx + dx * sc * k, z = cx + dz * sc * k;
      const pulse = 0.45 + 0.3 * Math.sin(performance.now() / 300 + i * 1.7);
      ctx.fillStyle = `rgba(255,220,165,${(0.22 + sig.strength * 0.35 + pulse * 0.18).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, z, 4 + sig.strength * 6, 0, 6.283); ctx.fill();
      ctx.strokeStyle = `rgba(255,225,180,${(0.16 + sig.strength * 0.28).toFixed(3)})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(x, z, 9 + sig.strength * 9, 0, 6.283); ctx.stroke();
    }
    // 玩家箭头（居中，指向车头）
    ctx.save(); ctx.translate(cx, cx); ctx.rotate(-vehicle.heading);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e58a55'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  UI.drawPackMap = drawPackMap;
})();

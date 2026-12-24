// [游戏代码] 阶段 4 日志：接触印样册（J 键 / HUD 按钮）
//
// 每次打卡由 215 存一张 320×180 JPEG 进 progress.photos；这里只负责把印样摊开看：
// 照片、地点、坐标、时间、红章。空册子显示等待第一张底片。

const journalUi = { open: false, overlay: null, gridEl: null, countEl: null };

function journalOpenUi() {
  if (!journalUi.overlay) return;
  journalUi.open = true;
  vehicle?.clearInput();
  journalUi.overlay.classList.add("show");
  journalRender();
}
function journalCloseUi() {
  if (!journalUi.open) return;
  journalUi.open = false;
  journalUi.overlay.classList.remove("show");
}
function journalToggle() {
  if (journalUi.open) journalCloseUi();
  else journalOpenUi();
}
function journalRender() {
  const grid = journalUi.gridEl;
  const progress = saveSystem.progress;
  if (!grid || !progress) return;
  const photos = [...(progress.photos || [])].reverse();
  if (journalUi.countEl) journalUi.countEl.textContent = `${photos.length} 张 · ${progress.checkIns.length} 处已打卡`;
  if (!photos.length) {
    if (grid.dataset.empty !== "1") {
      grid.dataset.empty = "1";
      grid.innerHTML = '<div class="journal-empty">印样册还是空的。<br/>去风景点按 <kbd>P</kbd> 拍一张，或开进遗迹点，第一张底片就会出现。</div>';
    }
    return;
  }
  grid.dataset.empty = "0";
  const html = photos
    .map((p) => {
      const date = new Date(p.at);
      const pad = (n) => String(n).padStart(2, "0");
      const stamp = `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
      const safe = String(p.cn || p.id).replace(/[<>&]/g, "");
      return `<figure class="journal-card">
        <div class="journal-frame"><img src="${p.image}" alt="${safe}" loading="lazy"/><i class="journal-stamp">已打卡</i></div>
        <figcaption><b>${safe}</b><span>${p.x} , ${p.z} · ${stamp}</span></figcaption>
      </figure>`;
    })
    .join("");
  if (grid.innerHTML !== html) grid.innerHTML = html;
}
function journalInstall() {
  if (journalUi.overlay || !dom.hud) return;
  injectStyle(`
.journal-overlay { position: fixed; inset: 0; z-index: 73; display: flex; align-items: center; justify-content: center; padding: 22px; background: rgba(2,6,10,.7); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .35s ease, visibility 0s linear .35s; }
.journal-overlay.show { opacity: 1; visibility: visible; pointer-events: auto; transition: opacity .35s ease, visibility 0s; }
.journal-panel { width: min(900px, 94vw); max-height: 88vh; display: flex; flex-direction: column; padding: 22px 24px 16px; border: 1px solid rgba(255,255,255,.16); border-radius: 22px; background: linear-gradient(155deg, rgba(14,26,35,.97), rgba(7,13,19,.96)); box-shadow: 0 40px 100px rgba(0,0,0,.5), inset 0 1px 0 rgba(255,255,255,.08); }
.journal-head { display: flex; align-items: baseline; gap: 12px; }
.journal-head b { font-family: var(--serif); font-weight: 300; font-size: 25px; letter-spacing: .1em; color: #fffaf2; }
.journal-head span { font-size: 9.5px; font-weight: 600; letter-spacing: .2em; color: rgba(255,250,242,.45); }
.journal-count { margin-left: auto; font-size: 11px; letter-spacing: .06em; color: var(--warm); }
.journal-grid { margin-top: 14px; padding: 6px 2px 4px; overflow: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 14px; border-top: 1px solid rgba(255,255,255,.08); }
.journal-card { margin: 0; }
.journal-frame { position: relative; aspect-ratio: 16 / 9; border-radius: 6px; overflow: hidden; border: 1px solid rgba(255,255,255,.18); background: #0a1219; box-shadow: 0 8px 22px rgba(0,0,0,.35); }
.journal-frame img { width: 100%; height: 100%; object-fit: cover; display: block; }
.journal-stamp { position: absolute; right: 6px; bottom: 6px; padding: 2px 7px; border: 1.5px solid rgba(214,96,60,.9); border-radius: 4px; transform: rotate(-9deg); font-family: var(--serif); font-style: normal; font-size: 10px; letter-spacing: .12em; color: rgba(255,120,86,.95); background: rgba(10,14,18,.55); }
.journal-card figcaption { margin-top: 6px; }
.journal-card figcaption b { display: block; font-family: var(--serif); font-weight: 500; font-size: 13.5px; letter-spacing: .06em; color: rgba(255,250,242,.92); }
.journal-card figcaption span { display: block; margin-top: 2px; font-size: 9.5px; letter-spacing: .06em; color: rgba(255,250,242,.42); font-variant-numeric: tabular-nums; }
.journal-empty { grid-column: 1 / -1; padding: 42px 12px; text-align: center; font-family: var(--serif); font-size: 14px; line-height: 2; letter-spacing: .06em; color: rgba(255,250,242,.55); }
.journal-empty kbd { margin: 0 3px; }
.journal-foot { margin-top: 12px; font-size: 11px; letter-spacing: .06em; color: rgba(255,250,242,.42); }
.journal-foot kbd { margin: 0 3px; }
`);
  const overlay = document.createElement("div");
  overlay.id = "journal-overlay";
  overlay.className = "journal-overlay";
  overlay.innerHTML = `<div class="journal-panel" role="dialog" aria-modal="true" aria-label="冰原日志">
    <div class="journal-head"><b>冰原日志</b><span>CONTACT SHEET&nbsp;&nbsp;·&nbsp;&nbsp;接触印样册</span><span class="journal-count" id="journal-count"></span></div>
    <div class="journal-grid" id="journal-grid"></div>
    <div class="journal-foot"><kbd>J</kbd> / <kbd>Esc</kbd> 收起　·　每次打卡自动留下当时的一张底片，读档后保留最近 40 张</div>
  </div>`;
  document.body.appendChild(overlay);
  overlay.addEventListener("click", (event) => {
    if (event.target === overlay) journalCloseUi();
  });
  journalUi.overlay = overlay;
  journalUi.gridEl = overlay.querySelector("#journal-grid");
  journalUi.countEl = overlay.querySelector("#journal-count");
  const actions = dom.hud.querySelector(".hud-actions");
  if (actions) {
    const button = document.createElement("button");
    button.id = "btnJournal";
    button.className = "icon-btn";
    button.type = "button";
    button.title = "冰原日志 (J)";
    button.setAttribute("aria-label", "冰原日志");
    button.innerHTML =
      '<svg viewBox="0 0 24 24" fill="none"><rect x="5" y="3.5" width="14" height="17" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M8.5 8h7M8.5 11.5h7M8.5 15h4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg><kbd>J</kbd>';
    button.addEventListener("click", (event) => (event.preventDefault(), audio?.start(), audio?.click(), journalToggle()));
    actions.appendChild(button);
  }
  const col = dom.help?.querySelector(".help-grid .help-col:last-child");
  if (col)
    col.insertAdjacentHTML(
      "beforeend",
      '<div class="keyrow"><div><kbd>J</kbd></div><span>冰原日志：接触印样册</span></div>'
    );
}

const onKeyDownJournalBase = onKeyDown;
onKeyDown = function (event) {
  if (exploreEnabled && journalUi.open) {
    if (!event.repeat && (event.code === "Escape" || event.code === "KeyJ")) {
      event.preventDefault();
      journalCloseUi();
    } else if (event.code !== "Escape") event.preventDefault();
    return;
  }
  if (
    exploreEnabled &&
    !event.repeat &&
    event.code === "KeyJ" &&
    gameState === "drive" &&
    !helpOpen &&
    !finaleOpen &&
    !garageUi.open &&
    !exploration.ceremony &&
    !(typeof mapOverlayOpen === "function" && mapOverlayOpen()) &&
    !(typeof saveMenu !== "undefined" && saveMenu.open)
  ) {
    event.preventDefault();
    audio?.click();
    journalToggle();
    return;
  }
  onKeyDownJournalBase(event);
};

const runFrameWithJournalBase = mainLoop;
mainLoop = function (time) {
  if (journalUi.open && vehicle) vehicle.clearInput();
  runFrameWithJournalBase(time);
};

const bootWithJournalBase = boot;
boot = async function () {
  await bootWithJournalBase();
  if (exploreEnabled) journalInstall();
};

const createDebugApiWithJournal = createDebugApi;
createDebugApi = function () {
  const api = createDebugApiWithJournal();
  if (!exploreEnabled) return api;
  return Object.assign(api, {
    journal: {
      open: journalOpenUi,
      close: journalCloseUi,
      isOpen: () => journalUi.open,
      count: () => saveSystem.progress?.photos?.length || 0,
    },
  });
};

(() => {
  if (window.__snapcraftSelectorLoaded) return;
  window.__snapcraftSelectorLoaded = true;

  const ext = globalThis.browser ?? globalThis.chrome;
  let activeCleanup = null;

  ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'SNAPCRAFT_INIT_SELECTOR') {
      if (activeCleanup) activeCleanup();
      activeCleanup = mountSelector(msg.options || {});
      sendResponse({ ok: true });
    }
  });

  function mountSelector(options) {
    const host = document.createElement('div');
    host.id = 'snapcraft-selector-host';
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483647;pointer-events:auto;';
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      *, *::before, *::after { box-sizing: border-box; user-select: none; }
      .root {
        position: fixed;
        inset: 0;
        cursor: crosshair;
        touch-action: none;
        font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      }
      .root.element-mode { cursor: pointer; }
      .backdrop {
        position: fixed;
        inset: 0;
        background: rgba(9, 11, 18, 0.42);
        pointer-events: none;
      }
      .selection {
        position: fixed;
        border: 1.5px solid #38bdf8;
        box-shadow: 0 0 0 99999px rgba(9, 11, 18, 0.48), 0 0 0 1px rgba(255,255,255,0.45) inset;
        background: transparent;
        display: none;
        cursor: move;
      }
      .selection.element-preview {
        border-color: #818cf8;
        background: rgba(99, 102, 241, 0.12);
        pointer-events: none;
      }
      .guide-x, .guide-y {
        position: fixed;
        pointer-events: none;
        background: rgba(56, 189, 248, 0.45);
      }
      .guide-x { left: 0; right: 0; height: 1px; }
      .guide-y { top: 0; bottom: 0; width: 1px; }
      .handle {
        position: absolute;
        width: 10px;
        height: 10px;
        background: #ffffff;
        border: 2px solid #0ea5e9;
        border-radius: 50%;
        box-shadow: 0 1px 3px rgba(0,0,0,0.4);
      }
      .handle[data-dir="nw"] { top: -5px; left: -5px; cursor: nwse-resize; }
      .handle[data-dir="n"]  { top: -5px; left: calc(50% - 5px); cursor: ns-resize; }
      .handle[data-dir="ne"] { top: -5px; right: -5px; cursor: nesw-resize; }
      .handle[data-dir="e"]  { top: calc(50% - 5px); right: -5px; cursor: ew-resize; }
      .handle[data-dir="se"] { bottom: -5px; right: -5px; cursor: nwse-resize; }
      .handle[data-dir="s"]  { bottom: -5px; left: calc(50% - 5px); cursor: ns-resize; }
      .handle[data-dir="sw"] { bottom: -5px; left: -5px; cursor: nesw-resize; }
      .handle[data-dir="w"]  { top: calc(50% - 5px); left: -5px; cursor: ew-resize; }

      .dims {
        position: fixed;
        padding: 4px 8px;
        border-radius: 6px;
        background: rgba(15, 23, 42, 0.92);
        color: #f8fafc;
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        letter-spacing: 0.02em;
        border: 1px solid rgba(255,255,255,0.14);
        box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        pointer-events: none;
        display: none;
        white-space: nowrap;
      }

      .hint-bar {
        position: fixed;
        top: 14px;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 7px 14px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.92);
        color: #e2e8f0;
        font-size: 12px;
        border: 1px solid rgba(255,255,255,0.14);
        box-shadow: 0 8px 24px rgba(0,0,0,0.35);
        backdrop-filter: blur(8px);
      }
      .mode-toggle {
        display: inline-flex;
        background: rgba(255,255,255,0.08);
        border-radius: 999px;
        padding: 2px;
        gap: 2px;
      }
      .mode-btn {
        border: none;
        background: transparent;
        color: #cbd5e1;
        font-size: 11px;
        font-weight: 600;
        padding: 4px 10px;
        border-radius: 999px;
        cursor: pointer;
      }
      .mode-btn.active {
        background: #4f46e5;
        color: #ffffff;
      }
      .kbd {
        padding: 1px 5px;
        border-radius: 4px;
        background: rgba(255,255,255,0.12);
        font-size: 11px;
        color: #f8fafc;
      }

      .toolbar {
        position: fixed;
        display: none;
        align-items: center;
        gap: 6px;
        padding: 6px;
        border-radius: 10px;
        background: rgba(15, 23, 42, 0.95);
        border: 1px solid rgba(255,255,255,0.15);
        box-shadow: 0 10px 28px rgba(0,0,0,0.4);
        backdrop-filter: blur(8px);
      }
      .tbtn {
        border: none;
        border-radius: 7px;
        padding: 6px 11px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        color: #f8fafc;
        background: rgba(255,255,255,0.1);
        transition: background 0.12s ease, transform 0.1s ease;
      }
      .tbtn:hover { background: rgba(255,255,255,0.18); }
      .tbtn:active { transform: scale(0.97); }
      .tbtn.primary { background: #4f46e5; color: #fff; }
      .tbtn.primary:hover { background: #4338ca; }
      .tbtn.success { background: #059669; color: #fff; }
      .tbtn.success:hover { background: #047857; }
    `;

    const root = document.createElement('div');
    root.className = 'root';

    const backdrop = document.createElement('div');
    backdrop.className = 'backdrop';

    const guideX = document.createElement('div');
    guideX.className = 'guide-x';
    const guideY = document.createElement('div');
    guideY.className = 'guide-y';

    const selection = document.createElement('div');
    selection.className = 'selection';
    for (const dir of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']) {
      const h = document.createElement('div');
      h.className = 'handle';
      h.dataset.dir = dir;
      selection.appendChild(h);
    }

    const dims = document.createElement('div');
    dims.className = 'dims';

    const hintBar = document.createElement('div');
    hintBar.className = 'hint-bar';
    hintBar.innerHTML = `
      <div class="mode-toggle">
        <button class="mode-btn" data-mode="region">Region</button>
        <button class="mode-btn" data-mode="element">Element</button>
      </div>
      <span class="hint-text">Drag to select • <span class="kbd">Esc</span> cancel</span>
    `;

    const toolbar = document.createElement('div');
    toolbar.className = 'toolbar';
    toolbar.innerHTML = `
      <button class="tbtn primary" data-action="editor">Edit</button>
      <button class="tbtn success" data-action="download">Save</button>
      <button class="tbtn" data-action="clipboard">Copy</button>
      <button class="tbtn" data-action="cancel">Cancel</button>
    `;

    root.append(backdrop, guideX, guideY, selection, dims, hintBar, toolbar);
    shadow.append(style, root);
    document.documentElement.appendChild(host);

    let currentMode = options.mode === 'element' && options.enableElementSnap !== false ? 'element' : 'region';
    let rect = null; // { x, y, width, height }
    let dragState = null; // { type: 'draw' | 'move' | 'resize', startX, startY, origRect, dir }

    const modeButtons = hintBar.querySelectorAll('.mode-btn');
    const hintText = hintBar.querySelector('.hint-text');

    function syncModeUI() {
      root.classList.toggle('element-mode', currentMode === 'element');
      selection.classList.toggle('element-preview', currentMode === 'element');
      for (const btn of modeButtons) {
        btn.classList.toggle('active', btn.dataset.mode === currentMode);
      }
      if (options.enableElementSnap === false) {
        hintBar.querySelector('.mode-toggle').style.display = 'none';
      }
      const makeKbd = (label) => {
        const s = document.createElement('span');
        s.className = 'kbd';
        s.textContent = label;
        return s;
      };
      if (currentMode === 'element') {
        hintText.replaceChildren(
          document.createTextNode('Click any element to capture • '),
          makeKbd('Esc'),
          document.createTextNode(' cancel')
        );
      } else {
        hintText.replaceChildren(
          document.createTextNode('Drag to select • '),
          makeKbd('Enter'),
          document.createTextNode(' capture • '),
          makeKbd('Esc'),
          document.createTextNode(' cancel')
        );
      }
    }

    function updateGuides(cx, cy) {
      const show = options.showCrosshairs !== false && currentMode === 'region' && !dragState && !rect;
      guideX.style.display = show ? 'block' : 'none';
      guideY.style.display = show ? 'block' : 'none';
      if (show) {
        guideX.style.top = `${cy}px`;
        guideY.style.left = `${cx}px`;
      }
    }

    function renderRect(r, labelPrefix = '') {
      if (!r || r.width < 2 || r.height < 2) {
        selection.style.display = 'none';
        backdrop.style.display = 'block';
        dims.style.display = 'none';
        toolbar.style.display = 'none';
        return;
      }

      backdrop.style.display = 'none';
      selection.style.display = 'block';
      selection.style.left = `${r.x}px`;
      selection.style.top = `${r.y}px`;
      selection.style.width = `${r.width}px`;
      selection.style.height = `${r.height}px`;

      for (const h of selection.querySelectorAll('.handle')) {
        h.style.display = currentMode === 'region' && !dragState ? 'block' : 'none';
      }

      if (options.showDimensions !== false) {
        dims.style.display = 'block';
        dims.textContent = `${labelPrefix}${Math.round(r.width)} × ${Math.round(r.height)} px`;
        const dimTop = r.y > 32 ? r.y - 28 : r.y + 8;
        const dimLeft = Math.min(window.innerWidth - 130, Math.max(8, r.x));
        dims.style.top = `${dimTop}px`;
        dims.style.left = `${dimLeft}px`;
      } else {
        dims.style.display = 'none';
      }

      if (currentMode === 'region' && !dragState && rect) {
        toolbar.style.display = 'flex';
        const tbWidth = 235;
        const tbTop = r.y + r.height + 48 < window.innerHeight ? r.y + r.height + 10 : Math.max(10, r.y - 46);
        const tbLeft = Math.min(window.innerWidth - tbWidth - 10, Math.max(10, r.x + r.width - tbWidth));
        toolbar.style.top = `${tbTop}px`;
        toolbar.style.left = `${tbLeft}px`;
      } else {
        toolbar.style.display = 'none';
      }
    }

    function confirmCapture(actionOverride) {
      if (!rect || rect.width < 4 || rect.height < 4) return;
      const finalRect = {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height,
        dpr: window.devicePixelRatio || 1
      };
      const modeUsed = currentMode;
      cleanup();
      ext.runtime.sendMessage({
        type: 'AREA_SELECTED',
        rect: finalRect,
        mode: modeUsed,
        actionOverride
      });
    }

    function findElementRect(x, y) {
      host.style.pointerEvents = 'none';
      const el = document.elementFromPoint(x, y);
      host.style.pointerEvents = 'auto';
      if (!el || el === document.documentElement || el === document.body) return null;
      const b = el.getBoundingClientRect();
      const clampedX = Math.max(0, b.left);
      const clampedY = Math.max(0, b.top);
      const clampedW = Math.min(window.innerWidth - clampedX, b.right - clampedX);
      const clampedH = Math.min(window.innerHeight - clampedY, b.bottom - clampedY);
      if (clampedW < 4 || clampedH < 4) return null;
      const tag = el.tagName.toLowerCase();
      return {
        rect: { x: clampedX, y: clampedY, width: clampedW, height: clampedH },
        label: `${tag} • `
      };
    }

    function onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target.closest?.('.hint-bar') || e.target.closest?.('.toolbar')) return;

      if (currentMode === 'element') {
        const hit = findElementRect(e.clientX, e.clientY);
        if (hit) {
          rect = hit.rect;
          confirmCapture();
        }
        return;
      }

      const handleDir = e.target.dataset?.dir;
      if (handleDir && rect) {
        dragState = { type: 'resize', dir: handleDir, startX: e.clientX, startY: e.clientY, origRect: { ...rect } };
        renderRect(rect);
        return;
      }

      if (e.target === selection && rect) {
        dragState = { type: 'move', startX: e.clientX, startY: e.clientY, origRect: { ...rect } };
        renderRect(rect);
        return;
      }

      rect = { x: e.clientX, y: e.clientY, width: 0, height: 0 };
      dragState = { type: 'draw', startX: e.clientX, startY: e.clientY };
      updateGuides(e.clientX, e.clientY);
      renderRect(rect);
    }

    function onPointerMove(e) {
      updateGuides(e.clientX, e.clientY);

      if (currentMode === 'element' && !dragState) {
        const hit = findElementRect(e.clientX, e.clientY);
        if (hit) {
          rect = hit.rect;
          renderRect(rect, hit.label);
        } else {
          rect = null;
          renderRect(null);
        }
        return;
      }

      if (!dragState) return;

      if (dragState.type === 'draw') {
        let dx = e.clientX - dragState.startX;
        let dy = e.clientY - dragState.startY;
        if (e.shiftKey) {
          const size = Math.max(Math.abs(dx), Math.abs(dy));
          dx = Math.sign(dx || 1) * size;
          dy = Math.sign(dy || 1) * size;
        }
        const x = Math.max(0, Math.min(dragState.startX, dragState.startX + dx));
        const y = Math.max(0, Math.min(dragState.startY, dragState.startY + dy));
        const maxX = Math.min(window.innerWidth, Math.max(dragState.startX, dragState.startX + dx));
        const maxY = Math.min(window.innerHeight, Math.max(dragState.startY, dragState.startY + dy));
        rect = { x, y, width: maxX - x, height: maxY - y };
        renderRect(rect);
      } else if (dragState.type === 'move') {
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;
        const nx = Math.max(0, Math.min(window.innerWidth - dragState.origRect.width, dragState.origRect.x + dx));
        const ny = Math.max(0, Math.min(window.innerHeight - dragState.origRect.height, dragState.origRect.y + dy));
        rect = { ...dragState.origRect, x: nx, y: ny };
        renderRect(rect);
      } else if (dragState.type === 'resize') {
        const dx = e.clientX - dragState.startX;
        const dy = e.clientY - dragState.startY;
        let { x, y, width, height } = dragState.origRect;
        const dir = dragState.dir;

        if (dir.includes('e')) width = Math.max(10, Math.min(window.innerWidth - x, width + dx));
        if (dir.includes('s')) height = Math.max(10, Math.min(window.innerHeight - y, height + dy));
        if (dir.includes('w')) {
          const nx = Math.max(0, Math.min(x + width - 10, x + dx));
          width = width + (x - nx);
          x = nx;
        }
        if (dir.includes('n')) {
          const ny = Math.max(0, Math.min(y + height - 10, y + dy));
          height = height + (y - ny);
          y = ny;
        }
        rect = { x, y, width, height };
        renderRect(rect);
      }
    }

    function onPointerUp() {
      if (!dragState) return;
      dragState = null;
      if (rect && (rect.width < 6 || rect.height < 6)) {
        rect = null;
      }
      renderRect(rect);
    }

    function onDblClick(e) {
      if (e.target === selection && rect && rect.width >= 6 && rect.height >= 6) {
        confirmCapture();
      }
    }

    function onKeyDown(e) {
      if (e.key === 'Escape') {
        e.preventDefault();
        cleanup();
      } else if (e.key === 'Enter' && rect && rect.width >= 6 && rect.height >= 6) {
        e.preventDefault();
        confirmCapture();
      }
    }

    for (const btn of modeButtons) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        currentMode = btn.dataset.mode;
        rect = null;
        dragState = null;
        renderRect(null);
        syncModeUI();
      });
    }

    toolbar.addEventListener('click', (e) => {
      const btn = e.target.closest('.tbtn');
      if (!btn) return;
      e.stopPropagation();
      const action = btn.dataset.action;
      if (action === 'cancel') {
        cleanup();
      } else {
        confirmCapture(action);
      }
    });

    root.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerUp, true);
    root.addEventListener('dblclick', onDblClick);
    window.addEventListener('keydown', onKeyDown, true);

    syncModeUI();

    function cleanup() {
      window.removeEventListener('pointermove', onPointerMove, true);
      window.removeEventListener('pointerup', onPointerUp, true);
      window.removeEventListener('pointercancel', onPointerUp, true);
      window.removeEventListener('keydown', onKeyDown, true);
      host.remove();
      if (activeCleanup === cleanup) activeCleanup = null;
    }

    return cleanup;
  }
})();

(() => {
  if (window.__snapcraftScrollerLoaded) return;
  window.__snapcraftScrollerLoaded = true;

  const ext = globalThis.browser ?? globalThis.chrome;

  let state = null;

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function nextFrame() {
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }

  function prepare(options = {}) {
    restore(); // ensure clean state

    const docEl = document.documentElement;
    const body = document.body;

    const origScrollX = window.scrollX;
    const origScrollY = window.scrollY;
    const origScrollBehavior = docEl.style.scrollBehavior;
    const origOverflow = docEl.style.overflow;

    docEl.style.scrollBehavior = 'auto';

    let styleTag = null;
    if (options.hideScrollbars !== false) {
      styleTag = document.createElement('style');
      styleTag.id = 'snapcraft-hide-scrollbars';
      styleTag.textContent = 'html, body { scrollbar-width: none !important; } html::-webkit-scrollbar, body::-webkit-scrollbar { display: none !important; }';
      docEl.appendChild(styleTag);
    }

    const totalWidth = Math.max(
      docEl.scrollWidth,
      docEl.clientWidth,
      body ? body.scrollWidth : 0
    );
    const totalHeight = Math.max(
      docEl.scrollHeight,
      docEl.clientHeight,
      body ? body.scrollHeight : 0
    );

    const onKeyDown = (e) => {
      if (e.key === 'Escape' && state) {
        state.cancelled = true;
      }
    };
    window.addEventListener('keydown', onKeyDown, true);

    state = {
      origScrollX,
      origScrollY,
      origScrollBehavior,
      origOverflow,
      styleTag,
      hiddenFixed: [],
      cancelled: false,
      onKeyDown
    };

    return {
      ok: true,
      totalWidth,
      totalHeight,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      dpr: window.devicePixelRatio || 1
    };
  }

  function hideFixedElements() {
    if (!state) return;
    const all = document.querySelectorAll('*');
    for (const el of all) {
      if (el === document.documentElement || el === document.body) continue;
      const cs = getComputedStyle(el);
      if (cs.position === 'fixed' || cs.position === 'sticky') {
        if (cs.visibility !== 'hidden') {
          state.hiddenFixed.push({ el, prevVisibility: el.style.visibility });
          el.style.visibility = 'hidden';
        }
      }
    }
  }

  async function scrollToPos(x, y, delay = 180) {
    if (!state) return { cancelled: true };
    if (state.cancelled) return { cancelled: true };

    window.scrollTo(x, y);
    await nextFrame();
    if (delay > 0) {
      await sleep(delay);
    }

    return {
      cancelled: state.cancelled,
      actualX: window.scrollX,
      actualY: window.scrollY
    };
  }

  function restore() {
    if (!state) return;
    const s = state;
    state = null;

    window.removeEventListener('keydown', s.onKeyDown, true);
    for (const item of s.hiddenFixed) {
      item.el.style.visibility = item.prevVisibility;
    }
    if (s.styleTag) {
      s.styleTag.remove();
    }
    document.documentElement.style.scrollBehavior = s.origScrollBehavior;
    document.documentElement.style.overflow = s.origOverflow;
    window.scrollTo(s.origScrollX, s.origScrollY);
  }

  ext.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg?.type?.startsWith('SNAPCRAFT_')) return;

    if (msg.type === 'SNAPCRAFT_SCROLL_PREPARE') {
      sendResponse(prepare(msg.options));
    } else if (msg.type === 'SNAPCRAFT_HIDE_FIXED') {
      hideFixedElements();
      sendResponse({ ok: true });
    } else if (msg.type === 'SNAPCRAFT_SCROLL_TO') {
      scrollToPos(msg.x, msg.y, msg.delay).then(sendResponse);
      return true;
    } else if (msg.type === 'SNAPCRAFT_SCROLL_RESTORE') {
      restore();
      sendResponse({ ok: true });
    }
  });
})();

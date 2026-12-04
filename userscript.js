// ==UserScript==
// @name         Auto RTL/LTR BiDi, Vazirmatn & AI Studio UI Fixes
// @namespace    bidi-auto-direction-fix
// @version      3.0.0
// @description  First-strong-letter BiDi directionality, Vazirmatn font strictly for Persian text, AI Studio Run settings guard, and Firefox UI performance optimizations for Google AI Studio.
// @match        https://aistudio.google.com/*
// @match        https://gemini.google.com/*
// @match        https://together.ai/*
// @match        https://*.together.ai/*
// @match        https://*.together.xyz/*
// @run-at       document-start
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @grant        GM_addStyle
// @connect      cdn.jsdelivr.net
// ==/UserScript==

(function () {
  'use strict';

  const IS_AISTUDIO = location.hostname === 'aistudio.google.com';

  // First actual Unicode letter (\p{L}): skips digits (0-9, ٠-٩, ۰-۹), signs, punctuation, whitespace, emojis.
  const FIRST_LETTER_RE = /\p{L}/u;
  const ALL_LETTERS_RE = /\p{L}/gu;
  const RTL_LETTER_RE = /[\u05D0-\u05F2\u0620-\u064A\u066E-\u06D5\u06E5-\u06E6\u06EE-\u06EF\u06FA-\u06FC\u06FF\u0710-\u074F\u0750-\u077F\u0780-\u07B1\u07C0-\u07FA\u0800-\u082D\u0840-\u085B\u0870-\u08FF\uFB1D-\uFB4F\uFB50-\uFDFF\uFE70-\uFEFF\u{10800}-\u{10FFF}\u{1E800}-\u{1E94F}\u{1EE00}-\u{1EEFF}]/u;
  const RTL_LETTER_GLOBAL_RE = /[\u05D0-\u05F2\u0620-\u064A\u066E-\u06D5\u06E5-\u06E6\u06EE-\u06EF\u06FA-\u06FC\u06FF\u0710-\u074F\u0750-\u077F\u0780-\u07B1\u07C0-\u07FA\u0800-\u082D\u0840-\u085B\u0870-\u08FF\uFB1D-\uFB4F\uFB50-\uFDFF\uFE70-\uFEFF\u{10800}-\u{10FFF}\u{1E800}-\u{1E94F}\u{1EE00}-\u{1EEFF}]/gu;

  // Persian vs. other languages detection
  const ARABIC_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\u0870-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const PERSIAN_MARKER_RE = /[\u067E\u0686\u0698\u06AF\u06A9\u06CC\u06C0\u06F0-\u06F9\u200C]/;
  const ARABIC_ONLY_RE = /[\u0629\u0643\u0649\u064A\u0660-\u0669]/;

  const FONT_FAMILY_NAME = 'VazirmatnFA';
  const ARABIC_UNICODE_RANGE = 'U+0600-06FF, U+0750-077F, U+0870-08FF, U+200C-200D, U+25CC, U+FB50-FDFF, U+FE70-FEFF';
  const VAZIR_FONT_URLS = [
    'https://cdn.jsdelivr.net/npm/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2',
    'https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/fonts/variable/Vazirmatn[wght].woff2'
  ];

  const STYLE_ID = 'userscript-bidi-auto-fix-style';
  const FONT_STYLE_ID = 'userscript-vazirmatn-font-face-style';
  const PERF_STYLE_ID = 'userscript-aistudio-perf-style';
  const PERF_PILL_ID = 'aistudio-perf-pill';
  const FAST_INPUT_OVERLAY_ID = 'aistudio-fast-input-overlay';

  const CHAT_CONTENT_SELECTOR = [
    'ms-cmark-node', 'ms-text-chunk', 'ms-chat-turn',
    'message-content', 'model-response', 'model-thoughts',
    'user-query', 'user-query-content'
  ].join(', ');

  const CSS_RULES = `
    [dir="auto"]:dir(rtl):is(*, #__bidi),
    [dir="rtl"]:is(*, #__bidi) {
      direction: rtl !important;
    }

    [dir="auto"]:dir(ltr):is(*, #__bidi),
    [dir="ltr"]:is(*, #__bidi) {
      direction: ltr !important;
    }

    /* Multi-line inputs, editables (including Gemini Quill .ql-editor), and raw newline divs */
    textarea[dir="auto"]:is(*, #__bidi),
    input[dir="auto"]:is(*, #__bidi),
    [contenteditable][dir="auto"]:is(*, #__bidi),
    [contenteditable] :is(p, div, li, h1, h2, h3, h4, h5, h6, blockquote, pre):is(*, #__bidi),
    div[dir="auto"]:not([role="button"]):not(.text-center):not([align="center"]):is(*, #__bidi) {
      unicode-bidi: plaintext !important;
      text-align: start !important;
    }

    /* Ensure Quill/contenteditable child paragraphs inherit VazirmatnFA when Persian is present */
    [contenteditable][data-bidi-fa="1"] :is(p, div, li, span):not(.google-symbols):not(.mat-icon):is(*, #__bidi) {
      font-family: inherit !important;
    }

    /* Keep Gemini code-block wrapper chrome LTR even inside RTL list items */
    code-block:is(*, #__bidi),
    code-block .code-block-decoration:is(*, #__bidi) {
      direction: ltr !important;
      text-align: left !important;
    }

    /* Code blocks: keep LTR container so code lines never reverse, apply plaintext per line */
    pre:is(*, #__bidi),
    pre code:is(*, #__bidi),
    pre code > :is(div, span.line):is(*, #__bidi) {
      direction: ltr !important;
      unicode-bidi: plaintext !important;
      text-align: start !important;
    }

    /* Inline code inside prose: isolate so tokens like C++ or x != 0 stay intact */
    code[dir="ltr"]:not(pre code):is(*, #__bidi) {
      direction: ltr !important;
      unicode-bidi: isolate !important;
    }
    code[dir="rtl"]:not(pre code):is(*, #__bidi) {
      direction: rtl !important;
      unicode-bidi: isolate !important;
    }

    /* List marker room for pure RTL lists and mixed RTL/LTR lists */
    :is(ul, ol)[dir="rtl"]:not(:has(> li[dir="ltr"])):is(*, #__bidi) {
      padding-left: 0 !important;
      padding-right: 1.75em !important;
    }

    :is(ul, ol):has(> li[dir="rtl"]):has(> li[dir="ltr"]):is(*, #__bidi) {
      padding-left: 1.75em !important;
      padding-right: 1.75em !important;
    }
  `;

  const PERF_CSS_RULES = `
    /* Disable heavy GPU compositing, blurs, shadows, and continuous animations on aistudio.google.com */
    html[data-aistudio-perf="1"] *,
    html[data-aistudio-perf="1"] *::before,
    html[data-aistudio-perf="1"] *::after {
      animation-duration: 0.001ms !important;
      animation-delay: 0s !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.001ms !important;
      transition-delay: 0s !important;
      backdrop-filter: none !important;
      -webkit-backdrop-filter: none !important;
      box-shadow: none !important;
      will-change: auto !important;
      scroll-behavior: auto !important;
    }

    /* Preserve clear boundaries for menus, dialogs, and overlays without box-shadow */
    html[data-aistudio-perf="1"] .cdk-overlay-pane > *,
    html[data-aistudio-perf="1"] [role="menu"],
    html[data-aistudio-perf="1"] [role="listbox"],
    html[data-aistudio-perf="1"] [role="dialog"] {
      outline: 1px solid rgba(128, 128, 128, 0.35) !important;
    }

    /* Kill Material ink ripples */
    html[data-aistudio-perf="1"] .mat-ripple-element,
    html[data-aistudio-perf="1"] .mdc-button__ripple,
    html[data-aistudio-perf="1"] .mdc-icon-button__ripple {
      display: none !important;
    }

    /* Turn virtualization: skip offscreen render work and collapse older turns non-destructively */
    html[data-aistudio-perf="1"] ms-chat-turn {
      content-visibility: auto;
      contain-intrinsic-size: auto 480px;
      contain: layout style;
    }

    html[data-aistudio-perf="1"] ms-chat-turn[data-aistudio-perf-hidden="1"] {
      content-visibility: hidden !important;
      contain-intrinsic-size: 0 0 !important;
      height: 0 !important;
      min-height: 0 !important;
      margin-top: 0 !important;
      margin-bottom: 0 !important;
      padding-top: 0 !important;
      padding-bottom: 0 !important;
      border-width: 0 !important;
      overflow: hidden !important;
      pointer-events: none !important;
    }

    /* Prompt input isolation without contain:size so autosizing still works */
    html[data-aistudio-perf="1"] ms-prompt-input-wrapper textarea,
    html[data-aistudio-perf="1"] ms-autosize-textarea textarea {
      contain: layout paint style !important;
    }

    /* Minimal floating pill */
    #${PERF_PILL_ID} {
      position: fixed;
      bottom: 10px;
      left: 12px;
      z-index: 2147483000;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 3px 6px;
      border-radius: 6px;
      background: #1e1f22;
      color: #e3e3e3;
      border: 1px solid #3c4043;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 11px;
      line-height: 1.2;
      direction: ltr;
      user-select: none;
    }

    #${PERF_PILL_ID} button {
      background: #2b2d31;
      color: #e3e3e3;
      border: 1px solid #45494e;
      border-radius: 4px;
      padding: 2px 6px;
      font-size: 11px;
      line-height: 1.2;
      cursor: pointer;
    }

    #${PERF_PILL_ID} button:hover {
      background: #383a40;
    }

    #${PERF_PILL_ID} button[data-active="1"] {
      background: #1b4b36;
      border-color: #2f7d5b;
      color: #d7f5e6;
    }

    /* Opt-in detached zero-lag prompt overlay */
    #${FAST_INPUT_OVERLAY_ID} {
      position: fixed;
      bottom: 44px;
      left: 12px;
      width: min(640px, calc(100vw - 24px));
      z-index: 2147483001;
      display: none;
      flex-direction: column;
      gap: 6px;
      padding: 8px;
      border-radius: 8px;
      background: #1e1f22;
      color: #e3e3e3;
      border: 1px solid #45494e;
      font-family: system-ui, -apple-system, sans-serif;
      font-size: 12px;
      direction: ltr;
    }

    #${FAST_INPUT_OVERLAY_ID}[data-open="1"] {
      display: flex;
    }

    #${FAST_INPUT_OVERLAY_ID} .aistudio-fast-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 11px;
      color: #b5bac1;
    }

    #${FAST_INPUT_OVERLAY_ID} textarea {
      width: 100%;
      min-height: 120px;
      max-height: 45vh;
      resize: vertical;
      box-sizing: border-box;
      padding: 8px;
      border-radius: 6px;
      border: 1px solid #45494e;
      background: #111214;
      color: #f2f3f5;
      font-size: 14px;
      line-height: 1.5;
      outline: none;
      unicode-bidi: plaintext;
      text-align: start;
    }

    #${FAST_INPUT_OVERLAY_ID} .aistudio-fast-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 6px;
    }

    #${FAST_INPUT_OVERLAY_ID} button {
      background: #2b2d31;
      color: #e3e3e3;
      border: 1px solid #45494e;
      border-radius: 4px;
      padding: 4px 10px;
      font-size: 12px;
      cursor: pointer;
    }

    #${FAST_INPUT_OVERLAY_ID} button.aistudio-fast-primary {
      background: #1a73e8;
      border-color: #1a73e8;
      color: #ffffff;
    }
  `;

  const IGNORED_TAGS = new Set([
    'SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'CANVAS',
    'VIDEO', 'AUDIO', 'IFRAME',
    'MAT-ICON', 'MJX-CONTAINER', 'MATH', 'MATH-BLOCK', 'MATH-INLINE'
  ]);

  const IGNORED_CLASSES = [
    'material-icons', 'material-symbols-outlined', 'material-symbols-rounded', 'material-symbols-sharp',
    'google-symbols', 'google-material-icons', 'mat-icon',
    'katex', 'MathJax', 'math-block', 'math-inline',
    'cdk-visually-hidden', 'sr-only', 'ql-clipboard',
    'aistudio-perf-ignore'
  ];

  const IGNORED_SELECTOR = [
    'script', 'style', 'noscript', 'template', 'svg', 'canvas', 'video', 'audio', 'iframe',
    'mat-icon', 'mjx-container', 'math', 'math-block', 'math-inline',
    ...IGNORED_CLASSES.map((c) => `.${c}`)
  ].join(', ');

  const INLINE_CODE_TAGS = new Set(['CODE', 'KBD', 'SAMP', 'VAR']);

  const BLOCK_BOUNDARY_TAGS = new Set([
    'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE',
    'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'CAPTION',
    'DIV', 'SECTION', 'ARTICLE', 'ASIDE', 'HEADER', 'FOOTER', 'NAV', 'MAIN',
    'DL', 'DT', 'DD', 'FIGURE', 'FIGCAPTION', 'DETAILS', 'SUMMARY', 'HR', 'FORM', 'FIELDSET'
  ]);

  const BLOCK_DESCENDANT_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, pre, table, div, section, article, aside, header, footer, nav, main, form, fieldset';

  const STRUCTURAL_TEXT_TAGS = new Set([
    'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'LI', 'UL', 'OL', 'BLOCKQUOTE',
    'TABLE', 'TR', 'TD', 'TH', 'CAPTION',
    'DT', 'DD', 'FIGCAPTION', 'SUMMARY', 'DETAILS', 'LEGEND',
    'LABEL', 'BUTTON', 'A', 'OPTION', 'OPTGROUP'
  ]);

  const WRAPPER_SKIP_TAGS = new Set(['A', 'BUTTON']);

  const NO_INSET_PRESERVE_TAGS = new Set([
    'UL', 'OL', 'LI', 'BLOCKQUOTE', 'TABLE', 'TR', 'TD', 'TH', 'CODE', 'PRE'
  ]);

  const EXPLICIT_ALIGN_TAGS = new Set([
    'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
    'LI', 'BLOCKQUOTE', 'TD', 'TH', 'DT', 'DD',
    'FIGCAPTION', 'SUMMARY', 'LABEL', 'OPTION'
  ]);

  const CONTAINER_TAGS = new Set([
    'DIV', 'SPAN', 'SECTION', 'ARTICLE', 'ASIDE', 'HEADER', 'FOOTER', 'NAV', 'MAIN'
  ]);

  const PROSE_FLOW_TAGS = new Set([
    'P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'BLOCKQUOTE',
    'TD', 'TH', 'DT', 'DD', 'FIGCAPTION', 'SUMMARY', 'LABEL',
    'A', 'BUTTON', 'OPTION', 'PRE', 'CODE',
    'SPAN', 'STRONG', 'EM', 'B', 'I', 'U', 'S', 'MARK', 'SMALL', 'SUB', 'SUP'
  ]);

  const TARGET_ROLES = new Set([
    'heading', 'listitem', 'option', 'menuitem', 'tab', 'tooltip',
    'status', 'alert', 'cell', 'gridcell', 'columnheader', 'rowheader'
  ]);

  const NON_TEXT_INPUT_TYPES = new Set([
    'hidden', 'checkbox', 'radio', 'range', 'color', 'file',
    'button', 'submit', 'reset', 'image'
  ]);

  const observedRoots = new WeakSet();
  const flipTracker = new WeakMap();
  const styledByScript = new WeakSet();
  const preservedInsets = new WeakSet();
  const dirtyElements = new Set();
  const pendingSettleNodes = new Set();
  let pendingSettleFullScan = false;
  let flushScheduled = false;
  let settleTimer = null;
  let fontFallbackCss = null;
  let gmStyleInjected = false;
  let gmFontStyleInjected = false;
  let gmPerfStyleInjected = false;

  function fetchArrayBuffer(url) {
    return new Promise((resolve, reject) => {
      const gmReq = typeof GM_xmlhttpRequest === 'function'
        ? GM_xmlhttpRequest
        : (typeof GM !== 'undefined' && typeof GM.xmlHttpRequest === 'function' ? GM.xmlHttpRequest : null);

      if (!gmReq) {
        reject(new Error('GM_xmlhttpRequest unavailable'));
        return;
      }

      gmReq({
        method: 'GET',
        url,
        responseType: 'arraybuffer',
        onload: (res) => {
          if (res.status >= 200 && res.status < 300 && res.response) {
            resolve(res.response);
          } else {
            reject(new Error(`HTTP ${res.status}`));
          }
        },
        onerror: () => reject(new Error('Network error')),
        ontimeout: () => reject(new Error('Timeout'))
      });
    });
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function injectFontFaceCss(root, cssText) {
    if (!root || !cssText) return;
    const isDoc = root instanceof Document;
    const target = isDoc ? (root.head || root.documentElement) : root;
    if (!target) return;
    let style = isDoc ? root.getElementById(FONT_STYLE_ID) : root.querySelector(`#${FONT_STYLE_ID}`);
    if (style) {
      if (isDoc && root.head && style.parentElement !== root.head) {
        root.head.appendChild(style);
      }
    } else {
      style = document.createElement('style');
      style.id = FONT_STYLE_ID;
      style.textContent = cssText;
      target.appendChild(style);
    }

    if (isDoc && root.head && style.isConnected && !style.sheet && !gmFontStyleInjected && typeof GM_addStyle === 'function') {
      GM_addStyle(cssText);
      gmFontStyleInjected = true;
    }
  }

  async function loadVazirmatnFont() {
    for (let i = 0; i < VAZIR_FONT_URLS.length; i++) {
      try {
        const buffer = await fetchArrayBuffer(VAZIR_FONT_URLS[i]);
        try {
          const face = new FontFace(FONT_FAMILY_NAME, buffer, {
            style: 'normal',
            weight: '100 900',
            display: 'swap',
            unicodeRange: ARABIC_UNICODE_RANGE
          });
          await face.load();
          document.fonts.add(face);
          return;
        } catch (_xrayOrFontFaceErr) {
          const b64 = arrayBufferToBase64(buffer);
          fontFallbackCss = `
            @font-face {
              font-family: '${FONT_FAMILY_NAME}';
              src: url('data:font/woff2;base64,${b64}') format('woff2');
              font-weight: 100 900;
              font-style: normal;
              font-display: swap;
              unicode-range: ${ARABIC_UNICODE_RANGE};
            }
          `;
          injectFontFaceCss(document, fontFallbackCss);
          return;
        }
      } catch (_fetchErr) {
        // Try next mirror
      }
    }
  }

  function isPersianString(str) {
    if (!str || !ARABIC_SCRIPT_RE.test(str)) return false;
    if (PERSIAN_MARKER_RE.test(str)) return true;
    return !ARABIC_ONLY_RE.test(str);
  }

  function hasPersianText(root) {
    let hasArabicScript = false;
    let hasArabicOnly = false;
    const stack = [];
    for (let i = root.childNodes.length - 1; i >= 0; i--) {
      stack.push(root.childNodes[i]);
    }
    while (stack.length > 0) {
      const node = stack.pop();
      if (node.nodeType === Node.TEXT_NODE) {
        const val = node.nodeValue;
        if (ARABIC_SCRIPT_RE.test(val)) {
          hasArabicScript = true;
          if (PERSIAN_MARKER_RE.test(val)) return true;
          if (ARABIC_ONLY_RE.test(val)) hasArabicOnly = true;
        }
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (isIgnoredElement(node)) continue;
        for (let i = node.childNodes.length - 1; i >= 0; i--) {
          stack.push(node.childNodes[i]);
        }
      }
    }
    return hasArabicScript && !hasArabicOnly;
  }

  function applyPersianFont(el, shouldApply) {
    const inlineVal = el.style.getPropertyValue('font-family');
    const hasOverride = inlineVal.includes(FONT_FAMILY_NAME);

    if (!shouldApply) {
      if (hasOverride) {
        el.style.removeProperty('font-family');
      }
      if (el.hasAttribute('data-bidi-fa')) {
        el.removeAttribute('data-bidi-fa');
      }
      return;
    }

    if (el.isContentEditable && el.getAttribute('data-bidi-fa') !== '1') {
      el.setAttribute('data-bidi-fa', '1');
    }

    if (hasOverride) return;

    const computedFont = getComputedStyle(el).fontFamily;
    if (computedFont && computedFont.includes(FONT_FAMILY_NAME)) return;

    const stack = computedFont && computedFont.trim().length > 0
      ? `'${FONT_FAMILY_NAME}', ${computedFont}`
      : `'${FONT_FAMILY_NAME}', sans-serif`;

    el.style.setProperty('font-family', stack, 'important');
  }

  function isPerfHiddenSubtree(el) {
    return IS_AISTUDIO && el && el.nodeType === Node.ELEMENT_NODE &&
      (el.hasAttribute('data-aistudio-perf-hidden') || el.closest('[data-aistudio-perf-hidden="1"]') !== null);
  }

  function isIgnoredElement(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return true;
    if (IGNORED_TAGS.has(el.tagName)) return true;
    if (IS_AISTUDIO && el.hasAttribute('data-aistudio-perf-hidden')) return true;
    const cl = el.classList;
    if (cl && cl.length > 0) {
      for (let i = 0; i < IGNORED_CLASSES.length; i++) {
        if (cl.contains(IGNORED_CLASSES[i])) return true;
      }
    }
    return false;
  }

  function getDirectTextInfo(el) {
    let hasText = false;
    let hasNewline = false;
    for (let child = el.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === Node.TEXT_NODE) {
        const val = child.nodeValue;
        if (/\S/.test(val)) hasText = true;
        if (val.indexOf('\n') !== -1) hasNewline = true;
      }
    }
    return { hasText, hasNewline };
  }

  function createDirState() {
    return {
      firstDir: null,
      codeFallback: null,
      rtlCount: 0,
      ltrCount: 0
    };
  }

  function analyzeTextIntoState(text, inCode, state) {
    if (!text) return;
    if (inCode) {
      if (state.firstDir === null && state.codeFallback === null) {
        const m = FIRST_LETTER_RE.exec(text);
        if (m) state.codeFallback = RTL_LETTER_RE.test(m[0]) ? 'rtl' : 'ltr';
      }
      return;
    }

    if (state.firstDir === 'rtl') return;

    const firstMatch = FIRST_LETTER_RE.exec(text);
    if (!firstMatch) return;

    if (state.firstDir === null) {
      if (RTL_LETTER_RE.test(firstMatch[0])) {
        state.firstDir = 'rtl';
        return;
      }
      state.firstDir = 'ltr';
    }

    const allMatches = text.match(ALL_LETTERS_RE);
    const total = allMatches ? allMatches.length : 0;
    if (total === 0) return;

    const rtlMatches = RTL_LETTER_RE.test(text) ? text.match(RTL_LETTER_GLOBAL_RE) : null;
    const rtl = rtlMatches ? rtlMatches.length : 0;
    state.rtlCount += rtl;
    state.ltrCount += total - rtl;
  }

  function resolveDirectionState(state) {
    if (state.firstDir === 'rtl') return 'rtl';
    if (state.firstDir === 'ltr') {
      if (state.rtlCount >= 2 && state.rtlCount >= state.ltrCount) {
        return 'rtl';
      }
      return 'ltr';
    }
    return state.codeFallback;
  }

  function getFirstStrongDirection(root) {
    let isPreWs = null;
    let state = createDirState();

    function checkPreWs() {
      if (isPreWs === null) {
        isPreWs = root.nodeType === Node.ELEMENT_NODE &&
          getComputedStyle(root).whiteSpace.startsWith('pre');
      }
      return isPreWs;
    }

    function flushSegment() {
      const dir = resolveDirectionState(state);
      if (dir !== null) return dir;
      state = createDirState();
      return null;
    }

    function walk(node, inCode) {
      if (node.nodeType === Node.TEXT_NODE) {
        const val = node.nodeValue;
        if (val.indexOf('\n') !== -1 && checkPreWs()) {
          const parts = val.split('\n');
          for (let i = 0; i < parts.length; i++) {
            analyzeTextIntoState(parts[i], inCode, state);
            if (state.firstDir === 'rtl') return 'rtl';
            if (i < parts.length - 1) {
              const resolved = flushSegment();
              if (resolved !== null) return resolved;
            }
          }
          return null;
        }
        analyzeTextIntoState(val, inCode, state);
        return state.firstDir === 'rtl' ? 'rtl' : null;
      }

      if (node.nodeType !== Node.ELEMENT_NODE) return null;
      if (isIgnoredElement(node)) return null;

      if (node.tagName === 'BR') {
        return flushSegment();
      }

      if (BLOCK_BOUNDARY_TAGS.has(node.tagName)) {
        const before = flushSegment();
        if (before !== null) return before;

        for (let c = node.firstChild; c; c = c.nextSibling) {
          const res = walk(c, inCode);
          if (res !== null) return res;
        }
        return flushSegment();
      }

      const childInCode = inCode || INLINE_CODE_TAGS.has(node.tagName);
      for (let c = node.firstChild; c; c = c.nextSibling) {
        const res = walk(c, childInCode);
        if (res !== null) return res;
      }
      return null;
    }

    for (let c = root.firstChild; c; c = c.nextSibling) {
      const res = walk(c, false);
      if (res !== null) return res;
    }
    return resolveDirectionState(state);
  }

  function hasMixedLines(el) {
    const hasBr = el.querySelector('br') !== null;
    const hasNewline = el.textContent.indexOf('\n') !== -1;
    const isPreWs = hasNewline && getComputedStyle(el).whiteSpace.startsWith('pre');
    if (!hasBr && !isPreWs) {
      return false;
    }

    const lineStates = [createDirState()];

    function walk(node, inCode) {
      if (node.nodeType === Node.TEXT_NODE) {
        const val = node.nodeValue;
        if (isPreWs && val.indexOf('\n') !== -1) {
          const parts = val.split('\n');
          for (let i = 0; i < parts.length; i++) {
            analyzeTextIntoState(parts[i], inCode, lineStates[lineStates.length - 1]);
            if (i < parts.length - 1) lineStates.push(createDirState());
          }
        } else {
          analyzeTextIntoState(val, inCode, lineStates[lineStates.length - 1]);
        }
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return;
      if (node.tagName === 'BR') {
        lineStates.push(createDirState());
        return;
      }
      if (isIgnoredElement(node) || BLOCK_BOUNDARY_TAGS.has(node.tagName)) return;
      const childInCode = inCode || INLINE_CODE_TAGS.has(node.tagName);
      for (let c = node.firstChild; c; c = c.nextSibling) {
        walk(c, childInCode);
      }
    }

    for (let c = el.firstChild; c; c = c.nextSibling) {
      walk(c, false);
    }

    let hasRtl = false;
    let hasLtr = false;
    for (let i = 0; i < lineStates.length; i++) {
      const dir = resolveDirectionState(lineStates[i]);
      if (dir === 'rtl') hasRtl = true;
      if (dir === 'ltr') hasLtr = true;
      if (hasRtl && hasLtr) return true;
    }
    return false;
  }

  function collectLinesFromNode(node, isPreWs, lines) {
    if (node.nodeType === Node.TEXT_NODE) {
      const val = node.nodeValue;
      if (isPreWs && val.indexOf('\n') !== -1) {
        const parts = val.split('\n');
        for (let i = 0; i < parts.length; i++) {
          if (parts[i].length > 0) {
            lines[lines.length - 1].push(document.createTextNode(parts[i]));
          }
          if (i < parts.length - 1) {
            lines.push([]);
          }
        }
      } else {
        lines[lines.length - 1].push(node);
      }
      return;
    }

    if (node.nodeType !== Node.ELEMENT_NODE) return;

    if (node.tagName === 'BR') {
      lines.push([]);
      return;
    }

    if (isIgnoredElement(node)) {
      lines[lines.length - 1].push(node);
      return;
    }

    const hasNestedBreak = node.querySelector('br') !== null ||
      (isPreWs && node.textContent.indexOf('\n') !== -1);

    if (!hasNestedBreak) {
      lines[lines.length - 1].push(node);
      return;
    }

    const subLines = [[]];
    const children = Array.from(node.childNodes);
    for (let i = 0; i < children.length; i++) {
      collectLinesFromNode(children[i], isPreWs, subLines);
    }
    for (let i = 0; i < subLines.length; i++) {
      if (subLines[i].length > 0) {
        const clone = node.cloneNode(false);
        for (let j = 0; j < subLines[i].length; j++) {
          clone.appendChild(subLines[i][j]);
        }
        lines[lines.length - 1].push(clone);
      }
      if (i < subLines.length - 1) {
        lines.push([]);
      }
    }
  }

  function lineHasVisibleContent(seg) {
    return seg.some((n) =>
      (n.nodeType === Node.TEXT_NODE && /\S/.test(n.nodeValue)) ||
      (n.nodeType === Node.ELEMENT_NODE)
    );
  }

  function splitMixedLines(el, fallbackDir) {
    if (!el.closest(CHAT_CONTENT_SELECTOR)) return false;
    if (el.querySelector('[data-bidi-line]')) return true;
    if (!hasMixedLines(el)) return false;

    const isPreWs = getComputedStyle(el).whiteSpace.startsWith('pre');
    const lines = [[]];
    const children = Array.from(el.childNodes);
    for (let i = 0; i < children.length; i++) {
      if (children[i].nodeType === Node.COMMENT_NODE) continue;
      collectLinesFromNode(children[i], isPreWs, lines);
    }

    let firstNonEmpty = -1;
    let lastNonEmpty = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lineHasVisibleContent(lines[i])) {
        if (firstNonEmpty === -1) firstNonEmpty = i;
        lastNonEmpty = i;
      }
    }
    if (firstNonEmpty === -1 || firstNonEmpty === lastNonEmpty) return false;

    const fragment = document.createDocumentFragment();
    const isListItem = el.tagName === 'LI';

    for (let i = firstNonEmpty; i <= lastNonEmpty; i++) {
      const seg = lines[i];
      if (!lineHasVisibleContent(seg)) {
        fragment.appendChild(document.createElement('br'));
        continue;
      }

      const lineSpan = document.createElement('span');
      lineSpan.setAttribute('data-bidi-line', '1');
      for (let j = 0; j < seg.length; j++) {
        lineSpan.appendChild(seg[j]);
      }

      const lineDir = getFirstStrongDirection(lineSpan) || fallbackDir || 'ltr';
      lineSpan.setAttribute('dir', lineDir);

      if (isListItem && i === firstNonEmpty) {
        lineSpan.style.setProperty('display', 'inline', 'important');
      } else {
        lineSpan.style.setProperty('display', 'block', 'important');
        lineSpan.style.setProperty('direction', lineDir, 'important');
        lineSpan.style.setProperty('text-align', lineDir === 'rtl' ? 'right' : 'left', 'important');
      }
      lineSpan.style.setProperty('unicode-bidi', 'normal', 'important');
      applyPersianFont(lineSpan, hasPersianText(lineSpan));

      fragment.appendChild(lineSpan);
    }

    // Preserve Angular comment anchors while removing remaining non-comment nodes
    for (let child = el.firstChild; child;) {
      const next = child.nextSibling;
      if (child.nodeType !== Node.COMMENT_NODE) {
        el.removeChild(child);
      }
      child = next;
    }
    el.appendChild(fragment);
    return true;
  }

  function hasMultiLineBreaks(el) {
    if (el.querySelector('br') !== null) return true;
    if (getDirectTextInfo(el).hasNewline) {
      return getComputedStyle(el).whiteSpace.startsWith('pre');
    }
    return false;
  }

  function isIntentionallyCentered(el) {
    if (el.getAttribute('align') === 'center') return true;
    if (el.classList && el.classList.contains('text-center')) return true;
    const tag = el.tagName;
    if (tag === 'BUTTON' || el.getAttribute('role') === 'button') {
      return !(el.classList && el.classList.contains('text-left'));
    }
    if (!EXPLICIT_ALIGN_TAGS.has(tag)) {
      return getComputedStyle(el).textAlign === 'center';
    }
    return false;
  }

  function shouldPreserveLogicalInsets(el) {
    if (NO_INSET_PRESERVE_TAGS.has(el.tagName)) return false;
    if (el.closest(CHAT_CONTENT_SELECTOR)) return false;
    return true;
  }

  function clearPreservedInsets(el) {
    if (!preservedInsets.has(el)) return;
    el.style.removeProperty('padding-left');
    el.style.removeProperty('padding-right');
    el.style.removeProperty('margin-left');
    el.style.removeProperty('margin-right');
    el.style.removeProperty('left');
    el.style.removeProperty('right');
    preservedInsets.delete(el);
  }

  function applyRtlPreservingLogicalInsets(el) {
    const parent = el.parentElement;
    if (!parent || getComputedStyle(parent).direction !== 'ltr') {
      clearPreservedInsets(el);
      if (el.style.getPropertyValue('direction') !== 'rtl') {
        el.style.setProperty('direction', 'rtl', 'important');
      }
      return;
    }

    clearPreservedInsets(el);
    el.style.setProperty('direction', 'ltr', 'important');
    const before = getComputedStyle(el);
    const pl = before.paddingLeft;
    const pr = before.paddingRight;
    const ml = before.marginLeft;
    const mr = before.marginRight;
    const isPos = before.position === 'absolute' || before.position === 'fixed';
    const bLeft = isPos ? before.left : '';
    const bRight = isPos ? before.right : '';

    el.style.setProperty('direction', 'rtl', 'important');

    const pAsym = pl !== pr;
    const mAsym = ml !== mr;
    const posAsym = isPos && bLeft !== bRight;
    if (!pAsym && !mAsym && !posAsym) return;

    const after = getComputedStyle(el);
    let locked = false;

    if (pAsym && after.paddingLeft === pr && after.paddingRight === pl) {
      el.style.setProperty('padding-left', pl, 'important');
      el.style.setProperty('padding-right', pr, 'important');
      locked = true;
    }
    if (mAsym && after.marginLeft === mr && after.marginRight === ml) {
      el.style.setProperty('margin-left', ml, 'important');
      el.style.setProperty('margin-right', mr, 'important');
      locked = true;
    }
    if (posAsym && after.left === bRight && after.right === bLeft) {
      el.style.setProperty('left', bLeft, 'important');
      el.style.setProperty('right', bRight, 'important');
      locked = true;
    }
    if (locked) {
      preservedInsets.add(el);
    }
  }

  function applyDirectionStyles(el, targetDir, allowSplit = false) {
    if (targetDir === 'rtl' || targetDir === 'ltr') {
      if (targetDir === 'rtl' && shouldPreserveLogicalInsets(el)) {
        if (el.style.getPropertyValue('direction') !== 'rtl' || (allowSplit && !preservedInsets.has(el))) {
          applyRtlPreservingLogicalInsets(el);
        }
      } else {
        clearPreservedInsets(el);
        if (el.style.getPropertyValue('direction') !== targetDir) {
          el.style.setProperty('direction', targetDir, 'important');
        }
      }

      const tag = el.tagName;
      if (tag === 'CODE') {
        if (el.style.getPropertyValue('unicode-bidi') !== 'isolate') {
          el.style.setProperty('unicode-bidi', 'isolate', 'important');
        }
      } else if (tag !== 'UL' && tag !== 'OL' && tag !== 'TABLE' && tag !== 'TR' && tag !== 'OPTGROUP') {
        if (allowSplit && EXPLICIT_ALIGN_TAGS.has(tag) && splitMixedLines(el, targetDir)) {
          styledByScript.add(el);
          return;
        }

        const hasBreaks = hasMultiLineBreaks(el);
        const bidiMode = hasBreaks ? 'plaintext' : 'normal';
        if (el.style.getPropertyValue('unicode-bidi') !== bidiMode) {
          el.style.setProperty('unicode-bidi', bidiMode, 'important');
        }

        if (!isIntentionallyCentered(el)) {
          let align = targetDir === 'rtl' ? 'right' : 'left';
          if (hasBreaks && !el.closest(CHAT_CONTENT_SELECTOR) && hasMixedLines(el)) {
            align = 'start';
          }
          if (el.style.getPropertyValue('text-align') !== align) {
            el.style.setProperty('text-align', align, 'important');
          }
        }
      }
      styledByScript.add(el);
    } else if (styledByScript.has(el)) {
      clearPreservedInsets(el);
      el.style.removeProperty('direction');
      el.style.removeProperty('text-align');
      el.style.removeProperty('unicode-bidi');
      styledByScript.delete(el);
    }
  }

  function safeSetDir(el, targetDir, applyInlineStyles = true, allowSplit = false) {
    const current = el.getAttribute('dir');
    if (targetDir === null) {
      if (current === 'rtl' || current === 'auto') el.removeAttribute('dir');
      if (applyInlineStyles) applyDirectionStyles(el, null, false);
      return;
    }

    if (current !== targetDir) {
      const now = performance.now();
      const record = flipTracker.get(el);
      if (record && now - record.ts < 500) {
        if (record.count >= 12) return;
        record.count += 1;
      } else {
        flipTracker.set(el, { count: 1, ts: now });
      }
      el.setAttribute('dir', targetDir);
    }

    if (applyInlineStyles) {
      applyDirectionStyles(el, targetDir, allowSplit);
    }
  }

  function isEditableRoot(el) {
    if (!el.isContentEditable) return false;
    const parent = el.parentElement;
    return !parent || !parent.isContentEditable;
  }

  function processElement(el, allowSplit = false) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE || !el.isConnected) return;
    if (el.hasAttribute('data-bidi-line')) return;
    if (isIgnoredElement(el) || isPerfHiddenSubtree(el) || el.closest(IGNORED_SELECTOR)) return;

    const tag = el.tagName;

    if (el.isContentEditable) {
      if (isEditableRoot(el)) {
        safeSetDir(el, 'auto', false);
        applyPersianFont(el, hasPersianText(el));
      }
      return;
    }

    if (tag === 'TEXTAREA') {
      safeSetDir(el, 'auto', false);
      applyPersianFont(el, isPersianString(el.value));
      return;
    }

    if (tag === 'INPUT') {
      const type = (el.getAttribute('type') || 'text').toLowerCase();
      if (!NON_TEXT_INPUT_TYPES.has(type)) {
        safeSetDir(el, 'auto', false);
        applyPersianFont(el, isPersianString(el.value));
      }
      return;
    }

    // Code blocks: BiDi handled by CSS plaintext; apply Vazirmatn to <pre> and nested <code> only if Persian exists
    if (tag === 'PRE') {
      if (el.hasAttribute('dir')) el.removeAttribute('dir');
      const persian = hasPersianText(el);
      applyPersianFont(el, persian);
      const codeEl = el.querySelector('code');
      if (codeEl) applyPersianFont(codeEl, persian);
      return;
    }
    if (el.closest('pre')) return;

    if (tag === 'CODE') {
      safeSetDir(el, getFirstStrongDirection(el), true);
      applyPersianFont(el, hasPersianText(el));
      return;
    }

    if (tag === 'SELECT') {
      const opt = el.selectedOptions && el.selectedOptions[0];
      const ref = opt || el;
      safeSetDir(el, getFirstStrongDirection(ref), true);
      applyPersianFont(el, hasPersianText(ref));
      return;
    }

    const role = el.getAttribute('role');
    if (STRUCTURAL_TEXT_TAGS.has(tag) || (role && TARGET_ROLES.has(role))) {
      // Keep interactive/role wrappers LTR when they delegate text to inner block elements (e.g., sidebar chat rows)
      if (
        (WRAPPER_SKIP_TAGS.has(tag) || (!STRUCTURAL_TEXT_TAGS.has(tag) && !el.closest(CHAT_CONTENT_SELECTOR))) &&
        !getDirectTextInfo(el).hasText &&
        el.querySelector(BLOCK_DESCENDANT_SELECTOR)
      ) {
        if (styledByScript.has(el)) safeSetDir(el, null, true);
        return;
      }

      safeSetDir(el, getFirstStrongDirection(el), true, allowSplit);
      if (tag !== 'UL' && tag !== 'OL' && tag !== 'TABLE' && tag !== 'TR' && tag !== 'OPTGROUP') {
        applyPersianFont(el, hasPersianText(el));
      }
      return;
    }

    if (CONTAINER_TAGS.has(tag)) {
      const info = getDirectTextInfo(el);
      if (tag === 'SPAN') {
        const parent = el.parentElement;
        if (parent && PROSE_FLOW_TAGS.has(parent.tagName)) return;
        if (info.hasText) {
          safeSetDir(el, getFirstStrongDirection(el), true, allowSplit);
          applyPersianFont(el, hasPersianText(el));
        }
        return;
      }

      if (info.hasText || !el.querySelector(BLOCK_DESCENDANT_SELECTOR)) {
        if (tag === 'DIV' && info.hasNewline) {
          safeSetDir(el, 'auto', false);
        } else {
          safeSetDir(el, getFirstStrongDirection(el), true, allowSplit);
        }
        applyPersianFont(el, hasPersianText(el));
      }
    }
  }

  function injectStyle(root) {
    if (!root) return;
    const isDoc = root instanceof Document;
    const target = isDoc ? (root.head || root.documentElement) : root;
    if (!target) return;
    let style = isDoc ? root.getElementById(STYLE_ID) : root.querySelector(`#${STYLE_ID}`);
    if (style) {
      if (isDoc && root.head && style.parentElement !== root.head) {
        root.head.appendChild(style);
      }
    } else {
      style = document.createElement('style');
      style.id = STYLE_ID;
      style.textContent = CSS_RULES;
      target.appendChild(style);
    }

    if (isDoc && root.head && style.isConnected && !style.sheet && !gmStyleInjected && typeof GM_addStyle === 'function') {
      GM_addStyle(CSS_RULES);
      gmStyleInjected = true;
    }

    if (fontFallbackCss) {
      injectFontFaceCss(root, fontFallbackCss);
    }
  }

  function scanSubtree(root, allowSplit = false) {
    if (!root) return;
    const stack = [root];
    while (stack.length > 0) {
      const node = stack.pop();
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (isIgnoredElement(node) || node.hasAttribute('data-bidi-line')) continue;
        processElement(node, allowSplit);

        if (node.shadowRoot && !observedRoots.has(node.shadowRoot)) {
          observeRoot(node.shadowRoot);
        }

        if (node.isContentEditable || node.tagName === 'PRE') continue;

        for (let i = node.children.length - 1; i >= 0; i--) {
          stack.push(node.children[i]);
        }
      } else if (node instanceof ShadowRoot || node instanceof DocumentFragment) {
        for (let i = node.children.length - 1; i >= 0; i--) {
          stack.push(node.children[i]);
        }
      }
    }
  }

  function queueWithAncestors(el) {
    let curr = el;
    let depth = 0;
    while (curr && curr.nodeType === Node.ELEMENT_NODE && depth < 10) {
      if (curr.tagName === 'BODY' || curr.tagName === 'HTML') break;
      if (isPerfHiddenSubtree(curr)) return;
      dirtyElements.add(curr);
      curr = curr.parentElement;
      depth += 1;
    }
  }

  function scheduleSettleScan(full = false, targetNode = null) {
    if (full) {
      pendingSettleFullScan = true;
    } else if (targetNode && targetNode.nodeType === Node.ELEMENT_NODE && !isPerfHiddenSubtree(targetNode)) {
      pendingSettleNodes.add(targetNode);
    }

    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = setTimeout(() => {
      settleTimer = null;
      injectStyle(document);
      const doFull = pendingSettleFullScan || pendingSettleNodes.size > 25;
      const nodes = Array.from(pendingSettleNodes);
      pendingSettleFullScan = false;
      pendingSettleNodes.clear();

      if (doFull) {
        if (document.body) {
          scanSubtree(document.body, true);
        }
        return;
      }

      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (!node.isConnected || isIgnoredElement(node) || isPerfHiddenSubtree(node) || node.closest(IGNORED_SELECTOR)) {
          continue;
        }
        scanSubtree(node, true);
      }
    }, 250);
  }

  function scheduleFlush() {
    if (flushScheduled) return;
    flushScheduled = true;
    const flush = () => {
      flushScheduled = false;
      const batch = Array.from(dirtyElements);
      dirtyElements.clear();
      for (let i = 0; i < batch.length; i++) {
        processElement(batch[i], false);
      }
    };
    if (document.hidden) {
      setTimeout(flush, 50);
    } else {
      requestAnimationFrame(flush);
    }
  }

  function observeRoot(root) {
    if (!root || observedRoots.has(root)) return;
    observedRoots.add(root);
    injectStyle(root);

    const observer = new MutationObserver((mutations) => {
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (m.type === 'characterData') {
          const parent = m.target.parentElement;
          if (parent && !isPerfHiddenSubtree(parent) && !parent.closest(IGNORED_SELECTOR)) {
            queueWithAncestors(parent);
            scheduleSettleScan(false, parent.closest(CHAT_CONTENT_SELECTOR) || parent);
          }
        } else if (m.type === 'attributes') {
          const target = m.target;
          if (
            target.nodeType === Node.ELEMENT_NODE &&
            !isPerfHiddenSubtree(target) &&
            !target.closest(IGNORED_SELECTOR)
          ) {
            dirtyElements.add(target);
            if (m.attributeName === 'contenteditable') {
              scheduleSettleScan(false, target);
            }
          }
        } else if (m.type === 'childList') {
          const target = m.target;
          if (
            target.nodeType === Node.ELEMENT_NODE &&
            !isPerfHiddenSubtree(target) &&
            !target.closest(IGNORED_SELECTOR)
          ) {
            queueWithAncestors(target);
            scheduleSettleScan(false, target.closest(CHAT_CONTENT_SELECTOR) || target);
          }
          for (let j = 0; j < m.addedNodes.length; j++) {
            const added = m.addedNodes[j];
            if (added.nodeType === Node.ELEMENT_NODE && !isPerfHiddenSubtree(added) && !added.closest(IGNORED_SELECTOR)) {
              scanSubtree(added, false);
              scheduleSettleScan(false, added);
            }
          }
        }
      }
      if (dirtyElements.size > 0) scheduleFlush();
    });

    observer.observe(root, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['dir', 'contenteditable']
    });

    if (root instanceof ShadowRoot) {
      scanSubtree(root, true);
    }
  }

  // Isolated Google AI Studio module: keep Run settings panel closed across unsaved -> saved transitions
  function initRunSettingsGuard() {
    const SAVE_SETTLE_MS = 3000;
    const NAV_CLICK_WINDOW_MS = 2000;
    const MANUAL_TOGGLE_WINDOW_MS = 450;
    const CLOSE_RETRY_COOLDOWN_MS = 120;
    const MAX_AUTO_CLOSES_PER_SAVE = 5;

    let armed = false;
    let lastUrl = location.href;
    let saveTransitionAt = 0;
    let lastNavClickAt = 0;
    let lastPossibleToggleAt = 0;
    let lastAutoCloseAt = 0;
    let autoCloseCount = 0;
    let checkScheduled = false;
    let settleDisarmTimer = null;

    function getPathname(urlStr) {
      try {
        return new URL(urlStr, location.origin).pathname;
      } catch (_err) {
        return location.pathname;
      }
    }

    function isUnsavedChatUrl(urlStr) {
      const p = getPathname(urlStr);
      return p === '/' ||
        /\/prompts\/new_chat(?:\/|$)/i.test(p) ||
        /^\/(?:app\/)?prompts\/?$/i.test(p);
    }

    function isSavedChatUrl(urlStr) {
      const p = getPathname(urlStr);
      return /\/prompts\/(?!new_chat(?:\/|$))[^/?#]+/i.test(p);
    }

    function clearSettleTimer() {
      if (settleDisarmTimer) {
        clearTimeout(settleDisarmTimer);
        settleDisarmTimer = null;
      }
    }

    function disarm() {
      armed = false;
      saveTransitionAt = 0;
      autoCloseCount = 0;
      clearSettleTimer();
    }

    function schedulePostSaveDisarm() {
      clearSettleTimer();
      settleDisarmTimer = setTimeout(() => {
        settleDisarmTimer = null;
        if (!armed || !saveTransitionAt) return;
        const info = findRunSettingsPanel();
        if (!info) {
          disarm();
        }
      }, SAVE_SETTLE_MS);
    }

    function findCloseButtonInHeader(headerEl) {
      const buttons = headerEl.querySelectorAll('button, [role="button"]');
      if (buttons.length === 0) return null;

      let iconMatch = null;
      let rightmostMatch = null;
      let maxRight = -Infinity;

      for (let i = 0; i < buttons.length; i++) {
        const btn = buttons[i];
        if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') continue;
        const rect = btn.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;

        const label = [
          btn.getAttribute('aria-label') || '',
          btn.getAttribute('title') || '',
          btn.getAttribute('mattooltip') || ''
        ].join(' ').toLowerCase();

        if (/\b(close|dismiss|hide)\b/.test(label) && !/\bcode\b/.test(label)) {
          return btn;
        }

        const iconEl = btn.querySelector('mat-icon, .material-icons, .material-symbols-outlined, .material-symbols-rounded, .google-symbols');
        const iconText = iconEl ? iconEl.textContent.trim().toLowerCase() : '';
        const btnText = btn.textContent.trim().toLowerCase();

        if (!iconMatch && (iconText === 'close' || iconText === 'clear' || btnText === 'close' || btnText === '×' || btnText === '✕')) {
          iconMatch = btn;
        }

        if (rect.width <= 64 && !/\bget\s*code\b/.test(btnText) && rect.right > maxRight) {
          maxRight = rect.right;
          rightmostMatch = btn;
        }
      }

      return iconMatch || rightmostMatch;
    }

    function findRunSettingsPanel() {
      if (!document.body) return null;
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let textNode;

      while ((textNode = walker.nextNode())) {
        if (textNode.nodeValue.trim().toLowerCase() !== 'run settings') continue;
        const heading = textNode.parentElement;
        if (!heading) continue;
        if (heading.closest('button, [role="button"], a, nav, [role="tooltip"], .cdk-overlay-container, textarea, [contenteditable]')) {
          continue;
        }
        if (heading.closest(CHAT_CONTENT_SELECTOR)) continue;

        let headerRow = null;
        let closeBtn = null;
        let curr = heading.parentElement;

        while (curr && curr !== document.body && curr !== document.documentElement) {
          const rect = curr.getBoundingClientRect();
          if (rect.height > 140) break;
          const btn = findCloseButtonInHeader(curr);
          if (btn) {
            headerRow = curr;
            closeBtn = btn;
            break;
          }
          curr = curr.parentElement;
        }

        if (!headerRow || !closeBtn) continue;

        let panel = headerRow;
        while (panel && panel !== document.body && panel !== document.documentElement) {
          const rect = panel.getBoundingClientRect();
          if (
            rect.width >= 180 &&
            rect.height >= 200 &&
            rect.right > 0 &&
            rect.left < window.innerWidth - 10
          ) {
            const style = getComputedStyle(panel);
            if (
              style.display !== 'none' &&
              style.visibility !== 'hidden' &&
              panel.getAttribute('aria-hidden') !== 'true' &&
              !panel.hasAttribute('inert')
            ) {
              return { panel, heading, closeBtn };
            }
            return null;
          }
          panel = panel.parentElement;
        }
      }

      return null;
    }

    function getButtonLabel(btn) {
      return [
        btn.getAttribute('aria-label') || '',
        btn.getAttribute('title') || '',
        btn.getAttribute('mattooltip') || '',
        btn.textContent || ''
      ].join(' ').replace(/\s+/g, ' ').trim();
    }

    function isNavigationClickTarget(target) {
      if (!target || target.nodeType !== Node.ELEMENT_NODE) return false;
      const anchor = target.closest('a[href]');
      if (anchor) {
        const href = anchor.getAttribute('href') || '';
        if (href && href !== '#') return true;
      }
      if (target.closest('nav, [role="navigation"]')) return true;

      const btn = target.closest('button, [role="button"], [role="listitem"], [role="menuitem"]');
      if (!btn) return false;
      const label = getButtonLabel(btn).toLowerCase();
      if (/\b(new chat|new prompt|create prompt|my library|history)\b/.test(label)) {
        return true;
      }
      const rect = btn.getBoundingClientRect();
      if (rect.width > 0 && rect.left < 320 && rect.top > 56 && !btn.closest('textarea, [contenteditable]')) {
        return true;
      }
      return false;
    }

    function isManualOpenToggleCandidate(btn) {
      if (!btn) return { certain: false, possible: false };
      if (btn.closest('textarea, [contenteditable], form, ms-prompt-input-wrapper')) {
        return { certain: false, possible: false };
      }
      const label = getButtonLabel(btn).toLowerCase();
      if (/\b(run|send|submit|save|stop|cancel|copy|share|more)\b/.test(label) && !/run settings/.test(label)) {
        return { certain: false, possible: false };
      }
      if (/(run settings|open settings|toggle.*settings|settings panel|tune|sliders|system instructions)/.test(label)) {
        return { certain: true, possible: true };
      }
      const rect = btn.getBoundingClientRect();
      if (rect.width > 0 && rect.top < 160 && rect.left > window.innerWidth * 0.5) {
        return { certain: false, possible: true };
      }
      return { certain: false, possible: false };
    }

    function handleUrlChange(source) {
      const nextUrl = location.href;
      if (nextUrl === lastUrl) return;
      const prevUrl = lastUrl;
      lastUrl = nextUrl;

      if (!armed) return;

      if (isUnsavedChatUrl(nextUrl)) {
        disarm();
        return;
      }

      if (source === 'popstate' || (performance.now() - lastNavClickAt < NAV_CLICK_WINDOW_MS)) {
        disarm();
        return;
      }

      if (isUnsavedChatUrl(prevUrl) && isSavedChatUrl(nextUrl)) {
        saveTransitionAt = performance.now();
        schedulePostSaveDisarm();
        scheduleCheck();
      }
    }

    function checkAndEnforce() {
      checkScheduled = false;
      handleUrlChange('observer');
      if (!armed) return;

      const now = performance.now();
      const info = findRunSettingsPanel();
      if (!info) return;

      if (!saveTransitionAt && (now - lastPossibleToggleAt < MANUAL_TOGGLE_WINDOW_MS)) {
        disarm();
        return;
      }

      if (autoCloseCount >= MAX_AUTO_CLOSES_PER_SAVE) {
        disarm();
        return;
      }

      if (now - lastAutoCloseAt < CLOSE_RETRY_COOLDOWN_MS) {
        setTimeout(() => {
          if (armed) scheduleCheck();
        }, CLOSE_RETRY_COOLDOWN_MS);
        return;
      }

      lastAutoCloseAt = now;
      autoCloseCount += 1;
      info.closeBtn.click();

      if (saveTransitionAt) {
        schedulePostSaveDisarm();
      }
    }

    function scheduleCheck() {
      if (checkScheduled || !armed) return;
      checkScheduled = true;
      Promise.resolve().then(checkAndEnforce);
    }

    function patchHistoryMethod(methodName) {
      const orig = history[methodName];
      if (typeof orig !== 'function') return;
      history[methodName] = function (...args) {
        const res = orig.apply(this, args);
        handleUrlChange(methodName);
        return res;
      };
    }

    patchHistoryMethod('pushState');
    patchHistoryMethod('replaceState');

    window.addEventListener('popstate', () => {
      handleUrlChange('popstate');
    }, true);

    window.addEventListener('hashchange', () => {
      handleUrlChange('hashchange');
    }, true);

    document.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      const target = e.target;
      if (!target || target.nodeType !== Node.ELEMENT_NODE) return;

      if (isNavigationClickTarget(target)) {
        lastNavClickAt = performance.now();
      }

      const info = findRunSettingsPanel();
      if (info) {
        const clickedBtn = target.closest('button, [role="button"]');
        if (clickedBtn && (clickedBtn === info.closeBtn || info.closeBtn.contains(clickedBtn))) {
          if (isUnsavedChatUrl(location.href)) {
            armed = true;
            saveTransitionAt = 0;
            autoCloseCount = 0;
            clearSettleTimer();
          }
          return;
        }
      }

      if (armed && !info) {
        const clickedBtn = target.closest('button, [role="button"]');
        if (clickedBtn) {
          const toggleCheck = isManualOpenToggleCandidate(clickedBtn);
          if (toggleCheck.certain) {
            disarm();
          } else if (toggleCheck.possible) {
            lastPossibleToggleAt = performance.now();
          }
        }
      }
    }, true);

    const guardObserver = new MutationObserver(() => {
      if (location.href !== lastUrl) {
        handleUrlChange('observer');
      }
      if (!armed) return;
      scheduleCheck();
    });

    guardObserver.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'inert']
    });
  }

  // Isolated Google AI Studio module: Firefox UI performance optimizations
  function initAiStudioPerf() {
    const PERF_STORAGE_KEY = 'aistudio_perf_enabled_v1';
    const VISIBLE_TURNS_LIMIT = 6;
    const SIDEBAR_BOOT_WINDOW_MS = 10000;

    let perfEnabled = true;
    try {
      const saved = localStorage.getItem(PERF_STORAGE_KEY);
      if (saved === '0') perfEnabled = false;
    } catch (_err) {
      // Ignore storage access restrictions
    }

    let showAllTurns = false;
    let fastInputOpen = false;
    let sidebarHandled = false;
    let sidebarAttempts = 0;
    let lastUserScrollAt = 0;
    let lastHref = location.href;
    let virtualizeScheduled = false;

    let pillEl = null;
    let perfBtn = null;
    let turnsBtn = null;
    let fastBtn = null;
    let overlayEl = null;
    let overlayTextarea = null;

    function injectPerfStyle() {
      const target = document.head || document.documentElement;
      if (!target) return;
      let style = document.getElementById(PERF_STYLE_ID);
      if (style) {
        if (document.head && style.parentElement !== document.head) {
          document.head.appendChild(style);
        }
      } else {
        style = document.createElement('style');
        style.id = PERF_STYLE_ID;
        style.textContent = PERF_CSS_RULES;
        target.appendChild(style);
      }

      if (document.head && style.isConnected && !style.sheet && !gmPerfStyleInjected && typeof GM_addStyle === 'function') {
        GM_addStyle(PERF_CSS_RULES);
        gmPerfStyleInjected = true;
      }
    }

    function applyPerfFlag() {
      if (!document.documentElement) return;
      if (perfEnabled) {
        document.documentElement.setAttribute('data-aistudio-perf', '1');
      } else {
        document.documentElement.removeAttribute('data-aistudio-perf');
      }
      if (perfBtn) {
        perfBtn.textContent = perfEnabled ? 'Perf: ON' : 'Perf: OFF';
        perfBtn.setAttribute('data-active', perfEnabled ? '1' : '0');
      }
    }

    function findSidebarCollapseButton(navbar) {
      const candidates = [];
      const navButtons = navbar.querySelectorAll('button, [role="button"]');
      for (let i = 0; i < navButtons.length; i++) candidates.push(navButtons[i]);

      const headerButtons = document.querySelectorAll('header button, mat-toolbar button, [role="banner"] button');
      for (let i = 0; i < headerButtons.length; i++) candidates.push(headerButtons[i]);

      for (let i = 0; i < candidates.length; i++) {
        const btn = candidates[i];
        if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') continue;
        const rect = btn.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) continue;

        const label = [
          btn.getAttribute('aria-label') || '',
          btn.getAttribute('title') || '',
          btn.getAttribute('mattooltip') || ''
        ].join(' ').toLowerCase();

        const iconEl = btn.querySelector('mat-icon, .material-icons, .material-symbols-outlined, .material-symbols-rounded, .google-symbols');
        const iconText = iconEl ? iconEl.textContent.trim().toLowerCase() : '';

        if (
          /(collapse|close|hide|toggle).*(menu|nav|sidebar)|(navigation menu|main menu)/.test(label) ||
          iconText === 'menu_open' ||
          iconText === 'keyboard_double_arrow_left' ||
          (iconText === 'menu' && (btn.getAttribute('aria-expanded') === 'true' || rect.left < 120))
        ) {
          return btn;
        }
      }
      return null;
    }

    function tryAutoCollapseSidebar() {
      if (!perfEnabled || sidebarHandled) return;
      if (performance.now() > SIDEBAR_BOOT_WINDOW_MS) {
        sidebarHandled = true;
        return;
      }

      const navbar = document.querySelector('ms-navbar, nav[aria-label*="navigation" i], mat-sidenav');
      if (!navbar) return;

      const rect = navbar.getBoundingClientRect();
      if (rect.width <= 120 || rect.height <= 120) {
        if (rect.width > 0 && rect.width <= 120) {
          sidebarHandled = true;
        }
        return;
      }

      const btn = findSidebarCollapseButton(navbar);
      if (!btn) return;

      sidebarAttempts += 1;
      btn.click();

      setTimeout(() => {
        const afterRect = navbar.getBoundingClientRect();
        if (afterRect.width <= 120 || afterRect.right <= 120 || sidebarAttempts >= 3) {
          sidebarHandled = true;
        }
      }, 150);
    }

    function updateTurnVirtualization() {
      virtualizeScheduled = false;
      const turns = document.querySelectorAll('ms-chat-turn');
      const total = turns.length;
      const shouldHideOlder = perfEnabled && !showAllTurns && total > VISIBLE_TURNS_LIMIT;
      const cutoff = shouldHideOlder ? total - VISIBLE_TURNS_LIMIT : 0;
      let hiddenCount = 0;

      for (let i = 0; i < total; i++) {
        const turn = turns[i];
        const hide = i < cutoff;
        const isHidden = turn.hasAttribute('data-aistudio-perf-hidden');
        if (hide) {
          hiddenCount += 1;
          if (!isHidden) {
            turn.setAttribute('data-aistudio-perf-hidden', '1');
          }
        } else if (isHidden) {
          turn.removeAttribute('data-aistudio-perf-hidden');
          scanSubtree(turn, true);
        }
      }

      if (turnsBtn) {
        if (!perfEnabled) {
          turnsBtn.textContent = 'Turns: All';
          turnsBtn.disabled = true;
          turnsBtn.setAttribute('data-active', '0');
        } else if (total <= VISIBLE_TURNS_LIMIT) {
          turnsBtn.textContent = `Turns: ${total}`;
          turnsBtn.disabled = true;
          turnsBtn.setAttribute('data-active', '0');
        } else if (showAllTurns) {
          turnsBtn.textContent = `Collapse (${total - VISIBLE_TURNS_LIMIT})`;
          turnsBtn.disabled = false;
          turnsBtn.setAttribute('data-active', '1');
        } else {
          turnsBtn.textContent = `Show +${hiddenCount} older`;
          turnsBtn.disabled = false;
          turnsBtn.setAttribute('data-active', '0');
        }
      }
    }

    function scheduleTurnVirtualization() {
      if (virtualizeScheduled) return;
      virtualizeScheduled = true;
      requestAnimationFrame(updateTurnVirtualization);
    }

    function findNativePromptInput() {
      const selectors = [
        'ms-prompt-input-wrapper textarea',
        'ms-autosize-textarea textarea',
        'textarea[aria-label*="prompt" i]',
        'textarea[placeholder*="Start typing" i]',
        'textarea[placeholder*="Type something" i]'
      ];
      for (let i = 0; i < selectors.length; i++) {
        const list = document.querySelectorAll(selectors[i]);
        for (let j = 0; j < list.length; j++) {
          const el = list[j];
          if (el.closest(`#${FAST_INPUT_OVERLAY_ID}`)) continue;
          const rect = el.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return el;
        }
      }
      const all = document.querySelectorAll('main textarea');
      for (let i = 0; i < all.length; i++) {
        const el = all[i];
        if (el.closest(`#${FAST_INPUT_OVERLAY_ID}`)) continue;
        const rect = el.getBoundingClientRect();
        if (rect.width > 80 && rect.height > 20) return el;
      }
      return null;
    }

    function syncTextToNative(text) {
      const nativeInput = findNativePromptInput();
      if (!nativeInput) return false;
      const proto = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
      if (proto && typeof proto.set === 'function') {
        proto.set.call(nativeInput, text);
      } else {
        nativeInput.value = text;
      }
      nativeInput.dispatchEvent(new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        data: text,
        inputType: 'insertText'
      }));
      nativeInput.dispatchEvent(new Event('change', { bubbles: true }));
      processElement(nativeInput, false);
      return true;
    }

    function findNativeRunButton() {
      const selectors = [
        'ms-run-button button',
        'ms-prompt-input-wrapper button[type="submit"]',
        'button[aria-label="Run"]',
        'button[aria-label*="Run prompt" i]',
        'button[aria-label*="Send" i]'
      ];
      for (let i = 0; i < selectors.length; i++) {
        const btns = document.querySelectorAll(selectors[i]);
        for (let j = 0; j < btns.length; j++) {
          const btn = btns[j];
          if (btn.closest(`#${FAST_INPUT_OVERLAY_ID}`) || btn.closest(`#${PERF_PILL_ID}`)) continue;
          if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') continue;
          const rect = btn.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0) return btn;
        }
      }
      return null;
    }

    function ensureOverlay() {
      if (overlayEl && overlayEl.isConnected) return;
      if (!document.body) return;

      overlayEl = document.createElement('div');
      overlayEl.id = FAST_INPUT_OVERLAY_ID;
      overlayEl.className = 'aistudio-perf-ignore';

      const header = document.createElement('div');
      header.className = 'aistudio-fast-header';

      const title = document.createElement('span');
      title.textContent = 'Fast Detached Input (Ctrl+Enter: Send, Esc: Sync & Close)';

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.textContent = 'Close';
      closeBtn.addEventListener('click', () => {
        if (overlayTextarea) syncTextToNative(overlayTextarea.value);
        setFastInputOpen(false);
      });

      header.appendChild(title);
      header.appendChild(closeBtn);

      overlayTextarea = document.createElement('textarea');
      overlayTextarea.setAttribute('dir', 'auto');
      overlayTextarea.setAttribute('placeholder', 'Type here with zero UI lag...');
      overlayTextarea.addEventListener('input', () => {
        applyPersianFont(overlayTextarea, isPersianString(overlayTextarea.value));
      });
      overlayTextarea.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          syncTextToNative(overlayTextarea.value);
          setFastInputOpen(false);
          return;
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
          e.preventDefault();
          sendFromOverlay();
        }
      });

      const actions = document.createElement('div');
      actions.className = 'aistudio-fast-actions';

      const syncBtn = document.createElement('button');
      syncBtn.type = 'button';
      syncBtn.textContent = 'Sync to Prompt';
      syncBtn.addEventListener('click', () => {
        syncTextToNative(overlayTextarea.value);
      });

      const sendBtn = document.createElement('button');
      sendBtn.type = 'button';
      sendBtn.className = 'aistudio-fast-primary';
      sendBtn.textContent = 'Sync & Run';
      sendBtn.addEventListener('click', () => {
        sendFromOverlay();
      });

      actions.appendChild(syncBtn);
      actions.appendChild(sendBtn);

      overlayEl.appendChild(header);
      overlayEl.appendChild(overlayTextarea);
      overlayEl.appendChild(actions);
      document.body.appendChild(overlayEl);
    }

    function sendFromOverlay() {
      if (!overlayTextarea) return;
      const text = overlayTextarea.value;
      if (!syncTextToNative(text)) return;

      requestAnimationFrame(() => {
        setTimeout(() => {
          const runBtn = findNativeRunButton();
          if (runBtn) {
            runBtn.click();
            overlayTextarea.value = '';
            applyPersianFont(overlayTextarea, false);
            setFastInputOpen(false);
          }
        }, 30);
      });
    }

    function setFastInputOpen(nextOpen) {
      fastInputOpen = nextOpen;
      if (fastBtn) {
        fastBtn.setAttribute('data-active', fastInputOpen ? '1' : '0');
      }
      if (!fastInputOpen) {
        if (overlayEl) overlayEl.removeAttribute('data-open');
        return;
      }
      ensureOverlay();
      if (!overlayEl || !overlayTextarea) return;
      const nativeInput = findNativePromptInput();
      if (nativeInput && nativeInput.value && !overlayTextarea.value) {
        overlayTextarea.value = nativeInput.value;
        applyPersianFont(overlayTextarea, isPersianString(overlayTextarea.value));
      }
      overlayEl.setAttribute('data-open', '1');
      overlayTextarea.focus();
    }

    function ensureFloatingPill() {
      if (!document.body) return;
      if (pillEl && pillEl.isConnected) return;

      pillEl = document.createElement('div');
      pillEl.id = PERF_PILL_ID;
      pillEl.className = 'aistudio-perf-ignore';

      perfBtn = document.createElement('button');
      perfBtn.type = 'button';
      perfBtn.addEventListener('click', () => {
        perfEnabled = !perfEnabled;
        try {
          localStorage.setItem(PERF_STORAGE_KEY, perfEnabled ? '1' : '0');
        } catch (_err) {
          // Ignore storage restrictions
        }
        applyPerfFlag();
        scheduleTurnVirtualization();
      });

      turnsBtn = document.createElement('button');
      turnsBtn.type = 'button';
      turnsBtn.addEventListener('click', () => {
        showAllTurns = !showAllTurns;
        scheduleTurnVirtualization();
      });

      fastBtn = document.createElement('button');
      fastBtn.type = 'button';
      fastBtn.textContent = 'Fast Input';
      fastBtn.setAttribute('data-active', fastInputOpen ? '1' : '0');
      fastBtn.addEventListener('click', () => {
        setFastInputOpen(!fastInputOpen);
      });

      pillEl.appendChild(perfBtn);
      pillEl.appendChild(turnsBtn);
      pillEl.appendChild(fastBtn);
      document.body.appendChild(pillEl);

      applyPerfFlag();
      scheduleTurnVirtualization();
    }

    function installScrollGuards() {
      const markUserScroll = (e) => {
        const t = e.target;
        if (e.type === 'keydown') {
          if (!['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'].includes(e.key)) return;
          if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT' || t.isContentEditable)) return;
        }
        lastUserScrollAt = performance.now();
      };

      window.addEventListener('wheel', markUserScroll, { capture: true, passive: true });
      window.addEventListener('touchmove', markUserScroll, { capture: true, passive: true });
      window.addEventListener('keydown', markUserScroll, { capture: true, passive: true });

      // Prevent wheel events inside scrollable prompt textareas from bubbling to chat scroller
      document.addEventListener('wheel', (e) => {
        if (!perfEnabled) return;
        const t = e.target;
        if (!t || t.nodeType !== Node.ELEMENT_NODE) return;
        if (t.tagName === 'TEXTAREA' && t.closest('ms-prompt-input-wrapper, ms-autosize-textarea')) {
          if (t.scrollHeight > t.clientHeight) {
            e.stopPropagation();
          }
        }
      }, { capture: true, passive: true });

      const origScrollIntoView = Element.prototype.scrollIntoView;
      if (typeof origScrollIntoView === 'function') {
        Element.prototype.scrollIntoView = function (...args) {
          if (
            perfEnabled &&
            performance.now() - lastUserScrollAt < 1200 &&
            this instanceof Element &&
            this.closest('ms-chat-turn, ms-autoscroll-container, .chat-session-content') &&
            !this.closest('.cdk-overlay-container, ms-navbar')
          ) {
            return;
          }
          return origScrollIntoView.apply(this, args);
        };
      }
    }

    function onDomReady() {
      injectPerfStyle();
      applyPerfFlag();
      ensureFloatingPill();
      tryAutoCollapseSidebar();
      scheduleTurnVirtualization();
    }

    injectPerfStyle();
    applyPerfFlag();
    installScrollGuards();

    if (document.body) {
      onDomReady();
    } else {
      document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
    }

    const perfObserver = new MutationObserver(() => {
      if (location.href !== lastHref) {
        lastHref = location.href;
        showAllTurns = false;
      }
      injectPerfStyle();
      ensureFloatingPill();
      tryAutoCollapseSidebar();
      scheduleTurnVirtualization();
    });

    perfObserver.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
  }

  function init() {
    if (!document.documentElement) return;
    loadVazirmatnFont();
    observeRoot(document);
    scanSubtree(document.documentElement, true);

    if (IS_AISTUDIO) {
      initRunSettingsGuard();
      initAiStudioPerf();
    }

    document.addEventListener('change', (e) => {
      if (e.target && e.target.tagName === 'SELECT') {
        processElement(e.target, false);
      }
    }, true);

    document.addEventListener('input', (e) => {
      let target = e.target;
      if (!target || target.nodeType !== Node.ELEMENT_NODE) return;
      if (IS_AISTUDIO && target.closest(`#${FAST_INPUT_OVERLAY_ID}`)) return;
      if (target.isContentEditable) {
        while (target.parentElement && target.parentElement.isContentEditable) {
          target = target.parentElement;
        }
        processElement(target, false);
        return;
      }
      if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') {
        processElement(target, false);
      }
    }, true);
  }

  if (document.documentElement) {
    init();
  } else {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  }
})();

/* PLANT project site — interactions. No build step, no dependencies beyond KaTeX.
   Paper numbers live in data.js; attention case studies in attention_data.js; the code map in codemap.js. */
(function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const D = window.PLANT_DATA;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const narrow = matchMedia("(max-width: 640px)");
  const touchUI = matchMedia("(hover: none), (pointer: coarse)");   // definitions open as a sheet; copy hints name the menu
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const press = (group, on) => $$("button", group).forEach((b) => b.setAttribute("aria-pressed", String(b === on)));
  // Runs fn once, when el first scrolls into view. Until then it waits in `pending`, so printing can run it
  // early (onPrint, if given, replaces fn there, e.g. to skip an animation).
  const pending = new Map();
  const onView = (el, fn, opts, onPrint) => {
    if (!("IntersectionObserver" in window)) return fn();
    const go = (f) => { if (!pending.has(go)) return; pending.delete(go); io.disconnect(); f(); };
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) go(fn); }), opts || { threshold: 0.25 });
    pending.set(go, onPrint || fn); io.observe(el);
  };
  // Names that must not break at their hyphen go in .nw spans (not U+2011, which breaks find-in-page and copying)
  const NW = (s) => s.replace(/\b(MIMIC-(?:III|IV)(?:-few)?|(?:Macro|Micro|Rare)-(?:F1|AUC)|Phi-3-(?:mini|small)|Llama-3\.1-8B|DeepSeek-V3|Mistral-7B|ICD-(?:9|10)(?:-(?:CM|PCS))?|Wiki10-31K|EUR-Lex|A100-80GB|Ki-67|fine-tun\w*|single-stage|label-attention|\d+-bit|\d+-year-old)\b/g, '<span class="nw">$1</span>');
  // chart legends are decoration for screen readers: the values that follow carry the words
  const legend = (items) => `<div class="legend" aria-hidden="true">${items.map(([cls, t]) => `<span><i class="${cls}"></i>${NW(t)}</span>`).join("")}</div>`;
  const redraws = {};   // charts to redraw when a results tab opens
  const grow = (root) => requestAnimationFrame(() => requestAnimationFrame(() => $$("i[data-w]", root).forEach((i) => (i.style.width = i.dataset.w + "%"))));

  /* ---------- math: a wide form, and a stacked form (data-tex-narrow) for phones and for boxes too narrow for the wide one.
     KaTeX loads after this script, so nothing else waits for it; the formulas appear when it arrives. ---------- */
  function put(el, form) {
    const tex = form === "n" ? el.dataset.texNarrow : el.dataset.tex;
    try { katex.render(tex, el, { displayMode: el.classList.contains("math-d"), throwOnError: false, trust: true, strict: false }); }
    catch (e) { el.textContent = tex; el.classList.add("tex"); }
    el.dataset.done = form;
  }
  function renderMath() {
    if (!window.katex) return;
    $$(".math").forEach((el) => {
      let form = narrow.matches && el.dataset.texNarrow ? "n" : "w";
      if (form === "w" && el.dataset.texNarrow && el.offsetParent) {   // the wide form, shrunk to 86 % at most; stacked only if it still does not fit
        if (el.dataset.done !== "w") put(el, "w");
        el.style.removeProperty("--fit");
        for (let f = 0.98; el.scrollWidth > el.clientWidth + 1 && f > 0.85; f -= 0.02) el.style.setProperty("--fit", f.toFixed(2));
        if (el.scrollWidth > el.clientWidth + 1) form = "n";
      }
      if (el.dataset.done !== form) put(el, form);
      if (el.classList.contains("math-d") && el.offsetParent) {   // shrink a display formula only as much as its box needs
        el.style.removeProperty("--fit");
        for (let f = 0.96; el.scrollWidth > el.clientWidth + 1 && f > 0.62; f -= 0.04) el.style.setProperty("--fit", f.toFixed(2));
      }
    });
  }
  function math() {
    const go = () => {
      renderMath(); scrollers();
      if (document.fonts) document.fonts.ready.then(() => { renderMath(); scrollers(); });   // re-measure in KaTeX's own fonts
    };
    if (window.katex) return go();
    const fail = () => $$(".math").forEach((el) => { if (!el.dataset.done && !el.textContent.trim()) { el.textContent = el.dataset.tex; el.classList.add("tex"); } });   // raw TeX, wrapped, where no Unicode fallback is written in
    const s = $("#katex-js"); if (!s) return;
    if (s.dataset.failed) return fail();   // it failed before this script ran
    s.addEventListener("load", go);
    s.addEventListener("error", fail);
  }

  /* ---------- chrome: nav, theme, reveal, definitions ---------- */
  function chrome() {
    // the reveal's safety net (site.css): if this script arrives after it has fired (3 s), every block stays shown
    if (performance.now() > 3000) $$(".rv").forEach((e) => e.classList.add("in"));
    document.documentElement.classList.add("js-ran");
    const nav = $("#nav"), hero = $(".hero"), bar = $("#progress"), root = document.documentElement, meta = $('meta[name="theme-color"]');
    // Sizes are read only when the layout changes (a ResizeObserver fires after layout), and scroll work runs once per
    // frame, so scrolling never forces a reflow. Nothing is measured before the first paint.
    // The close (the talk, the citation and the footer) has the hero's ground. While it is under the header, the header takes
    // the dark tokens and that ground, and so do the browser's toolbar and the canvas that shows past the end of the page.
    const coda = $("#talk.coda");
    let heroH = 0, maxScroll = 0, ticking = false, solid = null, themeColor = "", codaTop = 0, over = null;
    const setThemeColor = () => {   // the browser's toolbar takes the header's colour: the hero's over the hero and the close, the page's between
      const c = solid && !over ? cssVar("--bg") : "#07100C";
      if (meta && c && c !== themeColor) { meta.setAttribute("content", c); themeColor = c; }
    };
    // ---- round 5, item 18 part B: on short screens (a phone held sideways, high zoom) the header hides while reading down and
    // comes back on a scroll up; it never hides with the menu open. To revert: this block, its one call in update(), and
    // the CSS block "the header on short screens". ($("#menu"), not the later constant: update() can run before that line.)
    const shortScreen = matchMedia("(max-height: 420px)"); let lastY = 0;
    const awayOnShort = (y) => {
      if (shortScreen.matches && $("#menu").hidden) { const dy = y - lastY; if (Math.abs(dy) > 8) { nav.classList.toggle("away", dy > 0 && y > 60); lastY = y; } }
      else { nav.classList.remove("away"); lastY = y; }
    };
    // ---- end of item 18 part B
    const update = () => {
      ticking = false;
      const y = scrollY, s = heroH > 0 && y > heroH - 70, o = codaTop > 0 && y >= codaTop - 1;
      nav.classList.toggle("scrolled", y > 8);
      if (s !== solid) {   // the hero's edge is a cut too: halfway through a fade the header's text and ground are the same grey
        solid = s; nav.classList.add("cut"); nav.classList.toggle("solid", s); setThemeColor();
        requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.remove("cut")));
      }
      if (o !== over) {   // a cut, not a fade: halfway through a fade the header's text and ground are the same grey
        over = o; nav.classList.add("cut"); nav.classList.toggle("over-coda", o); root.classList.toggle("over-coda", o);
        if (o) nav.dataset.theme = "dark"; else delete nav.dataset.theme;
        setThemeColor();
        requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.remove("cut")));
      }
      awayOnShort(y);   // round 5, item 18 part B
      root.classList.toggle("at-top", y <= 0);   // overscroll at the top shows the hero's colour, not the page's
      bar.style.transform = "scaleX(" + (maxScroll > 0 ? Math.min(1, y / maxScroll) : 0) + ")";
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    const measure = () => {
      heroH = hero.offsetHeight; maxScroll = root.scrollHeight - innerHeight;
      codaTop = coda ? coda.getBoundingClientRect().top + scrollY - nav.offsetHeight : 0;   // the scroll position at which the close meets the header
      // a sticky column taller than the room under the header sticks by its foot, 24 px above the screen's bottom, so its last
      // lines are never hidden (Ablations at 1280 x 720); the others keep the CSS top. Below 921 px .sticky is not sticky.
      $$(".sticky").forEach((el) => { const room = innerHeight - nav.offsetHeight - 28 - 24; el.style.top = el.offsetHeight > room ? innerHeight - el.offsetHeight - 24 + "px" : ""; });
      update();   // in the same frame as the layout: a deep link or reload mid-page never shows light text on the light page
    };
    if ("ResizeObserver" in window) new ResizeObserver(measure).observe(document.body);   // its first callback runs after the first layout
    else measure();
    addEventListener("resize", () => requestAnimationFrame(measure));
    addEventListener("scroll", onScroll, { passive: true });
    // In-page links glide on wide screens where motion is allowed. The root has no smooth scrolling of its own, so the browser's
    // restoration after a reload or Back lands at once instead of gliding from the top.
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || reduce || innerWidth < 861 || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      root.style.scrollBehavior = "smooth";
      const off = () => { root.style.scrollBehavior = ""; removeEventListener("scrollend", off); };
      addEventListener("scrollend", off); setTimeout(off, 1500);
    });
    if (narrow.addEventListener) narrow.addEventListener("change", () => { renderMath(); scrollers(); });
    document.addEventListener("touchstart", () => {}, { passive: true });   // iOS applies :active only when a touch listener exists

    // deep links: late fonts (and the formulas re-fitted in them) can move the target after the jump; keep it aligned
    // for the first 4 s, until the reader moves
    if (location.hash.length > 1) {
      let t = null, moved = false; try { t = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) {}
      ["wheel", "touchstart", "keydown", "mousedown"].forEach((ev) => addEventListener(ev, () => (moved = true), { once: true, passive: true }));
      const align = () => { if (moved || !t) return; root.style.scrollBehavior = "auto"; t.scrollIntoView({ block: "start" }); root.style.scrollBehavior = ""; };   // instant in every engine
      if (t && document.fonts) document.fonts.ready.then(() => requestAnimationFrame(align));
      if (t && "ResizeObserver" in window) { const ro = new ResizeObserver(() => requestAnimationFrame(align)); ro.observe(document.body); setTimeout(() => ro.disconnect(), 4000); }
    }

    // theme: a switch without transitions (no frame of light text on a light page); follows the system until the reader chooses
    const themeBtn = $("#theme");
    const syncTheme = () => themeBtn.setAttribute("aria-pressed", String(root.dataset.theme === "dark"));
    syncTheme();
    const applyTheme = (t) => {
      root.classList.add("theme-flip"); root.dataset.theme = t; syncTheme(); drawDots(dotsT); setThemeColor();
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-flip")));
    };
    themeBtn.addEventListener("click", () => { const t = root.dataset.theme === "dark" ? "light" : "dark"; applyTheme(t); try { localStorage.setItem("plant-theme", t); } catch (e) {} });
    const sysDark = matchMedia("(prefers-color-scheme: dark)");
    if (sysDark.addEventListener) sysDark.addEventListener("change", (e) => { let saved = null; try { saved = localStorage.getItem("plant-theme"); } catch (err) {} if (!saved) applyTheme(e.matches ? "dark" : "light"); });

    // Under 860 px the section links move into a menu: the links that remain (hidden sections are gone), then the paper and
    // the code. It closes on a link, Escape, a tap or a click outside, Tab past its end, a 24 px scroll, or Android's back.
    const menuBtn = $("#menu-btn"), menu = $("#menu");
    menu.innerHTML = $$(".nav-links a").map((a) => `<a href="${a.getAttribute("href")}">${a.textContent}</a>`).join("") +
      '<hr><a href="https://arxiv.org/abs/2410.23066" target="_blank" rel="noopener">Paper<span class="sr"> (opens in a new tab)</span></a>' +
      '<a href="https://github.com/deb-official/plant" target="_blank" rel="noopener">Code<span class="sr"> (opens in a new tab)</span></a>';
    let menuY = 0, watcher = null;
    const setMenu = (open, refocus) => {
      menu.hidden = !open; menuBtn.setAttribute("aria-expanded", String(open));
      if (open) {
        menuY = scrollY;
        if ("CloseWatcher" in window) { try { watcher = new CloseWatcher(); watcher.onclose = () => { watcher = null; setMenu(false, true); }; } catch (e) {} }
      } else if (watcher) { const w = watcher; watcher = null; w.destroy(); }
      if (refocus) menuBtn.focus();
    };
    menuBtn.addEventListener("click", () => setMenu(menu.hidden));
    menu.addEventListener("click", (e) => {
      const a = e.target.closest("a"); if (!a) return; setMenu(false);
      const href = a.getAttribute("href"), h = href[0] === "#" && document.querySelector(href + " h2");
      if (h) { h.tabIndex = -1; setTimeout(() => h.focus({ preventScroll: true }), 0); }   // after the jump, so screen readers carry on from the section heading
    });
    menu.addEventListener("focusout", (e) => { if (!menu.hidden && !menu.contains(e.relatedTarget) && e.relatedTarget !== menuBtn) setMenu(false); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) setMenu(false, menu.contains(document.activeElement) || document.activeElement === menuBtn); });
    document.addEventListener("pointerdown", (e) => { if (!menu.hidden && !menu.contains(e.target) && !menuBtn.contains(e.target)) setMenu(false); }, true);
    addEventListener("scroll", () => { if (!menu.hidden && Math.abs(scrollY - menuY) > 24) setMenu(false); }, { passive: true });
    const wide = matchMedia("(min-width: 861px)");
    if (wide.addEventListener) wide.addEventListener("change", () => {   // the menu closes as the bar appears; a focused section link hands focus to its twin in the bar
      if (wide.matches) { const h = menu.contains(document.activeElement) && document.activeElement.getAttribute("href"); setMenu(false); if (h) { const t = $('.nav-links a[href="' + h + '"]'); if (t) t.focus(); } }
    });
    // Focus Not Obscured (WCAG 2.4.11): the header's scroll padding does not cover the phone's stage band or the stuck results
    // tab bar, and Safari ignores scroll-margin there; after a keyboard focus move, scroll the page by whatever covers the
    // focused element, plus 12 px. A fixed element (the skip link) is left alone, and so is the header with its menu, which sits
    // above the band and the tab bar (counting the menu's links as covered scrolled the page and closed the menu).
    document.addEventListener("focusin", (e) => {
      const el = e.target; if (!el.matches || !el.matches(":focus-visible") || el.closest("#nav") || getComputedStyle(el).position === "fixed") return;
      const check = () => {
        if (document.activeElement !== el) return;
        const r = el.getBoundingClientRect(); let cover = 0;
        $$("#nav, .seg-band, #res-tabs").forEach((b) => {
          if (b.contains(el)) return;
          const cs = getComputedStyle(b); if (cs.position !== "fixed" && cs.position !== "sticky") return;
          const br = b.getBoundingClientRect(); if (!br.height || br.bottom <= 0) return;
          const stuck = cs.position === "fixed" || Math.abs(br.top - parseFloat(cs.top)) < 1;
          if (stuck && br.bottom > r.top && br.top < r.bottom) cover = Math.max(cover, br.bottom - r.top + 12);
        });
        if (cover) scrollBy({ top: -cover, behavior: "auto" });
      };
      // once after the browser's own focus scroll, and once more after 260 ms: on a short screen that scroll (or this one) can
      // bring the hidden header back, and the header and the band then slide down over the element (180 ms). The second check
      // is skipped once the reader scrolls or presses a key: it must not pull the page back against the reader's own scroll.
      let took = false; const mark = () => (took = true), ev = ["wheel", "touchstart", "keydown"];
      ev.forEach((t) => addEventListener(t, mark, { capture: true, passive: true }));
      requestAnimationFrame(check);
      setTimeout(() => { ev.forEach((t) => removeEventListener(t, mark, { capture: true })); if (!took) check(); }, 260);
    });

    // definitions: hover and keyboard focus show a tooltip (CSS); on touch a tap opens a bottom sheet that closes on a
    // second tap (also on the sheet), a tap elsewhere, Escape, Android's back, or once the page has scrolled 48 px
    let openTerm = null, openY = 0, termWatcher = null;
    const closeTerm = () => {
      if (openTerm) { openTerm.classList.remove("open"); openTerm = null; }
      if (termWatcher) { const w = termWatcher; termWatcher = null; w.destroy(); }
    };
    $$(".term").forEach((el) => {
      el.tabIndex = 0;
      const s = document.createElement("span"); s.className = "sr"; s.textContent = " (" + el.dataset.def + ")"; el.appendChild(s);
      const place = () => {   // 12 px inside the window, on the side of the term that has room; on touch, the sheet goes to the top for a low term
        const r = el.getBoundingClientRect(), half = Math.min(300, innerWidth * 0.72) / 2, cx = r.left + r.width / 2;
        el.style.setProperty("--tip-dx", Math.max(12 + half - cx, Math.min(0, innerWidth - 12 - half - cx)) + "px");
        const up = r.top - Math.max(0, nav.getBoundingClientRect().bottom), down = innerHeight - r.bottom, below = !!el.closest(".stat .big");
        el.classList.toggle("tip-down", !below && up < 130 && down > up);
        el.classList.toggle("tip-up", below && down < 130 && up > down);
        el.classList.toggle("up", r.bottom > innerHeight - 140);
      };
      el.addEventListener("mouseenter", place); el.addEventListener("focus", place);
      const back = () => el.classList.remove("tip-off"); el.addEventListener("mouseleave", back); el.addEventListener("blur", back);
      el.addEventListener("keydown", (e) => { if (e.key === " " && touchUI.matches) e.preventDefault(); });   // a touch tablet's keyboard: Space does not scroll away from the sheet
      el.addEventListener("click", () => {
        if (!touchUI.matches) return;
        const was = openTerm === el; closeTerm();
        if (!was) {
          place(); el.classList.add("open"); openTerm = el; openY = scrollY;
          if ("CloseWatcher" in window) { try { termWatcher = new CloseWatcher(); termWatcher.onclose = () => { termWatcher = null; closeTerm(); }; } catch (e) {} }
        }
      });
    });
    document.addEventListener("pointerdown", (e) => { if (openTerm && !openTerm.contains(e.target)) closeTerm(); }, true);
    addEventListener("scroll", () => { if (openTerm && Math.abs(scrollY - openY) > 48) closeTerm(); }, { passive: true });
    let termW = innerWidth; addEventListener("resize", () => { if (innerWidth !== termW) { termW = innerWidth; closeTerm(); } });   // a rotation closes an open sheet: its placement belonged to the old layout
    document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; closeTerm(); $$(".term:hover,.term:focus,.home:hover,.home:focus").forEach((t) => t.classList.add("tip-off")); });
    const home = $(".home"); if (home) ["mouseleave", "blur"].forEach((ev) => home.addEventListener(ev, () => home.classList.remove("tip-off")));

    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0, rootMargin: "0px 0px 12% 0px" });
      $$(".rv").forEach((el) => io.observe(el));
      // scroll spy: the section in the middle of the screen is marked in the bar and in the menu
      const links = $$(".nav-links a, #menu a");
      const spy = new IntersectionObserver((es) => es.forEach((e) => {
        if (!e.isIntersecting) return;
        links.forEach((a) => { const on = a.getAttribute("href") === "#" + e.target.id; a.classList.toggle("on", on); if (on) a.setAttribute("aria-current", "location"); else a.removeAttribute("aria-current"); });
      }), { rootMargin: "-45% 0px -50% 0px" });
      $$("section[id]").forEach((s) => spy.observe(s));
    } else $$(".rv").forEach((el) => el.classList.add("in"));

    // Copy gives the canonical entry (each field on one line); the display wraps it to fit a phone
    let copyT = null;
    $("#copy-bib").addEventListener("click", (e) => {
      const btn = e.currentTarget, status = $("#copy-status"), pre = $("#bibtex"), text = pre.textContent.replace(/\n {4,}/g, " ");   // status: a polite live region
      const show = (b, s) => { btn.textContent = b; status.textContent = s; clearTimeout(copyT); copyT = setTimeout(() => { btn.textContent = "Copy"; status.textContent = ""; }, 2400); };
      // No async clipboard (plain http, older browsers): copy through a hidden textarea, and if even that is
      // refused, select the entry so that the reader can copy it.
      const fallback = () => {
        const ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
        document.body.appendChild(ta); ta.select();
        let ok = false; try { ok = document.execCommand("copy"); } catch (err) {}
        ta.remove(); btn.focus();
        if (ok) return show("Copied", "Copied");
        const r = document.createRange(); r.selectNodeContents(pre); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
        show("Selected", touchUI.matches ? "BibTeX selected; use Copy in the menu." : "BibTeX selected; press Ctrl+C or ⌘C to copy it.");
      };
      if (navigator.clipboard && window.isSecureContext !== false) navigator.clipboard.writeText(text).then(() => show("Copied", "Copied"), fallback);
      else fallback();
    });
  }

  /* ---------- printing: everything that normally waits to be scrolled into view is drawn first ---------- */
  function printing() {
    addEventListener("beforeprint", () => {
      [...pending].forEach(([go, f]) => go(f));
      $$(".rv").forEach((el) => el.classList.add("in"));
      $$("i[data-w]").forEach((i) => (i.style.width = i.dataset.w + "%"));   // bars, including those in closed tabs, at full length
    });
  }

  /* ---------- boxes that scroll sideways get a tab stop and a name, so the keyboard can scroll them in every browser ---------- */
  const SCROLLERS = [[".math-d", "Equation"], [".pipe-scroll", "Pipeline diagram"], [".tbl-scroll", "Table"]];
  function scrollers() {
    SCROLLERS.forEach(([sel, name]) => $$(sel).forEach((el) => {
      if (el.scrollWidth > el.clientWidth + 1) { el.tabIndex = 0; el.setAttribute("role", "region"); el.setAttribute("aria-label", (el.querySelector("caption") || {}).textContent || name); }
      else if (el.getAttribute("role") === "region") { el.removeAttribute("tabindex"); el.removeAttribute("role"); el.removeAttribute("aria-label"); }
    }));
  }
  function scrollWatch() {
    scrollers();
    let t, w0 = innerWidth;   // height-only resizes (a phone's toolbar) change no widths
    addEventListener("resize", () => { if (innerWidth === w0) return; w0 = innerWidth; clearTimeout(t); t = setTimeout(() => { renderMath(); scrollers(); }, 200); });
    // rows that scroll sideways show a fade on each side that has more (CSS .xrow, data-edge)
    const edges = (el) => {
      const upd = () => { const s = el.scrollLeft, m = el.scrollWidth - el.clientWidth; el.dataset.edge = [s > 1 ? "start" : "", s < m - 1 ? "end" : ""].join(" ").trim(); };
      el.classList.add("xrow"); el.addEventListener("scroll", upd, { passive: true });
      if ("ResizeObserver" in window) new ResizeObserver(upd).observe(el);
      upd();
    };
    $$(".tabbar, .seg:not(#demo-mode), #attn-tabs").forEach(edges);
    // keyboard focus in a sideways row: bring the button fully into view, clear of the 28 px fades (the engines' own focus
    // scroll leaves it under a fade, and the attention row's proximity snap can pull it back out of the row)
    $$(".xrow").forEach((row) => row.addEventListener("focusin", (e) => {
      const b = e.target.closest("button"); if (!b || !b.matches(":focus-visible")) return;
      const r = row.getBoundingClientRect(), br = b.getBoundingClientRect(), pad = 34;
      if (br.left >= r.left + pad && br.right <= r.right - pad) return;
      const snap = getComputedStyle(row).scrollSnapType !== "none";   // #attn-tabs: land on a snap point (chip start at the padding)
      const dx = snap || br.left < r.left + pad ? br.left - r.left - pad : br.right - r.right + pad;
      row.scrollTo({ left: row.scrollLeft + dx, behavior: "auto" });
    }));
    const bar = $("#res-tabs"), navH = $("#nav").offsetHeight;   // a soft shadow while the tab bar is stuck under the header
    if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => bar.classList.toggle("stuck", e.intersectionRatio < 1 && e.boundingClientRect.top <= navH + 1),
      { rootMargin: "-" + (navH + 1) + "px 0px 0px 0px", threshold: [1] }).observe(bar);
  }

  /* ---------- hero: label attention, random vs planted (illustration: synthetic note, hand-set weights).
     The note (one <span> per word) and the label chips are in index.html, so the box has its final size before
     this script runs; the weights below key on the words of that note. ---------- */
  // One hue per label, outside the page's colour roles (orange, teal, purple, green and grey have meanings): the three
  // colours of highlighter pens, yellow, blue and pink.
  const LABELS = [
    { code: "I50.9", name: "Heart failure", rgb: "240 222 102", w: { congestive: 1, heart: 1, failure: 1, bnp: 0.75, ef: 0.7, furosemide: 0.6, orthopnea: 0.55, jvp: 0.5, dyspnea: 0.4, diuresis: 0.4, edema: 0.4, crackles: 0.35, echo: 0.3 } },
    { code: "I48.91", name: "Atrial fibrillation", rgb: "145 212 252", w: { atrial: 1, fibrillation: 1, apixaban: 0.8, irregular: 0.65, ecg: 0.5, pulse: 0.4, rate: 0.35 } },
    { code: "E11.9", name: "Type 2 diabetes", rgb: "252 178 214", w: { diabetes: 1, mellitus: 0.9, metformin: 0.8, insulin: 0.75, glucose: 0.65, type: 0.45 } }
  ];
  function demo() {
    const noteEl = $("#demo-note"), labEl = $("#demo-labels"), cap = $("#demo-caption"), modeEl = $("#demo-mode"), play = $("#demo-play");
    const spans = $$("span", noteEl), keys = spans.map((sp) => sp.textContent.toLowerCase().replace(/^[^\w%]+|[^\w%]+$/g, ""));
    if (!$(".chip", labEl)) labEl.innerHTML = LABELS.map((l, i) => `<button type="button" class="chip" data-i="${i}" style="--spot:${l.rgb}" aria-pressed="${i === 0}"><b>${l.code}</b> <span class="nm">${l.name}</span></button>`).join("");
    // for screen readers: the five strongest tokens of a planted label, written as they appear in the note
    const word = (k) => { const i = keys.indexOf(k); if (i < 0) return k; const w = spans[i].textContent.replace(/^[^\w%]+|[^\w%]+$/g, ""); return /^[A-Z]{2,}$/.test(w) ? w : w.toLowerCase(); };   // "glucose", not the note's sentence capital; BNP, EF and ECG keep theirs
    const top5 = (L) => Object.entries(L.w).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([k]) => word(k)).join(", ");
    // The tour: for each label, one still random pattern, then planted. It starts once the note is seen, pauses while the
    // note is off screen or under the pointer, stops when the reader takes over, and rests on I50.9, planted.
    const TOUR = LABELS.flatMap((_, i) => [[i, "random", 3000], [i, "planted", 4500]]);
    let li = 0, mode = "random", timer = null, at = 0, auto = true, held = false;   // auto: false once the reader takes over or the tour has ended
    function paint() {
      const L = LABELS[li], planted = mode === "planted";
      noteEl.style.setProperty("--spot", L.rgb);
      spans.forEach((sp, i) => {
        const w = planted ? L.w[keys[i]] || 0 : (Math.random() < 0.28 ? 0.12 + Math.random() * 0.4 : 0)   /* random start: sparse and faint */;
        sp.style.setProperty("--w", w.toFixed(2));
        sp.classList.toggle("hi", w > 0.6);   // strong weights read as solid pills with dark text
      });
      $$(".chip", labEl).forEach((c, i) => c.setAttribute("aria-pressed", String(i === li)));
      $$("button", modeEl).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
      cap.innerHTML = planted
        ? "Planted: attention for " + L.code + " lands on the tokens that signal it.<span class=\"sr\"> The strongest tokens: " + top5(L) + ".</span>"
        : "Random start: attention for " + L.code + " falls on arbitrary words.";
    }
    // the play button is a toggle named "Pause animation": pressed whenever nothing is moving
    const sync = () => play.setAttribute("aria-pressed", String(!timer));
    const setMode = (m) => { mode = m; paint(); };
    function tour() {
      const [i, m, ms] = TOUR[at]; li = i; setMode(m);
      timer = setTimeout(() => { timer = null; if (++at < TOUR.length) tour(); else { at = 0; li = 0; auto = false; setMode("planted"); sync(); } }, ms);   // rests on I50.9, planted
      sync();
    }
    const halt = () => { clearTimeout(timer); timer = null; };
    const takeOver = () => { halt(); auto = false; held = false; cap.setAttribute("aria-live", "polite"); };   // only the reader's own changes are announced; the pointer's hold ends too
    labEl.addEventListener("click", (e) => { const b = e.target.closest(".chip"); if (!b) return; takeOver(); li = +b.dataset.i; at = 2 * li; setMode(mode); sync(); });
    modeEl.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; takeOver(); at = 2 * li; setMode(b.dataset.mode); sync(); });
    play.addEventListener("click", () => { if (timer) { halt(); auto = false; held = false; sync(); } else { auto = true; cap.setAttribute("aria-live", "off"); tour(); } });   // play resumes where it paused
    $("#demo").addEventListener("focusin", (e) => { if (timer && e.target !== play) { halt(); auto = false; sync(); } });   // focus inside stops it (carousel rule)
    if (matchMedia("(hover: hover)").matches) {   // desktop: the tour holds while the pointer is on the note
      noteEl.addEventListener("pointerenter", () => { if (timer) { halt(); held = true; sync(); } });
      noteEl.addEventListener("pointerleave", () => { if (held) { held = false; if (auto) tour(); } });   // never after the reader has taken over
    }
    if (reduce) { setMode("planted"); sync(); }
    else if (!("IntersectionObserver" in window)) tour();
    else {
      setMode("random"); sync();
      new IntersectionObserver(([e]) => {
        if (e.intersectionRatio >= 0.5 && auto && !timer && !held) tour();   // start, or resume the current step, once the note is seen
        else if (e.intersectionRatio < 0.2 && timer) { halt(); sync(); }     // pause while it is off screen
      }, { threshold: [0.2, 0.5] }).observe(noteEl);
    }
  }

  /* ---------- problem: long tail of MIMIC-III (5,411 of 8,929 codes appear < 10 times) ---------- */
  let dotsT = 0;   // how far the rare codes are lit (0 to 1); a theme switch or a resize redraws at that point
  function drawDots(t) {
    const c = $("#dots"); if (!c || !c.clientWidth) return;
    const dpr = window.devicePixelRatio || 1, w = c.clientWidth, cols = 47, total = 893, rare = 541, cell = w / cols;
    c.width = w * dpr; c.height = Math.ceil(total / cols) * cell * dpr;
    const g = c.getContext("2d"); g.scale(dpr, dpr);
    const cm = cssVar("--ink-2"), cb = cssVar("--base"), first = total - rare;   // rare codes in ink, common in grey: orange means MI relevance
    for (let i = 0; i < total; i++) {
      const lit = i >= first && (i - first) / rare < t;
      g.globalAlpha = lit ? 1 : 0.55; g.fillStyle = lit ? cm : cb;
      g.beginPath(); g.arc((i % cols + 0.5) * cell, (Math.floor(i / cols) + 0.5) * cell, cell * (lit ? 0.33 : 0.27), 0, 6.3); g.fill();
    }
  }
  function dots() {
    drawDots(0);
    const full = () => { dotsT = 1; drawDots(1); };
    onView($("#dots"), () => {
      if (reduce) return full();
      const t0 = performance.now();
      (function tick(now) { const t = Math.min(1, (now - t0) / 1500); dotsT = 1 - Math.pow(1 - t, 3); drawDots(dotsT); if (t < 1) requestAnimationFrame(tick); })(t0);
    }, null, full);
    let w0 = innerWidth;   // height-only resizes (a phone's toolbar showing or hiding) change nothing here
    addEventListener("resize", () => { if (innerWidth === w0) return; w0 = innerWidth; drawDots(dotsT); });
  }

  /* ---------- method: stage toggle, applied to the wide and the phone drawing ---------- */
  function pipeline() {
    const seg = $("#stage-seg");
    function set(stage, user) {
      $$(".pipe").forEach((svg) => {
        svg.classList.toggle("s2", stage === "2");
        $$("[data-s1]", svg).forEach((el) => {
          el.classList.remove("train", "dim", "flow");
          (el.dataset["s" + stage] || "").split(" ").filter(Boolean).forEach((c) => el.classList.add(c));
        });
      });
      $$(".stage-card").forEach((c) => c.classList.toggle("on", c.dataset.stage === stage));
      $$("button", seg).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.stage === stage)));
      // the arrows run four cycles and rest (WCAG 2.2.2); a switch by the reader runs them again
      if (user) $$(".pipe .flow").forEach((el) => el.getAnimations && el.getAnimations().forEach((a) => { a.currentTime = 0; a.play(); }));
    }
    seg.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) set(b.dataset.stage, true); });
    $$(".stage-card").forEach((c) => c.addEventListener("click", (e) => { if (e.target.closest(".term")) return; set(c.dataset.stage, true); }));   // a tap on a definition only opens it
    set("1");
    // the dashed "flow" arrows run only while their drawing is on screen (their first run starts when it is first seen)
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle("paused", !e.isIntersecting)));
      $$(".pipe").forEach((svg) => { svg.classList.add("paused"); io.observe(svg); });
    }
  }

  /* ---------- stage 1, step A: mutual information calculator (App. B worked example) ---------- */
  function mig() {
    const N = 100, presets = [
      { name: "“fever” and common label B", L: 50, T: 40, B: 25 },
      { name: "“rare_disease” and rare label A", L: 5, T: 6, B: 5 }
    ];
    const iL = $("#mi-l"), iT = $("#mi-t"), iB = $("#mi-b"), box = $("#mig-presets");
    box.innerHTML = presets.map((p, i) => `<button class="tab" data-i="${i}" aria-pressed="false">${p.name}</button>`).join("");
    const pct = (x) => (x * 100).toFixed(0) + "%";
    const bits = (L, T, B) => {   // the four cells' contributions summed, as calc() does; gives the other preset's number
      const px = [1 - L / N, L / N], py = [1 - T / N, T / N];
      return Math.max(0, [[B, 1, 1], [L - B, 1, 0], [T - B, 0, 1], [N - L - T + B, 0, 0]].reduce((a, [n, x, y]) => { const p = n / N; return a + (p > 0 ? p * Math.log2(p / (px[x] * py[y])) : 0); }, 0));
    };
    function calc() {
      const L = +iL.value, T = +iT.value, lo = Math.max(0, L + T - N), hi = Math.min(L, T);   // "both" cannot exceed either count
      iB.min = lo; iB.max = hi;                       // the "both" slider spans only the counts that are possible
      const B = Math.min(hi, Math.max(lo, +iB.value)); iB.value = B;
      const px = [1 - L / N, L / N], py = [1 - T / N, T / N];
      const cells = { c11: [B, 1, 1], c10: [L - B, 1, 0], c01: [T - B, 0, 1], c00: [N - L - T + B, 0, 0] };
      let tot = 0;
      Object.keys(cells).forEach((id) => {
        const [n, x, y] = cells[id], p = n / N, v = p > 0 ? p * Math.log2(p / (px[x] * py[y])) : 0; tot += v;
        const td = $("#" + id); td.className = v > 0.0005 ? "pos" : v < -0.0005 ? "neg" : "";
        const r = Math.abs(v) < 0.0005 ? 0 : v;   // a contribution that rounds to zero is shown unsigned, never as −0.000
        td.innerHTML = "<b>" + p.toFixed(2) + "</b><span>" + (r > 0 ? "+" : r < 0 ? "−" : "") + Math.abs(r).toFixed(3) + "</span>";
      });
      tot = Math.max(0, tot);
      $("#mo-l").value = L; $("#mo-t").value = T; $("#mo-b").value = B + (lo > 0 ? " (" + lo + "–" + hi + ")" : " (max " + hi + ")");
      iB.setAttribute("aria-valuetext", B + (B === 1 ? " document, " : " documents, ") + (lo > 0 ? "at least " + lo + " and " : "") + "at most " + hi);   // the outputs are not live; the slider itself says it
      [iL, iT, iB].forEach((el) => el.style.setProperty("--p", (+el.max > +el.min ? (el.value - el.min) / (el.max - el.min) * 100 : 100) + "%"));
      $("#mig-bits").textContent = tot.toFixed(3);
      const pl = L / N, plt = B / T;
      $("#mm-co").style.width = pct(B / N); $("#mv-co").textContent = B;
      $("#mm-pl").style.width = pct(pl); $("#mv-pl").textContent = pct(pl);
      $("#mm-plt").style.width = pct(plt); $("#mv-plt").textContent = pct(plt);
      $("#mm-mi").style.width = pct(Math.min(1, tot)); $("#mv-mi").textContent = tot.toFixed(3);
      // the verdict follows the share of the label's own uncertainty that the token removes (MI / H), and its direction
      const Hb = (p) => (p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p))), u = Hb(pl) > 0 ? tot / Hb(pl) : 0;
      const k = presets.findIndex((p) => p.L === L && p.T === T && p.B === B), o = presets[1 - k];
      const vs = k < 0 ? "" : k === 0
        ? " Compare “rare_disease”: " + o.B + " co-occurrences, " + bits(o.L, o.T, o.B).toFixed(3) + " bits."
        : " By contrast, “fever”, with " + o.B + " co-occurrences, carries only " + bits(o.L, o.T, o.B).toFixed(3) + " bits: counting favors “fever”, but mutual information favors “rare_disease”.";
      // the shown percentages choose the verb (equal: "leaves … at"); the verdict follows MI / H(label): "decides" at 1, and
      // "nothing" only where the percentages are equal and the bits round to 0.000 (else "lowers from 1% to 0%" would say nothing)
      const pa = pct(pl), pb = pct(plt);
      const move = pa === pb ? "leaves the probability of the label at " + pa : (plt < pl ? "lowers" : "raises") + " the probability of the label from " + pa + " to " + pb;
      const verdict = u >= 0.995 ? ", so it decides the label." : u > 0.6 ? ", so it nearly decides the label." : pa === pb && tot < 0.0005 ? ", so it tells you nothing about the label." : u < 0.1 ? ", so it tells you little." : ".";
      $("#mig-say").textContent = "The token and the label occur together in " + B + "\u00a0of\u00a0" + N + "\u00a0documents. Seeing the token " + move + verdict + vs;
      $$("button", box).forEach((b, i) => b.setAttribute("aria-pressed", String(i === k)));
    }
    function load(p) { iB.min = 0; iB.max = 99; iL.value = p.L; iT.value = p.T; iB.value = p.B; calc(); }   // widen first, or the old range clamps p.B
    [iL, iT, iB].forEach((el) => el.addEventListener("input", calc));
    const card = $("#mig");
    [iL, iT, iB].forEach((el) => {
      el.addEventListener("pointerdown", () => card.classList.add("dragging"));   // the meters follow the thumb closely while dragging
      let v0 = null, x0 = 0, y0 = 0;   // a vertical swipe that starts on a slider is a scroll: put the value back
      el.addEventListener("touchstart", (e) => { v0 = el.value; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
      el.addEventListener("touchmove", (e) => {
        if (v0 === null) return;
        const dx = Math.abs(e.touches[0].clientX - x0), dy = Math.abs(e.touches[0].clientY - y0);
        if (dx + dy < 8) return;
        if (dy > dx) { el.value = v0; calc(); }
        v0 = null;
      }, { passive: true });
    });
    ["pointerup", "pointercancel"].forEach((ev) => addEventListener(ev, () => card.classList.remove("dragging")));
    box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) load(presets[+b.dataset.i]); });
    load(presets[0]);
  }

  /* ---------- stage 1, step B: the ranking loss on one label (Eq. 2), computed live ----------
     Seven free scores stand in for the attention scores of seven token positions. nDCG uses linear gain and a
     log2 discount, with k = 7 (all tokens). The gradient step is plain gradient descent on the equation. */
  function rank() {
    const TOK = [["heart", 1], ["failure", 0.82], ["edema", 0.55], ["furosemide", 0.41], ["dyspnea", 0.3], ["glucose", 0.08], ["patient", 0.02]];
    const START = [-1.3, -1.1, 0.7, 0.1, 0.5, 1.2, 1.5];   // a poor ranking that trains to a perfect one in 15 steps
    const n = TOK.length, SIG = 0.5, LR = 3, MAX = 45, ROW = 52, EQ = 0.048;   // EQ: the weight of every pair when the nDCG weighting is switched off (1/21 pairs)
    let useDelta = true;
    const disc = (p) => 1 / Math.log2(p + 2);                       // p is the zero-based rank
    const IDCG = TOK.map((t) => t[1]).sort((a, b) => b - a).reduce((a, r, i) => a + r * disc(i), 0);
    const list = $("#rank-list"), pairEl = $("#pair"), spark = $("#spark path"), eq = $("#eq"), sayEl = $("#r-say");
    const say = (t) => { if (sayEl.textContent !== t) sayEl.textContent = t; };   // a live region: write only when the message changes
    let s, step, hist, pin = null, pick = null, timer = null, flat = 0, settle = null;
    let perfectAt = 0, fromStart = true;   // the step at which the ranking became perfect; whether the run began at the fixed start

    list.style.height = n * ROW + "px";
    list.innerHTML = TOK.map((t, i) => `<button type="button" class="rk" data-i="${i}" aria-pressed="false"><span class="pos"></span><span class="tok">${t[0]}</span><span class="rel"><i style="width:${t[1] * 100}%"></i><span class="sr">, relevance ${t[1].toFixed(2)}, score</span></span><span class="sc"></span></button>`).join("");
    const rows = $$(".rk", list);

    // Rows are placed by transform and slide when the ranking changes. Once they are still, the DOM order is
    // brought in line with the ranking so that Tab and screen readers meet them in the order shown.
    function atRest() {
      clearTimeout(settle);
      settle = setTimeout(function order() {
        if (timer) return;                                             // training: stop() calls this again
        if (list.getAnimations && list.getAnimations({ subtree: true }).some((a) => a.playState === "running")) { settle = setTimeout(order, 120); return; }
        const pos = state().pos, focused = document.activeElement;
        rows.slice().sort((a, b) => pos[+a.dataset.i] - pos[+b.dataset.i]).forEach((r, k) => { if (list.children[k] !== r) list.insertBefore(r, list.children[k]); });
        if (rows.includes(focused) && document.activeElement !== focused) focused.focus({ preventScroll: true });
      }, reduce ? 50 : 400);
    }

    function state() {
      const ord = TOK.map((_, i) => i).sort((a, b) => s[b] - s[a]), pos = [];
      ord.forEach((t, p) => (pos[t] = p));
      const ndcg = ord.reduce((a, t, p) => a + TOK[t][1] * disc(p), 0) / IDCG, grad = TOK.map(() => 0), pairs = [];
      let loss = 0;
      for (let j = 0; j < n; j++) for (let h = 0; h < n; h++) {
        if (TOK[j][1] <= TOK[h][1]) continue;                                           // only pairs with r_j > r_h
        const d = Math.abs((TOK[j][1] - TOK[h][1]) * (disc(pos[j]) - disc(pos[h]))) / IDCG; // |ΔnDCG@k| of swapping j and h
        const P = 1 / (1 + Math.exp(-SIG * (s[j] - s[h])));                               // P(j ranked above h)
        const w = useDelta ? d : EQ;                                                      // the pair's weight in the loss
        const c = -w * Math.log2(P); loss += c;
        const gcoef = w * SIG * (1 - P) / Math.LN2; grad[j] -= gcoef; grad[h] += gcoef;
        pairs.push({ j, h, d, w, P, c });
      }
      return { pos, ndcg, loss, grad, pairs };
    }
    function render() {
      const st = state();
      rows.forEach((r, i) => {
        r.style.zIndex = st.pos[i] < +(r.dataset.pos ?? 9) ? 2 : 1; r.dataset.pos = st.pos[i];   // rising rows pass over falling ones
        r.style.transform = "translateY(" + st.pos[i] * ROW + "px)";
        $(".pos", r).textContent = st.pos[i] + 1; $(".sc", r).textContent = (s[i] >= 0 ? "+" : "−") + Math.abs(s[i]).toFixed(2);
      });
      const pr = (pin && st.pairs.find((p) => p.j === pin[0] && p.h === pin[1])) || st.pairs.reduce((a, b) => (b.c > a.c ? b : a));
      const picking = pick !== null && !pin;   // one token picked: it gets a dashed outline, and no pair is outlined yet
      rows.forEach((r, i) => {
        r.classList.toggle("j", !picking && i === pr.j); r.classList.toggle("h", !picking && i === pr.h);
        r.setAttribute("aria-pressed", String(pick === i || (!!pin && pin.includes(i))));   // the tokens the reader picked
      });
      const J = `<span class="pj">${TOK[pr.j][0]}</span>`, H = `<span class="ph">${TOK[pr.h][0]}</span>`;
      pairEl.innerHTML =
        `<div class="note">${picking ? `${TOK[pick][0]} picked: select a second token` : pin ? "Your pair" : "The pair that adds most to the loss right now"}</div>` +
        `<div class="pair-row mig" data-t="mig"><span>${J} is more relevant than ${H}, so the pair counts</span><b>${TOK[pr.j][1].toFixed(2)} &gt; ${TOK[pr.h][1].toFixed(2)}</b></div>` +
        `<div class="pair-row ndcg" data-t="ndcg"><span>${useDelta ? "Change in nDCG if the two swapped places" : "Change in nDCG if the two swapped places (switched off: every pair weighs the same)"}</span><b>${useDelta ? pr.d.toFixed(3) : "—"}</b></div>` +
        `<div class="pair-row prob" data-t="prob"><span>Probability the scores rank ${J} above ${H}</span><b>${pr.P.toFixed(3)}</b></div>` +
        `<div class="pair-row sum"><span>Its share of the loss: <span class="keep">−<span class="c-ndcg">${pr.w.toFixed(3)}</span>&nbsp;× log<sub>2</sub>&nbsp;<span class="c-prob">${pr.P.toFixed(3)}</span></span></span><b>${pr.c.toFixed(3)}</b></div>`;
      $("#g-ndcg").textContent = st.ndcg.toFixed(3); $("#g-loss").textContent = st.loss.toFixed(3); $("#g-step").textContent = st.ndcg > 0.99999 && perfectAt ? perfectAt : step;   // once the ranking is perfect, the gauge holds at the step that made it so (the run takes two more to confirm it)
      const m = Math.max(20, hist.length - 1);
      spark.setAttribute("d", hist.length < 2 ? "" : hist.map((v, i) => (i ? "L" : "M") + (i / m * 300).toFixed(1) + " " + (41 - Math.max(0, (v - 0.5) / 0.5) * 38).toFixed(1)).join(""));   // a line once there are two points
      atRest();
      return st;
    }
    function reset(fixed) {
      stop(); step = 0; pin = null; pick = null; flat = 0; perfectAt = 0; fromStart = !!fixed;
      if (fixed) s = START.slice();
      else do { s = TOK.map(() => +(Math.random() * 3 - 1.5).toFixed(2)); } while (state().ndcg > 0.78);
      hist = [state().ndcg]; render(); setTrain(false); say(fixed ? "The scores start in a poor order, so nDCG is low. Press Train and watch which mistakes get fixed first." : "The scores start out random, so the ranking is poor. Press Train and watch which mistakes get fixed first.");
    }
    function one(manual) {   // one gradient step; returns whether the ranking changed
      const was = state(), g = was.grad; s = s.map((v, i) => v - LR * g[i]); step++;
      hist.push(state().ndcg); const st = render();
      if (st.ndcg > 0.99999) { flat++; if (!perfectAt) perfectAt = step; } else { flat = 0; perfectAt = 0; }
      // the opening run fixes the costly mistakes at the top first; a random start may not, so its message says only what is true of every run
      if (flat >= 3) { stop(); say("Done in " + perfectAt + " steps. " + (useDelta ? (fromStart ? "The costly mistakes at the top were fixed first; the scores now rank every token in the order of its relevance." : "The scores now rank every token in the order of its relevance. Swaps near the top change nDCG most, so those pairs weigh most in the loss (the teal number).") : "The ranking is right, but with equal weights nothing told the loss to fix the top first.")); }
      else if (step >= MAX) { stop(); say("The two most relevant tokens are on top. The pairs still out of order barely change nDCG, so the loss barely pushes on them."); }
      else say(manual === true ? (perfectAt ? "Ranked perfectly " + (perfectAt === step ? "at" : "since") + " step " + perfectAt + "; loss " + st.loss.toFixed(3) + "." : "Step " + step + ": nDCG " + st.ndcg.toFixed(3) + ", loss " + st.loss.toFixed(3) + ".") : "Each step moves every score a little along the gradient of the loss.");
      return st.pos.join() !== was.pos.join();
    }
    // the Train button keeps the word "Train" at rest, and its width, whatever it says
    const trainBtn = $("#r-train"), setTrain = (on) => { trainBtn.classList.toggle("running", on); $("span", trainBtn).textContent = on ? "Pause" : (flat >= 3 || step >= MAX ? "Train again" : "Train"); };
    function stop() { clearTimeout(timer); timer = null; setTrain(false); if (rows.length) atRest(); }
    // A step that reorders the rows rests about 200 ms after their 340 ms slide; a step that moves nothing follows after 200 ms,
    // so the idle tail of a long run passes quickly. timer holds the pending step, so atRest() waits while training.
    const next = (moved) => { timer = setTimeout(() => { const m = one(); if (timer) next(m); }, reduce ? 600 : moved === false ? 200 : 560); };
    trainBtn.addEventListener("click", () => {
      if (timer) return stop();
      if (flat >= 3 || step >= MAX) reset(false);
      setTrain(true); next(true);
    });
    $("#r-step").addEventListener("click", () => { stop(); if (flat < 3 && step < MAX) one(true); else say("Training is over. Press Train again for a new random start."); });
    $("#r-reset").addEventListener("click", () => reset(false));
    list.addEventListener("click", (e) => {
      const b = e.target.closest(".rk"); if (!b) return; const i = +b.dataset.i;
      if (pick === i && !pin) pick = null;                                      // a second click on the picked token clears it
      else if (pin || pick === null) { pin = null; pick = i; }
      else { pin = TOK[pick][1] > TOK[i][1] ? [pick, i] : [i, pick]; pick = null; }
      render();
      // phones: the pair just picked is explained below the list's fold; bring it on screen
      if (pin && narrow.matches) { const r = pairEl.getBoundingClientRect(); if (r.bottom > innerHeight) pairEl.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" }); }
    });
    list.addEventListener("keydown", (e) => { if (e.key === "Escape" && (pick !== null || pin)) { pick = null; pin = null; render(); } });
    reset(true);

    // a term of the equation, its explanation card and its row in the playground light up together
    const setTerm = (t) => [eq, pairEl].forEach((el) => { if (t) el.dataset.term = t; else delete el.dataset.term; });
    const termOf = (el) => {
      const m = el && el.closest && el.closest(".t-mig,.t-ndcg,.t-prob,.legend3 [data-term],[data-t]");
      if (!m) return null;
      return m.dataset.t || m.dataset.term || [...m.classList].find((c) => c.startsWith("t-")).slice(2);
    };
    eq.addEventListener("focusin", (e) => setTerm(termOf(e.target)));
    eq.addEventListener("focusout", () => setTerm(null));
    [eq, pairEl].forEach((el) => {
      el.addEventListener("mouseover", (e) => setTerm(termOf(e.target)));
      el.addEventListener("mouseleave", () => setTerm(null));
      el.addEventListener("click", (e) => { const t = termOf(e.target); if (t) setTerm(t); });
    });
  }

  /* ---------- attention explorer (App. J case studies) ---------- */
  function attention() {
    // C83.18, the default and the main text's example, comes first, so the row starts at its beginning; the rest keep the paper's order
    const A0 = window.PLANT_ATTENTION, A = [...A0.filter((a) => a.code === "C83.18"), ...A0.filter((a) => a.code !== "C83.18")], tabs = $("#attn-tabs");
    const SHORT = { B211YZZ: "Coronary angiography", "6A551Z3": "Plasma exchange", "3E0G76Z": "Tube feeding", "10D00Z1": "Cesarean section", "Z85.828": "History of skin cancer", "C83.18": "Mantle cell lymphoma", "H54.8": "Legal blindness", "Z56.0": "Unemployment" };
    // one-line glosses, condensed from the paper's own reading of each list (Appendix J)
    const GLOSS = {
      B211YZZ: "domin: coronary dominance. diagonal, circum, desc, marginal, lad, cx: branches of the coronary arteries. pci, cluded, tro: percutaneous coronary intervention, occlusion and troponin.",
      "6A551Z3": "plasma, exchange, filtered, sessions: the procedure itself. kap, lambda, chain: light chains, a reason for plasma exchange. MOG: associated with antibody-mediated demyelinating disease.",
      "3E0G76Z": "feed, feeding, tube, peg, tf: tube feeding and PEG tubes. swallow, asp: swallowing trouble and aspiration risk, the usual reasons for it.",
      "10D00Z1": "ces: cesarean. fet, bree, gest, grav: fetus, breech, gestation, gravida. plac, fund: placenta and fundus.",
      "Z85.828": "squ, amous, cell, car, oma: pieces of “squamous cell carcinoma”. scal, cheek, forehead, temple: common sites. exc: excision.",
      "C83.18": "mant: mantle. bend, rit: plausibly bendamustine and rituximab, standard treatments. ki: plausibly Ki-67, a proliferation marker. chrom: chromosomal changes.",
      "H54.8": "legally, blind, legal: the definition itself. mac, ret, degener, diab, achment: macular and retinal disease, diabetes, detachment.",
      "Z56.0": "unem, ployed, unemployment: the code’s meaning. income, money, homeless, housing, shelter: what the notes record alongside it."
    };
    tabs.innerHTML = A.map((a, i) => `<button type="button" class="tab" data-i="${i}">${SHORT[a.code] || a.code}</button>`).join("");
    function show(i, first) {
      const a = A[i], ws = a.tokens.map((t) => t[1]), hi = Math.max(...ws), lo = Math.min(...ws);
      $("#attn-name").textContent = a.name; $("#attn-gloss").innerHTML = GLOSS[a.code] ? "How to read it. " + NW(GLOSS[a.code]) : "";
      $("#attn-sys").innerHTML = a.code + "\u00a0· " + NW(a.system === "ICD-10-PCS" ? "ICD-10-PCS procedure code" : "ICD-10-CM diagnosis code") + "\u00a0· " + a.tokens.length + "\u00a0tokens listed in the paper";
      $("#attn-cloud").innerHTML = a.tokens.map((t, k) => `<span class="leaf" style="--a:${(0.1 + 0.9 * (t[1] - lo) / (hi - lo || 1)).toFixed(2)};--i:${k}">${t[0]}<small>${t[1].toFixed(2).replace("-", "−")}</small></span>`).join("");
      $$("button", tabs).forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
      const b = tabs.children[i];   // the selected chip scrolls into view inside its row, without moving the page
      if (tabs.scrollWidth > tabs.clientWidth) {
        const tr = tabs.getBoundingClientRect(), br = b.getBoundingClientRect();
        tabs.scrollTo({ left: tabs.scrollLeft + br.left - tr.left - 34, behavior: first || reduce ? "auto" : "smooth" });   // clear of the fade, as the snap padding
      }
    }
    tabs.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) show(+b.dataset.i); });
    show(0, true);
  }

  /* ---------- results ---------- */
  // Tables: a caption for screen readers, row headers, the PLANT rows tinted, and differences split into the point estimate
  // and its interval (one under the other), so the estimates line up with their column.
  function table(el, t, dp, caption) {
    const nc = t.cols.length;
    const f = (v, c) => (typeof v === "number" ? v.toFixed(dp) : c ? v : NW(v.replace(/^(.*?) \((.*)\)$/, "$1<small>$2</small>")).replace(/\b(?:zero|few)-shot\b/g, '<span class="nw">$&</span>'));   // row names: "GPT-4 zero-shot" breaks before, not inside, "zero-shot"
    const best = (rows) => t.cols.map((_, c) => (c ? Math.max(...rows.map((r) => r[c])) : null));
    const cell = (v, c, b, delta) => {
      if (!c) return `<th scope="row">${f(v, c)}</th>`;
      const cls = ((b && v === b[c] ? "best" : "") + (typeof v === "string" && v[0] === "−" ? " neg" : "")).trim();
      const txt = delta ? v.replace(/^(\S+) (.*)$/, '<span class="pt">$1</span><small>$2</small>') : f(v, c);
      return `<td${cls ? ` class="${cls}"` : ""}>${txt}</td>`;
    };
    const tr = (r, b, cls) => `<tr${cls ? ` class="${cls}"` : ""}>` + r.map((v, c) => cell(v, c, b, cls === "delta")).join("") + "</tr>";
    let body = "";
    // each backbone is a row group, named in the sticky first column; the name spans two columns, so a long one
    // ("Llama-3.1-8B") does not widen the first column and the four MIMIC-IV-few buckets still fit a phone
    if (t.groups) t.groups.forEach((g) => {
      const b = best(g.rows);
      body += `<tbody><tr class="grp"><th scope="rowgroup" colspan="2">${NW(g.name)}</th><td colspan="${nc - 2}"></td></tr>` + g.rows.map((r) => tr(r, b, r[0] === "PLANT" ? "ours" : "")).join("") + "</tbody>";
    });
    else { const b = best(t.rows.concat([t.ours])); body = "<tbody>" + t.rows.map((r) => tr(r, b)).join("") + tr(t.ours, b, "ours") + tr(t.delta, null, "delta") + "</tbody>"; }
    const grp = [], labels = t.cols.map((c, i) => { if (!i || !c.includes(" ")) { if (i && grp.length) grp[grp.length - 1].span++; return c; } grp.push({ name: c.slice(0, c.indexOf(" ")), span: 1 }); return c.slice(c.indexOf(" ") + 1); });
    const top = grp.length ? `<tr class="grph"><td></td>${grp.map((q) => `<th scope="colgroup" colspan="${q.span}">${NW(q.name)}</th>`).join("")}</tr>` : "";
    el.innerHTML = `<table class="data"><caption class="sr">${caption}</caption><thead>${top}<tr>${(grp.length ? labels : t.cols).map((c) => `<th scope="col">${c}</th>`).join("")}</tr></thead>${body}</table>`;
    if (!t.groups) {   // phones: one row per metric (PLANT, the best earlier system, the difference) above the full table
      let pre = "";
      const rows = t.cols.slice(1).map((c, k) => {
        // every system at the best value (MIMIC-IV P@15: PLM-CA and GKI-ICD, both 55.8)
        const i = k + 1, bv = Math.max(...t.rows.map((r) => r[i])), tied = t.rows.filter((r) => r[i] === bv);
        if (c.includes(" ")) pre = c.split(" ")[0]; const name = c.includes(" ") || !pre ? c : pre + " " + c;
        return `<div class="mrow"><span class="mname">${NW(name)}</span><span class="mours"><span class="sr">PLANT: </span>${t.ours[i].toFixed(dp)}</span>` +
          `<span class="mbest"><span class="sr">, best earlier system${tied.length > 1 ? "s" : ""}: </span>${bv.toFixed(dp)}<small>${NW(tied.map((r) => r[0].replace(/ \(.*\)$/, "")).join(", "))}</small></span>` +
          `<span class="mdelta${t.delta[i][0] === "−" ? " neg" : ""}"><span class="sr">, difference: </span>${t.delta[i]}</span></div>`;
      }).join("");
      el.insertAdjacentHTML("beforebegin", `<div class="mcards"><div class="mrow mhead" aria-hidden="true"><span>metric</span><span>PLANT</span><span>best earlier</span></div>${rows}</div>`);
      // the summary's name says which table it opens (a panel can hold three); a phone reader's own choice survives a rotation
      // across 640 px (it was reset to closed)
      const all = document.createElement("details"); all.className = "alltbl"; all.innerHTML = `<summary>Show every system<span class="sr"> (${caption})</span></summary>`;
      el.parentNode.insertBefore(all, el); all.appendChild(el);
      const sum = all.firstChild; let chosen = false;
      sum.addEventListener("click", () => { chosen = !all.open; });   // a click, Enter or Space comes before the toggle: the state it asks for
      const sync = () => (all.open = !narrow.matches || chosen); sync(); if (narrow.addEventListener) narrow.addEventListener("change", sync);
      all.addEventListener("toggle", () => (sum.firstChild.textContent = all.open ? "Hide every system" : "Show every system"));
    }
  }
  function results() {
    const B = D.backbones, seg = $("#bb-metric"), bars = $("#bb-bars");
    seg.innerHTML = B.metrics.map((m, i) => `<button data-i="${i}" aria-pressed="${i === 0}">${m}</button>`).join("");
    // The bars are built once; a metric switch updates their widths and numbers in place, so each bar tweens from its old
    // length to the new one and the reader sees which bars rose.
    bars.innerHTML = legend([["", "the LLM fine-tuned without PLANT"], ["p", "the same LLM with PLANT"]]) +
      B.rows.map((r) => `<div class="bar-row"><div class="name">${NW(r.name)}<small>${r.size}</small></div><div class="bar-pair">
      <div class="bar"><i></i><span><span class="sr">without PLANT: </span><span class="v"></span></span></div>
      <div class="bar p"><i></i><span><span class="sr">with PLANT: </span><span class="v"></span></span><span class="gain"><span class="sr">gain: </span><span class="v"></span></span></div></div></div>`).join("") +
      `<p class="note" id="bb-avg" style="margin:0"></p>`;
    function update(mi, animate) {
      const max = Math.max(...B.rows.map((r) => r.plant[mi])) * (narrow.matches ? 1.42 : 1);   // shorter bars on phones leave room for the numbers
      $$(".bar-row", bars).forEach((row, k) => {
        const r = B.rows[k], [bi, pi] = $$("i", row), v = $$(".v", row);
        bi.dataset.w = r.base[mi] / max * 76; pi.dataset.w = r.plant[mi] / max * 76;
        v[0].textContent = r.base[mi].toFixed(1); v[1].textContent = r.plant[mi].toFixed(1); v[2].textContent = "+" + (r.plant[mi] - r.base[mi]).toFixed(1);
        if (animate) [bi, pi].forEach((i) => (i.style.width = i.dataset.w + "%"));
      });
      $("#bb-avg").innerHTML = `Average gain on ${B.metrics[mi]}: <b class="c-green">+${B.avg[mi].toFixed(1)}</b> points. Bars start at zero.`;
    }
    let cur = 0, grown = false;   // the metric shown, and whether the bars have grown in yet
    seg.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; press(seg, b); cur = +b.dataset.i; update(cur, true); });
    update(0, false);   // built at load (bars at zero) so the section has its final height and in-page jumps past it land right
    onView(bars, () => { grown = true; grow(bars); });
    if (narrow.addEventListener) narrow.addEventListener("change", () => update(cur, grown));   // a rotation across 640 px rescales the bars

    // Figure 2 (right), redrawn: Rare-F1 on held-out rare labels
    const R = D.rare, rb = $("#rare-bars"), rmax = Math.max(...R.rows.map((r) => r.full));
    rb.innerHTML = legend([["", "random attention start, trained on common labels only"], ["p", "PLANT, trained on common labels only"], ["ref", "PLANT, trained on all the data (for reference)"]]) +
      R.rows.map((r) => `<div class="bar-row"><div class="name">${NW(r.name)}</div><div class="bar-pair">
      <div class="bar"><i data-w="${r.random / rmax * 80}"></i><span><span class="sr">random start, common labels only: </span>${r.random.toFixed(1)}</span></div>
      <div class="bar p"><i data-w="${r.common / rmax * 80}"></i><span><span class="sr">PLANT, common labels only: </span>${r.common.toFixed(1)}</span></div>
      <div class="bar ref"><i data-w="${r.full / rmax * 80}"></i><span><span class="sr">PLANT, all data: </span>${r.full.toFixed(1)}</span></div></div></div>`).join("");

    table($("#tbl-sota"), D.sota, 1, "MIMIC-IV ICD-10 coding: PLANT with Mistral-7B against prior systems");
    // round 5, item 28: Appendix Table 11
    table($("#tbl-m3full"), D.sota3full, 1, "MIMIC-III-full ICD-9 coding: PLANT with Mistral-7B against prior systems");
    table($("#tbl-m3top50"), D.sota3top50, 1, "MIMIC-III-top50: PLANT against prior systems on the 50 most frequent codes");
    table($("#tbl-xmtc"), D.xmtc, 2, "Full EUR-Lex and Wiki10-31K: PLANT with a DistilBERT backbone against prior systems");
    table($("#tbl-w1"), D.w1, 1, "Same LLM with and without PLANT on 600-document subsets");
    table($("#tbl-w2"), D.w2, 1, "MIMIC-IV-few: precision by how often a label occurs in training");

    // tabs: one tab stop (the selected tab), arrow keys, Home and End move between tabs and open them
    const tabs = $("#res-tabs"), tabEls = $$('[role="tab"]', tabs);
    function select(b, focus) {
      // measured before the panels change height: is the tab bar stuck under the header?
      const navH = $("#nav").offsetHeight, stuck = tabs.getBoundingClientRect().top <= navH + 1;
      tabEls.forEach((x) => { const on = x === b; x.setAttribute("aria-selected", String(on)); x.tabIndex = on ? 0 : -1; });
      $$(".panel").forEach((p) => {
        p.hidden = p.dataset.panel !== b.dataset.panel;
        if (!p.hidden && redraws[p.dataset.panel]) redraws[p.dataset.panel]();
        if (!p.hidden && p.dataset.panel !== "backbones") { $$("i[data-w]", p).forEach((i) => (i.style.width = "0")); grow(p); }
      });
      if (focus) b.focus({ preventScroll: true });
      if (stuck) {   // put the new panel just under the stuck bar, instantly (inline scroll-behavior, so Safari does not animate it)
        const p = $(`.panel[data-panel="${b.dataset.panel}"]`), h = document.documentElement;
        h.style.scrollBehavior = "auto";
        scrollTo(0, p.getBoundingClientRect().top + scrollY - navH - tabs.offsetHeight - 12);
        h.style.scrollBehavior = "";
      }
      if (tabs.scrollWidth > tabs.clientWidth) {   // centre the selected tab, so its neighbours show on both sides
        const tr = tabs.getBoundingClientRect(), br = b.getBoundingClientRect();
        tabs.scrollTo({ left: tabs.scrollLeft + br.left - tr.left - (tabs.clientWidth - br.width) / 2, behavior: reduce ? "auto" : "smooth" });
      }
      scrollers();
    }
    tabs.addEventListener("click", (e) => { const b = e.target.closest('[role="tab"]'); if (b) select(b); });
    tabs.addEventListener("keydown", (e) => {
      const k = tabEls.indexOf(document.activeElement); if (k < 0) return;
      const to = { ArrowRight: k + 1, ArrowLeft: k - 1, Home: 0, End: tabEls.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      select(tabEls[(to + tabEls.length) % tabEls.length], true);
    });
  }

  /* ---------- ablations (Table 5) ---------- */
  function ablations() {
    const A = D.ablation, seg = $("#abl-metric"), box = $("#abl"), SCALE = 7.5;
    seg.innerHTML = A.metrics.map((m, i) => `<button data-i="${i}" aria-pressed="${i === 0}">${m}</button>`).join("");
    const GROUPS = { 0: "Stage\u00a01 removed", 2: "Changed inside Stage\u00a01", 4: "Changed inside Stage\u00a02" };
    box.innerHTML = legend([["s1", "Stage\u00a01 removed"], ["bad", "part of one stage changed"], ["ci", "95% confidence interval"]]) +
      A.rows.map((r, k) => (GROUPS[k] ? `<div class="abl-grp">${GROUPS[k]}</div>` : "") + `<div class="abl-row${r.s1 ? " s1" : ""}"><div class="what">${r.what}${/single-stage|inside Stage/.test(r.tag) ? "" : `<small>${r.tag}</small>`}</div><div class="abl-track"><i></i><u></u></div><em></em><small class="abl-ci" aria-hidden="true"></small><span class="sr"></span></div>`).join("") +
      `<div class="abl-row abl-axis" aria-hidden="true"><div class="what"></div><div class="abl-ticks"><span style="left:0">0</span><span style="left:26.67%">−2</span><span style="left:53.33%">−4</span><span style="left:80%">−6</span></div><em></em></div>` +
      `<p class="note" id="abl-full" style="margin:6px 0 0"></p>`;
    function draw(mi, labelsOnly) {
      $$(".abl-row:not(.abl-axis)", box).forEach((row, k) => {
        const [score, drop, lo, hi] = A.rows[k].v[mi];
        if (!labelsOnly) {
          $("i", row).style.width = (-drop / SCALE * 100) + "%";
          const u = $("u", row); u.style.left = (-hi / SCALE * 100) + "%"; u.style.width = ((hi - lo) / SCALE * 100) + "%";
        }
        $("em", row).textContent = "−" + (-drop).toFixed(1);
        const L = lo.toFixed(1).replace("-", "−"), U = hi.toFixed(1).replace("-", "−");   // one decimal, as the paper prints them (−4.0, not −4)
        $(".abl-ci", row).textContent = "[" + L + ", " + U + "]";   // shown on phones, where there is no hover
        row.title = A.metrics[mi] + " " + score.toFixed(1) + " (95% confidence interval: " + L + " to " + U + ")";
        $(".sr", row).textContent = ", " + row.title;   // the same details for keyboard, touch and screen readers
      });
      $("#abl-full").innerHTML = "Full PLANT scores <b>" + A.full[mi].toFixed(1) + "</b> " + NW(A.metrics[mi]) + ".";
    }
    seg.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; press(seg, b); draw(+b.dataset.i); });
    draw(0, true);   // labels at load so the section has its final height and in-page jumps past it land right
    onView(box, () => draw(0));
  }

  /* ---------- line charts, redrawn from the paper's Figure 3 ----------
     Drawn 1:1 at the chart's width (text keeps its size on phones). Value labels go where they touch no line, guide or
     other label: their own side first, then the other side, then right of the point; a label that fits nowhere is left
     out (the dot's title and the chart's accessible name keep every value). Pinned labels (the values the cards beside
     the chart cite) are placed first, and may cross a line, but never a dot or another label. */
  const thousands = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  function lineChart(el, c) {
    const W = Math.min(640, el.clientWidth || 560), m = { l: W < 300 ? 34 : 40, r: 16, t: 34, b: 46 };
    const iw = W - m.l - m.r, cat = c.x.labels, n = cat ? cat.length : 0;
    // x labels that would touch (0.6 em a character at 11.5 px mono) go on two staggered rows, numbers in full
    const xt = (cat || c.x.ticks).map((t) => (cat ? t : t.toFixed(2)));
    const stagger = Math.max(...xt.map((t) => t.length)) * 0.6 * 11.5 + 8 > iw / xt.length;
    if (stagger) m.b += 14;
    const H = (W < 420 ? 270 : 320) + (stagger ? 14 : 0), ih = H - m.t - m.b, base = H - m.b;
    const X = cat ? (i) => m.l + iw * (i + 0.5) / n : (v) => m.l + iw * (v - c.x.min) / (c.x.max - c.x.min);
    const Y = (v) => m.t + ih * (1 - (v - c.y.min) / (c.y.max - c.y.min));
    let g = "";
    c.y.ticks.forEach((t) => (g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${Y(t)}" y2="${Y(t)}"/><text class="axis" x="${m.l - 8}" y="${Y(t) + 4}" text-anchor="end">${c.fmt(t)}</text>`));
    xt.forEach((t, i) => {
      const x = cat ? X(i) : X(c.x.ticks[i]), low = stagger && i % 2;
      if (low) g += `<line class="tick" x1="${x}" x2="${x}" y1="${base + 3}" y2="${base + 21}"/>`;
      g += `<text class="axis" x="${x}" y="${base + 18 + (low ? 14 : 0)}" text-anchor="middle">${t}</text>`;
    });
    // axis titles: y above its tick labels, x under the axis, inside the drawing (about 6.6 px a character at 12.5 px)
    g += `<text class="ttl" x="0" y="${m.t - 16}">${c.y.title}</text>`;
    const tw = c.x.title.length * 6.6, tx = Math.min(W - 2 - tw / 2, Math.max(2 + tw / 2, m.l + iw / 2));
    g += `<text class="ttl" x="${tx}" y="${H - 6}" text-anchor="middle">${c.x.title}</text>`;
    const taken = [{ x0: 0, x1: c.y.title.length * 6.6, y0: m.t - 28, y1: m.t - 12 }];   // boxes value labels must not touch
    (c.guides || []).forEach((q) => {
      g += `<line class="guide" x1="${m.l}" x2="${W - m.r}" y1="${Y(q.y)}" y2="${Y(q.y)}"/><text class="note-t" x="${m.l + 6}" y="${Y(q.y) - 6}">${q.label}</text>`;
      taken.push({ x0: m.l + 4, x1: m.l + 8 + q.label.length * 7.2, y0: Y(q.y) - 17, y1: Y(q.y) - 3 }, { x0: m.l, x1: W - m.r, y0: Y(q.y) - 1, y1: Y(q.y) + 1 });
    });
    const S = c.series.map((sr) => ({ sr, pts: sr.pts.map((q, i) => (cat ? [X(i), Y(q)] : [X(q[0]), Y(q[1])])), vals: sr.pts.map((q) => (cat ? q : q[1])) }));
    const yAt = (pts, x) => {   // a series' y at x, linear between its points (null outside the series)
      for (let i = 1; i < pts.length; i++) if (x >= pts[i - 1][0] && x <= pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0] || 1);
      return null;
    };
    const clearSoft = (bx) => {   // in bounds, and touching no dot and no box already taken
      if (bx.x0 < 0 || bx.x1 > W || bx.y0 < m.t - 26 || bx.y1 > base - 1) return false;
      if (S.some((o) => o.pts.some(([px, py]) => px > bx.x0 - 6 && px < bx.x1 + 6 && py > bx.y0 - 6 && py < bx.y1 + 6))) return false;   // every dot
      return !taken.some((o) => bx.x0 < o.x1 + 2 && bx.x1 > o.x0 - 2 && bx.y0 < o.y1 + 2 && bx.y1 > o.y0 - 2);
    };
    const clear = (bx) => {   // clearSoft, and touching no line
      if (!clearSoft(bx)) return false;
      for (let x = bx.x0; x <= bx.x1 + 0.01; x += Math.max(1, (bx.x1 - bx.x0) / 12)) {   // every line, sampled across the box (the box already has 2 px under the digits)
        if (S.some((o) => { const y = yAt(o.pts, x); return y !== null && y >= bx.y0 - 1 && y <= bx.y1 + 1; })) return false;
      }
      return true;
    };
    const boxes = (x, y, w, up) => {   // a label's places in order: its own side, the other side, right of the point
      const above = { x0: x - w / 2, x1: x + w / 2, y0: y - 20, y1: y - 8, tx: x, ty: y - 10, a: "middle" };
      const below = { x0: x - w / 2, x1: x + w / 2, y0: y + 8, y1: y + 20, tx: x, ty: y + 18, a: "middle" };
      const right = { x0: x + 9, x1: x + 9 + w, y0: y - 6, y1: y + 6, tx: x + 9, ty: y + 4, a: "start" };
      return up ? [above, below, right] : [below, above, right];
    };
    let lines = "", dots = "", vals = "";
    S.forEach(({ sr, pts }) => {
      lines += `<path class="ln ${sr.cls}" d="${pts.map((q, i) => (i ? "L" : "M") + q[0].toFixed(1) + " " + q[1].toFixed(1)).join("")}"/>`;
      pts.forEach((q, i) => {
        const v = cat ? sr.pts[i] : sr.pts[i][1];
        if (sr.err) {   // error bars drawn like the ablation intervals: ink, with 8 px caps
          const e = ih * sr.err[i] / (c.y.max - c.y.min), x = q[0].toFixed(1), y0 = (q[1] - e).toFixed(1), y1 = (q[1] + e).toFixed(1);
          lines += `<line class="err" x1="${x}" x2="${x}" y1="${y0}" y2="${y1}"/><line class="err" x1="${q[0] - 4}" x2="${q[0] + 4}" y1="${y0}" y2="${y0}"/><line class="err" x1="${q[0] - 4}" x2="${q[0] + 4}" y1="${y1}" y2="${y1}"/>`;
        }
        dots += `<circle class="dot ${sr.cls}" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="4.5"><title>${sr.name}: ${c.fmt(v)}</title></circle>`;
      });
    });
    const order = S.slice().reverse(), placed = new Set();   // the series drawn last (PLANT) chooses its places first
    const label = (sr, pts, vs, i, fits) => {
      const [x, y] = pts[i], t = c.fmt(vs[i]), bx = boxes(x, y, t.length * 7.2, sr.labels !== "below").find(fits);
      if (!bx) return;
      taken.push(bx); placed.add(sr.cls + i);
      vals += `<text class="val" x="${bx.tx.toFixed(1)}" y="${bx.ty.toFixed(1)}" text-anchor="${bx.a}">${t}</text>`;
    };
    order.forEach(({ sr, pts, vals: vs }) => { if (sr.labels) (sr.pin || []).forEach((i) => label(sr, pts, vs, i, clearSoft)); });   // pinned first
    order.forEach(({ sr, pts, vals: vs }) => { if (sr.labels) pts.forEach((_, i) => { if (!placed.has(sr.cls + i)) label(sr, pts, vs, i, clear); }); });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${c.aria}">${g}${lines}${dots}${vals}</svg>`;
  }
  function charts() {
    const T = D.trainSize, Q = D.stage1Quality, seg = $("#size-metric"), el = $("#chart-size"), elQ = $("#chart-s1");
    let mi = 0;
    seg.innerHTML = T.metrics.map((m, i) => `<button data-i="${i}" aria-pressed="${i === 0}">${m}</button>`).join("");
    $("#size-legend").innerHTML = legend([["line-b", "Mistral-7B without PLANT"], ["line-p", "Mistral-7B with PLANT"]]);
    const sizeSay = () => {
      const gap = T.plant[mi].map((v, i) => v - T.base[mi][i]), lo = Math.min(...gap), hi = Math.max(...gap);
      // "level" where the smallest gap rounds to zero: the paper says PLANT "consistently matches or exceeds" the baseline
      const lead = lo >= 0.005 ? "ahead by " + lo.toFixed(2) + " to " + hi.toFixed(2) : "level with the baseline or ahead, by up to " + hi.toFixed(2);
      $("#size-say").textContent = "On " + T.metrics[mi] + ", PLANT is " + lead + " across the eight sizes." + (mi === 0 ? "" : " The cards beside the chart describe P@5.");
      $("#size-cards").classList.toggle("dimmed", mi !== 0);
    };
    const pairs = (vs) => vs.map((v, i) => thousands(T.sizes[i]) + " notes " + v.toFixed(2)).join(", ");
    const drawSize = () => lineChart(el, {
      aria: T.metrics[mi] + " against the number of training notes. Without PLANT: " + pairs(T.base[mi]) + ". With PLANT: " + pairs(T.plant[mi]) + ".",
      x: { labels: T.sizes.map(thousands), title: "training notes (evenly spaced, as in the paper)" },
      y: mi === 0 ? { min: 0.1, max: 0.74, ticks: [0.2, 0.3, 0.4, 0.5, 0.6, 0.7], title: T.metrics[mi] } : { min: 0.08, max: 0.5, ticks: [0.1, 0.2, 0.3, 0.4, 0.5], title: T.metrics[mi] },
      fmt: (v) => v.toFixed(2),
      guides: mi === 0 ? [{ y: 0.5, label: "P@5 = 0.50" }] : [],
      // pinned: the values the cards beside the chart cite (P@5: the baseline's 0.47 and 0.53 at 7,203 and 18,513 notes, PLANT's 0.50 at 1,090)
      series: [{ name: "without PLANT", cls: "s-b", pts: T.base[mi], labels: "below", pin: mi === 0 ? [5, 6] : [] }, { name: "with PLANT", cls: "s-p", pts: T.plant[mi], labels: "above", pin: mi === 0 ? [4] : [] }]
    });
    const drawQ = () => lineChart(elQ, {
      aria: "Macro-F1 after Stage 2 against the nDCG@k of the attention when Stage 1 ends: " + Q.pts.map(([x, y]) => "nDCG " + x.toFixed(2) + ", Macro-F1 " + y.toFixed(1)).join("; ") + ".",
      x: { min: 0.66, max: 0.96, ticks: [0.7, 0.75, 0.8, 0.85, 0.9, 0.95], title: "nDCG@k of the attention when Stage 1 ends" },
      y: { min: 19.9, max: 23.7, ticks: [20, 21, 22, 23], title: "Macro-F1 after Stage 2" }, fmt: (v) => v.toFixed(1),
      series: [{ name: "Macro-F1 after Stage 2", cls: "s-p", pts: Q.pts, err: Q.err }]
    });
    seg.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return; press(seg, b); mi = +b.dataset.i;
      el.classList.remove("swap"); void el.offsetWidth; el.classList.add("swap");   // a short fade, so the switch reads as a change of data
      drawSize(); sizeSay();
    });
    redraws.data = () => { drawSize(); sizeSay(); }; sizeSay(); drawSize(); drawQ();
    let rt, w0 = innerWidth;   // height-only resizes (a phone's toolbar) change nothing here
    addEventListener("resize", () => { if (innerWidth === w0) return; w0 = innerWidth; clearTimeout(rt); rt = setTimeout(() => { drawSize(); drawQ(); }, 150); });
  }

  /* ---------- theory-to-code map: the whole section stays hidden until an entry has code ---------- */
  function codemap() {
    const map = window.PLANT_CODEMAP || [], sec = $("#code");
    if (!map.some((c) => c.code)) return;   // the section stays hidden (index.html) and has no nav link until an entry has code
    sec.hidden = false;
    const talk = $('.nav-links a[href="#talk"]'); if (talk) talk.insertAdjacentHTML("beforebegin", '<a href="#code">Code</a>');
    const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    $("#codemap").innerHTML = map.map((c) => {
      const code = c.code
        ? `<div class="cm-code"><div class="path">${c.url ? `<a href="${c.url}" target="_blank" rel="noopener" style="color:inherit">${c.file}<span class="sr"> (opens in a new tab)</span></a>` : c.file}</div><pre>${c.code.split("\n").map((ln, i) => `<span class="ln${c.hl.includes(c.start + i) ? " hl" : ""}" data-n="${c.start + i}">${esc(ln) || " "}</span>`).join("")}</pre></div>`
        : `<div class="cm-code soon">Annotated code coming soon.</div>`;
      const notes = (c.notes || []).map((x) => `<p style="margin-top:8px">${x}</p>`).join("");
      return `<div class="cm-item" id="code-${c.concept}"><div class="cm-theory"><h3>${c.title}</h3><p>${c.where}</p><span class="math math-d" data-tex="${esc(c.tex).replace(/"/g, "&quot;")}"></span>${notes}</div>${code}</div>`;
    }).join("");
    map.filter((c) => c.code).forEach((c) => {
      const host = $(`[data-concept="${c.concept}"] .prose, .prose[data-concept="${c.concept}"]`);
      if (host) host.insertAdjacentHTML("beforeend", `<p><a href="#code-${c.concept}">See the code for this step →</a></p>`);
    });
  }

  /* ---------- talk: the title frame loads as the reader approaches (and before printing); the video itself only when it is played ---------- */
  function talk() {
    const v = $(".talk video"), play = $(".talk .play");
    if (v && v.dataset.poster) onView(v, () => { v.poster = v.dataset.poster; }, { rootMargin: "1500px 0px" });
    // The cover: the slide rests whole, with the play strip in the band under it. The first press plays (never before) and
    // hands the band to the browser's own controls, captions included; focus moves to the video, so the keyboard carries on
    // there. Playback started any other way (the video's context menu, a media key) also hands over.
    if (v && play) {
      v.controls = false; v.tabIndex = -1; play.hidden = false;   // one Tab stop, the cover (Firefox would also stop on the bare video)
      let handed = false;
      const handOver = () => { if (handed) return; handed = true; play.hidden = true; v.controls = true; v.removeAttribute("tabindex"); };
      play.addEventListener("click", () => {
        handOver();
        const r = v.play(); if (r && r.catch) r.catch(() => {});
        v.focus({ preventScroll: true });
      }, { once: true });
      v.addEventListener("play", handOver);
    }
  }

  const run = (fn) => { try { fn(); } catch (e) { console.error("[plant-site]", fn.name, e); } };
  [codemap, chrome, demo, dots, pipeline, mig, rank, attention, results, ablations, charts, scrollWatch, talk, printing, math].forEach(run);
})();

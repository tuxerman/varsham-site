/* Malayalam Calendar — static frontend.
 *
 * Reads data/index.json for the available month range, then data/<YYYY-MM>.json
 * per month. Renders the Editorial-grid month view on wide screens and a
 * one-row-per-day list on phones (same data, CSS + a couple of markup hooks
 * do the switch). Tapping a day opens the detail dialog.
 *
 * URL state lives in the hash: #/2026-01
 */

(() => {
  "use strict";

  const WD_FULL = {
    Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday",
    Fri: "Friday", Sat: "Saturday", Sun: "Sunday",
  };
  const WD_ORDER = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const PAKSHA_ML = { shukla: "ശുക്ല പക്ഷം", krishna: "കൃഷ്ണ പക്ഷം" };

  const app = document.getElementById("app");
  const dlg = document.getElementById("day-detail");
  const langToggle = document.getElementById("lang-toggle");

  let INDEX = null;      // { months: [...], build: "..." }
  let current = null;    // "YYYY-MM"
  const cache = new Map(); // month -> parsed json

  // -------------------------------------------------------------- language
  // Which language the panchangam data (nakshatram, tithi, month names,
  // festivals) shows in, in the grid and the day view. Malayalam unless the
  // visitor picked English; persisted so a return visit keeps the choice.
  let lang = localStorage.getItem("varsham-lang") === "en" ? "en" : "ml";
  document.documentElement.setAttribute("data-lang", lang);

  if (langToggle) {
    langToggle.addEventListener("click", async () => {
      lang = lang === "en" ? "ml" : "en";
      localStorage.setItem("varsham-lang", lang);
      document.documentElement.setAttribute("data-lang", lang);
      if (dlg.open) dlg.close();
      // route() skips render() when the month hasn't changed, so re-render
      // the current month directly to pick up the new language.
      if (current && cache.has(current)) render(cache.get(current));
    });
  }

  // ---------------------------------------------------------------- helpers

  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };

  const dataUrl = (name) =>
    `data/${name}.json` + (INDEX && INDEX.build ? `?v=${INDEX.build}` : "");

  async function loadMonth(month) {
    if (cache.has(month)) return cache.get(month);
    const res = await fetch(dataUrl(month));
    if (!res.ok) throw new Error(`${month}: ${res.status}`);
    const doc = await res.json();
    cache.set(month, doc);
    return doc;
  }

  function neighbours(month) {
    const i = INDEX.months.indexOf(month);
    return {
      prev: i > 0 ? INDEX.months[i - 1] : null,
      next: i >= 0 && i < INDEX.months.length - 1 ? INDEX.months[i + 1] : null,
    };
  }

  const MOON = {
    full: '<svg class="moon" viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="7" fill="none" stroke="#262019" stroke-width="1.8"/></svg>',
    new:  '<svg class="moon" viewBox="0 0 20 20" width="16" height="16"><circle cx="10" cy="10" r="7.5" fill="#262019"/></svg>',
  };
  // Button icons as SVG: text glyphs (‹ › ×) sit below the centre of their
  // line box, so they never centre properly in a round button.
  const svgIcon = (d, size) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICON = {
    prev:  svgIcon("M15 5l-7 7 7 7", 18),
    next:  svgIcon("M9 5l7 7-7 7", 18),
    close: svgIcon("M6 6l12 12M18 6L6 18", 12),
  };
  const HALF_MOON =
    '<svg viewBox="0 0 20 20" width="14" height="14"><path d="M10 2 a8 8 0 0 1 0 16 a5.5 8 0 0 0 0 -16" fill="#262019"/><circle cx="10" cy="10" r="8" fill="none" stroke="#262019" stroke-width="1"/></svg>';

  // Festival text in whichever language currently leads; falls back to
  // the other language (or plain `events`) if that list is empty.
  const festText = (d) => {
    const primary = lang === "en" ? d.festivalsEn : d.festivalsMl;
    const fallback = lang === "en" ? d.festivalsMl : d.festivalsEn;
    return (primary && primary.length ? primary
      : (fallback && fallback.length ? fallback
        : (d.events || []))).join(", ");
  };

  // Gloss for the observances row in the OTHER language, only when it
  // differs from the festText() we're already showing as primary.
  const festTextGloss = (d) => {
    if (!(d.festivalsMl && d.festivalsMl.length)) return "";
    if (!(d.festivalsEn && d.festivalsEn.length)) return "";
    const ml = d.festivalsMl.join(", "), en = d.festivalsEn.join(", ");
    if (ml === en) return "";
    return lang === "en" ? ml : en;
  };

  // ------------------------------------------------------------- rendering

  function render(doc) {
    const ml = doc.malayalam;
    const nb = neighbours(doc.month);
    const spanned = ml.monthsSpanned;
    const mlMonthText = spanned.map((m) => esc(m[lang] || m.ml)).join(" – ");
    const years = ml.kollavarshamYears.join("–");
    const lunarText = (ml.lunarMonthsSpanned || []).join(" – ");

    app.innerHTML = "";
    app.removeAttribute("aria-busy");
    const wrap = el("div", "wrap");

    // masthead — on mobile this is the dark header band with ‹ ›
    const mast = el("div", "masthead");
    const mhPrev = el("button", "mh-prev", ICON.prev); mhPrev.disabled = !nb.prev;
    mhPrev.title = "Previous month";
    mhPrev.addEventListener("click", () => { if (nb.prev) location.hash = `#/${nb.prev}`; });
    const mhNext = el("button", "mh-next", ICON.next); mhNext.disabled = !nb.next;
    mhNext.title = "Next month";
    mhNext.addEventListener("click", () => { if (nb.next) location.hash = `#/${nb.next}`; });
    mast.appendChild(mhPrev);
    mast.appendChild(el("div", "stack-left",
      `<h1 class="disp">${doc.gregorian.replace(/ (\d{4})$/, ' <em>$1</em>')}</h1>`
    ));
    mast.appendChild(el("div", "ml-months ml",
      `<span class="names">${mlMonthText}</span>` +
      (lunarText ? `<span class="lunar">${esc(lunarText)}</span>` : "") +
      `<span class="yr">${years}</span>`
    ));
    mast.appendChild(mhNext);
    attachMonthSwipe(mast, nb);
    wrap.appendChild(mast);

    // month nav — one row, all controls equal weight:
    //   ‹   [Today]   [ November 2026 ▾ ]   ›   [ Look up date ▾ ]
    // The middle button opens a month/year picker (buildMonthPicker) instead
    // of the old dd/mm/yyyy triplet. Today sits beside it, same pill style,
    // so the row reads as one "jump to" cluster rather than a stray link.
    // "Look up date" sits outside the arrows (they page months, it doesn't).
    const nav = el("div", "monthnav");
    const r1 = el("div", "nav-row nav-jump");

    const bPrev = el("button", "arrow arrow-prev", ICON.prev); bPrev.disabled = !nb.prev;
    bPrev.title = "Previous month";
    bPrev.addEventListener("click", () => { if (nb.prev) location.hash = `#/${nb.prev}`; });
    const bNext = el("button", "arrow arrow-next", ICON.next); bNext.disabled = !nb.next;
    bNext.title = "Next month";
    bNext.addEventListener("click", () => { if (nb.next) location.hash = `#/${nb.next}`; });

    r1.appendChild(bPrev);

    if (INDEX.months.includes(todayISO().slice(0, 7))) {
      const bToday = el("button", "today-btn disp", "Today");
      bToday.addEventListener("click", () => {
        if (location.hash.toLowerCase() === "#/today") route();  // re-route even if same month
        else location.hash = "#/today";
      });
      r1.appendChild(bToday);
    }

    r1.appendChild(buildMonthPicker(doc.month, doc.gregorian));
    r1.appendChild(bNext);
    r1.appendChild(buildMonthPicker(doc.month, null, "fest"));

    nav.appendChild(r1);
    wrap.appendChild(nav);

    // weekday header (Monday-start; Sunday flagged, as on Kerala calendars)
    const wk = el("div", "weekdays");
    WD_ORDER.forEach((w) => {
      const s = el("span", w === "Sun" ? "wknd" : null, w);
      wk.appendChild(s);
    });
    wrap.appendChild(wk);

    // grid / list
    const grid = el("div", "grid");
    for (let i = 0; i < ml.firstWeekday; i++) grid.appendChild(el("div", "cell empty"));
    ml.days.forEach((d, idx) => grid.appendChild(dayCell(d, idx === 0, doc)));
    wrap.appendChild(grid);

    // legend
    const leg = el("div", "legend disp");
    leg.innerHTML =
      `<span class="item">${MOON.full} Purnima</span>` +
      `<span class="item">${MOON.new} Amavasya</span>` +
      `<span>Festivals &amp; month starts in vermilion</span>` +
      `<span class="push">Tithi &amp; nakshatram end in nazhika–vinazhika from sunrise</span>`;
    wrap.appendChild(leg);

    app.appendChild(wrap);
    syncStickyOffsets();
  }

  // Three sticky layers stack on mobile (site-header / masthead / monthnav).
  // Their exact heights depend on fonts + wrap, so rather than hardcode the
  // `top:` chain we measure the two upper layers after each render and write
  // --hdr-h / --band-h; the CSS `top` calcs read those. Desktop ignores them.
  function syncStickyOffsets() {
    if (!window.matchMedia("(max-width: 640px)").matches) return;
    requestAnimationFrame(() => {
      const h = (sel) => {
        const n = document.querySelector(sel);
        return n ? Math.round(n.getBoundingClientRect().height) : 0;
      };
      const root = document.documentElement.style;
      const hdr = h(".site-header");
      const band = h(".masthead");
      if (hdr) root.setProperty("--hdr-h", hdr + "px");
      if (band) root.setProperty("--band-h", band + "px");
    });
  }
  window.addEventListener("resize", syncStickyOffsets);
  // web fonts change the layer heights after first paint; re-measure once ready
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(syncStickyOffsets);
  }

  function dayCell(d, isFirst, doc) {
    const wknd = d.wd === "Sun" ? "sun" : (d.wd === "Sat" ? "sat" : "");
    const cell = el("div", `cell clickable ${wknd}${d.monthStart ? " month-start" : ""}${d.lunarMonthStart ? " lunar-start" : ""}${d.date === todayISO() ? " today" : ""}`);
    cell.dataset.date = d.date;   // used by positionMonthList to scroll to a day
    // navigate to the day so the URL is shareable; route() opens the detail
    cell.addEventListener("click", () => { location.hash = `#/${d.date}`; });

    // Grid cells lead with whichever language the toggle picked; the font
    // class (.ml / .disp) follows the same choice so Manjari/Besley render.
    const fontCls = lang === "ml" ? "ml" : "disp";
    const kvMonthName = lang === "ml" ? d.kvMonth.ml : d.kvMonth.en;
    const nakName = lang === "ml" ? d.nak.ml : (d.nak.en || d.nak.ml);
    const tithiName = lang === "ml" ? d.tithi.ml : (d.tithi.en || d.tithi.ml);

    const moon = d.moon ? MOON[d.moon] : "";
    const fest = festText(d);
    const festHtml = fest ? `<span class="fest ${fontCls}">${esc(fest)}</span>` : "";
    // Same text, second slot: the desktop cell shows it in .aside (top-right);
    // the phone list has no .aside, so it rides at the top of .pan in vermilion.
    const panFestHtml = fest ? `<div class="pan-fest ${fontCls}">${esc(fest)}</div>` : "";
    // Sanskrit amanta lunar-month name: on the day the month begins, and —
    // like the KV month tag — muted on the grid's first day so the
    // in-progress lunar month is named too. (Latin transliteration only —
    // no separate Malayalam form in the data — so the toggle doesn't apply.)
    const lunarName = d.lunarMonthStart || (isFirst ? d.lunarMonth : "");
    const lunarHtml = lunarName
      ? `<span class="lunar-month${d.lunarMonthStart ? "" : " muted"}">${esc(lunarName)}</span>`
      : "";

    // On a KV month-start day the KV date rides up to a strip in the content
    // column ("കുംഭം 1"), aligned with the nakshatram; the date column then
    // shows only the weekday + big Gregorian number. Every other day keeps the
    // KV day number under the big date in the date column.
    //  (grid's first day: also show the in-progress month, muted, no border.)
    let monthStrip = "";
    if (d.monthStart) {
      monthStrip = `<div class="mstrip ${fontCls}">${esc(kvMonthName)} 1</div>`;
    } else if (isFirst) {
      monthStrip = `<div class="mstrip muted ${fontCls}">${esc(kvMonthName)} ${d.kv}</div>`;
    }
    const kvUnderDate = (d.monthStart || isFirst) ? "" : `<span class="kv-b">${d.kv}</span>`;

    // month tag kept for the DESKTOP grid (top-right of the cell)
    let tag = "";
    if (d.monthStart) tag = `<span class="mtag ${fontCls}">${esc(kvMonthName)} 1</span>`;
    else if (isFirst) tag = `<span class="mtag muted ${fontCls}">${esc(kvMonthName)}</span>`;
    const kvHtml = d.monthStart ? "" : `<span class="kv">${d.kv}</span>`;

    // One structure, reflowed per breakpoint by CSS.
    cell.innerHTML =
      `<div class="head">${kvHtml}${tag}</div>` +
      `<div class="num">` +
        `<span class="wd">${d.wd}</span>` +
        `<span class="date disp">${d.g}</span>` +
        kvUnderDate +
      `</div>` +
      `<div class="aside">${lunarHtml}${moon}${festHtml}</div>` +
      `<div class="pan">` +
        monthStrip +
        (lunarName ? `<div class="pan-lunar${d.lunarMonthStart ? "" : " muted"}">${esc(lunarName)}</div>` : "") +
        panFestHtml +
        `<div class="nak ${fontCls}">${esc(nakName)} <span class="nz">${d.nak.endNazhika}</span>` +
          (moon ? `<span class="moon-slot">${moon}</span>` : "") +
        `</div>` +
        `<div class="tithi ${fontCls}">${esc(tithiName)} <span class="nz">${d.tithi.endNazhika}</span></div>` +
      `</div>`;
    return cell;
  }

  // ------------------------------------------------------------- detail

  function openDetail(d, doc) {
    const paksha = PAKSHA_ML[d.tithi.paksha] || "";
    const [gMonth, gYear] = doc.gregorian.split(" ");

    // Only the panchangam DATA fields (nakshatram, tithi, month names,
    // festival text) flip primary/secondary with the language toggle.
    // Labels, the weekday name, and the holiday status stay fixed English —
    // they're UI chrome, not calendar data.
    // .primary/.gloss carry the size+color; .ml/.disp carry the font.
    const pair = (mlText, enText, glossCls) => lang === "ml"
      ? `<span class="primary ml">${esc(mlText)}</span>` +
        (enText ? ` <span class="gloss disp ${glossCls}">${esc(enText)}</span>` : "")
      : `<span class="primary disp">${esc(enText || mlText)}</span>` +
        (enText ? ` <span class="gloss ml ${glossCls}">${esc(mlText)}</span>` : "");

    const nak2 = d.nak2
      ? `<div class="dd-row wide sep"><span class="k">Second nakshatram</span>` +
        `<span class="v">${pair(d.nak2.ml, d.nak2.en, "en")}` +
        ` <span class="tl">ends ${d.nak2.endNazhika}</span></span></div>`
      : "";
    const fest = festText(d);
    const festGloss = festTextGloss(d);
    const holiday = d.publicHoliday ? "Public" : (d.bankHoliday ? "Bank" : "—");

    dlg.innerHTML =
      `<button class="dd-close" type="button">Close${ICON.close}</button>` +
      `<div class="dd-head">` +
        `<button class="dd-nav dd-prev" type="button" aria-label="Previous day">${ICON.prev}</button>` +
        `<div class="dd-when">` +
          `<div class="wd"><span class="disp">${WD_FULL[d.wd]}</span> · ` +
            `<span class="ml">${esc(d.wdMl)}</span></div>` +
          `<div class="big"><span class="date disp">${d.g}</span>` +
            `<span class="mo disp">${gMonth}<br>${gYear}</span></div>` +
        `</div>` +
        `<button class="dd-nav dd-next" type="button" aria-label="Next day">${ICON.next}</button>` +
      `</div>` +
      `<div class="dd-body">` +

        `<div class="dd-feature">` +
          `<div class="icon"><svg viewBox="0 0 40 40" width="26" height="26">` +
            `<path d="M20 2 L23.6 14.5 L36.5 14.5 L26 22.3 L29.8 34.8 L20 27 L10.2 34.8 L14 22.3 L3.5 14.5 L16.4 14.5 Z" fill="#262019"/>` +
          `</svg></div>` +
          `<div class="grow"><div class="lab">Nakshatram</div>` +
            `<div class="name">${pair(d.nak.ml, d.nak.en, "en")}</div>` +
            `<div class="meta">` +
              `<div class="mrow"><span class="n">${fmtNazhika(d.nak.endNazhika)}</span> ` +
                `<span class="u">nazhika · vinazhika</span></div>` +
              `<div class="ends">${nazhikaToHM(d.nak.endNazhika)}</div>` +
            `</div></div>` +
        `</div>` +

        `<div class="dd-feature">` +
          `<div class="icon"><svg viewBox="0 0 40 40" width="30" height="30">` +
            `<circle cx="20" cy="20" r="14" fill="none" stroke="#262019" stroke-width="1.5"/>` +
            `<circle cx="15" cy="16" r="2.2" fill="#262019"/>` +
            `<circle cx="24" cy="22" r="3" fill="#262019"/>` +
            `<circle cx="18" cy="26" r="1.6" fill="#262019"/>` +
          `</svg></div>` +
          `<div class="grow"><div class="lab">Tithi</div>` +
            `<div class="name">${pair(d.tithi.ml, d.tithi.en, "en")}` +
              (paksha ? ` <span class="paksha ml">· ${paksha}</span>` : "") +
            `</div>` +
            `<div class="meta">` +
              `<div class="mrow"><span class="n">${fmtNazhika(d.tithi.endNazhika)}</span> ` +
                `<span class="u">nazhika · vinazhika</span></div>` +
              `<div class="ends">${nazhikaToHM(d.tithi.endNazhika)}</div>` +
            `</div></div>` +
        `</div>` +

        `<div class="dd-grid">` +
        `<div class="dd-row"><span class="k">Malayalam month</span>` +
          `<span class="v">${pair(d.kvMonth.ml, d.kvMonth.en, "tl")}</span></div>` +
        (d.lunarMonth
          ? `<div class="dd-row"><span class="k">Lunar month</span>` +
            `<span class="v disp">${esc(d.lunarMonth)}</span></div>`
          : "") +
        `<div class="dd-row"><span class="k">Kollavarsham date</span>` +
          `<span class="v disp">${doc.malayalam.kollavarshamYears.join("–")} · ${d.kv}</span></div>` +
        `<div class="dd-row"><span class="k">Tithi number</span>` +
          `<span class="v disp">${d.tithi.num} <span style="color:var(--faint)">/ 30</span>` +
          `<span class="tl"> · ${moonPhaseShort(d)}</span></span></div>` +
        nak2 +
        `<div class="dd-row wide${d.nak2 ? "" : " sep"}"><span class="k">Observances</span>` +
          `<span class="v ${lang === "ml" ? "ml" : "disp"}" style="color:var(--vermilion);font-size:16px">` +
          (fest
            ? `<a href="festivals.html" style="color:inherit;text-decoration:none">${esc(fest)}</a>`
            : "—") +
          (festGloss ? ` <span class="gloss ${lang === "ml" ? "disp" : "ml"}">${esc(festGloss)}</span>` : "") +
          `</span></div>` +
        `<div class="dd-row wide"><span class="k">Holiday</span>` +
          `<span class="v disp" style="color:var(--muted);font-size:14px">${holiday}</span></div>` +
        `</div>` +
        `<div class="dd-back">` +
          `<button class="back-btn" type="button">&#8249;&nbsp; Back to calendar</button>` +
        `</div>` +
      `</div>`;

    dlg.querySelector(".dd-close").addEventListener("click", closeDetail);
    dlg.querySelector(".dd-back .back-btn").addEventListener("click", closeDetail);
    detailDate = d.date;
    [[".dd-prev", -1], [".dd-next", 1]].forEach(([sel, n]) => {
      const b = dlg.querySelector(sel);
      b.disabled = !hasDay(shiftISO(d.date, n));
      b.addEventListener("click", () => stepDetail(n));
    });
    // already open when stepping within a month: only the content changed
    if (!dlg.open) {
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
    }
    // keep keyboard focus on the arrow that was used, across the re-render
    if (refocusSel) {
      const b = dlg.querySelector(refocusSel);
      if (b && !b.disabled) b.focus();
      refocusSel = null;
    }
  }

  // ‹ › in the day view: step a day, crossing months. location.replace
  // keeps it to one history entry, so Back still leaves the day view
  // rather than walking back through every day looked at.
  let detailDate = null;
  let refocusSel = null;
  const shiftISO = (iso, n) => {
    const [y, m, dd] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10);
  };
  const hasDay = (iso) => INDEX.months.includes(iso.slice(0, 7));
  function stepDetail(n) {
    if (!detailDate || !dlg.open) return;
    const target = shiftISO(detailDate, n);
    if (!hasDay(target)) return;
    if (document.activeElement && document.activeElement.classList.contains("dd-nav")) {
      refocusSel = n < 0 ? ".dd-prev" : ".dd-next";
    }
    location.replace(`#/${target}`);
  }

  // Closing the day view returns the URL to the month (so a shared #/today link
  // still lands on the day, but the browser Back button and the × both step out).
  function closeDetail() {
    if (current && parseHash().day) {
      history.replaceState(null, "", `#/${current}`);
    }
    dlg.close();
  }

  dlg.addEventListener("click", (e) => {
    // click on the backdrop (outside the dialog's own box) closes it
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
      closeDetail();
    }
  });
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); closeDetail(); });

  function moonText(d) {
    if (d.moon === "full") return "Purnima · full moon";
    if (d.moon === "new") return "Amavasya · new moon";
    return d.tithi.paksha === "shukla" ? "Waxing" : "Waning";
  }

  // short phase for the inline "tithi number" cell: no "· full moon" tail
  function moonPhaseShort(d) {
    if (d.moon === "full") return "Purnima";
    if (d.moon === "new") return "Amavasya";
    return d.tithi.paksha === "shukla" ? "waxing" : "waning";
  }

  const fmtNazhika = (s) =>
    (s || "").replace("-", '<span style="color:var(--faint)">–</span>');

  // "NN-VV" nazhika–vinazhika is a pure duration after sunrise:
  //   1 nazhika = 24 min, 1 vinazhika = 24 s (1/60 nazhika).
  // So this converts to clock hours/minutes without needing the sunrise time.
  // (The Malayalam day runs sunrise-to-sunrise, so a value past ~18h ends
  // after midnight, still before the next sunrise.)
  function nazhikaHM(s) {
    const m = /^(\d+)-(\d+)$/.exec((s || "").trim());
    if (!m) return "";
    const mins = Math.round((+m[1]) * 24 + (+m[2]) * 0.4);
    return `${Math.floor(mins / 60)}h ${mins % 60}m`;
  }
  const nazhikaToHM = (s) =>
    nazhikaHM(s) ? `Ends ${nazhikaHM(s)} after sunrise` : "";

  const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  // ------------------------------------------------------------- routing

  const todayISO = () => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}` +
           `-${String(n.getDate()).padStart(2, "0")}`;
  };

  // Parse the hash into { month, day? }.
  //   #/2026-01        -> a month
  //   #/2026-01-15     -> a month + a day to open
  //   #/today          -> today's date, resolved now
  function parseHash() {
    let h = (location.hash || "").replace(/^#\/?/, "").trim().toLowerCase();
    if (h === "today") h = todayISO();
    let m = /^(\d{4}-\d{2})-(\d{2})$/.exec(h);
    if (m) return { month: m[1], day: `${m[1]}-${m[2]}` };
    if (/^\d{4}-\d{2}$/.test(h)) return { month: h, day: null };
    return { month: null, day: null };
  }

  function hashMonth() {
    return parseHash().month;
  }

  const MONTH_ABBR = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  // Which picker tab the trigger last opened. Kept across renders so someone
  // who thinks in Kollavarsham isn't re-picking "Malayalam" every time.
  let pickerTab = "en";  // "en" | "ml" | "lunar"

  // When a Malayalam/lunar month is picked, we route to the Gregorian month it
  // begins in and want the phone list to land on that start day (like "Today"
  // does for the current month). route() reads and clears this after render.
  let pendingScrollDate = null;  // "YYYY-MM-DD" | null

  // Malayalam solar month number (Chingam = 1) — only used to work out which
  // Kollavarsham year a month-start day belongs to for its caption.
  const ML_MONTH_NO = {
    Chingam: 1, Kanni: 2, Thulam: 3, Vrischikam: 4, Dhanu: 5, Makaram: 6,
    Kumbham: 7, Meenam: 8, Medam: 9, Edavam: 10, Mithunam: 11, Karkidakam: 12,
  };

  // ---- month-start index (built lazily, per Gregorian year) -----------------
  //
  // All three tabs navigate to a Gregorian "YYYY-MM" and all three step by
  // Gregorian year — the English tab directly, the other two by "the Gregorian
  // month this Malayalam / lunar month begins in". That mapping isn't in
  // index.json, but every month file already carries it per-day (d.monthStart
  // + d.kvMonth, d.lunarMonthStart), so we derive it: on first open of a
  // non-English tab for year Y we fetch that year's ~12 month files (tiny, and
  // cached for calendar nav anyway) and scan their days. Both lists come out
  // in Gregorian-date order. Result shape, cached in monthStarts.get(Y):
  //   { ml:    [{ date, monthKey, en, ml, kvYear }],   // KV solar months
  //     lunar: [{ date, monthKey, name, adhika }],     // Sanskrit amanta
  //     fest:  [{ date, monthKey, en, ml }] }          // "Look up date" list
  const monthStarts = new Map();

  // Observances that fall every month (Pradosham, Purnima, …) would swamp
  // the "Look up date" list; anything seen more than this often in a year
  // is left out. Real festivals land at most 2–3 times (adhika masa, or a
  // Dhanu star in both January and December).
  const FEST_MAX_PER_YEAR = 3;

  async function buildYearStarts(year) {
    if (monthStarts.has(year)) return monthStarts.get(year);
    const keys = INDEX.months.filter((m) => m.startsWith(String(year) + "-"));
    const docs = await Promise.all(keys.map((k) => loadMonth(k).catch(() => null)));
    const ml = [], lunar = [], festAll = [];
    const seenLunar = new Set();
    docs.forEach((doc) => {
      if (!doc) return;
      const kvSpan = doc.malayalam.kollavarshamYears || [];
      (doc.malayalam.days || []).forEach((d) => {
        (d.festivalsEn || []).forEach((en, i) => {
          festAll.push({ date: d.date, monthKey: doc.month, en, ml: (d.festivalsMl || [])[i] || en });
        });
        if (d.monthStart && d.kvMonth) {
          // KV year shown as an inline caption only (no grouping). A KV year
          // runs Chingam→Karkidakam, so in a file spanning two (…, N+1) the
          // month is the later year iff it's Chingam or after.
          const later = ML_MONTH_NO[d.kvMonth.en] >= ML_MONTH_NO.Chingam;
          const kvYear = kvSpan.length === 2 ? (later ? kvSpan[1] : kvSpan[0]) : kvSpan[0];
          ml.push({ date: d.date, monthKey: doc.month, ml: d.kvMonth.ml, kvYear });
        }
        if (d.lunarMonthStart) {
          // An adhika masa repeats the name within the year; tag the 2nd+.
          const adhika = seenLunar.has(d.lunarMonthStart);
          seenLunar.add(d.lunarMonthStart);
          lunar.push({ date: d.date, monthKey: doc.month, name: d.lunarMonthStart, adhika });
        }
      });
    });
    ml.sort((a, b) => a.date < b.date ? -1 : 1);
    lunar.sort((a, b) => a.date < b.date ? -1 : 1);
    const perName = new Map();
    festAll.forEach((f) => perName.set(f.en, (perName.get(f.en) || 0) + 1));
    const fest = festAll
      .filter((f) => perName.get(f.en) <= FEST_MAX_PER_YEAR)
      .sort((a, b) => a.date < b.date ? -1 : (a.date > b.date ? 1 : 0));
    const out = { ml, lunar, fest };
    monthStarts.set(year, out);
    return out;
  }

  const fmtStartWhen = (iso) => {
    const [, mm, dd] = iso.split("-");
    return `${MONTH_ABBR[Number(mm) - 1]} <em>${Number(dd)}</em>`;
  };

  // Trigger button + popover that replaces the old dd/mm/yyyy typing form.
  // On desktop the trigger names the Gregorian month, so it labels what the
  // ‹ › on either side step through; on phones those arrows live in the band
  // above, so it says "Go to month" instead (CSS in the max-width:640px
  // block does the swap). The popover has three tabs — English (a 3x4
  // Gregorian-month grid, clamped to what INDEX has), Malayalam
  // (Kollavarsham months as a list), Lunar (Sanskrit amanta months as a
  // list). Picking any entry routes to a Gregorian "YYYY-MM". On phones the
  // panel opens full-screen in a modal <dialog> (dialog.picker-sheet CSS).
  //
  // kind "fest" reuses the same popover/sheet and ‹ year › head for the
  // "Look up date" pill: no tabs, one list of the year's festivals in date
  // order; picking one opens that day.
  function buildMonthPicker(monthKey, gregorianText, kind = "month") {
    const isFest = kind === "fest";
    const title = isFest ? "Look up date" : "Go to month";
    const wrap = el("div", "picker");
    const trigger = el("button", "picker-trigger disp", "");
    trigger.type = "button";
    trigger.title = title;
    trigger.setAttribute("aria-haspopup", "true");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML =
      (isFest
        ? `<span class="pt-fixed">${title}</span>`
        : `<span class="pt-main">${esc(gregorianText)}</span>` +
          `<span class="pt-label">${title}</span>`) +
      `<svg class="pt-caret" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg>`;
    wrap.appendChild(trigger);

    // panel: the popover (desktop) or the panel inside sheetDlg (phones)
    let panel = null, sheetDlg = null;
    let panelYear = Number(monthKey.slice(0, 4));

    const closePanel = () => {
      if (!panel) return;
      panel.remove();
      if (sheetDlg) {
        if (sheetDlg.open) sheetDlg.close();
        sheetDlg.remove();
        sheetDlg = null;
      }
      panel = null;
      document.body.classList.remove("sheet-open");
      trigger.setAttribute("aria-expanded", "false");
      document.removeEventListener("mousedown", onOutside, true);
      document.removeEventListener("keydown", onKey, true);
    };
    const onOutside = (e) => {
      if (!wrap.contains(e.target) && !(panel && panel.contains(e.target))) closePanel();
    };
    const onKey = (e) => { if (e.key === "Escape") { closePanel(); trigger.focus(); } };

    // startDate: when a ML/lunar month is picked, the phone list should scroll
    // to the day that month begins (route -> positionMonthList reads this).
    const go = (key, startDate) => {
      pendingScrollDate = startDate || null;
      closePanel();
      if (location.hash === `#/${key}`) route();   // same month: re-run to scroll
      else location.hash = `#/${key}`;
    };

    const renderHead = (label) => {
      const hasPrev = INDEX.months.some((m) => Number(m.slice(0, 4)) < panelYear);
      const hasNext = INDEX.months.some((m) => Number(m.slice(0, 4)) > panelYear);
      const head = el("div", "picker-head");
      const yPrev = el("button", "picker-yr-nav", "‹"); yPrev.type = "button"; yPrev.disabled = !hasPrev;
      const yNext = el("button", "picker-yr-nav", "›"); yNext.type = "button"; yNext.disabled = !hasNext;
      yPrev.addEventListener("click", () => { panelYear -= 1; renderBody(); });
      yNext.addEventListener("click", () => { panelYear += 1; renderBody(); });
      head.append(yPrev, el("span", "picker-yr disp", label), yNext);
      return head;
    };

    const renderEnglish = (body) => {
      const yearMonths = INDEX.months.filter((m) => m.startsWith(String(panelYear) + "-"));
      body.appendChild(renderHead(String(panelYear)));
      const grid = el("div", "picker-grid");
      for (let mo = 1; mo <= 12; mo++) {
        const key = `${panelYear}-${String(mo).padStart(2, "0")}`;
        const has = yearMonths.includes(key);
        const btn = el("button", `picker-mo disp${key === monthKey ? " current" : ""}`, MONTH_ABBR[mo - 1]);
        btn.type = "button";
        if (!has) btn.disabled = true;
        else btn.addEventListener("click", () => go(key));
        grid.appendChild(btn);
      }
      body.appendChild(grid);
    };

    const renderList = (body, kind) => {
      body.appendChild(renderHead(String(panelYear)));
      const list = el("div", "picker-list");
      list.appendChild(el("div", "picker-loading disp", "Loading…"));
      body.appendChild(list);
      buildYearStarts(panelYear).then((starts) => {
        // guard against a fast year-flick landing an old result
        if (!panel || !body.isConnected) return;
        const rows = kind === "ml" ? starts.ml : starts.lunar;
        list.innerHTML = "";
        if (!rows.length) {
          list.appendChild(el("div", "picker-loading disp", "No data for this year."));
          return;
        }
        rows.forEach((r) => {
          const row = el("button",
            `picker-row${r.monthKey === monthKey ? " current" : ""}${r.adhika ? " adhika" : ""}`);
          row.type = "button";
          const name = kind === "ml"
            ? `<span class="r-name ml">${esc(r.ml)}</span>`
            : `<span class="r-name latin disp">${esc(r.name)}</span>`;
          const kv = (kind === "ml" && r.kvYear)
            ? `<span class="r-kv disp">${esc(String(r.kvYear))}</span>` : "";
          row.innerHTML =
            `<span class="r-lead">${name}${kv}</span>` +
            `<span class="r-when disp">${fmtStartWhen(r.date)}</span>`;
          row.addEventListener("click", () => go(r.monthKey, r.date));
          list.appendChild(row);
        });
        // bring the current month into view (the list can be a screenful) by
        // scrolling the list only — scrollIntoView would also move the page
        const cur = list.querySelector(".picker-row.current");
        if (cur) {
          list.scrollTop = cur.offsetTop - list.offsetTop - (list.clientHeight - cur.offsetHeight) / 2;
        }
      });
    };

    const renderFest = (body) => {
      body.appendChild(renderHead(String(panelYear)));
      const list = el("div", "picker-list");
      list.appendChild(el("div", "picker-loading disp", "Loading…"));
      body.appendChild(list);
      buildYearStarts(panelYear).then((starts) => {
        if (!panel || !body.isConnected) return;
        list.innerHTML = "";
        if (!starts.fest.length) {
          list.appendChild(el("div", "picker-loading disp", "No data for this year."));
          return;
        }
        const today = todayISO();
        starts.fest.forEach((f) => {
          const row = el("button", `picker-row${f.date < today ? " past" : ""}`);
          row.type = "button";
          const name = lang === "ml"
            ? `<span class="r-name fest ml">${esc(f.ml)}</span>`
            : `<span class="r-name fest latin disp">${esc(f.en)}</span>`;
          row.innerHTML =
            `<span class="r-lead">${name}</span>` +
            `<span class="r-when disp">${fmtStartWhen(f.date)}</span>`;
          row.addEventListener("click", () => {
            closePanel();
            if (location.hash === `#/${f.date}`) route();
            else location.hash = `#/${f.date}`;
          });
          list.appendChild(row);
        });
        // this year: start at the next festival; other years: at the top
        const next = list.querySelector(".picker-row:not(.past)");
        // (scroll the list only — scrollIntoView would also move the page)
        if (next) list.scrollTop = next.offsetTop - list.offsetTop - 6;
      });
    };

    const renderBody = () => {
      const body = panel.querySelector(".picker-body");
      body.innerHTML = "";
      if (isFest) renderFest(body);
      else if (pickerTab === "ml") renderList(body, "ml");
      else if (pickerTab === "lunar") renderList(body, "lunar");
      else renderEnglish(body);
    };

    const renderPanel = () => {
      panel.innerHTML = "";
      if (sheetDlg) {
        const bar = el("div", "sheet-bar");
        const x = el("button", "sheet-x", "×");
        x.type = "button";
        x.setAttribute("aria-label", "Close");
        x.addEventListener("click", () => { closePanel(); trigger.focus(); });
        bar.append(el("span", "sheet-title", title), x);
        panel.appendChild(bar);
      }

      if (!isFest) panel.appendChild(renderTabs());

      panel.appendChild(el("div", "picker-body"));
      renderBody();

      if (isFest) {
        panel.appendChild(el("div", "picker-foot disp",
          `<a href="festivals.html">How these dates are worked out&nbsp;›</a>`));
      }
    };

    const renderTabs = () => {
      const tabs = el("div", "picker-tabs");
      tabs.setAttribute("role", "tablist");
      const TABDEF = [
        { id: "en", label: "English" },
        { id: "ml", label: "Malayalam" },
        { id: "lunar", label: "Lunar" },
      ];
      TABDEF.forEach((t) => {
        const b = el("button", "picker-tab disp", esc(t.label));
        b.type = "button";
        b.setAttribute("role", "tab");
        b.setAttribute("aria-selected", String(pickerTab === t.id));
        b.addEventListener("click", () => {
          if (pickerTab === t.id) return;
          pickerTab = t.id;
          panelYear = Number(monthKey.slice(0, 4));
          tabs.querySelectorAll(".picker-tab").forEach((x, i) =>
            x.setAttribute("aria-selected", String(TABDEF[i].id === pickerTab)));
          renderBody();
        });
        tabs.appendChild(b);
      });
      return tabs;
    };

    trigger.addEventListener("click", () => {
      if (panel) { closePanel(); return; }
      panelYear = Number(monthKey.slice(0, 4));
      const sheet = window.matchMedia("(max-width: 640px)").matches;
      if (sheet) {
        // Full-screen modal <dialog> on <body>: the top layer keeps it above
        // the sticky header/band; Esc / Android back fire "cancel".
        sheetDlg = el("dialog", "picker-sheet");
        sheetDlg.setAttribute("aria-label", title);
        sheetDlg.addEventListener("cancel", (e) => { e.preventDefault(); closePanel(); trigger.focus(); });
        panel = el("div", "picker-panel is-sheet");
        sheetDlg.appendChild(panel);
        document.body.appendChild(sheetDlg);
        document.body.classList.add("sheet-open");
        sheetDlg.showModal();
        renderPanel();
      } else {
        panel = el("div", "picker-panel");
        wrap.appendChild(panel);
        renderPanel();
        document.addEventListener("mousedown", onOutside, true);
        document.addEventListener("keydown", onKey, true);
      }
      trigger.setAttribute("aria-expanded", "true");
    });

    return wrap;
  }

  function defaultMonth() {
    const key = todayISO().slice(0, 7);
    return INDEX.months.includes(key) ? key : INDEX.months[0];
  }

  // Phone-only: a horizontal swipe on the dark masthead band pages months,
  // same as the ‹ › buttons. Scoped to the band (not the day list, which is a
  // vertical scroller) and it never calls preventDefault, so the OS back /
  // forward edge-swipes are untouched. left swipe -> next, right -> prev.
  function attachMonthSwipe(mast, nb) {
    let x0 = null, y0 = null, t0 = 0, lock = null;  // lock: null | "x" | "y"
    const DECIDE = 12;   // px of movement before we commit to an axis
    const GO = 55;       // px of horizontal travel to count as a swipe
    const MAX_MS = 700;  // ignore slow drags

    mast.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 1) { x0 = null; return; }
      const t = e.touches[0];
      x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); lock = null;
    }, { passive: true });

    mast.addEventListener("touchmove", (e) => {
      if (x0 == null || lock === "y") return;
      const t = e.touches[0];
      const dx = t.clientX - x0, dy = t.clientY - y0;
      if (lock == null && Math.abs(dx) + Math.abs(dy) > DECIDE) {
        lock = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
      }
    }, { passive: true });   // passive: never blocks native gestures

    mast.addEventListener("touchend", (e) => {
      if (x0 == null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0, dy = t.clientY - y0;
      const ok = lock === "x" && Date.now() - t0 <= MAX_MS &&
                 Math.abs(dx) >= GO && Math.abs(dx) > Math.abs(dy) * 1.5;
      x0 = null;
      if (!ok) return;
      const target = dx < 0 ? nb.next : nb.prev;   // swipe left -> forward
      if (target) location.hash = `#/${target}`;
    }, { passive: true });
  }

  // Phone-only list positioning after a month renders. Glide one day-cell up
  // under the pinned band; which cell depends on how we got here:
  //   - a picked Malayalam/lunar month -> the day that month begins
  //   - the current month, no day open -> today's row
  //   - any other month                -> the first day of the month
  // Desktop grid barely scrolls, so this is a no-op there.
  function positionMonthList(want, hasDay, startDate) {
    if (!window.matchMedia("(max-width: 640px)").matches) return;

    let cell = null;
    if (startDate && startDate.slice(0, 7) === want) {
      cell = app.querySelector(`.cell[data-date="${startDate}"]`);
    } else if (want === todayISO().slice(0, 7) && !hasDay) {
      cell = app.querySelector(".cell.today");
    }
    if (!cell && !hasDay) cell = app.querySelector(".cell.clickable");   // day 1

    if (!cell) { window.scrollTo({ top: 0, behavior: "smooth" }); return; }

    // clear all three pinned layers: site-header + masthead + the nav-pill row
    const pinned = [".site-header", ".masthead", ".monthnav"].reduce((h, sel) => {
      const n = document.querySelector(sel);
      return h + (n ? n.getBoundingClientRect().height : 0);
    }, 0);
    const y = cell.getBoundingClientRect().top + window.scrollY - pinned - 8;
    window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  }

  async function route(isBoot) {
    const { month, day } = parseHash();
    const want = month || defaultMonth();
    if (!INDEX.months.includes(want)) {
      const lo = INDEX.months[0], hi = INDEX.months[INDEX.months.length - 1];
      app.innerHTML =
        `<div class="loading">No calendar data for ${esc(day || want)}.<br>` +
        `Available: ${esc(lo)} to ${esc(hi)}.</div>`;
      return;
    }

    const monthChanged = want !== current || !app.querySelector(".grid");
    current = want;

    try {
      const doc = await loadMonth(want);
      if (monthChanged) {
        if (dlg.open) dlg.close();
        render(doc);
        const nb = neighbours(want);
        [nb.prev, nb.next].forEach((m) => { if (m && !cache.has(m)) loadMonth(m).catch(() => {}); });
      }
      // open a specific day if the hash named one
      if (day) {
        const rec = (doc.malayalam.days || []).find((d) => d.date === day);
        if (rec) openDetail(rec, doc);
        else if (dlg.open) dlg.close();
      } else if (dlg.open) {
        dlg.close();
      }
      // on phones, re-position the freshly rendered month list; positionMonthList
      // picks the target cell (picked month-start / today / first of month).
      // Also runs when the picked month is the one already shown (monthChanged
      // false) so the scroll-to-start still happens.
      const scrollTo = pendingScrollDate;
      pendingScrollDate = null;   // one-shot: this render only
      if ((isBoot || monthChanged || scrollTo) && !day) {
        requestAnimationFrame(() => positionMonthList(want, false, scrollTo));
      }
    } catch (err) {
      app.innerHTML = `<div class="loading">Could not load ${esc(want)}.<br>${esc(err.message)}</div>`;
    }
  }

  window.addEventListener("hashchange", route);
  window.addEventListener("keydown", (e) => {
    if (!dlg.open) return;
    if (e.key === "Escape") closeDetail();
    else if (e.key === "ArrowLeft") stepDetail(-1);
    else if (e.key === "ArrowRight") stepDetail(1);
  });

  // ------------------------------------------------------------- boot

  (async () => {
    try {
      const res = await fetch("data/index.json");
      INDEX = await res.json();
    } catch (err) {
      app.innerHTML = `<div class="loading">Could not load the calendar index.</div>`;
      return;
    }
    if (!hashMonth()) {
      history.replaceState(null, "", `#/${defaultMonth()}`);
    }
    route(true);
  })();
})();

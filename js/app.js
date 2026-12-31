/* سینما زرین — منطق رابط کاربری، رزرو بلیت، فیلم و مسیر خروج */
(function () {
  "use strict";

  const K = window.ZarrinKit;
  const fa = K.fa;
  const PRICE = 150000;
  const DURATION = 30;
  const TOTAL_SEATS = K.ROWS * K.COLS;
  const STORAGE_KEY = "zarrin-cinema-reserved-v1";
  const TICKETS_KEY = "zarrin-cinema-tickets-v1";
  const PURCHASE_HINT_KEY = "zarrin-cinema-purchase-hint-v1"; // راهنمای خروج پس از نخستین خرید فقط یک‌بار نمایش داده می‌شود
  const SEED_RESERVED = [17, 34, 55, 70];
  const FILM_END_HOLD = 900; // مکث کوتاه پس از پایان فیلم پیش از بازگشت خودکار به نمای سالن (میلی‌ثانیه)
  const NOTICE_MS = 4200; // مدت نمایش نوتیفیکیشن خرید بلیط پیش از محوشدن خودکار (میلی‌ثانیه)
  const HINT_MS = 3000; // مدت روشن‌ماندن چراغ راهنمای بالای درب خروج و قفل‌بودن همهٔ عملیات (میلی‌ثانیه)
  const END_GUIDE_MS = 5000; // پس از پایان فیلم، راهنمای درب خروج (چراغ + کم‌نوری + راهنمای شناور) فقط ۵ ثانیه نمایش داده می‌شود
  const HALL_NAME = "سالن ۱ · پردهٔ طلایی";
  const FILM_NAME = "سفر به ستارهٔ زرین";

  const $ = (id) => document.getElementById(id);
  const el = {};
  let film = null;
  let cinema = null;
  let lastFrame = 0;
  let elapsed = 0;
  let toastTimer = null;
  let ticketTimer = null;
  let filmEndTimer = null;
  let noticeTimer = null;
  let noticeLeaveTimer = null;
  let hintTimer = null;
  let endGuideTimer = null;
  let purchaseHintArmed = false;
  let focusBeforeModal = null;

  const state = {
    hasEntered: false,
    view: "overview", // overview | pov | exiting | exit
    selectedSeatId: null,
    finishedSeatId: null, // صندلی‌ای که فیلم در آن تا پایان دیده شد
    hoveredSeatId: null,
    reserved: new Set(SEED_RESERVED),
    userReserved: new Set(),
    tickets: {}, // شناسهٔ صندلی → { seat, at, dateLabel } اطلاعات بلیط‌های خریداری‌شده
    modal: null, // rules | map | confirm | ticket | tickets
    hasFinishedFilm: false,
    overviewFromEnd: false, // به نمای سالن برگشته‌ایم (نمای پایان فیلم)
    endGuide: false, // راهنمای ۵ ثانیه‌ای پایان فیلم (چراغ درب خروج + کم‌نوری + راهنمای شناور) فعال است
    returningFromFilm: false, // دوربین در حال بازگشت از نمای صندلی به نمای سالن است
    pendingReserveId: null,
    confirmTrigger: null,
    film: { time: 0, playing: true, ended: false, loop: true, dirty: true },
    lastReservedSeatId: null,
    hinting: false, // چراغ راهنمای بالای درب خروج روشن است و در این مدت هیچ عملیاتی مجاز نیست
    hintKind: null, // exit | purchase
    hintFilmResume: false, // فیلم در طول راهنما متوقف می‌شود و پس از راهنمای خرید دوباره ادامه می‌یابد
    pendingPurchaseHint: false, // پس از نخستین خرید، به‌محض رسیدن دوربین به نمای سالن نمایش داده می‌شود
    purchaseHintShown: false, // راهنمای پس از خرید فقط بار اول نمایش داده می‌شود
  };

  function formatPrice(n) {
    return fa(String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "٬"));
  }
  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `${fa(mm)}:${fa(ss)}`;
  }
  function isPortrait() {
    return window.innerHeight > window.innerWidth * 1.05;
  }
  function positionNote(x) {
    const ax = Math.abs(x);
    if (ax <= 3.6) return "دید نزدیک به مرکز";
    if (ax <= 6.0) return "دید کمی مورب";
    return "دید مورب از کناره";
  }
  function rowZone(r) {
    if (r === 1) return "ردیف اول، نزدیک‌ترین به پرده";
    if (r <= 3) return "ردیف میانی با دید متعادل";
    if (r <= 5) return "ردیف عقب با دید باز";
    return "آخرین ردیف با بیشترین اشراف";
  }

  function loadUserReserved() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(arr)) return new Set();
      return new Set(arr.filter((n) => Number.isInteger(n) && n >= 1 && n <= TOTAL_SEATS));
    } catch (err) {
      return new Set();
    }
  }
  function saveUserReserved() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(state.userReserved)));
    } catch (err) {
      /* ذخیره‌سازی محلی در دسترس نیست؛ رزرو در همین نشست معتبر است */
    }
  }

  /* ---------- بلیط‌های خریداری‌شده (اطلاعات کامل هر خرید) ---------- */
  function loadTickets() {
    const map = {};
    try {
      const raw = window.localStorage.getItem(TICKETS_KEY);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list)) {
        list.forEach((t) => {
          if (t && Number.isInteger(t.seat) && t.seat >= 1 && t.seat <= TOTAL_SEATS) {
            map[t.seat] = {
              seat: t.seat,
              at: typeof t.at === "number" && isFinite(t.at) ? t.at : null,
              dateLabel: typeof t.dateLabel === "string" ? t.dateLabel : "",
            };
          }
        });
      }
    } catch (err) {
      /* اطلاعات بلیط در دسترس نیست؛ از فهرست صندلی‌های رزروشده بازسازی می‌شود */
    }
    return map;
  }
  function saveTickets() {
    try {
      const list = Object.keys(state.tickets)
        .map((k) => state.tickets[k])
        .filter((t) => t && state.userReserved.has(t.seat))
        .sort((a, b) => (a.at || 0) - (b.at || 0));
      window.localStorage.setItem(TICKETS_KEY, JSON.stringify(list));
    } catch (err) {
      /* ذخیره‌سازی محلی در دسترس نیست */
    }
  }
  function loadPurchaseHintShown() {
    try {
      return window.localStorage.getItem(PURCHASE_HINT_KEY) === "1";
    } catch (err) {
      return false;
    }
  }
  function savePurchaseHintShown() {
    try {
      window.localStorage.setItem(PURCHASE_HINT_KEY, "1");
    } catch (err) {
      /* ذخیره‌سازی محلی در دسترس نیست */
    }
  }
  function formatTicketDate(d) {
    try {
      return new Intl.DateTimeFormat("fa-IR", {
        calendar: "persian", year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
      }).format(d);
    } catch (err) {
      const p2 = (n) => String(n).padStart(2, "0");
      return fa(`${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}`);
    }
  }
  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  // سالن تنها یک درب خروج دارد (سمت راست سالن) و همهٔ صندلی‌ها به همان درب راهنمایی می‌شوند
  function exitDoor() {
    return K.exitDoorInfo(1);
  }
  function exitDoorTitle(door) {
    return `${door.name} — ${door.sideLabel}`;
  }
  function exitDoorGuide(door) {
    return `پس از پایان فیلم از ${door.name} (${door.sideLabel}) خارج شوید؛ چراغ سبز بالای همین درب روشن می‌شود.`;
  }

  /* ---------- پیام‌ها ---------- */
  function showToast(message, ms = 3400) {
    el.toast.textContent = message;
    el.toast.hidden = false;
    el.toast.style.animation = "none";
    void el.toast.offsetWidth;
    el.toast.style.animation = "";
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.toast.hidden = true;
    }, ms);
  }

  /* ---------- نوتیفیکیشن خرید و شمارندهٔ بلیط‌ها ---------- */
  function hidePurchaseNotice() {
    window.clearTimeout(noticeTimer);
    window.clearTimeout(noticeLeaveTimer);
    noticeTimer = null;
    noticeLeaveTimer = null;
    if (!el.purchaseNotice) return;
    el.purchaseNotice.classList.remove("is-leaving");
    el.purchaseNotice.hidden = true;
  }
  function positionPurchaseNotice() {
    if (!el.purchaseNotice) return;
    const dock = state.view === "pov" ? el.dockPov : el.dockOverview;
    const rect = dock && !dock.hidden ? dock.getBoundingClientRect() : null;
    el.purchaseNotice.style.bottom = rect && rect.height > 0
      ? Math.round(Math.max(16, window.innerHeight - rect.top + 14)) + "px"
      : "";
  }
  // پس از خرید، نوتیفیکیشن کوتاهی صندلی خریداری‌شده و درب خروج راهنمای او را نشان می‌دهد و خودش پس از چند ثانیه می‌رود
  function showPurchaseNotice(id) {
    if (id == null || !el.purchaseNotice) return;
    const door = exitDoor();
    window.clearTimeout(noticeTimer);
    window.clearTimeout(noticeLeaveTimer);
    el.purchaseNoticeTitle.textContent = `صندلی شمارهٔ ${fa(id)} با موفقیت رزرو و خریداری شد`;
    el.purchaseNoticeText.textContent = `پرداخت‌شده · ${formatPrice(PRICE)} تومان · پس از پایان فیلم از ${door.name} (${door.sideLabel}) خارج شوید.`;
    positionPurchaseNotice();
    el.purchaseNotice.classList.remove("is-leaving");
    el.purchaseNotice.hidden = false;
    // اجرای دوبارهٔ انیمیشن ورود و نوار زمان برای خریدهای پیاپی
    const bar = el.purchaseNotice.querySelector(".purchase-notice-bar");
    el.purchaseNotice.style.animation = "none";
    if (bar) bar.style.animation = "none";
    void el.purchaseNotice.offsetWidth;
    el.purchaseNotice.style.animation = "";
    if (bar) bar.style.animation = "";
    noticeLeaveTimer = window.setTimeout(() => {
      el.purchaseNotice.classList.add("is-leaving");
    }, NOTICE_MS - 320);
    noticeTimer = window.setTimeout(() => {
      el.purchaseNotice.hidden = true;
      el.purchaseNotice.classList.remove("is-leaving");
      noticeTimer = null;
      noticeLeaveTimer = null;
    }, NOTICE_MS);
  }
  function updateTicketsButton(bump) {
    if (!el.myTicketsBtn) return;
    const count = state.userReserved.size;
    el.myTicketsCount.textContent = fa(count);
    el.myTicketsBtn.classList.toggle("has-tickets", count > 0);
    el.myTicketsBtn.setAttribute("aria-label", count > 0 ? `بلیط‌های من — ${fa(count)} بلیط خریداری‌شده` : "بلیط‌های من — بدون بلیط");
    if (bump) {
      el.myTicketsBtn.classList.remove("is-bumped");
      void el.myTicketsBtn.offsetWidth;
      el.myTicketsBtn.classList.add("is-bumped");
    }
    if (el.dockTicketHint) {
      if (count > 0) {
        const door = exitDoor();
        el.dockTicketHint.textContent = `${fa(count)} بلیت خریداری‌شده · ${exitDoorTitle(door)}`;
        el.dockTicketHint.hidden = false;
      } else {
        el.dockTicketHint.textContent = "";
        el.dockTicketHint.hidden = true;
      }
    }
  }
  function renderMyTickets() {
    if (!el.myTicketsList) return;
    const ids = Array.from(state.userReserved).reverse(); // تازه‌ترین خرید بالای فهرست
    el.myTicketsTotal.textContent = `${fa(ids.length)} بلیط`;
    el.myTicketsList.innerHTML = "";
    if (!ids.length) {
      const empty = document.createElement("div");
      empty.className = "mytickets-empty";
      empty.innerHTML =
        '<span class="mytickets-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 8a2 2 0 002-2h12a2 2 0 002 2v2a2 2 0 000 4v2a2 2 0 00-2 2H6a2 2 0 00-2-2v-2a2 2 0 000-4z"/><path d="M9 6v2M9 11v2M9 16v2"/></svg></span>' +
        '<b>هنوز بلیطی نخریده‌اید</b>' +
        '<p>روی یکی از صندلی‌های آزاد سالن کلیک کنید، فیلم را از همان زاویه ببینید و با «رزرو این صندلی» بلیط خود را تهیه کنید. بلیط‌های خریداری‌شده یک‌به‌یک در همین بخش نمایش داده می‌شوند.</p>';
      el.myTicketsList.appendChild(empty);
      return;
    }
    const frag = document.createDocumentFragment();
    ids.forEach((id) => {
      const def = K.seatDef(id);
      const rec = state.tickets[id] || { at: null, dateLabel: "" };
      const door = exitDoor();
      const dateText = rec.dateLabel || "پیش‌تر خریداری‌شده";
      const card = document.createElement("article");
      card.className = "my-ticket";
      card.dataset.seat = String(id);
      card.innerHTML =
        '<div class="my-ticket-main">' +
          '<div class="my-ticket-seat"><small>صندلی شماره</small><strong>' + fa(id) + '</strong><small>ردیف ' + fa(def.row) + '</small><small>جایگاه ' + fa(def.col) + '</small></div>' +
          '<div class="my-ticket-info">' +
            '<div class="my-ticket-top">' +
              '<b>بلیط فیلم ' + FILM_NAME + '</b>' +
              '<span class="my-ticket-paid"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg>پرداخت‌شده</span>' +
            '</div>' +
            '<dl class="my-ticket-rows">' +
              '<div><dt>سالن</dt><dd>' + HALL_NAME + '</dd></div>' +
              '<div><dt>وضعیت پرداخت</dt><dd>پرداخت‌شده</dd></div>' +
              '<div><dt>هزینهٔ بلیت</dt><dd>' + formatPrice(PRICE) + ' تومان</dd></div>' +
              '<div><dt>درب خروج</dt><dd class="is-door">' + exitDoorTitle(door) + '</dd></div>' +
              '<div class="is-wide"><dt>زمان خرید</dt><dd>' + escapeHtml(dateText) + '</dd></div>' +
            '</dl>' +
          '</div>' +
        '</div>';
      frag.appendChild(card);
    });
    el.myTicketsList.appendChild(frag);
  }
  function openMyTickets() {
    if (state.hinting || !state.hasEntered) return;
    if (state.view === "exiting" || state.view === "exit") return;
    clearHover();
    renderMyTickets();
    state.modal = "tickets";
    openOverlay(el.myTicketsOverlay, el.myTicketsClose);
    updateExitGuideState();
  }

  /* ---------- مراحل ---------- */
  function updateSteps() {
    let current = 1;
    if (state.hasEntered) {
      if (state.view === "overview") current = state.hasFinishedFilm ? 4 : 2;
      else if (state.view === "pov") {
        const reservedNow = state.selectedSeatId != null && state.reserved.has(state.selectedSeatId);
        current = reservedNow || state.film.ended || state.hasFinishedFilm ? 4 : 3;
      } else current = 4;
    }
    const order = ["rules", "seat", "reserve", "watch"];
    el.stepItems.forEach((li, idx) => {
      const n = idx + 1;
      li.classList.toggle("is-done", state.hasEntered && n < current);
      li.classList.toggle("is-active", n === current);
      if (n === current) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
    void order;
  }

  /* ---------- فیلم ---------- */
  function cancelFilmEndReturn() {
    if (filmEndTimer != null) {
      window.clearTimeout(filmEndTimer);
      filmEndTimer = null;
    }
  }
  // تنها درب خروج سالن در سمت راست است؛ خروج همیشه به همان سمت انجام می‌شود
  function exitSide() {
    return 1;
  }
  function resetFilmForOverview() {
    const f = state.film;
    f.time = 0;
    f.playing = true;
    f.ended = false;
    f.loop = true;
    f.dirty = true;
    lastFrame = performance.now();
  }
  function resetFilmForPov() {
    const f = state.film;
    f.time = 0;
    f.playing = true;
    f.ended = false;
    f.loop = false;
    f.dirty = true;
    lastFrame = performance.now();
  }
  function replayFilm() {
    if (state.hinting) return;
    const fromOverview = state.view === "overview" && state.overviewFromEnd;
    const fromPovEnded = state.view === "pov" && state.film.ended;
    if (!fromOverview && !fromPovEnded) return;
    const id = fromOverview ? state.finishedSeatId : state.selectedSeatId;
    if (id == null) return;
    cancelFilmEndReturn();
    cancelEndGuide();
    clearHover();
    if (state.modal) closeModal(state.modal, false);
    state.pendingPurchaseHint = false;
    state.hasFinishedFilm = false;
    state.overviewFromEnd = false;
    state.returningFromFilm = false;
    state.finishedSeatId = null;
    state.view = "pov";
    state.selectedSeatId = id;
    cinema.setExitLamp(null, false);
    cinema.setHallDim(false);
    if (!state.reserved.has(id)) cinema.setSeatState(id, "selected");
    cinema.goToSeat(id, 1.35);
    resetFilmForPov();
    updateDocks();
    updateSteps();
    updateExitGuideState();
  }
  function onFilmEnded() {
    const f = state.film;
    f.ended = true;
    f.playing = false;
    f.time = DURATION;
    state.hasFinishedFilm = true;
    if (state.view === "pov") state.finishedSeatId = state.selectedSeatId;
    updateFilmUI();
    updateSteps();
    updateExitGuideState();
    cancelFilmEndReturn();
    const watchedId = state.finishedSeatId;
    // فقط اگر صندلی از قبل رزرو شده باشد، پس از مکث کوتاه خودکار به نمای سالن برمی‌گردیم؛
    // در غیر این صورت در نمای صندلی می‌مانیم تا کاربر خودش رزرو کند یا با «بازگشت به نمای سالن» برگردد.
    if (state.view === "pov" && watchedId != null && state.reserved.has(watchedId)) {
      filmEndTimer = window.setTimeout(() => {
        filmEndTimer = null;
        if (!state.hasFinishedFilm || state.view !== "pov" || state.selectedSeatId !== watchedId || !state.film.ended) return;
        if (state.modal === "ticket") return; // بستن بلیت خودش بازگشت به نمای سالن را انجام می‌دهد
        returnToOverviewAfterFilm();
      }, FILM_END_HOLD);
    }
  }
  function returnToOverviewAfterFilm() {
    if (state.hinting) return;
    cancelFilmEndReturn();
    cancelEndGuide();
    clearHover();
    const side = exitSide();
    state.selectedSeatId = null;
    state.hoveredSeatId = null;
    state.view = "overview";
    state.returningFromFilm = true;
    state.overviewFromEnd = false;
    // دربِ مقصد همین حالا مشخص می‌شود تا نشانگر خروج هنگام بازگشت دوربین روی همان درب بماند؛
    // چراغ و نورپردازی پایان فیلم به‌محض رسیدن دوربین فعال می‌شوند
    cinema.setHallDim(false);
    cinema.setExitLamp(side, false);
    cinema.goOverview(1.6, side);
    resetFilmForOverview();
    updateDocks();
    updateSteps();
    updateExitGuideState();
  }
  function updateFilm(dt) {
    const f = state.film;
    const wasDirty = f.dirty;
    if (f.playing) {
      f.time += dt;
      if (f.time >= DURATION) {
        if (f.loop) {
          f.time = f.time % DURATION;
        } else {
          f.time = DURATION;
          f.playing = false;
          onFilmEnded();
        }
      }
      f.dirty = true;
    }
    if (f.dirty) {
      film.update(Math.min(DURATION, f.time));
      cinema.screenTexture.needsUpdate = true;
      f.dirty = false;
      if (state.view === "pov") updateFilmUI();
    } else if (wasDirty && state.view === "pov") {
      updateFilmUI();
    }
  }
  function updateFilmUI() {
    const f = state.film;
    const pct = Math.min(100, (f.time / DURATION) * 100);
    el.filmProgress.style.width = pct.toFixed(2) + "%";
    el.timeline.setAttribute("aria-valuenow", String(Math.round(f.time)));
    el.filmTime.textContent = `${formatTime(f.time)} / ۰۰:۳۰`;
    if (f.ended) el.filmScene.textContent = "پایان فیلم";
    else if (!f.playing) el.filmScene.textContent = `متوقف شد · ${film.getSceneName(f.time)}`;
    else el.filmScene.textContent = `${film.getSceneName(f.time)}`;
    el.playPauseBtn.classList.toggle("is-paused", !f.playing);
    el.playPauseBtn.setAttribute("aria-label", f.ended ? "پخش دوبارهٔ فیلم" : f.playing ? "توقف فیلم" : "ادامهٔ پخش فیلم");
  }
  function togglePlay() {
    if (state.hinting || state.view !== "pov") return;
    const f = state.film;
    if (f.ended) {
      replayFilm();
      return;
    }
    f.playing = !f.playing;
    f.dirty = true;
    updateFilmUI();
  }

  /* ---------- صندلی و نما ---------- */
  function fillPovDock(id) {
    const def = K.seatDef(id);
    const reserved = state.reserved.has(id);
    el.povSeatNumber.textContent = fa(id);
    el.povSeatTitle.textContent = `صندلی شمارهٔ ${fa(id)}`;
    el.povSeatMeta.textContent = `ردیف ${fa(def.row)} · جایگاه ${fa(def.col)} از راست · ${positionNote(def.x)}`;
    const ahead = def.rowIndex * K.COLS;
    let audienceText;
    if (ahead === 0) audienceText = "کسی جلوی دید شما نیست.";
    else if (ahead === 12) audienceText = "۱۲ تماشاگر در ردیف جلوتر در حال تماشا هستند.";
    else audienceText = `${fa(ahead)} تماشاگر در ردیف‌های جلوتر در حال تماشا هستند.`;
    el.povAudienceNote.textContent = `${rowZone(def.row)} — ${audienceText}`;
    el.povPrice.innerHTML = `${formatPrice(PRICE)} <em>تومان</em>`;
    el.reserveBtn.disabled = reserved;
    el.reserveBtn.classList.toggle("is-reserved", reserved);
    const icon = el.reserveBtn.querySelector("svg");
    if (icon) icon.style.display = reserved ? "none" : "";
    el.reserveBtnText.textContent = reserved ? "این صندلی رزرو شد" : "رزرو این صندلی";
    el.reserveBtn.title = reserved ? "این صندلی رزرو شده و دیگر قابل انتخاب نیست" : "";
    el.reserveBtn.setAttribute("aria-label", reserved ? `صندلی شمارهٔ ${fa(id)} رزرو شده است` : `رزرو صندلی شمارهٔ ${fa(id)} با هزینهٔ ${formatPrice(PRICE)} تومان`);
    updateFilmUI();
  }

  function updateDocks() {
    const inPov = state.view === "pov";
    const showDock = state.hasEntered && (state.view === "overview" || inPov);
    el.dockOverview.hidden = !(showDock && state.view === "overview");
    el.dockPov.hidden = !(showDock && inPov);
    el.backBtn.hidden = !(state.hasEntered && inPov);
    // «بلیط‌های من» و «خروج از سالن» همیشه هنگام حضور در سالن (نمای کلی یا نمای صندلی) در دسترس‌اند
    if (el.hallActions) el.hallActions.hidden = !showDock;
    if (inPov && state.selectedSeatId != null) fillPovDock(state.selectedSeatId);
  }

  function updateFreeCount() {
    const free = TOTAL_SEATS - state.reserved.size;
    el.freeCount.textContent = `${fa(free)} صندلی آزاد`;
  }

  function clearHover() {
    if (state.hoveredSeatId != null) {
      state.hoveredSeatId = null;
      cinema.setHoveredSeat(null);
    }
    el.tooltip.hidden = true;
    el.canvas.classList.remove("is-pointer", "is-blocked");
  }

  function showTooltip(id, reserved, x, y) {
    const def = K.seatDef(id);
    el.tooltip.innerHTML = reserved
      ? `<b>صندلی ${fa(id)} · ردیف ${fa(def.row)}</b><small>رزرو شده — غیرفعال</small>`
      : `<b>صندلی ${fa(id)} · ردیف ${fa(def.row)}</b><small>آزاد — برای دیدن نما کلیک کنید</small>`;
    el.tooltip.classList.toggle("is-blocked", reserved);
    el.tooltip.hidden = false;
    positionTooltip(x, y);
  }
  function positionTooltip(x, y) {
    const tw = el.tooltip.offsetWidth || 180;
    const th = el.tooltip.offsetHeight || 56;
    const left = Math.min(Math.max(8, x + 18), window.innerWidth - tw - 10);
    const top = Math.min(Math.max(84, y + 20), window.innerHeight - th - 10);
    el.tooltip.style.left = left + "px";
    el.tooltip.style.top = top + "px";
  }

  // اگر صندلیِ تماشا هنوز رزرو نشده و به‌صورت «انتخاب‌شده» هایلایت است، با ترک آن هایلایت را برمی‌داریم
  function releaseFinishedSeat(keepId) {
    const fid = state.finishedSeatId;
    if (fid == null || fid === keepId || state.reserved.has(fid)) return;
    const seat = cinema.seatById[fid];
    if (seat && seat.state === "selected") cinema.setSeatState(fid, "free");
  }

  function selectSeat(id) {
    if (id == null || state.hinting) return;
    if (state.view !== "overview" && state.view !== "pov") return;
    if (state.reserved.has(id)) {
      showToast(`صندلی شمارهٔ ${fa(id)} قبلاً رزرو شده است. لطفاً صندلی دیگری انتخاب کنید.`);
      return;
    }
    if (state.view === "pov" && state.selectedSeatId === id) return;
    // آزادکردن صندلی قبلی اگر هنوز فقط انتخاب شده بود
    if (state.view === "pov" && state.selectedSeatId != null && state.selectedSeatId !== id) {
      const prev = cinema.seatById[state.selectedSeatId];
      if (prev && prev.state === "selected" && !state.reserved.has(state.selectedSeatId)) cinema.setSeatState(state.selectedSeatId, "free");
    }
    releaseFinishedSeat(id);
    cancelFilmEndReturn();
    cancelEndGuide();
    clearHover();
    state.pendingPurchaseHint = false;
    state.hasFinishedFilm = false;
    state.overviewFromEnd = false;
    state.returningFromFilm = false;
    state.finishedSeatId = null;
    cinema.setExitLamp(null, false);
    cinema.setHallDim(false);
    state.selectedSeatId = id;
    state.view = "pov";
    cinema.setHoveredSeat(null);
    cinema.setSeatState(id, "selected");
    cinema.goToSeat(id, 1.45);
    resetFilmForPov();
    updateDocks();
    updateSteps();
    updateExitGuideState();
  }

  function backToOverview() {
    if (!state.hasEntered || state.view !== "pov" || state.hinting) return;
    if (state.modal) closeModal(state.modal, false);
    state.pendingPurchaseHint = false;
    // اگر فیلم تمام شده، بازگشت یعنی همان بازگشت به نمای پایان فیلم (با چراغ روشن درب خروج)
    if (state.hasFinishedFilm && state.finishedSeatId != null && state.film.ended) {
      returnToOverviewAfterFilm();
      return;
    }
    cancelFilmEndReturn();
    cancelEndGuide();
    clearHover();
    const id = state.selectedSeatId;
    if (id != null) {
      const seat = cinema.seatById[id];
      if (seat && seat.state === "selected" && !state.reserved.has(id)) cinema.setSeatState(id, "free");
    }
    state.selectedSeatId = null;
    state.finishedSeatId = null;
    state.hasFinishedFilm = false;
    state.overviewFromEnd = false;
    state.returningFromFilm = false;
    state.view = "overview";
    state.hoveredSeatId = null;
    cinema.setExitLamp(null, false);
    cinema.setHallDim(false);
    cinema.goOverview(1.25);
    resetFilmForOverview();
    updateDocks();
    updateSteps();
    updateExitGuideState();
  }

  /* ---------- رزرو با تأیید ---------- */
  function requestReserve(id, trigger) {
    if (state.hinting || id == null || state.reserved.has(id)) return;
    const fromPov = state.view === "pov" && state.selectedSeatId === id;
    if (!fromPov) return;
    const def = K.seatDef(id);
    state.pendingReserveId = id;
    state.confirmTrigger = trigger || document.activeElement;
    el.confirmSeatNo.textContent = fa(id);
    el.confirmSeatMeta.textContent = `ردیف ${fa(def.row)} · جایگاه ${fa(def.col)} از راست`;
    el.confirmPrice.textContent = `${formatPrice(PRICE)} تومان`;
    state.modal = "confirm";
    updateExitGuideState();
    openOverlay(el.confirmOverlay, el.confirmCancelBtn);
  }

  function confirmReserve() {
    if (state.hinting || state.modal !== "confirm") return;
    const id = state.pendingReserveId;
    state.pendingReserveId = null;
    state.confirmTrigger = null;
    el.confirmOverlay.hidden = true;
    state.modal = null;
    performReserve(id);
  }

  function performReserve(id) {
    if (state.hinting) return;
    if (id == null) {
      updateExitGuideState();
      return;
    }
    if (state.reserved.has(id)) {
      showToast(`صندلی شمارهٔ ${fa(id)} قبلاً رزرو شده است.`);
      updateExitGuideState();
      return;
    }
    state.reserved.add(id);
    state.userReserved.add(id);
    state.lastReservedSeatId = id;
    const boughtAt = new Date();
    state.tickets[id] = { seat: id, at: boughtAt.getTime(), dateLabel: formatTicketDate(boughtAt) };
    saveUserReserved();
    saveTickets();
    cinema.setHoveredSeat(null);
    cinema.setSeatState(id, "reserved");
    updateFreeCount();
    updateTicketsButton(true);
    if (state.modal === "map") renderSeatMap();
    if (state.view === "pov" && state.selectedSeatId === id) fillPovDock(id);
    updateSteps();
    updateExitGuideState();
    openTicketModal(id);
  }

  /* ---------- مودال‌ها ---------- */
  function openOverlay(overlay, focusTarget) {
    focusBeforeModal = document.activeElement;
    overlay.hidden = false;
    if (focusTarget && typeof focusTarget.focus === "function") {
      window.setTimeout(() => {
        if (state.hinting) return;
        focusTarget.focus({ preventScroll: true });
      }, 30);
    }
  }

  function openRules(initial) {
    if (state.hinting) return;
    state.modal = "rules";
    el.rulesClose.hidden = !!initial;
    el.enterBtnText.textContent = initial ? "ورود به سالن سینما" : "بازگشت به سالن";
    el.rulesCheck.checked = !initial;
    el.enterBtn.disabled = !el.rulesCheck.checked;
    clearHover();
    openOverlay(el.rulesOverlay, initial ? el.rulesCheck : el.rulesClose);
    updateExitGuideState();
  }
  function closeRulesFromEnter() {
    if (state.hinting || !el.rulesCheck.checked) return;
    el.rulesOverlay.hidden = true;
    state.modal = null;
    const firstTime = !state.hasEntered;
    if (firstTime) {
      state.hasEntered = true;
      cinema.introSweep(2.2);
      resetFilmForOverview();
      updateDocks();
      if (isPortrait()) window.setTimeout(() => showToast("برای تجربهٔ بهتر، گوشی را افقی نگه دارید.", 4200), 1900);
      window.setTimeout(() => {
        if (!state.hinting) el.mapBtn.focus({ preventScroll: true });
      }, 50);
    } else {
      if (focusBeforeModal && document.contains(focusBeforeModal)) {
        try { focusBeforeModal.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    }
    updateSteps();
    updateExitGuideState();
    if (firstTime) updateSteps();
    maybeStartPurchaseHint();
  }

  function renderSeatMap() {
    const frag = document.createDocumentFragment();
    for (let r = 0; r < K.ROWS; r++) {
      const rowEl = document.createElement("div");
      rowEl.className = "map-row";
      const label = document.createElement("div");
      label.className = "map-row-label";
      label.textContent = `ردیف ${fa(r + 1)}`;
      const seatsEl = document.createElement("div");
      seatsEl.className = "map-seats";
      for (let c = 1; c <= K.COLS; c++) {
        const id = r * K.COLS + c;
        const reserved = state.reserved.has(id);
        const selected = state.view === "pov" && state.selectedSeatId === id;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "map-seat" + (reserved ? " is-reserved" : "") + (selected && !reserved ? " is-selected" : "");
        btn.dataset.seat = String(id);
        btn.textContent = fa(id);
        btn.disabled = reserved;
        btn.setAttribute("aria-label", reserved ? `صندلی ${fa(id)}، ردیف ${fa(r + 1)}، رزرو شده` : `صندلی ${fa(id)}، ردیف ${fa(r + 1)}، آزاد`);
        btn.title = reserved ? "رزرو شده" : `صندلی ${fa(id)} · ردیف ${fa(r + 1)}`;
        seatsEl.appendChild(btn);
        if (c === K.COLS / 2) {
          // راهروی میانی: ستون باریک بین دو بلوک ۶ صندلی
          const aisle = document.createElement("span");
          aisle.className = "map-aisle";
          aisle.setAttribute("aria-hidden", "true");
          seatsEl.appendChild(aisle);
        }
      }
      rowEl.appendChild(label);
      rowEl.appendChild(seatsEl);
      frag.appendChild(rowEl);
    }
    el.seatMapRows.innerHTML = "";
    el.seatMapRows.appendChild(frag);
  }

  function openMap() {
    if (state.hinting || !state.hasEntered) return;
    clearHover();
    state.modal = "map";
    renderSeatMap();
    openOverlay(el.mapOverlay, el.mapOverlay.querySelector(".modal-x"));
    updateExitGuideState();
  }

  function openTicketModal(id) {
    const def = K.seatDef(id);
    const door = exitDoor();
    state.modal = "ticket";
    el.ticketMessage.textContent = `صندلی شمارهٔ ${fa(id)} برای شما رزرو شد و از این پس غیرفعال است · هزینهٔ بلیت: ${formatPrice(PRICE)} تومان`;
    el.ticketSeatNo.textContent = fa(id);
    el.ticketSeatMeta.textContent = `ردیف ${fa(def.row)} · جایگاه ${fa(def.col)} از راست`;
    el.ticketPrice.textContent = `${formatPrice(PRICE)} تومان`;
    if (el.ticketPayStatus) el.ticketPayStatus.textContent = "پرداخت‌شده";
    if (el.ticketExitDoor) el.ticketExitDoor.textContent = exitDoorTitle(door);
    if (el.ticketExitGuideText) el.ticketExitGuideText.textContent = exitDoorGuide(door);
    if (el.ticketExitGuide) el.ticketExitGuide.dataset.side = door.side > 0 ? "right" : "left";
    openOverlay(el.ticketOverlay, el.ticketCloseBtn);
    updateExitGuideState();
  }

  function releaseSeatHighlight(id) {
    if (id == null) return;
    const seat = cinema.seatById[id];
    if (seat && seat.state === "selected" && !state.reserved.has(id)) cinema.setSeatState(id, "free");
  }

  // پس از بستن بلیت، به نمای کلی سالن برمی‌گردیم؛ اگر فیلم در همین صندلی تمام شده بود، نمای پایان با چراغ روشن
  function leaveAfterTicket() {
    if (state.view !== "pov") return;
    const id = state.selectedSeatId != null ? state.selectedSeatId : state.finishedSeatId;
    const endedHere = state.film.ended && state.hasFinishedFilm && state.finishedSeatId != null && state.finishedSeatId === id;
    if (endedHere && id != null && state.reserved.has(id)) {
      returnToOverviewAfterFilm();
      return;
    }
    cancelFilmEndReturn();
    cancelEndGuide();
    clearHover();
    releaseSeatHighlight(id);
    state.selectedSeatId = null;
    state.finishedSeatId = null;
    state.hoveredSeatId = null;
    state.hasFinishedFilm = false;
    state.overviewFromEnd = false;
    state.returningFromFilm = false;
    state.view = "overview";
    cinema.setExitLamp(null, false);
    cinema.setHallDim(false);
    cinema.goOverview(1.25, 0);
    resetFilmForOverview();
    updateDocks();
    updateSteps();
    updateExitGuideState();
  }

  function closeModal(name, restoreFocus = true) {
    if (state.hinting) return;
    let confirmTrigger = null;
    if (name === "rules") {
      if (!state.hasEntered) return;
      el.rulesOverlay.hidden = true;
    } else if (name === "map") {
      el.mapOverlay.hidden = true;
    } else if (name === "ticket") {
      el.ticketOverlay.hidden = true;
    } else if (name === "tickets") {
      el.myTicketsOverlay.hidden = true;
    } else if (name === "confirm") {
      el.confirmOverlay.hidden = true;
      state.pendingReserveId = null;
      confirmTrigger = state.confirmTrigger;
      state.confirmTrigger = null;
    }
    state.modal = null;
    if (name === "ticket") {
      const boughtId = state.lastReservedSeatId;
      leaveAfterTicket();
      // پس از بستن بلیت، نوتیفیکیشن خرید همان صندلی چند ثانیه نمایش داده می‌شود و خودش می‌رود
      if (boughtId != null && state.userReserved.has(boughtId) && state.view !== "exiting" && state.view !== "exit") {
        showPurchaseNotice(boughtId);
        // نخستین خرید: پس از رسیدن به نمای سالن، مسیر خروج یک‌بار با روشن‌شدن چراغ بالای درب نشان داده می‌شود
        if (!state.purchaseHintShown) state.pendingPurchaseHint = true;
      }
    }
    updateExitGuideState();
    const usable = (node) => !!node && !node.hidden && !node.disabled && node.getClientRects().length > 0;
    if (restoreFocus) {
      let target = null;
      if (name === "map") target = el.mapBtn;
      else if (name === "rules") target = el.rulesBtn;
      else if (name === "tickets") {
        target = usable(el.myTicketsBtn) ? el.myTicketsBtn : el.mapBtn;
      } else if (name === "confirm") {
        target = usable(confirmTrigger) ? confirmTrigger : null;
        if (!target) target = state.view === "pov" ? el.reserveBtn : el.mapBtn;
      } else if (name === "ticket") {
        target = state.view === "pov" ? el.backBtn : el.mapBtn;
      }
      if (usable(target)) {
        window.setTimeout(() => {
          if (state.hinting) return;
          try { target.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
        }, 20);
      }
    }
    maybeStartPurchaseHint();
  }

  /* ---------- راهنمای درب خروج (فقط نمایشی؛ دکمهٔ خروج نیست) ---------- */
  function updateExitGuideState() {
    if (!el.exitGuide) return;
    const door = exitDoor();
    el.exitGuideHint.textContent = `از این در خارج شوید · ${door.sideLabel}`;
    el.exitGuide.setAttribute("aria-label", `راهنمای درب خروج: ${exitDoorTitle(door)}`);
    // دکمهٔ «خروج از سالن» هنگام نمای پایان فیلم (روشن بودن چراغ درب) برجسته می‌شود
    if (el.earlyExitBtn) el.earlyExitBtn.classList.toggle("is-highlighted", !!(state.overviewFromEnd && state.hasFinishedFilm));
  }

  function syncExitGuide() {
    if (!cinema || !el.exitGuide) return;
    // راهنمای درب روی چراغ روشنِ درب خروج ظاهر می‌شود: هم در نمای پایان فیلم و هم در مدت ۳ ثانیه‌ای که
    // چراغ راهنمای خروج (پس از کلیک «خروج از سالن» یا نخستین خرید بلیط) روشن است.
    // این راهنما pointer-events: none است و هیچ کلیکی را نمی‌گیرد؛ خروج فقط با دکمهٔ «خروج از سالن» انجام می‌شود.
    const endShow = state.hasEntered && !state.modal && state.view === "overview" && state.finishedSeatId != null &&
      state.overviewFromEnd && state.hasFinishedFilm && state.endGuide && !state.returningFromFilm && !cinema.exit && !cinema.tween;
    const hintShow = state.hasEntered && !state.modal && state.hinting && !cinema.exit;
    if (!endShow && !hintShow) {
      el.exitGuide.hidden = true;
      return;
    }
    const p = cinema.projectExitLamp();
    if (!p.visible || !isFinite(p.x) || !isFinite(p.y)) {
      el.exitGuide.hidden = true;
      return;
    }
    // اندازهٔ واقعی راهنما باید سنجیده شود؛ برای عنصر hidden مقدار offsetWidth صفر است و
    // استفاده از اندازهٔ جایگزین باعث می‌شد در اولین فریم، راهنما کمی از لبهٔ صفحه بیرون بزند.
    el.exitGuide.hidden = false;
    const w = el.exitGuide.offsetWidth || 190;
    const h = el.exitGuide.offsetHeight || 46;
    const halfW = w / 2;
    const halfH = h / 2;
    const edge = 8;
    const topMin = (el.topbar ? el.topbar.getBoundingClientRect().bottom : 0) + edge;
    const minX = halfW + edge;
    const maxX = Math.max(minX, window.innerWidth - halfW - edge);
    const minY = topMin + halfH;
    const maxY = Math.max(minY, window.innerHeight - halfH - edge);
    // راهنمای درب بالای چراغ می‌نشیند و اگر جا نبود، داخل صفحه (زیر نوار بالا) نگه داشته می‌شود
    const x = Math.min(Math.max(minX, p.x), maxX);
    const y = Math.min(Math.max(minY, p.y - halfH - 20), maxY);
    el.exitGuide.style.left = x + "px";
    el.exitGuide.style.top = y + "px";
    el.exitGuide.hidden = false;
  }

  /* ---------- راهنمای پایان فیلم: ۵ ثانیه روشن، سپس خاموش ---------- */
  // فقط تایمر را لغو می‌کند و کاری با چراغ/کم‌نوری ندارد (خاموش‌کردن آن‌ها را خودِ مسیرهای ترک نمای پایان انجام می‌دهند)
  function cancelEndGuide() {
    window.clearTimeout(endGuideTimer);
    endGuideTimer = null;
    state.endGuide = false;
  }

  // با رسیدن دوربین به نمای پایان فیلم: چراغ بالای درب خروج، کم‌نوری سالن و راهنمای شناور ۵ ثانیه نمایش داده می‌شوند
  function startEndGuide() {
    window.clearTimeout(endGuideTimer);
    state.endGuide = true;
    cinema.setExitLamp(exitSide(), true);
    cinema.setHallDim(true);
    updateExitGuideState();
    syncExitGuide();
    endGuideTimer = window.setTimeout(expireEndGuide, END_GUIDE_MS);
  }

  // پایان ۵ ثانیه: چراغ و راهنمای شناور خاموش و نور سالن به حالت عادی برمی‌گردد؛ کاربر در همان نمای سالن می‌ماند
  function expireEndGuide() {
    endGuideTimer = null;
    if (!state.endGuide) return;
    state.endGuide = false;
    if (state.hinting) {
      // یک راهنمای ۳ ثانیه‌ای (خروج یا نخستین خرید) فعال است و چراغ را خودش خاموش می‌کند
      updateExitGuideState();
      syncExitGuide();
      return;
    }
    cinema.setExitLamp(null, false);
    cinema.setHallDim(false);
    updateExitGuideState();
    syncExitGuide();
  }

  /* ---------- راهنمای چراغ خروج: ۳ ثانیه روشن، قفل کامل عملیات، سپس خاموش ---------- */
  // نخستین خرید بلیط: پس از بسته‌شدن بلیت و رسیدن دوربین به نمای سالن، فقط یک‌بار مسیر خروج نشان داده می‌شود.
  function maybeStartPurchaseHint() {
    if (!state.pendingPurchaseHint || state.purchaseHintShown || purchaseHintArmed) return;
    if (!state.hasEntered || state.hinting || state.modal) return;
    if (state.view !== "overview" || state.returningFromFilm) return;
    if (cinema.tween || cinema.exit || cinema.poseMode !== "overview") return;
    // شروع واقعی پس از پایان فریم جاری (رندر سنگین فریم اول) تا ۳ ثانیهٔ راهنما کوتاه نشود
    purchaseHintArmed = true;
    window.setTimeout(() => {
      purchaseHintArmed = false;
      if (!state.pendingPurchaseHint || state.purchaseHintShown) return;
      if (!state.hasEntered || state.hinting || state.modal) return;
      if (state.view !== "overview" || state.returningFromFilm) return;
      if (cinema.tween || cinema.exit || cinema.poseMode !== "overview") return;
      state.pendingPurchaseHint = false;
      state.purchaseHintShown = true;
      savePurchaseHintShown();
      startHint("purchase");
    }, 0);
  }

  function startHint(kind) {
    if (state.hinting) return;
    state.hinting = true;
    state.hintKind = kind;
    cancelFilmEndReturn();
    clearHover();
    if (kind === "exit") hidePurchaseNotice();
    // در مدت قفل‌بودن عملیات فیلم هم متوقف می‌ماند تا زمانی از تماشا از دست نرود
    state.hintFilmResume = !!state.film.playing;
    state.film.playing = false;
    el.exitGuide.hidden = true;
    el.tooltip.hidden = true;
    if (document.activeElement && typeof document.activeElement.blur === "function") document.activeElement.blur();
    document.body.classList.add("is-hinting");
    document.body.dataset.hint = kind;
    document.body.setAttribute("aria-busy", "true");
    if (el.earlyExitBtn) el.earlyExitBtn.setAttribute("aria-disabled", "true");
    // بدون هیچ حرکت دوربینی به سمت درب، فقط چراغ بالای تنها درب خروج (سمت راست) روشن و سالن کم‌نور می‌شود
    cinema.setExitLamp(exitSide(), true);
    cinema.setHallDim(true);
    updateDocks();
    updateSteps();
    updateExitGuideState();
    syncExitGuide();
    window.clearTimeout(hintTimer);
    hintTimer = window.setTimeout(endHint, HINT_MS);
  }

  function endHint() {
    if (!state.hinting) return;
    const kind = state.hintKind;
    hintTimer = null;
    // پس از ۳ ثانیه چراغ بالای درب خروج خاموش و عملیات دوباره فعال می‌شود
    cinema.setExitLamp(null, false);
    document.body.classList.remove("is-hinting");
    document.body.removeAttribute("data-hint");
    document.body.removeAttribute("aria-busy");
    if (el.earlyExitBtn) el.earlyExitBtn.removeAttribute("aria-disabled");
    state.hinting = false;
    state.hintKind = null;
    if (kind === "exit") {
      // خروج نهایی بدون حرکت دوربین به سمت درب: محوشدن نرم و نمایش صفحهٔ پایانی
      state.hintFilmResume = false;
      state.view = "exiting";
      cinema.setHallDim(false);
      document.body.classList.add("is-exiting");
      el.exitGuide.hidden = true;
      updateDocks();
      updateSteps();
      updateExitGuideState();
      syncExitGuide();
      finishExitSequence();
      return;
    }
    // پایان راهنمای پس از نخستین خرید: کاربر در همان سالن می‌ماند و عملیات آزاد است
    if (state.hintFilmResume) {
      state.film.playing = true;
      state.film.dirty = true;
    }
    state.hintFilmResume = false;
    if (state.view === "overview" && state.overviewFromEnd && state.hasFinishedFilm && state.finishedSeatId != null && state.endGuide) {
      // نمای پایان فیلم و هنوز در محدودهٔ ۵ ثانیهٔ راهنمای پایان: چراغ و کم‌نوری دوباره برقرار می‌شوند
      cinema.setExitLamp(exitSide(), true);
      cinema.setHallDim(true);
    } else {
      cinema.setHallDim(false);
    }
    updateDocks();
    updateSteps();
    updateExitGuideState();
    syncExitGuide();
  }

  // خروج از سالن در هر لحظه ممکن است؛ نیازی به خرید بلیط یا صبر تا پایان فیلم نیست.
  // با کلیک روی دکمه، ابتدا چراغ بالای تنها درب خروج (سمت راست) ۳ ثانیه روشن می‌شود و همه‌چیز قفل است؛
  // سپس بدون حرکت دوربین به سمت درب، صفحهٔ پایانی نمایش داده می‌شود.
  function requestExit() {
    if (!state.hasEntered || state.hinting || state.modal) return;
    if (state.view === "exiting" || state.view === "exit") return;
    state.pendingPurchaseHint = false;
    cancelEndGuide();
    startHint("exit");
  }

  // خروج از درب = پایان نشست؛ همهٔ رزروها، بلیط‌ها و اطلاعات ذخیره‌شده پاک می‌شوند تا سالن به حالت اولیه برگردد
  function resetSessionData() {
    hidePurchaseNotice();
    window.clearTimeout(hintTimer);
    hintTimer = null;
    cancelEndGuide();
    state.hinting = false;
    state.hintKind = null;
    state.hintFilmResume = false;
    state.pendingPurchaseHint = false;
    state.purchaseHintShown = false;
    document.body.classList.remove("is-hinting");
    document.body.removeAttribute("data-hint");
    document.body.removeAttribute("aria-busy");
    if (el.earlyExitBtn) el.earlyExitBtn.removeAttribute("aria-disabled");
    const touched = new Set([...state.userReserved, state.selectedSeatId, state.finishedSeatId]);
    state.userReserved = new Set();
    state.tickets = {};
    state.reserved = new Set(SEED_RESERVED);
    state.lastReservedSeatId = null;
    state.selectedSeatId = null;
    state.finishedSeatId = null;
    state.hoveredSeatId = null;
    state.hasFinishedFilm = false;
    state.overviewFromEnd = false;
    state.returningFromFilm = false;
    state.pendingReserveId = null;
    state.confirmTrigger = null;
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(TICKETS_KEY);
      window.localStorage.removeItem(PURCHASE_HINT_KEY);
    } catch (err) { /* ذخیره‌سازی محلی در دسترس نیست */ }
    // صندلی‌هایی که کاربر رزرو یا انتخاب کرده بود آزاد می‌شوند و فقط صندلی‌های نمونه رزرو می‌مانند
    touched.forEach((id) => {
      if (id == null || SEED_RESERVED.indexOf(id) !== -1) return;
      const seat = cinema.seatById[id];
      if (seat && seat.state !== "free") cinema.setSeatState(id, "free");
    });
    SEED_RESERVED.forEach((id) => cinema.setSeatState(id, "reserved"));
    cinema.setHoveredSeat(null);
    updateFreeCount();
    updateTicketsButton(false);
  }

  function finishExitSequence() {
    if (state.view !== "exiting") return;
    el.screenFade.classList.add("is-on");
    window.clearTimeout(ticketTimer);
    ticketTimer = window.setTimeout(() => {
      state.view = "exit";
      resetSessionData();
      updateExitSummary();
      el.exitScreen.hidden = false;
      updateDocks();
      updateSteps();
      updateExitGuideState();
      window.setTimeout(() => el.reenterBtn.focus({ preventScroll: true }), 60);
    }, 680);
  }

  function updateExitSummary() {
    el.exitSummary.textContent = "همهٔ اطلاعات رزرو و بلیط‌های شما پاک شد؛ برای تجربهٔ دوباره از ابتدا شروع کنید.";
  }

  // بازگشت به حالت اولیه: پنجرهٔ قوانین و بهداشت با گزینه‌های پیش‌فرض، سالن روشن و بدون هیچ رزرو یا بلیطی
  function reenterHall() {
    if (state.view !== "exit" || state.hinting) return;
    el.exitScreen.hidden = true;
    document.body.classList.remove("is-exiting", "is-hinting");
    document.body.removeAttribute("data-hint");
    document.body.removeAttribute("aria-busy");
    window.clearTimeout(hintTimer);
    hintTimer = null;
    cancelEndGuide();
    cancelFilmEndReturn();
    clearHover();
    hidePurchaseNotice();
    state.hinting = false;
    state.hintKind = null;
    state.hintFilmResume = false;
    state.pendingPurchaseHint = false;
    state.purchaseHintShown = false;
    state.view = "overview";
    state.selectedSeatId = null;
    state.finishedSeatId = null;
    state.hoveredSeatId = null;
    state.hasFinishedFilm = false;
    state.overviewFromEnd = false;
    state.returningFromFilm = false;
    state.pendingReserveId = null;
    state.confirmTrigger = null;
    state.film.ended = false;
    state.film.playing = true;
    state.film.loop = true;
    state.film.time = 0;
    state.film.dirty = true;
    lastFrame = performance.now();
    cinema.resetAfterExit();
    cinema.setHallDim(false);
    state.hasEntered = false;
    openRules(true);
    updateDocks();
    updateSteps();
    updateExitGuideState();
    window.setTimeout(() => el.screenFade.classList.remove("is-on"), 30);
  }

  /* ---------- ورودی‌ها ---------- */
  function bindEvents() {
    el.scene.addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      if (!state.hasEntered || state.modal || state.hinting || state.view !== "overview" || cinema.tween || cinema.poseMode !== "overview") {
        if (state.hoveredSeatId != null || !el.tooltip.hidden) clearHover();
        return;
      }
      const id = cinema.raycastSeat(e.clientX, e.clientY);
      if (id == null) {
        clearHover();
        return;
      }
      const reserved = state.reserved.has(id);
      if (state.hoveredSeatId !== id) {
        state.hoveredSeatId = id;
        cinema.setHoveredSeat(reserved ? null : id);
        showTooltip(id, reserved, e.clientX, e.clientY);
      } else {
        positionTooltip(e.clientX, e.clientY);
      }
      el.canvas.classList.toggle("is-pointer", !reserved);
      el.canvas.classList.toggle("is-blocked", reserved);
    });

    el.scene.addEventListener("pointerleave", () => {
      if (state.view === "overview") clearHover();
    });

    el.scene.addEventListener("click", (e) => {
      if (!state.hasEntered || state.modal || state.hinting || state.view !== "overview" || cinema.tween || cinema.poseMode !== "overview") return;
      const id = cinema.raycastSeat(e.clientX, e.clientY);
      if (id != null) {
        if (state.reserved.has(id)) {
          showToast(`صندلی شمارهٔ ${fa(id)} قبلاً رزرو شده است. لطفاً از نقشهٔ صندلی‌ها، صندلی آزاد دیگری انتخاب کنید.`);
          return;
        }
        selectSeat(id);
        return;
      }
    });

    el.backBtn.addEventListener("click", backToOverview);
    el.reserveBtn.addEventListener("click", () => requestReserve(state.selectedSeatId, el.reserveBtn));
    el.playPauseBtn.addEventListener("click", togglePlay);
    el.reenterBtn.addEventListener("click", reenterHall);

    // بلیط‌های من (شمارنده + مودال ستون‌وار با دکمهٔ ضربدر) و خروج زودهنگام از سالن
    el.myTicketsBtn.addEventListener("click", openMyTickets);
    el.myTicketsClose.addEventListener("click", () => closeModal("tickets"));
    el.myTicketsOverlay.addEventListener("click", (e) => {
      if (e.target === el.myTicketsOverlay) closeModal("tickets");
    });
    el.earlyExitBtn.addEventListener("click", requestExit);

    el.confirmReserveBtn.addEventListener("click", confirmReserve);
    el.confirmCancelBtn.addEventListener("click", () => closeModal("confirm"));
    el.confirmOverlay.addEventListener("click", (e) => {
      if (e.target === el.confirmOverlay) closeModal("confirm");
    });

    el.rulesBtn.addEventListener("click", () => openRules(false));
    el.rulesClose.addEventListener("click", () => closeModal("rules"));
    el.rulesCheck.addEventListener("change", () => {
      el.enterBtn.disabled = !el.rulesCheck.checked;
    });
    el.enterBtn.addEventListener("click", closeRulesFromEnter);
    el.rulesOverlay.addEventListener("click", (e) => {
      if (e.target === el.rulesOverlay && state.hasEntered) closeModal("rules");
    });

    el.mapBtn.addEventListener("click", openMap);
    el.mapOverlay.addEventListener("click", (e) => {
      if (e.target === el.mapOverlay) closeModal("map");
      const closeBtn = e.target.closest("[data-close='map']");
      if (closeBtn) closeModal("map");
    });
    el.seatMapRows.addEventListener("click", (e) => {
      if (state.hinting) return;
      const btn = e.target.closest(".map-seat");
      if (!btn || btn.disabled) return;
      const id = Number(btn.dataset.seat);
      closeModal("map", false);
      if (state.view === "pov" && state.selectedSeatId === id) return;
      if (state.reserved.has(id)) {
        showToast(`صندلی شمارهٔ ${fa(id)} قبلاً رزرو شده است.`);
        return;
      }
      selectSeat(id);
    });

    el.ticketCloseBtn.addEventListener("click", () => closeModal("ticket"));
    el.ticketOverlay.addEventListener("click", (e) => {
      if (e.target === el.ticketOverlay) closeModal("ticket");
    });

    document.addEventListener("keydown", (e) => {
      // در مدت روشن‌بودن چراغ راهنمای خروج (۳ ثانیه) هیچ کلید میان‌بر یا عملیاتی اجرا نمی‌شود
      if (state.hinting) {
        if (e.key === "Tab" || e.key === "Escape" || e.key === "Enter" || e.key === " ") e.preventDefault();
        return;
      }
      if (e.key === "Tab" && state.modal) {
        const overlay = state.modal === "rules" ? el.rulesOverlay : state.modal === "map" ? el.mapOverlay : state.modal === "confirm" ? el.confirmOverlay : state.modal === "tickets" ? el.myTicketsOverlay : el.ticketOverlay;
        const nodes = Array.from(
          overlay.querySelectorAll('button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')
        ).filter((n) => !n.hidden && n.getClientRects().length > 0);
        if (nodes.length) {
          const first = nodes[0];
          const last = nodes[nodes.length - 1];
          const active = document.activeElement;
          if (e.shiftKey && (active === first || !overlay.contains(active))) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && (active === last || !overlay.contains(active))) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      if (e.key === "Escape") {
        if (state.modal === "confirm") closeModal("confirm");
        else if (state.modal === "map") closeModal("map");
        else if (state.modal === "ticket") closeModal("ticket");
        else if (state.modal === "tickets") closeModal("tickets");
        else if (state.modal === "rules" && state.hasEntered) closeModal("rules");
        else if (!state.modal && state.view === "pov") backToOverview();
      }
    });

    window.addEventListener("resize", () => {
      if (!cinema) return;
      cinema.resize();
      clearHover();
      if (el.purchaseNotice && !el.purchaseNotice.hidden) positionPurchaseNotice();
    });
    window.addEventListener("orientationchange", () => {
      window.setTimeout(() => {
        if (!cinema) return;
        cinema.resize();
        clearHover();
      }, 250);
    });

    el.exitScreen.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        el.reenterBtn.focus();
      }
    });
  }

  /* ---------- حلقهٔ اصلی ---------- */
  function frame(now) {
    const rawDt = Math.max(0, (now - lastFrame) / 1000 || 0);
    lastFrame = now;
    elapsed += Math.min(0.05, rawDt);
    if (state.view !== "exit") {
      // فیلم و حرکت دوربین با ساعت واقعی هم‌گام می‌مانند تا روی دستگاه‌های کم‌سرعت کند نشوند.
      // سقف‌ها فقط جلوی پرش بزرگ پس از خواب‌رفتن دستگاه یا پنهان‌شدن زبانه را می‌گیرند.
      updateFilm(Math.min(5, rawDt));
      cinema.update(Math.min(4, rawDt), elapsed);
    }
    syncExitGuide();
    window.requestAnimationFrame(frame);
  }

  async function init() {
    const ids = [
      "scene", "topbar", "rulesBtn", "mapBtn", "backBtn", "exitGuide", "exitGuideHint", "tooltip",
      "hallActions", "myTicketsBtn", "myTicketsCount", "earlyExitBtn", "purchaseNotice", "purchaseNoticeTitle", "purchaseNoticeText",
      "myTicketsOverlay", "myTicketsClose", "myTicketsTotal", "myTicketsList", "dockTicketHint",
      "dockOverview", "dockPov", "freeCount", "playPauseBtn", "filmScene", "timeline", "filmProgress", "filmTime",
      "povSeatNumber", "povSeatTitle", "povSeatMeta", "povAudienceNote", "povPrice", "reserveBtn", "reserveBtnText",
      "toast", "screenFade", "exitScreen", "exitSummary", "reenterBtn",
      "rulesOverlay", "rulesClose", "rulesCheck", "enterBtn", "enterBtnText", "mapOverlay", "seatMapRows",
      "ticketOverlay", "ticketMessage", "ticketSeatNo", "ticketSeatMeta", "ticketPrice", "ticketPayStatus", "ticketExitDoor",
      "ticketExitGuide", "ticketExitGuideText", "ticketCloseBtn",
      "confirmOverlay", "confirmSeatNo", "confirmSeatMeta", "confirmPrice", "confirmReserveBtn", "confirmCancelBtn",
    ];
    ids.forEach((id) => { el[id.replace(/^scene$/, "scene")] = $(id); });
    el.canvas = el.scene;
    el.stepItems = Array.from(document.querySelectorAll(".steps li"));

    // اطمینان از بارگذاری قلم‌ها برای متن‌های فارسی روی بوم
    try {
      if (document.fonts && document.fonts.load) {
        await Promise.all([
          document.fonts.load('900 60px "Vazirmatn"', "سینما زرین"),
          document.fonts.load('700 30px "Vazirmatn"', "صندلی"),
          document.fonts.load('500 20px "Vazirmatn"', "خروج"),
        ]);
      }
    } catch (err) { /* با قلم جایگزین ادامه می‌دهیم */ }

    const filmCanvas = document.createElement("canvas");
    film = new window.ZarrinFilm(filmCanvas);
    film.update(0);

    try {
      cinema = new window.ZarrinCinema(el.canvas, filmCanvas);
    } catch (err) {
      console.error("WebGL init failed", err);
      el.rulesOverlay.hidden = false;
      const modal = el.rulesOverlay.querySelector(".modal");
      if (modal) {
        modal.innerHTML =
          '<p class="modal-kicker">سینما زرین</p><h2>نمایش سه‌بعدی در این مرورگر فعال نیست</h2>' +
          '<p class="modal-lead">برای استفاده از شبیه‌ساز، لطفاً مرورگر خود را به‌روزرسانی کنید یا گزینهٔ شتاب سخت‌افزاری (WebGL) را فعال نمایید.</p>';
      }
      return;
    }

    state.userReserved = loadUserReserved();
    state.tickets = loadTickets();
    state.purchaseHintShown = state.userReserved.size > 0 && loadPurchaseHintShown();
    state.userReserved.forEach((id) => {
      if (!state.tickets[id]) state.tickets[id] = { seat: id, at: null, dateLabel: "" };
    });
    state.reserved = new Set(SEED_RESERVED);
    state.userReserved.forEach((id) => state.reserved.add(id));
    const states = {};
    state.reserved.forEach((id) => { states[id] = "reserved"; });
    cinema.setSeatStates(states);
    cinema.onArrive = (kind) => {
      if (kind === "overview") {
        clearHover();
        if (state.returningFromFilm) {
          // به نمای سالن رسیدیم: چراغ بالای درب خروج و راهنما ۵ ثانیه روشن می‌شوند و سپس خودکار خاموش می‌شوند
          state.returningFromFilm = false;
          state.overviewFromEnd = true;
          updateSteps();
          startEndGuide();
        }
        // نخستین خرید: راهنمای خروج فقط وقتی نمایش داده می‌شود که دوربین در نمای سالن آرام گرفته باشد
        maybeStartPurchaseHint();
      }
    };

    window.ZarrinApp = { state, cinema, film };

    bindEvents();
    updateFreeCount();
    updateTicketsButton(false);
    updateDocks();
    updateFilmUI();
    updateSteps();
    updateExitGuideState();
    document.body.classList.remove("is-exiting", "is-hinting");
    document.body.removeAttribute("data-hint");
    document.body.removeAttribute("aria-busy");
    openRules(true);

    lastFrame = performance.now();
    window.requestAnimationFrame(frame);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

/* سینما زرین — ابزارهای مشترک صحنه، بافت‌ها و محاسبهٔ زاویهٔ دوربین */
(function () {
  "use strict";

  const ROWS = 6;
  const COLS = 12;
  const ROW_Z0 = -5.5;
  const ROW_GAP = 2.35;
  const ROW_RISE = 0.28;
  const SEAT_X = [7.85, 6.55, 5.25, 3.95, 2.65, 1.35, -1.35, -2.65, -3.95, -5.25, -6.55, -7.85];
  const HALL_HALF = 12.5;
  const FRONT_Z = -16.05;
  const FLOOR_BACK_Z = 12.2;
  const ROOM_H = 12.4;
  const SCREEN_Z = -15.86;
  const SCREEN_W = 15.2;
  const SCREEN_H = 6.36;
  const SCREEN_Y = 6.05;
  const EXIT_X = 10.55;
  const EXIT_W = 1.5;
  const EXIT_H = 2.9;
  const EXIT_FLOOR_Z = -15.28;
  const TAU = Math.PI * 2;

  const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];
  const fa = (n) => String(n).replace(/\d/g, (d) => FA_DIGITS[+d]);
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeSine = (t) => -(Math.cos(Math.PI * clamp(t)) - 1) / 2;

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function canvasOf(w, h) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function roundRectPath(g, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr);
    g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr);
    g.quadraticCurveTo(x, y, x + rr, y);
    g.closePath();
  }

  function roundedRectShape(w, h, r) {
    const s = new THREE.Shape();
    const x = -w / 2;
    const y = -h / 2;
    s.moveTo(x + r, y);
    s.lineTo(x + w - r, y);
    s.quadraticCurveTo(x + w, y, x + w, y + r);
    s.lineTo(x + w, y + h - r);
    s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    s.lineTo(x + r, y + h);
    s.quadraticCurveTo(x, y + h, x, y + h - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    return s;
  }

  function makeGlowTexture() {
    const c = canvasOf(128, 128);
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.25, "rgba(255,255,255,0.65)");
    grad.addColorStop(0.55, "rgba(255,255,255,0.2)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  function makeCarpetTexture(maxAniso) {
    const c = canvasOf(256, 256);
    const g = c.getContext("2d");
    g.fillStyle = "#171013";
    g.fillRect(0, 0, 256, 256);
    // بافت مخملی
    const rand = rng(991);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = rand() > 0.5 ? "rgba(255,220,190,0.025)" : "rgba(0,0,0,0.07)";
      g.fillRect(rand() * 256, rand() * 256, 2, 1);
    }
    // نقش لوزی طلایی کم‌رنگ
    g.strokeStyle = "rgba(150,108,62,0.26)";
    g.lineWidth = 1.4;
    for (let y = -64; y <= 320; y += 64) {
      for (let x = -64; x <= 320; x += 64) {
        const ox = ((y / 64) % 2 === 0) ? 0 : 32;
        g.beginPath();
        g.moveTo(x + ox, y);
        g.lineTo(x + ox + 32, y + 32);
        g.lineTo(x + ox, y + 64);
        g.lineTo(x + ox - 32, y + 32);
        g.closePath();
        g.stroke();
        g.fillStyle = "rgba(185,137,74,0.16)";
        g.beginPath();
        g.arc(x + ox, y + 32, 2.2, 0, TAU);
        g.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(9, 10);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = maxAniso || 1;
    return tex;
  }

  function makeCurtainTexture(maxAniso) {
    const c = canvasOf(256, 512);
    const g = c.getContext("2d");
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#3a0710");
    grad.addColorStop(0.5, "#560d19");
    grad.addColorStop(1, "#2a040a");
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 512);
    for (let x = 0; x < 256; x++) {
      const fold = 0.5 + 0.5 * Math.sin((x / 256) * Math.PI * 10);
      const dark = Math.pow(1 - fold, 1.5);
      g.fillStyle = `rgba(10,1,4,${dark * 0.78})`;
      g.fillRect(x, 0, 1, 512);
      g.fillStyle = `rgba(255,145,140,${fold * 0.14})`;
      g.fillRect(x, 0, 1, 512);
    }
    const sheen = g.createLinearGradient(0, 0, 0, 512);
    sheen.addColorStop(0, "rgba(255,205,150,0.10)");
    sheen.addColorStop(0.35, "rgba(255,205,150,0)");
    sheen.addColorStop(1, "rgba(0,0,0,0.25)");
    g.fillStyle = sheen;
    g.fillRect(0, 0, 256, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(2, 1);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = maxAniso || 1;
    return tex;
  }

  // تنها درب خروج سالن: یک درب در سمت راست دیوار جلویی (هماهنگ با شماره‌گذاری راست‌به‌چپ صندلی‌ها)
  const EXIT_DOOR = {
    side: 1,
    number: 1,
    numberFa: "۱",
    name: "درب خروج",
    sideLabel: "سمت راست سالن",
    signTitle: "خروج",
    signSubtitle: "سمت راست سالن",
  };
  function exitDoorInfo() {
    return EXIT_DOOR;
  }

  // تابلوی زرد خروج: رنگ دقیقاً مطابق درخواست oklch(79.5% 0.184 86.047)
  // مقدار جایگزین همان معادل sRGB دقیق این رنگ است (rgb(240, 177, 0)) برای مرورگرهایی که oklch را در بوم نمی‌شناسند
  const EXIT_SIGN_YELLOW = "oklch(79.5% 0.184 86.047)";
  const EXIT_SIGN_YELLOW_FALLBACK = "#f0b100";
  const EXIT_SIGN_INK = "#000000";

  function makeExitSignTexture() {
    const info = EXIT_DOOR;
    const W = 800;
    const H = 256;
    const c = canvasOf(W, H);
    const g = c.getContext("2d");

    // زمینهٔ زرد با گوشه‌های گرد و حاشیهٔ مشکی
    roundRectPath(g, 8, 8, W - 16, H - 16, 34);
    g.fillStyle = EXIT_SIGN_YELLOW_FALLBACK;
    g.fillStyle = EXIT_SIGN_YELLOW; // اگر مرورگر oklch را نشناسد، همان جایگزین هگز باقی می‌ماند
    g.fill();
    g.strokeStyle = EXIT_SIGN_INK;
    g.lineWidth = 10;
    g.stroke();

    // نوشته‌های مشکی روی زمینهٔ زرد: عنوان «خروج» و زیرعنوان «سمت راست سالن»
    const tx = 344;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.direction = "rtl";
    g.fillStyle = EXIT_SIGN_INK;
    g.font = '900 124px Vazirmatn, Tahoma, sans-serif';
    g.fillText(info.signTitle, tx, 100);
    g.font = '700 44px Vazirmatn, Tahoma, sans-serif';
    g.fillText(info.signSubtitle, tx, 202);

    // فلش مشکی رو به پایین؛ درب خروج دقیقاً زیر همین تابلو قرار دارد
    const ax = 704, topY = 48, neckY = 144, botY = 210, shaft = 17, head = 55;
    g.fillStyle = EXIT_SIGN_INK;
    g.strokeStyle = EXIT_SIGN_INK;
    g.lineWidth = 10;
    g.lineJoin = "round";
    g.beginPath();
    g.moveTo(ax - shaft, topY);
    g.lineTo(ax + shaft, topY);
    g.lineTo(ax + shaft, neckY);
    g.lineTo(ax + head, neckY);
    g.lineTo(ax, botY);
    g.lineTo(ax - head, neckY);
    g.lineTo(ax - shaft, neckY);
    g.closePath();
    g.fill();
    g.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  function makeExteriorTexture() {
    const c = canvasOf(256, 512);
    const g = c.getContext("2d");
    const bg = g.createLinearGradient(0, 0, 0, 512);
    bg.addColorStop(0, "#fff6dc");
    bg.addColorStop(0.35, "#ffd999");
    bg.addColorStop(0.72, "#c9e8c1");
    bg.addColorStop(1, "#6fc59a");
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 512);
    const halo = g.createRadialGradient(128, 200, 10, 128, 220, 210);
    halo.addColorStop(0, "rgba(255,255,255,0.95)");
    halo.addColorStop(0.4, "rgba(255,240,200,0.4)");
    halo.addColorStop(1, "rgba(255,220,150,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, 256, 512);
    // کف راهرو بیرون
    const fl = g.createLinearGradient(0, 390, 0, 512);
    fl.addColorStop(0, "rgba(80,95,72,0)");
    fl.addColorStop(1, "rgba(32,45,36,0.6)");
    g.fillStyle = fl;
    g.fillRect(0, 380, 256, 132);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeScreenGlowTexture() {
    const c = canvasOf(512, 256);
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(256, 128, 30, 256, 128, 256);
    grad.addColorStop(0, "rgba(255,235,195,0.55)");
    grad.addColorStop(0.45, "rgba(255,206,140,0.26)");
    grad.addColorStop(0.75, "rgba(132,142,220,0.10)");
    grad.addColorStop(1, "rgba(60,60,120,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 256);
    return new THREE.CanvasTexture(c);
  }

  function drawSeatLabel(canvas, state, number) {
    const g = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;
    g.clearRect(0, 0, W, H);
    const isSel = state === "selected";
    const isRes = state === "reserved";

    roundRectPath(g, 5, 5, W - 10, H - 10, 30);
    if (isSel) {
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#fff1c4");
      bg.addColorStop(1, "#cfa052");
      g.fillStyle = bg;
      g.fill();
      g.strokeStyle = "#fff8e0";
      g.lineWidth = 6;
      g.stroke();
    } else if (isRes) {
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#292323");
      bg.addColorStop(1, "#181414");
      g.fillStyle = bg;
      g.fill();
      g.strokeStyle = "#5a4d45";
      g.lineWidth = 5;
      g.stroke();
    } else {
      const bg = g.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#2c0b11");
      bg.addColorStop(0.55, "#1a070b");
      bg.addColorStop(1, "#100406");
      g.fillStyle = bg;
      g.fill();
      g.strokeStyle = "#d5ac66";
      g.lineWidth = 6;
      g.stroke();
      roundRectPath(g, 15, 15, W - 30, H - 30, 22);
      g.strokeStyle = "rgba(226,186,116,0.35)";
      g.lineWidth = 2;
      g.stroke();
    }

    // نقطه‌های تزئینی گوشه‌ها
    g.fillStyle = isSel ? "rgba(57,35,8,0.55)" : isRes ? "rgba(120,104,92,0.35)" : "rgba(236,196,124,0.65)";
    for (const [dx, dy] of [[34, 34], [W - 34, 34], [34, H - 34], [W - 34, H - 34]]) {
      g.beginPath();
      g.arc(dx, dy, 3.4, 0, TAU);
      g.fill();
    }

    g.textAlign = "center";
    g.textBaseline = "middle";
    g.direction = "ltr";
    const label = fa(number);

    if (isRes) {
      // قفل کوچک
      g.strokeStyle = "#9c8a7c";
      g.lineWidth = 6;
      g.lineCap = "round";
      g.beginPath();
      g.arc(W - 56, 46, 13, Math.PI, TAU);
      g.stroke();
      roundRectPath(g, W - 74, 45, 36, 28, 7);
      g.fillStyle = "#8a7769";
      g.fill();
      g.fillStyle = "#1b1616";
      g.beginPath();
      g.arc(W - 56, 58, 4.2, 0, TAU);
      g.fill();
      g.fillStyle = "#84756b";
      g.font = '800 86px Vazirmatn, Tahoma, sans-serif';
      g.fillText(label, W / 2 - 4, H / 2 + 8);
    } else {
      const tg = g.createLinearGradient(0, 30, 0, H - 24);
      if (isSel) {
        tg.addColorStop(0, "#2f1c05");
        tg.addColorStop(1, "#1b0f02");
      } else {
        tg.addColorStop(0, "#fff1cd");
        tg.addColorStop(0.55, "#f4d896");
        tg.addColorStop(1, "#d4a559");
      }
      g.fillStyle = tg;
      g.font = '900 98px Vazirmatn, Tahoma, sans-serif';
      g.shadowColor = isSel ? "rgba(255,240,200,0.25)" : "rgba(255,205,125,0.35)";
      g.shadowBlur = 10;
      g.fillText(label, W / 2, H / 2 + 7);
      g.shadowBlur = 0;
    }
  }

  function seatDef(id) {
    const r = Math.floor((id - 1) / COLS);
    const c = (id - 1) % COLS;
    return {
      id,
      number: id,
      row: r + 1,
      rowIndex: r,
      col: c + 1,
      x: SEAT_X[c],
      z: ROW_Z0 + r * ROW_GAP,
      floorY: r * ROW_RISE,
    };
  }

  function computeOverviewPose(aspect, exitSide) {
    const target = new THREE.Vector3();
    const pos = new THREE.Vector3();
    let fov;
    if (aspect >= 1.25) {
      pos.set(0, 12.15, 17.7);
      target.set(0, 2.62, -3.4);
      fov = aspect >= 1.5 ? 51 : mix(51, 57, (1.5 - aspect) / 0.25);
    } else {
      const t = clamp((1.25 - aspect) / (1.25 - 0.5625));
      pos.set(0, mix(12.15, 15.8, t), mix(17.7, 33, t));
      target.set(0, mix(2.62, 3.0, t), mix(-3.4, -3, t));
      fov = mix(57, 48, t);
    }
    // در نمای پایان فیلم، دوربین کمی به سمت دربِ روشن می‌چرخد تا چراغ بالای آن در قابِ گوشی‌های باریک هم دیده شود
    if (exitSide) {
      const need = clamp((0.72 - aspect) / 0.26);
      if (need > 0) {
        const s = exitSide >= 0 ? 1 : -1;
        pos.x += s * 2.1 * need;
        pos.y += 0.5 * need;
        pos.z += 2.6 * need;
        target.x += s * 2.5 * need;
      }
    }
    return { pos, target, fov };
  }

  /* زاویهٔ نگاه هر ردیف: پرده در کادر بماند و سر تماشاگران ردیف جلو در پایین قاب دیده شود */
  const POV_TARGET_Y = [5.62, 4.45, 4.8, 5.12, 5.32, 5.44];

  function computePovPose(def, aspect) {
    const pos = new THREE.Vector3(def.x, def.floorY + 1.35, def.z + 0.02);
    // گوشی در حالت افقی (ارتفاع کم): زاویهٔ بازتر و نگاه کمی پایین‌تر تا پرده و سر تماشاگران بالای نوار کنترل بمانند
    if (window.innerHeight <= 520 && window.innerWidth > window.innerHeight) {
      const target = new THREE.Vector3(0, pos.y + 1.2, SCREEN_Z - 0.02);
      return { pos, target, fov: 62 };
    }
    const target = new THREE.Vector3(0, POV_TARGET_Y[Math.min(5, Math.max(0, def.rowIndex))], SCREEN_Z - 0.02);
    const hFov = aspect < 1 ? 72 : 76;
    let fov = 2 * Math.atan(Math.tan((hFov * Math.PI) / 360) / Math.max(0.35, aspect)) * (180 / Math.PI);
    if (aspect >= 1) fov = Math.max(fov, 46);
    fov = clamp(fov, 34, 104);
    return { pos, target, fov };
  }

  window.ZarrinKit = {
    ROWS, COLS, ROW_Z0, ROW_GAP, ROW_RISE, SEAT_X, HALL_HALF, FRONT_Z, FLOOR_BACK_Z, ROOM_H,
    SCREEN_Z, SCREEN_W, SCREEN_H, SCREEN_Y, EXIT_X, EXIT_W, EXIT_H, EXIT_FLOOR_Z, TAU,
    fa, clamp, mix, smooth, easeInOut, easeSine, rng, canvasOf, roundRectPath, roundedRectShape,
    makeGlowTexture, makeCarpetTexture, makeCurtainTexture, makeExitSignTexture, makeExteriorTexture,
    makeScreenGlowTexture, drawSeatLabel, seatDef, computeOverviewPose, computePovPose,
    EXIT_DOOR, exitDoorInfo, EXIT_SIGN_YELLOW, EXIT_SIGN_YELLOW_FALLBACK, EXIT_SIGN_INK,
  };
})();

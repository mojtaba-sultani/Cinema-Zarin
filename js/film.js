/* سینما زرین — فیلم تستی ۳۰ ثانیه‌ای (رندر روی بوم برای نمایش روی پرده) */
(function () {
  "use strict";

  const W = 1280;
  const H = 536;
  const DURATION = 30;
  const TAU = Math.PI * 2;
  const FA_DIGITS = ["۰", "۱", "۲", "۳", "۴", "۵", "۶", "۷", "۸", "۹"];

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
  const windowFade = (t, start, end, fadeIn = 0.5, fadeOut = 0.5) =>
    Math.min(smooth(start, start + fadeIn, t), 1 - smooth(end - fadeOut, end, t));
  const fa = (n) => String(n).replace(/\d/g, (d) => FA_DIGITS[+d]);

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

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  class Film {
    constructor(canvas) {
      this.canvas = canvas;
      this.canvas.width = W;
      this.canvas.height = H;
      this.ctx = canvas.getContext("2d");
      this.duration = DURATION;
      this.sceneNames = [
        [0, "تیتراژ آغازین"],
        [4.8, "کویر و ستاره"],
        [10.8, "در جستجوی نور"],
        [16.6, "پرواز به سوی ستاره"],
        [22.6, "طلوع"],
        [27.8, "تیتراژ پایانی"],
      ];
      this._buildAssets();
    }

    getSceneName(t) {
      let name = this.sceneNames[0][1];
      for (const [at, label] of this.sceneNames) {
        if (t >= at) name = label;
      }
      return name;
    }

    _buildAssets() {
      const rand = rng(202603);
      this.stars = [];
      for (let i = 0; i < 230; i++) {
        this.stars.push({
          x: rand() * W,
          y: Math.pow(rand(), 1.35) * H * 0.68,
          r: 0.5 + rand() * 1.5,
          phase: rand() * TAU,
          speed: 0.7 + rand() * 1.8,
          warm: rand() > 0.66,
        });
      }
      this.spaceStars = [];
      for (let i = 0; i < 280; i++) {
        this.spaceStars.push({
          x: rand() * W,
          y: rand() * H,
          r: 0.4 + rand() * 1.6,
          phase: rand() * TAU,
          speed: 0.6 + rand() * 2.1,
          warm: rand() > 0.55,
        });
      }

      // بافت دانهٔ فیلم
      this.grainTiles = [];
      for (let n = 0; n < 4; n++) {
        const c = document.createElement("canvas");
        c.width = 180;
        c.height = 180;
        const g = c.getContext("2d");
        const img = g.createImageData(180, 180);
        for (let i = 0; i < img.data.length; i += 4) {
          const bright = rand() > 0.52;
          img.data[i] = img.data[i + 1] = img.data[i + 2] = bright ? 255 : 0;
          img.data[i + 3] = Math.floor(rand() * 54);
        }
        g.putImageData(img, 0, 0);
        this.grainTiles.push(c);
      }

      // وینیت از پیش ساخته‌شده
      const v = document.createElement("canvas");
      v.width = W;
      v.height = H;
      const vg = v.getContext("2d");
      const grad = vg.createRadialGradient(W / 2, H / 2, H * 0.26, W / 2, H / 2, W * 0.62);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(0.62, "rgba(0,0,0,0.16)");
      grad.addColorStop(1, "rgba(0,0,0,0.68)");
      vg.fillStyle = grad;
      vg.fillRect(0, 0, W, H);
      const topGrad = vg.createLinearGradient(0, 0, 0, 70);
      topGrad.addColorStop(0, "rgba(0,0,0,0.35)");
      topGrad.addColorStop(1, "rgba(0,0,0,0)");
      vg.fillStyle = topGrad;
      vg.fillRect(0, 0, W, 70);
      const botGrad = vg.createLinearGradient(0, H - 80, 0, H);
      botGrad.addColorStop(0, "rgba(0,0,0,0)");
      botGrad.addColorStop(1, "rgba(0,0,0,0.4)");
      vg.fillStyle = botGrad;
      vg.fillRect(0, H - 80, W, 80);
      this.vignette = v;
    }

    update(time) {
      const t = clamp(time, 0, DURATION);
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#030203";
      ctx.fillRect(0, 0, W, H);

      // لرزش بسیار ملایم قاب فیلم
      const weaveX = Math.sin(t * 18.7) * 0.55 + Math.sin(t * 5.3) * 0.4;
      const weaveY = Math.cos(t * 15.3) * 0.45;
      ctx.save();
      ctx.translate(weaveX, weaveY);

      if (t < 4.8) this._leader(ctx, t);
      else if (t < 10.8) this._desert(ctx, t);
      else if (t < 16.6) this._canyon(ctx, t);
      else if (t < 22.6) this._space(ctx, t);
      else if (t < 27.8) this._sunrise(ctx, t);
      else this._credits(ctx, t);

      // محو شدن در محل برش صحنه‌ها
      const cuts = [4.8, 10.8, 16.6, 22.6, 27.8];
      let cutFade = 1;
      if (t < 0.45) cutFade *= smooth(0, 0.45, t);
      for (const c of cuts) {
        cutFade *= 1 - smooth(c - 0.24, c, t) * (1 - smooth(c, c + 0.3, t));
      }
      if (cutFade < 0.999) {
        ctx.fillStyle = `rgba(3,2,3,${1 - cutFade})`;
        ctx.fillRect(-2, -2, W + 4, H + 4);
      }

      // دانهٔ فیلم
      const grain = this.grainTiles[Math.floor(t * 24) % this.grainTiles.length];
      ctx.save();
      ctx.globalAlpha = 0.62;
      ctx.translate(-((t * 811) % 180) - 20, -((t * 523) % 180) - 20);
      const pat = ctx.createPattern(grain, "repeat");
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W + 220, H + 220);
      ctx.restore();

      ctx.drawImage(this.vignette, 0, 0);

      // چشمک بسیار ملایم نور پرده
      const flicker = 0.015 + 0.012 * Math.sin(t * 31.0) + 0.007 * Math.sin(t * 67.0);
      ctx.fillStyle = `rgba(255,226,176,${Math.max(0, flicker)})`;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }

    /* ---------- صحنه ۰: تیتراژ و شمارش معکوس ---------- */
    _leader(ctx, t) {
      const cx = W / 2;
      const cy = H / 2;
      const bg = ctx.createRadialGradient(cx, cy, 30, cx, cy, 520);
      bg.addColorStop(0, "#2a1c10");
      bg.addColorStop(0.5, "#100b08");
      bg.addColorStop(1, "#050404");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // خط‌خوردگی‌های قدیمی فیلم
      ctx.save();
      ctx.strokeStyle = "rgba(240,213,158,0.10)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const x = ((t * (37 + i * 19) + i * 417) % W);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 8 * Math.sin(t * 3 + i), H);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, (t * 67) % H);
      ctx.lineTo(W, (t * 67) % H);
      ctx.strokeStyle = "rgba(240,213,158,0.06)";
      ctx.stroke();
      ctx.restore();

      if (t < 4.0) {
        const R = 152;
        const local = (t % 0.8) / 0.8;
        const count = 5 - Math.floor(t / 0.8);
        const pulse = 1 - easeOut(local) * 0.045;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(pulse, pulse);

        // خطوط راهنمای قاب
        ctx.strokeStyle = "rgba(231,201,141,0.25)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(-520, 0);
        ctx.lineTo(520, 0);
        ctx.moveTo(0, -252);
        ctx.lineTo(0, 252);
        ctx.stroke();

        // حلقه‌ها
        ctx.strokeStyle = "rgba(246,218,158,0.72)";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, TAU);
        ctx.stroke();
        ctx.strokeStyle = "rgba(246,218,158,0.28)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, R - 22, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, R + 30, 0, TAU);
        ctx.strokeStyle = "rgba(231,201,141,0.14)";
        ctx.stroke();

        // بخش جاروب‌شده
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, R - 2, -Math.PI / 2 - 0.0001, -Math.PI / 2 + local * TAU);
        ctx.closePath();
        ctx.fillStyle = "rgba(248,220,160,0.16)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,231,178,0.55)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // عدد شمارش
        const num = fa(count);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const numGrad = ctx.createLinearGradient(0, -80, 0, 80);
        numGrad.addColorStop(0, "#fff7e2");
        numGrad.addColorStop(1, "#d7b06a");
        ctx.fillStyle = numGrad;
        ctx.font = '900 172px Georgia, "Times New Roman", serif';
        ctx.shadowColor = "rgba(255,222,156,0.32)";
        ctx.shadowBlur = 28;
        ctx.fillText(num, 0, 8 + (1 - easeOut(local)) * 5);
        ctx.shadowBlur = 0;

        // برچسب‌ها
        ctx.font = '700 19px Vazirmatn, Tahoma, sans-serif';
        ctx.fillStyle = "rgba(247,221,157,0.95)";
        ctx.direction = "rtl";
        ctx.fillText("سینما زرین", 0, -R - 46);
        ctx.font = '500 15px Vazirmatn, Tahoma, sans-serif';
        ctx.fillStyle = "rgba(238,219,186,0.76)";
        ctx.fillText("فیلم تستی ۳۰ ثانیه‌ای", 0, R + 56);
        ctx.restore();

        // نقطه‌های افزودن نور
        ctx.fillStyle = "rgba(247,221,157,0.35)";
        for (let i = 0; i < 5; i++) {
          ctx.beginPath();
          ctx.arc(cx - 2 * 14 + i * 14, cy + R + 88, i === count - 1 ? 3.2 : 1.8, 0, TAU);
          ctx.fill();
        }
      } else {
        const a = windowFade(t, 4.02, 4.8, 0.22, 0.3);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const tg = ctx.createLinearGradient(0, cy - 70, 0, cy + 55);
        tg.addColorStop(0, "#fff6df");
        tg.addColorStop(0.55, "#f3d28a");
        tg.addColorStop(1, "#bd8735");
        ctx.fillStyle = tg;
        ctx.font = '900 58px Vazirmatn, Tahoma, sans-serif';
        ctx.direction = "rtl";
        ctx.shadowColor = "rgba(247,211,139,0.35)";
        ctx.shadowBlur = 26;
        ctx.fillText("سینما زرین تقدیم می‌کند", cx, cy - 8);
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "rgba(216,178,106,0.55)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - 150, cy + 40);
        ctx.lineTo(cx + 150, cy + 40);
        ctx.stroke();
        ctx.fillStyle = "rgba(236,213,170,0.82)";
        ctx.font = '500 19px Vazirmatn, Tahoma, sans-serif';
        ctx.fillText("فیلم تستی ۳۰ ثانیه‌ای  ·  ویژهٔ شبیه‌ساز تماشا", cx, cy + 70);
        ctx.restore();
      }
    }

    _drawStars(ctx, t, list, maxY, alpha = 1) {
      ctx.save();
      for (const s of list) {
        if (s.y > maxY) continue;
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
        ctx.globalAlpha = alpha * tw;
        ctx.fillStyle = s.warm ? "#ffe6b0" : "#dfe8ff";
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
        if (s.r > 1.45) {
          ctx.globalAlpha = alpha * tw * 0.3;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.r * 3.2, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    _traveler(ctx, x, y, s, phase = 0, rim = "rgba(255,206,132,0.6)") {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      const swing = Math.sin(phase) * 2.2;
      ctx.fillStyle = "#060407";
      ctx.strokeStyle = "#060407";
      ctx.lineCap = "round";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-3, -19);
      ctx.lineTo(-5 + swing, 0);
      ctx.moveTo(3, -19);
      ctx.lineTo(5 - swing, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -47);
      ctx.quadraticCurveTo(-11, -38, -11, -17);
      ctx.lineTo(-17, -8);
      ctx.quadraticCurveTo(-5, -16, 0, -41);
      ctx.quadraticCurveTo(7, -35, 10, -13);
      ctx.lineTo(15, -9);
      ctx.quadraticCurveTo(4, -23, 2, -45);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -51, 6.2, 0, TAU);
      ctx.fill();
      // عصا
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(15, -60);
      ctx.lineTo(10.5, 4);
      ctx.stroke();
      // نور لبه
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(-10.5, -34);
      ctx.quadraticCurveTo(-12.5, -23, -11, -15);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -51, 6.2, Math.PI * 1.05, Math.PI * 1.72);
      ctx.stroke();
      ctx.restore();
    }

    /* ---------- صحنه ۱: کویر و ستاره ---------- */
    _desert(ctx, t) {
      const start = 4.8;
      const p = clamp((t - start) / 6.0);
      const horizon = H * 0.65;

      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#040818");
      sky.addColorStop(0.35, "#14152f");
      sky.addColorStop(0.58, "#4a283d");
      sky.addColorStop(0.76, "#b8643f");
      sky.addColorStop(0.86, "#e0904e");
      sky.addColorStop(1, "#1a0e13");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      this._drawStars(ctx, t, this.stars, 300, 1 - smooth(170, 310, horizon) * 0.1);
      ctx.fillStyle = "rgba(4,8,24,0.0)";
      // محو تدریجی ستاره‌ها به سمت افق
      const starFade = ctx.createLinearGradient(0, 200, 0, 330);
      starFade.addColorStop(0, "rgba(21,20,48,0)");
      starFade.addColorStop(1, "rgba(70,42,62,0.85)");
      ctx.fillStyle = starFade;
      ctx.fillRect(0, 200, W, 140);

      // خورشید در حال طلوع
      const sx = 652;
      const sy = mix(352, 286, easeOut(p));
      const sr = 88;
      const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 350);
      glow.addColorStop(0, "rgba(255,211,128,0.68)");
      glow.addColorStop(0.3, "rgba(255,169,88,0.3)");
      glow.addColorStop(0.62, "rgba(214,105,66,0.11)");
      glow.addColorStop(1, "rgba(214,105,66,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      const sunGrad = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
      sunGrad.addColorStop(0, "#fff5d6");
      sunGrad.addColorStop(0.45, "#ffd486");
      sunGrad.addColorStop(1, "#eb9146");
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, TAU);
      ctx.fill();

      // نوارهای ابر روی خورشید
      ctx.save();
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = "#3a1b30";
      for (let i = 0; i < 4; i++) {
        const yy = sy - 28 + i * 21 + Math.sin(t * 0.5 + i) * 2;
        const ww = 230 - i * 34 + Math.sin(t * 0.7 + i * 2) * 18;
        ctx.beginPath();
        ctx.ellipse(sx + (i % 2 ? 20 : -14), yy, ww / 2, 3.6 + (i % 2), 0, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      this._ridge(ctx, 330, 34, "#3a2034", 0.42, 1.7, p * 24, 0.0019);
      this._ridge(ctx, 348, 28, "#211329", 0.62, 2.4, p * 38, 0.0027);

      // تیتر فیلم
      const ta = windowFade(t, 5.35, 10.15, 0.85, 0.75);
      if (ta > 0.001) {
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.textAlign = "center";
        ctx.direction = "rtl";
        const ty = 108 - (1 - easeOut(smooth(5.2, 6.6, t))) * 10;
        const tg = ctx.createLinearGradient(0, ty - 50, 0, ty + 22);
        tg.addColorStop(0, "#fff6dc");
        tg.addColorStop(0.55, "#f6d48c");
        tg.addColorStop(1, "#bd8737");
        ctx.fillStyle = tg;
        ctx.font = '900 64px Vazirmatn, Tahoma, sans-serif';
        ctx.shadowColor = "rgba(255,184,92,0.48)";
        ctx.shadowBlur = 30;
        ctx.fillText("سفر به ستارهٔ زرین", W / 2, ty);
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,235,196,0.82)";
        ctx.font = '500 18px Vazirmatn, Tahoma, sans-serif';
        ctx.fillText("فیلم تستی سینما زرین  ·  مدت نمایش: ۳۰ ثانیه", W / 2, ty + 43);
        ctx.restore();
      }

      // تپه‌های شنی
      const d1 = ctx.createLinearGradient(0, 350, 0, 470);
      d1.addColorStop(0, "#3a1f25");
      d1.addColorStop(1, "#130a10");
      ctx.fillStyle = d1;
      ctx.beginPath();
      ctx.moveTo(-30, 420);
      ctx.bezierCurveTo(180, 360, 390, 388, 630, 382);
      ctx.bezierCurveTo(860, 376, 1050, 340, 1310, 386);
      ctx.lineTo(1310, H);
      ctx.lineTo(-30, H);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(255,182,104,0.5)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-30, 420);
      ctx.bezierCurveTo(180, 360, 390, 388, 630, 382);
      ctx.bezierCurveTo(860, 376, 1050, 340, 1310, 386);
      ctx.stroke();

      // مسافر
      const dx = 760 - p * 74;
      const tPos = clamp((dx + 30) / (1320));
      const footApprox = 387 - Math.sin(tPos * Math.PI) * 5;
      this._traveler(ctx, dx, footApprox + 4, 1.08, t * 3.1, "rgba(255,207,133,0.72)");

      // شن‌های نزدیک
      const d2 = ctx.createLinearGradient(0, 410, 0, H);
      d2.addColorStop(0, "#1c0f15");
      d2.addColorStop(1, "#070508");
      ctx.fillStyle = d2;
      ctx.beginPath();
      ctx.moveTo(-30, 455);
      ctx.bezierCurveTo(260, 405, 520, 470, 820, 446);
      ctx.bezierCurveTo(1010, 430, 1160, 445, 1310, 425);
      ctx.lineTo(1310, H);
      ctx.lineTo(-30, H);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(238,160,94,0.34)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-30, 455);
      ctx.bezierCurveTo(260, 405, 520, 470, 820, 446);
      ctx.bezierCurveTo(1010, 430, 1160, 445, 1310, 425);
      ctx.stroke();

      // ذرات شن در نور
      ctx.save();
      for (let i = 0; i < 26; i++) {
        const px = (i * 197 + t * (20 + (i % 5) * 7)) % (W + 80) - 40;
        const py = 360 + ((i * 53) % 130) + Math.sin(t * 1.1 + i) * 6;
        ctx.globalAlpha = 0.22 + 0.2 * Math.sin(t * 2 + i);
        ctx.fillStyle = "#ffd9a0";
        ctx.beginPath();
        ctx.arc(px, py, 1.1 + (i % 3) * 0.5, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    _ridge(ctx, base, amp, color, alpha, freq, shift, f2) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-40, H);
      for (let x = -40; x <= W + 40; x += 16) {
        const xx = x + shift;
        const y = base - amp * (0.55 * Math.sin(xx * freq + 0.6) + 0.3 * Math.sin(xx * freq * 2.13 + 1.7) + 0.15 * Math.sin(xx * f2 * 3.1));
        ctx.lineTo(x, y);
      }
      ctx.lineTo(W + 40, H);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    /* ---------- صحنه ۲: در جستجوی نور ---------- */
    _canyon(ctx, t) {
      const start = 10.8;
      const p = clamp((t - start) / 5.8);

      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#04050f");
      sky.addColorStop(0.45, "#0c1028");
      sky.addColorStop(0.8, "#231b3c");
      sky.addColorStop(1, "#3c2339");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);

      const neb = ctx.createRadialGradient(880, 160, 10, 880, 160, 360);
      neb.addColorStop(0, "rgba(124,83,160,0.28)");
      neb.addColorStop(0.45, "rgba(82,52,120,0.12)");
      neb.addColorStop(1, "rgba(40,26,70,0)");
      ctx.fillStyle = neb;
      ctx.fillRect(0, 0, W, H);

      this._drawStars(ctx, t, this.spaceStars, 420, 0.95);

      // ستارهٔ زرین
      const sx = 876;
      const sy = 190;
      const tw = 0.86 + 0.14 * Math.sin(t * 2.2);
      const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, 190 * tw);
      glow.addColorStop(0, "rgba(255,240,198,0.95)");
      glow.addColorStop(0.18, "rgba(255,209,125,0.55)");
      glow.addColorStop(0.48, "rgba(217,145,72,0.18)");
      glow.addColorStop(1, "rgba(217,145,72,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 210, sy - 210, 420, 420);

      // پرتوهای ستاره
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(t * 0.07);
      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);
        const len = i % 2 === 0 ? 100 : 58;
        const g = ctx.createLinearGradient(0, 0, len, 0);
        g.addColorStop(0, "rgba(255,237,190,0.6)");
        g.addColorStop(1, "rgba(255,210,130,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -3);
        ctx.lineTo(len, 0);
        ctx.lineTo(0, 3);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // ستارهٔ چهارپر
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(Math.sin(t * 0.5) * 0.08);
      const sg = ctx.createRadialGradient(-8, -12, 2, 0, 0, 58);
      sg.addColorStop(0, "#fffdf4");
      sg.addColorStop(0.5, "#ffe3a2");
      sg.addColorStop(1, "#d79a45");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.moveTo(0, -62);
      ctx.quadraticCurveTo(8, -12, 48, 0);
      ctx.quadraticCurveTo(8, 12, 0, 62);
      ctx.quadraticCurveTo(-8, 12, -48, 0);
      ctx.quadraticCurveTo(-8, -12, 0, -62);
      ctx.fill();
      ctx.restore();

      // صورت فلکی
      const nodes = [
        [650, 86], [714, 136], [770, 100], [796, 244], [906, 288],
        [980, 226], [1058, 146], [1140, 198],
      ];
      ctx.save();
      ctx.strokeStyle = "rgba(236,205,142,0.38)";
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 7]);
      ctx.beginPath();
      ctx.moveTo(nodes[0][0], nodes[0][1]);
      for (let i = 1; i < nodes.length; i++) ctx.lineTo(nodes[i][0], nodes[i][1]);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < nodes.length; i++) {
        const [nx, ny] = nodes[i];
        const a = 0.55 + 0.45 * Math.sin(t * 2 + i * 1.7);
        ctx.fillStyle = `rgba(255,231,181,${0.5 + a * 0.5})`;
        ctx.beginPath();
        ctx.arc(nx, ny, 2.6 + (i === 3 ? 1.3 : 0), 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      // شهاب‌ها
      for (let k = 0; k < 2; k++) {
        const lt = ((t - start) * 0.42 + k * 0.5) % 1;
        if (lt < 0.28) {
          const q = lt / 0.28;
          const x0 = 500 + k * 280;
          const y0 = 70 + k * 34;
          ctx.save();
          const a = Math.sin(q * Math.PI);
          const g = ctx.createLinearGradient(x0 + q * 220 - 130, y0 + q * 90 - 53, x0 + q * 220, y0 + q * 90);
          g.addColorStop(0, "rgba(255,244,215,0)");
          g.addColorStop(1, `rgba(255,246,222,${a * 0.95})`);
          ctx.strokeStyle = g;
          ctx.lineWidth = 2.2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(x0 + q * 220 - 130, y0 + q * 90 - 53);
          ctx.lineTo(x0 + q * 220, y0 + q * 90);
          ctx.stroke();
          ctx.restore();
        }
      }

      // تیتر
      const ta = windowFade(t, 11.25, 16.05, 0.7, 0.6);
      if (ta > 0.001) {
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.textAlign = "center";
        ctx.direction = "rtl";
        const tg = ctx.createLinearGradient(0, 36, 0, 104);
        tg.addColorStop(0, "#fff4d9");
        tg.addColorStop(0.55, "#f1cf88");
        tg.addColorStop(1, "#be8c46");
        ctx.fillStyle = tg;
        ctx.font = '900 52px Vazirmatn, Tahoma, sans-serif';
        ctx.shadowColor = "rgba(0,0,0,0.55)";
        ctx.shadowBlur = 16;
        ctx.fillText("در جستجوی نور", W / 2, 82);
        ctx.restore();
      }

      // صخره‌های دو طرف
      const rim = ctx.createLinearGradient(0, 240, 0, 520);
      rim.addColorStop(0, "rgba(255,196,112,0.85)");
      rim.addColorStop(1, "rgba(255,150,80,0.06)");

      ctx.save();
      // صخرهٔ چپ
      const left = [[0, H], [0, 236], [64, 222], [118, 252], [168, 246], [224, 292], [294, 318], [352, 374], [420, 418], [446, H]];
      ctx.beginPath();
      ctx.moveTo(left[0][0], left[0][1]);
      for (let i = 1; i < left.length; i++) ctx.lineTo(left[i][0], left[i][1]);
      ctx.closePath();
      const lg = ctx.createLinearGradient(0, 236, 0, 536);
      lg.addColorStop(0, "#1d1222");
      lg.addColorStop(1, "#070509");
      ctx.fillStyle = lg;
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 236);
      for (let i = 1; i < left.length - 1; i++) ctx.lineTo(left[i][0], left[i][1]);
      ctx.stroke();

      // صخرهٔ راست
      const right = [[W, H], [W, 262], [1216, 248], [1166, 288], [1118, 280], [1068, 326], [1018, 346], [968, 394], [912, 424], [862, H]];
      ctx.beginPath();
      ctx.moveTo(right[0][0], right[0][1]);
      for (let i = 1; i < right.length; i++) ctx.lineTo(right[i][0], right[i][1]);
      ctx.closePath();
      const rg = ctx.createLinearGradient(0, 248, 0, 536);
      rg.addColorStop(0, "#211428");
      rg.addColorStop(1, "#070509");
      ctx.fillStyle = rg;
      ctx.fill();
      ctx.strokeStyle = rim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W, 262);
      for (let i = 1; i < right.length - 1; i++) ctx.lineTo(right[i][0], right[i][1]);
      ctx.stroke();
      ctx.restore();

      // سکوی سنگی و مسافر
      ctx.fillStyle = "#070509";
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, 486);
      ctx.bezierCurveTo(160, 458, 310, 470, 458, 452);
      ctx.lineTo(540, 438);
      ctx.lineTo(622, 456);
      ctx.bezierCurveTo(760, 470, 980, 482, W, 466);
      ctx.lineTo(W, H);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(244,177,105,0.38)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 486);
      ctx.bezierCurveTo(160, 458, 310, 470, 458, 452);
      ctx.lineTo(540, 438);
      ctx.lineTo(622, 456);
      ctx.bezierCurveTo(760, 470, 980, 482, W, 466);
      ctx.stroke();

      this._traveler(ctx, 548, 448, 1.55, 0.6, "rgba(255,211,142,0.78)");

      // ذرات نورانی
      ctx.save();
      for (let i = 0; i < 22; i++) {
        const px = 430 + ((i * 53 + t * (12 + (i % 4) * 5)) % 420);
        const py = 300 + ((i * 37) % 160) - ((t * (7 + (i % 5) * 2)) % 150);
        const a = 0.25 + 0.3 * Math.sin(t * 2.3 + i);
        ctx.globalAlpha = Math.max(0, a);
        ctx.fillStyle = "#ffe3a6";
        ctx.beginPath();
        ctx.arc(px, py, 1.2 + (i % 3) * 0.6, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    /* ---------- صحنه ۳: پرواز به سوی ستاره ---------- */
    _space(ctx, t) {
      const start = 16.6;
      const p = clamp((t - start) / 6.0);

      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#02030b");
      bg.addColorStop(0.55, "#07091b");
      bg.addColorStop(1, "#100a1e");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const n1 = ctx.createRadialGradient(230, 390, 10, 230, 390, 420);
      n1.addColorStop(0, "rgba(89,48,145,0.38)");
      n1.addColorStop(0.5, "rgba(47,32,104,0.15)");
      n1.addColorStop(1, "rgba(10,10,30,0)");
      ctx.fillStyle = n1;
      ctx.fillRect(0, 0, W, H);
      const n2 = ctx.createRadialGradient(1010, 90, 10, 1010, 90, 360);
      n2.addColorStop(0, "rgba(203,140,74,0.2)");
      n2.addColorStop(1, "rgba(40,22,50,0)");
      ctx.fillStyle = n2;
      ctx.fillRect(0, 0, W, H);

      this._drawStars(ctx, t, this.spaceStars, H, 0.95);

      // سیارهٔ زرین با حلقه
      const sx = 790;
      const sy = 188;
      const pulse = 0.92 + 0.08 * Math.sin(t * 2.4);
      const glow = ctx.createRadialGradient(sx, sy, 8, sx, sy, 190 * pulse);
      glow.addColorStop(0, "rgba(255,238,190,0.85)");
      glow.addColorStop(0.25, "rgba(246,188,101,0.4)");
      glow.addColorStop(0.6, "rgba(180,110,60,0.12)");
      glow.addColorStop(1, "rgba(120,70,40,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sx - 210, sy - 210, 420, 420);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.32);
      ctx.strokeStyle = "rgba(247,215,153,0.55)";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 118, 28, 0, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = "rgba(247,215,153,0.22)";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(0, 0, 136, 34, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();

      const pg = ctx.createRadialGradient(sx - 18, sy - 20, 4, sx, sy, 62);
      pg.addColorStop(0, "#fffbe9");
      pg.addColorStop(0.35, "#ffe4a3");
      pg.addColorStop(0.75, "#d99445");
      pg.addColorStop(1, "#9a5e2d");
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(sx, sy, 60, 0, TAU);
      ctx.fill();
      // نوارهای سیاره
      ctx.save();
      ctx.beginPath();
      ctx.arc(sx, sy, 60, 0, TAU);
      ctx.clip();
      ctx.strokeStyle = "rgba(104,56,24,0.25)";
      ctx.lineWidth = 5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(sx, sy - 20 + i * 22, 70, 10, 0.12, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      // نیمهٔ جلویی حلقه
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.32);
      ctx.strokeStyle = "rgba(255,231,180,0.88)";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(0, 0, 118, 28, 0, 0.08, Math.PI - 0.08);
      ctx.stroke();
      ctx.restore();

      // مسیر و سفینه
      const cp = {
        x0: 160, y0: 402,
        cx: 430, cy: 332,
        x1: sx, y1: sy + 34,
      };
      const bez = (q) => {
        const u = 1 - q;
        return {
          x: u * u * cp.x0 + 2 * u * q * cp.cx + q * q * cp.x1,
          y: u * u * cp.y0 + 2 * u * q * cp.cy + q * q * cp.y1,
        };
      };
      // دنبالهٔ نور
      ctx.save();
      for (let i = 0; i < 24; i++) {
        const q = clamp(p - i * 0.013);
        if (q <= 0.02 || q >= 0.99) continue;
        const pos = bez(q);
        const a = (1 - i / 24) * 0.55 * smooth(0.02, 0.16, q);
        ctx.fillStyle = `rgba(255,214,140,${a})`;
        ctx.beginPath();
        ctx.arc(pos.x + Math.sin(i * 2.3 + t) * 2.5, pos.y + Math.cos(i * 1.7 + t) * 2.5, 1 + (1 - i / 24) * 3.2, 0, TAU);
        ctx.fill();
      }
      ctx.restore();

      const shipQ = clamp(p * 1.04);
      const pos = bez(shipQ);
      const ahead = bez(clamp(shipQ + 0.02));
      const ang = Math.atan2(ahead.y - pos.y, ahead.x - pos.x);
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(ang);
      const sc = mix(0.95, 0.75, shipQ);
      ctx.scale(sc, sc);
      // بال‌ها
      ctx.fillStyle = "#0c0a14";
      ctx.strokeStyle = "rgba(255,220,160,0.75)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(-16, -15);
      ctx.lineTo(-6, 0);
      ctx.lineTo(-16, 15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-10, -7);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 7);
      ctx.closePath();
      ctx.fillStyle = "#231a24";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,221,162,0.55)";
      ctx.stroke();
      // موتور درخشان
      const eg = ctx.createRadialGradient(-14, 0, 0, -14, 0, 16);
      eg.addColorStop(0, "rgba(255,238,190,0.95)");
      eg.addColorStop(1, "rgba(255,190,100,0)");
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(-14, 0, 16, 0, TAU);
      ctx.fill();
      ctx.restore();

      // افق سیاره
      ctx.save();
      ctx.beginPath();
      ctx.arc(640, 1310, 930, Math.PI, TAU);
      ctx.lineTo(W + 80, H + 20);
      ctx.lineTo(-80, H + 20);
      ctx.closePath();
      const pl = ctx.createLinearGradient(0, 380, 0, H);
      pl.addColorStop(0, "#2a1730");
      pl.addColorStop(0.35, "#160d1c");
      pl.addColorStop(1, "#05040a");
      ctx.fillStyle = pl;
      ctx.fill();
      ctx.strokeStyle = "rgba(255,203,127,0.78)";
      ctx.lineWidth = 2.2;
      ctx.shadowColor = "rgba(255,183,100,0.55)";
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(640, 1310, 930, Math.PI, TAU);
      ctx.stroke();
      ctx.restore();
      // هالهٔ جو
      ctx.save();
      const atm = ctx.createLinearGradient(0, 380, 0, 440);
      atm.addColorStop(0, "rgba(255,190,110,0.22)");
      atm.addColorStop(1, "rgba(255,190,110,0)");
      ctx.fillStyle = atm;
      ctx.beginPath();
      ctx.arc(640, 1310, 932, Math.PI, TAU);
      ctx.lineTo(W, 470);
      ctx.lineTo(0, 470);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // تیتر
      const ta = windowFade(t, 17.1, 22.0, 0.75, 0.6);
      if (ta > 0.001) {
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.textAlign = "center";
        ctx.direction = "rtl";
        const tg = ctx.createLinearGradient(0, 40, 0, 110);
        tg.addColorStop(0, "#fff6e0");
        tg.addColorStop(0.55, "#f3d38d");
        tg.addColorStop(1, "#bd8a43");
        ctx.fillStyle = tg;
        ctx.font = '900 54px Vazirmatn, Tahoma, sans-serif';
        ctx.shadowColor = "rgba(0,0,0,0.5)";
        ctx.shadowBlur = 18;
        ctx.fillText("پرواز به سوی ستاره", W / 2, 82);
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,233,190,0.72)";
        ctx.font = '500 16px Vazirmatn, Tahoma, sans-serif';
        ctx.fillText("هر سفر با یک انتخاب آغاز می‌شود", W / 2, 114);
        ctx.restore();
      }
    }

    _seatBack(ctx, x, y, w, h) {
      // پشتی صندلی سینما از نمای روبه‌پرده
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y + h);
      ctx.lineTo(x - w / 2, y + h * 0.28);
      ctx.quadraticCurveTo(x - w / 2, y, x - w * 0.32, y);
      ctx.lineTo(x + w * 0.32, y);
      ctx.quadraticCurveTo(x + w / 2, y, x + w / 2, y + h * 0.28);
      ctx.lineTo(x + w / 2, y + h);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, "#15101a");
      g.addColorStop(0.3, "#0b080e");
      g.addColorStop(1, "#040306");
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = "rgba(250,191,111,0.45)";
      ctx.lineWidth = 1.7;
      ctx.stroke();
      // دسته‌ها
      roundRect(ctx, x - w / 2 - 7, y + h * 0.38, 8, h * 0.62, 4);
      ctx.fillStyle = "#060408";
      ctx.fill();
      roundRect(ctx, x + w / 2 - 1, y + h * 0.38, 8, h * 0.62, 4);
      ctx.fill();
      // برق لبهٔ بالایی
      ctx.strokeStyle = "rgba(255,224,164,0.55)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.3, y + 2);
      ctx.quadraticCurveTo(x, y - 3, x + w * 0.3, y + 2);
      ctx.stroke();
    }

    /* ---------- صحنه ۴: طلوع و پایان ---------- */
    _sunrise(ctx, t) {
      const start = 22.6;
      const p = clamp((t - start) / 5.2);

      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#07081b");
      sky.addColorStop(0.28, "#1c1638");
      sky.addColorStop(0.52, "#5c263a");
      sky.addColorStop(0.72, "#ca5e36");
      sky.addColorStop(0.86, "#ffbd67");
      sky.addColorStop(1, "#ffdf9f");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      this._drawStars(ctx, t, this.stars, 210, 0.75 * (1 - smooth(0, 0.8, p)));

      const sx = W / 2;
      const sy = mix(372, 276, easeOut(p));
      const sunR = 108;
      const glow = ctx.createRadialGradient(sx, sy, 20, sx, sy, 500);
      glow.addColorStop(0, "rgba(255,243,205,0.95)");
      glow.addColorStop(0.22, "rgba(255,205,124,0.56)");
      glow.addColorStop(0.5, "rgba(255,150,85,0.22)");
      glow.addColorStop(1, "rgba(255,130,70,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // پرتوهای خورشید
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p * 0.35);
      for (let i = 0; i < 22; i++) {
        const a = (i / 22) * TAU;
        const len = 330 + 70 * Math.sin(i * 2.7 + t * 0.4);
        const spread = 0.022 + 0.028 * Math.abs(Math.sin(i * 1.9));
        const grad = ctx.createLinearGradient(Math.cos(a) * 100, Math.sin(a) * 100, Math.cos(a) * len, Math.sin(a) * len);
        grad.addColorStop(0, "rgba(255,228,165,0.32)");
        grad.addColorStop(1, "rgba(255,200,120,0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a - spread) * 105, Math.sin(a - spread) * 105);
        ctx.lineTo(Math.cos(a) * len, Math.sin(a) * len);
        ctx.lineTo(Math.cos(a + spread) * 105, Math.sin(a + spread) * 105);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      const sg = ctx.createRadialGradient(sx - 28, sy - 34, 8, sx, sy, sunR);
      sg.addColorStop(0, "#fffdf2");
      sg.addColorStop(0.42, "#ffe3a2");
      sg.addColorStop(1, "#f09a4c");
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, sunR, 0, TAU);
      ctx.fill();

      this._ridge(ctx, 362, 28, "#3a1c30", 0.8, 2.1, p * 14, 0.0022);
      this._ridge(ctx, 390, 22, "#1b1021", 0.92, 2.8, p * 22, 0.0029);

      // پرندگان دور
      ctx.save();
      ctx.strokeStyle = "rgba(20,10,16,0.7)";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      for (let i = 0; i < 5; i++) {
        const bx = 240 + i * 34 + p * 80 + Math.sin(i) * 20;
        const by = 178 + (i % 3) * 22 + Math.sin(t * 1.1 + i) * 3;
        const w = 7 + (i % 2) * 3;
        ctx.beginPath();
        ctx.moveTo(bx - w, by - 2);
        ctx.quadraticCurveTo(bx - w * 0.4, by - 6, bx, by);
        ctx.quadraticCurveTo(bx + w * 0.4, by - 6, bx + w, by - 2);
        ctx.stroke();
      }
      ctx.restore();

      // ردیف صندلی‌های سینما روبه‌روی طلوع
      const rows = [
        { y: 408, h: 64, w: 92, n: 7, gap: 120 },
        { y: 450, h: 72, w: 100, n: 6, gap: 146 },
        { y: 496, h: 80, w: 112, n: 5, gap: 176 },
      ];
      rows.forEach((row, ri) => {
        const total = (row.n - 1) * row.gap;
        for (let i = 0; i < row.n; i++) {
          const x = W / 2 - total / 2 + i * row.gap + (ri === 1 ? 10 : 0);
          this._seatBack(ctx, x, row.y - (p - 0.5) * 3 * (ri + 1), row.w, row.h + 30);
        }
      });

      // تیتر پایانی
      const ta = windowFade(t, 23.35, 27.42, 0.85, 0.65);
      if (ta > 0.001) {
        ctx.save();
        ctx.globalAlpha = ta;
        ctx.textAlign = "center";
        ctx.direction = "rtl";
        const tg = ctx.createLinearGradient(0, 48, 0, 128);
        tg.addColorStop(0, "#fff9ea");
        tg.addColorStop(0.5, "#ffe4a2");
        tg.addColorStop(1, "#c18c45");
        ctx.fillStyle = tg;
        ctx.font = '900 78px Vazirmatn, Tahoma, sans-serif';
        ctx.shadowColor = "rgba(255,198,110,0.55)";
        ctx.shadowBlur = 34;
        ctx.fillText("پایان", W / 2, 116);
        ctx.shadowBlur = 0;
        ctx.fillStyle = "rgba(255,243,216,0.9)";
        ctx.font = '600 20px Vazirmatn, Tahoma, sans-serif';
        ctx.fillText("سفر به ستارهٔ زرین", W / 2, 153);
        ctx.restore();
      }
    }

    /* ---------- صحنه ۵: تیتراژ پایانی ---------- */
    _credits(ctx, t) {
      const local = t - 27.8;
      const bg = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 560);
      bg.addColorStop(0, "#20160d");
      bg.addColorStop(0.5, "#0d0907");
      bg.addColorStop(1, "#040303");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      const a = smooth(27.86, 28.4, t);
      ctx.save();
      ctx.globalAlpha = a;
      // ستارهٔ نشان
      const cx = W / 2;
      const sy = 162;
      const glow = ctx.createRadialGradient(cx, sy, 4, cx, sy, 120);
      glow.addColorStop(0, "rgba(247,213,146,0.35)");
      glow.addColorStop(1, "rgba(247,213,146,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(cx - 130, sy - 130, 260, 260);

      ctx.save();
      ctx.translate(cx, sy);
      ctx.rotate(Math.sin(local * 0.8) * 0.04);
      ctx.fillStyle = "#f5dba0";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 44 : 19;
        const ang = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(ang) * r;
        const py = Math.sin(ang) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.textAlign = "center";
      ctx.direction = "rtl";
      const tg = ctx.createLinearGradient(0, 248, 0, 312);
      tg.addColorStop(0, "#fff7e3");
      tg.addColorStop(0.55, "#f4d48e");
      tg.addColorStop(1, "#bb873d");
      ctx.fillStyle = tg;
      ctx.font = '900 58px Vazirmatn, Tahoma, sans-serif';
      ctx.shadowColor = "rgba(247,211,139,0.3)";
      ctx.shadowBlur = 22;
      ctx.fillText("سینما زرین", cx, 292);
      ctx.shadowBlur = 0;

      ctx.strokeStyle = "rgba(216,178,106,0.5)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx - 170, 326);
      ctx.lineTo(cx + 170, 326);
      ctx.stroke();
      ctx.fillStyle = "rgba(242,226,198,0.9)";
      ctx.font = '600 21px Vazirmatn, Tahoma, sans-serif';
      ctx.fillText("فیلم تستی ۳۰ ثانیه‌ای", cx, 366);
      ctx.fillStyle = "rgba(207,188,158,0.82)";
      ctx.font = '400 17px Vazirmatn, Tahoma, sans-serif';
      ctx.fillText("از همراهی شما سپاسگزاریم  ·  پردهٔ طلایی", cx, 404);
      ctx.restore();
    }
  }

  window.ZarrinFilm = Film;
})();

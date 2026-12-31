/* سینما زرین — ساخت سالن، پرده، پرده‌های مخملی و درب‌های خروج */
(function () {
  "use strict";

  const K = window.ZarrinKit;
  const C = window.ZarrinCinema;

  C.prototype._buildHall = function () {
    const scene = this.scene;
    const hall = new THREE.Group();
    hall.name = "hall";
    scene.add(hall);
    this.hallGroup = hall;
    this._glowTexture = K.makeGlowTexture();

    const carpetTex = K.makeCarpetTexture(this.maxAniso);
    const curtainTex = K.makeCurtainTexture(this.maxAniso);

    const m = {
      carpetTop: new THREE.MeshStandardMaterial({ map: carpetTex, color: 0xc8b6b0, roughness: 0.94, metalness: 0.0 }),
      stepSide: new THREE.MeshStandardMaterial({ color: 0x0d090b, roughness: 0.9, metalness: 0.02 }),
      wall: new THREE.MeshStandardMaterial({ color: 0x0d0a0c, roughness: 0.92, metalness: 0.03 }),
      panel: new THREE.MeshStandardMaterial({ color: 0x171114, roughness: 0.8, metalness: 0.06 }),
      panelTrim: new THREE.MeshStandardMaterial({ color: 0x070506, roughness: 0.75, metalness: 0.1 }),
      ceiling: new THREE.MeshStandardMaterial({ color: 0x060506, roughness: 0.95 }),
      stage: new THREE.MeshStandardMaterial({ color: 0x120c0e, roughness: 0.72, metalness: 0.08 }),
      gold: new THREE.MeshStandardMaterial({ color: 0xb88b42, roughness: 0.34, metalness: 0.86, emissive: 0x2a1a06, emissiveIntensity: 0.5 }),
      goldDim: new THREE.MeshStandardMaterial({ color: 0x6b4d25, roughness: 0.48, metalness: 0.7, emissive: 0x140b03, emissiveIntensity: 0.45 }),
      curtain: new THREE.MeshStandardMaterial({ map: curtainTex, color: 0xd8bcbc, roughness: 0.9, metalness: 0.02, emissive: 0x120204, emissiveIntensity: 0.4, side: THREE.DoubleSide }),
      door: new THREE.MeshStandardMaterial({ color: 0x3c0f15, roughness: 0.44, metalness: 0.28, emissive: 0x0d0305, emissiveIntensity: 0.3 }),
      edgeGlow: new THREE.MeshBasicMaterial({ color: 0x7a5529, toneMapped: false }),
      footGlow: new THREE.MeshBasicMaterial({ color: 0xffd595, toneMapped: false }),
      sconce: new THREE.MeshBasicMaterial({ color: 0xffdfa8, toneMapped: false }),
    };

    // نورهای تزئینی سالن هنگام کم‌نور شدن پایان فیلم کم‌رنگ می‌شوند تا چراغ خروج برجسته بماند
    this.dimmableMats = [m.edgeGlow, m.footGlow, m.sconce].map((mat) => ({ mat, base: mat.color.clone() }));
    this.dimmableSprites = [];

    /* ---------- کف و ردیف‌های پله‌ای ---------- */
    const wallLen = K.FLOOR_BACK_Z - K.FRONT_Z;
    const midZ = (K.FLOOR_BACK_Z + K.FRONT_Z) / 2;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(K.HALL_HALF * 2, wallLen), m.carpetTop);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, midZ);
    hall.add(floor);

    for (let r = 1; r < K.ROWS; r++) {
      const top = r * K.ROW_RISE;
      const zFront = K.ROW_Z0 + r * K.ROW_GAP - 1.25;
      const depth = K.FLOOR_BACK_Z - zFront;
      const geo = new THREE.BoxGeometry(K.HALL_HALF * 2, top, depth);
      const mats = [m.stepSide, m.stepSide, m.carpetTop, m.stepSide, m.stepSide, m.stepSide];
      const step = new THREE.Mesh(geo, mats);
      step.position.set(0, top / 2, zFront + depth / 2);
      hall.add(step);

      // نوار طلایی لبهٔ پله
      const edge = new THREE.Mesh(new THREE.BoxGeometry(K.HALL_HALF * 2, 0.018, 0.055), m.edgeGlow);
      edge.position.set(0, top + 0.009, zFront + 0.03);
      hall.add(edge);

      // چراغ‌های کوچک کف کنار راهروها
      for (const lx of [-9.7, -0.95, 0.95, 9.7]) {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.016, 0.085), m.footGlow);
        led.position.set(lx, top + 0.018, zFront + 0.2);
        hall.add(led);
      }
    }

    /* ---------- دیوارهای کناری ---------- */
    const sideWallGeo = new THREE.PlaneGeometry(wallLen, K.ROOM_H);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(sideWallGeo, m.wall);
      wall.rotation.y = (side * -Math.PI) / 2;
      wall.position.set(side * K.HALL_HALF, K.ROOM_H / 2, midZ);
      hall.add(wall);

      // قرنیزها و نوارهای طلایی افقی
      for (const ry of [0.32, 3.25, 9.05]) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(ry === 0.32 ? 0.1 : 0.055, ry === 0.32 ? 0.28 : 0.07, wallLen - 0.25),
          ry === 0.32 ? m.panelTrim : m.goldDim
        );
        rail.position.set(side * (K.HALL_HALF - 0.075), ry, midZ);
        hall.add(rail);
      }

      // ستون‌ها، نوارهای طلایی عمودی و دیوارکوب‌ها
      const zs = [-12.5, -8.2, -3.9, 0.4, 4.7, 9.0];
      zs.forEach((pz, i) => {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.3, 10.3, 0.56), m.panel);
        pil.position.set(side * (K.HALL_HALF - 0.15), 5.55, pz);
        hall.add(pil);
        const capTop = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.1, 0.62), m.goldDim);
        capTop.position.set(side * (K.HALL_HALF - 0.17), 10.74, pz);
        hall.add(capTop);
        const capBot = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.62), m.goldDim);
        capBot.position.set(side * (K.HALL_HALF - 0.17), 0.4, pz);
        hall.add(capBot);

        // دیوارکوب گرم
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.35, 0.34), m.panelTrim);
        back.position.set(side * (K.HALL_HALF - 0.315), 5.62, pz);
        hall.add(back);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.92, 0.14), m.sconce);
        lamp.position.set(side * (K.HALL_HALF - 0.35), 5.62, pz);
        hall.add(lamp);
        const cap1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.2), m.gold);
        cap1.position.set(side * (K.HALL_HALF - 0.345), 6.1, pz);
        hall.add(cap1);
        const cap2 = cap1.clone();
        cap2.position.y = 5.14;
        hall.add(cap2);

        if (i % 1 === 0 && this._glowTexture) {
          const sm = new THREE.SpriteMaterial({
            map: this._glowTexture,
            color: 0xffc67c,
            transparent: true,
            opacity: 0.42,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          });
          const glow = new THREE.Sprite(sm);
          glow.position.set(side * (K.HALL_HALF - 0.42), 5.62, pz);
          glow.scale.set(2.8, 2.8, 1);
          hall.add(glow);
          this.dimmableSprites.push({ mat: sm, base: sm.opacity });
        }
      });
    }

    /* ---------- سقف و نورهای مخفی ---------- */
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(K.HALL_HALF * 2, wallLen), m.ceiling);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, K.ROOM_H, midZ);
    hall.add(ceiling);
    for (const bz of [-11.5, -6.5, -1.5, 3.5, 8.5]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(K.HALL_HALF * 2, 0.24, 0.42), m.panel);
      beam.position.set(0, K.ROOM_H - 0.14, bz);
      hall.add(beam);
      const cove = new THREE.Mesh(new THREE.BoxGeometry(K.HALL_HALF * 2 - 1.2, 0.035, 0.08), m.goldDim);
      cove.position.set(0, K.ROOM_H - 0.275, bz);
      hall.add(cove);
    }
    const frontCove = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.07, 0.18), m.goldDim);
    frontCove.position.set(0, 11.2, -14.2);
    hall.add(frontCove);

    /* ---------- دیوار جلویی، سکو و پردهٔ سینما ---------- */
    const frontWall = new THREE.Mesh(new THREE.PlaneGeometry(K.HALL_HALF * 2, K.ROOM_H), m.wall);
    frontWall.position.set(0, K.ROOM_H / 2, K.FRONT_Z);
    hall.add(frontWall);

    // سکوی زیر پرده
    const stageW = K.SCREEN_W + 1.1;
    const stageD = 3.1;
    const stageTop = 0.32;
    const stageZ = -14.55;
    const stage = new THREE.Mesh(new THREE.BoxGeometry(stageW, stageTop, stageD), m.stage);
    stage.position.set(0, stageTop / 2, stageZ);
    hall.add(stage);
    const stageTopPlane = new THREE.Mesh(new THREE.PlaneGeometry(stageW - 0.4, stageD - 0.36), new THREE.MeshStandardMaterial({ color: 0x1c1114, roughness: 0.86 }));
    stageTopPlane.rotation.x = -Math.PI / 2;
    stageTopPlane.position.set(0, stageTop + 0.004, stageZ);
    hall.add(stageTopPlane);
    const stageLip = new THREE.Mesh(new THREE.BoxGeometry(stageW, 0.055, 0.09), m.gold);
    stageLip.position.set(0, stageTop - 0.01, stageZ + stageD / 2 + 0.02);
    hall.add(stageLip);
    // دو پلهٔ کوتاه جلوی سکو
    for (let s = 0; s < 2; s++) {
      const sh = 0.11 * (s + 1);
      const stair = new THREE.Mesh(new THREE.BoxGeometry(3.2, sh, 0.38), m.stage);
      stair.position.set(0, sh / 2, stageZ + stageD / 2 + 0.2 + (1 - s) * 0.38);
      hall.add(stair);
    }

    // هالهٔ پشت پرده
    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(K.SCREEN_W + 4.8, K.SCREEN_H + 4.4),
      new THREE.MeshBasicMaterial({ map: K.makeScreenGlowTexture(), transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    );
    halo.position.set(0, K.SCREEN_Y, K.FRONT_Z + 0.04);
    hall.add(halo);

    // پردهٔ اصلی
    const screenMat = new THREE.MeshBasicMaterial({ map: this.screenTexture, toneMapped: false, fog: false });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(K.SCREEN_W, K.SCREEN_H), screenMat);
    screen.position.set(0, K.SCREEN_Y, K.SCREEN_Z);
    hall.add(screen);
    this.screenMesh = screen;

    const backPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(K.SCREEN_W + 0.5, K.SCREEN_H + 0.5),
      new THREE.MeshBasicMaterial({ color: 0x050405, toneMapped: false })
    );
    backPlate.position.set(0, K.SCREEN_Y, K.SCREEN_Z - 0.015);
    hall.add(backPlate);

    // قاب طلایی پرده
    const frameZ = K.SCREEN_Z + 0.03;
    const barT = 0.23;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(K.SCREEN_W + barT * 2, barT, 0.2), m.gold);
    topBar.position.set(0, K.SCREEN_Y + K.SCREEN_H / 2 + barT / 2, frameZ);
    hall.add(topBar);
    const botBar = topBar.clone();
    botBar.position.y = K.SCREEN_Y - K.SCREEN_H / 2 - barT / 2;
    hall.add(botBar);
    for (const sx of [-1, 1]) {
      const sideBar = new THREE.Mesh(new THREE.BoxGeometry(barT, K.SCREEN_H + barT * 2, 0.2), m.gold);
      sideBar.position.set(sx * (K.SCREEN_W / 2 + barT / 2), K.SCREEN_Y, frameZ);
      hall.add(sideBar);
    }
    // خط نورانی نازک دور قاب
    const innerT = 0.035;
    const innerMat = new THREE.MeshBasicMaterial({ color: 0xffe0a2, toneMapped: false });
    this.dimmableMats.push({ mat: innerMat, base: innerMat.color.clone() });
    for (const sy of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(K.SCREEN_W + 0.06, innerT, innerT), innerMat);
      line.position.set(0, K.SCREEN_Y + sy * (K.SCREEN_H / 2 + 0.02), K.SCREEN_Z + 0.03);
      hall.add(line);
    }
    for (const sx of [-1, 1]) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(innerT, K.SCREEN_H + 0.06, innerT), innerMat);
      line.position.set(sx * (K.SCREEN_W / 2 + 0.02), K.SCREEN_Y, K.SCREEN_Z + 0.03);
      hall.add(line);
    }

    // پرده‌های مخملی کنار
    const curtainW = 1.38;
    const curtainH = 8.25;
    for (const sx of [-1, 1]) {
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(curtainW, curtainH, 1, 1), m.curtain);
      curtain.position.set(sx * (K.SCREEN_W / 2 + 0.36 + curtainW / 2), 2.33 + curtainH / 2, -15.76);
      hall.add(curtain);
    }
    // سرپردهٔ مخملی بالای قاب
    const pelmet = new THREE.Mesh(new THREE.BoxGeometry(K.SCREEN_W + 2.9, 0.34, 0.28), new THREE.MeshStandardMaterial({ color: 0x360912, roughness: 0.82, metalness: 0.04, emissive: 0x150306, emissiveIntensity: 0.5 }));
    pelmet.position.set(0, 10.32, -15.68);
    hall.add(pelmet);
    const pelmetTrim = new THREE.Mesh(new THREE.BoxGeometry(K.SCREEN_W + 2.9, 0.035, 0.3), m.goldDim);
    pelmetTrim.position.set(0, 10.14, -15.66);
    hall.add(pelmetTrim);

    /* ---------- درب خروج (تنها یک درب، در سمت راست سالن) ---------- */
    this.doorRigs = {};
    this.lampRigs = {};
    // نشانگر سه‌بعدی تابلوی زرد خروج برای تست/بازرسی
    this.exitSign = null;
    // نور چراغ راهنمای خروج؛ رنگ سبزِ زمردیِ متمایز از نور طلایی سالن، فقط وقتی چراغ روشن است شدت می‌گیرد
    this.exitLampLight = new THREE.PointLight(0x2effc1, 0, 20, 2);
    this.exitLampLight.position.set(0, 5.5, K.FRONT_Z + 1.7);
    hall.add(this.exitLampLight);
    this._buildExitDoor(hall, K.EXIT_DOOR.side, m);
  };

  C.prototype._buildExitDoor = function (hall, side, m) {
    const center = side * K.EXIT_X;
    const DW = K.EXIT_W;
    const DH = K.EXIT_H;
    const faceZ = K.FRONT_Z + 0.12;

    // نور بیرون
    const exterior = new THREE.Mesh(
      new THREE.PlaneGeometry(DW - 0.02, DH - 0.02),
      new THREE.MeshBasicMaterial({ map: K.makeExteriorTexture(), toneMapped: false, fog: false })
    );
    exterior.position.set(center, DH / 2, K.FRONT_Z + 0.014);
    hall.add(exterior);

    // چارچوب طلایی
    const frameOff = DW / 2 + 0.085;
    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.17, DH + 0.2, 0.17), m.gold);
      post.position.set(center + sx * frameOff, (DH + 0.2) / 2, faceZ);
      hall.add(post);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(DW + 0.34, 0.17, 0.18), m.gold);
    lintel.position.set(center, DH + 0.085, faceZ);
    hall.add(lintel);

    // لنگه‌های در
    const leafW = DW / 2 - 0.012;
    const leafH = DH - 0.035;
    const leafZ = faceZ - 0.01;
    const mkLeaf = (pivotX, dir) => {
      const pivot = new THREE.Group();
      pivot.position.set(pivotX, leafH / 2 + 0.015, leafZ);
      const geo = new THREE.BoxGeometry(leafW, leafH, 0.075);
      geo.translate((dir * leafW) / 2, 0, 0);
      const leaf = new THREE.Mesh(geo, m.door);
      pivot.add(leaf);
      // قاب تزئینی روی لنگه
      const inset = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.2, leafH - 0.5, 0.012), new THREE.MeshStandardMaterial({ color: 0x330b11, roughness: 0.55, metalness: 0.2 }));
      inset.position.set(dir * leafW * 0.5, 0.16, 0.041);
      pivot.add(inset);
      const insetTrim = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.16, leafH - 0.46, 0.008), m.goldDim);
      insetTrim.position.set(dir * leafW * 0.5, 0.16, 0.036);
      pivot.add(insetTrim);
      const insetInner = new THREE.Mesh(new THREE.BoxGeometry(leafW - 0.24, leafH - 0.54, 0.014), new THREE.MeshStandardMaterial({ color: 0x2a090e, roughness: 0.6, metalness: 0.14 }));
      insetInner.position.set(dir * leafW * 0.5, 0.16, 0.044);
      pivot.add(insetInner);
      // دستگیرهٔ طلایی
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.62, 0.055), m.gold);
      bar.position.set(dir * (leafW - 0.16), -0.06, 0.075);
      pivot.add(bar);
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.22, 0.045), m.gold);
      bar2.position.set(dir * (leafW - 0.16), -0.06, 0.05);
      pivot.add(bar2);
      hall.add(pivot);
      return pivot;
    };
    const pivotL = mkLeaf(center - DW / 2, 1);
    const pivotR = mkLeaf(center + DW / 2, -1);

    // تابلوی خروج: زرد با نوشته‌ها و فلش مشکی رو به پایین (به سمت همین درب)، بزرگ‌تر از قبل
    const signW = 2.04;
    const signH = 0.66;
    const signY = DH + 0.8;
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(signW, signH),
      new THREE.MeshBasicMaterial({ map: K.makeExitSignTexture(), toneMapped: false, fog: false })
    );
    sign.name = "exitSign";
    sign.position.set(center, signY, faceZ + 0.085);
    hall.add(sign);
    const signBox = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.1, signH + 0.1, 0.1), m.panelTrim);
    signBox.position.set(center, signY, faceZ + 0.01);
    hall.add(signBox);
    this.exitSign = sign;

    // هالهٔ گرم زرد پشت تابلو (نور خود تابلو)؛ پشت صفحهٔ تابلو است تا روی نوشته‌های مشکی نیفتد
    if (this._glowTexture) {
      const sm = new THREE.SpriteMaterial({ map: this._glowTexture, color: 0xffc832, transparent: true, opacity: 0.24, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const glow = new THREE.Sprite(sm);
      glow.position.set(center, signY, faceZ + 0.07);
      glow.scale.set(4.0, 2.3, 1);
      hall.add(glow);
    }

    // نورهای بازشدن در
    const lightA = new THREE.PointLight(0xffe0ac, 0, 9, 2);
    lightA.position.set(center, 2.3, K.FRONT_Z + 1.2);
    lightA.userData.base = 2.8;
    hall.add(lightA);
    const lightB = new THREE.PointLight(0x9df2c8, 0, 8, 2);
    lightB.position.set(center, 2.4, K.FRONT_Z + 0.7);
    lightB.userData.base = 1.3;
    hall.add(lightB);

    this.doorRigs[String(side)] = { pivotL, pivotR, lights: [lightA, lightB], open: 0 };

    // چراغ راهنمای بالای درب خروج (در حالت عادی خاموش است و پس از پایان فیلم به رنگ زمردی پرنور روشن می‌شود)
    this._buildExitLamp(hall, center, side);
  };

  C.prototype._buildExitLamp = function (hall, center, side) {
    const lamp = new THREE.Group();
    lamp.name = "exitLamp";
    hall.add(lamp);

    const wallZ = K.FRONT_Z;
    const armY = 6.36;
    const armZ = wallZ + 0.66;

    // براکت و بازوی دیواری
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.3, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x6b4d25, roughness: 0.48, metalness: 0.7, emissive: 0x140b03, emissiveIntensity: 0.45 })
    );
    plate.position.set(center, armY, wallZ + 0.055);
    lamp.add(plate);
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.08, 0.66),
      new THREE.MeshStandardMaterial({ color: 0xb88b42, roughness: 0.34, metalness: 0.86, emissive: 0x2a1a06, emissiveIntensity: 0.5 })
    );
    arm.position.set(center, armY, wallZ + 0.4);
    lamp.add(arm);
    const drop = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.3, 0.075),
      new THREE.MeshStandardMaterial({ color: 0xb88b42, roughness: 0.34, metalness: 0.86, emissive: 0x2a1a06, emissiveIntensity: 0.5 })
    );
    drop.position.set(center, armY - 0.15, armZ);
    lamp.add(drop);

    // کلاهک مخروطی چراغ؛ هنگام روشن شدن، لبهٔ آن سبز نورانی می‌شود
    const shadeMat = new THREE.MeshStandardMaterial({ color: 0xb88b42, roughness: 0.32, metalness: 0.85, emissive: 0x2a1a06, emissiveIntensity: 0.5, side: THREE.DoubleSide });
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.26, 24, 1, true), shadeMat);
    shade.position.set(center, 6.06, armZ);
    lamp.add(shade);
    const shadeRingMat = new THREE.MeshStandardMaterial({ color: 0xd8ad63, roughness: 0.3, metalness: 0.86, emissive: 0x33200a, emissiveIntensity: 0.55 });
    const shadeRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.028, 8, 28), shadeRingMat);
    shadeRing.rotation.x = Math.PI / 2;
    shadeRing.position.set(center, 5.93, armZ);
    lamp.add(shadeRing);

    // حباب چراغ
    const bulbY = 5.86;
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x102b24, toneMapped: false, fog: false });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), bulbMat);
    bulb.position.set(center, bulbY, armZ);
    lamp.add(bulb);

    // جلوه‌های نورانی سبززمردی؛ تا وقتی چراغ خاموش است دیده نمی‌شوند
    const fx = new THREE.Group();
    fx.visible = false;
    lamp.add(fx);

    // هالهٔ پهنه‌گستر برای دیدن سریع جهت درب حتی از گوشهٔ چشم
    const auraMat = new THREE.SpriteMaterial({
      map: this._glowTexture, color: 0x1effb5, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const aura = new THREE.Sprite(auraMat);
    aura.position.set(center, bulbY, armZ + 0.1);
    aura.scale.set(7.2, 7.2, 1);
    fx.add(aura);

    const haloMat = new THREE.SpriteMaterial({
      map: this._glowTexture, color: 0x45ffd0, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(center, bulbY, armZ + 0.14);
    halo.scale.set(4.4, 4.4, 1);
    fx.add(halo);

    // روشنایی سبز روی لنگه‌های درب و چارچوب
    const washMat = new THREE.SpriteMaterial({
      map: this._glowTexture, color: 0x1ef0ae, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const wash = new THREE.Sprite(washMat);
    wash.position.set(center, 2.55, K.FRONT_Z + 0.5);
    wash.scale.set(5.4, 7.0, 1);
    fx.add(wash);

    // حلقهٔ نور که هر چند لحظه یک بار از دور چراغ باز می‌شود
    const pingMat = new THREE.SpriteMaterial({
      map: this._glowTexture, color: 0xa8ffe8, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    });
    const ping = new THREE.Sprite(pingMat);
    ping.position.set(center, bulbY, armZ + 0.18);
    ping.scale.set(1.8, 1.8, 1);
    fx.add(ping);

    this.lampRigs[String(side)] = {
      side, x: center, bulbY, bulbZ: armZ, level: 0, pingT: 0, phase: 0,
      bulbMat, shadeMat, shadeRingMat, aura, auraMat, halo, haloMat, wash, washMat, ping, pingMat, fx,
    };
  };

  C.prototype._updateExitLamp = function (motionDt, elapsed) {
    if (!this.lampRigs) return;
    let bestSide = null;
    let bestLevel = 0;
    const dimR = 0.06, dimG = 0.17, dimB = 0.14;
    for (const key of Object.keys(this.lampRigs)) {
      const rig = this.lampRigs[key];
      if (!rig) continue;
      const want = this.exitLampSide === rig.side ? 1 : 0;
      rig.level += (want - rig.level) * Math.min(1, motionDt * (want ? 3.4 : 6.5));
      if (want && rig.level > 0.997) rig.level = 1;
      else if (!want && rig.level < 0.004) rig.level = 0;
      const level = rig.level;
      rig.pingT = (rig.pingT + Math.min(0.05, motionDt)) % 1.65;

      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 5.2 + rig.phase); // ۰ تا ۱
      const bright = 0.9 + 0.1 * pulse;
      rig.bulbMat.color.setRGB(
        dimR + (0.55 * bright - dimR) * level,
        dimG + (1.0 * bright - dimG) * level,
        dimB + (0.86 * bright - dimB) * level
      );
      rig.shadeMat.emissive.setRGB(0.16 + 0.05 * level, 0.10 + 0.85 * level, 0.02 + 0.62 * level);
      rig.shadeRingMat.emissive.setRGB(0.20 + 0.05 * level, 0.12 + 0.9 * level, 0.04 + 0.68 * level);
      rig.shadeMat.emissiveIntensity = 0.45 + 0.95 * level;
      rig.shadeRingMat.emissiveIntensity = 0.5 + 1.05 * level;
      rig.fx.visible = level > 0.002;
      if (rig.fx.visible) {
        rig.auraMat.opacity = level * (0.34 + 0.1 * pulse);
        const as = 6.8 + 0.8 * pulse + 0.8 * level;
        rig.aura.scale.set(as, as, 1);
        rig.haloMat.opacity = level * (0.78 + 0.2 * pulse);
        const hs = 4.0 + 0.7 * pulse + 0.6 * level;
        rig.halo.scale.set(hs, hs, 1);
        rig.washMat.opacity = level * (0.34 + 0.14 * pulse);
        const u = rig.pingT / 1.65;
        rig.pingMat.opacity = level * (1 - u) * (1 - u) * 0.9;
        const ps = 1.8 + u * 6.2;
        rig.ping.scale.set(ps, ps, 1);
      }
      if (level > bestLevel) { bestLevel = level; bestSide = rig.side; }
    }
    if (this.exitLampLight) {
      if (bestSide != null && bestLevel > 0.002) {
        const rig = this.lampRigs[String(bestSide)];
        this.exitLampLight.position.set(rig.x, 5.45, K.FRONT_Z + 1.7);
        this.exitLampLight.intensity = bestLevel * (5.4 + 1.2 * Math.sin(elapsed * 5.2 + rig.phase));
      } else {
        this.exitLampLight.intensity = 0;
      }
    }
  };

  C.prototype._animateDoors = function (dt) {
    if (!this.doorRigs) return;
    for (const side of Object.keys(this.doorRigs)) {
      const rig = this.doorRigs[side];
      if (!rig) continue;
      const target = this.doorTargets[side] || 0;
      const diff = target - rig.open;
      if (Math.abs(diff) > 0.0005) {
        rig.open += diff * Math.min(1, dt * 5.2);
      } else {
        rig.open = target;
      }
      const a = rig.open;
      rig.pivotL.rotation.y = a * 1.36;
      rig.pivotR.rotation.y = -a * 1.36;
      for (const light of rig.lights) {
        light.intensity = light.userData.base * a;
      }
    }
  };
})();

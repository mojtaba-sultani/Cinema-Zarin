/* سینما زرین — صندلی‌ها، برچسب شماره‌ها، تماشاگران شبیه‌سازی‌شده و ذرات نور */
(function () {
  "use strict";

  const K = window.ZarrinKit;
  const C = window.ZarrinCinema;

  C.prototype._buildSeats = function () {
    const hall = this.hallGroup;
    this.seatById = {};
    this.seats = [];
    this.proxies = [];

    const backShape = K.roundedRectShape(0.9, 0.84, 0.16);
    const backGeo = new THREE.ExtrudeGeometry(backShape, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.035, bevelSegments: 3, curveSegments: 6 });
    backGeo.computeBoundingBox();
    const backMaxZ = backGeo.boundingBox.max.z;

    const cushionShape = K.roundedRectShape(0.88, 0.64, 0.14);
    const cushionGeo = new THREE.ExtrudeGeometry(cushionShape, { depth: 0.11, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3, curveSegments: 6 });

    const armGeo = new THREE.BoxGeometry(0.125, 0.4, 0.68);
    const capGeo = new THREE.BoxGeometry(0.13, 0.055, 0.7);
    const pedGeo = new THREE.BoxGeometry(0.5, 0.42, 0.46);
    const armMat = new THREE.MeshStandardMaterial({ color: 0x1e1416, roughness: 0.5, metalness: 0.22, emissive: 0x090304, emissiveIntensity: 0.4 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xa9813f, roughness: 0.38, metalness: 0.72, emissive: 0x1d1103, emissiveIntensity: 0.45 });
    const pedMat = new THREE.MeshStandardMaterial({ color: 0x120d0e, roughness: 0.7, metalness: 0.15 });

    const total = K.ROWS * K.COLS;
    const armMesh = new THREE.InstancedMesh(armGeo, armMat, total * 2);
    const capMesh = new THREE.InstancedMesh(capGeo, capMat, total * 2);
    const pedMesh = new THREE.InstancedMesh(pedGeo, pedMat, total);
    [armMesh, capMesh, pedMesh].forEach((im) => {
      im.frustumCulled = false;
      hall.add(im);
    });

    const labelGeo = new THREE.PlaneGeometry(0.59, 0.369);
    const proxyGeo = new THREE.BoxGeometry(0.98, 1.72, 1.02);
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    const dummy = new THREE.Object3D();

    for (let id = 1; id <= total; id++) {
      const def = K.seatDef(id);
      const group = new THREE.Group();
      group.position.set(def.x, def.floorY, def.z);

      const upholstery = new THREE.MeshStandardMaterial({
        color: 0x7e0d1c,
        roughness: 0.54,
        metalness: 0.05,
        emissive: 0x1e0206,
        emissiveIntensity: 0.5,
      });

      // پشتی صندلی (کمی به عقب متمایل)
      const backPivot = new THREE.Group();
      backPivot.position.set(0, 0.87, 0.22);
      backPivot.rotation.x = 0.095;
      const backMesh = new THREE.Mesh(backGeo, upholstery);
      backPivot.add(backMesh);

      // برچسب شماره روی پشت صندلی
      const labelCanvas = K.canvasOf(256, 160);
      K.drawSeatLabel(labelCanvas, "free", def.number);
      const labelTexture = new THREE.CanvasTexture(labelCanvas);
      labelTexture.encoding = THREE.sRGBEncoding;
      labelTexture.minFilter = THREE.LinearFilter;
      labelTexture.magFilter = THREE.LinearFilter;
      labelTexture.generateMipmaps = false;
      labelTexture.anisotropy = this.maxAniso || 1;
      const labelMaterial = new THREE.MeshBasicMaterial({ map: labelTexture, transparent: true, alphaTest: 0.04, depthWrite: false, toneMapped: false });
      const labelMesh = new THREE.Mesh(labelGeo, labelMaterial);
      labelMesh.position.set(0, 0.035, backMaxZ + 0.007);
      labelMesh.renderOrder = 4;
      backPivot.add(labelMesh);
      group.add(backPivot);

      // نشیمن
      const cushion = new THREE.Mesh(cushionGeo, upholstery);
      cushion.rotation.x = -Math.PI / 2;
      cushion.position.set(0, 0.5, -0.09);
      group.add(cushion);

      hall.add(group);

      const seat = {
        def,
        group,
        upholstery,
        backPivot,
        labelCanvas,
        labelTexture,
        labelMaterial,
        labelMesh,
        state: "free",
      };
      this.seats.push(seat);
      this.seatById[id] = seat;

      // دسته‌ها، روکش طلایی و پایه (Instanced)
      const idx2 = (id - 1) * 2;
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      for (let s = 0; s < 2; s++) {
        const sx = s === 0 ? -0.5 : 0.5;
        dummy.position.set(def.x + sx, def.floorY + 0.71, def.z - 0.08);
        dummy.updateMatrix();
        armMesh.setMatrixAt(idx2 + s, dummy.matrix);
        dummy.position.set(def.x + sx, def.floorY + 0.937, def.z - 0.08);
        dummy.updateMatrix();
        capMesh.setMatrixAt(idx2 + s, dummy.matrix);
      }
      dummy.position.set(def.x, def.floorY + 0.21, def.z + 0.06);
      dummy.updateMatrix();
      pedMesh.setMatrixAt(id - 1, dummy.matrix);

      // حجم نامرئی برای کلیک
      const proxy = new THREE.Mesh(proxyGeo, proxyMat);
      proxy.position.set(def.x, def.floorY + 0.86, def.z + 0.04);
      proxy.userData.seatId = id;
      proxy.updateMatrixWorld(true);
      this.scene.add(proxy);
      this.proxies.push(proxy);
    }

    armMesh.instanceMatrix.needsUpdate = true;
    capMesh.instanceMatrix.needsUpdate = true;
    pedMesh.instanceMatrix.needsUpdate = true;
  };

  C.prototype._applySeatAppearance = function (id) {
    const seat = this.seatById && this.seatById[id];
    if (!seat) return;
    const mat = seat.upholstery;
    const state = seat.state;
    if (state === "reserved") {
      mat.color.setHex(0x332c2d);
      mat.emissive.setHex(0x060404);
      mat.emissiveIntensity = 0.28;
      mat.roughness = 0.74;
    } else if (state === "selected") {
      mat.color.setHex(0xc4923f);
      mat.emissive.setHex(0x452a07);
      mat.emissiveIntensity = 0.62;
      mat.roughness = 0.44;
    } else if (this.hoveredSeatId === id) {
      mat.color.setHex(0xb2172c);
      mat.emissive.setHex(0x4a0812);
      mat.emissiveIntensity = 0.75;
      mat.roughness = 0.44;
    } else {
      mat.color.setHex(0x7e0d1c);
      mat.emissive.setHex(0x1e0206);
      mat.emissiveIntensity = 0.5;
      mat.roughness = 0.54;
    }
  };

  C.prototype._buildAudience = function () {
    const rand = K.rng(44117);
    const total = 5 * K.COLS; // ردیف‌های جلوتر از آخرین ردیف
    const headGeo = new THREE.SphereGeometry(0.155, 16, 12);
    headGeo.scale(1, 1.16, 1.04);
    const bodyGeo = new THREE.SphereGeometry(0.23, 16, 10);
    bodyGeo.scale(1.5, 0.72, 0.68);
    const bunGeo = new THREE.SphereGeometry(0.072, 10, 8);
    bunGeo.scale(1, 1.12, 1);

    const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.56, metalness: 0.02 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.01 });
    const bunMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6, metalness: 0.02 });
    const heads = new THREE.InstancedMesh(headGeo, headMat, total);
    const bodies = new THREE.InstancedMesh(bodyGeo, bodyMat, total);
    const buns = new THREE.InstancedMesh(bunGeo, bunMat, total);
    heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    bodies.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    buns.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    [heads, bodies, buns].forEach((m) => {
      m.frustumCulled = false;
      m.count = 0;
      this.scene.add(m);
    });

    const hairColors = [0x1a120f, 0x231713, 0x2d1d15, 0x130e0c, 0x35241b, 0x1b1210, 0x2b1913, 0x241914];
    const bodyColors = [0x1f1620, 0x151b24, 0x221814, 0x1f1618, 0x13161a, 0x281d17, 0x1a151d, 0x201c15, 0x1b2220];
    const people = [];
    const col = new THREE.Color();

    for (let i = 0; i < total; i++) {
      const row = Math.floor(i / K.COLS);
      const c = i % K.COLS;
      const def = K.seatDef(row * K.COLS + c + 1);
      const s = 0.9 + rand() * 0.17;
      const ox = (rand() - 0.5) * 0.07;
      const oy = (rand() - 0.5) * 0.035;
      const p = {
        row,
        x: def.x + ox,
        z: def.z + 0.07,
        floorY: def.floorY,
        scale: s,
        yaw: (rand() - 0.5) * 0.13,
        phase: rand() * K.TAU,
        speed: 0.24 + rand() * 0.32,
        bob: rand() * K.TAU,
        headOffX: (rand() - 0.5) * 0.035,
        headOffZ: (rand() - 0.5) * 0.03,
        hasBun: rand() < 0.3,
        bunDir: rand() < 0.5 ? -1 : 1,
        bodyBase: new THREE.Vector3(def.x + ox, def.floorY + 0.96 * s + oy, def.z + 0.075),
        headBase: new THREE.Vector3(def.x + ox + (rand() - 0.5) * 0.035, def.floorY + 1.33 * s + oy, def.z + 0.085),
      };
      people.push(p);

      col.setHex(hairColors[Math.floor(rand() * hairColors.length)]);
      heads.setColorAt(i, col);
      buns.setColorAt(i, col);
      col.setHex(bodyColors[Math.floor(rand() * bodyColors.length)]);
      bodies.setColorAt(i, col);
    }
    if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    if (bodies.instanceColor) bodies.instanceColor.needsUpdate = true;
    if (buns.instanceColor) buns.instanceColor.needsUpdate = true;

    this.audience = { heads, bodies, buns, people, count: 0 };
    this._audienceM = new THREE.Matrix4();
    this._audienceQ = new THREE.Quaternion();
    this._audienceQ2 = new THREE.Quaternion();
    this._audienceE = new THREE.Euler();
    this._audienceP = new THREE.Vector3();
    this._audienceS = new THREE.Vector3();
  };

  C.prototype._setAudienceCount = function (n) {
    const count = K.clamp(Math.round(n), 0, 60);
    this.audienceCount = count;
    if (!this.audience) return;
    this.audience.count = count;
    this.audience.heads.count = count;
    this.audience.bodies.count = count;
    this.audience.buns.count = count;
    if (count > 0) this._updateAudience(0, 0);
  };

  C.prototype._updateAudience = function (dt, elapsed) {
    const aud = this.audience;
    if (!aud || aud.count <= 0) return;
    const m = this._audienceM;
    const q = this._audienceQ;
    const q2 = this._audienceQ2;
    const e = this._audienceE;
    const pos = this._audienceP;
    const sc = this._audienceS;

    for (let i = 0; i < aud.count; i++) {
      const p = aud.people[i];
      const sway = Math.sin(elapsed * p.speed + p.phase);
      const sway2 = Math.sin(elapsed * p.speed * 0.72 + p.phase * 1.7);
      const yaw = p.yaw + sway * 0.05;
      const tiltX = Math.sin(elapsed * p.speed * 0.8 + p.phase * 1.3) * 0.022;
      const tiltZ = sway2 * 0.04;

      e.set(tiltX, yaw, tiltZ, "YXZ");
      q.setFromEuler(e);
      pos.set(p.headBase.x, p.headBase.y + sway2 * 0.005, p.headBase.z);
      sc.set(p.scale, p.scale, p.scale);
      m.compose(pos, q, sc);
      aud.heads.setMatrixAt(i, m);

      e.set(sway * 0.012, p.yaw * 0.6, sway2 * 0.01, "YXZ");
      q2.setFromEuler(e);
      pos.set(p.bodyBase.x, p.bodyBase.y + sway * 0.006, p.bodyBase.z);
      m.compose(pos, q2, sc);
      aud.bodies.setMatrixAt(i, m);

      if (p.hasBun) {
        const bx = p.bunDir * 0.045 * p.scale;
        const bz = 0.055 * p.scale;
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);
        pos.set(p.headBase.x + bx * cy + bz * sy, p.headBase.y + 0.16 * p.scale, p.headBase.z - bx * sy + bz * cy);
        m.compose(pos, q, sc);
      } else {
        pos.set(0, -50, 0);
        sc.set(0.0001, 0.0001, 0.0001);
        q.identity();
        m.compose(pos, q, sc);
        sc.set(p.scale, p.scale, p.scale);
      }
      aud.buns.setMatrixAt(i, m);
    }
    aud.heads.instanceMatrix.needsUpdate = true;
    aud.bodies.instanceMatrix.needsUpdate = true;
    aud.buns.instanceMatrix.needsUpdate = true;
  };

  C.prototype._buildDust = function () {
    const count = 130;
    const rand = K.rng(9127);
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const x = (rand() - 0.5) * 16.5;
      const y = 1.8 + rand() * 8.6;
      const z = -15.2 + rand() * 12.2;
      base[i * 3] = x;
      base[i * 3 + 1] = y;
      base[i * 3 + 2] = z;
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      phase[i] = rand() * K.TAU;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffd49a,
      size: 0.055,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.dust = { points, base, phase, count, positions, attr: geo.attributes.position };
  };

  C.prototype._updateDust = function (elapsed) {
    const d = this.dust;
    if (!d) return;
    const arr = d.positions;
    for (let i = 0; i < d.count; i++) {
      const ph = d.phase[i];
      arr[i * 3] = d.base[i * 3] + Math.sin(elapsed * 0.14 + ph) * 0.55;
      arr[i * 3 + 1] = d.base[i * 3 + 1] + Math.sin(elapsed * 0.11 + ph * 1.7) * 0.4;
      arr[i * 3 + 2] = d.base[i * 3 + 2] + Math.cos(elapsed * 0.1 + ph * 1.3) * 0.45;
    }
    d.attr.needsUpdate = true;
  };
})();

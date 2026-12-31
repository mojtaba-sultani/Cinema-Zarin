/* سینما زرین — هستهٔ صحنهٔ سه‌بعدی، دوربین و گذارها */
(function () {
  "use strict";

  const K = window.ZarrinKit;

  class Cinema {
    constructor(canvas, filmCanvas, options) {
      this.canvas = canvas;
      this.options = options || {};
      this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      this.poseMode = "overview";
      this.currentSeatId = null;
      this.hoveredSeatId = null;
      this.tween = null;
      this.exit = null;
      this.audienceCount = 0;
      this.doorTargets = { "1": 0 }; // تنها درب خروج سالن (سمت راست)
      this.overviewSide = 0;   // ۰: نمای متقارن، ۱: نمای پایان فیلم متمایل به درب خروج
      this.exitLampSide = null; // دربی که چراغ بالای آن روشن است
      this.exitFocusSide = null; // دربی که راهنمای «درب خروج» روی آن قرار می‌گیرد
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this._raycaster = new THREE.Raycaster();
      this._ndc = new THREE.Vector2();
      this._projVec = new THREE.Vector3();
      this._exitDir = new THREE.Vector3();
      this._exitFwd = new THREE.Vector3();
      this._tmpCam = new THREE.PerspectiveCamera();
      this.onArrive = null;
      this.onExitArrive = null;

      this._initRenderer(filmCanvas);
      this._initScene();
      this._buildHall();
      this._buildSeats();
      this._buildAudience();
      this._buildDust();
      this.resize();
      this.setOverviewInstant();
    }

    _initRenderer(filmCanvas) {
      const renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setSize(this.width, this.height, false);
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.98;
      renderer.physicallyCorrectLights = false;
      this.renderer = renderer;
      this.maxAniso = renderer.capabilities.getMaxAnisotropy();

      const screenTexture = new THREE.CanvasTexture(filmCanvas);
      screenTexture.encoding = THREE.sRGBEncoding;
      screenTexture.minFilter = THREE.LinearFilter;
      screenTexture.magFilter = THREE.LinearFilter;
      screenTexture.generateMipmaps = false;
      this.screenTexture = screenTexture;
    }

    _initScene() {
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x040304);
      scene.fog = new THREE.FogExp2(0x050405, 0.0075);
      const camera = new THREE.PerspectiveCamera(50, this.width / this.height, 0.1, 150);
      scene.add(camera);
      this.scene = scene;
      this.camera = camera;

      const lights = new THREE.Group();
      lights.name = "lights";
      const ambient = new THREE.AmbientLight(0x3a2a1e, 0.58);
      const hemi = new THREE.HemisphereLight(0x2d2118, 0x060303, 0.52);
      lights.add(ambient);
      lights.add(hemi);

      const backKey = new THREE.DirectionalLight(0xffcf98, 0.32);
      backKey.position.set(2, 12, 8);
      lights.add(backKey);

      const screenWarm = new THREE.PointLight(0xffcb8c, 1.75, 38, 2);
      screenWarm.position.set(0, 6.5, -11.2);
      lights.add(screenWarm);
      this.screenLight = screenWarm;

      const screenCool = new THREE.PointLight(0x7d90ff, 0.42, 24, 2);
      screenCool.position.set(0, 6.2, -13.2);
      lights.add(screenCool);

      const house1 = new THREE.PointLight(0xffbd72, 0.72, 24, 2);
      house1.position.set(0, 9.2, 0.2);
      lights.add(house1);
      const house2 = new THREE.PointLight(0xffbd72, 0.52, 22, 2);
      house2.position.set(0, 9.2, 8.0);
      lights.add(house2);
      scene.add(lights);

      // شدت‌های پایه برای کم‌نور کردن سالن پس از پایان فیلم و برجسته‌تر نشان دادن چراغ خروج
      this.baseLights = [
        { light: ambient, base: 0.58, dim: 0.26 },
        { light: hemi, base: 0.52, dim: 0.28 },
        { light: backKey, base: 0.32, dim: 0.22 },
        { light: screenWarm, base: 1.75, dim: 0.42 },
        { light: screenCool, base: 0.42, dim: 0.16 },
        { light: house1, base: 0.72, dim: 0.18 },
        { light: house2, base: 0.52, dim: 0.14 },
      ];
      this.hallDim = false;
      this.hallDimLevel = 0;
    }

    _pose(pos, target, fov) {
      const c = this._tmpCam;
      c.position.copy(pos);
      c.up.set(0, 1, 0);
      c.lookAt(target);
      return { pos: pos.clone(), quat: c.quaternion.clone(), fov };
    }

    _applyPose(pose) {
      this.camera.position.copy(pose.pos);
      this.camera.quaternion.copy(pose.quat);
      this.camera.fov = pose.fov;
      this.camera.updateProjectionMatrix();
    }

    _overviewPose() {
      const info = K.computeOverviewPose(this.camera.aspect, this.overviewSide);
      return this._pose(info.pos, info.target, info.fov);
    }

    _povPose(def) {
      const info = K.computePovPose(def, this.camera.aspect);
      return this._pose(info.pos, info.target, info.fov);
    }

    setOverviewInstant() {
      this.tween = null;
      this.exit = null;
      this.poseMode = "overview";
      this.overviewSide = 0;
      this.currentSeatId = null;
      this._setAudienceCount(0);
      this.doorTargets = { "1": 0 };
      this._applyPose(this._overviewPose());
    }

    introSweep(duration = 2.2) {
      if (this.reduced) {
        this.setOverviewInstant();
        return;
      }
      const target = this._overviewPose();
      const info = K.computeOverviewPose(this.camera.aspect);
      const startPos = new THREE.Vector3(0, info.pos.y + 2.0, info.pos.z + 4.2);
      const start = this._pose(startPos, target.pos.clone().add(new THREE.Vector3(0, -0.25, 0)), info.fov + 5);
      this.poseMode = "overview";
      this._applyPose(start);
      this.tween = { from: start, to: target, elapsed: 0, duration, kind: "intro" };
    }

    goToSeat(id, duration = 1.45) {
      const def = K.seatDef(id);
      const pose = this._povPose(def);
      this.currentSeatId = id;
      this.poseMode = "pov";
      this.overviewSide = 0;
      this._setAudienceCount(def.rowIndex * K.COLS);
      this.exit = null;
      this._startTween(pose, this.reduced ? 0.18 : duration, "pov");
    }

    goOverview(duration = 1.25, side = 0) {
      this.overviewSide = side ? (side >= 0 ? 1 : -1) : 0;
      const pose = this._overviewPose();
      this.currentSeatId = null;
      this.poseMode = "overview";
      this._setAudienceCount(0);
      this.exit = null;
      this._startTween(pose, this.reduced ? 0.15 : duration, "overview");
    }

    _startTween(to, duration, kind) {
      const from = {
        pos: this.camera.position.clone(),
        quat: this.camera.quaternion.clone(),
        fov: this.camera.fov,
      };
      if (duration <= 0.02) {
        this._applyPose(to);
        this.tween = null;
        if (this.onArrive) this.onArrive(kind);
        return;
      }
      this.tween = { from, to, elapsed: 0, duration, kind };
    }

    resize() {
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.width = w;
      this.height = h;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / Math.max(1, h);
      this.camera.updateProjectionMatrix();
      if (!this.tween && !this.exit) {
        if (this.poseMode === "overview") {
          this._applyPose(this._overviewPose());
        } else if (this.poseMode === "pov" && this.currentSeatId != null) {
          this._applyPose(this._povPose(K.seatDef(this.currentSeatId)));
        }
      }
    }

    raycastSeat(clientX, clientY) {
      if (this.poseMode !== "overview" || !this.proxies) return null;
      const rect = this.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      this._ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      this._ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      this._raycaster.setFromCamera(this._ndc, this.camera);
      const hits = this._raycaster.intersectObjects(this.proxies, false);
      for (const hit of hits) {
        const id = hit.object.userData.seatId;
        if (id != null) return id;
      }
      return null;
    }

    setHoveredSeat(id) {
      if (this.hoveredSeatId === id) return;
      const prev = this.hoveredSeatId;
      this.hoveredSeatId = id;
      if (prev != null) this._applySeatAppearance(prev);
      if (id != null) this._applySeatAppearance(id);
    }

    setSeatState(id, state) {
      const seat = this.seatById && this.seatById[id];
      if (!seat || seat.state === state) return;
      seat.state = state;
      this._applySeatAppearance(id);
      K.drawSeatLabel(seat.labelCanvas, state, seat.def.number);
      seat.labelTexture.needsUpdate = true;
    }

    setSeatStates(states) {
      if (!states) return;
      Object.keys(states).forEach((id) => this.setSeatState(Number(id), states[id]));
    }

    /* ---------- نورپردازی سالن ---------- */
    setHallDim(on) {
      this.hallDim = !!on;
    }

    _updateHallDim(dt) {
      const want = this.hallDim ? 1 : 0;
      const k = Math.min(1, dt * (want ? 1.9 : 3.4));
      this.hallDimLevel += (want - this.hallDimLevel) * k;
      if (Math.abs(want - this.hallDimLevel) < 0.002) this.hallDimLevel = want;
      const d = this.hallDimLevel;
      const f = 1 - d;
      for (const item of this.baseLights) {
        item.light.intensity = item.dim + (item.base - item.dim) * f;
      }
      this.renderer.toneMappingExposure = 0.98 - 0.2 * d;
      const glowScale = 0.3 + 0.7 * f;
      if (this.dimmableMats) {
        for (const item of this.dimmableMats) {
          item.mat.color.copy(item.base).multiplyScalar(glowScale);
        }
      }
      if (this.dimmableSprites) {
        for (const item of this.dimmableSprites) {
          item.mat.opacity = item.base * glowScale;
        }
      }
    }

    /* ---------- مسیر خروج (تنها یک درب خروج در سمت راست سالن) ---------- */
    setExitLamp(side, on) {
      // مقدار side فقط برای سازگاری با فراخوان‌هاست؛ درب خروج همیشه همان درب سمت راست است
      if (side == null) {
        this.exitFocusSide = null;
        this.exitLampSide = null;
        return;
      }
      this.exitFocusSide = 1;
      this.exitLampSide = on ? 1 : null;
    }

    clearExitLamp() {
      this.exitFocusSide = null;
      this.exitLampSide = null;
      if (!this.lampRigs) return;
      for (const key of Object.keys(this.lampRigs)) {
        const rig = this.lampRigs[key];
        if (!rig) continue;
        rig.level = 0;
        rig.pingT = 0;
        rig.fx.visible = false;
        rig.bulbMat.color.setRGB(0.06, 0.17, 0.14);
        rig.shadeMat.emissive.setHex(0x2a1a06);
        rig.shadeMat.emissiveIntensity = 0.5;
        rig.shadeRingMat.emissive.setHex(0x33200a);
        rig.shadeRingMat.emissiveIntensity = 0.55;
        rig.auraMat.opacity = 0;
        rig.haloMat.opacity = 0;
        rig.washMat.opacity = 0;
        rig.pingMat.opacity = 0;
      }
      if (this.exitLampLight) this.exitLampLight.intensity = 0;
    }

    startExit(sideOverride) {
      if (this.exit) return;
      // اگر دوربین در میانهٔ یک گذار (مثلاً بازگشت از صندلی به نمای سالن) باشد، آن گذار لغو می‌شود
      this.tween = null;
      const startPos = this.camera.position.clone();
      const startQuat = this.camera.quaternion.clone();
      const startFov = this.camera.fov;
      // مقصد همیشه تنها درب خروج سالن در سمت راست است
      void sideOverride;
      const side = 1;
      const doorX = K.EXIT_X;
      const fromOverview = startPos.y > 5.6 || startPos.z > 10;
      const pts = [startPos.clone()];
      if (fromOverview) {
        pts.push(new THREE.Vector3(startPos.x * 0.4 + doorX * 0.25, 7.7, startPos.z - 2.6));
        pts.push(new THREE.Vector3(doorX, 3.3, 4.0));
        pts.push(new THREE.Vector3(doorX, 2.2, -6.2));
        pts.push(new THREE.Vector3(doorX, 2.06, K.EXIT_FLOOR_Z));
      } else {
        const lift = Math.min(5.6, Math.max(3.7, startPos.y + 2.1));
        pts.push(new THREE.Vector3(startPos.x * 0.6 + doorX * 0.12, lift, startPos.z + 0.5));
        pts.push(new THREE.Vector3(doorX * 0.8 + startPos.x * 0.08, 3.0, startPos.z - 1.8));
        pts.push(new THREE.Vector3(doorX, 2.28, startPos.z - 4.3));
        pts.push(new THREE.Vector3(doorX, 2.1, -10.4));
        pts.push(new THREE.Vector3(doorX, 2.04, K.EXIT_FLOOR_Z));
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
      const finalQuat = this._pose(
        new THREE.Vector3(doorX, 2.04, K.EXIT_FLOOR_Z),
        new THREE.Vector3(doorX, 2.12, -18.2),
        58
      ).quat;
      this.exit = {
        curve,
        elapsed: 0,
        duration: this.reduced ? 0.7 : 5.4,
        startQuat,
        finalQuat,
        startFov,
        finalFov: 58,
        side,
        done: false,
      };
      this.doorTargets = { "1": 0 };
      this.poseMode = "exit";
      this._setAudienceCount(0);
      this.setHoveredSeat(null);
    }

    resetAfterExit() {
      this.exit = null;
      this.tween = null;
      this.poseMode = "overview";
      this.overviewSide = 0;
      this.currentSeatId = null;
      this.doorTargets = { "1": 0 };
      this._setAudienceCount(0);
      this.clearExitLamp();
      this.setHallDim(false);
      this.hallDimLevel = 0;
      this._updateHallDim(0);
      this._applyPose(this._overviewPose());
    }

    projectExitLamp() {
      if (this.exit) return { visible: false, x: 0, y: 0, side: 1 };
      const side = 1;
      if (this.exitLampSide == null && this.exitFocusSide == null) return { visible: false, x: 0, y: 0, side };
      const rig = this.lampRigs && this.lampRigs["1"];
      const bulbY = rig ? rig.bulbY : 5.86;
      const bulbZ = rig ? rig.bulbZ : K.FRONT_Z + 0.66;
      this._projVec.set(K.EXIT_X, bulbY, bulbZ);
      this._exitDir.copy(this._projVec).sub(this.camera.position);
      this._exitFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const inFront = this._exitDir.dot(this._exitFwd) > 0.15;
      this._projVec.project(this.camera);
      const x = (this._projVec.x * 0.5 + 0.5) * this.width;
      const y = (-this._projVec.y * 0.5 + 0.5) * this.height;
      return { x, y, visible: inFront, side };
    }

    projectExitSign() {
      if (this.exit) return { visible: false, x: 0, y: 0, side: 1 };
      const side = 1;
      // نقطهٔ اتصال راهنما بین چراغ بالای درب و تابلوی خروج است تا روی تابلو را نپوشاند
      const anchorInPov = this.poseMode === "pov" && !this.tween ? 4.22 : 4.62;
      const anchorY = this.exit ? 4.22 : anchorInPov;
      this._projVec.set(K.EXIT_X, anchorY, K.FRONT_Z + 0.24);
      this._exitDir.copy(this._projVec).sub(this.camera.position);
      this._exitFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      const inFront = this._exitDir.dot(this._exitFwd) > 0.15;
      this._projVec.project(this.camera);
      const x = (this._projVec.x * 0.5 + 0.5) * this.width;
      const y = (-this._projVec.y * 0.5 + 0.5) * this.height;
      return { x, y, visible: inFront, side };
    }

    /* ---------- حلقهٔ انیمیشن ---------- */
    update(dt, elapsed) {
      // حرکت دوربین، گذارها و درها با زمان واقعی هم‌گام‌اند؛ جنب‌وجوش تزئینی گام کوچک می‌گیرد
      const motionDt = Math.min(4, Math.max(0, dt));
      const safeDt = Math.min(0.05, motionDt);

      if (this.tween) {
        const tw = this.tween;
        tw.elapsed += motionDt;
        const u = K.clamp(tw.elapsed / tw.duration);
        const e = K.easeInOut(u);
        this.camera.position.lerpVectors(tw.from.pos, tw.to.pos, e);
        this.camera.quaternion.copy(tw.from.quat).slerp(tw.to.quat, e);
        this.camera.fov = K.mix(tw.from.fov, tw.to.fov, e);
        this.camera.updateProjectionMatrix();
        if (u >= 1) {
          this.tween = null;
          if (tw.kind === "pov") this.poseMode = "pov";
          else if (tw.kind === "overview") this.poseMode = "overview";
          if (this.onArrive) this.onArrive(tw.kind);
        }
      }

      if (this.exit) {
        const ex = this.exit;
        ex.elapsed += motionDt;
        const u = K.clamp(ex.elapsed / ex.duration);
        const e = K.easeSine(u);
        const p = ex.curve.getPointAt(e);
        this.camera.position.copy(p);
        const lookMix = K.smooth(0, 0.44, u);
        this.camera.quaternion.copy(ex.startQuat).slerp(ex.finalQuat, lookMix);
        this.camera.fov = K.mix(ex.startFov, ex.finalFov, K.smooth(0, 0.5, u));
        this.camera.updateProjectionMatrix();
        this.doorTargets[String(ex.side)] = K.smooth(0.54, 0.84, u);
        if (u >= 1 && !ex.done) {
          ex.done = true;
          if (this.onExitArrive) this.onExitArrive();
        }
      }

      this._animateDoors(motionDt);
      this._updateHallDim(motionDt);
      this._updateExitLamp(motionDt, elapsed);
      this._updateAudience(safeDt, elapsed);
      this._updateDust(elapsed);
      if (this.screenLight) {
        const d = this.hallDimLevel;
        const base = 1.75 - (1.75 - 0.42) * d;
        const shimmer = (0.14 * Math.sin(elapsed * 7.1) + 0.07 * Math.sin(elapsed * 13.7)) * (1 - 0.7 * d);
        this.screenLight.intensity = base + shimmer;
      }
      this.renderer.render(this.scene, this.camera);
    }
  }

  window.ZarrinCinema = Cinema;
})();

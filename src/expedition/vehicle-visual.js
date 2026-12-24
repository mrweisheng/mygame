// [Expedition] 车辆视觉增强：独立悬挂、刹车/倒车灯、配件外观（胎型/绞盘/涉水喉）、雪泥附着
(function () {
  const SNOW_TINT = new Color(0xeef4fb);
  const MUD_TINT = new Color(0x4a3826);

  function buildWheelDecors(model, w, M) {
    const out = {};
    const add = (kind, fn) => {
      const g = new Group();
      g.name = `wheel-${kind}`;
      g.visible = false;
      fn(g);
      w.spin.add(g);
      out[kind] = g;
    };
    const studGeo = new BoxGeometry(0.05, 0.06, 0.1);
    const lugGeo = new BoxGeometry(0.54, 0.15, 0.14);
    const scoopGeo = new BoxGeometry(0.58, 0.21, 0.18);
    const plateGeo = new BoxGeometry(0.66, 0.17, 0.34);
    const studMat = new MeshStandardMaterial({ name: 'stud-metal', color: 0xc9d3dc, roughness: 0.32, metalness: 0.9 });
    const chainMat = new MeshStandardMaterial({ name: 'chain-steel', color: 0x8f9aa4, roughness: 0.42, metalness: 0.85 });
    const lugMat = new MeshStandardMaterial({ name: 'tread-mud', color: 0x191c1e, roughness: 0.96 });
    const trackMat = new MeshStandardMaterial({ name: 'track-plate', color: 0x23282c, roughness: 0.86, metalness: 0.25 });
    add('studded', (g) => {
      for (const x of [-0.23, 0.23]) {
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const m = new Mesh(studGeo, studMat);
          m.position.set(x, -Math.sin(a) * 0.735, Math.cos(a) * 0.735);
          m.rotation.x = a;
          g.add(m);
        }
      }
    });
    add('chains', (g) => {
      for (const x of [-0.2, 0.2]) {
        const ring = new Mesh(new TorusGeometry(0.705, 0.04, 6, 26), chainMat);
        ring.rotation.y = Math.PI / 2;
        ring.position.x = x;
        g.add(ring);
      }
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const m = new Mesh(new BoxGeometry(0.46, 0.045, 0.07), chainMat);
        m.position.set(0, -Math.sin(a) * 0.72, Math.cos(a) * 0.72);
        m.rotation.x = a;
        g.add(m);
      }
    });
    add('mud', (g) => {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const m = new Mesh(lugGeo, lugMat);
        m.position.set(0, -Math.sin(a) * 0.735, Math.cos(a) * 0.735);
        m.rotation.x = a;
        g.add(m);
      }
    });
    add('paddle', (g) => {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const m = new Mesh(scoopGeo, lugMat);
        m.position.set(0, -Math.sin(a) * 0.755, Math.cos(a) * 0.755);
        m.rotation.x = a;
        g.add(m);
      }
    });
    add('tracks', (g) => {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const m = new Mesh(plateGeo, trackMat);
        m.position.set(0, -Math.sin(a) * 0.78, Math.cos(a) * 0.78);
        m.rotation.x = a;
        g.add(m);
      }
    });
    return out;
  }

  FHX.enhanceVehicle = function (model) {
    if (!model || model._enhanced) return model;
    model._enhanced = true;
    const M = model.M;

    // 车身材质基色（用于雪泥附着着色）
    model._baseMats = {};
    for (const k of ['cream', 'orange', 'creamDim', 'black', 'steelDark']) {
      if (M[k]) model._baseMats[k] = { color: M[k].color.clone(), rough: M[k].roughness };
    }
    model.adhesion = { snow: 0, mud: 0 };

    // 每轮装饰件
    for (const w of model.wheels) w.decors = buildWheelDecors(model, w, M);

    // 绞盘外观：前保险杠卷盘 + 导缆器 + 拖钩
    const winchG = new Group();
    winchG.name = 'winch-kit';
    const wb = new MeshBuilder();
    const steelD = M.steelDark;
    const chrome = M.chrome || M.steel;
    wb.cyl(0.14, 0.14, 0.5, steelD, 0, 1.04, 3.3, { rot: [0, 0, Math.PI / 2], seg: 14 });
    wb.box(0.07, 0.36, 0.34, steelD, -0.29, 1.04, 3.3, { r: 0.02 });
    wb.box(0.07, 0.36, 0.34, steelD, 0.29, 1.04, 3.3, { r: 0.02 });
    wb.box(0.62, 0.1, 0.08, chrome, 0, 1.2, 3.43, { r: 0.02 });
    wb.tube([0, 1.04, 3.36], [0.02, 0.94, 3.5], 0.03, chrome, 6);
    wb.sphere(0.085, chrome, 0.02, 0.9, 3.52, { wSeg: 8, hSeg: 6 });
    wb.finalize(winchG, { name: 'winch-mesh', castShadow: true, receiveShadow: true });
    winchG.visible = false;
    model.body.add(winchG);

    // 涉水喉：右侧 A 柱进气管 + 集气帽
    const snorkelG = new Group();
    snorkelG.name = 'snorkel-kit';
    const sb = new MeshBuilder();
    const blackP = M.plastic || M.black;
    sb.tube([0.98, 1.42, 1.95], [0.99, 2.52, 1.86], 0.058, blackP, 8);
    sb.tube([0.99, 2.52, 1.86], [0.99, 3.14, 1.55], 0.058, blackP, 8);
    sb.box(0.2, 0.14, 0.24, blackP, 0.99, 3.2, 1.48, { r: 0.02 });
    sb.box(0.22, 0.06, 0.16, M.steelDark || blackP, 0.99, 3.12, 1.42, {});
    sb.finalize(snorkelG, { name: 'snorkel-mesh', castShadow: true, receiveShadow: true });
    snorkelG.visible = false;
    model.body.add(snorkelG);

    // 刹车灯：尾灯红晕 sprite；倒车灯：车尾白光晕
    model._tailGlows = [];
    if (model.glowGroup) {
      for (const sp of model.glowGroup.children) {
        const c = sp.material && sp.material.color;
        if (c && c.r > 0.9 && c.g > 0.03 && c.g < 0.2 && c.b < 0.1) {
          model._tailGlows.push({ sprite: sp, opacity: sp.material.opacity, scale: sp.scale.clone() });
        }
      }
    }
    const revTex = radialGradientTexture([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,248,230,.65)'], [1, 'rgba(255,248,230,0)']], 64);
    const rev = glowSprite(revTex, 0xfff6e0, 1.4, 0);
    rev.position.set(0, 1.72, -2.92);
    model.body.add(rev);
    model._reverseGlow = rev;

    model.setParts = function (parts) {
      if (!parts) return;
      const tire = parts.tires || 'at';
      for (const w of model.wheels) {
        if (!w.decors) continue;
        for (const k of Object.keys(w.decors)) w.decors[k].visible = k === tire;
      }
      const tier = FHX.getWinchTier ? FHX.getWinchTier(parts) : (parts.winchTier || (Array.isArray(parts.owned) && parts.owned.includes('winch') ? 1 : 0));
      winchG.visible = tier > 0;
      const snorkel = !!parts.snorkel || (Array.isArray(parts.owned) && parts.owned.includes('snorkel'));
      snorkelG.visible = snorkel;
      model._tireKind = tire;
      model._winchTier = tier;
    };
    model.setParts({ tires: 'at', owned: ['at'] });
    return model;
  };

  FHX.updateVehicleVisual = function (model, dt, opts = {}) {
    if (!model || !model._enhanced) return;
    const vehicle = opts.vehicle;
    if (!vehicle) return;
    const M = model.M;
    const drive = opts.drive !== false;

    // 独立悬挂：按四轮落点与车身平均高度差小幅伸缩
    if (model.wheels && model.terrain && model.root) {
      const sh = Math.sin(vehicle.heading || 0), ch = Math.cos(vehicle.heading || 0);
      for (const w of model.wheels) {
        const lx = (w.side || 0) * 1.17;
        const lz = w.pivot.position.z || 0;
        const wx = vehicle.x + lx * ch + lz * sh;
        const wz = vehicle.z - lx * sh + lz * ch;
        let off = 0;
        if (!vehicle.airborne) {
          const gh = model.terrain.heightAt ? model.terrain.heightAt(wx, wz) : model.root.position.y;
          off = Math.max(-0.32, Math.min(0.32, gh - model.root.position.y));
        }
        if (w._susp === undefined) w._susp = 0;
        w._susp += (off - w._susp) * (1 - Math.exp(-11 * dt));
        w.pivot.position.y = (w.baseY ?? 0.7) + w._susp;
      }
    }

    // 刹车 / 倒车灯
    const braking = drive ? Math.max(0, Math.min(1, vehicle.brake || 0)) : 0;
    const reversing = drive && (vehicle.forwardSpeed || 0) < -0.25 && (vehicle.input?.brake || (vehicle.brake || 0) > 0.3);
    const red = M.lightRed;
    if (red) {
      if (!red.userData.baseColor) red.userData.baseColor = red.color.clone();
      if (model.lightsOn) {
        const base = red.userData.baseColor;
        const k = braking > 0.25 ? 1 + braking * 1.25 : 1;
        red.color.setRGB(base.r * k, base.g * (1 + braking * 0.8), base.b * (1 + braking * 0.5));
      }
    }
    if (model._tailGlows) {
      for (const g of model._tailGlows) {
        if (!model.lightsOn) continue;
        const k = 1 + braking * 0.85;
        g.sprite.material.opacity = g.opacity * k;
        g.sprite.scale.set(g.scale.x * (1 + braking * 0.28), g.scale.y * (1 + braking * 0.28), 1);
      }
    }
    if (model._reverseGlow) {
      const target = model.lightsOn && reversing ? 0.55 + 0.08 * Math.sin((opts.time || 0) * 9) : 0;
      const cur = model._reverseGlow.material.opacity || 0;
      model._reverseGlow.material.opacity = cur + (target - cur) * (1 - Math.exp(-10 * dt));
    }

    // 雪泥附着：按地表和速度累积，着色到车身漆面
    const ad = model.adhesion;
    const speed = Math.abs(vehicle.forwardSpeed || 0);
    const surf = vehicle.surface || 'packed';
    if (drive && speed > 0.6) {
      const k = Math.min(12, speed) * 0.011 * dt;
      if (surf === 'mud') ad.mud = Math.min(1, ad.mud + k * 1.7 + dt * 0.03);
      else if (surf === 'packed' || surf === 'deep' || surf === 'ice') ad.snow = Math.min(1, ad.snow + k + dt * 0.012);
      else ad.mud = Math.max(0, ad.mud - dt * 0.006);
    } else if (!drive || speed < 0.2) {
      ad.snow = Math.max(0, ad.snow - dt * 0.001);
      ad.mud = Math.max(0, ad.mud - dt * 0.001);
    }
    model._adhesionAcc = (model._adhesionAcc || 0) + dt;
    if (model._adhesionAcc >= 0.2) {
      model._adhesionAcc = 0;
      const kS = ad.snow * 0.55, kM = ad.mud * 0.62;
      for (const key of Object.keys(model._baseMats || {})) {
        const mat = M[key], base = model._baseMats[key];
        if (!mat) continue;
        mat.color.copy(base.color);
        if (kS > 0.004) mat.color.lerp(SNOW_TINT, kS);
        if (kM > 0.004) mat.color.lerp(MUD_TINT, kM);
        if ('roughness' in mat) mat.roughness = Math.min(1, base.rough + kS * 0.14 + kM * 0.2);
      }
      if (M.rubber) {
        const b = model._rubberBase || (model._rubberBase = { color: M.rubber.color.clone() });
        M.rubber.color.copy(b.color);
        if (kM > 0.01) M.rubber.color.lerp(MUD_TINT, kM * 0.35);
      }
    }
  };
})();

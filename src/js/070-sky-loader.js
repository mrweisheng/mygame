// [游戏代码] HDR 天空加载
async function loadSky(r, e) {
  let n = await new RGBELoader().loadAsync(assetUrl.sky);
  n.mapping = EquirectangularReflectionMapping;
  let i = new PMREMGenerator(e);
  i.compileEquirectangularShader();
  let s = i.fromEquirectangular(n);
  ((r.environment = s.texture),
    (r.background = n),
    r.backgroundRotation.set(0, worldConfig.rotation, 0),
    r.environmentRotation.set(0, worldConfig.rotation, 0),
    (r.backgroundIntensity = 0.8),
    (r.environmentIntensity = 0.46),
    (r.fog = new FogExp2(worldConfig.fogColor, worldConfig.fogDensity)));
  let a = new Vector3(...worldConfig.sunDir).normalize(),
    o = new DirectionalLight(16765602, 2.9);
  ((o.name = "low-sun"),
    (o.castShadow = !0),
    o.shadow.mapSize.set(2048, 2048),
    (o.shadow.camera.near = 10),
    (o.shadow.camera.far = 360),
    (o.shadow.camera.left = -54),
    (o.shadow.camera.right = 54),
    (o.shadow.camera.top = 54),
    (o.shadow.camera.bottom = -54),
    (o.shadow.bias = -35e-5),
    (o.shadow.normalBias = 0.055),
    (o.shadow.radius = 2),
    r.add(o),
    r.add(o.target));
  let c = new Vector3(),
    l = (h, d, p) => {
      (c.set(h, d, p),
        o.target.position.copy(c),
        o.position.copy(c).addScaledVector(a, 150),
        o.target.updateMatrixWorld());
    };
  return (
    l(0, 0, 0),
    {
      hdr: n,
      envRT: s,
      sun: o,
      sunDir: a,
      updateShadowFocus: l,
      pmrem: i,
    }
  );
}

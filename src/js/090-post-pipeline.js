// [游戏代码] 胶片着色器与后期管线
var IceFilmShader = {
    name: "IceFilmShader",
    uniforms: {
      tDiffuse: {
        value: null,
      },
      uTime: {
        value: 0,
      },
      uResolution: {
        value: new Vector2(1920, 1080),
      },
      uGrain: {
        value: 0.055,
      },
      uVignette: {
        value: 0.36,
      },
      uChroma: {
        value: 1,
      },
      uSaturation: {
        value: 1.09,
      },
      uContrast: {
        value: 1.075,
      },
      uFade: {
        value: 0,
      },
      uLetterbox: {
        value: 0,
      },
      uWarmth: {
        value: 1,
      },
    },
    vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
    fragmentShader: `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec2 uResolution;
    uniform float uGrain;
    uniform float uVignette;
    uniform float uChroma;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uFade;
    uniform float uLetterbox;
    uniform float uWarmth;
    varying vec2 vUv;

    float hash13(vec3 p3) {
      p3 = fract(p3 * 0.1031);
      p3 += dot(p3, p3.zyx + 31.32);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 uv = vUv;
      vec2 c = uv - 0.5;
      float r2 = dot(c, c);

      // Gentle radial chromatic separation; invisible at centre, alive at the edges.
      vec2 off = c * (0.0006 + 0.0022 * r2) * uChroma;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + off).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - off).b;

      // Tone: slightly lifted shadows, warm highlights, cool shadows.
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);
      col = (col - 0.5) * uContrast + 0.5;
      vec3 warm = vec3(0.024, 0.008, -0.018) * smoothstep(0.45, 0.98, luma) * uWarmth;
      vec3 cool = vec3(-0.012, 0.002, 0.02) * (1.0 - smoothstep(0.02, 0.42, luma));
      col += warm + cool;

      // Optical vignette
      float vr = length(c * vec2(1.18, 1.0));
      float vig = 1.0 - smoothstep(0.34, 0.86, vr);
      col *= mix(1.0 - uVignette, 1.0, vig);

      // Fine organic grain, stronger in the mids and shadows
      vec2 gp = gl_FragCoord.xy / max(uResolution.x / 1920.0, 0.5);
      float n = hash13(vec3(gp, fract(uTime * 0.731) * 79.0));
      float n2 = hash13(vec3(gp * 0.53, fract(uTime * 0.373) * 37.0));
      col += (n - 0.5) * uGrain * mix(0.95, 0.45, smoothstep(0.25, 0.95, luma));
      col += (n2 - 0.5) * uGrain * 0.35;

      // Subtle gate-weave: the frame breathes less than a pixel
      col*= 1.0;

      // Letterbox for cinematic moments
      float bar = step(uv.y, uLetterbox) + step(1.0 - uLetterbox, uv.y);
      col = mix(col, vec3(0.022, 0.032, 0.040), clamp(bar, 0.0, 1.0));

      // Fade to darkness
      col *= 1.0 - uFade;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
  },
  PostPipeline = class {
    constructor(e, t, n, { quality: i = "high" } = {}) {
      ((this.renderer = e),
        (this.scene = t),
        (this.camera = n),
        (this.quality = i),
        (this.width = 1),
        (this.height = 1));
      let s = e.getContext(),
        a = s.getExtension("WEBGL_debug_renderer_info"),
        o = a ? s.getParameter(a.UNMASKED_RENDERER_WEBGL) : s.getParameter(s.RENDERER);
      this.software = /SwiftShader|Basic Render|llvmpipe|Software/i.test(String(o));
      let c = this.software ? 2 : 4,
        l = new WebGLRenderTarget(1, 1, {
          type: HalfFloatType,
          format: RGBAFormat,
          minFilter: LinearFilter,
          magFilter: LinearFilter,
          samples: c,
          depthBuffer: !0,
          stencilBuffer: !1,
        });
      ((this.composer = new EffectComposer(e, l)),
        (this.composer.renderTarget1.texture.name = "IceComposerA"),
        (this.composer.renderTarget2.texture.name = "IceComposerB"),
        (this.renderPass = new RenderPass(t, n)),
        (this.bloomPass = new UnrealBloomPass(new Vector2(1, 1), 0.15, 0.4, 0.98)),
        (this.outputPass = new OutputPass()),
        (this.filmPass = new ShaderPass(IceFilmShader)),
        (this.filmPass.material.toneMapped = !1),
        (this.filmPass.renderToScreen = !0),
        this.composer.addPass(this.renderPass),
        this.composer.addPass(this.bloomPass),
        this.composer.addPass(this.outputPass),
        this.composer.addPass(this.filmPass),
        (this.film = this.filmPass.uniforms),
        (this.bloom = this.bloomPass));
    }
    setSize(e, t, n) {
      ((this.width = e),
        (this.height = t),
        (this.dprW = Math.max(1, Math.round(e * n))),
        (this.dprH = Math.max(1, Math.round(t * n))),
        this.renderer.setPixelRatio(n),
        this.renderer.setSize(e, t, !1),
        this.composer.setPixelRatio(n),
        this.composer.setSize(e, t),
        this.film.uResolution.value.set(this.dprW, this.dprH));
    }
    render(e, t) {
      ((this.film.uTime.value = t), this.composer.render(e));
    }
    setFade(e) {
      this.film.uFade.value = e;
    }
    setLetterbox(e) {
      this.film.uLetterbox.value = e;
    }
    setGrain(e) {
      this.film.uGrain.value = e;
    }
    setVignette(e) {
      this.film.uVignette.value = e;
    }
  };

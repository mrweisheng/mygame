// [游戏代码] 车辆建模
var VehicleModel = class {
  constructor(e, t, { quality: n = "high" } = {}) {
    ((this.scene = e),
      (this.terrain = t),
      (this.quality = n),
      (this.M = createMaterials()),
      (this.root = new Group()),
      (this.root.name = "polar-06"),
      (this.body = new Group()),
      (this.body.name = "polar-06-body"),
      this.root.add(this.body),
      (this.wheels = []),
      (this.flags = []),
      (this.lightsOn = !0),
      (this.time = 0),
      (this.bob = 0),
      (this.bobVel = 0),
      (this.lean = 0),
      (this.visualPitch = 0),
      (this._tmpNormal = new Vector3()),
      (this.night = !1),
      this._build(),
      e.add(this.root));
  }
  _build() {
    let e = this.M,
      t = new MeshBuilder(),
      n = AXLE_Z;
    for (let u of [-1, 1])
      t.box(0.11, 0.2, 5.35, e.steelDark, u * 0.54, 1.02, 0.06, {
        r: 0.02,
      });
    for (let u of [-2.4, -1.55, -0.7, 0.15, 1, 1.85, 2.55])
      t.box(1.25, 0.1, 0.12, e.steelDark, 0, 1, u, {
        r: 0.02,
      });
    for (let u of n) {
      (t.cyl(0.075, 0.075, 2.06, e.steelDark, 0, WHEEL_Y, u, {
        rot: [0, 0, Math.PI / 2],
        seg: 12,
      }),
        t.sphere(0.18, e.steelDark, 0.05, WHEEL_Y, u, {
          wSeg: 14,
          hSeg: 8,
          scale: [1, 0.95, 1],
        }),
        t.cyl(0.05, 0.05, 0.4, e.steel, 0.05, WHEEL_Y, u + 0.17, {
          rot: [Math.PI / 2, 0, 0],
          seg: 10,
        }));
      for (let f of [-1, 1])
        (t.box(0.1, 0.07, 0.52, e.steelDark, f * 0.72, 0.94, u, {
          rot: [0.1, 0, 0],
        }),
          t.box(0.1, 0.07, 0.52, e.steelDark, f * 0.72, 0.94, u + 0.13, {
            rot: [-0.1, 0, 0],
          }),
          t.cyl(0.08, 0.08, 0.25, e.steelDark, f * 1.01, WHEEL_Y, u, {
            rot: [0, 0, Math.PI / 2],
            seg: 12,
          }));
    }
    (t.cyl(0.23, 0.23, 1.25, e.steel, -0.77, 0.94, 0.5, {
      rot: [Math.PI / 2, 0, 0],
      seg: 18,
    }),
      t.box(0.5, 0.34, 0.72, e.black, 0.78, 0.9, 0.95, {
        r: 0.04,
      }),
      t.box(0.5, 0.3, 0.55, e.black, -0.76, 0.88, 2.15, {
        r: 0.04,
      }));
    for (let u of [-1, 1])
      (t.box(0.24, 0.075, 1.2, e.steelDark, u * 1.27, 0.7, 2.02, {
        r: 0.025,
      }),
        t.tube([u * 0.72, 0.85, 1.48], [u * 1.24, 0.7, 1.48], 0.035, e.steelDark, 6),
        t.tube([u * 0.72, 0.85, 2.56], [u * 1.24, 0.7, 2.56], 0.035, e.steelDark, 6));
    (extrudeProfile(
      [
        [1.18, 1.1],
        [3, 1.1],
        [3.08, 1.36],
        [3.04, 2.02],
        [2.94, 2.16],
        [2.56, 2.98],
        [1.34, 3.02],
        [1.18, 2.78],
      ],
      CABIN_WIDTH,
      e.orange,
      t,
      {
        bevel: !0,
        bevelSize: 0.05,
        bevelThickness: 0.045,
        bevelSegments: 2,
      }
    ),
      t.box(2.04, 1.82, 0.2, e.black, 0, 2.06, 1.1, {
        r: 0.04,
      }));
    for (let u = 0; u < 5; u++)
      t.box(2.06, 0.035, 0.06, e.plastic, 0, 1.32 + u * 0.36, 1.1, {
        r: 0.015,
      });
    (t.box(1.9, 0.96, 0.045, e.black, 0, 2.56, 2.735, {
      rot: [-0.434, 0, 0],
      r: 0.03,
    }),
      t.box(1.82, 0.86, 0.035, e.glassDark, 0, 2.575, 2.77, {
        rot: [-0.434, 0, 0],
        r: 0.025,
      }),
      t.box(0.05, 0.84, 0.045, e.black, 0, 2.58, 2.79, {
        rot: [-0.434, 0, 0],
      }),
      t.box(0.62, 0.028, 0.03, e.black, -0.5, 2.27, 2.955, {
        rot: [0.12, 0.25, 0.08],
      }),
      t.box(0.62, 0.028, 0.03, e.black, 0.5, 2.27, 2.955, {
        rot: [0.12, -0.25, -0.08],
      }),
      t.box(1.64, 0.045, 0.025, e.steelDark, 0, 2.17, 2.985, {
        r: 0.01,
      }));
    for (let u of [-1, 1])
      (t.box(0.04, 0.68, 0.9, e.black, u * (CABIN_WIDTH / 2 + 0.006), 2.575, 2.02, {
        r: 0.06,
      }),
        t.box(0.03, 0.6, 0.82, e.glassDark, u * (CABIN_WIDTH / 2 + 0.028), 2.575, 2.02, {
          r: 0.05,
        }),
        t.box(0.045, 0.62, 0.03, e.black, u * (CABIN_WIDTH / 2 + 0.04), 2.575, 2.02),
        t.box(0.035, 0.04, 0.22, e.chrome, u * (CABIN_WIDTH / 2 + 0.035), 2.19, 1.72, {
          r: 0.02,
        }),
        t.box(0.012, 1.02, 0.016, e.steelDark, u * (CABIN_WIDTH / 2 + 0.046), 1.72, 1.45),
        t.box(0.012, 1.02, 0.016, e.steelDark, u * (CABIN_WIDTH / 2 + 0.046), 1.72, 2.55));
    for (let u of [-1, 1])
      (t.tube([u * 1.04, 2.57, 2.62], [u * 1.37, 2.5, 2.68], 0.028, e.black, 6),
        t.tube([u * 1.04, 2.3, 2.64], [u * 1.34, 2.42, 2.68], 0.022, e.black, 6),
        t.box(0.06, 0.35, 0.22, e.black, u * 1.4, 2.45, 2.68, {
          r: 0.035,
        }),
        t.box(0.24, 0.27, 0.012, e.chrome, u * 1.4, 2.45, 2.561, {
          r: 0.01,
        }));
    t.box(1.32, 0.5, 0.05, e.black, 0, 1.73, 3.085, {
      r: 0.03,
    });
    for (let u = 0; u < 5; u++)
      t.box(1.1, 0.035, 0.045, e.steelDark, 0, 1.55 + u * 0.09, 3.115, {
        r: 0.012,
      });
    t.box(0.14, 0.14, 0.03, e.orange, 0, 1.99, 3.11, {
      r: 0.01,
    });
    for (let u of [-1, 1])
      (t.cyl(0.18, 0.18, 0.08, e.black, u * 0.83, 1.86, 3.08, {
        rot: [Math.PI / 2, 0, 0],
        seg: 24,
      }),
        t.add(new TorusGeometry(0.155, 0.02, 8, 26), e.chrome, {
          pos: [u * 0.83, 1.86, 3.126],
        }),
        t.cyl(0.132, 0.132, 0.022, e.lightWhite, u * 0.83, 1.86, 3.132, {
          rot: [Math.PI / 2, 0, 0],
          seg: 24,
        }),
        t.box(0.2, 0.055, 0.035, e.lightAmber, u * 0.58, 1.56, 3.09, {
          r: 0.015,
        }),
        t.box(0.035, 0.09, 0.035, e.lightAmber, u * 1.015, 2, 3.04, {
          r: 0.012,
        }));
    (t.box(2.28, 0.26, 0.3, e.steelDark, 0, 1.18, 3.12, {
      r: 0.05,
    }),
      t.box(1.28, 0.09, 0.46, e.steel, 0, 1.05, 3.16, {
        rot: [-0.28, 0, 0],
        r: 0.025,
      }),
      t.cyl(0.105, 0.105, 0.52, e.steel, 0, 1.36, 3.29, {
        rot: [0, 0, Math.PI / 2],
        seg: 18,
      }),
      t.box(0.5, 0.035, 0.05, e.chrome, 0, 1.36, 3.36),
      t.box(0.16, 0.075, 0.08, e.steel, 0.24, 1.34, 3.375, {
        r: 0.02,
      }));
    for (let u of [-1, 1])
      (t.add(new TorusGeometry(0.085, 0.022, 7, 14, Math.PI), e.orange, {
        pos: [u * 0.64, 1.125, 3.275],
        rot: [0, 0, Math.PI],
      }),
        t.tube([u * 0.78, 1.31, 3.31], [u * 0.82, 1.98, 3.2], 0.034, e.black, 8),
        t.tube([u * 0.82, 1.98, 3.2], [u * 0.55, 2.08, 3.15], 0.034, e.black, 8));
    (t.tube([-0.82, 1.66, 3.255], [0.82, 1.66, 3.255], 0.032, e.black, 8),
      t.tube([-0.55, 2.08, 3.15], [0.55, 2.08, 3.15], 0.032, e.black, 8));
    for (let u of [-1, 1])
      (t.cyl(0.075, 0.075, 0.06, e.black, u * 0.46, 1.34, 3.28, {
        rot: [Math.PI / 2, 0, 0],
        seg: 16,
      }),
        t.cyl(0.055, 0.055, 0.02, e.lightAmber, u * 0.46, 1.34, 3.315, {
          rot: [Math.PI / 2, 0, 0],
          seg: 16,
        }));
    (t.tube([1.06, 1.85, 2.94], [1.14, 2.16, 2.86], 0.055, e.black, 8),
      t.tube([1.14, 2.16, 2.86], [1.16, 3.03, 2.58], 0.055, e.black, 8),
      t.tube([1.16, 3.03, 2.58], [1.16, 3.12, 2.42], 0.06, e.black, 8),
      t.box(0.16, 0.16, 0.06, e.black, 1.16, 3.11, 2.38, {
        rot: [-0.45, 0, 0],
        r: 0.025,
      }),
      t.box(0.18, 0.25, 0.04, e.plastic, 1.13, 2.58, 2.73, {
        rot: [-0.2, 0, 0],
        r: 0.01,
      }),
      t.cyl(0.055, 0.06, 2.3, e.steelDark, 1.09, 2.35, 1.14, {
        seg: 14,
      }),
      t.cyl(0.092, 0.092, 1.05, e.black, 1.09, 2.15, 1.14, {
        seg: 14,
      }),
      t.tube([1.09, 3.49, 1.14], [1.07, 3.66, 1], 0.055, e.steelDark, 10),
      t.add(new TorusGeometry(0.065, 0.018, 6, 14, Math.PI), e.steelDark, {
        pos: [1.08, 3.66, 0.99],
        rot: [0, Math.PI / 2, 0],
      }),
      t.box(BOX_WIDTH, 1.92, 3.72, e.cream, 0, 2.06, -0.86, {
        r: 0.055,
        seg: 3,
      }),
      t.box(2.25, 0.3, 3.68, e.orange, 0, 1.25, -0.86, {
        r: 0.025,
      }),
      t.box(2.262, 0.055, 3.7, e.black, 0, 1.45, -0.86, {
        r: 0.015,
      }),
      t.box(2.2, 0.06, 3.64, e.black, 0, 1.11, -0.86, {
        r: 0.015,
      }));
    for (let u of [-1, 1])
      for (let f of [-2.68, 0.96])
        t.box(0.05, 1.84, 0.05, e.black, u * 1.105, 2.06, f, {
          r: 0.012,
        });
    for (let u of [-1, 1]) {
      let f = u * (BOX_WIDTH / 2);
      (t.box(0.045, 0.52, 0.64, e.black, f + u * 0.006, 2.57, -2.12, {
        r: 0.05,
      }),
        t.box(0.03, 0.43, 0.55, e.glassWarm, f + u * 0.03, 2.57, -2.12, {
          r: 0.04,
        }),
        t.box(0.04, 0.45, 0.025, e.black, f + u * 0.04, 2.57, -2.12),
        t.box(0.035, 0.36, 0.5, e.creamDim, f + u * 0.012, 2.52, 0.56, {
          r: 0.035,
        }),
        t.box(0.045, 0.035, 0.18, e.steel, f + u * 0.034, 2.48, 0.46, {
          r: 0.015,
        }),
        t.box(0.035, 0.24, 0.36, e.black, f + u * 0.012, 2.83, -0.32, {
          r: 0.02,
        }));
      for (let x = 0; x < 5; x++) t.box(0.022, 0.18, 0.026, e.steelDark, f + u * 0.034, 2.83, -0.44 + x * 0.06);
      t.box(0.11, 0.11, 3.35, e.steelDark, u * 1.16, 2.96, -0.9, {
        r: 0.03,
      });
    }
    t.box(0.05, 1.78, 0.04, e.black, 1.04, 2.04, -2.735, {
      r: 0.015,
    });
    for (let u of [-1, 1])
      (t.box(0.16, 0.58, 0.05, e.black, u * 1.01, 1.7, -2.745, {
        r: 0.025,
      }),
        t.box(0.105, 0.32, 0.035, e.lightRed, u * 1.01, 1.82, -2.775, {
          r: 0.02,
        }),
        t.box(0.105, 0.11, 0.035, e.lightAmber, u * 1.01, 1.57, -2.775, {
          r: 0.02,
        }));
    for (let u of [-1, 1])
      t.box(0.03, 0.07, 0.18, e.lightRed, u * 1.128, 2.7, -2.6, {
        r: 0.015,
      });
    (t.box(0.98, 0.12, 0.055, e.black, 0.06, 2.9, -2.745, {
      r: 0.03,
    }),
      t.box(0.84, 0.05, 0.03, e.lightWhite, 0.06, 2.9, -2.782, {
        r: 0.015,
      }),
      t.box(0.54, 0.38, 0.035, e.black, 0.38, 2.53, -2.735, {
        r: 0.035,
      }),
      t.box(0.46, 0.3, 0.03, e.glassDark, 0.38, 2.53, -2.758, {
        r: 0.03,
      }));
    for (let u of [0.66, 0.91]) t.tube([u, 1.3, -2.83], [u, 3, -2.83], 0.027, e.steelDark, 8);
    for (let u = 0; u < 7; u++)
      t.tube([0.66, 1.48 + u * 0.23, -2.83], [0.91, 1.48 + u * 0.23, -2.83], 0.02, e.steel, 7);
    (t.tube([0.66, 3, -2.83], [0.66, 3.03, -2.4], 0.027, e.steelDark, 8),
      t.tube([0.91, 3, -2.83], [0.91, 3.03, -2.4], 0.027, e.steelDark, 8),
      t.box(2.26, 0.18, 0.28, e.steelDark, 0, 1.12, -2.85, {
        r: 0.04,
      }),
      t.box(0.95, 0.055, 0.24, e.steel, 0, 1.08, -3.02, {
        r: 0.02,
      }),
      t.box(0.13, 0.13, 0.25, e.steelDark, 0, 0.95, -3.02, {
        r: 0.025,
      }),
      t.sphere(0.055, e.chrome, 0, 0.93, -3.16, {
        wSeg: 12,
        hSeg: 8,
      }));
    for (let u of [-1, 1])
      t.box(0.44, 0.46, 0.028, e.plastic, u * 1.17, 0.63, -2.48, {
        r: 0.015,
      });
    t.box(2.2, 0.075, 0.032, e.orange, 0, 1.43, -2.744, {
      r: 0.012,
    });
    for (let u = 0; u < 2; u++) {
      t.box(0.045, 0.18, 1.32, e.orangeDim, -1.155 - u * 0.035, 1.92, -0.62, {
        r: 0.025,
      });
      for (let f = 0; f < 9; f++) t.box(0.015, 0.035, 0.055, e.black, -1.18 - u * 0.035, 1.92, -1.17 + f * 0.14);
    }
    (t.tube([-1.16, 1.78, -2.28], [-1.16, 2.42, -2.28], 0.022, e.wood, 7),
      t.box(0.035, 0.27, 0.2, e.steel, -1.16, 2.53, -2.28, {
        r: 0.025,
      }));
    for (let u = 0; u < 2; u++) {
      let f = -2.15 + u * 0.42;
      (t.box(0.24, 0.46, 0.34, e.olive, -1.25, 1.84, f, {
        r: 0.035,
      }),
        t.cyl(0.045, 0.045, 0.06, e.steelDark, -1.25, 2.1, f - 0.08, {
          seg: 10,
        }),
        t.box(0.2, 0.035, 0.08, e.olive, -1.25, 2.09, f + 0.08, {
          r: 0.015,
        }),
        t.box(0.26, 0.035, 0.38, e.black, -1.25, 1.65, f, {
          r: 0.01,
        }));
    }
    (t.tube([-1.13, 1.58, -2.35], [-1.13, 1.66, -1.51], 0.022, e.steelDark, 6),
      t.tube([-1.38, 1.58, -2.35], [-1.38, 1.66, -1.51], 0.022, e.steelDark, 6));
    for (let u of [-1, 1]) {
      for (let f of n)
        t.add(new TorusGeometry(0.835, 0.085, 8, 28, Math.PI), e.black, {
          pos: [u * 1.15, WHEEL_Y, f],
          rot: [0, Math.PI / 2, 0],
        });
      t.box(0.46, 0.44, 0.03, e.plastic, u * 1.17, 0.68, -2.35, {
        r: 0.02,
      });
    }
    for (let u of [-1, 1]) {
      t.box(0.055, 0.055, 4.92, e.black, u * 0.96, 3.125, 0.04, {
        r: 0.02,
      });
      for (let f of [-2.3, -1.2, -0.1, 1, 2.34])
        t.box(0.045, 0.16, 0.045, e.black, u * 0.94, 3.05, f, {
          r: 0.015,
        });
    }
    for (let u = 0; u < 9; u++) {
      let f = -2.36 + u * 0.6;
      t.box(1.96, 0.028, 0.05, e.black, 0, 3.15, f, {
        r: 0.012,
      });
    }
    (t.box(1, 0.28, 1.16, e.black, -0.4, 3.29, -1.62, {
      r: 0.05,
    }),
      t.box(0.98, 0.03, 1.1, e.steelDark, -0.4, 3.44, -1.62, {
        r: 0.015,
      }));
    for (let u of [-2, -1.62, -1.24])
      t.box(1.02, 0.05, 0.055, e.steel, -0.4, 3.3, u, {
        r: 0.01,
      });
    (t.box(0.42, 0.22, 0.74, e.olive, -0.94, 3.27, -2.66, {
      r: 0.04,
    }),
      t.cyl(0.14, 0.14, 1.46, e.creamDim, 0.38, 3.3, -2.02, {
        rot: [0, 0, Math.PI / 2],
        seg: 18,
      }),
      t.box(0.05, 0.11, 1.36, e.orange, 0.68, 3.2, -0.9, {
        r: 0.015,
      }),
      t.cyl(0.1, 0.1, 1.05, e.steelDark, -0.1, 3.24, -0.55, {
        rot: [Math.PI / 2, 0, 0],
        seg: 14,
      }),
      t.box(1.84, 0.15, 0.2, e.black, 0, 3.22, 2.64, {
        r: 0.045,
      }),
      t.box(0.05, 0.25, 0.05, e.black, -0.64, 3.1, 2.64, {
        r: 0.015,
      }),
      t.box(0.05, 0.25, 0.05, e.black, 0.64, 3.1, 2.64, {
        r: 0.015,
      }));
    for (let u = 0; u < 8; u++) {
      let f = -0.77 + u * 0.22;
      (t.cyl(0.079, 0.079, 0.15, e.black, f, 3.22, 2.69, {
        rot: [Math.PI / 2, 0, 0],
        seg: 18,
      }),
        t.cyl(0.061, 0.061, 0.025, e.lightRoof, f, 3.22, 2.775, {
          rot: [Math.PI / 2, 0, 0],
          seg: 18,
        }));
    }
    (t.sphere(0.3, e.snow, -0.52, 3.06, 0.6, {
      scale: [2.3, 0.14, 2.6],
      wSeg: 18,
      hSeg: 8,
    }),
      t.sphere(0.24, e.snow, 0.42, 3.065, 0.12, {
        scale: [2, 0.16, 1.5],
        wSeg: 16,
        hSeg: 8,
      }),
      t.sphere(0.2, e.snow, 0.5, 3.06, -0.84, {
        scale: [1.7, 0.14, 2.1],
        wSeg: 16,
        hSeg: 8,
      }),
      t.sphere(0.2, e.snow, 0, 3.045, 2.3, {
        scale: [3.8, 0.16, 1.2],
        wSeg: 18,
        hSeg: 8,
      }),
      t.sphere(0.14, e.snow, -0.64, 1.325, 3.19, {
        scale: [1.8, 0.35, 1.3],
        wSeg: 12,
        hSeg: 6,
      }),
      t.sphere(0.13, e.snow, 0.62, 1.33, 3.16, {
        scale: [1.7, 0.32, 1.2],
        wSeg: 12,
        hSeg: 6,
      }),
      t.sphere(0.11, e.snow, 0.02, 3.085, 2.38, {
        scale: [2, 0.3, 0.8],
        wSeg: 12,
        hSeg: 6,
      }));
    for (let u of [-1, 1])
      for (let f of [n[0], n[2]])
        t.sphere(0.17, e.snow, u * 1.15, 1.48, f - 0.05, {
          scale: [1, 0.35, 1.7],
          wSeg: 10,
          hSeg: 6,
        });
    t.box(1.12, 0.035, 1.5, e.cell, 0.3, 3.045, -1.95, {
      r: 0.01,
    });
    for (let u = 0; u < 5; u++) t.box(1.08, 0.01, 0.012, e.cellLine, 0.3, 3.066, -2.58 + u * 0.315);
    for (let u = 0; u < 4; u++) t.box(0.012, 0.01, 1.46, e.cellLine, -0.11 + u * 0.275, 3.066, -1.95);
    (t.box(0.56, 0.075, 0.56, e.creamDim, -0.35, 3.06, -0.32, {
      r: 0.035,
    }),
      t.box(0.5, 0.02, 0.5, e.black, -0.35, 3.102, -0.32, {
        r: 0.01,
      }),
      (this.staticGroup = t.finalize(this.body, {
        name: "truck-static",
        castShadow: !0,
        receiveShadow: !0,
      })),
      this._createContactShadow(),
      (this.wheelTemplate = buildWheelTemplate(e)));
    for (let u = 0; u < 3; u++)
      for (let f of [-1, 1]) {
        let x = makeWheelPivots(this.wheelTemplate);
        (x.pivot.position.set(f * WHEEL_TRACK_RATIO, WHEEL_Y, AXLE_Z[u]),
          (x.isFront = u === 0),
          (x.side = f),
          (x.baseY = WHEEL_Y),
          this.root.add(x.pivot),
          this.wheels.push(x));
      }
    this.spare = new Group();
    let i = new Group();
    for (let u of this.wheelTemplate.children) {
      let f = new Mesh(u.geometry, u.material);
      ((f.castShadow = !0), i.add(f));
    }
    ((i.rotation.y = Math.PI / 2),
      i.scale.setScalar(0.82),
      this.spare.add(i),
      this.spare.position.set(-0.48, 2.03, -2.86),
      this.body.add(this.spare),
      (this.decals = []));
    let s = makeSideStripeTexture(),
      a = makeDoorBadgeTexture(),
      o = makePlateTexture("SV 7806"),
      c = new MeshStandardMaterial({
        name: "side-decal",
        map: s,
        transparent: !0,
        roughness: 0.62,
        metalness: 0,
        envMapIntensity: 0.5,
        depthWrite: !1,
        polygonOffset: !0,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      l = new MeshStandardMaterial({
        name: "door-decal",
        map: a,
        transparent: !0,
        roughness: 0.6,
        metalness: 0,
        envMapIntensity: 0.5,
        depthWrite: !1,
        polygonOffset: !0,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      h = new MeshStandardMaterial({
        name: "plate",
        map: o,
        roughness: 0.45,
        metalness: 0.15,
        polygonOffset: !0,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      }),
      d = (u, f, x, g, m, y, v) => {
        let _ = new Mesh(new PlaneGeometry(f, x), u);
        return (
          _.position.set(g, m, y),
          (_.rotation.y = v),
          (_.castShadow = !1),
          this.body.add(_),
          this.decals.push(_),
          _
        );
      };
    (d(c, 2.25, 0.75, BOX_WIDTH / 2 + 0.009, 1.9, -0.92, Math.PI / 2),
      d(c, 2.25, 0.75, -(BOX_WIDTH / 2 + 0.009), 1.9, -0.92, -Math.PI / 2),
      d(l, 0.44, 0.44, CABIN_WIDTH / 2 + 0.01, 1.86, 1.96, Math.PI / 2),
      d(l, 0.44, 0.44, -(CABIN_WIDTH / 2 + 0.01), 1.86, 1.96, -Math.PI / 2),
      d(h, 0.5, 0.125, 0.66, 1.19, 3.277, 0),
      d(h, 0.42, 0.105, 0.37, 1.67, -2.756, Math.PI));
    let p = new MeshStandardMaterial({
      name: "rear-wordmark",
      map: makeWordmarkTexture(),
      transparent: !0,
      roughness: 0.62,
      metalness: 0,
      envMapIntensity: 0.5,
      depthWrite: !1,
      polygonOffset: !0,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    (d(p, 0.78, 0.122, 0.37, 1.89, -2.744, Math.PI),
      this._addWhip(-1.02, 3.11, -0.35, 1.35, -0.12),
      this._addWhip(1.01, 3.11, -2.45, 1.05, 0.18),
      this._addWhip(-1, 3.11, 0.9, 0.72, -0.2),
      this._addLights());
  }
  _addWhip(e, t, n, i, s) {
    let a = new Group(),
      o = new Vector3(e, t, n),
      c = this.M.black,
      l = new MeshBuilder();
    (l.tube([0, 0, 0], [s * 0.35, i * 0.55, 0], 0.011, c, 5),
      l.tube([s * 0.35, i * 0.55, 0], [s, i, 0], 0.009, c, 5),
      l.cyl(0.035, 0.045, 0.09, this.M.steelDark, 0, 0.03, 0, {
        seg: 10,
      }),
      l.finalize(a, {
        castShadow: !1,
        receiveShadow: !1,
        name: "whip",
      }));
    let h = new BufferGeometry(),
      d = new Float32Array([0, 0, 0, -0.5, 0.05, 0.02, -0.02, 0.2, 0]);
    (h.setAttribute("position", new BufferAttribute(d, 3)), h.setIndex([0, 1, 2]), h.computeVertexNormals());
    let p = new MeshStandardMaterial({
        name: "pennant",
        color: 14965276,
        roughness: 0.82,
        metalness: 0,
        side: DoubleSide,
        emissive: 4395776,
        emissiveIntensity: 0.3,
      }),
      u = new Mesh(h, p);
    (u.position.set(s, i - 0.18, 0),
      (u.castShadow = !1),
      a.add(u),
      a.position.copy(o),
      this.body.add(a),
      this.flags.push({
        group: a,
        flag: u,
        phase: Math.random() * TAU_DECALS,
        baseRot: -0.2 + Math.random() * 0.4,
      }));
  }
  _createContactShadow() {
    let { canvas: e, ctx: t } = makeCanvas(256, 256),
      n = t.createRadialGradient(128, 128, 8, 128, 128, 126);
    (n.addColorStop(0, "rgba(0,0,0,.95)"),
      n.addColorStop(0.42, "rgba(0,0,0,.72)"),
      n.addColorStop(0.74, "rgba(0,0,0,.28)"),
      n.addColorStop(1, "rgba(0,0,0,0)"),
      (t.fillStyle = n),
      t.fillRect(0, 0, 256, 256));
    let i = canvasTexture(e, {
        srgb: !1,
      }),
      s = 14,
      a = 26;
    this._shadowGrid = {
      nx: s,
      nz: a,
      hw: 2.55,
      hl: 4.5,
    };
    let o = new Float32Array((s + 1) * (a + 1) * 3),
      c = new Float32Array((s + 1) * (a + 1) * 2),
      l = [];
    for (let p = 0; p <= a; p++)
      for (let u = 0; u <= s; u++) {
        let f = p * (s + 1) + u;
        ((c[f * 2] = u / s), (c[f * 2 + 1] = p / a));
      }
    for (let p = 0; p < a; p++)
      for (let u = 0; u < s; u++) {
        let f = p * (s + 1) + u,
          x = f + 1,
          g = f + (s + 1),
          m = g + 1;
        l.push(f, g, x, x, g, m);
      }
    let h = new BufferGeometry();
    (h.setAttribute("position", new BufferAttribute(o, 3).setUsage(DynamicDrawUsage)),
      h.setAttribute("uv", new BufferAttribute(c, 2)),
      h.setIndex(l),
      (h.boundingSphere = new Sphere(new Vector3(), 1e6)));
    let d = new MeshBasicMaterial({
      map: i,
      transparent: !0,
      opacity: 0.84,
      depthWrite: !1,
      color: 0,
      polygonOffset: !0,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
      fog: !1,
    });
    ((this.contactShadow = new Mesh(h, d)),
      (this.contactShadow.frustumCulled = !1),
      (this.contactShadow.renderOrder = 2),
      this.scene.add(this.contactShadow));
  }
  _updateContactShadow(e, t, n) {
    let { nx: i, nz: s, hw: a, hl: o } = this._shadowGrid,
      c = this.contactShadow.geometry.attributes.position.array,
      l = Math.sin(n),
      h = Math.cos(n),
      d = Math.cos(n),
      p = -Math.sin(n),
      u = 0;
    for (let f = 0; f <= s; f++) {
      let x = ((f / s) * 2 - 1) * o + 0.05;
      for (let g = 0; g <= i; g++) {
        let m = ((g / i) * 2 - 1) * a,
          y = e + d * m + l * x,
          v = t + p * m + h * x;
        ((c[u++] = y), (c[u++] = this.terrain.heightAt(y, v) + 0.045), (c[u++] = v));
      }
    }
    this.contactShadow.geometry.attributes.position.needsUpdate = !0;
  }
  _addLights() {
    let e = this.M,
      t = radialGradientTexture(
        [
          [0, "rgba(255,255,255,1)"],
          [0.18, "rgba(255,255,255,.8)"],
          [0.48, "rgba(255,255,255,.22)"],
          [1, "rgba(255,255,255,0)"],
        ],
        128
      );
    ((this.glowGroup = new Group()), (this.glowGroup.name = "lamp-glows"), this.body.add(this.glowGroup));
    let n = (s, a, o, c, l, h, d, p) => {
      let u = glowSprite(s, a, 1, p);
      return (u.position.set(o, c, l), u.scale.set(h, d, 1), this.glowGroup.add(u), u);
    };
    (n(t, new Color(1, 0.78, 0.5), 0.83, 1.86, 3.22, 1.9, 1.9, 0.56),
      n(t, new Color(1, 0.78, 0.5), -0.83, 1.86, 3.22, 1.9, 1.9, 0.56));
    for (let s = 0; s < 8; s++) n(t, new Color(1, 0.8, 0.52), -0.77 + s * 0.22, 3.22, 2.8, 0.9, 0.9, 0.38);
    (n(t, new Color(1, 0.55, 0.2), 0.46, 1.34, 3.38, 0.9, 0.9, 0.42),
      n(t, new Color(1, 0.55, 0.2), -0.46, 1.34, 3.38, 0.9, 0.9, 0.42),
      n(t, new Color(1, 0.09, 0.04), 1.01, 1.82, -2.84, 1.15, 1.4, 0.6),
      n(t, new Color(1, 0.09, 0.04), -1.01, 1.82, -2.84, 1.15, 1.4, 0.6),
      n(t, new Color(1, 0.36, 0.08), 1.01, 1.57, -2.84, 0.62, 0.62, 0.45),
      n(t, new Color(1, 0.36, 0.08), -1.01, 1.57, -2.84, 0.62, 0.62, 0.45),
      n(t, new Color(1, 0.78, 0.5), 0.06, 2.9, -2.83, 1.55, 0.5, 0.6),
      n(t, new Color(1, 0.45, 0.12), -1.15, 2.7, -2.55, 0.7, 0.7, 0.4),
      n(t, new Color(1, 0.45, 0.12), 1.15, 2.7, -2.55, 0.7, 0.7, 0.4),
      (this.spots = []));
    let i = (s, a, o, c, l, h, d) => {
      let p = new SpotLight(o, c, d, l, h, 1.35);
      return (
        p.position.set(...s),
        p.target.position.set(...a),
        (p.castShadow = !1),
        this.body.add(p),
        this.body.add(p.target),
        this.spots.push({
          light: p,
          intensity: c,
          targetPos: a,
        }),
        p
      );
    };
    (i([0.83, 1.9, 3.72], [0.9, 0, 28], 16768948, 90, 0.4, 0.72, 95),
      i([-0.83, 1.9, 3.72], [-0.9, 0, 28], 16768948, 90, 0.4, 0.72, 95),
      i([0, 3.34, 3.05], [0, 0.1, 30], 16769718, 85, 0.5, 0.85, 110),
      (this.cabinLight = new PointLight(16751442, 2.2, 3.4, 2)),
      this.cabinLight.position.set(0, 2.72, 2.25),
      this.body.add(this.cabinLight),
      (this.lightMaterials = {
        lenses: [e.lightWhite, e.lightRoof, e.lightRed, e.lightAmber],
        glowTex: t,
      }));
  }
  place(e, t, n) {
    let i = Math.sin(n),
      s = Math.cos(n),
      a = Math.cos(n),
      o = -Math.sin(n),
      c = this.terrain.heightAt(e + i * 2.1, t + s * 2.1),
      l = this.terrain.heightAt(e - i * 1.74, t - s * 1.74),
      h = this.terrain.heightAt(e + a * 1.17, t + o * 1.17),
      d = this.terrain.heightAt(e - a * 1.17, t - o * 1.17),
      p = (c - l) / (2.1 + 1.74),
      u = (h - d) / 2.34,
      f = this._tmpNormal.set(-(i * p + a * u), 1, -(s * p + o * u)).normalize(),
      x = (c + l + h + d) * 0.25 - 0.015;
    this.root.position.set(e, x, t);
    let g = new Vector3(i, 0, s);
    g.addScaledVector(f, -g.dot(f)).normalize();
    let m = new Vector3().crossVectors(f, g).normalize(),
      y = new Matrix4().makeBasis(m, f, g);
    (this.root.quaternion.setFromRotationMatrix(y),
      this.contactShadow && this._updateContactShadow(e, t, n),
      (this.x = e),
      (this.z = t),
      (this.heading = n));
  }
  setLights(e) {
    this.lightsOn = e;
    for (let t of this.spots) t.light.intensity = e ? t.intensity : 0;
    this.glowGroup.visible = e;
    for (let t of this.lightMaterials.lenses)
      (t.userData.baseColor || (t.userData.baseColor = t.color.clone()),
        e ? t.color.copy(t.userData.baseColor) : t.color.setRGB(0.035, 0.04, 0.045));
    ((this.M.glassWarm.emissiveIntensity = e ? 0.78 : 0.04), (this.cabinLight.intensity = e ? 2.2 : 0));
  }
  setNight(e) {
    this.night = e;
  }
  update(e, { time: t, speed: n, steerAngle: i, throttle: s = 0, braking: a = 0, slip: o = 0 }) {
    this.time = t;
    let c = Math.abs(n) > 0.12,
      l = c ? Math.sin(t * 7.3 + this.z * 0.11) * 0.003 * Math.min(1, Math.abs(n) / 8) + (s > 0.04 ? -0.006 : 0) : 0,
      h = c ? clamp(-i * Math.min(Math.abs(n) / 24, 1) * 0.16, -0.11, 0.11) : 0,
      d = c ? (a > 0.04 ? 0.018 : 0) - (s > 0.04 ? 0.012 * Math.min(1, Math.abs(n) / 10 + 0.3) : 0) - o * 0.006 : 0;
    (c
      ? ((this.bob = damp(this.bob, l, 5, e)),
        (this.lean = damp(this.lean, h, 3, e)),
        (this.visualPitch = damp(this.visualPitch, d, 4, e)))
      : ((this.bob = damp(this.bob, 0, 14, e)),
        (this.lean = damp(this.lean, 0, 14, e)),
        (this.visualPitch = damp(this.visualPitch, 0, 14, e)),
        Math.abs(this.bob) < 15e-5 && (this.bob = 0),
        Math.abs(this.lean) < 25e-5 && (this.lean = 0),
        Math.abs(this.visualPitch) < 25e-5 && (this.visualPitch = 0)),
      (this.body.position.y = this.bob),
      (this.body.rotation.z = this.lean),
      (this.body.rotation.x = this.visualPitch));
    let p = (n / WHEEL_RADIUS) * e;
    for (let f of this.wheels)
      ((f.spin.rotation.x += p * (f.isFront ? 1 : 1 + o * 0.35)), f.isFront && (f.pivot.rotation.y = i));
    for (let f of this.flags)
      ((f.flag.rotation.y = f.baseRot + Math.sin(t * 3.2 + f.phase) * 0.35 + Math.sin(t * 7.7 + f.phase * 2.1) * 0.12),
        (f.flag.rotation.z = Math.sin(t * 2.3 + f.phase) * 0.08));
    let u = 0.94 + Math.sin(t * 17) * 0.025 + Math.sin(t * 5.3) * 0.02;
    for (let f of this.spots) this.lightsOn && (f.light.intensity = f.intensity * u * (this.night ? 2 : 1));
  }
};

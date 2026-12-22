import * as THREE from 'three';
// The jet that answers the air strike call: a swept twin-engine fighter that crosses the target once, low and very fast.
const SPEED = 205, HIGH = 62, LEAD = 2.35; // m/s, metres above the target, seconds from the call to passing over it
export class Jet {
  constructor(engine) {
    this.root = new THREE.Group(); this.root.visible = false; this.t = 9; const skin = engine.setup(new THREE.MeshStandardMaterial({ color: 0x5d646b, roughness: 0.46, metalness: 0.35, side: THREE.DoubleSide }), 'jet'), dark = engine.setup(new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.12, metalness: 0.6 }), 'jet'), hot = engine.setup(new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 5.2, 1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 'jetfire');
    const add = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = m !== hot; o.frustumCulled = false; this.root.add(o); return o; };
    // nose at +z; the body is a lathe squashed a little flat
    const prof = [[0.01, 9.2], [0.16, 8.6], [0.42, 7.2], [0.7, 5.4], [0.92, 3.2], [1.0, 0.5], [1.02, -3], [0.95, -6], [0.78, -7.6]].map(([r, z]) => new THREE.Vector2(r, z)); const body = new THREE.LatheGeometry(prof, 20); body.rotateX(Math.PI / 2); body.scale(1.15, 0.86, 1); add(body, skin);
    const plate = (pts, th) => { const s = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: 0.05, bevelThickness: th * 0.45, bevelSegments: 1 }); g.rotateX(Math.PI / 2); g.translate(0, th / 2, 0); return g; };
    for (const s of [-1, 1]) {
      add(plate([[s * 0.8, 3.4], [s * 5.9, -3.1], [s * 5.9, -4.5], [s * 0.8, -5.0]], 0.1), skin, 0, 0.05, 0); add(plate([[s * 0.8, -5.6], [s * 3.1, -8.1], [s * 3.1, -9.1], [s * 0.8, -8.4]], 0.08), skin); // wing, tailplane
      const fin = plate([[0, -4.6], [2.7, -7.7], [2.7, -8.7], [0, -7.9]], 0.08); fin.rotateZ(Math.PI / 2 - s * 0.24); add(fin, skin, s * 0.95, 0.35, 0); // canted fins
      const intake = new THREE.BoxGeometry(0.95, 0.95, 6.5); add(intake, skin, s * 1.25, -0.2, -0.9); add(new THREE.BoxGeometry(0.8, 0.78, 0.1), dark, s * 1.25, -0.2, 2.36);
      const noz = new THREE.CylinderGeometry(0.52, 0.66, 1.7, 18, 1, true); noz.rotateX(-Math.PI / 2); add(noz, dark, s * 0.72, -0.05, -8.1); const fl = new THREE.ConeGeometry(0.42, 6.2, 16, 1, true); fl.rotateX(-Math.PI / 2); add(fl, hot, s * 0.72, -0.05, -11.7);
      for (const x of [2.6, 3.9]) { const m = new THREE.CapsuleGeometry(0.13, 2.4, 4, 8); m.rotateX(Math.PI / 2); add(m, skin, s * x, -0.34, -1.9); }
    }
    const can = new THREE.SphereGeometry(1, 18, 12); can.scale(0.52, 0.55, 1.9); add(can, dark, 0, 0.62, 4.5); engine.scene.add(this.root); this.p = new THREE.Vector3(); this.d = new THREE.Vector3();
  }
  go(e) { this.t = -LEAD; this.p.set(e.x, Math.max(e.y, 0) + HIGH, e.z); this.d.set(e.dx, 0, e.dz); this.root.rotation.set(0, Math.atan2(e.dx, e.dz), 0, 'YXZ'); this.root.visible = true; }
  /** Returns true while it is close enough to shake things. */
  step(dt) { if (!this.root.visible) return false; this.t += dt; const u = this.t, climb = Math.max(0, u - 0.15); this.root.position.copy(this.p).addScaledVector(this.d, u * SPEED); this.root.position.y += climb * climb * 34 + Math.max(0, -u) * 9; this.root.rotation.x = 0.045 - Math.min(0.75, climb * 0.5); this.root.rotation.z = Math.min(1.2, climb * 0.7); if (u > 4.5) this.root.visible = false; return Math.abs(u) < 0.5; }
}

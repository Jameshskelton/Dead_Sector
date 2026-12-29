import * as T from 'three';

// PS2-era portable receiver: worn green-grey plastic, analog dial,
// speaker grille, antenna and handle. Built from primitives so it reads
// in silhouette at hip height, with a canvas display that redraws only
// when the tuning/signal/battery state changes.

const mat = (color: number, roughness = 0.8, metalness = 0.05) =>
  new T.MeshStandardMaterial({ color, roughness, metalness });

export class RadioModel extends T.Group {
  private displayCanvas = document.createElement('canvas');
  private displayTexture: T.CanvasTexture;
  private displayMesh: T.Mesh;
  private dial: T.Mesh;
  private sigLed: T.MeshStandardMaterial;
  private batLed: T.MeshStandardMaterial;
  private lastDraw = '';

  constructor() {
    super();
    const housing = new T.Mesh(new T.BoxGeometry(0.36, 0.2, 0.07), mat(0x4a5248, 0.85));
    housing.position.set(0, 0, 0);
    this.add(housing);
    // Front plate, slightly lighter and worn.
    const plate = new T.Mesh(new T.BoxGeometry(0.34, 0.18, 0.012), mat(0x5c665c, 0.78));
    plate.position.set(0, 0, -0.04);
    this.add(plate);
    // Analog frequency display (canvas).
    this.displayCanvas.width = 256; this.displayCanvas.height = 64;
    this.displayTexture = new T.CanvasTexture(this.displayCanvas);
    this.displayTexture.colorSpace = T.SRGBColorSpace;
    this.displayMesh = new T.Mesh(new T.PlaneGeometry(0.2, 0.05),
      new T.MeshBasicMaterial({ map: this.displayTexture }));
    this.displayMesh.position.set(-0.05, 0.055, -0.048);
    this.add(this.displayMesh);
    // Tuning dial: knurled knob on the right, rotates with frequency.
    const dialBase = new T.Mesh(new T.CylinderGeometry(0.032, 0.032, 0.016, 16), mat(0x2c2f2c, 0.6, 0.3));
    dialBase.rotation.x = Math.PI / 2;
    dialBase.position.set(0.115, 0.055, -0.048);
    this.add(dialBase);
    this.dial = new T.Mesh(new T.CylinderGeometry(0.026, 0.026, 0.02, 16), mat(0x8a2f26, 0.55, 0.2));
    this.dial.rotation.x = Math.PI / 2;
    this.dial.position.set(0.115, 0.055, -0.055);
    this.add(this.dial);
    const marker = new T.Mesh(new T.BoxGeometry(0.006, 0.02, 0.004), mat(0xf2e8c8, 0.4));
    marker.position.set(0, 0.018, -0.012);
    this.dial.add(marker);
    // Speaker grille: dot pattern on the left.
    const grilleCanvas = document.createElement('canvas');
    grilleCanvas.width = 128; grilleCanvas.height = 128;
    const g = grilleCanvas.getContext('2d')!;
    g.fillStyle = '#232624'; g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#0c0d0c';
    for (let y = 10; y < 120; y += 14) for (let x = 10; x < 120; x += 14) {
      g.beginPath(); g.arc(x, y, 4.5, 0, Math.PI * 2); g.fill();
    }
    const grilleTex = new T.CanvasTexture(grilleCanvas);
    grilleTex.colorSpace = T.SRGBColorSpace;
    const grille = new T.Mesh(new T.PlaneGeometry(0.11, 0.11),
      new T.MeshStandardMaterial({ map: grilleTex, roughness: 0.9 }));
    grille.position.set(-0.085, -0.045, -0.048);
    this.add(grille);
    // Signal + battery LEDs.
    const led = (x: number, y: number) => {
      const m = new T.MeshStandardMaterial({ color: 0x221111, emissive: 0x000000, roughness: 0.3 });
      const s = new T.Mesh(new T.SphereGeometry(0.006, 10, 8), m);
      s.position.set(x, y, -0.047);
      this.add(s);
      return m;
    };
    this.sigLed = led(0.045, 0.055);
    this.batLed = led(0.075, 0.055);
    // Carry handle and telescopic antenna.
    const handle = new T.Mesh(new T.BoxGeometry(0.2, 0.018, 0.02), mat(0x2c2f2c, 0.7));
    handle.position.set(-0.03, 0.115, 0);
    this.add(handle);
    const antenna = new T.Mesh(new T.CylinderGeometry(0.003, 0.004, 0.3, 6), mat(0x9aa0a0, 0.35, 0.8));
    antenna.position.set(0.14, 0.2, 0);
    antenna.rotation.z = -0.18;
    this.add(antenna);
    const tip = new T.Mesh(new T.SphereGeometry(0.008, 10, 8), mat(0x8a2f26, 0.4, 0.3));
    tip.position.set(0.168, 0.348, 0);
    this.add(tip);
    this.drawDisplay(101.3, 0, 100);
  }

  /** Redraw the analog display; throttled by the caller via `now`. */
  setDisplay(mhz: number, signal: number, battery: number, _now: number): void {
    const key = mhz.toFixed(2) + '|' + signal.toFixed(2) + '|' + Math.round(battery);
    if (key === this.lastDraw) return;
    this.lastDraw = key;
    this.drawDisplay(mhz, signal, battery);
    this.dial.rotation.z = -((mhz - 87.5) / 45.5) * Math.PI * 1.4;
    this.sigLed.emissive.setHex(signal > 0.6 ? 0x39ff6a : signal > 0.3 ? 0xffc23a : 0xff4030);
    this.batLed.emissive.setHex(battery < 20 ? 0xff4030 : 0x39ff6a);
    this.displayTexture.needsUpdate = true;
  }

  private drawDisplay(mhz: number, signal: number, battery: number): void {
    const c = this.displayCanvas.getContext('2d')!;
    c.fillStyle = '#141a12'; c.fillRect(0, 0, 256, 64);
    c.strokeStyle = '#7d8a72'; c.lineWidth = 1;
    for (let i = 0; i <= 10; i++) {
      const x = 12 + i * 23.2;
      c.beginPath(); c.moveTo(x, 46); c.lineTo(x, i % 2 ? 52 : 58); c.stroke();
    }
    const nx = 12 + ((mhz - 87.5) / 45.5) * 232;
    c.strokeStyle = '#ff5040'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(nx, 12); c.lineTo(nx, 50); c.stroke();
    c.fillStyle = '#cfe3b0'; c.font = 'bold 20px monospace';
    c.fillText(mhz.toFixed(2) + ' MHz', 12, 24);
    c.font = '11px monospace';
    c.fillStyle = signal > 0.35 ? '#7dff9a' : '#ff7a6a';
    c.fillText('SIG ' + Math.round(signal * 100) + '%', 150, 24);
    c.fillStyle = battery < 20 ? '#ff7a6a' : '#cfe3b0';
    c.fillText('BAT ' + Math.round(battery) + '%', 150, 40);
    // Scratched frequency markings.
    c.fillStyle = 'rgba(207,227,176,.35)';
    c.fillRect(30, 56, 18, 1); c.fillRect(120, 56, 12, 1);
  }

  dispose(): void {
    this.displayTexture.dispose();
    this.traverse(o => {
      const mesh = o as T.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const m = mesh.material as T.Material | T.Material[] | undefined;
      if(m && !Array.isArray(m) && 'map' in m && m.map instanceof T.Texture && m.map!==this.displayTexture)m.map.dispose();
      if (Array.isArray(m)) m.forEach(x => x.dispose()); else m?.dispose();
    });
  }
}

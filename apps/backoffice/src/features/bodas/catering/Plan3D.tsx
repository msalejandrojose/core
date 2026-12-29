import { Maximize, Minus, Plus } from 'lucide-react';
import {
  useEffect,
  useImperativeHandle,
  useRef,
  type PointerEvent,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { SeatGuest, Table } from './api';
import {
  chairs,
  clampPos,
  NEED_COLOR,
  needOf,
  PLAN_H,
  PLAN_W,
  seatPositions,
  tableSize,
  underMin,
  type Need,
  type PlanHit,
  type PlanProps,
} from './plan';

// El salón en 3D. Se carga aparte (three pesa) y solo se dibuja cuando algo
// cambia: no hay un bucle gastando batería con el plano quieto.

const TABLE_H = 0.75;
const MAX_DISTANCE = 70;
/** Desde dónde se mira el salón al abrirlo. */
const HOME = new THREE.Vector3(7, 19, 22).normalize();

/** Cualquier color de CSS (también oklch) a uno de three. */
function cssColor(el: HTMLElement, name: string) {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.fillStyle = getComputedStyle(el).getPropertyValue(name).trim();
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(
    r / 255,
    g / 255,
    b / 255,
    THREE.SRGBColorSpace,
  );
}

function woodTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  for (let i = 0; i < 16; i++) {
    x.fillStyle = `hsl(30 30% ${81 + ((i * 7) % 5)}%)`;
    x.fillRect(0, i * 32, 512, 32);
    x.fillStyle = 'rgb(120 90 60 / .16)';
    x.fillRect(0, i * 32, 512, 1);
    x.fillRect((i * 197) % 512, i * 32, 1, 32);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 3);
  t.anisotropy = 4;
  return t;
}

/** Lo que se ha tocado: va en `userData` de cada pieza. */
type Target = PlanHit;

class Room {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.5, 200);
  readonly renderer: THREE.WebGLRenderer;
  readonly controls: OrbitControls;
  readonly tables = new Map<string, THREE.Group>();
  /** Recoloca los rótulos sobre las mesas en cada dibujo. */
  onDraw = () => {};
  private readonly ray = new THREE.Raycaster();
  private readonly floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly accent: THREE.Color;
  private readonly people: Record<Need, THREE.Material>;
  private readonly chair = new THREE.MeshStandardMaterial({ color: 0xf4efe9 });
  private readonly green = new THREE.MeshStandardMaterial({ color: 0x7d9a78 });
  private readonly petals = new THREE.MeshStandardMaterial({ color: 0xe9b9c6 });
  private readonly geo = {
    seat: new THREE.BoxGeometry(0.42, 0.06, 0.42),
    back: new THREE.BoxGeometry(0.42, 0.5, 0.05),
    body: new THREE.CylinderGeometry(0.15, 0.2, 0.55, 14),
    head: new THREE.SphereGeometry(0.15, 14, 12),
    // Quien tiene una alergia grave lleva además un aro: no todo el mundo
    // distingue el rojo del ciruela.
    ring: new THREE.TorusGeometry(0.24, 0.035, 8, 24),
    leaves: new THREE.CylinderGeometry(0.16, 0.1, 0.16, 10),
    petals: new THREE.SphereGeometry(0.15, 12, 8),
  };
  private frame = 0;
  /** Ya se ha encuadrado una vez: desde ahí manda quien mira. */
  private framed = false;
  private readonly host: HTMLElement;

  constructor(host: HTMLElement) {
    this.host = host;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    const el = this.renderer.domElement;
    el.className = 'absolute inset-0 block size-full touch-none';
    host.prepend(el);

    this.accent = cssColor(host, '--primary');
    const person = (name: string) =>
      new THREE.MeshStandardMaterial({
        color: cssColor(host, name),
        roughness: 0.55,
      });
    this.people = {
      none: person('--primary'),
      diet: new THREE.MeshStandardMaterial({
        color: NEED_COLOR.diet,
        roughness: 0.5,
      }),
      severe: new THREE.MeshStandardMaterial({
        color: NEED_COLOR.severe,
        roughness: 0.5,
      }),
    };

    this.scene.add(new THREE.HemisphereLight(0xfffaf4, 0xc8b8a8, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(-12, 22, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, {
      left: -20,
      right: 20,
      top: 18,
      bottom: -18,
      near: 1,
      far: 60,
    });
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(PLAN_W, PLAN_H),
      new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    const wall = new THREE.MeshStandardMaterial({ color: 0xefe8e1 });
    const addWall = (x: number, z: number, w: number, d: number, h: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
      m.position.set(x, h / 2, z);
      m.castShadow = m.receiveShadow = true;
      this.scene.add(m);
    };
    addWall(0, -PLAN_H / 2, PLAN_W + 0.3, 0.3, 1.4);
    addWall(-PLAN_W / 2, 0, 0.3, PLAN_H, 1.4);
    addWall(PLAN_W / 2, 0, 0.3, PLAN_H, 0.25);
    addWall(0, PLAN_H / 2, PLAN_W + 0.3, 0.3, 0.25);

    this.controls = new OrbitControls(this.camera, el);
    Object.assign(this.controls, {
      minDistance: 6,
      maxDistance: MAX_DISTANCE,
      maxPolarAngle: 1.4,
      enableZoom: false,
    });
    this.controls.addEventListener('change', () => this.draw());
  }

  /** Encuadra todas las mesas, sea cual sea la forma de la pantalla. */
  home() {
    const box = new THREE.Box3();
    for (const g of this.tables.values()) box.expandByObject(g);
    if (box.isEmpty())
      box.set(
        new THREE.Vector3(-PLAN_W / 2, 0, -PLAN_H / 2),
        new THREE.Vector3(PLAN_W / 2, 0, PLAN_H / 2),
      );
    // Sitio para los rótulos y para no quedar pegado con una sola mesa.
    box.expandByVector(new THREE.Vector3(0.8, 0.8, 0.8));
    const target = box.getCenter(new THREE.Vector3()).setY(0);
    const corners = [box.min.x, box.max.x].flatMap((x) =>
      [box.min.y, box.max.y].flatMap((y) =>
        [box.min.z, box.max.z].map((z) => new THREE.Vector3(x, y, z)),
      ),
    );
    const inView = () =>
      corners.every((c) => {
        const p = c.clone().project(this.camera);
        return Math.abs(p.x) < 0.97 && Math.abs(p.y) < 0.95;
      });
    for (let d = 12; d <= MAX_DISTANCE; d++) {
      this.camera.position.copy(HOME).multiplyScalar(d).add(target);
      this.camera.lookAt(target);
      this.camera.updateMatrixWorld();
      if (inView()) break;
    }
    this.controls.target.copy(target);
    this.controls.update();
    this.draw();
  }

  /** El primer encuadre necesita saber el tamaño y las mesas. */
  private frameOnce() {
    if (this.framed || !this.tables.size || !this.host.clientWidth) return;
    this.framed = true;
    this.home();
  }

  zoom(factor: number) {
    const { target } = this.controls;
    const v = this.camera.position.clone().sub(target);
    v.setLength(Math.max(6, Math.min(MAX_DISTANCE, v.length() * factor)));
    this.camera.position.copy(target).add(v);
    this.controls.update();
    this.draw();
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.frameOnce();
    this.draw();
  }

  draw() {
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.renderer.render(this.scene, this.camera);
      this.onDraw();
    });
  }

  setTables(tables: Table[], byTable: Map<string, SeatGuest[]>) {
    this.clearTables();
    for (const t of tables) {
      const g = this.buildTable(t, byTable.get(t.id) ?? []);
      this.tables.set(t.id, g);
      this.scene.add(g);
    }
    this.frameOnce();
    this.draw();
  }

  place(id: string, posX: number, posY: number) {
    this.tables.get(id)?.position.set(posX - PLAN_W / 2, 0, posY - PLAN_H / 2);
    this.draw();
  }

  /** Marca las mesas elegidas; `strong`, sobre la que se va a soltar. */
  highlight(on: (id: string) => boolean, strong: string | null) {
    for (const [id, g] of this.tables) {
      const m = (g.userData.top as THREE.Mesh)
        .material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = id === strong ? 0.75 : on(id) ? 0.4 : 0;
    }
    this.draw();
  }

  pick(clientX: number, clientY: number): Target | null {
    if (!this.aim(clientX, clientY)) return null;
    const hit = this.ray
      .intersectObjects([...this.tables.values()], true)
      .find((h) => h.object.userData.tableId);
    return hit ? (hit.object.userData as Target) : null;
  }

  /** Punto del suelo, en metros del plano. */
  floorAt(clientX: number, clientY: number) {
    this.aim(clientX, clientY);
    const p = this.ray.ray.intersectPlane(this.floor, new THREE.Vector3());
    return p && { x: p.x + PLAN_W / 2, y: p.z + PLAN_H / 2 };
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.controls.dispose();
    this.clearTables();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      const m = o.material as THREE.MeshStandardMaterial;
      m.map?.dispose();
      m.dispose();
    });
    Object.values(this.geo).forEach((g) => g.dispose());
    [
      ...Object.values(this.people),
      this.chair,
      this.green,
      this.petals,
    ].forEach((m) => m.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private aim(clientX: number, clientY: number) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const x = (clientX - r.left) / r.width;
    const y = (clientY - r.top) / r.height;
    this.ray.setFromCamera(
      new THREE.Vector2(x * 2 - 1, 1 - y * 2),
      this.camera,
    );
    return x >= 0 && x <= 1 && y >= 0 && y <= 1;
  }

  private clearTables() {
    for (const g of this.tables.values()) {
      const top = g.userData.top as THREE.Mesh;
      top.geometry.dispose();
      (top.material as THREE.Material).dispose();
      this.scene.remove(g);
    }
    this.tables.clear();
  }

  private buildTable(t: Table, guests: SeatGuest[]) {
    const g = new THREE.Group();
    g.position.set(t.posX - PLAN_W / 2, 0, t.posY - PLAN_H / 2);
    // En el plano 2D el giro va en el sentido del reloj.
    g.rotation.y = -THREE.MathUtils.degToRad(t.rotation);
    const add = (
      parent: THREE.Object3D,
      geometry: THREE.BufferGeometry,
      material: THREE.Material,
      y: number,
      guestId: string | null = null,
      x = 0,
    ) => {
      const m = new THREE.Mesh(geometry, material);
      m.position.set(x, y, 0);
      m.castShadow = m.receiveShadow = true;
      m.userData = { tableId: t.id, guestId } satisfies Target;
      parent.add(m);
      return m;
    };

    const { w, h } = tableSize(t);
    g.userData.top = add(
      g,
      t.shape === 'ROUND'
        ? new THREE.CylinderGeometry(w / 2, w / 2 + 0.05, TABLE_H, 40)
        : new THREE.BoxGeometry(w, TABLE_H, h),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.9,
        emissive: this.accent,
        emissiveIntensity: 0,
      }),
      TABLE_H / 2,
    );
    const centres =
      t.shape === 'ROUND' || t.shape === 'SQUARE' ? [0] : [-w / 3, 0, w / 3];
    for (const x of centres) {
      add(g, this.geo.leaves, this.green, TABLE_H + 0.08, null, x);
      add(g, this.geo.petals, this.petals, TABLE_H + 0.22, null, x);
    }

    const seated = chairs(t, guests);
    seatPositions(t).forEach((s, i) => {
      const guest = seated[i];
      const id = guest?.id ?? null;
      const chair = new THREE.Group();
      chair.position.set(s.x, 0, s.y);
      chair.rotation.y = Math.atan2(s.nx, s.ny);
      add(chair, this.geo.seat, this.chair, 0.45, id);
      add(chair, this.geo.back, this.chair, 0.72, id).position.z = 0.2;
      if (guest) {
        const need = needOf(guest);
        add(chair, this.geo.body, this.people[need], 0.76, id);
        add(chair, this.geo.head, this.people[need], 1.18, id);
        if (need === 'severe')
          add(chair, this.geo.ring, this.people.severe, 1.45, id).rotation.x =
            Math.PI / 2;
      }
      g.add(chair);
    });
    return g;
  }
}

export default function Plan3D({
  ref,
  tables,
  byTable,
  selectedId,
  overId,
  placing,
  canEdit,
  onSelect,
  onMove,
  onGuestDown,
  onHover,
  onUnsupported,
}: PlanProps & { onUnsupported: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const room = useRef<Room | null>(null);
  const labels = useRef(new Map<string, HTMLDivElement>());
  const drag = useRef<{
    id: string | null;
    dx: number;
    dy: number;
    x0: number;
    y0: number;
    at: { x: number; y: number } | null;
  } | null>(null);
  const unsupported = useRef(onUnsupported);

  useEffect(() => {
    const el = host.current!;
    let r: Room;
    try {
      r = new Room(el);
    } catch {
      unsupported.current();
      return;
    }
    room.current = r;
    const v = new THREE.Vector3();
    r.onDraw = () => {
      for (const [id, label] of labels.current) {
        const g = r.tables.get(id);
        if (!g) continue;
        v.set(g.position.x, 1.75, g.position.z).project(r.camera);
        const x = ((v.x + 1) / 2) * el.clientWidth;
        const y = ((1 - v.y) / 2) * el.clientHeight;
        label.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
        label.style.visibility = v.z < 1 ? 'visible' : 'hidden';
      }
    };
    r.resize();
    const watch = new ResizeObserver(() => r.resize());
    watch.observe(el);
    return () => {
      watch.disconnect();
      r.dispose();
      room.current = null;
    };
  }, []);

  useEffect(() => {
    room.current?.setTables(tables, byTable);
  }, [tables, byTable]);

  useEffect(() => {
    room.current?.highlight((id) => placing || id === selectedId, overId);
  }, [tables, byTable, selectedId, overId, placing]);

  useImperativeHandle(ref, () => ({
    hit: (x, y) => room.current?.pick(x, y) ?? null,
  }));

  // En captura: hay que decidir si se gira la cámara antes que OrbitControls.
  function down(e: PointerEvent<HTMLDivElement>) {
    const r = room.current;
    if (!r || e.target !== r.renderer.domElement) return;
    // La rueda acerca solo después de tocar el plano; si no, secuestra el
    // desplazamiento de la página.
    r.controls.enableZoom = true;
    if (!e.isPrimary) {
      // Segundo dedo: es un gesto de la cámara.
      cancel();
      return;
    }
    const hit = e.button === 0 ? r.pick(e.clientX, e.clientY) : null;
    const mine = hit && canEdit && !placing;
    r.controls.enabled = !mine;
    if (mine && hit.guestId) {
      onGuestDown(hit.guestId, hit.tableId, e);
      return;
    }
    const t = hit && tables.find((x) => x.id === hit.tableId);
    const p = t && r.floorAt(e.clientX, e.clientY);
    drag.current = {
      id: hit?.tableId ?? null,
      dx: p ? p.x - t.posX : 0,
      dy: p ? p.y - t.posY : 0,
      x0: e.clientX,
      y0: e.clientY,
      at: null,
    };
    if (mine) e.currentTarget.setPointerCapture(e.pointerId);
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const r = room.current;
    if (!r) return;
    const d = drag.current;
    if (!d) {
      if (e.pointerType !== 'mouse' || e.buttons) return;
      const hit =
        e.target === r.renderer.domElement
          ? r.pick(e.clientX, e.clientY)
          : null;
      e.currentTarget.style.cursor = hit ? 'pointer' : 'grab';
      onHover(
        hit?.guestId
          ? { guestId: hit.guestId, x: e.clientX, y: e.clientY }
          : null,
      );
      return;
    }
    if (!d.id || !canEdit || placing) return;
    if (!d.at && Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) return;
    const p = r.floorAt(e.clientX, e.clientY);
    if (!p) return;
    d.at = clampPos(p.x - d.dx, p.y - d.dy);
    r.place(d.id, d.at.x, d.at.y);
  }

  function up(e: PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d?.id) return;
    if (d.at) onMove(d.id, d.at.x, d.at.y);
    else if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 5) onSelect(d.id);
  }

  function cancel() {
    const d = drag.current;
    drag.current = null;
    const t = d?.at && tables.find((x) => x.id === d.id);
    if (t) room.current?.place(t.id, t.posX, t.posY);
  }

  return (
    <div
      ref={host}
      role="group"
      aria-label="Plano de mesas en 3D"
      className="bg-secondary relative h-[420px] overflow-hidden rounded-xl border select-none sm:h-[560px]"
      onPointerDownCapture={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={cancel}
      onPointerLeave={() => {
        onHover(null);
        if (room.current) room.current.controls.enableZoom = false;
      }}
    >
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {tables.map((t) => {
          const n = byTable.get(t.id)?.length ?? 0;
          const on = t.id === selectedId || t.id === overId;
          return (
            <div
              key={t.id}
              ref={(el) => {
                if (el) labels.current.set(t.id, el);
                else labels.current.delete(t.id);
              }}
              className={cn(
                'absolute top-0 left-0 rounded-lg px-2 py-0.5 text-xs font-bold whitespace-nowrap shadow-sm',
                on
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-foreground',
              )}
            >
              {t.name}{' '}
              <span
                className={cn(
                  'font-semibold',
                  !on &&
                    (n >= t.seats
                      ? 'text-success'
                      : underMin(t, n)
                        ? 'text-warning'
                        : 'text-muted-foreground'),
                )}
              >
                {n}/{t.seats}
              </span>
              {t.freeSeating && (
                <span className="font-semibold"> · sitio libre</span>
              )}
            </div>
          );
        })}
      </div>
      <div className="absolute right-3 bottom-3 flex flex-col gap-1.5">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Acercar"
          onClick={() => room.current?.zoom(0.8)}
        >
          <Plus />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Alejar"
          onClick={() => room.current?.zoom(1.25)}
        >
          <Minus />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label="Ver todo el salón"
          onClick={() => room.current?.home()}
        >
          <Maximize />
        </Button>
      </div>
    </div>
  );
}

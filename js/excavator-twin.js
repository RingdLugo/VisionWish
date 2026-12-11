const THREE_MODULE = "https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.js";
const ORBIT_MODULE = "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js";
const ROUNDED_BOX_MODULE = "https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/geometries/RoundedBoxGeometry.js";
import { EXCAVATOR_CALIBRATION, TwinMotion } from "../assets/js/twin-motion.js?v=20261211-8";

/** Modelo proporcional de la excavadora de juguete fotografiada. Sin telemetría ni escala medida. */
export async function createExcavatorTwin(canvas, caption) {
  const [THREE, { OrbitControls }, { RoundedBoxGeometry }] = await Promise.all([
    import(THREE_MODULE), import(ORBIT_MODULE), import(ROUNDED_BOX_MODULE),
  ]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#f6f2fb");
  scene.fog = new THREE.Fog("#f6f2fb", 0.5, 1.4);
  const unit = EXCAVATOR_CALIBRATION.modelUnitMeters;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.001, 3);
  camera.position.set(5.6 * unit, 4.2 * unit, 6.2 * unit);
  camera.lookAt(0, 1.05 * unit, 0);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.05 * unit, 0); controls.enableDamping = true; controls.dampingFactor = 0.08;
  controls.minDistance = 3.2 * unit; controls.maxDistance = 13 * unit; controls.maxPolarAngle = Math.PI * 0.48;

  scene.add(new THREE.HemisphereLight(0xeaf4ff, 0x574536, 2.15));
  const keyLight = new THREE.DirectionalLight(0xfff4dc, 3.2);
  keyLight.position.set(-4 * unit, 8 * unit, 5 * unit); keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024); scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xb4cfff, 1.15);
  fillLight.position.set(5 * unit, 4 * unit, -5 * unit); scene.add(fillLight);

  const material = (color, roughness = 0.72, metalness = 0.02) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const yellow = material("#eda82e", 0.5);
  const yellowLight = material("#f6c14f", 0.48);
  const cream = material("#e9dfbd", 0.55);
  const glass = new THREE.MeshStandardMaterial({ color: "#263a47", roughness: 0.22, metalness: 0.18, transparent: true, opacity: 0.9 });
  const lampMaterial = new THREE.MeshStandardMaterial({ color: "#fff0a6", emissive: "#ffb800", emissiveIntensity: 0.12, roughness: 0.22 });
  const dark = material("#24272a", 0.78);
  const rubber = material("#202124", 0.92);
  const steel = material("#767c80", 0.42, 0.62);
  const groundMaterial = new THREE.MeshStandardMaterial({ color: "#e9e3ed", roughness: 0.98 });

  const box = (parent, size, position, mat, cast = true) => {
    const bevel = Math.min(...size) * 0.07;
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 3, bevel), mat);
    mesh.position.set(...position); mesh.castShadow = cast; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const cylinder = (parent, radius, length, position, mat, axis = "x") => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 20), mat);
    mesh.rotation.z = axis === "x" ? Math.PI / 2 : 0;
    if (axis === "z") mesh.rotation.x = Math.PI / 2;
    mesh.position.set(...position); mesh.castShadow = true; parent.add(mesh); return mesh;
  };
  const beam = (parent, start, end, width, depth, mat) => {
    const a = new THREE.Vector3(...start), b = new THREE.Vector3(...end);
    const delta = b.clone().sub(a);
    const bevel = Math.min(width, delta.length(), depth) * 0.1;
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, delta.length(), depth, 3, bevel), mat);
    mesh.position.copy(a.add(b).multiplyScalar(0.5)); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const joint = (parent, radius, position) => cylinder(parent, radius, 0.4, position, steel);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), groundMaterial);
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.001; floor.receiveShadow = true; scene.add(floor);
  const grid = new THREE.GridHelper(0.48, 48, 0xcbb6db, 0xe1d7e9); grid.position.y = 0.0012; scene.add(grid);

  const root = new THREE.Group(); root.name = "excavator_root"; root.scale.setScalar(unit); scene.add(root);
  const chassis = new THREE.Group(); chassis.name = "chassis"; root.add(chassis);
  box(chassis, [0.9, 0.42, 2.25], [0, 0.72, 0.05], dark);
  // Bandas negras y rodillos visibles para conservar la silueta de orugas del carrito.
  const trackRollers = [];
  const trackTreads = [];
  const trackStraight = 1.56;
  const trackRadius = 0.32;
  const trackPerimeter = trackStraight * 2 + Math.PI * trackRadius * 2;
  const trackPoint = (distance) => {
    let s = ((distance % trackPerimeter) + trackPerimeter) % trackPerimeter;
    if (s < trackStraight) return { z: -0.78 + s, y: 0.72, dz: 1, dy: 0 };
    s -= trackStraight;
    const roundLength = Math.PI * trackRadius;
    if (s < roundLength) {
      const angle = Math.PI / 2 - s / trackRadius;
      return { z: 0.78 + trackRadius * Math.cos(angle), y: 0.4 + trackRadius * Math.sin(angle), dz: Math.sin(angle), dy: -Math.cos(angle) };
    }
    s -= roundLength;
    if (s < trackStraight) return { z: 0.78 - s, y: 0.08, dz: -1, dy: 0 };
    s -= trackStraight;
    const angle = -Math.PI / 2 - s / trackRadius;
    return { z: -0.78 + trackRadius * Math.cos(angle), y: 0.4 + trackRadius * Math.sin(angle), dz: Math.sin(angle), dy: -Math.cos(angle) };
  };
  const trackXPositions = [-0.63, 0.63];
  for (const x of trackXPositions) {
    const track = new THREE.Group(); track.name = x < 0 ? "track_left" : "track_right"; chassis.add(track);
    const beltShape = new THREE.Shape();
    beltShape.moveTo(-0.78, 0.08); beltShape.lineTo(0.78, 0.08);
    beltShape.absarc(0.78, 0.4, 0.32, -Math.PI / 2, Math.PI / 2, false);
    beltShape.lineTo(-0.78, 0.72);
    beltShape.absarc(-0.78, 0.4, 0.32, Math.PI / 2, Math.PI * 1.5, false);
    const beltGeometry = new THREE.ExtrudeGeometry(beltShape, { depth: 0.3, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: 0.035, bevelThickness: 0.035 });
    beltGeometry.translate(0, 0, -0.15);
    const band = new THREE.Mesh(beltGeometry, rubber);
    band.rotation.y = Math.PI / 2; band.position.set(x, 0.02, 0.08); band.castShadow = true; band.receiveShadow = true; track.add(band);
    const rollers = [];
    for (const z of [-0.82, -0.36, 0.1, 0.56, 1.02]) {
      const roller = cylinder(track, 0.22, 0.31, [x, 0.42, z], dark); rollers.push(roller);
      cylinder(track, 0.095, 0.325, [x, 0.42, z], steel);
    }
    rollers.push(cylinder(track, 0.3, 0.32, [x, 0.42, -0.78], dark));
    rollers.push(cylinder(track, 0.3, 0.32, [x, 0.42, 0.94], dark));
    // Tacos alrededor de toda la banda: avanzan junto con cada oruga.
    const treads = [];
    for (let i = 0; i < 28; i++) {
      const phase = i * trackPerimeter / 28;
      const tread = box(track, [0.34, 0.055, 0.1], [x, 0, 0], dark, false);
      treads.push({ mesh: tread, phase });
    }
    trackRollers.push(rollers);
    trackTreads.push(treads);
  }

  const turret = new THREE.Group(); turret.name = "turret_pivot"; turret.position.set(0, 0.94, -0.02); chassis.add(turret);
  cylinder(turret, 0.68, 0.18, [0, 0.08, 0], steel);
  box(turret, [1.22, 0.54, 1.9], [0, 0.48, 0.19], yellow);
  box(turret, [1.16, 0.13, 0.64], [0, 0.79, 0.68], steel);
  box(turret, [1.08, 0.08, 0.58], [0, 0.87, 0.67], yellowLight);
  // Carcasa trasera y ventilación lateral del modelo 970 amarillo.
  box(turret, [0.08, 0.31, 0.58], [0.62, 0.44, 0.28], dark);
  for (let i = 0; i < 5; i++) box(turret, [0.025, 0.24, 0.045], [0.668, 0.44, 0.08 + i * 0.1], steel, false);
  box(turret, [0.78, 0.12, 0.65], [0.1, 0.83, -0.2], yellowLight);
  for (let i = 0; i < 6; i++) box(turret, [0.035, 0.035, 0.18], [0.62, 0.34, -0.14 + i * 0.09], dark, false);

  const cab = new THREE.Group(); cab.name = "cab"; cab.position.set(-0.34, 0.45, -0.58); turret.add(cab);
  box(cab, [0.72, 0.98, 0.92], [0, 0.5, 0], cream);
  box(cab, [0.66, 0.72, 0.035], [0, 0.55, -0.47], glass);
  box(cab, [0.035, 0.68, 0.62], [-0.36, 0.55, -0.1], glass);
  box(cab, [0.035, 0.68, 0.62], [0.36, 0.55, -0.1], glass);
  box(cab, [0.78, 0.09, 1.0], [0, 1.02, 0], dark);
  box(cab, [0.75, 0.1, 0.98], [0, -0.02, 0], yellow);
  box(cab, [0.035, 0.84, 0.035], [0, 0.5, -0.49], dark);
  // Rejilla protectora y marco de ventanas frontal.
  for (const x of [-0.27, -0.16, -0.05, 0.05, 0.16, 0.27])
    box(cab, [0.026, 0.77, 0.045], [x, 0.53, -0.51], dark, false);
  for (const y of [0.2, 0.82]) box(cab, [0.62, 0.035, 0.045], [0, y, -0.51], dark, false);
  box(cab, [0.028, 0.22, 0.035], [0.39, 0.29, 0.03], dark, false);
  // Baliza ámbar visible sobre el techo, como el foquito del carrito.
  cylinder(cab, 0.105, 0.055, [0, 1.085, 0], dark, "y");
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.078, 24, 16), lampMaterial);
  beacon.position.set(0, 1.155, 0); beacon.castShadow = true; cab.add(beacon);
  const beaconGlow = new THREE.PointLight(0xffc52e, 0, 0.62, 2);
  beaconGlow.position.set(0, 1.17, 0); cab.add(beaconGlow);
  // Calcomanía sencilla para conservar la silueta y el número visible del carrito.
  const labelCanvas = document.createElement("canvas"); labelCanvas.width = 512; labelCanvas.height = 160;
  const labelContext = labelCanvas.getContext("2d");
  labelContext.clearRect(0, 0, 512, 160); labelContext.fillStyle = "#302b27";
  labelContext.font = "900 108px Arial"; labelContext.textAlign = "center"; labelContext.textBaseline = "middle"; labelContext.fillText("970", 256, 82);
  const labelTexture = new THREE.CanvasTexture(labelCanvas); labelTexture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.18), new THREE.MeshBasicMaterial({ map: labelTexture, transparent: true, side: THREE.DoubleSide }));
  label.position.set(0.622, 0.52, 0.48); label.rotation.y = Math.PI / 2; turret.add(label);

  // Brazo articulado y cucharón como jerarquía independiente.
  const boomPivot = new THREE.Group(); boomPivot.name = "boom_pivot"; boomPivot.position.set(0, 1.34, -0.55); turret.add(boomPivot);
  joint(boomPivot, 0.22, [0, 0, 0]);
  beam(boomPivot, [0, 0.02, 0], [0, 0.08, -1.48], 0.34, 0.42, yellow);
  beam(boomPivot, [0.18, 0.03, -0.08], [0.18, 0.09, -1.39], 0.08, 0.12, yellowLight);
  const boomEnd = new THREE.Vector3(0, 0.08, -1.48);
  const stickPivot = new THREE.Group(); stickPivot.name = "stick_pivot"; stickPivot.position.copy(boomEnd); boomPivot.add(stickPivot);
  joint(stickPivot, 0.16, [0, 0, 0]);
  beam(stickPivot, [0, 0, 0], [0, -0.02, -1.08], 0.24, 0.31, yellow);
  beam(stickPivot, [0.14, 0.02, -0.06], [0.14, -0.02, -0.98], 0.055, 0.09, yellowLight);
  const bucketPivot = new THREE.Group(); bucketPivot.name = "bucket_pivot"; bucketPivot.position.set(0, -0.02, -1.08); stickPivot.add(bucketPivot);
  joint(bucketPivot, 0.13, [0, 0, 0]);
  // Cucharón de juguete: carcasa, laterales y dientes.
  box(bucketPivot, [0.62, 0.34, 0.35], [0, -0.08, -0.16], steel);
  box(bucketPivot, [0.67, 0.08, 0.18], [0, -0.22, -0.3], dark);
  for (const x of [-0.26, 0.26]) {
    const side = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.27, 0.32, 5, 1, false, 0, Math.PI), steel);
    side.rotation.x = Math.PI / 2; side.position.set(x, -0.04, -0.15); side.castShadow = true; bucketPivot.add(side);
    box(bucketPivot, [0.07, 0.05, 0.2], [x, -0.27, -0.37], steel);
  }
  // Dientes metálicos y bielas visibles para que el cucharón articule como el juguete.
  for (const x of [-0.24, -0.12, 0, 0.12, 0.24]) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.2, 5), steel);
    tooth.rotation.x = -Math.PI / 2; tooth.position.set(x, -0.24, -0.42); tooth.castShadow = true; bucketPivot.add(tooth);
  }
  beam(bucketPivot, [-0.24, 0.04, 0.02], [-0.18, -0.08, -0.27], 0.035, 0.035, steel);
  beam(bucketPivot, [0.24, 0.04, 0.02], [0.18, -0.08, -0.27], 0.035, 0.035, steel);

  // Dos actuadores acompañan la pluma y el brazo, como los cilindros del modelo físico.
  const worldPoint = (parent, coordinates) => { const point = new THREE.Object3D(); point.position.set(...coordinates); parent.add(point); return point; };
  const actuator = (fixed, moving, radius) => {
    const casing = new THREE.Mesh(new THREE.CylinderGeometry(radius * unit, radius * 1.08 * unit, 1, 16), dark);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.42 * unit, radius * 0.42 * unit, 1, 12), steel);
    scene.add(casing, rod);
    const placeSegment = (mesh, start, end) => {
      const direction = end.clone().sub(start);
      mesh.position.copy(start).add(end).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize());
      mesh.scale.y = direction.length();
    };
    return () => {
      const start = fixed.getWorldPosition(new THREE.Vector3());
      const finish = moving.getWorldPosition(new THREE.Vector3());
      const split = start.clone().lerp(finish, 0.67);
      placeSegment(casing, start, split); placeSegment(rod, split, finish);
    };
  };
  const actuators = [
    actuator(worldPoint(turret, [0.43, 0.73, 0.25]), worldPoint(boomPivot, [0.34, 0.02, -0.91]), 0.075),
    actuator(worldPoint(boomPivot, [-0.3, 0.05, -0.68]), worldPoint(stickPivot, [-0.25, 0, -0.72]), 0.06),
    actuator(worldPoint(stickPivot, [0.16, 0.02, -0.25]), worldPoint(bucketPivot, [0.22, 0.03, -0.08]), 0.044),
  ];

  const motion = new TwinMotion();
  let ledOn = false;
  const previousRootPosition = new THREE.Vector3();
  function resize() {
    const width = Math.max(1, canvas.clientWidth), height = Math.max(1, canvas.clientHeight);
    renderer.setSize(width, height, false); camera.aspect = width / height; camera.updateProjectionMatrix();
  }
  const observer = new ResizeObserver(resize); observer.observe(canvas.parentElement); resize();
  let previousFrame = performance.now();
  let animationFrame = 0;
  let destroyed = false;
  function render(now = performance.now()) {
    if (destroyed) return;
    animationFrame = requestAnimationFrame(render);
    const dt = Math.max(0, (now - previousFrame) / 1000);
    const state = motion.update(dt); previousFrame = now;
    root.position.x = state.x; root.position.z = state.z;
    const shiftX = root.position.x - previousRootPosition.x;
    const shiftZ = root.position.z - previousRootPosition.z;
    camera.position.x += shiftX; camera.position.z += shiftZ;
    controls.target.x += shiftX; controls.target.z += shiftZ;
    previousRootPosition.set(root.position.x, 0, root.position.z);
    root.rotation.y = state.yaw;
    turret.rotation.y = state.turretYaw;
    boomPivot.rotation.x = state.boom;
    stickPivot.rotation.x = state.stick;
    bucketPivot.rotation.x = state.bucket;
    root.updateMatrixWorld(true);
    trackRollers.forEach((rollers, side) => {
      const speed = side === 0 ? state.trackLeft : state.trackRight;
      const angularSpeed = speed / (0.22 * unit);
      rollers.forEach((roller) => { roller.rotateX(angularSpeed * dt); });
    });
    trackTreads.forEach((treads, side) => {
      const speed = (side === 0 ? state.trackLeft : state.trackRight) / unit;
      treads.forEach(({ mesh, phase }) => {
        const point = trackPoint(phase + speed * now / 1000);
        mesh.position.set(trackXPositions[side], point.y + 0.02, point.z + 0.08);
        mesh.rotation.x = Math.atan2(-point.dy, point.dz);
      });
    });
    actuators.forEach((updateActuator) => updateActuator());
    controls.update();
    renderer.render(scene, camera);
  }
  render();

  function command(name, options = {}) {
    const accepted = motion.command(name, options);
    if (caption && accepted) caption.textContent = String(name).toUpperCase() === "DETENER"
      ? "DETENER · pose estimada en pausa" : `${String(name).toUpperCase()} · movimiento estimado`;
    return accepted;
  }
  function mode(text) { if (caption) caption.textContent = text; }
  function setOutput(name, enabled) {
    if (name === "led") {
      ledOn = Boolean(enabled);
      lampMaterial.emissiveIntensity = ledOn ? 2.3 : 0.12;
      beaconGlow.intensity = ledOn ? 0.65 : 0;
    }
  }
  function reset() {
    motion.stop(); motion.pose = { x: 0, z: 0, yaw: 0, turretYaw: 0, boom: -0.13, stick: 0.22, bucket: -0.12, trackLeft: 0, trackRight: 0 };
    previousRootPosition.set(0, 0, 0);
    camera.position.set(5.6 * unit, 4.2 * unit, 6.2 * unit); controls.target.set(0, 1.05 * unit, 0); controls.update();
  }
  function destroy() { destroyed = true; cancelAnimationFrame(animationFrame); observer.disconnect(); controls.dispose(); renderer.dispose(); }
  return Object.freeze({ command, mode, reset, destroy, setOutput });
}

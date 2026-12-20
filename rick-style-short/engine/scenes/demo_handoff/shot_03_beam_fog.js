// Shot 03 — The lantern beam punches through fog toward the coast.
// Demonstrates: attachLightBeam locked to a hand-held lantern's world position,
// campfire with embers, practical light, thick fog.
import { handWorldPos3D } from '../../layers/characters.js';

export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, groundAtY, attachLightBeam, shot, clayMode }) {
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });

  const wave = shapes.createLiquidWave({
    width: 34, height: 3.6, depth: 20,
    color: '#1A2B40', deepColor: '#0B1628', shallowColor: '#8FB6C8', foamColor: '#E3F2F9',
    clayMode, paint, light,
  });
  wave.group.position.y = -0.45;
  scene.add(wave.group);

  // Thick fog
  const fog = shapes.createFogLayer({ y: 0.55, color: '#2A2040', opacity: 0.62, width: 110, clayMode, paint });
  scene.add(fog.group);

  // Campfire on the deck — animated fire with embers
  const fire = shapes.createCampfire({ x: -1.0, y: 0, z: -1.0, color: '#FFC430', glowColor: '#FF8C00', clayMode, paint });
  scene.add(fire.group);

  const captain = makeCharacter({ name: 'captain', outfit: 'sailor', pos: [-1.4, 0, -0.6], pose: 'idle', expression: 'relieved', scale: 0.95 }, 0);
  const mate = makeCharacter({ name: 'mate', outfit: 'civilian', pos: [1.4, 0, -0.6], pose: 'hold', expression: 'determined', heldItem: 'lantern', scale: 0.9 }, 1);

  // Beam source lives at the mate's lantern (right hand) each frame — no duplicate floating lantern.
  const beamSource = new THREE.Object3D();
  scene.add(beamSource);
  const beam = attachLightBeam(beamSource, [0.9, -0.5, -1.2], { color: '#FFE08A', radius: 0.4, length: 11, opacity: 0.5 });

  return {
    update(t, localT, localU) {
      wave.update(t);
      fog.update(t);
      fire.update(t);
      groundAtY(captain, 0, 0.03);
      groundAtY(mate, 0, 0.03);
      // Beam follows the lantern in the mate's hand (deterministic in t via handWorldPos)
      beamSource.position.copy(handWorldPos3D(mate, 1));
      beam.update(t);
    },
  };
}

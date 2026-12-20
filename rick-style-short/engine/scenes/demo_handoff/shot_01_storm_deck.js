// Shot 01 — Stormy pier at night: two keepers on a pitching boat, captain holds a lantern.
// Demonstrates: vertex-displaced water, floating boat, character→vehicle parenting,
// grounded feet on deck, driving rain, fog, per-character expressions.
export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, attachToParent, groundAtY, shot, clayMode }) {
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });

  // Real animated vertex-displaced water (Gerstner waves, cel shaded)
  const wave = shapes.createLiquidWave({
    width: 44, height: 5.2, depth: 26,
    color: '#123046', deepColor: '#0A1B2B', shallowColor: '#4E8FAA', foamColor: '#CDE7F6',
    clayMode, paint, light,
  });
  wave.group.position.y = -0.7;
  scene.add(wave.group);

  // Floating boat — characters parent to its deck so they rise/falls with the water
  const boat = shapes.createVehicle({
    kind: 'boat', color: '#8F5E3B', trimColor: '#5C3A21', accent: '#B58159',
    length: 5.2, width: 2.0, height: 1.0, clayMode, paint, light,
  });
  boat.group.position.set(0, 0, -1.0);
  scene.add(boat.group);

  // Fog and driving rain (soft circular particles, never pixel squares)
  const fog = shapes.createFogLayer({ y: 0.6, color: '#1F2B40', opacity: 0.55, width: 100, clayMode, paint });
  scene.add(fog.group);
  const rainPos = new Float32Array(100 * 3);
  const rnd = shapes.makeRand(311);
  for (let i = 0; i < 100; i++) {
    rainPos[i * 3] = (rnd() - 0.5) * 22;
    rainPos[i * 3 + 1] = 1.0 + rnd() * 11;
    rainPos[i * 3 + 2] = 2 - rnd() * 18;
  }
  const rain = light.createSoftParticles(rainPos, { color: '#9FB3C8', size: 0.18, opacity: 0.55 });
  scene.add(rain);

  // Characters locked to the moving boat deck
  const captain = makeCharacter({ name: 'captain', outfit: 'sailor', pos: [0, 0, -0.4], pose: 'hold', expression: 'scared', heldItem: 'lantern', scale: 0.95 }, 0);
  const mate = makeCharacter({ name: 'mate', outfit: 'civilian', pos: [1.6, 0, -0.9], pose: 'idle', expression: 'worried', scale: 0.9 }, 1);

  const lockCaptain = attachToParent(captain.group, boat.group, [0, 1.16, -0.35]);
  const lockMate = attachToParent(mate.group, boat.group, [1.6, 1.16, -0.95]);

  return {
    update(t, localT, localU) {
      wave.update(t);
      boat.update(t);
      fog.update(t);
      rain.position.y = -((t * 11) % 4.0);
      lockCaptain.update(t);
      lockMate.update(t);
      // Feet stay glued to the deck even as the boat pitches (attachToParent handles it).
      groundAtY(captain.group, 1.16, 0.03);
      groundAtY(mate.group, 1.16, 0.03);
    },
  };
}

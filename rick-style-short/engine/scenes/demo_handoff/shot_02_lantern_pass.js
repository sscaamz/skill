// Shot 02 — The lantern passes hand to hand through the spray.
// Demonstrates: hand-off prop arc (hand A → hand B), per-character lip-sync states.
export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, attachToParent, startTransit, releaseHeldItem, captureHeldItem, shot, clayMode }) {
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });

  const wave = shapes.createLiquidWave({
    width: 34, height: 4.2, depth: 20,
    color: '#123046', deepColor: '#0A1B2B', shallowColor: '#6FA8C8', foamColor: '#CDE7F6',
    clayMode, paint, light,
  });
  wave.group.position.y = -0.55;
  scene.add(wave.group);

  const boat = shapes.createVehicle({
    kind: 'boat', color: '#8F5E3B', trimColor: '#5C3A21', length: 5.2, width: 2.0, height: 1.0, clayMode, paint, light,
  });
  boat.group.position.set(0, 0, -1.0);
  scene.add(boat.group);

  const fog = shapes.createFogLayer({ y: 0.6, color: '#1F2B40', opacity: 0.5, width: 100, clayMode, paint });
  scene.add(fog.group);

  // Driving rain — soft circular particles, seeded so rebuilds are deterministic.
  const rainPos = new Float32Array(100 * 3);
  const rnd = shapes.makeRand(512);
  for (let i = 0; i < 100; i++) {
    rainPos[i * 3] = (rnd() - 0.5) * 22;
    rainPos[i * 3 + 1] = 1.0 + rnd() * 11;
    rainPos[i * 3 + 2] = 2 - rnd() * 18;
  }
  const rain = light.createSoftParticles(rainPos, { color: '#9FB3C8', size: 0.18, opacity: 0.55 });
  scene.add(rain);

  const captain = makeCharacter({ name: 'captain', outfit: 'sailor', pos: [0, 0, -0.4], pose: 'give', expression: 'determined', heldItem: 'lantern', scale: 0.95 }, 0);
  const mate = makeCharacter({ name: 'mate', outfit: 'civilian', pos: [1.7, 0, -0.9], pose: 'receive', expression: 'worried', scale: 0.9 }, 1);

  const lockCaptain = attachToParent(captain.group, boat.group, [0, 1.16, -0.35]);
  const lockMate = attachToParent(mate.group, boat.group, [1.7, 1.16, -0.95]);

  // Lantern arcs from captain's right hand → mate's right hand between t0 and t1.
  // Captain holds it until t0, then releases; the transit sprite is the ONLY
  // lantern in flight (no floating duplicate). Mate captures at t1.
  // All targets are pure functions of t (no sticky flags) so arbitrary seeks
  // are deterministic; setState fires only on a discrete change.
  const t0 = shot.start + 1.5; // 13.5s
  const t1 = shot.start + 3.5; // 15.5s
  startTransit({ item: 'lantern', fromChar: captain, fromSide: 1, toChar: mate, toSide: 1, t0, t1, arcHeight: 1.7 });

  return {
    update(t, localT, localU) {
      wave.update(t);
      boat.update(t);
      fog.update(t);
      lockCaptain.update(t);
      lockMate.update(t);

      // Captain holds until t0, then releases; transit sprite carries the lantern.
      const cHeld = t < t0 ? 'lantern' : null;
      const cPose = t < t0 ? 'give' : 'idle';
      const cExpr = t < t0 ? 'determined' : 'relieved';
      if (captain.config.heldItem !== cHeld || captain.config.pose !== cPose || captain.config.expression !== cExpr) {
        captain.setState({ heldItem: cHeld, pose: cPose, expression: cExpr }, t);
      }
      // Mate captures at t1.
      const mHeld = t >= t1 ? 'lantern' : null;
      const mPose = t >= t1 ? 'hold' : 'receive';
      const mExpr = t >= t1 ? 'triumphant' : 'worried';
      if (mate.config.heldItem !== mHeld || mate.config.pose !== mPose || mate.config.expression !== mExpr) {
        mate.setState({ heldItem: mHeld, pose: mPose, expression: mExpr }, t);
      }
    },
  };
}

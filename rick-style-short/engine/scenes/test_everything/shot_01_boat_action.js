// Shot 01 — Boat deck action: run, turn, lantern hand-off, per-character lip-sync.
// Demonstrates: vertex-displaced water, boat parenting, grounded feet, hand-off arc,
// light beam from lantern, fog, rain, two characters with distinct outfits.
export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, attachToParent, groundAtY, attachLightBeam, startTransit, releaseHeldItem, captureHeldItem, shot, clayMode }) {
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });

  // Real animated vertex-displaced water (Gerstner waves)
  const wave = shapes.createLiquidWave({
    width: 44, height: 5.2, depth: 26,
    color: '#123046', deepColor: '#0A1B2B', shallowColor: '#4E8FAA', foamColor: '#CDE7F6',
    clayMode, paint, light,
  });
  wave.group.position.y = -0.7;
  scene.add(wave.group);

  // Floating boat — characters parent to its deck
  const boat = shapes.createVehicle({
    kind: 'boat', color: '#8F5E3B', trimColor: '#5C3A21', accent: '#B58159',
    length: 5.2, width: 2.0, height: 1.0, clayMode, paint, light,
  });
  boat.group.position.set(0, 0, -1.0);
  scene.add(boat.group);

  // Fog and driving rain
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
  const hero = makeCharacter({ name: 'hero', outfit: 'sailor', pos: [0, 0, -0.4], pose: 'run', expression: 'scared', scale: 0.95 }, 0);
  const sidekick = makeCharacter({ name: 'sidekick', outfit: 'civilian', pos: [1.6, 0, -0.9], pose: 'idle', expression: 'worried', heldItem: 'lantern', scale: 0.9 }, 1);

  const lockHero = attachToParent(hero.group, boat.group, [0, 1.16, -0.35]);
  const lockSidekick = attachToParent(sidekick.group, boat.group, [1.6, 1.16, -0.95]);

  // Hand-off: lantern arcs from sidekick's right hand → hero's right hand (t0=1.0s, t1=2.0s)
  const t0 = shot.start + 1.0; // 1.0s
  const t1 = shot.start + 2.0; // 2.0s
  startTransit({ item: 'lantern', fromChar: sidekick, fromSide: 1, toChar: hero, toSide: 1, t0, t1, arcHeight: 1.7 });

  return {
    update(t, localT, localU) {
      wave.update(t);
      boat.update(t);
      fog.update(t);
      rain.position.y = -((t * 11) % 4.0);
      lockHero.update(t);
      lockSidekick.update(t);
      groundAtY(hero.group, 1.16, 0.03);
      groundAtY(sidekick.group, 1.16, 0.03);

      // Sidekick holds lantern until t0, then releases (transit sprite carries it)
      const sHeld = t < t0 ? 'lantern' : null;
      const sPose = t < t0 ? 'give' : 'idle';
      const sExpr = t < t0 ? 'worried' : 'relieved';
      if (sidekick.config.heldItem !== sHeld || sidekick.config.pose !== sPose || sidekick.config.expression !== sExpr) {
        sidekick.setState({ heldItem: sHeld, pose: sPose, expression: sExpr }, t);
      }

      // Hero receives lantern at t1, then holds it
      const hHeld = t >= t1 ? 'lantern' : null;
      const hPose = t >= t1 ? 'hold' : 'receive';
      const hExpr = t >= t1 ? 'determined' : 'worried';
      if (hero.config.heldItem !== hHeld || hero.config.pose !== hPose || hero.config.expression !== hExpr) {
        hero.setState({ heldItem: hHeld, pose: hPose, expression: hExpr }, t);
      }

      // After receiving, hero turns to face forward (facing flip at t1+0.3)
      if (t >= t1 + 0.3 && hero.config.facing !== -1) {
        hero.setState({ facing: -1 }, t);
      }
    },
  };
}

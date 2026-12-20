// Shot 02 — Ground action: walk, talk, gestures, cheer, per-character lip-sync.
// Demonstrates: calm vertex-displaced water, walk cycle, talk pose with gesturing,
// face/head movement, cheer/triumphant emotion, grounded feet on static ground.
export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, groundAtY, shot, clayMode }) {
  const mat = (c) => paint.createPaintedMaterial(c, { clayMode });

  // Calm, gently rolling water — mirror-still
  const wave = shapes.createLiquidWave({
    width: 44, height: 1.8, depth: 26,
    color: '#4A3B2E', deepColor: '#2B1E16', shallowColor: '#F0C98C', foamColor: '#FDF3DC',
    clayMode, paint, light,
  });
  wave.group.position.y = -0.3;
  scene.add(wave.group);

  // Distant headland building
  const cliff = shapes.createBeveledBuilding({ width: 5.0, height: 4.2, depth: 2.4, wallColor: '#7A5A42', trimColor: '#C9B18A', windowColor: '#2E3A2E', cols: 1, rows: 1, clayMode, paint });
  cliff.position.set(3.2, 0, -4.2);
  cliff.rotation.y = 0.25;
  scene.add(cliff);

  // Characters on static ground
  const hero = makeCharacter({ name: 'hero', outfit: 'sailor', pos: [0, 0, -0.4], pose: 'run', expression: 'tense', scale: 0.95 }, 0);
  const sidekick = makeCharacter({ name: 'sidekick', outfit: 'civilian', pos: [1.5, 0, -0.9], pose: 'run', expression: 'tense', scale: 0.9 }, 1);

  // Shot 2 state timeline (pure functions of t, set via beats in story JSON):
  // t in [3.5, 4.5]: hero runs, sidekick runs (tense)
  // t in [4.5, 5.5]: hero holds lantern (determined), sidekick idle (relieved)  -- handled by shot states
  // t in [5.5, 6.5]: hero cheers (triumphant), sidekick waves (happy) -- handled by shot states

  return {
    update(t, localT, localU) {
      wave.update(t);
      groundAtY(hero.group, 0, 0.03);
      groundAtY(sidekick.group, 0, 0.03);
    },
  };
}

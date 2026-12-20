// Shot 02 — Ground action: walk, talk, gestures, cheer, per-character lip-sync.
// Demonstrates: calm vertex-displaced water, walk cycle, talk pose with gesturing,
// face/head movement, cheer/triumphant emotion, grounded feet on static ground,
// building with floors, two characters with distinct outfits.
import { setState3D } from '../../layers/characters.js';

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

  // Distant headland building with real architectural depth
  const cliff = shapes.createBeveledBuilding({
    width: 5.0, height: 6.0, depth: 3.0,
    wallColor: '#7A5A42', trimColor: '#C9B18A', windowColor: '#FFE4A0',
    cols: 2, rows: 3, clayMode, paint,
  });
  cliff.position.set(3.0, 0, -4.0);
  cliff.rotation.y = 0.25;
  scene.add(cliff);

  // Characters on static ground
  const hero = makeCharacter({ name: 'hero', outfit: 'sailor', pos: [0, 0, -0.4], pose: 'walk', expression: 'determined', heldItem: 'lantern', scale: 1.0 }, 0);
  const sidekick = makeCharacter({ name: 'sidekick', outfit: 'civilian', pos: [1.5, 0, -0.9], pose: 'walk', expression: 'happy', scale: 1.0 }, 1);

  // Shot 2 state timeline (pure functions of t, applied via beats in story JSON):
  // t in [4.0, 5.0]: hero walks holding lantern (determined), sidekick walks (happy)
  // t in [5.0, 6.0]: hero talks (talking mouth), sidekick talks (talking mouth) -- per-character lip-sync
  // t in [6.0, 7.0]: hero cheers (triumphant), sidekick waves (happy)

  return {
    update(t, localT, localU) {
      wave.update(t);
      groundAtY(hero, 0, 0.03);
      groundAtY(sidekick, 0, 0.03);

      // State timeline driven by t (pure function)
      if (t < 5.0) {
        // Walking phase
        setState3D(hero, { pose: 'walk', expression: 'determined', heldItem: 'lantern' }, t);
        setState3D(sidekick, { pose: 'walk', expression: 'happy' }, t);
      } else if (t < 6.0) {
        // Talking phase - only the speaking character's mouth moves
        setState3D(hero, { pose: 'talk', expression: 'determined', talking: true, heldItem: 'lantern' }, t);
        setState3D(sidekick, { pose: 'idle', expression: 'happy', talking: false }, t);
      } else {
        // Cheer/wave phase
        setState3D(hero, { pose: 'cheer', expression: 'triumphant', talking: false, heldItem: 'lantern' }, t);
        setState3D(sidekick, { pose: 'wave', expression: 'happy', talking: false }, t);
      }
    },
  };
}

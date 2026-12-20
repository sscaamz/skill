// Shot 02 — The lantern passes hand to hand through the spray.
// Demonstrates: hand-off prop arc (hand A → hand B), per-character lip-sync states,
// zero duplicate floating props.
import { setState3D, getEffectiveConfig3D, handWorldPos3D } from '../../layers/characters.js';

export function buildScene({ THREE, scene, paint, light, shapes, makeCharacter, attachToParent, groundAtY, startTransit, releaseHeldItem, captureHeldItem, shot, clayMode }) {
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

  const captain = makeCharacter({ name: 'captain', outfit: 'sailor', pos: [0, 0, -0.4], pose: 'give', expression: 'determined', heldItem: 'lantern', scale: 0.95 }, 0);
  const mate = makeCharacter({ name: 'mate', outfit: 'civilian', pos: [1.7, 0, -0.9], pose: 'receive', expression: 'worried', scale: 0.9 }, 1);

  const lockCaptain = attachToParent(captain, boat.group, [0, 1.16, -0.35]);
  const lockMate = attachToParent(mate, boat.group, [1.7, 1.16, -0.95]);

  // Hand-off: lantern arcs from captain's right hand → mate's right hand (t=1.0→2.0s)
  const t0 = shot.start + 1.0;
  const t1 = shot.start + 2.0;
  startTransit({ item: 'lantern', fromChar: captain, fromSide: 1, toChar: mate, toSide: 1, t0, t1, arcHeight: 1.7 });

  return {
    update(t, localT, localU) {
      wave.update(t);
      boat.update(t);
      fog.update(t);
      lockCaptain.update(t);
      lockMate.update(t);
      groundAtY(captain, 1.16, 0.03);
      groundAtY(mate, 1.16, 0.03);

      // Captain holds until t0, then releases; transit sprite carries the lantern
      const cCfg = getEffectiveConfig3D(captain, t);
      const cHeld = t < t0 ? 'lantern' : null;
      const cPose = t < t0 ? 'give' : 'idle';
      const cExpr = t < t0 ? 'determined' : 'relieved';
      if (cCfg.heldItem !== cHeld || cCfg.pose !== cPose || cCfg.expression !== cExpr) {
        releaseHeldItem(captain, t);
        captureHeldItem(captain, cHeld, '#FFE082', t);
        setState3D(captain, { pose: cPose, expression: cExpr }, t);
      }

      // Mate captures at t1
      const mCfg = getEffectiveConfig3D(mate, t);
      const mHeld = t >= t1 ? 'lantern' : null;
      const mPose = t >= t1 ? 'hold' : 'receive';
      const mExpr = t >= t1 ? 'triumphant' : 'worried';
      if (mCfg.heldItem !== mHeld || mCfg.pose !== mPose || mCfg.expression !== mExpr) {
        releaseHeldItem(mate, t);
        captureHeldItem(mate, mHeld, '#FFE082', t);
        setState3D(mate, { pose: mPose, expression: mExpr }, t);
      }
    },
  };
}

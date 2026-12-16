export type SidewalkRoadKind = 'street' | 'bridge' | 'narrow';

/** Side offsets in logical tile coordinates; keeps sprites inside their road tile. */
export function vehicleLaneOffset(dx: number, dy: number, leftSideDriving: boolean): [number, number] {
  const side = leftSideDriving ? -0.13 : 0.13;
  const x = -dy * side, y = dx * side;
  return [x === 0 ? 0 : x, y === 0 ? 0 : y];
}

/**
 * Lateral sidewalk offset in logical tile coordinates.
 * Places pedestrians squarely on the raised roadside sidewalk (0.39 on paved & dirt streets,
 * 0.28 on bridge stone walkways, 0.24 on narrow stairs/mountain paths) — well clear of cars (±0.13).
 */
export function pedestrianSidewalkOffset(
  dx: number,
  dy: number,
  sideSign: number,
  roadKind: SidewalkRoadKind = 'street',
): [number, number] {
  const dist = roadKind === 'bridge' ? 0.28 : roadKind === 'narrow' ? 0.24 : 0.39;
  const side = sideSign < 0 ? -dist : dist;
  const x = -dy * side, y = dx * side;
  return [x === 0 ? 0 : x, y === 0 ? 0 : y];
}

/**
 * Smoothly curves a pedestrian from the incoming sidewalk onto the outgoing sidewalk
 * around street corners and bridge transitions, avoiding sudden sideways snaps.
 */
export function smoothPedestrianSidewalkOffset(
  prevDx: number,
  prevDy: number,
  dx: number,
  dy: number,
  progress: number,
  sideSign: number,
  fromKind: SidewalkRoadKind = 'street',
  toKind: SidewalkRoadKind = 'street',
): [number, number] {
  const incoming = prevDx === 0 && prevDy === 0
    ? pedestrianSidewalkOffset(dx, dy, sideSign, fromKind)
    : pedestrianSidewalkOffset(prevDx, prevDy, sideSign, fromKind);
  const outgoing = pedestrianSidewalkOffset(dx, dy, sideSign, toKind);
  const t = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress / 0.45)) : 0;
  const blend = t * t * (3 - 2 * t);
  return [
    incoming[0] + (outgoing[0] - incoming[0]) * blend,
    incoming[1] + (outgoing[1] - incoming[1]) * blend,
  ];
}

/**
 * Interpolate the previous legal lane into the new one when a car turns.
 * This prevents a visible sideways teleport on connected intersection tiles.
 */
export function smoothVehicleTurnOffset(
  prevDx: number, prevDy: number, dx: number, dy: number,
  progress: number, leftSideDriving: boolean,
): [number, number] {
  const incoming = prevDx === 0 && prevDy === 0
    ? vehicleLaneOffset(dx, dy, leftSideDriving)
    : vehicleLaneOffset(prevDx, prevDy, leftSideDriving);
  const outgoing = vehicleLaneOffset(dx, dy, leftSideDriving);
  // Browser frame timing can briefly produce non-finite interpolation values.
  // Keep vehicle sprites inside their legal lanes instead of rendering NaN coordinates.
  const t = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress / 0.4)) : 0;
  const blend = t * t * (3 - 2 * t);
  return [
    incoming[0] + (outgoing[0] - incoming[0]) * blend,
    incoming[1] + (outgoing[1] - incoming[1]) * blend,
  ];
}

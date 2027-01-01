// Snapyard C+T. The rest frames match the source in figure_body.py and
// render/body.ts. The lab inserts knees and elbows between the rigid parts.
export const body = {
  hip: 0.108,
  hipHeight: 0.6,
  waist: 0.745,
  neck: 1.13,
  shoulder: 0.305,
  shoulderHeight: 1,
  splay: Math.PI / 18,
  wrist: 0.35,
  elbow: 0.182,
  thigh: 0.311,
  shin: 0.309,
  eye: 0.179,
}
// A centered footprint. The ankle is behind the middle of the sole.
export const boot = {
  center: 0.136,
  toe: 0.188 * 0.95,
  halfWidth: 0.121 * 1.06,
  ankle: 0.152,
  back: 0.045 * 0.95,
}

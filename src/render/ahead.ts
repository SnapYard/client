/**
 * Whether a point that was put through `project` lies before the camera. It holds whichever way around the renderer keeps its
 * depth: a point behind comes out over 1 on some devices and under 0 on others.
 */
export const ahead = (p: { z: number }) => p.z >= 0 && p.z <= 1

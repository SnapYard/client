# Antigravity

Antigravity cores (large 2×2, small 1×1) lift, slow a fall, answer to channels and count toward the weight just like the balloons of the same size, but have studs on top and nothing to deploy: the core lights up while it is on.
Each holds the build as if from 1.5 m above itself, so cores can go under the floor.
Air resistance acts on the core itself to keep sustained thrust from pulling the nose up.
One torn off in a crash runs out after 15 seconds.
In code they are parts with both `lift` and `gravity`.
Whatever hangs from its lift is braked as it rocks (`float` in `src/core/vehicle/balloons.ts`): by its weight, or if it is broad, by how hard it is to stop, so that a wide aircraft settles as soon as a small one.

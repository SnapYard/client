import * as THREE from 'three'

/** A picture out of the bytes of its file. */
export async function picture(bytes: ArrayBuffer) {
  const at = URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }))
  try {
    return await new THREE.TextureLoader().loadAsync(at)
  } finally {
    URL.revokeObjectURL(at)
  }
}

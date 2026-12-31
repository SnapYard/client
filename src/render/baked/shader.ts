import * as THREE from 'three'
import { BREATH } from '../fire.ts'

/**
 * Teaches every lit material to take its share of the sky from baked light. Call before creating materials.
 *
 * With `AIR` a material that comes into the block of baked air is lit by it, and not by the open sky, from six sides at once:
 * so a figure is warm on the side of the fire. With `BAKED` as well, it has light of its own in a map, and the air only says
 * how that differs on a face that is turned from the wall it is in, such as a worn edge. Materials with neither are as ever.
 */
export function installAir() {
  const c = THREE.ShaderChunk as Record<string, string>
  if (c.lights_fragment_maps.includes('AIR')) return
  c.envmap_physical_pars_fragment += /* glsl */ `
  /** How dim it is, against the open, for what shines through thin walls. */
  float airDim = 1.0;
  #ifdef AIR
    uniform highp sampler3D uAir;
    /** How much of its light is the fires', and the time by which they breathe. */
    uniform highp sampler3D uAirFire; uniform float uAirTime;
    /** How much of it is used: 0 when no baked landmark is near. */
    uniform float uAirOn;
    uniform vec3 uAirAt, uAirLow, uAirHigh, uAirCells;
    /** The cosine and sine of the way the landmark is turned. */
    uniform vec2 uAirTurn;
    vec3 airLocal(vec3 v) { return vec3(v.x * uAirTurn.x - v.z * uAirTurn.y, v.y, v.x * uAirTurn.y + v.z * uAirTurn.x); }
    /** The light that falls on a face that looks toward one of the six sides, over pi, and how much of the sky it sees. */
    vec4 airSide(vec3 t, float side) {
      return texture(uAir, vec3(t.xy, (side + clamp(t.z, 0.5 / uAirCells.z, 1.0 - 0.5 / uAirCells.z)) / 6.0));
    }
    vec4 airFrom(vec3 t, vec3 n) {
      vec3 k = n * n;
      return airSide(t, n.x < 0.0 ? 1.0 : 0.0) * k.x + airSide(t, n.y < 0.0 ? 3.0 : 2.0) * k.y + airSide(t, n.z < 0.0 ? 5.0 : 4.0) * k.z;
    }
    /** Firelight is never quite still, and moves as the fires do. */
    ${BREATH}
  #endif
  #ifdef ORNAMENT
    varying vec3 vFallen; varying vec2 vMore;
  #elif defined( BAKED )
    uniform sampler2D uLight, uLightMore; varying vec2 vLightUv; varying vec3 vWall;
    /** How much of the difference between a wall and a face that is turned from it is drawn. */
    const float TURNED = 0.9;
  #endif`
  c.lights_fragment_maps += /* glsl */ `
  #if defined( RE_IndirectDiffuse ) && defined( AIR )
  {
    float held = 0.0;
    vec3 place = vec3(0.0), aim = vec3(0.0);
    vec4 around = vec4(0.0);
    float alive = 0.0;
    if (uAirOn > 0.0) {
      place = airLocal(cameraPosition - vViewPosition * mat3(viewMatrix) - uAirAt);
      vec3 low = place - uAirLow, high = uAirHigh - place;
      // It fades out at its sides and its top, over two meters.
      held = uAirOn * smoothstep(0.0, 2.0, min(min(min(low.x, high.x), min(low.z, high.z)), high.y));
      if (held > 0.0) {
        aim = airLocal(geometryNormal * mat3(viewMatrix));
        alive = breath(cameraPosition - vViewPosition * mat3(viewMatrix), uAirTime);
        // A step off the surface, so that what is inside the wall has no say.
        place = (place + aim * 0.3 - uAirLow) / (uAirHigh - uAirLow);
        around = airFrom(place, aim);
        around.rgb *= 1.0 + alive * texture(uAirFire, place).r;
      }
    }
    #ifdef BAKED
      #ifdef ORNAMENT
        vec3 fallen = vFallen;
        vec2 more = vMore;
      #else
        vec3 fallen = texture2D(uLight, vLightUv).rgb;
        vec2 more = texture2D(uLightMore, vLightUv).rg;
      if (held > 0.0) {
        const vec3 weigh = vec3(0.2126, 0.7152, 0.0722);
        float here = dot(around.rgb, weigh),
          flat_ = dot(airFrom(place, normalize(vWall)).rgb, weigh);
        fallen *= mix(1.0, clamp((here + 0.004) / (flat_ + 0.004), 0.55, 1.6), held * TURNED);
      }
      #endif
      fallen *= 1.0 + alive * more.g;
      iblIrradiance = PI * fallen;
      // Where the sun never reaches it is not drawn, whatever its shadows let through between two stones.
      float sunny = smoothstep(0.2, 0.7, more.r);
      reflectedLight.directDiffuse *= sunny;
      reflectedLight.directSpecular *= sunny;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect *= sunny;
      #endif
    #else
      iblIrradiance = mix(iblIrradiance, PI * around.rgb, held);
    #endif
    airDim = mix(1.0, min(1.0, dot(around.rgb, vec3(0.4))), held);
    #ifdef USE_ENVMAP
      if (held > 0.0) {
        // What shines in it: the sky as far as it can be seen that way, and otherwise the glow of the room.
        vec3 bounce = airLocal(reflect(-geometryViewDir, geometryNormal) * mat3(viewMatrix));
        // Looked for a little way off, for gold that shows only the light it stands in looks painted.
        vec4 there = airFrom(place + bounce * 1.7 / (uAirHigh - uAirLow), bounce);
        there.rgb *= mix(0.6, 2.2, smoothstep(0.02, 0.4, dot(there.rgb, vec3(0.3333))));
        if (metalnessFactor > 0.3) {
          // Metal shows where the light comes from. The six sides say so well enough for a gleam on the side of the fire.
          vec3 at = clamp(place, 0.0, 1.0), x = airSide(at, 0.0).rgb - airSide(at, 1.0).rgb, y = airSide(at, 2.0).rgb - airSide(at, 3.0).rgb,
            z = airSide(at, 4.0).rgb - airSide(at, 5.0).rgb;
          vec3 way = vec3(x.r + x.g, y.r + y.g, z.r + z.g);
          float much = length(way), gleam = max(0.0, dot(way / max(much, 1e-4), bounce));
          there.rgb = there.rgb * 0.75 + (abs(x) + abs(y) + abs(z)) * (7.0 * pow(gleam, 18.0) + 1.1 * pow(gleam, 4.0));
        }
        float sky = smoothstep(0.08, 0.75, there.a);
        radiance = mix(radiance, radiance * sky + there.rgb * (1.0 - sky), held);
        #ifdef USE_CLEARCOAT
          clearcoatRadiance = mix(clearcoatRadiance, clearcoatRadiance * sky + there.rgb * (1.0 - sky), held);
        #endif
      }
    #endif
  }
  #endif`
}

/**
 * Père Noël (F-352) : des images face à nous (attelage, cadeaux), et ce qui se dessine sans image :
 * lueurs, étoiles, ombres et rênes. Couleurs déjà multipliées par l'opacité : une lueur s'ajoute.
 */
export const SANTA_VERTEX = /* glsl */ `
attribute vec3 place, next; attribute vec4 axes, cell, look; uniform vec2 uSheet;
varying vec4 vUv, vLook; varying vec2 vSpot; varying vec3 vTint; varying float vMix;
void main(){
  vec2 inner = vec2(position.x + 0.5, 1.0 - position.y) * cell.zw;
  vUv = vec4((cell.xy + inner) / uSheet, (next.xy + inner) / uSheet); vMix = next.z;
  vSpot = vec2(position.x, position.y - 0.5) * 2.0; vTint = cell.xyz; vLook = look;
  vec3 p = place; p.xy += position.x * axes.xy + position.y * axes.zw;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

export const SANTA_FRAGMENT = /* glsl */ `
uniform sampler2D uSanta, uSantaAlpha; uniform vec2 uHour;
varying vec4 vUv, vLook; varying vec2 vSpot; varying vec3 vTint; varying float vMix;
void main(){
  float kind = vLook.x, power = vLook.y;
  if (kind > 0.5) {
    float d = length(vSpot), a;
    if (kind < 1.5) { // Lueur
      a = max(exp(-d * d * 4.6) - 0.01, 0.0) * power; gl_FragColor = vec4(vTint * a, 0.0);
    } else if (kind < 2.5) { // Étoile à quatre branches
      vec2 r = abs(vSpot); float ray = max(0.0, 1.0 - 11.0 * min(r.x, r.y)) * pow(max(0.0, 1.0 - max(r.x, r.y)), 2.0);
      a = min(1.0, exp(-d * d * 30.0) + ray * 0.9) * power; gl_FragColor = vec4(mix(vTint, vec3(1.0), exp(-d * d * 60.0)) * a, a * 0.55);
    } else if (kind < 3.5) { // Ombre au sol
      a = (1.0 - smoothstep(0.1, 1.0, d)) * power; gl_FragColor = vec4(vec3(0.05, 0.06, 0.11) * a, a);
    } else if (kind < 4.5) { // Rêne
      a = (1.0 - smoothstep(0.5, 1.0, abs(vSpot.x))) * power; gl_FragColor = vec4(vTint * mix(1.0, 0.42, uHour.y) * a, a);
    } else { // Nez de Rodolphe
      a = (1.0 - smoothstep(0.76, 1.0, d)) * power; gl_FragColor = vec4((vTint + 0.55 * exp(-10.0 * dot(vSpot - vec2(-0.3, 0.35), vSpot - vec2(-0.3, 0.35)))) * a, a);
    }
    return;
  }
  float a0 = texture2D(uSantaAlpha, vUv.xy, -0.6).r * (1.0 - vMix), a1 = texture2D(uSantaAlpha, vUv.zw, -0.6).r * vMix, a = a0 + a1;
  if (a < 0.01) discard;
  vec3 day = (texture2D(uSanta, vUv.xy, -0.6).rgb * a0 + texture2D(uSanta, vUv.zw, -0.6).rgb * a1) / a;
  // Mêmes teintes du soir et de la nuit que les passants ; la lanterne réchauffe le traîneau.
  vec3 dusk = mat3(0.976, 0.179, 0.185, -0.080, 0.572, 0.090, 0.082, -0.028, 0.262) * day * 1.06;
  vec3 night = mat3(0.455, -0.113, -0.119, 0.056, 0.639, 0.159, -0.088, -0.097, 0.582) * day * 1.25 + day * vec3(0.95, 0.62, 0.34) * vLook.w;
  vec3 c = mix(mix(day, dusk, uHour.x), night, uHour.y) * vLook.z;
  gl_FragColor = vec4(c * a * power, a * power);
}`;

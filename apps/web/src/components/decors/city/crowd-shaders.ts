import { BAY, VEIL } from "./shaders";

/**
 * Passants, chiens et cyclistes (F-351) : de petites images face à nous, qui suivent la courbe de la
 * baie. Chaque pas est lié à la distance parcourue : les pieds ne glissent pas.
 */
export const CROWD_VERTEX = /* glsl */ `
attribute vec4 way, cell, gait; attribute vec2 span; attribute float kind;
uniform float uTime, uGrow, uPhone, uPlanted; uniform vec4 uStar; uniform vec2 uHour, uSheet;
varying vec4 vUv; varying vec3 vWorld; varying vec3 vLamps; varying float vMix, vCast, vSeen, vShade, vNight; ${BAY}
void main(){
  float run = way.y * uTime, s = span.x + mod(way.z + run - span.x, span.y - span.x);
  float k = fract(abs(run) / (gait.x * uGrow) + way.w) * gait.y; vec2 frames = vec2(floor(k), mod(floor(k) + 1.0, gait.y)); vMix = fract(k);
  // Le cycliste maladroit : sa place et son image viennent du film de sa chute.
  if (kind > 3.5) { s = uStar.x; frames = uStar.yz; vMix = uStar.w; }
  vSeen = smoothstep(0.0, 2.5, s - span.x) * smoothstep(0.0, 2.5, span.y - s);
  // Les promeneurs contournent le téléphone planté sur leur chemin.
  float q = way.x, near = 1.0 - smoothstep(10.0, 17.0, abs(s));
  if (q < -21.2) q = mix(q, q < -23.0 ? min(q, -25.3) : -21.0, near);
  float a = s / R, r = R + q; vec3 p = vec3(r * sin(a), 4.66, ZC - r * cos(a));
  // À l'ombre du téléphone, le jour ; plus ou moins près d'un lampadaire, la nuit.
  float back = -22.0 - p.z;
  vShade = 1.0 - 0.42 * uPlanted * (1.0 - uHour.x) * step(0.0, back) * (1.0 - smoothstep(uPhone - 0.4, uPhone + 0.4, abs(p.x + 1.1 * back)));
  float lamp = mod(s - (q < -10.0 ? 17.6 : 5.6) + 12.0, 24.0) - 12.0; vNight = mix(0.78, 1.5, exp(-lamp * lamp / 26.0));
  vec2 px = vec2(position.x * (cell.z - 2.0), position.y * (cell.w - 2.0) + 1.0);
  vec2 m = vec2((px.x / 36.0 + gait.z) * gait.w, (px.y - 4.0) / 36.0) * uGrow;
  vCast = -1.0;
  if (mod(kind, 2.0) > 0.5) {
    // Ombre portée : la silhouette couchée au sol, à l'opposé du soleil ; un simple contact la nuit.
    vec2 sun = uHour.y > 0.5 ? vec2(0.12, -0.3) : uHour.x > 0.5 ? vec2(3.48, -2.39) : vec2(-1.43, -1.30);
    vCast = uHour.y > 0.5 ? (uHour.y - 0.5) * 0.7 : abs(1.0 - 2.0 * uHour.x) * (1.0 - 2.0 * uHour.y) * 0.5;
    vCast *= smoothstep(0.7, 1.0, vShade); float h = max(m.y, 0.0); p += vec3(m.x + sun.x * h, 0.0, sun.y * h);
  } else p += vec3(m, 0.0);
  vLamps = vec3(m.x * sign(way.y) / uGrow, m.y / uGrow, abs(kind - 2.0) < 0.5 ? smoothstep(0.35, 0.7, max(uHour.y, uHour.x * 0.55)) : 0.0);
  vec4 row = floor(vec4(frames, frames) / 16.0), at = vec4(frames, frames);
  vec2 inner = vec2(cell.z * 0.5 + px.x, cell.w - px.y);
  vUv = vec4((cell.xy + vec2(mod(at.x, 16.0), row.x) * cell.zw + inner) / uSheet, (cell.xy + vec2(mod(at.y, 16.0), row.y) * cell.zw + inner) / uSheet);
  vWorld = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

export const CROWD_FRAGMENT = /* glsl */ `
uniform sampler2D uPeople, uPeopleAlpha, uAlpha; uniform vec4 uAtlas, uArea; uniform vec3 uEye; uniform vec2 uHour;
varying vec4 vUv; varying vec3 vWorld; varying vec3 vLamps; varying float vMix, vCast, vSeen, vShade, vNight; ${BAY} ${VEIL}
/** Chaises bleues, entre nous et les promeneurs : le décor est opaque au ras du sol, on passe derrière. */
float chairs(){
  if (vWorld.y > 5.95) return 0.0;
  vec3 d = vWorld - cameraPosition; vec2 e = cameraPosition.xz - vec2(0.0, ZC);
  float A = dot(d.xz, d.xz), B = dot(e, d.xz), C = dot(e, e) - (R - 26.6) * (R - 26.6);
  vec3 c = cameraPosition + d * ((sqrt(B * B - A * C) - B) / A); if (c.y > 5.62) return 0.0;
  vec2 q = (vec2(c.x - uEye.x, uEye.y - c.y) / (uEye.z - c.z) - uArea.xy) / (uArea.zw - uArea.xy);
  if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 0.0;
  return texture2D(uAlpha, mix(uAtlas.xy, uAtlas.zw, q)).r;
}
void main(){
  float a0 = texture2D(uPeopleAlpha, vUv.xy, -0.6).r * (1.0 - vMix), a1 = texture2D(uPeopleAlpha, vUv.zw, -0.6).r * vMix, a = a0 + a1;
  vec3 light = (vec3(1.0, 0.94, 0.80) * smoothstep(0.26, 0.0, length(vLamps.xy - vec2(0.72, 0.80))) + vec3(1.0, 0.10, 0.06) * smoothstep(0.20, 0.0, length(vLamps.xy - vec2(-0.86, 0.66)))) * vLamps.z;
  float glow = max(light.r, light.g); if (max(a, glow) < 0.01) discard;
#ifdef CHAIRS
  float seen = vSeen * (1.0 - chairs());
#else
  float seen = vSeen;
#endif
  if (vCast > -0.5) { gl_FragColor = vec4(vec3(0.05, 0.06, 0.11), a * vCast * seen); return; }
  vec3 day = (texture2D(uPeople, vUv.xy, -0.6).rgb * a0 + texture2D(uPeople, vUv.zw, -0.6).rgb * a1) / max(a, 0.001) * vShade;
  vec3 dusk = mat3(0.976, 0.179, 0.185, -0.080, 0.572, 0.090, 0.082, -0.028, 0.262) * day * 1.06;
  vec3 night = mat3(0.455, -0.113, -0.119, 0.056, 0.639, 0.159, -0.088, -0.097, 0.582) * day * vNight;
  vec3 c = mix(mix(day, dusk, uHour.x), night, uHour.y);
  gl_FragColor = vec4(veil(c) + light, max(a, glow) * seen);
}`;

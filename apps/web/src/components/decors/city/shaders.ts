/** Courbure de la baie : rayon de la promenade et centre du cercle, en mètres. */
export const BAY = /* glsl */ `
const float R = 380.0; const float ZC = 335.0;
float inland(vec3 p){ return length(vec2(p.x, ZC - p.z)) - R; }`;

const NOISE = /* glsl */ `
float hash21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }`;

/** Le décor s'assombrit doucement derrière le texte : il reste lisible à toute heure. */
export const VEIL = /* glsl */ `
uniform vec2 uSize; uniform float uSide, uMiddle; uniform vec3 uDeep;
float behindText(){
  vec2 q = gl_FragCoord.xy / uSize;
  float left = (1.0 - smoothstep(0.3, 0.74, q.x)) * clamp(-uSide, 0.0, 1.0), right = smoothstep(0.26, 0.7, q.x) * clamp(uSide, 0.0, 1.0);
  // Titre centré : un halo discret derrière lui, là où passent les montagnes enneigées.
  vec2 m = (q - vec2(0.5, 0.66)) / vec2(0.36, 0.2); float middle = uMiddle * (1.0 - smoothstep(0.15, 1.0, length(m)));
  return (left + right) * smoothstep(0.12, 0.46, q.y) * 0.84 + middle * 0.62;
}
vec3 veil(vec3 c){ return mix(c, c * uDeep * 1.35 + uDeep * 0.12, behindText()); }`;

/**
 * Un plan calculé d'avance : chaque sommet connaît sa distance, la caméra le revoit donc d'un peu à
 * côté sans déformer la ville. Couleurs mélangées selon l'heure.
 */
export const PLATE_VERTEX = /* glsl */ `
attribute float inverse; uniform vec4 uArea; uniform vec2 uRange; uniform vec3 uEye; uniform float uTime, uSway;
varying vec3 vFlat; varying vec3 vWorld; ${BAY}
void main(){
  vec2 q = mix(uArea.xy, uArea.zw, uv);
  vec3 p = uEye + vec3(q.x, -q.y, -1.0) / mix(uRange.x, uRange.y, inverse);
  vWorld = p;
  if (uSway > 0.0) {
    // Palmes au vent, barques sur l'eau.
    float crown = smoothstep(11.5, 18.0, p.y);
    p.x += uSway * crown * (sin(uTime * 1.15 + p.x * 0.42) * 0.17 + sin(uTime * 2.7 + p.x * 1.9) * 0.05);
    p.y += uSway * crown * sin(uTime * 1.7 + p.x * 0.8) * 0.05;
    p.y += uSway * step(inland(p), -51.0) * sin(uTime * 1.05 + p.x * 0.12) * 0.13;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  // Interpolation à plat : une maille à cheval sur deux distances ne tord pas l'image.
  vFlat = vec3(uv, 1.0) * gl_Position.w;
}`;

export const PLATE_FRAGMENT = /* glsl */ `
uniform sampler2D uDay, uDusk, uNight, uAlpha, uShade; uniform vec4 uAtlas, uShadeDay, uShadeNight; uniform vec2 uHour, uShadow, uTexel; uniform float uTime, uSea;
varying vec3 vFlat; varying vec3 vWorld; ${BAY} ${NOISE} ${VEIL}
void main(){
  vec2 uv = vFlat.xy / vFlat.z, at = mix(uAtlas.xy, uAtlas.zw, uv);
  float a = texture2D(uAlpha, at).r; if (a < 0.004) discard;
  float sea = 0.0, n1 = 0.5, n2 = 0.5;
  if (uSea > 0.5) {
    sea = smoothstep(-47.6, -50.0, inland(vWorld)) * smoothstep(1.2, 0.4, vWorld.y);
    if (sea > 0.0) {
      vec2 w = vWorld.xz; n1 = vnoise(w * vec2(0.62, 1.7) + vec2(uTime * 0.34, -uTime * 0.42)); n2 = vnoise(w * vec2(1.35, 3.6) + vec2(-uTime * 0.5, -uTime * 0.62));
      at += sea * uTexel * vec2((n1 - 0.5) * 5.0, (n2 - 0.5) * 2.4);
    }
  }
  // Seules les heures qui se voient sont lues.
  vec3 c = vec3(0.0);
  if (uHour.y < 1.0) {
    if (uHour.x < 1.0) {
      c = texture2D(uDay, at).rgb;
      // Ombre du téléphone : elle s'efface quand il s'envole.
      if (uShadow.x > 0.0) c *= mix(1.0, texture2D(uShade, mix(uShadeDay.xy, uShadeDay.zw, uv)).r, uShadow.x);
    }
    if (uHour.x > 0.0) c = mix(c, texture2D(uDusk, at).rgb, uHour.x);
  }
  if (uHour.y > 0.0) {
    vec3 night = texture2D(uNight, at).rgb;
    if (uShadow.y > 0.0) night *= mix(1.0, texture2D(uShade, mix(uShadeNight.xy, uShadeNight.zw, uv)).r, uShadow.y);
    // Les fenêtres et les lampes s'allument une à une.
    float r = hash21(floor(vec2(vWorld.x / 2.7 + floor(vWorld.z / 14.0) * 7.0, vWorld.y / 3.15)));
    float bright = smoothstep(0.42, 0.66, night.r) * smoothstep(0.02, 0.10, night.r - night.b) * (1.0 - sea);
    float on = smoothstep(r * 0.62, r * 0.62 + 0.1, uHour.y * 1.25);
    c = mix(c, night, mix(uHour.y, on, bright));
  }
  if (sea > 0.0) {
    float near = smoothstep(260.0, 150.0, distance(cameraPosition, vWorld));
    float glint = smoothstep(0.80, 0.97, n1 * 0.45 + n2 * 0.62) * sea * near;
    vec3 sun = mix(mix(vec3(0.42, 0.46, 0.46), vec3(0.62, 0.42, 0.26), uHour.x), vec3(0.10, 0.12, 0.18), uHour.y);
    c += sun * glint; c *= 1.0 + sea * (n1 - 0.5) * mix(0.12, 0.5, uHour.y);
  }
  gl_FragColor = vec4(veil(c), a);
}`;

/** Ciel : dégradé choisi pour chaque heure, voiles de nuages, étoiles. */
export const SKY_VERTEX =
  "varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }";
export const SKY_FRAGMENT = /* glsl */ `
varying vec2 vQ; uniform sampler2D uSky; uniform vec4 uLens; uniform vec2 uHour; uniform float uTime; ${NOISE} ${VEIL}
float fbm(vec2 p){ return 0.5 * vnoise(p) + 0.27 * vnoise(p * 2.1 + 3.7) + 0.15 * vnoise(p * 4.3 + 9.1) + 0.08 * vnoise(p * 8.7 + 1.3); }
void main(){
  vec2 q = vec2(vQ.x * 0.5 + 0.5, 0.5 - vQ.y * 0.5); float x = (q.x - uLens.x) * uLens.z, y = (uLens.y - q.y) * uLens.w;
  float el = max(0.0, degrees(atan(y))); float u = (sqrt(min(el, 30.0) / 30.0) * 63.0 + 0.5) / 64.0;
  vec3 c = mix(mix(texture2D(uSky, vec2(u, 0.5 / 3.0)).rgb, texture2D(uSky, vec2(u, 1.5 / 3.0)).rgb, uHour.x), texture2D(uSky, vec2(u, 2.5 / 3.0)).rgb, uHour.y);
  // Voiles de nuages : dans leur bande de ciel seulement.
  float band = smoothstep(1.2, 3.6, el) * (1.0 - smoothstep(7.0, 15.0, el));
  if (band > 0.0) {
    vec2 w = vec2(x * 7.5 + el * 0.16 + uTime * 0.006, el * 0.5); float n = fbm(w + 0.9 * vec2(fbm(w * 0.7 + 4.0), 0.0)); float m = smoothstep(0.50, 0.82, n) * band;
    vec3 tint = mix(mix(vec3(0.90, 0.95, 1.0), vec3(1.0, 0.66, 0.58), uHour.x), vec3(0.13, 0.17, 0.33), uHour.y);
    c = mix(c, tint, m * mix(mix(0.34, 0.42, uHour.x), 0.35, uHour.y));
  }
  if (uHour.y > 0.01 && el > 4.0) { vec2 g = vec2(x * 62.0, el * 1.1); vec2 i = floor(g); float h = hash21(i); vec2 o = vec2(hash21(i + 7.1), hash21(i + 3.7)) * 0.7 + 0.15;
    float tw = 0.7 + 0.3 * sin(uTime * (1.0 + h * 2.0) + h * 40.0); c += vec3(0.8, 0.88, 1.0) * smoothstep(0.075, 0.0, length(fract(g) - o)) * step(0.80, h) * tw * 0.75 * uHour.y * smoothstep(4.0, 11.0, el); }
  // Sous l'horizon : un sol sombre, si jamais un passage entre deux murs laisse voir au travers.
  if (y < -0.004) c = mix(mix(vec3(0.20, 0.21, 0.22), vec3(0.16, 0.12, 0.14), uHour.x), vec3(0.03, 0.04, 0.08), uHour.y);
  // Tramage léger : pas de bandes dans le dégradé.
  c += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(veil(c), 1.0);
}`;

/**
 * Métal, verre et plastique : tout se joue dans les reflets. Le ciel de l'heure, une barre claire
 * comme en studio, l'horizon et le soleil, plus ou moins flous selon la matière.
 */
export const FINISH_VERTEX =
  "varying vec3 vN, vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }";
export const FINISH_FRAGMENT = /* glsl */ `
varying vec3 vN, vW; uniform vec3 uTint, uHigh, uLow, uFloor, uSunDir, uSunTint; uniform float uRough, uMetal, uLight;
vec3 around(vec3 r, float k){
  vec3 c = mix(uLow, uHigh, smoothstep(-0.05, 0.85, r.y)); c = mix(uFloor, c, smoothstep(-0.05 - k, 0.05 + k, r.y));
  float bar = smoothstep(0.18 - k, 0.18 + k, r.x + r.y * 0.35) * smoothstep(0.62 + k, 0.62 - k, r.x + r.y * 0.35) + 0.6 * smoothstep(-0.45 - k, -0.45 + k, r.x) * smoothstep(-0.2 + k, -0.2 - k, r.x);
  c += uLow * bar * 0.42 * uLight; float s = max(dot(r, uSunDir), 0.0); return c + uSunTint * (pow(s, mix(420.0, 9.0, uRough)) * mix(2.6, 0.55, uRough));
}
void main(){
  vec3 n = normalize(vN), v = normalize(cameraPosition - vW); if (dot(n, v) < 0.0) n = -n;
  vec3 e = around(reflect(-v, n), mix(0.03, 0.55, uRough)); float f = pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 lit = mix(uFloor, mix(uLow, uHigh, 0.35), n.y * 0.5 + 0.5) * 0.75 + uSunTint * max(dot(n, uSunDir), 0.0) * 0.8;
  vec3 c = mix(uTint * lit + e * (0.04 + 0.7 * f) * (1.0 - uRough * 0.75), uTint * e + e * f * 0.4, uMetal);
  gl_FragColor = vec4(min(c, vec3(1.0)), 1.0);
}`;

/** Circulation : petites images de voitures qui suivent la courbe de la promenade. */
export const CAR_VERTEX = /* glsl */ `
attribute vec4 lane; attribute float car; uniform float uTime, uCars; varying vec2 vUv, vQ; varying float vDir; ${BAY}
void main(){
  float reach = 122.0; float s = mod(lane.w + lane.y * lane.z * uTime + reach, reach * 2.0) - reach; float a = s / R, r = R + lane.x;
  vec3 p = vec3(r * sin(a), 4.5, ZC - r * cos(a)); vQ = uv; vDir = lane.y;
  p.x += position.x * 7.2; p.y += position.y * 3.2 - 0.32 + sin(uTime * 9.0 + lane.w) * 0.012;
  vUv = vec2((car + uv.x) / uCars, 1.0 - uv.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;
export const CAR_FRAGMENT = /* glsl */ `
uniform sampler2D uCar, uCarAlpha; uniform vec2 uHour; varying vec2 vUv, vQ; varying float vDir; ${VEIL}
void main(){
  float a = texture2D(uCarAlpha, vUv).r;
  vec3 day = texture2D(uCar, vec2(vUv.x, vUv.y / 3.0)).rgb, dusk = texture2D(uCar, vec2(vUv.x, (vUv.y + 1.0) / 3.0)).rgb, night = texture2D(uCar, vec2(vUv.x, (vUv.y + 2.0) / 3.0)).rgb;
  vec3 c = mix(mix(day, dusk, uHour.x), night, uHour.y);
  // Ombre sous la caisse, puis phares et feux le soir.
  vec2 g = (vQ - vec2(0.5, 0.12)) / vec2(0.34, 0.07); float under = 0.5 * smoothstep(1.0, 0.2, length(g)) * (1.0 - a);
  float front = vDir > 0.0 ? vQ.x : 1.0 - vQ.x; float on = smoothstep(0.35, 0.7, max(uHour.y, uHour.x * 0.55));
  vec2 h = (vec2(front, vQ.y) - vec2(0.83, 0.3)) * vec2(11.0, 8.0), k = (vec2(front, vQ.y) - vec2(0.19, 0.33)) * vec2(17.0, 11.0);
  vec3 light = (vec3(1.0, 0.90, 0.70) * exp(-dot(h, h)) + vec3(0.95, 0.12, 0.06) * exp(-dot(k, k)) * 0.8) * on;
  float alpha = max(max(a, under), min(1.0, max(light.r, light.g))); if (alpha < 0.01) discard;
  gl_FragColor = vec4(veil(mix(vec3(0.02, 0.02, 0.04), c, a / max(a + under * (1.0 - a), 0.001)) + light), alpha);
}`;

/** Messages lumineux entre les toits et le téléphone, plus discrets derrière un texte. */
export const LINK_VERTEX = /* glsl */ `
attribute vec3 info; uniform float uHeads[14], uBack; uniform vec3 uEnd; varying float vA, vS;
vec3 at(float t){ vec3 a = position, c = uEnd; vec3 b = mix(a, c, 0.42); b.y = max(a.y, c.y) + 5.0 + distance(a, c) * 0.10; return mix(mix(a, b, t), mix(b, c, t), t); }
void main(){
  float h = uHeads[int(info.z + 0.5)]; float d = h - mix(info.x, 1.0 - info.x, uBack); vA = h < -0.5 || d < 0.0 ? 0.0 : smoothstep(0.46, 0.0, d); vS = info.y;
  vec3 p = at(info.x); vec3 dir = at(min(1.0, info.x + 0.01)) - at(max(0.0, info.x - 0.01)); vec3 side = normalize(cross(dir, cameraPosition - p));
  gl_Position = projectionMatrix * viewMatrix * vec4(p + side * info.y * mix(0.10, 0.44, vA) * distance(cameraPosition, p) / 235.0, 1.0);
}`;
export const LINK_FRAGMENT = /* glsl */ `
varying float vA, vS; uniform vec3 uTint; ${VEIL}
void main(){
  float a = vA * smoothstep(1.0, 0.3, abs(vS)) * (1.0 - 0.75 * smoothstep(0.1, 0.6, behindText())); if (a < 0.01) discard;
  gl_FragColor = vec4(mix(uTint, vec3(1.0), vA * vA * 0.95), a);
}`;

/** Mouettes, dessinées face à nous : elles battent des ailes, planent, et s'effacent derrière un texte. */
export const GULL_VERTEX = /* glsl */ `
attribute vec4 path; attribute vec2 air; uniform float uTime; varying vec2 vP; varying float vBeat;
void main(){
  float a = path.w + uTime * air.y; vec3 c = vec3(path.x + cos(a) * path.z, path.y + sin(a * 2.0) * 1.6, air.x + sin(a) * path.z * 0.5);
  float glide = smoothstep(-0.1, 0.6, sin(uTime * 0.45 + path.w * 3.0)); vBeat = 0.30 + sin(uTime * 7.0 + path.w * 9.0) * glide * 0.42;
  // Elle penche dans les virages.
  float tilt = -sin(a) * 0.35 * sign(air.y); vP = position.xy; vec2 q = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt)) * position.xy * vec2(1.75, 0.95);
  gl_Position = projectionMatrix * viewMatrix * vec4(c + vec3(q, 0.0), 1.0);
}`;
export const GULL_FRAGMENT = /* glsl */ `
varying vec2 vP; varying float vBeat; uniform vec3 uGull; ${VEIL}
void main(){
  float x = abs(vP.x), y = vP.y + 0.12; float inner = min(x, 0.4), outer = max(x - 0.4, 0.0);
  float wing = inner * (0.55 + vBeat) - outer * (0.62 - vBeat * 0.9); float thick = 0.15 * pow(max(1.0 - x, 0.0), 0.8) + 0.012;
  float d = abs(y - wing) - thick; float body = length((vP + vec2(0.0, 0.14)) / vec2(0.13, 0.20)) - 1.0; d = min(d, body * 0.13);
  float w = fwidth(d) + 0.001; float a = 1.0 - smoothstep(-w, w, d); a *= (1.0 - smoothstep(0.96, 1.0, x)) * (1.0 - smoothstep(0.05, 0.45, behindText())); if (a < 0.01) discard;
  vec3 c = uGull * mix(0.80, 1.0, smoothstep(-0.02, 0.05, y - wing)); c = mix(c, uGull * 0.34, smoothstep(0.80, 0.88, x));
  gl_FragColor = vec4(c, a);
}`;

/**
 * La traversée du judas (F-03), dessinée par la carte graphique. Des photos emboîtées, de la porte à
 * l'anneau de laiton, gardent l'image nette à mesure qu'on approche ; dans l'ouverture, la photo du
 * palier, courbée par la lentille, qui se redresse quand l'œil y arrive.
 */
export const PEEPHOLE_DRAWING = `#version 300 es
precision highp float;
uniform vec2 uView;
uniform float uRatio;
uniform float uHigh;
uniform sampler2D uDoor;
uniform sampler2D uNear;
uniform sampler2D uClose;
uniform sampler2D uRing;
uniform sampler2D uLanding;
uniform sampler2D uAround;
/* Photos à l'écran, avant tout mouvement : coin et taille, en pixels. */
uniform vec4 uDoorBox;
uniform vec4 uLandingBox;
uniform vec4 uAroundBox;
/* Le judas dans la porte : son centre, puis le rayon de son anneau. */
uniform vec3 uSpot;
/* Demi-côtés des deux photos rapprochées, en rayons de l'anneau. */
uniform vec2 uReach;
/* Le judas à l'écran, puis le grossissement. */
uniform vec3 uMove;
/* Le visage sur le palier, et le rayon d'ouverture où il atteint sa taille finale. */
uniform vec3 uFace;
out vec4 color;

/* L'anneau et son ouverture sur leur photo : centre, rayons. */
const vec2 MIDDLE = vec2(0.4929, 0.4956);
const float RING = 0.4045;
const float OPEN = 0.633;
/* Courbure de la lentille : de combien le bord voit plus loin que le centre. */
const float BEND = 1.15;

vec3 look(sampler2D map, vec4 box, vec2 p) { return texture(map, (p - box.xy) / box.zw).rgb; }

/* Une photo rapprochée, fondue dans la précédente par ses bords. */
vec3 closer(vec3 under, sampler2D map, vec2 at, float reach, float on) {
  vec2 t = at / reach * 0.5 + 0.5;
  vec2 rim = smoothstep(0.0, 0.2, t) * smoothstep(0.0, 0.2, 1.0 - t);
  return mix(under, texture(map, t).rgb, rim.x * rim.y * on);
}

void main() {
  vec2 q = vec2(gl_FragCoord.x, uHigh - gl_FragCoord.y) / uRatio;
  vec2 away = q - uMove.xy;
  float zoom = uMove.z;
  /* Place sur la porte, en rayons de l'anneau. */
  vec2 at = away / zoom / uSpot.z;
  float r = length(at);
  float radius = uSpot.z * OPEN * zoom;
  float e = length(away) / radius;

  vec3 c = look(uDoor, uDoorBox, uSpot.xy + away / zoom);
  c = closer(c, uNear, at, uReach.x, smoothstep(1.1, 1.9, zoom));
  c = closer(c, uClose, at, uReach.y, smoothstep(2.6, 4.4, zoom));
  vec3 ring = texture(uRing, MIDDLE + at * RING).rgb;
  c = mix(c, ring, 1.0 - smoothstep(0.995, 1.03, r));

  if (e < 1.0) {
    /* Le palier grandit avec l'ouverture ; une fois le visage à sa taille, elle s'écarte autour de lui. */
    float ripe = radius / uFace.z;
    float bent = 1.0 - smoothstep(0.8, 2.3, ripe);
    vec2 p = uFace.xy + away / min(1.0, ripe) * (1.0 + bent * BEND * e * e);
    vec2 t = (p - uLandingBox.xy) / uLandingBox.zw;
    vec2 rim = smoothstep(0.0, 0.05, t) * smoothstep(0.0, 0.05, 1.0 - t);
    float near = max(rim.x * rim.y, smoothstep(1.8, 2.3, ripe));
    vec3 seen = mix(look(uAround, uAroundBox, p), look(uLanding, uLandingBox, p), near);
    /* L'épaisseur de l'anneau fait de l'ombre au bord du verre, et le verre prend un reflet. */
    float glass = 1.0 - smoothstep(1.1, 2.6, ripe);
    seen *= 1.0 - glass * (0.2 * smoothstep(0.55, 0.9, e) + 0.72 * smoothstep(0.86, 1.0, e));
    vec2 g = away / radius;
    float arc = smoothstep(0.09, 0.0, abs(length(g - vec2(0.12, 0.14)) - 0.88));
    seen += (1.0 - smoothstep(0.7, 1.3, ripe)) * 0.2 * arc * smoothstep(0.1, -0.8, g.x + g.y) * (1.0 - smoothstep(0.86, 0.96, e));
    c = mix(c, seen, 1.0 - smoothstep(0.97, 0.995, e));
  }
  color = vec4(c, 1.0);
}`;

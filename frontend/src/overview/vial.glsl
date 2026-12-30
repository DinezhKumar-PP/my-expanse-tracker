// A test tube, seen slightly from above. uFill is how full it is.

const int MOST = 10;

uniform vec2 uSize;
uniform float uTime, uFill, uStir;   // uStir: sloshing
uniform float uEnds[MOST];   // where each of its layers ends, as a share of the gel, from the bottom up. Above 1 for the last one
uniform vec3 uColors[MOST];  // and their colours

const float FLAT = .24;    // how flat the circles around it look from here
const float INNER = .85;   // half the width inside the glass. Outside it is 1.

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
void over(inout vec4 sum, vec3 c, float a) { sum = sum * (1. - a) + vec4(c, 1.) * a; }

/** How far the edge of a circle around the tube is from its middle, at x. */
float edge(float x, float r) { return FLAT * sqrt(max(0., r * r - x * x)); }

/** The colour at a height, from 0 at the bottom of the gel to 1 at its surface. */
vec3 tint(float at, float blur) {
  vec3 c = uColors[0];
  for (int i = 1; i < MOST; i++) c = mix(c, uColors[i], smoothstep(-blur, blur, at - uEnds[i - 1]));
  return c;
}

/** Distance to a circle around the tube, as it looks from here. */
float circle(vec2 p, float r) {
  vec2 size = vec2(r, r * FLAT);
  float k = length(p / size);
  return k * (k - 1.) / max(length(p / (size * size)), .001);
}

void main() {
  float radius = min(uSize.x * .36, uSize.y * .21), soft = 1.3 / radius;
  vec2 p = vec2(gl_FragCoord.x - uSize.x * .5, gl_FragCoord.y) / radius;
  float low = 1.28, top = uSize.y / radius - .34;   // the middle of its round end, and its rim
  float across = length(vec2(p.x, max(low - p.y, 0.)));
  float inGlass = smoothstep(soft, -soft, max(across - 1., p.y - top - edge(p.x, 1.)));
  float bottom = low - INNER, level = mix(bottom, top - .5, clamp(uFill, 0., 1.));
  float has = smoothstep(0., .03, uFill), deep = max(level - bottom, .001);

  // light from the gel, on the glass behind it
  vec4 sum = vec4(0);
  float reach = max(across - .8, p.y > level ? length(vec2(max(across - .8, 0.), p.y - level)) : 0.);
  over(sum, tint(clamp((p.y - bottom) / deep, 0., 1.), .16), .34 * has * exp(-max(reach, 0.) * 3.4));
  over(sum, vec3(.03, .05, .12), .30 * inGlass);

  // the gel
  float r = sqrt(max(INNER * INNER - pow(max(low - level, 0.), 2.), .0001));
  float x = clamp(p.x / r, -1., 1.), nx = clamp(p.x / INNER, -1., 1.);
  float wave = uStir * (.15 * x * sin(uTime * 5.4) + .04 * sin(x * 7. + uTime * 8.)) + .018 * sin(x * 4. + uTime * 1.8);
  float surface = level + wave;
  float inner = smoothstep(soft, -soft, across - INNER);
  float below = smoothstep(soft, -soft, p.y - surface + edge(p.x, r));
  float height = clamp((p.y - bottom) / max(level - bottom, .4), 0., 1.);
  float ripple = .016 * sin(p.x * 5. - uTime * 1.3) + .3 * wave * height;
  float wall = p.y + edge(p.x, r) - ripple;   // the height at which the eye looks through the front of the glass
  vec3 own = tint((wall - bottom) / deep, soft / deep), pale = mix(own, vec3(1.), .45);
  vec3 gel = mix(own * .40, own, .42 + .50 * height);
  gel += pale * (.10 * smoothstep(.2, 1., sin(p.x * 5. + sin(p.y * 3. - uTime * .8) * 1.8) * sin(p.y * 4. + uTime * .5 + p.x * 3.)));
  gel += pale * (.50 * exp(-pow((nx + .56) / .17, 2.)) + .20 * exp(-pow((nx - .66) / .12, 2.)) + .55 * exp(-(p.y - bottom) * 2.4));
  gel *= 1. - .42 * smoothstep(.70, 1., abs(nx));
  for (int i = 0; i < 7; i++) {      // bubbles on their way up
    float k = float(i), rise = fract(hash(k) + uTime * (.05 + .06 * hash(k + 5.)));
    vec2 at = vec2((hash(k + 9.) - .5) * 1.1 + .04 * sin(uTime * 2. + k * 4.), mix(bottom + .3, level - .3, rise));
    float ring = length(p - at) - (.035 + .055 * hash(k + 20.));
    gel += pale * (.60 * smoothstep(soft * 1.6, 0., abs(ring)) + .15 * smoothstep(soft, -soft, ring)) * smoothstep(.1, .3, uFill);
  }
  // where one layer lies on another: the top of the lower one shines through the upper one, and its front edge catches light
  for (int i = 0; i < MOST - 1; i++) {
    if (uEnds[i] > 1.) break;
    float at = bottom + uEnds[i] * deep;
    float round = sqrt(max(INNER * INNER - pow(max(low - at, 0.), 2.), .0001));
    float disc = length(vec2(p.x / round, (p.y - ripple - at) / (round * FLAT)));
    vec3 light = mix(uColors[i], vec3(1.), .30);
    gel = mix(gel, light, .62 * smoothstep(1.04, .90, disc));
    gel += light * .55 * smoothstep(soft * 1.8, 0., abs(wall - at)) * step(abs(p.x), round);
  }
  over(sum, min(gel, 1.), .94 * inner * below * has);

  // its surface
  pale = mix(tint(1., .001), vec3(1.), .45);
  vec2 e = vec2(p.x / r, (p.y - surface) / (r * FLAT));
  float inSurface = smoothstep(soft * 5., -soft * 5., (length(e) - 1.) * r * FLAT * 3.);
  vec3 lid = mix(pale, vec3(1.), .18 + .30 * smoothstep(-.6, 1., e.y) + .35 * uStir * sin(length(e) * 12. - uTime * 5.));
  over(sum, min(lid + .5 * smoothstep(.75, .98, length(e)) * smoothstep(-.4, .6, -e.y), 1.), .90 * inSurface * has);

  // the glass itself: bright edges, light down its sides, and the rim
  float side = across - 1., gx = clamp(p.x, -1., 1.);
  float shine = .30 * smoothstep(.16, 0., -side) + .62 * exp(-pow((gx + .70) / .075, 2.)) * smoothstep(low - .5, low + .4, p.y) * smoothstep(top - .1, top - .7, p.y);
  shine += .30 * exp(-pow((gx - .80) / .05, 2.)) * smoothstep(low - .2, low + .8, p.y) * smoothstep(top - .2, top - 1., p.y);
  shine += .55 * smoothstep(.22, 0., abs(length(p - vec2(-.05, low + .1)) - .93)) * smoothstep(low - .45, low - 1., p.y);
  shine *= inGlass;
  shine += .55 * smoothstep(soft * 1.9, 0., abs(side)) * step(p.y, top);
  float lip = circle(p - vec2(0., top), 1.06);
  shine += (.45 + .55 * smoothstep(1., -1., p.x)) * (.95 * smoothstep(soft * 1.8 + .02, 0., abs(lip)) + .25 * smoothstep(soft * 1.8, 0., abs(lip + .07)));
  shine = min(shine, 1.);
  sum.rgb += vec3(.92, .97, 1.) * shine * .85;
  sum.a = max(sum.a, shine);
  color = clamp(sum, 0., 1.);
}

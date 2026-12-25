// A drinking glass, seen slightly from above. uFill is how full it is, and uOver is 1 when it runs over.

uniform vec2 uSize;
uniform float uTime, uFill, uOver, uStir, uPour;   // uStir: sloshing, uPour: 1 while something is poured in

const float BOTTOM = -.86, TOP = .74, FLAT = .175;   // FLAT: how flat its circles look from here
const float NARROW = .50, WIDE = .665;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float widthAt(float y) { return mix(NARROW, WIDE, (y - BOTTOM) / (TOP - BOTTOM)); }
/** The height of the front edge of a circle around the glass, at x. */
float front(float x, float r) { return -FLAT * sqrt(max(0., r * r - x * x)); }

/** Distance to a circle around the glass, as it looks from here. */
float circle(vec2 p, float r) {
  vec2 size = vec2(r, r * FLAT);
  float k = length(p / size);
  return k * (k - 1.) / max(length(p / (size * size)), .001);
}

void over(inout vec4 sum, vec3 c, float a) { sum = sum * (1. - a) + vec4(c, 1.) * a; }

void main() {
  float unit = min(uSize.x, uSize.y);
  vec2 p = (gl_FragCoord.xy * 2. - uSize) / unit;
  float soft = 2.2 / unit;
  float w = widthAt(clamp(p.y, BOTTOM, TOP)), nx = clamp(p.x / w, -1., 1.);
  float sides = abs(p.x) - w;
  float body = max(sides, max(BOTTOM + front(p.x, NARROW) - p.y, p.y - TOP + front(p.x, WIDE)));
  float inGlass = smoothstep(soft, -soft, body);
  vec4 sum = vec4(0);
  over(sum, vec3(.03, .05, .12), .26 * inGlass);

  // the liquid
  float full = clamp(uFill, 0., 1.);
  float level = mix(BOTTOM + .075, TOP - .055, full);
  float r = widthAt(level) * .935;
  float x = clamp(p.x / r, -1., 1.);
  float wave = uStir * (.055 * x * sin(uTime * 5.2) + .016 * sin(x * 7. + uTime * 8.)) + .006 * sin(x * 6. + uTime * 1.7) + .004 * sin(x * 11. - uTime * 2.6);
  float surface = level + wave;
  float has = smoothstep(0., .012, uFill);
  float inner = smoothstep(soft, -soft, max(abs(p.x) - w * .935, BOTTOM + .07 + front(p.x, NARROW * .93) - p.y));
  float below = smoothstep(soft, -soft, p.y - surface - front(p.x, r));
  vec3 deep = mix(vec3(.025, .22, .62), vec3(.62, .10, .04), uOver);
  vec3 pale = mix(vec3(.38, .78, 1.), vec3(1., .58, .22), uOver);
  float height = clamp((p.y - BOTTOM) / max(level - BOTTOM, .05), 0., 1.);
  vec3 liquid = mix(deep, pale, .18 + .42 * height + .30 * pow(abs(nx), 3.));
  float swirl = sin(p.x * 9. + sin(p.y * 6. - uTime * .8) * 1.8) * sin(p.y * 11. + uTime * .55 + p.x * 4.);
  liquid += pale * (.10 * smoothstep(.2, 1., swirl) + .34 * exp(-pow((nx + .62) / .16, 2.)) + .18 * exp(-pow((nx - .70) / .12, 2.)));
  liquid += pale * .45 * exp(-(p.y - BOTTOM - .06) * 9.) * (.6 + .4 * sin(p.x * 16. + uTime * .9));
  liquid *= 1. - .40 * smoothstep(.80, 1., abs(nx));
  for (int i = 0; i < 12; i++) {      // bubbles on their way up
    float k = float(i), rise = fract(hash(k) + uTime * (.05 + .07 * hash(k + 5.)));
    vec2 at = vec2((hash(k + 9.) - .5) * 1.35 * NARROW + .02 * sin(uTime * 2. + k * 4.), mix(BOTTOM + .10, level - .10, rise));
    float ring = length(p - at) - (.008 + .014 * hash(k + 20.));
    liquid += pale * (.55 * smoothstep(soft * 1.5, 0., abs(ring)) + .12 * smoothstep(soft, -soft, ring)) * smoothstep(0., .1, full);
  }
  over(sum, liquid, .90 * inner * below * has);

  // its surface
  vec2 e = vec2(p.x / r, (p.y - surface) / (r * FLAT));
  float round_ = length(e);
  float inSurface = smoothstep(soft * 5., -soft * 5., (round_ - 1.) * r * FLAT * 3.);
  float ripple = sin(round_ * 17. - uTime * 4.) * exp(-round_ * 1.6) * (.10 + uStir * .9);
  vec3 top = mix(pale, vec3(1.), .20 + .30 * smoothstep(-.6, 1., e.y) + .45 * ripple);
  top += vec3(.55) * smoothstep(.82, .98, round_) * smoothstep(-.4, .6, -e.y);
  over(sum, min(top, 1.), .86 * inSurface * has * step(surface - r * FLAT - .02, p.y));

  // what is being poured
  float stream = abs(p.x + .012 * sin(p.y * 13. + uTime * 17.)) - .030 * (1. - .30 * (p.y - level)) ;
  float inStream = smoothstep(soft, -soft, stream) * smoothstep(level - .03, level + .02, p.y) * uPour;
  over(sum, mix(pale, vec3(1.), .30 + .35 * smoothstep(.02, -.02, p.x)), .88 * inStream);

  // running over
  for (int i = 0; i < 7; i++) {
    float k = float(i), side = (hash(k) - .5) * 1.86, start = fract(hash(k + 3.) + uTime * (.10 + .10 * hash(k + 7.)));
    float y = mix(TOP - .02, BOTTOM - .02, start * start), wx = side * widthAt(y);
    float drop = length((p - vec2(wx, y + front(wx, widthAt(y)) * .9)) * vec2(1., .72)) - .026;
    float tail = max(abs(p.x - wx) - .010, max(y + front(wx, WIDE) - p.y, p.y - TOP));
    over(sum, mix(pale, vec3(1.), .25), uOver * .85 * inGlass * max(smoothstep(soft, -soft, drop), .35 * smoothstep(soft, -soft, tail)));
  }

  // the glass itself: thick bottom, bright edges, light down its sides
  float base = smoothstep(soft, -soft, max(p.y - BOTTOM - .07 - front(p.x, NARROW * .93), body));
  vec3 thick = vec3(.55, .70, .95) * (.24 + .40 * pow(abs(nx), 4.) + .28 * smoothstep(.3, 1., sin(p.x * 21. + 1.)));
  float light = base * .55;
  sum.rgb += thick * light; sum.a = max(sum.a, light);
  float wall = smoothstep(.055, 0., -sides) * inGlass;
  float streak = exp(-pow((nx + .78) / .055, 2.)) * smoothstep(TOP - .02, TOP - .35, p.y) * smoothstep(BOTTOM, BOTTOM + .4, p.y);
  float thin = exp(-pow((nx - .84) / .030, 2.)) * smoothstep(TOP - .05, TOP - .5, p.y);
  float shine = (.34 * wall + .55 * streak + .30 * thin) * inGlass;
  shine += .50 * smoothstep(soft * 1.8, 0., abs(sides)) * step(BOTTOM, p.y) * step(p.y, TOP);
  float lip = circle(p - vec2(0., TOP), WIDE);
  float facing = .45 + .55 * smoothstep(-1., 1., -p.x / WIDE + (p.y - TOP) * 4.);
  shine += facing * (.95 * smoothstep(soft * 1.6 + .004, 0., abs(lip)) + .30 * smoothstep(soft * 1.6, 0., abs(lip + .018)));
  float foot = circle(p - vec2(0., BOTTOM), NARROW);
  shine += .60 * smoothstep(soft * 1.6 + .003, 0., abs(foot)) * step(p.y, BOTTOM);
  shine = min(shine, 1.);
  sum.rgb += vec3(.92, .97, 1.) * shine * .85;
  sum.a = max(sum.a, shine);
  color = clamp(sum, 0., 1.);
}

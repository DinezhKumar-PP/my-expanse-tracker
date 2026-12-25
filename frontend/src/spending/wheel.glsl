// A round glass dish with one wedge of coloured gel per category. The area of a wedge is its share, so each is
// as long as the square root of its amount. A dotted line shows how far the wedges reached the year before.

const int WEDGES = 11;
const float TAU = 6.2831853;
const float HUB = .235, RIM = .90;

uniform vec2 uSize;
uniform float uTime;
uniform float uReach[WEDGES];    // how far each wedge comes out, 0 to 1
uniform float uBefore[WEDGES];   // the same for the year before
uniform vec3 uColors[WEDGES];
uniform float uLift[WEDGES];     // 1 for a wedge that is picked, 0 for the others

vec2 spin(vec2 p, float a) { float s = sin(a), c = cos(a); return mat2(c, s, -s, c) * p; }

/** Distance to a wedge that points up, with rounded corners. */
float wedge(vec2 p, float reach, float half_, float round_) {
  float outer = HUB + (RIM - HUB) * reach;
  float r = length(p);
  vec2 side = vec2(cos(half_), sin(half_));               // normal of its right side
  float beside = dot(vec2(abs(p.x), p.y), vec2(side.x, -side.y)) + .013;
  vec2 q = vec2(max(beside, HUB - r) , r - outer) + round_;
  return min(max(q.x, q.y), 0.) + length(max(q, 0.)) - round_;
}

vec3 room(vec3 d) {
  vec3 c = mix(vec3(.04, .05, .12), vec3(.34, .42, .62), smoothstep(-.7, .9, d.y));
  c += vec3(2.) * smoothstep(.74, .97, dot(d, normalize(vec3(-.5, .64, .58))));
  return c;
}

void main() {
  float unit = min(uSize.x, uSize.y), soft = 2.2 / unit;
  vec2 p = (gl_FragCoord.xy * 2. - uSize) / unit;
  float r = length(p), sector = TAU / float(WEDGES);
  float turn = fract(atan(p.x, p.y) / TAU);
  vec4 sum = vec4(0);

  // the dish
  float dish = smoothstep(soft, -soft, r - RIM - .055);
  sum = vec4(vec3(.05, .07, .16), 1.) * dish * (.24 + .14 * smoothstep(.4, 1., r));
  float spokes = abs(fract(turn * float(WEDGES)) - .5) * sector * r;       // distance to the middle of a wedge
  float line = smoothstep(soft * 1.2, 0., abs(sector * .5 * r - spokes)) * step(HUB, r) * step(r, RIM);
  float circles = smoothstep(soft * 1.2, 0., abs(r - HUB)) + smoothstep(soft, 0., abs(r - mix(HUB, RIM, .5)));
  sum.rgb += vec3(.7, .82, 1.) * (.10 * line + .09 * circles) * dish;
  sum.a = max(sum.a, (.10 * line + .09 * circles) * dish);

  // the gels. A wedge glows into its neighbours, so look at those as well.
  int here = int(floor(turn * float(WEDGES)));
  for (int step_ = -1; step_ <= 1; step_++) {
    int i = (here + step_ + WEDGES) % WEDGES;
    if (uReach[i] <= .001) continue;
    float middle = (float(i) + .5) * sector;
    vec2 q = spin(p, middle);
    float lift = uLift[i];
    float breathe = .006 * sin(uTime * 1.3 + float(i) * 1.9);
    float reach = uReach[i] * (1. + breathe) + .035 * lift;
    float d = wedge(q, reach, sector * .5, .052) - .004 * lift;
    vec3 gel = uColors[i];
    float glow = exp(-max(d, 0.) * 15.) * (.26 + .42 * lift);
    float inside = smoothstep(soft, -soft, d);
    sum.rgb += gel * glow * (1. - inside) * dish;
    sum.a = max(sum.a, glow * .5 * (1. - inside) * dish);
    if (inside <= 0.) continue;

    // a rounded edge, as if the gel were poured
    const float EDGE = .062;
    vec2 e = vec2(.004, 0.);
    vec2 slope = vec2(wedge(q + e.xy, reach, sector * .5, .052) - wedge(q - e.xy, reach, sector * .5, .052),
                      wedge(q + e.yx, reach, sector * .5, .052) - wedge(q - e.yx, reach, sector * .5, .052)) / (2. * e.x);
    float t = clamp(1. + d / EDGE, 0., 1.);                                // 1 at the edge, 0 on the flat top
    vec2 tilt = spin(slope, -middle) * t * t;
    vec3 normal = normalize(vec3(tilt * 1.25, 1. - .75 * t * t));
    float depth = clamp((length(q) - HUB) / (RIM - HUB), 0., 1.);
    float flow = .5 + .5 * sin(depth * 9. - uTime * .7 + float(i) * 2. + 2. * sin(q.x * 14. + uTime * .5));
    vec3 c = gel * (.60 + .34 * depth + .10 * flow + .22 * lift);
    c += gel * .75 * pow(1. - t, .5) * exp(-pow((depth - reach * .55) / .35, 2.)) * .45;   // light gathered inside
    c += (gel * .6 + .4) * .55 * pow(t, 3.) * smoothstep(-.2, .9, dot(normal.xy, vec2(.45, -.75)));   // light leaving below
    c += room(reflect(vec3(0, 0, -1), normal)) * (.075 + .55 * pow(1. - normal.z, 1.7));
    c += vec3(1.) * .62 * smoothstep(.93, .995, dot(normal, normalize(vec3(-.40, .58, .71))));
    float a = inside * .94;
    sum = sum * (1. - a) + vec4(min(c, 1.), 1.) * a;
  }

  // the year before
  float before = HUB + (RIM - HUB) * uBefore[here];
  float dots = smoothstep(.20, .10, abs(fract(turn * TAU * before * 19.) - .5) * .5) ;
  float inWedge = smoothstep(.0, .02, sector * .5 * r - spokes - .012);
  float mark = smoothstep(soft + .0065, .0045, abs(r - before)) * dots * inWedge * step(.001, uBefore[here]);
  sum = sum * (1. - mark * .92) + vec4(1.) * mark * .92;

  // the rim of the dish
  float rim = abs(r - RIM - .055) - .020;
  float bend = clamp((r - RIM - .055) / .020, -1., 1.);
  vec3 normal = vec3(p / max(r, .001) * bend, sqrt(1. - bend * bend));
  float inRim = smoothstep(soft, -soft, rim);
  vec3 shine = room(reflect(vec3(0, 0, -1), normal)) * (.16 + .84 * pow(1. - normal.z, 1.6));
  sum = sum * (1. - inRim * .35) + vec4(shine, clamp(max(shine.r, shine.b), .2, 1.)) * inRim;
  color = clamp(sum, 0., 1.);
}

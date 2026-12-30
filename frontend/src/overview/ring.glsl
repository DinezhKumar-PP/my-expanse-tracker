// A ring of glass tube, seen from the front, with glowing liquid in it up to uFill (0 to 1, clockwise from the top).
// Below zero, down to -1, the liquid is red and runs the other way round.

const int MOST = 10;

uniform vec2 uSize;
uniform float uTime, uFill;
uniform float uGreen, uStir;   // how much of the liquid is green, from its beginning on, and how much it sloshes, 0 to 1
uniform float uLayered;        // 1 if it is made of parts instead, with colours of their own:
uniform float uEnds[MOST];     // where each of them ends, as a share of the liquid. Above 1 for the last one
uniform vec3 uColors[MOST];

const float TAU = 6.2831853;
const float RADIUS = .755, GLASS = .165, LIQUID = .112;

float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

/** What the glass mirrors: a big soft light above on the left, a small blue one on the right. */
vec3 room(vec3 d) {
  vec3 c = mix(vec3(.05, .07, .16), vec3(.36, .46, .70), smoothstep(-.8, .9, d.y));
  c += vec3(2.3, 2.2, 2.1) * smoothstep(.72, .97, dot(d, normalize(vec3(-.55, .62, .56))));
  c += vec3(.55, .75, 1.3) * smoothstep(.80, .98, dot(d, normalize(vec3(.80, -.30, .50))));
  return c;
}

void main() {
  float below = uFill < 0. ? 1. : 0., way = 1. - 2. * below, fill = abs(uFill);
  float pace = 1. + 3. * below;   // money that runs out is in a hurry
  float unit = min(uSize.x, uSize.y);
  vec2 p = (gl_FragCoord.xy * 2. - uSize) / unit;
  float soft = 2.2 / unit, len = length(p), across = len - RADIUS;
  vec2 outward = p / max(len, .0001);
  float turn = fract(way * atan(p.x, p.y) / TAU);
  vec4 sum = vec4(0);   // premultiplied

  // the back of the tube
  float tube = abs(across) - GLASS;
  float inTube = smoothstep(soft, -soft, tube);
  float bend = clamp(across / GLASS, -1., 1.);
  sum = vec4(vec3(.02, .03, .08), 1.) * (.30 + .22 * bend * bend) * inTube;

  // the liquid: an arc with round ends that wobble
  float slosh = (.010 + .030 * uStir) * sin(uTime * 2.3 + across * 13.) + .012 * uStir * sin(uTime * 7. - across * 24.);
  float end = clamp(fill + slosh * smoothstep(.0, .06, fill) * smoothstep(1., .97, fill), 0., 1.);
  float d;
  if (turn <= end || fill > .997) d = abs(across);
  else {
    vec2 tip = RADIUS * vec2(way * sin(end * TAU), cos(end * TAU));
    d = min(length(p - tip), length(p - vec2(0., RADIUS)));
  }
  float shown = smoothstep(.0, .012, fill);
  float body = d - LIQUID * shown;
  float inLiquid = smoothstep(soft, -soft, body) * shown;
  float high = sqrt(max(0., 1. - pow(d / LIQUID, 2.)));
  // It gets hotter along the way. Where a full ring meets its own beginning, the two colours blend.
  float heat = smoothstep(0., .85, turn > end + .06 ? 0. : turn);
  float side = turn > .5 ? turn - 1. : turn;
  heat = mix(heat, smoothstep(.86, .93, end) * smoothstep(.06, -.06, side), smoothstep(.07, .05, abs(side)));
  vec3 hot = mix(vec3(1., .66, .22), vec3(1., .235, .035), heat);
  hot = mix(hot, mix(vec3(.97, .15, .19), vec3(.72, .015, .08), heat), below);
  // Its round ends have the colour of their own side, also where the two of them meet in a full ring.
  float along = turn > .5 + .5 * end ? 0. : min(turn, end);
  float allGreen = smoothstep(.97, 1., uGreen);
  float border = end * uGreen + .04 * allGreen + .003 * sin(across * 38. + uTime * .9);
  float green = smoothstep(border + .006, border - .006, along);
  green = mix(green, max(allGreen, smoothstep(-.006, .006, side)), smoothstep(.93, .95, end) * smoothstep(.02, .01, abs(side)));
  green *= step(.002, uGreen) * (1. - below);
  hot = mix(hot, mix(vec3(.13, .80, .47), vec3(.03, .58, .34), smoothstep(0., .4, along)), green);
  vec3 pale = mix(vec3(1., .72, .32), vec3(.40, .95, .66), green), foam = mix(vec3(1., .85, .6), vec3(.7, 1., .85), green);
  pale = mix(pale, vec3(1., .42, .40), below);
  foam = mix(foam, vec3(1., .76, .74), below);
  float seam = 0.;   // bright where one part ends and the next begins
  if (uLayered > .5) {
    float at = along + .003 * sin(across * 38. + uTime * .9);
    hot = uColors[0];
    for (int i = 0; i < MOST - 1; i++) {
      if (uEnds[i] > 1.) break;
      hot = mix(hot, uColors[i + 1], smoothstep(-.004, .004, at - uEnds[i] * end));
      seam += smoothstep(.007, 0., abs(at - uEnds[i] * end));
    }
    pale = mix(hot, vec3(1.), .42);
    foam = mix(hot, vec3(1.), .62);
  }
  float stream = sin(turn * 5. * TAU - uTime * 1.1 * pace + 2.6 * sin(across * 22. + uTime * .6)) * .5 + .5;
  vec3 liquid = hot * (.42 + .62 * high) + pale * pow(high, 3.) * (.20 - .14 * below + (.22 + .30 * below) * stream);
  liquid += foam * seam * (.15 + .45 * high);
  liquid += mix(vec3(1., .9, .7), foam, max(uLayered, below)) * smoothstep(.55, .95, dot(vec3(outward * across / LIQUID, high), normalize(vec3(-.5, .62, .62)))) * .55;
  for (int i = 0; i < 14; i++) {      // bubbles drifting along
    float k = float(i), at = fract(hash(k) + uTime * pace * (.006 + .012 * hash(k + 30.))) * end;
    float off = (hash(k + 60.) - .5) * LIQUID * 1.2;
    float r = length(p - (RADIUS + off) * vec2(way * sin(at * TAU), cos(at * TAU))) - (.009 + .014 * hash(k + 90.));
    liquid += foam * (.55 * smoothstep(soft * 1.4, 0., abs(r)) + .16 * smoothstep(soft, -soft, r));
  }
  sum = sum * (1. - inLiquid) + vec4(liquid, 1.) * inLiquid;

  // its glow on the glass and around it
  float glow = shown * (.62 * exp(-max(body, 0.) * 20.) + .26 * exp(-max(body, 0.) * 5.5));
  glow *= smoothstep(1., .90, max(abs(p.x), abs(p.y))) * smoothstep(1.06, .90, len);   // gone before the canvas ends
  sum.rgb += hot * glow * (1. - inLiquid);
  sum.a = max(sum.a, glow * .55);

  // the front of the tube
  vec3 normal = vec3(outward * bend, sqrt(max(0., 1. - bend * bend)));
  vec3 mirrored = reflect(vec3(0, 0, -1), normal);
  float edge = pow(1. - normal.z, 2.4);
  vec3 shine = room(mirrored) * (.10 + .90 * edge);
  shine += vec3(1.) * .42 * smoothstep(.955, .995, dot(normal, normalize(vec3(-.42, .58, .70))));
  float rim = smoothstep(soft * 1.8, 0., abs(tube + .006)) * (.35 + .65 * smoothstep(-.6, .9, dot(outward * sign(across), normalize(vec2(-.6, .8)))));
  shine += vec3(.85, .93, 1.) * rim * .75;
  sum.rgb += shine * inTube;
  sum.a = max(sum.a, inTube * clamp(max(shine.r, max(shine.g, shine.b)), .22, 1.));
  color = clamp(sum, 0., 1.);
}

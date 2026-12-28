// The lake behind the whole app at any time of the day: sky, sun, moon, mountains, pines and their reflection.

uniform vec2 uSize;       // the canvas, in pixels
uniform float uTime;      // seconds
uniform float uHours;     // of the day, going on after 24. They pass much faster than uTime when the lake catches up with the clock
uniform vec4 uLight;      // how much there is of the light of night, morning, afternoon and evening. They add up to 1.
uniform vec4 uSun, uMoon; // x from -1 to 1 across the screen, y from 0 to 1, the radius, and how much of it is up
uniform float uPhase;     // of the moon: 0 is new, 0.5 is full
uniform float uUpright;   // 1 on a phone, where the headline takes up most of the sky
uniform vec2 uLook;       // the pointer, -1 to 1 from the centre of the screen
uniform float uShore;     // height of the waterline, 0 to 1
uniform vec4 uRings[8];   // rings on the water: x, depth, age in seconds, strength
uniform vec4 uLamps[16];  // x, y, how bright, and how large, which is 0 for a firefly
uniform sampler2D uNight, uMorning, uAfternoon, uEvening, uPines, uMoonFace, uNoise;

const float RANGE_SHAPE = 2560. / 606.;
const float PINES_SHAPE = 2560. / 560.;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 cell = floor(p), f = p - cell;
  return textureLod(uNoise, (cell + f * f * (3. - 2. * f) + .5) / 256., 0.).r;
}
float clouds(vec2 p, int octaves) {
  float sum = 0., size = .5;
  for (int i = 0; i < octaves; i++) {
    sum += size * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p + 17.3;
    size *= .5;
  }
  return sum;
}

float half_;              // half the width of the screen, where its height is 1
float night, morning, afternoon, evening;
vec2 sunSpot, moonSpot;
vec3 sunColor, haloColor;
float moonlight;          // 1 at full moon

vec3 light(vec3 atNight, vec3 inTheMorning, vec3 atNoon, vec3 inTheEvening) {
  return atNight * night + inTheMorning * morning + atNoon * afternoon + inTheEvening * evening;
}
float light(float atNight, float inTheMorning, float atNoon, float inTheEvening) {
  return dot(uLight, vec4(atNight, inTheMorning, atNoon, inTheEvening));
}

vec3 skyColor(float up) {
  vec3 low = light(vec3(.115, .165, .330), vec3(1., .825, .690), vec3(.690, .850, .945), vec3(1., .610, .260));
  vec3 glow = light(vec3(.078, .122, .275), vec3(.955, .690, .680), vec3(.430, .680, .880), vec3(.940, .355, .230));
  vec3 middle = light(vec3(.034, .064, .178), vec3(.455, .520, .790), vec3(.190, .455, .745), vec3(.450, .150, .345));
  vec3 top = light(vec3(.011, .020, .068), vec3(.070, .230, .520), vec3(.045, .205, .480), vec3(.085, .055, .205));
  vec3 c = mix(low, glow, smoothstep(0., .20, up));
  c = mix(c, middle, smoothstep(.12, .52, up));
  return mix(c, top, smoothstep(.38, 1., up));
}

float stars(vec2 p) {
  float sum = 0.;
  for (int i = 0; i < 3; i++) {
    float size = 26. + 30. * float(i);
    vec2 cell = floor(p * size), f = fract(p * size) - .5;
    vec2 seed = cell + 71. * float(i);
    float pick = hash(seed);
    if (pick < .72) continue;
    vec2 place = (vec2(hash(seed + 3.1), hash(seed + 9.7)) - .5) * .8;
    float away = length(f - place) / size * uSize.y;
    float big = pow((pick - .72) / .28, 4.);
    float twinkle = .62 + .38 * sin(uTime * (.8 + 2.6 * hash(seed + 5.)) + 40. * pick);
    sum += (.22 + 1.1 * big) * twinkle * exp(-away * away / (.45 + 1.5 * big));
  }
  return sum;
}

vec3 aurora(vec2 p) {
  vec3 sum = vec3(0);
  for (int i = 0; i < 3; i++) {
    float k = float(i);
    float foot = .60 + .065 * k + .055 * sin(p.x * 1.5 + uTime * .07 + k * 2.1) + .022 * sin(p.x * 4.3 - uTime * .11 + k);
    float h = p.y - foot;
    float fold = noise(vec2(p.x * 2.6 + k * 9. + uTime * .05, uTime * .06 + k));
    float ray = noise(vec2(p.x * 46. + k * 31. + uTime * .35, uTime * .12));
    float strength = smoothstep(-.02, .012, h) * exp(-max(h, 0.) * (6. + 3. * k)) * fold * fold * (.45 + .75 * ray);
    sum += strength * mix(vec3(.12, .95, .58), vec3(.50, .28, 1.), clamp(h * 4.5 + .12 * k, 0., 1.));
  }
  return sum;
}

vec3 shootingStar(vec2 p) {
  float turn = floor(uTime / 7.), t = fract(uTime / 7.) * 7.;
  if (t > .9) return vec3(0);
  vec2 from = vec2((hash(vec2(turn, 1.)) * 1.5 - .5) * half_, .80 + .16 * hash(vec2(turn, 2.)));
  vec2 along = normalize(vec2(-1., -.34 - .25 * hash(vec2(turn, 3.))));
  vec2 head = p - from - along * t * .62;
  float behind = clamp(-dot(head, along), 0., .20);
  float width = length(head + along * behind) * uSize.y;
  return vec3(.85, .92, 1.) * exp(-width * width * .7) * (1. - behind / .20) * smoothstep(.9, .45, t);
}

/** The moon as it is on this day, lit from the side where the sun is, in front of the sky c. The rest of it can only just be seen. */
vec3 moon(vec2 p, vec3 c, float shown) {
  float turn = 6.2832 * uPhase;
  vec3 from = vec3(sin(turn) * .90, -abs(sin(turn)) * .42, -cos(turn));
  float far = length(p - moonSpot - from.xy * uMoon.z * .45) / uMoon.z;  // the glow comes from its bright side
  c += shown * mix(.25, 1., moonlight) * (vec3(.20, .28, .50) * .62 * exp(-far * .16) + vec3(.62, .70, .88) * .34 * exp(-far * far * .28));
  vec2 m = (p - moonSpot) / uMoon.z;
  float r = length(m), pixel = 1.5 / (uMoon.z * uSize.y);
  if (r > 1. + pixel) return c;
  vec3 bulge = vec3(m, sqrt(max(0., 1. - r * r)));
  float lit = smoothstep(-.12, .42, dot(bulge, from));
  vec3 ground = textureLod(uMoonFace, m * .4825 + .5, max(0., log2(212. * pixel))).rgb;
  vec3 face = mix(c * .62 + ground * vec3(.05, .06, .09), pow(ground, vec3(1.35)) * vec3(1.16, 1.11, 1.02), lit);
  return mix(c, face, shown * smoothstep(1. + pixel, 1. - pixel, r));
}

/** A bird from far away: two bent wings. p is measured in wings. */
float bird(vec2 p, float beat, float size) {
  p.x = abs(p.x);
  if (p.x > 1.1 || abs(p.y) > 1.1) return 0.;
  float wing = p.y - .27 * sin(3.1416 * min(p.x, 1.)) * (1. - .45 * beat) - .52 * beat * p.x + .08;
  float soft = 1.2 / (size * uSize.y);
  float body = smoothstep(1. + soft * 6., 1. - soft * 6., length(p * vec2(6.5, 7.5)));
  return max(body, smoothstep(soft, -soft, abs(wing) - .10 * (1. - p.x) - .025) * smoothstep(1. + soft, 1. - soft, p.x));
}

/** In the morning a loose flock sets out, in the evening it flies home as a wedge, and at noon two eagles circle. */
float birds(vec2 p) {
  float sum = 0.;
  float flying = smoothstep(.25, .6, morning + evening), home = step(morning, evening);
  if (flying > 0.) {
    const float EVERY = 47., SPEED = .055;
    float turn = floor(uTime / EVERY), t = fract(uTime / EVERY) * EVERY;
    float to = home * 2. - 1.;             // towards the sun
    vec2 lead = vec2(to * (t * SPEED - half_ - .24), mix(.70, .66, uUpright) + .13 * hash(vec2(turn, 6.)) + .012 * sin(t * .4));
    if (abs(p.x - lead.x) < .24 && abs(p.y - lead.y) < .13) {
      for (int i = 0; i < 9; i++) {
        float k = float(i), row = ceil(k * .5), side = mod(k, 2.) * 2. - 1.;
        vec2 loose = (vec2(hash(vec2(k, turn + 2.)), hash(vec2(k, turn + 5.))) - .5) * vec2(.32, .13);
        vec2 at = lead + mix(loose, vec2(-to * row * .034, side * row * .017), home) + .004 * vec2(sin(uTime * .7 + k * 2.), cos(uTime * .9 + k));
        float size = .0085 + .003 * hash(vec2(k, 3.)) + .003 * home;
        float beat = sin(uTime * (6. + 1.5 * hash(vec2(k, 7.))) + k * 1.7) * smoothstep(-.5, .1, sin(uTime * .5 + k * 3.)); // now and then it glides
        sum += flying * bird((p - at) / size, beat, size);
      }
    }
  }
  if (afternoon > .3) {
    for (int i = 0; i < 2; i++) {
      float k = float(i), a = uTime * (.24 - .52 * k) + 2.6 * k, size = .0155 - .004 * k;
      vec2 at = vec2(mix(-.18, .30, uUpright) * half_ + (.30 * k - .06) * half_ + .085 * cos(a), mix(.70, .765, uUpright) + .05 * k + .024 * sin(a));
      vec2 q = p - at;
      float lean = .38 * sin(a);
      q = vec2(q.x * cos(lean) + q.y * sin(lean), q.y * cos(lean) - q.x * sin(lean));
      sum += smoothstep(.3, .7, afternoon) * bird(q / size, .16 + .06 * sin(uTime * 1.3 + k), size);
    }
  }
  return min(sum, 1.);
}

/** The mountains in the light of this hour. No more than two of the pictures are ever needed. */
vec4 rock(vec2 uv, float blur) {
  vec4 sum = vec4(0);
  if (night > 0.) sum += night * texture(uNight, uv, blur);
  if (morning > 0.) sum += morning * texture(uMorning, uv, blur);
  if (afternoon > 0.) sum += afternoon * texture(uAfternoon, uv, blur);
  if (evening > 0.) sum += evening * texture(uEvening, uv, blur);
  return sum;
}

/** The colour above the waterline. Reflections leave out what the water would blur away anyway. */
vec3 above(vec2 p, bool mirrored) {
  float up = clamp((p.y - uShore) / (1. - uShore), 0., 1.);
  vec3 c = skyColor(up);

  // the sun with its glow and its rays, and what is left of them for a while after it has set
  vec2 toSun = p - sunSpot, toMoon = p - moonSpot;
  float far = length(toSun), farMoon = length(toMoon);
  float hazy = 1. - .45 * uUpright;
  c += evening * (1. - uSun.w) * vec3(.42, .15, .03) * exp(-abs(toSun.x) * 1.6) * exp(-up * 5.);
  if (uSun.w > 0.) {
    vec2 way = toSun / max(far, .001);
    float turning = uTime * .035;
    float rays = noise(way * 4.5 + turning) * noise(way * 9. - turning + 31.);
    vec3 glow = hazy * (haloColor * light(0., .44, .30, .56) * exp(-far * 2.9) + sunColor * light(0., .70, .62, .66) * rays * exp(-far * 3.4))
      + sunColor * (light(0., .46, .52, .60) * exp(-far * 9.5) + light(0., .26, .40, .44) * exp(-max(0., far - uSun.z) * 34.));
    c = 1. - (1. - min(c, 1.)) * (1. - uSun.w * min(glow, 1.));
    float inside = far / uSun.z, pixel = 1.5 / (uSun.z * uSize.y);
    vec3 core = light(vec3(1), vec3(1., .99, .92), vec3(1., 1., .97), mix(vec3(1., .60, .22), vec3(1., .93, .60), smoothstep(-1., .9, toSun.y / uSun.z)));
    c = mix(c, mix(core, mix(core, sunColor, .5), smoothstep(.6, 1.05, inside)), uSun.w * smoothstep(1. + pixel, 1. - pixel, inside));
  }

  float dark = smoothstep(.12, .95, night);
  if (dark > 0.) {
    float moonUp = dark * uMoon.w;
    vec2 turned = p + vec2(uHours * .035, 0.);
    float band = exp(-pow(dot(p - vec2(.15, .75), normalize(vec2(-.42, .9))) / .15, 2.));
    float beside = 1. - .85 * moonUp * moonlight * exp(-farMoon * 5.);
    c += dark * smoothstep(.02, .4, up) * beside * (stars(turned) * (.8 + .9 * band) + band * vec3(.085, .10, .19) * clouds(turned * 4., 4));
    c += dark * aurora(p) * mix(.55, .30, moonlight) * beside;
    if (!mirrored) c += dark * shootingStar(p);
    c = moon(p, c, moonUp);
  }

  // clouds, smaller towards the horizon. They are drawn out while the sun is low, and leave it and the moon free
  vec2 q = vec2(p.x - uLook.x * .012, 1.) / (p.y - uShore + .20);
  vec2 stretch = vec2(light(.95, .74, 1.05, .62), light(1.35, 2.1, 1.3, 2.5)), drift = vec2(uTime * .012 + uHours * .9, 3.);
  vec2 toLight = mix(toSun, toMoon, night);
  float cover = clouds(q * stretch + drift, mirrored ? 3 : 5);
  float cloud = smoothstep(light(.47, .48, .45, .45), light(.78, .80, .64, .74), cover) * smoothstep(0., .16, up) * (1. - .55 * smoothstep(.5, 1., up));
  if (cloud > 0.) {
    cloud *= 1. - .82 * uSun.w * exp(-far * far * 90.) - .82 * night * uMoon.w * exp(-farMoon * farMoon * 90.);
    float edge = clouds(q * stretch + drift + .16 * normalize(toLight + .001), 3);
    float lit = clamp(.5 + 3.2 * (cover - edge) + .35 * exp(-far * 3.) * uSun.w, 0., 1.);
    vec3 cloudColor = mix(light(vec3(.03, .05, .12), vec3(.64, .55, .72), vec3(.60, .72, .86), vec3(.30, .11, .26)),
                          light(vec3(.13, .18, .32), vec3(1., .86, .77), vec3(1., 1., 1.), vec3(1., .50, .27)), lit);
    cloudColor += night * uMoon.w * moonlight * vec3(.30, .36, .48) * exp(-farMoon * 5.);
    c = mix(c, cloudColor, cloud * light(.34, .56, .72, .74));
  }

  if (!mirrored) c = mix(c, light(vec3(0), vec3(.24, .20, .30), vec3(.10, .17, .30), vec3(.16, .05, .12)), birds(p) * .86);

  // two mountain ranges: a hazy one far away and the main one
  vec3 haze = skyColor(.05);
  float wide = max(1.95, 2. * half_ + .14);
  float tilt = .22 * step(.5, uUpright);   // a phone shows the tall peak on the left instead of the middle
  for (int i = 0; i < 2; i++) {
    bool main_ = i == 1;
    float w = wide * (main_ ? 1. : 1.28), h = w / RANGE_SHAPE * (main_ ? 1. : .92);
    vec2 uv = vec2((p.x - uLook.x * (main_ ? .022 : .011)) / w + .5, (p.y - uShore + .055 * h + (main_ ? 0. : .02) - uLook.y * .004) / h);
    if (main_) uv.x -= tilt; else uv.x = 1. - uv.x + .13;
    if (uv.y >= 1. || uv.y < 0.) continue;
    vec4 stone = rock(uv, mirrored ? 1.5 : 0.);
    stone.rgb = mix(stone.rgb, haze * stone.a, main_ ? .06 + .16 * (1. - uv.y) : .58);
    c = c * (1. - stone.a) + stone.rgb;
  }
  // light spills over everything around the sun
  c += haloColor * uSun.w * .15 * exp(-far * 2.4) * (1. - .7 * uUpright);

  // mist on the far shore, which is thickest in the morning
  float mist = exp(-max(p.y - uShore, 0.) * light(17., 9.5, 19., 17.));
  if (mist > .012) mist *= .25 + .95 * clouds(vec2(p.x * 2.4 - uTime * .022, p.y * 9. + uTime * .01), 3);
  c = mix(c, light(vec3(.12, .175, .33), vec3(1., .87, .84), vec3(.82, .91, .97), vec3(.86, .42, .36)), clamp(mist, 0., 1.) * light(.62, .86, .42, .52));

  // pines, held to both sides of the screen whatever its width
  float ph = clamp(2. * half_ / PINES_SHAPE * 1.08, .30, .56), pw = ph * PINES_SHAPE;
  float side = p.x < 0. ? -1. : 1.;
  float x = p.x - uLook.x * .042;
  vec2 at = vec2(.5 + side * (.5 - (half_ + .045 - abs(x) * sign(x) * side) / pw), (p.y - uShore + .004) / ph);
  if (at.y < 1. && at.x > 0. && at.x < 1.) {
    vec4 tree = textureLod(uPines, at, max(0., log2(2560. / (pw * uSize.y))) + (mirrored ? 1.5 : 0.));
    tree.rgb *= light(vec3(.50, .66, 1.05), vec3(1.60, 1.35, 1.20), vec3(1.50, 1.85, 1.55), vec3(1.10, .58, .66));
    tree.rgb = mix(tree.rgb, haze * tree.a, .05 + .22 * exp(-at.y * ph * 26.));
    c = c * (1. - tree.a) + tree.rgb;
  }
  return c;
}

/** Lamps on the water with the trail of their light, or fireflies. */
vec3 lamps(vec2 p) {
  vec3 sum = vec3(0);
  if (abs(p.y - uShore) > .20) return sum;
  for (int i = 0; i < 16; i++) {
    vec2 q = p - uLamps[i].xy;
    float bright = uLamps[i].z, size = mix(1., uLamps[i].w, step(.001, uLamps[i].w)), d = length(q) / size;
    if (bright <= 0. || abs(q.x) > .055) continue;
    sum += bright * vec3(1., .74, .32) * (.95 * exp(-d * d * 190000.) + .20 * exp(-d * 95.));
    if (q.y < 0.) sum += bright * min(1., uLamps[i].w * 2.) * vec3(1., .55, .18) * .34 * exp((q.y * 38. - abs(q.x) * 420.) / size) * (.6 + .4 * sin(q.y * 900. / size + uTime * 3. + float(i)));
  }
  return sum;
}

void main() {
  half_ = .5 * uSize.x / uSize.y;
  vec2 p = vec2(gl_FragCoord.x / uSize.y - half_, gl_FragCoord.y / uSize.y);
  night = uLight.x; morning = uLight.y; afternoon = uLight.z; evening = uLight.w;
  sunSpot = vec2(uSun.x * half_ + uLook.x * .008, uSun.y);
  moonSpot = vec2(uMoon.x * half_ + uLook.x * .008, uMoon.y);
  moonlight = .5 - .5 * cos(6.2832 * uPhase);
  haloColor = light(vec3(.9, .4, .2), vec3(1., .66, .36), vec3(.72, .86, 1.), vec3(1., .33, .12));
  sunColor = light(vec3(1., .5, .2), vec3(1., .80, .46), vec3(1., .95, .80), vec3(1., .46, .14));

  vec3 c;
  if (p.y > uShore) {
    c = above(p, false);
  } else {
    float down = uShore - p.y;
    float away = .085 / (down + .013);                 // how far out on the water this is
    vec2 w = vec2(p.x * away * 5.2, away * 5.2);
    float t = uTime;
    vec2 wave = vec2(noise(w * vec2(1.3, 3.6) + vec2(t * .35, t * .55)) + .55 * noise(w * vec2(3.1, 8.2) + vec2(-t * .5, t * .9)) - .775,
                     noise(w * vec2(1.1, 4.4) + vec2(-t * .3, t * .62) + 40.) + .55 * noise(w * vec2(2.6, 9.4) + vec2(t * .45, t) + 80.) - .775);
    wave *= light(1., .72, 1.15, .95);                 // the water is calmest in the morning
    for (int i = 0; i < 8; i++) {
      if (uRings[i].w <= 0.) continue;
      vec2 from = w - vec2(uRings[i].x, 1.) * vec2(.085 / (uRings[i].y * uShore + .013) * 5.2);
      float r = length(from), age = uRings[i].z, crest = r - age * 1.25;
      wave += normalize(from + .0001) * sin(crest * 15.) * exp(-crest * crest * 5.) * exp(-age * .9) * uRings[i].w * 1.5;
    }
    float near = clamp(down / uShore, 0., 1.);
    vec2 bend = wave * vec2(.030, .105) * (.10 + .90 * near);
    c = above(vec2(p.x + bend.x, uShore + down * 1.04 + bend.y * .8 + .001), true);
    vec3 deep = light(vec3(.010, .024, .066), vec3(.112, .165, .315), vec3(.025, .165, .290), vec3(.105, .040, .125));
    c = mix(c * light(vec3(.80, .86, .94), vec3(.92, .88, .88), vec3(.74, .84, .90), vec3(.88, .78, .80)), deep, .14 + .50 * smoothstep(.05, 1., near));
    // the paths of the sun and the moon on the water
    float glint = smoothstep(.20, .55, wave.y + .35 * wave.x);
    float path = exp(-abs(p.x - sunSpot.x) * (5.5 - 2.5 * near)) * uSun.w;
    c += sunColor * path * glint * (.50 - .20 * near) * light(1., 1., .8, 1.35);
    c += vec3(.62, .72, .95) * exp(-abs(p.x - moonSpot.x) * (9. - 4. * near)) * glint * .42 * uMoon.w * night * mix(.2, 1., moonlight);
    c += light(vec3(.10, .16, .30), vec3(.30, .24, .20), vec3(.24, .30, .34), vec3(.32, .16, .14)) * smoothstep(.30, .62, wave.y) * .28;
    // it glitters under a high sun
    if (afternoon > 0.) c += afternoon * smoothstep(.80, .97, noise(w * vec2(5., 13.) + vec2(t * .8, t * 1.7))) * smoothstep(.0, .5, wave.x + .2) * .55;
    // the bright line where water meets land
    c += light(vec3(.05, .075, .13), vec3(.24, .19, .15), vec3(.16, .20, .22), vec3(.28, .13, .10)) * exp(-down * 260.);
  }
  c += lamps(p);

  // darker behind the headline, which is at the top and on a phone at the left, and at the edges. The sun and the moon stay bright
  float headline = mix(.34 * smoothstep(.70, 1.02, p.y),
                       1. - (1. - .50 * smoothstep(.64, .80, p.y)) * (1. - .36 * smoothstep(.45, .57, p.y) * smoothstep(1., .2, p.x / half_)), uUpright);
  float toLight = min(length(p - sunSpot) + 9. * (1. - uSun.w), length(p - moonSpot) + 9. * (1. - uMoon.w * night));
  c = mix(c, light(vec3(0), vec3(.020, .085, .235), vec3(.005, .080, .235), vec3(.055, .012, .085)), headline * mix(1. - .75 * exp(-toLight * 3.), smoothstep(.034, .125, toLight), uUpright));
  c *= 1. - .20 * smoothstep(.55, 1.25, length(vec2(p.x / half_ * .92, (p.y - .5) * 1.1)));
  c += (hash(gl_FragCoord.xy + fract(uTime)) - .5) / 170.;
  color = vec4(c, 1.);
}

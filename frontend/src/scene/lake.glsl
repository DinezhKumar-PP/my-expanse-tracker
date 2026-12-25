// The lake behind the whole app: sky, mountains, pines and their reflection, from night (uSun 0) to day (uSun 1).

uniform vec2 uSize;       // the canvas, in pixels
uniform float uTime;      // seconds
uniform float uSun;       // how high the sun stands, 0 to 1
uniform vec2 uLook;       // the pointer, -1 to 1 from the centre of the screen
uniform float uShore;     // height of the waterline, 0 to 1
uniform vec4 uRings[8];   // rings on the water: x, depth, age in seconds, strength
uniform sampler2D uNight, uDawn, uDay, uPines, uNoise;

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
float upright;            // 1 on a phone, where the headline takes up most of the sky
float night, dawn, day;   // how much of each light there is. They add up to 1.
vec2 sunSpot;
vec3 sunColor, haloColor;

vec3 light(vec3 atNight, vec3 atDawn, vec3 atDay) { return atNight * night + atDawn * dawn + atDay * day; }

vec3 skyColor(float up) {
  vec3 low = light(vec3(.105, .155, .315), vec3(.955, .575, .400), vec3(.640, .815, .930));
  vec3 middle = light(vec3(.036, .068, .180), vec3(.405, .325, .530), vec3(.225, .495, .765));
  vec3 top = light(vec3(.012, .022, .070), vec3(.075, .125, .310), vec3(.050, .225, .500));
  return mix(mix(low, middle, smoothstep(0., .42, up)), top, smoothstep(.30, 1., up));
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

/** The colour above the waterline. Reflections leave out what the water would blur away anyway. */
vec3 above(vec2 p, bool mirrored) {
  float up = clamp((p.y - uShore) / (1. - uShore), 0., 1.);
  vec3 c = skyColor(up);

  vec2 toSun = p - sunSpot;
  float far = length(toSun);
  float shining = smoothstep(.02, .26, uSun);
  float hazy = (1. - .35 * day) * (1. - .55 * upright);
  c += shining * (haloColor * .50 * exp(-far * 2.9) * hazy + sunColor * .62 * exp(-far * 9.5));
  c = mix(c, mix(vec3(1., .71, .60), vec3(1., .985, .95), day), shining * smoothstep(.040, .030, far));

  if (night > .01) {
    vec2 turned = p + vec2(uTime * .0011, 0.);
    float band = exp(-pow(dot(p - vec2(.15, .75), normalize(vec2(-.42, .9))) / .15, 2.));
    c += night * smoothstep(.02, .4, up) * (stars(turned) * (.8 + .9 * band) + band * vec3(.085, .10, .19) * clouds(turned * 4., 4));
    c += night * aurora(p) * .62;
    if (!mirrored) c += night * shootingStar(p);
  }

  // clouds, smaller towards the horizon
  vec2 q = vec2(p.x - uLook.x * .012, 1.) / (p.y - uShore + .20);
  float cover = clouds(q * vec2(.95, 1.35) + vec2(uTime * .012, 3.), mirrored ? 3 : 5);
  float edge = clouds(q * vec2(.95, 1.35) + vec2(uTime * .012, 3.) + .16 * normalize(toSun + .001), 3);
  float cloud = smoothstep(.47, .78, cover) * smoothstep(0., .16, up) * (1. - .55 * smoothstep(.5, 1., up));
  float lit = clamp(.5 + 3.2 * (cover - edge) + .35 * exp(-far * 3.), 0., 1.);
  vec3 cloudColor = mix(light(vec3(.03, .05, .12), vec3(.42, .30, .46), vec3(.55, .69, .84)), light(vec3(.13, .18, .32), vec3(1., .70, .52), vec3(.97, .985, 1.)), lit);
  c = mix(c, cloudColor, cloud * (.30 * night + .62 * dawn + .60 * day));

  // two mountain ranges: a hazy one far away and the main one
  vec3 haze = skyColor(.05);
  float wide = max(1.95, 2. * half_ + .14);
  float tilt = .22 * step(.5, upright);   // a phone shows the tall peak on the left instead of the middle
  for (int i = 0; i < 2; i++) {
    bool main_ = i == 1;
    float w = wide * (main_ ? 1. : 1.28), h = w / RANGE_SHAPE * (main_ ? 1. : .92);
    vec2 uv = vec2((p.x - uLook.x * (main_ ? .022 : .011)) / w + .5, (p.y - uShore + .055 * h + (main_ ? 0. : .02) - uLook.y * .004) / h);
    if (main_) uv.x -= tilt; else uv.x = 1. - uv.x + .13;
    if (uv.y >= 1. || uv.y < 0.) continue;
    float blur = mirrored ? 1.5 : 0.;
    vec4 rock = texture(uNight, uv, blur) * night + texture(uDawn, uv, blur) * dawn + texture(uDay, uv, blur) * day;
    rock.rgb = mix(rock.rgb, haze * rock.a, main_ ? .06 + .16 * (1. - uv.y) : .58);
    c = c * (1. - rock.a) + rock.rgb;
  }
  // light spills over everything around the sun
  c += haloColor * shining * .15 * exp(-far * 2.4) * (1. - .7 * upright);

  // mist on the far shore
  float mist = exp(-max(p.y - uShore, 0.) * 17.) * (.25 + .95 * clouds(vec2(p.x * 2.4 - uTime * .022, p.y * 9. + uTime * .01), 3));
  c = mix(c, light(vec3(.12, .175, .33), vec3(.93, .66, .56), vec3(.82, .91, .97)), clamp(mist, 0., 1.) * .62);

  // pines, held to both sides of the screen whatever its width
  float ph = clamp(2. * half_ / PINES_SHAPE * 1.08, .30, .56), pw = ph * PINES_SHAPE;
  float side = p.x < 0. ? -1. : 1.;
  float x = p.x - uLook.x * .042;
  vec2 at = vec2(.5 + side * (.5 - (half_ + .045 - abs(x) * sign(x) * side) / pw), (p.y - uShore + .004) / ph);
  if (at.y < 1. && at.x > 0. && at.x < 1.) {
    vec4 tree = textureLod(uPines, at, max(0., log2(2560. / (pw * uSize.y))) + (mirrored ? 1.5 : 0.));
    tree.rgb *= light(vec3(.50, .66, 1.05), vec3(1.55, 1.10, 1.25), vec3(1.55, 1.75, 1.75));
    tree.rgb = mix(tree.rgb, haze * tree.a, .05 + .22 * exp(-at.y * ph * 26.));
    c = c * (1. - tree.a) + tree.rgb;
  }
  return c;
}

void main() {
  half_ = .5 * uSize.x / uSize.y;
  vec2 p = vec2(gl_FragCoord.x / uSize.y - half_, gl_FragCoord.y / uSize.y);
  night = 1. - smoothstep(.02, .34, uSun);
  day = smoothstep(.50, .96, uSun);
  dawn = 1. - night - day;
  upright = smoothstep(.62, .42, half_);
  sunSpot = vec2(mix(.10, .70, upright) * half_ + uLook.x * .008, uShore + mix(-.10, mix(.665, .545, upright), pow(uSun, .62)));
  haloColor = mix(vec3(1., .36, .16), vec3(.72, .86, 1.), day);
  sunColor = mix(vec3(1., .50, .22), vec3(1., .93, .78), smoothstep(.30, .95, uSun));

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
    for (int i = 0; i < 8; i++) {
      if (uRings[i].w <= 0.) continue;
      vec2 from = w - vec2(uRings[i].x, 1.) * vec2(.085 / (uRings[i].y * uShore + .013) * 5.2);
      float r = length(from), age = uRings[i].z, crest = r - age * 1.25;
      wave += normalize(from + .0001) * sin(crest * 15.) * exp(-crest * crest * 5.) * exp(-age * .9) * uRings[i].w * 1.5;
    }
    float near = clamp(down / uShore, 0., 1.);
    vec2 bend = wave * vec2(.030, .105) * (.10 + .90 * near);
    c = above(vec2(p.x + bend.x, uShore + down * 1.04 + bend.y * .8 + .001), true);
    vec3 deep = light(vec3(.010, .024, .066), vec3(.115, .090, .190), vec3(.030, .170, .310));
    c = mix(c * light(vec3(.80, .86, .94), vec3(.88, .80, .82), vec3(.74, .84, .90)), deep, .14 + .50 * smoothstep(.05, 1., near));
    // the sun's path on the water
    float path = exp(-abs(p.x - sunSpot.x) * (5.5 - 2.5 * near)) * smoothstep(.02, .30, uSun);
    float glint = smoothstep(.20, .55, wave.y + .35 * wave.x);
    c += sunColor * path * glint * (.50 - .20 * near);
    c += light(vec3(.10, .16, .30), vec3(.30, .20, .22), vec3(.22, .28, .32)) * smoothstep(.30, .62, wave.y) * .28;
    // the bright line where water meets land
    c += light(vec3(.05, .075, .13), vec3(.26, .17, .15), vec3(.16, .20, .22)) * exp(-down * 260.);
  }

  // fireflies along the shore
  float dark = 1. - smoothstep(.10, .42, uSun);
  if (dark > 0. && abs(p.y - uShore - .03) < .13) {
    for (int i = 0; i < 16; i++) {
      float k = float(i), a = hash(vec2(k, 4.)), b = hash(vec2(k, 8.));
      vec2 fly = vec2((hash(vec2(k, 1.)) * 2. - 1.) * half_, uShore + .012 + .085 * b);
      fly += vec2(.045 * sin(uTime * (.12 + .2 * a) + 6. * b), .016 * sin(uTime * (.3 + .4 * b) + 9. * a));
      float d = length(p - fly);
      float blink = smoothstep(-.35, .75, sin(uTime * (.5 + .7 * a) + 20. * b));
      c += dark * blink * vec3(1., .74, .32) * (.95 * exp(-d * d * 190000.) + .20 * exp(-d * 95.));
    }
  }

  // darker at the top, where the headline is, and at the edges
  float headline = mix(.34 * smoothstep(.70, 1.02, p.y), .46 * smoothstep(.66, .84, p.y), upright);
  float toSun = length(p - sunSpot);
  c *= 1. - headline * mix(1. - .75 * exp(-toSun * 3.), smoothstep(.034, .125, toSun), upright);
  c *= 1. - .20 * smoothstep(.55, 1.25, length(vec2(p.x / half_ * .92, (p.y - .5) * 1.1)));
  c += (hash(gl_FragCoord.xy + fract(uTime)) - .5) / 170.;
  color = vec4(c, 1.);
}

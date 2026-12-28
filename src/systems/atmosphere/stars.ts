// The real late-August sky over Odessa: ~100 brightest stars by name-less RA (h) / Dec (°) / magnitude, plus faint
// ones scattered with a density that follows the Milky Way.
import * as THREE from 'three';
import { uAtmo, ATMO_GLSL } from './chunks';
import { SKY_FN } from './sky-glsl';

const S: number[] = [
  // Ursa Major
  11.062,61.75,1.79, 11.031,56.38,2.37, 11.897,53.69,2.44, 12.257,57.03,3.31, 12.9,55.96,1.77, 13.399,54.93,2.23, 13.792,49.31,1.86,
  // Ursa Minor
  2.53,89.26,1.98, 14.845,74.16,2.08, 15.345,71.83,3.05, 15.734,77.79,4.3, 16.292,75.76,4.95, 17.537,86.59,4.35, 16.766,82.04,4.2,
  // Cassiopeia
  0.153,59.15,2.27, 0.675,56.54,2.23, 0.945,60.72,2.47, 1.43,60.24,2.68, 1.907,63.67,3.37,
  // Cygnus
  20.69,45.28,1.25, 20.37,40.26,2.2, 19.512,27.96,3.08, 20.77,33.97,2.46, 19.749,45.13,2.87, 21.215,30.23,3.2, 19.938,35.08,3.9,
  // Lyra
  18.616,38.78,0.03, 18.835,33.36,3.45, 18.982,32.69,3.24, 18.746,37.6,4.3, 18.908,36.9,4.2,
  // Aquila
  19.846,8.87,0.77, 19.771,10.61,2.72, 19.922,6.41,3.71, 19.09,13.86,2.99, 19.425,3.11,3.36, 20.188,-0.82,3.23, 19.104,-4.88,3.44,
  // Delphinus, Sagitta
  20.66,15.91,3.77, 20.625,14.6,3.63, 20.777,16.12,4.27, 20.724,15.07,4.43, 20.553,11.3,4.03, 19.979,19.49,3.47,
  // Pegasus + Andromeda
  23.079,15.21,2.49, 23.063,28.08,2.42, 0.22,15.18,2.83, 0.14,29.09,2.06, 21.736,9.88,2.39, 22.691,10.83,3.4, 22.717,30.22,2.94, 1.162,35.62,2.05, 2.065,42.33,2.26, 0.655,30.86,3.27,
  // Perseus, Auriga, Taurus (late night)
  3.405,49.86,1.79, 3.136,40.96,2.12, 3.079,53.51,2.93, 3.715,47.79,3.0, 3.964,40.01,2.89, 3.902,31.88,2.85, 5.278,46.0,0.08, 5.992,44.95,1.9, 4.599,16.51,0.85, 3.791,24.11,2.87, 3.77,24.37,3.7, 3.82,24.05,3.63, 5.438,28.61,1.65,
  // Boötes, Corona Borealis
  14.261,19.18,-0.05, 14.75,27.07,2.7, 13.911,18.4,2.68, 14.535,38.31,3.03, 15.032,40.39,3.5, 15.258,33.31,3.47, 15.578,26.71,2.23, 15.464,29.11,3.68, 15.712,26.3,3.84,
  // Hercules
  16.688,31.6,2.81, 16.715,38.92,3.53, 17.25,36.81,3.16, 17.005,30.93,3.92, 16.504,21.49,2.77, 17.251,14.39,3.35, 17.251,24.84,3.14,
  // Ophiuchus, Serpens, Scorpius, Sagittarius
  17.582,12.56,2.07, 17.173,-15.72,2.43, 16.239,-3.69,2.75, 16.619,-10.57,2.56, 17.725,4.57,2.77, 15.738,6.43,2.65, 16.49,-26.43,1.0, 16.006,-22.62,2.32, 16.091,-19.81,2.62, 15.981,-26.11,2.89, 16.836,-34.29,2.29,
  18.403,-34.38,1.85, 18.921,-26.3,2.05, 19.044,-29.88,2.6, 18.35,-29.83,2.7, 18.466,-25.42,2.81, 18.097,-30.42,2.99, 18.76,-26.99,3.17, 19.115,-27.67,3.32,
  // Draco, Cepheus
  17.943,51.49,2.23, 17.507,52.3,2.79, 17.892,56.87,3.75, 17.537,55.18,4.9, 19.209,67.66,3.07, 21.31,62.59,2.45, 21.478,70.56,3.23, 22.181,58.2,3.35, 23.656,77.63,3.21, 22.828,66.2,3.52,
  // Capricornus, Aquarius, Piscis Austrinus, Cetus, Aries
  21.784,-16.13,2.87, 20.35,-14.78,3.08, 21.526,-5.57,2.91, 22.096,-0.32,2.96, 22.961,-29.62,1.16, 0.726,-17.99,2.04, 2.12,23.46,2.0, 1.911,20.81,2.64,
];

export function makeStars(uniforms: Record<string, THREE.IUniform>) {
  const pos: number[] = [], mag: number[] = [], col: number[] = [];
  const add = (ra: number, dec: number, m: number, c: number) => {
    pos.push(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)); mag.push(m); col.push(c);
  };
  let s = 90210; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const warm: Record<string, number> = { '14.261': 1, '4.599': 1, '16.49': 1, '19.771': 0.8, '14.845': 0.8, '11.062': 0.6 };
  for (let i = 0; i < S.length; i += 3) add(S[i] * Math.PI / 12, S[i + 1] * Math.PI / 180, S[i + 2], warm[String(S[i])] ?? rnd() * 0.25);
  // galactic pole (J2000)
  const gp = new THREE.Vector3(Math.cos(0.4734) * Math.cos(3.3660), Math.cos(0.4734) * Math.sin(3.3660), Math.sin(0.4734));
  let n = 0;
  while (n < 2600) {
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    const b = Math.abs(r * Math.cos(a) * gp.x + r * Math.sin(a) * gp.y + z * gp.z);
    if (rnd() > 0.25 + 0.75 * Math.exp(-b * 4.5)) continue;
    add(a, Math.asin(z), 3.6 + 2.6 * Math.sqrt(rnd()), rnd() * 0.6); n++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aMag', new THREE.Float32BufferAttribute(mag, 1));
  g.setAttribute('aWarm', new THREE.Float32BufferAttribute(col, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { ...uniforms, uAtmo, uPx: { value: 1 } },
    vertexShader: /* glsl */`
      ${ATMO_GLSL}\n${SKY_FN}
      attribute float aMag, aWarm; uniform mat3 uEq; uniform float uPx, uTime; varying vec3 vC;
      void main() {
        vec3 d = uEq * position;
        vec4 v = viewMatrix * vec4( d, 0.0 );
        gl_Position = projectionMatrix * vec4( v.xyz * 1000.0, 1.0 );
        #ifdef USE_REVERSED_DEPTH_BUFFER
          gl_Position.z = 0.0;
        #else
          gl_Position.z = gl_Position.w * 0.9999999;
        #endif
        float b = pow( 2.512, 1.2 - aMag );
        gl_PointSize = uPx * clamp( 1.9 + 1.7 * pow( b, 0.45 ), 2.0, 6.0 );
        float tw = 1.0 + 0.35 * ( 1.0 - clamp( d.y * 2.5, 0.0, 1.0 ) ) * sin( uTime * ( 5.0 + fract( position.x * 91.7 ) * 6.0 ) + position.y * 400.0 );
        float vis = smoothstep( 0.02, 0.35, d.y ) * smoothstep( 0.62 + 0.03 * aMag, 1.0, uAtmo[0].w );
        vis *= 1.0 - cloudSample( max( d, vec3( -1.0, 0.0, -1.0 ) ) ).a;
        vC = mix( vec3( 0.75, 0.87, 1.15 ), vec3( 1.2, 0.82, 0.55 ), aWarm ) * clamp( 0.22 + 1.7 * pow( b, 0.55 ), 0.0, 5.0 ) * tw * vis;
        if ( vis < 0.004 ) gl_Position = vec4( 2.0, 2.0, 0.0, 1.0 );
      }`,
    fragmentShader: /* glsl */`varying vec3 vC; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot( p, p ); gl_FragColor = vec4( vC * exp( - r * 3.2 ) * step( r, 1.0 ), 1.0 ); }`,
  });
  const pts = new THREE.Points(g, m);
  pts.frustumCulled = false; pts.renderOrder = -900; pts.name = 'stars';
  return pts;
}

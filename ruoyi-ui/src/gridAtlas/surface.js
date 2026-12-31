// Fine texture belongs to the part, so rotating or pulling it out of an assembly
// does not slide the grain across the finish. Fade out subpixel details.
export function industrialFinish(shader) {
  shader.vertexShader = 'varying vec3 shopPoint;\n' + shader.vertexShader.replace(
    '#include <begin_vertex>', '#include <begin_vertex>\nshopPoint = position;')
  shader.fragmentShader = 'varying vec3 shopPoint;\n' + shader.fragmentShader.replace(
    '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    float brushed = smoothstep(.5,.76,metalness);
    vec3 grainScale = mix(vec3(64.),vec3(12.,93.,23.),brushed);
    vec3 cell = floor(shopPoint * grainScale);
    float fade = 1. - smoothstep(.006,.035,length(fwidth(shopPoint)));
    float grain = fract(52.982 * fract(dot(cell,vec3(.06711,.00584,.02713)))) - .5;
    float variation = grain * fade;
    roughnessFactor = clamp(roughnessFactor + variation * mix(.08,.24,brushed),.12,1.);
    diffuseColor.rgb *= 1. + variation * mix(.055,.16,brushed);`)
}

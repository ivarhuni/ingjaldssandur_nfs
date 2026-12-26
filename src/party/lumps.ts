/** Soft lumps between 0 and 1, for a shader: what is thrown on something is never even. */
export const lumps=`float lump(vec3 p) {return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
float lumps(vec3 p) {
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(mix(lump(i),lump(i+vec3(1,0,0)),f.x),mix(lump(i+vec3(0,1,0)),lump(i+vec3(1,1,0)),f.x),f.y),mix(mix(lump(i+vec3(0,0,1)),lump(i+vec3(1,0,1)),f.x),mix(lump(i+vec3(0,1,1)),lump(i+vec3(1,1,1)),f.x),f.y),f.z);
}
`

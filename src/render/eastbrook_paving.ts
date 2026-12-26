// Eastbrook Vale: the civic square is (-14,-102); the south road runs
// into the fields. Blend at the edge, never change terrain or collision.
// Derive the cuts in world space so they continue across terrain chunks.
// The irregular joints and bevels cost no texture units or extra draw.
export const EASTBROOK_PAVING = /* glsl */ `
  float ebTown = 1.0 - smoothstep(56.0,86.0,length((vWPos.xz-vec2(-14.,-85.))*vec2(1.0,0.83)));
  if (ebTown > 0.0 && dirtWallW < 0.95) {
    vec2 ebP = mat2(0.94,0.342,-0.342,0.94)*vWPos.xz*vec2(1.28,1.71);
    ebP += vec2(0.04,0.05)*sin(ebP.yx*1.14) + 0.015*sin(ebP.yx*4.25 + ebP.xy);
    ebP.x += fract(floor(ebP.y)*0.4761);
    vec2 ebCell = floor(ebP);
    vec2 ebUv = fract(ebP) - 0.5;
    vec3 ebHash = fract(vec3(ebCell.xyx)*vec3(0.1031,0.1030,0.0973));
    ebHash += dot(ebHash, ebHash.yzx+33.33);
    vec2 ebRand = fract((ebHash.xx+ebHash.yz)*ebHash.zy);
    vec2 ebEdge = abs(ebUv) - vec2(0.39,0.35);
    float ebJoint = 0.108 - length(max(ebEdge*vec2(1.0,0.75),vec2(0.0)));
    float ebCut = smoothstep(0.004,0.033,ebJoint);
    float ebLip = ebCut * (1.0-smoothstep(0.024,0.067,ebJoint));
    float ebBevel = dot(ebUv,vec2(-0.2,0.36))*ebLip;
    float ebNear = 1.0-smoothstep(16.0,36.0,wocCamDist);
    vec3 ebStone = mix(vec3(0.33,0.32,0.29), vec3(0.5,0.415,0.3), ebRand.x);
    ebStone *= 0.8 + ebRand.y*0.36;
    ebStone *= mix(0.96,0.43 + 0.57*ebCut + ebBevel,ebNear);
    float ebWear = smoothstep(0.19,0.93,vSplat.y)*(1.0-vExtra.x);
    dirtAlb = mix(dirtAlb,ebStone,0.79*ebTown*ebWear*(1.0-dirtWallW));
  }
`;

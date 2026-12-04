import * as T from "three";

// Capture scene colour and optical depth together. The offscreen camera renders
// this once per source frame; the visitor only scrubs the resulting photographs.
export function inspectionLens(renderer, scene, width, height) {
  const target = new T.WebGLRenderTarget(width, height, {
    type: T.HalfFloatType,
    samples: 4,
  });
  target.depthTexture = new T.DepthTexture(width, height, T.UnsignedIntType);
  const uniforms = {
    plate: { value: target.texture },
    depth: { value: target.depthTexture },
    texel: { value: new T.Vector2(1 / width, 1 / height) },
    focus: { value: 1 },
    aperture: { value: 0 },
    ink: { value: 0 },
  };
  const sheet = new T.ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 uv0;void main(){uv0=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D plate,depth;uniform vec2 texel;uniform float focus,aperture,ink;
    varying vec2 uv0;
    float distanceAt(vec2 p){float d=texture2D(depth,p).r;return .04/(4.-d*3.99);}
    float valueAt(vec2 p){vec4 c=texture2D(plate,p);return dot(c.rgb,vec3(.2126,.7152,.0722))*c.a;}
    void main(){
      vec4 c=texture2D(plate,uv0);float z=distanceAt(uv0);
      float blur=clamp(abs(1.-focus/max(z,.01))*aperture,0.,6.);
      if(blur>.35){
        vec4 sum=vec4(c.rgb*c.a,c.a);
        for(int i=0;i<12;i++){
          float a=float(i)*2.399963;vec2 delta=vec2(cos(a),sin(a))*sqrt((float(i)+.5)/12.)*blur*texel;
          vec4 s=texture2D(plate,uv0+delta);sum+=vec4(s.rgb*s.a,s.a);
        }
        c=vec4(sum.rgb/max(.0001,sum.a),sum.a/13.);
      }
      if(ink>.001 && c.a>.02){
        vec2 delta=texel*1.5;
        float tangent=abs(valueAt(uv0+vec2(delta.x,0))-valueAt(uv0-vec2(delta.x,0)))+abs(valueAt(uv0+vec2(0,delta.y))-valueAt(uv0-vec2(0,delta.y)));
        float silhouette=abs(distanceAt(uv0+vec2(delta.x,0))-z)+abs(distanceAt(uv0+vec2(0,delta.y))-z);
        float edge=clamp(tangent*3.4+silhouette*130.,0.,1.);
        c.rgb=mix(c.rgb,vec3(.024,.030,.033)+vec3(.72,.85,.84)*edge,ink);
      }
      // Small-scale contact shadow from nearby, closer depth samples.
      // Clamp the depth separation so silhouettes never receive a dark halo.
      if(c.a>.95 && z<1.2){
        float occlusion=0.;
        for(int i=0;i<12;i++){
          float a=float(i)*2.399963;
          vec2 delta=vec2(cos(a),sin(a))*(3.+float(i)*1.7)*texel;
          float nearer=z-distanceAt(uv0+delta);
          occlusion+=smoothstep(.0007,.004,nearer)*(1.-smoothstep(.005,.021,nearer));
        }
        c.rgb*=1.-.65*occlusion/12.;
      }
      gl_FragColor=c;
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const film = new T.Scene(),
    camera2 = new T.Camera();
  film.add(new T.Mesh(new T.PlaneGeometry(2, 2), sheet));
  return function photograph(camera, focusPoint, aperture, ink) {
    if (aperture < 0.01 && ink < 0.001) {
      renderer.render(scene, camera);
      return;
    }
    uniforms.focus.value = -focusPoint
      .clone()
      .applyMatrix4(camera.matrixWorldInverse).z;
    uniforms.aperture.value = aperture;
    uniforms.ink.value = ink;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(film, camera2);
  };
}

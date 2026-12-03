// The lesson controls operate on the same WebGL context and geometry as the camera demo.
function renderOptions(gl, program, lesson, draw) {
  const root = document.getElementById("render-options");
  const settings = { depth:true, mirror:false, clockwise:false, orbitFirst:false, mipmap:true, repeats:8 };
  const definitions = {
    depth:["深度测试","Depth test"], mirror:["镜像 X 轴","Reflect X"], clockwise:["顺时针为正面","Clockwise front face"],
    orbitFirst:["先平移，再旋转","Translate before rotating"], mipmap:["启用 Mipmap","Use mipmaps"], repeats:["纹理重复次数","Texture repeats"],
  };
  const keys = { depth:["depth"], winding:["mirror","clockwise"], transforms:["orbitFirst"], filtering:["mipmap","repeats"] }[lesson] || [];
  const captions = [];
  for (const key of keys) {
    const label = document.createElement("label");
    const caption = document.createElement("span");
    const input = document.createElement("input");
    input.id = "render-" + key;
    input.type = key === "repeats" ? "range" : "checkbox";
    if (key === "repeats") { input.min="1"; input.max="16"; input.value=String(settings.repeats); }
    else input.checked=settings[key];
    input.oninput=()=>{ settings[key]=input.type==="checkbox"?input.checked:Number(input.value); draw(); };
    label.append(caption,input); root.append(label); captions.push([key,caption]);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  const size=64, pixels=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const light=(Math.floor(x/4)+Math.floor(y/4))%2;
    pixels.set(light?[220,220,190,255]:[36,55,49,255],4*(y*size+x));
  }
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
  const repeat = gl.getUniformLocation(program,"u_repeats");
  return {
    settings, localize(language) {for(const [key,caption] of captions) caption.textContent=definitions[key][language==="en"?1:0];},
    prepare() {
      if(settings.depth) gl.enable(gl.DEPTH_TEST); else gl.disable(gl.DEPTH_TEST);
      gl.frontFace(settings.clockwise?gl.CW:gl.CCW);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,settings.mipmap?gl.LINEAR_MIPMAP_LINEAR:gl.NEAREST);
      gl.uniform1f(repeat, settings.repeats);
    },
  };
}

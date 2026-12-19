let gl,prog,items=[],yaw=.3,pitch=.2,zoom=1,center,scale,shift=[0,0]
function init(){
 gl=canvas.getContext('webgl2',{alpha:true,antialias:true,preserveDrawingBuffer:true})
 if(!gl)throw Error('Enable WebGL 2 and hardware acceleration.')
 prog=gl.createProgram()
 for(let [type,src] of [[gl.VERTEX_SHADER,`#version 300 es
 layout(location=0) in vec3 pos;layout(location=1) in vec2 uv;
 uniform vec3 origin;uniform vec2 angle,pan;uniform float size,aspect;out vec2 st;
 void main(){vec3 v=(pos-origin)*size; vec2 c=cos(angle),s=sin(angle);
 float x=c.x*v.x-s.x*v.y,y=s.x*v.x+c.x*v.y;
 gl_Position=vec4(vec2(x*aspect,c.y*v.z-s.y*y)+pan,(c.y*y+s.y*v.z)*.03,1.);st=uv;}`],
 [gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;uniform sampler2D tex;uniform float cut;in vec2 st;out vec4 col;
 void main(){vec4 d=texture(tex,st);if(d.a<cut)discard;col=vec4(d.rgb,1.);}`]]){
 let sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh)
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
 gl.attachShader(prog,sh)
 }
 gl.linkProgram(prog);gl.useProgram(prog);gl.enable(gl.DEPTH_TEST)
 let last
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);last=[e.clientX,e.clientY]}
 canvas.onpointermove=e=>{if(e.buttons!==1||!last)return;let dx=e.clientX-last[0],dy=e.clientY-last[1];last=[e.clientX,e.clientY]
 if(!e.shiftKey){yaw+=dx*.012;pitch=Math.max(-1.57,Math.min(1.57,pitch+dy*.012))}else{shift[0]+=2*dx/canvas.clientWidth;shift[1]-=2*dy/canvas.clientHeight}draw()}
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.onwheel=e=>{e.preventDefault();zoom=Math.max(.1,Math.min(12,zoom*Math.exp(-e.deltaY*.001)));draw()}
 new ResizeObserver(draw).observe(canvas)
}
function reset(){yaw=.3;pitch=.2;zoom=1;shift=[0,0];draw()}
function draw(){
 if(!gl||!center||!canvas.clientHeight)return
 canvas.width=canvas.clientWidth*devicePixelRatio;canvas.height=canvas.clientHeight*devicePixelRatio
 gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 let U=n=>gl.getUniformLocation(prog,n),a=canvas.height/canvas.width
 gl.uniform2f(U('angle'),yaw,pitch);gl.uniform2fv(U('pan'),shift);gl.uniform3fv(U('origin'),center)
 gl.uniform1f(U('aspect'),a);gl.uniform1f(U('size'),scale*zoom/Math.max(1,a))
 for(let i of items){gl.bindVertexArray(i.va);gl.bindTexture(gl.TEXTURE_2D,i.tex);gl.uniform1f(U('cut'),i.cut);gl.drawElements(gl.TRIANGLES,i.n,gl.UNSIGNED_SHORT,0)}
}
function clean(){
 for(let i of items){gl.deleteBuffer(i.b);gl.deleteBuffer(i.e);gl.deleteTexture(i.tex);gl.deleteVertexArray(i.va)}
 items=[];center=null;if(gl)gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
}
function render(shapes,images){
 if(!gl)init();clean()
 let lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x)
 for(let {v,f,tex,cut} of shapes){
 for(let i=0;i<v.length;i+=5)for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],v[i+j]);hi[j]=Math.max(hi[j],v[i+j])}
 let a={va:gl.createVertexArray(),tex:gl.createTexture(),b:gl.createBuffer(),e:gl.createBuffer(),cut,n:f.length};items.push(a)
 gl.bindVertexArray(a.va);gl.bindBuffer(gl.ARRAY_BUFFER,a.b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW)
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,a.e);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(f),gl.STATIC_DRAW)
 for(let j=0;j<2;j++){gl.enableVertexAttribArray(j);gl.vertexAttribPointer(j,3-j,gl.FLOAT,false,20,j*12)}
 gl.bindTexture(gl.TEXTURE_2D,a.tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,images[tex]);gl.generateMipmap(gl.TEXTURE_2D)
 }
 center=lo.map((x,i)=>(hi[i]+x)/2);scale=1.85/Math.max(.0001,...lo.map((x,i)=>hi[i]-x));reset()
}

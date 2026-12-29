/* Draws TraderBoard's rook, everywhere it stands: a real 3D model of a turned chess piece, lit by large soft lamps, with every ray of light followed on the graphics card.

     node scripts/rook.mjs [rays per dot, 1200]      (needs Microsoft Edge or Chrome, and a graphics card; a few minutes)

   Writes the pictures in trader-behavior/src/assets, the icons, favicon.svg and logo.svg in trader-behavior/public, the rook of the waiting sign inside
   trader-behavior/index.html, and the two rook-*.webp beside this file for banners.py. Run banners.py after it. */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAYS = Number(process.argv[2] ?? 1200), HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.join(HERE, "../artifacts/trader-behavior");
const LOGO = fs.readFileSync(path.join(SITE, "src/components/Logo.tsx"), "utf8"), [SQUARES, OUTLINE] = ["SQUARES", "ROOK"].map(n => new RegExp(`${n} = "([^"]+)"`).exec(LOGO)[1]);

/** The outline of the piece from its foot to its crown, half of it, after the flat drawing in Logo.tsx: [distance from the middle, height]. */
const line = [], to = (...points) => line.push(...points);
const bow = (x0, y0, x1, y1, x2, y2, n) => { for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; line.push([u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2]); } };
to([0, .012], [.482, .012], [.488, .02], [.488, .10]);
bow(.488, .10, .488, .135, .452, .142, 4); to([.418, .146], [.418, .162]);
bow(.418, .162, .452, .17, .452, .2, 4); bow(.452, .2, .452, .232, .41, .236, 4); to([.385, .24]);
bow(.385, .24, .30, .33, .268, .52, 26); bow(.268, .52, .25, .66, .252, .80, 10); to([.272, .806]);
bow(.272, .806, .318, .812, .318, .836, 4); bow(.318, .836, .318, .86, .278, .866, 4); to([.278, .88]);
bow(.278, .88, .30, .925, .392, .965, 6); to([.40, .975], [.41, 1.315], [.402, 1.325], [.292, 1.325], [.284, 1.315], [.276, 1.13], [.262, 1.112], [0, 1.10]);

/** What it is made of, and how strong each lamp is. */
const LOOKS = {
  board: { rough: ".2", at: "vec3(-1.15,1.2,.5)", key: "14.", fill: ".3", rim: "9.", top: ".2", front: "0.", air: ".5", light: ".62", color: "vec3(1.)", floor: "vec3(0.)", metal: false },
  ivory: { color: "vec3(.90,.785,.60)", rough: ".12", at: "vec3(-1.15,1.2,.5)", key: "14.", fill: ".3", rim: "5.", top: ".2", front: "0.", air: ".10", light: ".64", floor: "vec3(.06,.10,.22)", metal: false },
  gold: { color: "vec3(1.,.67,.29)", rough: ".2", at: "vec3(-1.15,1.2,.5)", key: "9.", fill: ".8", rim: "6.", top: "1.3", front: "2.4", air: ".45", light: ".95", floor: "vec3(.50,.33,.16)", metal: true },
  navy: { color: "vec3(.007,.016,.05)", rough: ".16", at: "vec3(-1.15,1.2,.5)", key: "9.", fill: "1.", rim: "4.", top: ".4", front: ".2", air: ".5", light: ".8", floor: "vec3(.35,.33,.3)", metal: false },
};

/** The rings of the ivory and the navy piece are gold: the one above the foot and the one below the crown. */
const RINGS = "(p.y>.160&&p.y<.238&&length(p.xz)>.36)||(p.y>.808&&p.y<.870)", GOLD = LOOKS.gold.color;

/** The program for the graphics card: one ray per dot and turn, from the visitor to the thing and on to the lamps. `scene`: the piece, its shadow on the board, its mirror image in the board, or the sign's board. */
const trace = (look, up, size, scene) => `
uniform vec2 P[${line.length}];uniform int turn;uniform sampler2D last;out vec4 o;
uint s;float R(){s=s*747796405u+2891336453u;uint w=((s>>((s>>28u)+4u))^s)*277803737u;w=(w>>22u)^w;return float(w)/4294967296.;}
float outline(vec2 p){float d=dot(p-P[0],p-P[0]),g=1.;for(int i=0,j=${line.length - 1};i<${line.length};j=i,i++){vec2 e=P[j]-P[i],w=p-P[i],b=w-e*clamp(dot(w,e)/dot(e,e),0.,1.);d=min(d,dot(b,b));bvec3 k=bvec3(p.y>=P[i].y,p.y<P[j].y,e.x*w.y>e.y*w.x);if(all(k)||all(not(k)))g=-g;}return g*sqrt(d);}
float cut(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return max(a,b)+h*h*k*.25;}
float slab(vec3 p){vec3 q=abs(vec3((p.x+p.z)*.70711,p.y+.17,(p.z-p.x)*.70711))-vec3(1.8825,.17,1.8825)+.03;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-.03;}
float piece(vec3 p){${scene === "board" ? "return slab(p);" : ""}vec2 q=vec2(length(p.xz),p.y);float far=length(max(abs(q-vec2(0,.67))-vec2(.5,.67),0.));if(far>.12)return far+.01;
 float d=outline(q)-.009;for(int i=0;i<3;i++){float a=radians(60.*float(i));vec2 n=vec2(cos(a),sin(a));d=cut(d,-(max(abs(dot(p.xz,vec2(-n.y,n.x)))-.07,1.165-p.y)-.004),.02);}return d;}
vec3 facing(vec3 p){const vec2 e=vec2(.0011,-.0011);return normalize(e.xyy*piece(p+e.xyy)+e.yyx*piece(p+e.yyx)+e.yxy*piece(p+e.yxy)+e.xxx*piece(p+e.xxx));}
float lamp(vec3 d,vec3 at,float w,float h,float soft){vec3 z=normalize(at),x=normalize(cross(vec3(0,1,0),z)),y=cross(z,x);float k=dot(d,z);if(k<=0.)return 0.;vec2 a=smoothstep(vec2(w,h)+soft,vec2(w,h)-soft,abs(vec2(dot(d,x),dot(d,y))/k));return a.x*a.y;}
vec3 room(vec3 d){return mix(vec3(.03,.045,.09),vec3(.42,.47,.58),smoothstep(-.3,1.,d.y))*${look.air}+vec3(1.,.93,.80)*${look.front}*lamp(d,vec3(-.35,.35,1.),.9,.5,.45)
 +vec3(1.,.955,.88)*${look.key}*lamp(d,${look.at},.34,.7,.1)+vec3(.55,.72,1.)*${look.fill}*lamp(d,vec3(1.,.28,.42),.5,.9,.3)+vec3(1.,.86,.62)*${look.rim}*lamp(d,vec3(.75,.55,-.85),.28,.9,.12)+vec3(${look.top})*lamp(d,vec3(-.1,1.,.05),.5,.5,.3);}
vec3 anywhere(vec3 n){float a=6.2831853*R(),z=R()*2.-1.,r=sqrt(max(0.,1.-z*z));return normalize(n+vec3(r*cos(a),r*sin(a),z)*.9999);}
vec3 polish(vec3 n,float rough){float a=rough*rough,u=R(),t=6.2831853*R(),c=sqrt((1.-u)/(1.+(a*a-1.)*u)),r=sqrt(1.-c*c);vec3 x=normalize(cross(abs(n.y)<.9?vec3(0,1,0):vec3(1,0,0),n));return normalize(x*r*cos(t)+cross(n,x)*r*sin(t)+n*c);}
void main(){s=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(turn)*26699u+1u;R();R();
 vec3 back=vec3(0,${Math.sin(up)},${Math.cos(up)}),high=cross(back,vec3(1,0,0));vec2 uv=(gl_FragCoord.xy+vec2(R(),R())-.5)/vec2(${size.w}.,${size.h}.);
 vec3 at=vec3(${size.left.toFixed(3)}+uv.x*${size.span.toFixed(3)},0,0)+high*(uv.y*${size.top + size.low}-${size.low})+back*4.,go=-back,c=vec3(0),k=vec3(1);float seen=0.,much=1.;bool shiny=false;
 ${scene === "shadow" ? `{at+=go*(-at.y/go.y);go=anywhere(vec3(0,1,0));float l=dot(room(go),vec3(1)),t=.004;bool dark=false;for(int i=0;i<160;i++){float d=piece(at+go*t);if(d<.0006){dark=true;break;}t+=d;if(t>4.)break;}o=texelFetch(last,ivec2(gl_FragCoord.xy),0)+vec4(dark?l:0.,l,0,1);return;}` : ""}
 ${scene === "mirror" ? "at+=go*(-at.y/go.y);go=reflect(go,polish(vec3(0,1,0),.10));much=.34*exp(-6.*max(0.,length(at.xz)-.45));at.y=.003;" : ""}
 for(int b=0;b<6;b++){float t=b==0${scene === "mirror" ? "&&false" : ""}?${scene === "board" ? "1." : "2.2"}:.004,g=${scene === "board" ? "1e9" : "go.y<-1e-4?-at.y/go.y:1e9"};bool hit=false;for(int i=0;i<220;i++){float d=piece(at+go*t);if(d<.0004){hit=true;break;}t+=d*.92;if(t>7.)break;}
  if(!hit||g<t){if(b==0)break;if(g<1e8&&g>0.){vec3 p=at+go*g;k*=shiny?${LOOKS.gold.floor}:${look.floor};if(length(p.xz)>3.){c+=k*.5;break;}at=p+vec3(0,.002,0);go=anywhere(vec3(0,1,0));continue;}c+=k*room(go);break;}
  seen=1.;vec3 p=at+go*t,n=facing(p);if(dot(n,go)>0.)n=-n;at=p+n*.0022;float f=pow(1.-max(0.,dot(n,-go)),5.);
  bool metal=${look.metal};vec3 color=${look.color};float rough=${look.rough};
  ${scene === "board" ? `{vec2 q=vec2(p.x+p.z,p.z-p.x)*.70711;float rim=max(abs(q.x),abs(q.y));vec2 m=floor(q/.94125+2.);color=n.y<.5?vec3(.006,.011,.03):mod(m.x+m.y,2.)<.5?vec3(.036,.072,.19):vec3(.0075,.018,.060);if(rim>1.815&&n.y>.3){metal=true;color=${GOLD};rough=.42;}}`
    : look.metal ? "" : `if(${RINGS}){metal=true;color=${GOLD};rough=.17;}`}
  shiny=metal;if(metal||R()<.045+.716*f){go=reflect(go,polish(n,rough));if(dot(go,n)<=0.)break;if(metal)k*=mix(color,vec3(1),f);}else{k*=color;go=anywhere(n);}
  if(b>2){float q=max(k.x,max(k.y,k.z));if(R()>q)break;k/=q;}}
 o=texelFetch(last,ivec2(gl_FragCoord.xy),0)+vec4(min(c,vec3(14.)),1)*seen*much;}`;
/** The shadow is dark by the share of the light that the piece keeps away. */
const develop = (look, scene) => scene === "shadow" ? `uniform sampler2D last;uniform float n;out vec4 o;void main(){vec4 v=texelFetch(last,ivec2(gl_FragCoord.xy),0);vec2 e=gl_FragCoord.xy/vec2(textureSize(last,0));o=vec4(.012,.024,.07,.9*pow(v.r/v.g,.8)*smoothstep(1.,.6,e.x)*smoothstep(1.,.9,e.y)*smoothstep(0.,.03,min(e.x,e.y)));}` : `uniform sampler2D last;uniform float n;out vec4 o;void main(){vec4 v=texelFetch(last,ivec2(gl_FragCoord.xy),0)/n;vec3 c=v.a>0.?v.rgb/v.a*${look.light}:vec3(0);
 c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);o=vec4(clamp(mix(12.92*c,1.055*pow(max(c,vec3(0)),vec3(1./2.4))-.055,step(.0031308,c)),0.,1.),v.a);}`;

/** Runs inside the browser. */
const studio = `
async function shoot({w,h,trace,develop,line,rays}){
  const c=Object.assign(document.createElement("canvas"),{width:w,height:h}),gl=c.getContext("webgl2",{premultipliedAlpha:false,preserveDrawingBuffer:true});gl.getExtension("EXT_color_buffer_float");
  const program=body=>{const p=gl.createProgram();for(const[kind,text]of[[gl.VERTEX_SHADER,"in vec2 a;void main(){gl_Position=vec4(a,0,1);}"],[gl.FRAGMENT_SHADER,body]]){const x=gl.createShader(kind);gl.shaderSource(x,"#version 300 es\\nprecision highp float;precision highp int;"+text);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(x));gl.attachShader(p,x);}gl.bindAttribLocation(p,0,"a");gl.linkProgram(p);return p;};
  const sheet=()=>{const t=gl.createTexture(),f=gl.createFramebuffer();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,w,h,0,gl.RGBA,gl.FLOAT,null);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);return{t,f};};
  const p=program(trace),q=program(develop);let a=sheet(),b=sheet();
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.viewport(0,0,w,h);
  gl.useProgram(p);gl.uniform2fv(gl.getUniformLocation(p,"P"),new Float32Array(line));const turn=gl.getUniformLocation(p,"turn");
  for(let i=0;i<rays;i++){gl.bindFramebuffer(gl.FRAMEBUFFER,b.f);gl.bindTexture(gl.TEXTURE_2D,a.t);gl.uniform1i(turn,i);gl.drawArrays(gl.TRIANGLES,0,3);[a,b]=[b,a];if(i%8==7){gl.finish();await new Promise(r=>setTimeout(r));}}
  gl.useProgram(q);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,a.t);gl.uniform1f(gl.getUniformLocation(q,"n"),rays);gl.drawArrays(gl.TRIANGLES,0,3);
  if(gl.getError())throw Error("the graphics card gave up");return c.toDataURL();
}
async function stack(under,piece){
  const load=async src=>{const i=new Image();i.src=src;await i.decode();return i;},[a,b,top]=await Promise.all([...under,piece].map(load)),c=Object.assign(document.createElement("canvas"),{width:a.width,height:a.height}),x=c.getContext("2d");
  // Soft, because grain in see-through parts makes a WebP picture four times as heavy.
  x.filter="blur(7px)";x.drawImage(a,0,0);x.filter="blur(4px)";x.drawImage(b,0,0);x.filter="none";x.drawImage(top,a.width*.08/2.3,0);return c.toDataURL();
}
async function resize(src,w,type,quality){
  const i=new Image();i.src=src;await i.decode();const h=Math.round(i.height*w/i.width);let c=i,cw=i.width,ch=i.height;
  const step=(W,H)=>{const n=Object.assign(document.createElement("canvas"),{width:W,height:H}),x=n.getContext("2d");x.imageSmoothingQuality="high";x.drawImage(c,0,0,W,H);c=n;cw=W;ch=H;};
  while(cw>2*w)step(cw>>1,ch>>1);step(w,h);return c.toDataURL(type,quality);
}`;

const EDGE = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/chromium", "/usr/bin/google-chrome"].find(f => fs.existsSync(f));
const sleep = ms => new Promise(r => setTimeout(r, ms)), profile = fs.mkdtempSync(path.join(os.tmpdir(), "rook-"));
const browser = spawn(EDGE, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--ignore-gpu-blocklist", "about:blank"], { stdio: "ignore" });
const door = path.join(profile, "DevToolsActivePort");
for (let i = 0; i < 100 && !fs.existsSync(door); i++) await sleep(100);
await sleep(300);
const port = fs.readFileSync(door, "utf8").split("\n")[0], tab = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === "page");
const ws = new WebSocket(tab.webSocketDebuggerUrl), waiting = new Map(); let asked = 0;
await new Promise(r => { ws.onopen = r; });
ws.onmessage = m => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); };
const send = (method, params = {}) => new Promise(done => { const id = ++asked; waiting.set(id, done); ws.send(JSON.stringify({ id, method, params })); });
const run = async expression => { const { result: r } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? "failed"); return r.result.value; };
const save = (file, uri) => { fs.writeFileSync(file, Buffer.from(uri.split(",")[1], "base64")); console.log(path.relative(SITE, file), fs.statSync(file).size, "bytes"); };

try {
  await run(studio);
  /** The piece in one look, seen from `degrees` above the board. On a slanted board that is 30; standing before the logo it is 14. Logo.tsx holds the two shapes and where the foot is. */
  const shoot = async (name, degrees, scene = "piece", left = -.52, right = .52) => {
    const up = degrees * Math.PI / 180, board = scene === "board", span = right - left, top = board ? 1.42 : 1.325 * Math.cos(up) + .41 * Math.sin(up) + .03, low = board ? 1.72 : .488 * Math.sin(up) + (scene === "piece" ? .03 : .33), w = board ? 680 : Math.round(512 * span / 1.04), h = Math.round(w * (top + low) / span), look = { ...LOOKS[name], ...(scene === "shadow" && { rim: "0." }) };
    const uri = await run(`shoot(${JSON.stringify({ w, h, trace: trace(look, up, { w, h, left, span, top, low }, scene), develop: develop(look, scene), line: line.flat(), rays: RAYS })})`);
    console.log(name, scene, degrees, "shape", (h / w).toFixed(4), "foot", (top / (top + low)).toFixed(4)); return uri;
  };
  const small = (uri, w, type = "image/webp", quality = .86) => run(`resize(${JSON.stringify(uri)},${w},${JSON.stringify(type)},${quality})`);
  const assets = path.join(SITE, "src/assets"), open = path.join(SITE, "public");

  const ivory = await shoot("ivory", 30), gold = await shoot("gold", 30), navy = await shoot("navy", 14), standing = await shoot("ivory", 14), lit = await shoot("gold", 14), table = await shoot("board", 30, "board", -2.8284, 2.8284);
  // On a board the piece keeps the light away and is mirrored a little in the polish: a wider picture, with room for the shadow on its right.
  const wide = [-.6, 1.7], shadow = await shoot("ivory", 30, "shadow", ...wide), stand = async (piece, name) => run(`stack(${JSON.stringify([shadow, await shoot(name, 30, "mirror", ...wide)])},${JSON.stringify(piece)})`);
  const ivoryStands = await stand(ivory, "ivory"), goldStands = await stand(gold, "gold");
  save(path.join(assets, "rook.webp"), await small(ivory, 288)); save(path.join(assets, "rook-board.webp"), await small(ivoryStands, 636)); save(path.join(assets, "rook-board-gold.webp"), await small(goldStands, 420));
  save(path.join(HERE, "rook-ivory.webp"), await small(standing, 288)); save(path.join(HERE, "rook-navy.webp"), await small(navy, 288));
  save(path.join(assets, "rook-logo.webp"), await small(standing, 88)); save(path.join(assets, "rook-logo-gold.webp"), await small(lit, 88));

  /** The two pictures of the waiting sign: its board, then the rook. */
  const page = path.join(SITE, "index.html"), sign = [await small(table, 560, "image/webp", .8), await small(ivoryStands, 240, "image/webp", .82)];
  fs.writeFileSync(page, fs.readFileSync(page, "utf8").replace(/(<image [^>]*href=")[^"]*/g, (_, before) => before + sign.shift()));

  /** The logo's board with the rook before it and its shadow, as in Logo.tsx. `edge`: how round the corners are. `size`: smaller where a phone cuts the icon into a shape of its own. */
  const mark = (rook, edge, size = 1, px = 32) => `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 32 32"><title>TraderBoard</title><linearGradient id="f" gradientUnits="userSpaceOnUse" x1="0" y1="26.4" x2="0" y2="5.7"><stop stop-color="#040a18" stop-opacity=".95"/><stop offset="1" stop-color="#040a18" stop-opacity=".45"/></linearGradient><clipPath id="r"><rect width="32" height="32" rx="${edge}"/></clipPath><g clip-path="url(#r)"><rect width="32" height="32" fill="#15294F"/><path d="${SQUARES}" fill="#29457C"/><g transform="translate(16 16) scale(${size}) translate(-16 -16)"><path d="${OUTLINE}" fill="url(#f)" transform="translate(16 26.4) skewX(-25) scale(1 .78) translate(-16 -26.4)"/><image href="${rook}" x="7.6" y="3.4" width="16.8" height="25.2"/></g></g></svg>\n`;
  const web = await small(standing, 128);
  fs.writeFileSync(path.join(open, "favicon.svg"), mark(web, 7.5)); fs.writeFileSync(path.join(open, "logo.svg"), mark(web, 7.5, 1, 48));
  for (const [name, px, edge, size] of [["icon-192", 192, 7.5], ["icon-512", 512, 7.5], ["apple-touch-icon", 180, 0], ["icon-maskable-512", 512, 0, .8]])
    save(path.join(open, "icons", `${name}.png`), await small(`data:image/svg+xml,${encodeURIComponent(mark(standing, edge, size, px))}`, px, "image/png"));
} finally {
  await Promise.race([send("Browser.close"), sleep(1500)]); ws.close(); browser.kill(); await sleep(300);
  try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the browser still holds its folder: Windows clears it later */ }
}

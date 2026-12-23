/* Skylight: the sky. Two WebGL passes: clouds and light at low resolution, then stars, sun, moon, land, rain and snow at full. */
import { clamp, mix, sst, snowy } from './data.js';
const R = Math.PI / 180;

const SCENE = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 uv;out vec4 o;
uniform float uAsp,uTime,uCov,uFog,uSteps;uniform vec2 uWind;uniform vec3 uZen,uMid,uLow,uHor,uGlow,uLit,uShade,uSun,uKey,uFlash;uniform sampler2D uNoise;
float n3(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 q=p.xy+vec2(37.,239.)*p.z+f.xy;vec2 r=textureLod(uNoise,(q+.5)/256.,0.).yx;return mix(r.x,r.y,f.z);}
vec3 ray(vec2 p){p=(p-.5)*vec2(uAsp,1.)*1.453;vec3 r=normalize(vec3(p,1.));const float c=.9597,s=.2812;return vec3(r.x,c*r.y+s*r.z,c*r.z-s*r.y);}
const float B=1.4,H=1.5;
float dens(vec3 p,int oct){float h=(p.y-B)/H;if(h<0.||h>1.)return 0.;
  vec3 q=p*vec3(.62,.95,.62)+vec3(uWind.x,uTime*.006,uWind.y);
  float f=.5*n3(q);q=q*2.03+3.1;f+=.27*n3(q);q=q*2.05+1.7;f+=.135*n3(q);if(oct>3){q=q*2.1+5.;f+=.07*n3(q);}if(oct>4){q=q*2.2;f+=.035*n3(q);}
  float big=n3(p*vec3(.2,.1,.2)+vec3(uWind.x*.4,7.,uWind.y*.4));f+=(big-.5)*.36*(1.-uCov*.6);
  float th=mix(.92,.2,pow(uCov,.6)),sh=smoothstep(0.,.2,h)*smoothstep(1.,.35,h);
  return clamp((f*mix(.62,1.,sh)-th)*mix(5.,3.,uCov),0.,1.)*smoothstep(0.,.08,h);}
void main(){vec3 rd=ray(uv);float el=max(rd.y,0.);
  vec3 sky=mix(uHor,uLow,smoothstep(0.,.15,el));sky=mix(sky,uMid,smoothstep(.09,.45,el));sky=mix(sky,uZen,smoothstep(.34,.82,el));
  float sd=max(dot(rd,uSun),0.),az=max(dot(normalize(rd.xz+1e-5),normalize(uSun.xz+1e-5)),0.);
  sky=mix(sky,uGlow,clamp(exp(-el*7.)*pow(az,6.)*.75+pow(sd,24.)*.5+pow(sd,220.)*.6,0.,1.)*step(-.2,uSun.y)*uKey.z);
  float T=1.;vec3 C=vec3(0.);
  if(rd.y>.015){
    vec2 c=rd.xz/(rd.y+.12);float w=n3(vec3(c*vec2(1.1,3.)+uWind*.3,2.));w=.6*w+.4*n3(vec3(c*vec2(3.3,9.)+uWind*.3+w*2.,5.));
    float ci=smoothstep(.5,.95,w)*.5*smoothstep(.02,.25,rd.y)*smoothstep(0.,.12,uCov)*(1.-uCov*.8);sky=mix(sky,mix(uShade,uLit,.75),ci);
    float t0=B/rd.y,t1=min((B+H)/rd.y,t0+7.),dt=(t1-t0)/uSteps,jit=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
    if(t0<26.&&uCov>.01){float t=t0+dt*jit;vec3 L=normalize(vec3(uKey.x,max(uKey.y,.12),1.));
      float ph=.55+.9*pow(sd,6.)+1.6*pow(sd,60.);
      for(int i=0;i<40;i++){if(float(i)>=uSteps)break;vec3 p=rd*t;float d=dens(p,5);
        if(d>.004){float s=dens(p+L*.24,4)+.8*dens(p+L*.62,3),li=exp(-s*1.65),h=(p.y-B)/H;
          vec3 c2=mix(uShade*(.72+.4*h),uLit*mix(1.,ph,uKey.z),clamp(li*(.45+.75*h)+.1,0.,1.));
          c2*=.74+.5*n3(vec3(p.x*.9+uWind.x*.8,p.y*1.4,p.z*.9+uWind.y*.8));
          c2+=uFlash.z*vec3(.8,.85,1.)*exp(-6.*distance(uv*vec2(uAsp,1.),uFlash.xy*vec2(uAsp,1.)))*(.4+li);
          float a=1.-exp(-d*dt*5.2);C+=T*a*c2;T*=1.-a;if(T<.02)break;}
        t+=dt;}
      float hz=smoothstep(26.,9.,t0);C*=hz;T=mix(1.,T,hz);C+=T*(1.-hz)*mix(uHor,uShade,uCov*.6)*uCov*.8;T*=1.-(1.-hz)*uCov*.8;}
    else{C=mix(uHor,uShade,uCov*.6)*uCov*.8;T=1.-uCov*.8;}
  }else{C=mix(uHor,uShade,uCov*.6)*uCov*.8;T=1.-uCov*.8;}
  vec3 c=sky*T+C;c=mix(c,mix(uHor,uLit,.35),uFog*smoothstep(.75,.0,el)*.85);
  o=vec4(sqrt(clamp(c,0.,1.)),T*(1.-uFog*.8));}`;

const FINAL = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 uv;out vec4 o;
uniform float uAsp,uTime,uRain,uSnow,uFog,uNight,uFrost,uSlant,uWhite,uMoonR,uPhase,uMoonOn,uSunOn,uPx,uGlass;uniform int uGround,uLook;
uniform vec2 uSunP,uMoonP;uniform vec3 uHill,uLit,uGlow,uFlash;uniform sampler2D uScene,uNoise;
const float HZ=.298;
float h1(float n){return fract(sin(n*91.345)*47453.5453);}
vec2 h2(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/256.,0.).x;}
float ridge(float x,float s){return n2(vec2(x*1.6,s))*.55+n2(vec2(x*4.1,s+7.))*.28+n2(vec2(x*11.,s+13.))*.1+n2(vec2(x*46.,s+19.))*.035;}
vec4 scene(vec2 p,float lod){p=clamp(p,.002,.998);if(lod<.6)return textureLod(uScene,p,lod);vec2 e=vec2(exp2(lod)*.55)/vec2(textureSize(uScene,0));
  return(textureLod(uScene,p,lod)*2.+textureLod(uScene,p+e,lod)+textureLod(uScene,p-e,lod)+textureLod(uScene,p+vec2(e.x,-e.y),lod)+textureLod(uScene,p+vec2(-e.x,e.y),lod))/6.;}
float star(vec2 p,float g,float th){p*=g;vec2 i=floor(p),f=fract(p)-.5,r=h2(i);float k=step(th,r.x);vec2 q=(h2(i+9.)-.5)*.7;float d=length(f-q)*uPx/g;return k*exp(-d*d*1.1)*(.72+.28*sin(uTime*(1.+r.y*3.)+r.y*40.))*(.35+.65*r.y);}
vec3 heaven(vec2 p,float lod){vec4 s=scene(p,max(lod,.8));vec3 c=s.rgb*s.rgb;vec2 q=vec2(p.x*uAsp,p.y);
  if(uNight>.01&&lod<2.){vec2 r=q+vec2(uTime*.0004,0.);float b=star(r,26.,.72)+.7*star(r+3.,55.,.8)+.4*star(r+8.,90.,.8),m=n2(r*vec2(3.,5.)+4.)*n2(r*9.)*exp(-pow((r.x-.1-r.y*.55+.12)*4.2,2.));c+=(b*vec3(.95,.97,1.)+m*vec3(.10,.11,.19))*uNight*s.a*s.a*smoothstep(HZ,HZ+.2,p.y);}
  vec2 md=(q-vec2(uMoonP.x*uAsp,uMoonP.y))/uMoonR;float ml=length(md);
  if(uMoonOn>.01){c+=vec3(.32,.38,.55)*exp(-ml*.55)*uMoonOn*(.2+.8*s.a)*.55*(.5-.5*cos(uPhase));
    if(ml<1.06){vec2 d=mat2(.94,.34,-.34,.94)*md;vec3 n=vec3(d,sqrt(max(0.,1.-dot(d,d))));vec3 L=vec3(sin(uPhase),0.,-cos(uPhase));float lit=smoothstep(-.06,.22,dot(n,L));
      float ma=smoothstep(.42,.68,n2(d*2.1+vec2(11.3,4.2))*.65+n2(d*5.+3.)*.35),cr=n2(d*13.+1.)*.12;vec3 mc=vec3(1.,.975,.92)*(1.-.34*ma-cr)*(lit*.96+.035);
      c=mix(c,mix(c+mc*.4,mc,clamp(lit+uNight,0.,1.)),smoothstep(1.05,.97,ml)*s.a*s.a*uMoonOn*(1.-uFrost));}}
  if(uSunOn>.01){float d=distance(q,vec2(uSunP.x*uAsp,uSunP.y));c+=uGlow*(smoothstep(.034+.05*uFrost,.027-.02*uFrost,d)*1.1*(1.-.85*uFrost)+exp(-d*16.)*.42+exp(-d*5.)*.12)*uSunOn*s.a*s.a*(1.-.6*uRain);}
  return c;}
vec3 ridges(vec3 c,vec2 p,float lod,float base,int n){float x=(p.x-.5)*uAsp,sf=.0015+.004*lod;vec3 hz=textureLod(uScene,vec2(p.x,HZ+.03),4.).rgb;hz*=hz;
  for(int i=0;i<3;i++){if(i>=n)break;float k=float(i),y=base+.052-k*.03+(ridge(x*(1.+k*.5)+k*5.3,k*3.1+2.)-.45)*(.085-.012*k),a=smoothstep(y+sf,y-sf,p.y);
    vec3 hc=mix(hz,uHill,.42+.24*k);hc=mix(hc,uLit*.9,uWhite*(.42+.1*k)*smoothstep(-.09,.0,p.y-y));hc=mix(hc,hz*1.02,(.55-.12*k)*smoothstep(.0,-.055,p.y-y)+uFog*.6);c=mix(c,hc,a);}return c;}
vec3 city(vec3 c,vec2 p,float lod){vec3 hz=textureLod(uScene,vec2(p.x,HZ+.03),4.).rgb;hz*=hz;float x=(p.x-.5)*uAsp;
  for(int k=0;k<3;k++){float kk=float(k),sc=16.-3.2*kk,cx=floor(x*sc+kk*3.7),fx=fract(x*sc+kk*3.7),r=h1(cx+kk*70.),mid=exp(-pow((cx-kk*3.7)/sc*2.2,2.));
    float top=HZ-.03*kk+.012+(r*r*.11+.02)*(.35+.9*mid)*(1.-.12*kk),gap=.04+.12*h1(cx*3.+kk);if(r>.86)top+=smoothstep(.5,.44,abs(fx-.5)*8.)*.03;
    float in_=step(gap,fx)*step(fx,1.-gap*.5)*smoothstep(top+.0012+.003*lod,top-.0012,p.y);vec3 b=mix(hz,uHill*.8,.46+.22*kk);b=mix(b,hz,.35*smoothstep(top,HZ-.12,p.y)+uFog*.6);
    vec2 g=vec2(fx*(5.+floor(r*4.)),p.y*uPx/9.);vec2 gi=floor(g);vec2 gf=fract(g);float on=step(.58,h1(gi.x*7.+gi.y*13.+cx*31.+kk));float win=on*step(.25,gf.x)*step(gf.x,.75)*step(.3,gf.y)*step(gf.y,.72)*step(p.y,top-.004);
    b+=win*mix(vec3(1.,.72,.38),vec3(.8,.88,1.),step(.8,h1(gi.x+gi.y*5.)))*uNight*.5*(1.-uFog*.7)*step(lod,1.);c=mix(c,b,in_);}return c;}
vec3 world(vec2 p,float lod){
  if(uGround==1&&p.y<HZ-.004){float d=(HZ-p.y)/HZ,w=(n2(vec2(p.x*uAsp*18.*(1.3-d),p.y*220./(.25+d)+uTime*.9))-.5)+(n2(vec2(p.x*uAsp*44.,p.y*420./(.25+d)-uTime*1.4))-.5)*.6;
    vec2 q=vec2(p.x+w*.016*(.3+d),2.*HZ-p.y+w*.03*(.25+d)+.004);vec3 c=ridges(heaven(q,max(lod,.8)),q,lod+1.,HZ,2);c=mix(c*vec3(.72,.8,.88),uHill*1.3,.12+.35*d);return c+smoothstep(.36,.5,w)*.05*(uLit+.2);}
  vec3 c=heaven(p,lod);
  if(uGround==0)c=ridges(c,p,lod,HZ-.02,3);else if(uGround==1)c=ridges(c,p,lod,HZ,2);else if(uGround==2)c=city(c,p,lod);
  if(uGround==3&&p.y<HZ){vec3 s=scene(vec2(p.x,HZ+.01),3.).rgb;c=mix(c,s*s,smoothstep(HZ,HZ-.1,p.y));}
  return c;}
vec3 bead(vec2 d,float r){float l=length(d)/r;return l<1.?vec3(d/r*l,smoothstep(1.,.75,l)):vec3(0.);}
vec4 glass(vec2 p,float t,float amt){vec3 b=vec3(0.);float clear=0.;
  for(int k=0;k<2;k++){float cols=k==0?6.:9.,kk=float(k);vec2 q=p+vec2(kk*.31,kk*.7);float id=floor(q.x*cols),fx=fract(q.x*cols)-.5,a=h1(id*7.3+kk*31.+1.),cyc=1.25;
    float y=q.y/cyc+t*(.05+.09*a)+h1(id*3.1+9.),row=floor(y),fy=fract(y),rr=h1(id*1.7+row*17.3+kk);if(rr>amt)continue;
    float w=t*(.5+a)+rr*40.,pos=.42+.12*sin(w)+.05*sin(w*2.3),px=(h1(rr*77.)-.5)*.44+.1*sin(q.y*10.+id*3.)+.05*sin(q.y*23.+id);vec2 d=vec2((fx-px)/cols,(fy-pos)*cyc);
    float r=.0095+.0085*h1(rr*13.)-.003*kk;d.y*=d.y>0.?.62:1.;vec3 v=bead(d,r);if(v.z>b.z)b=v;
    float up=(fy-pos)*cyc;if(up>0.&&up<.42){float ww=r*.62*(1.-up/.42);clear=max(clear,smoothstep(ww,ww*.55,abs(d.x)));float g=fract(q.y*34.)-.5;vec3 v2=bead(vec2(d.x+(h1(floor(q.y*34.)+id)-.5)*.004,g/34.),ww*.7);if(v2.z>b.z)b=v2;}}
  for(int k=0;k<2;k++){float g=k==0?20.:38.;vec2 q=p*g+float(k)*5.,i=floor(q),r=h2(i+float(k)*40.);float life=fract(t*(.04+.05*r.y)+r.x*9.);if(r.x<amt*.62){vec2 c=(h2(i+3.)-.5)*.6;vec3 v=bead((fract(q)-.5-c)/g,(.13+.2*r.y)/g*smoothstep(0.,.08,life)*smoothstep(1.,.75,life)+1e-4);if(v.z>b.z)b=v;}}
  return vec4(b,clear);}
vec3 grade(vec3 c){float l=dot(c,vec3(.3,.55,.15));
  if(uLook==1)return mix(vec3(l),c,1.38)*1.02;
  if(uLook==2){c=mix(vec3(l),c,.86);c=c*vec3(1.06,.99,.88)+vec3(.018,.012,.022);return mix(c,smoothstep(0.,1.,c),.25);}
  if(uLook==3)return mix(vec3(l),c,.42)*.72+vec3(.02,.05,.13)+l*vec3(-.02,.05,.2);
  if(uLook==4)return vec3(pow(l,1.12)*1.04);
  if(uLook==5)return mix(vec3(l),c,.7)*.62+vec3(.17,.12,.2)+l*vec3(.16,.08,.12);
  return c;}
void main(){vec2 p=uv,q=vec2(uv.x*uAsp,uv.y);float lod=uFrost*4.3,gl=uRain*(1.-uFrost)*uGlass;vec4 d=vec4(0.);
  if(gl>.02){d=glass(q,uTime,clamp(.22+gl*.7,0.,.92));p=mix(p,p-d.xy*vec2(1./uAsp,1.)*.17,d.z);lod=max(lod,2.1*min(1.,gl*2.4)*(1.-d.z)*(1.-d.w));}
  vec3 c=world(p,lod);
  if(d.z>0.){float e=length(d.xy);c=mix(c,c*(1.08-.5*e*e)+.12*smoothstep(.45,.95,dot(normalize(d.xy+1e-4),vec2(-.5,.86))*e)*(uLit+.25),d.z*min(1.,gl*4.));}
  float vis=1.-.75*uFrost;
  if(uRain>.01){float s=0.;for(int k=0;k<3;k++){float kk=float(k),sc=16.+14.*kk;vec2 r=q;r.x+=r.y*uSlant+kk*.37;r*=vec2(sc,1.5+.55*kk);float col=floor(r.x);r.y+=uTime*(3.6+.8*kk)+h1(col+kk*50.)*9.;vec2 i=vec2(col,floor(r.y));float a=h1(i.x*3.1+i.y*7.7+kk);
    if(a<uRain*.85+.06){float x=abs(fract(r.x)-.5-(h1(a*91.)-.5)*.7),y=fract(r.y);s+=smoothstep(.055,.0,x)*smoothstep(0.,.3,y)*smoothstep(.62,.3,y)*(.3-.06*kk);}}c+=s*mix(uLit,vec3(1.),.4)*vis*.8;}
  if(uSnow>.01){float s=0.;for(int k=0;k<7;k++){float kk=float(k),sc=4.+kk*4.2;vec2 r=q*sc;r.y+=uTime*(.42+.07*kk)*(1.+kk*.28);r.x+=r.y*uSlant*.9+sin(uTime*.5+kk*2.+r.y*.6)*.32;vec2 i=floor(r),a=h2(i+kk*31.);if(a.x<uSnow*.7+.1){vec2 e=fract(r)-.5-(h2(i+7.)-.5)*.6;float z=(k<2?.17:.115)*(.5+a.y*.7);s+=smoothstep(z,k<2?0.:z*.35,length(e))*(k<2?.38:.8-.05*kk);}}c=mix(c,mix(uLit,vec3(1.),.65),clamp(s,0.,1.)*vis);}
  c+=uFlash.z*vec3(.35,.4,.55)*.35;c=grade(c);
  c*=mix(1.,.8,smoothstep(.45,1.,uv.y)*(1.-uNight));c*=mix(1.,.62,smoothstep(.52,.3,uv.y)*(uGround==2?1.:1.-uNight)*(1.-uFrost));c*=mix(1.,.6,uFrost);
  c=sqrt(clamp(c,0.,1.));c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.;
  o=vec4(c,1.);}`;

/* Colours by the height of the sun over the horizon: overhead, middle, low, horizon, glow of the sun, lit cloud, cloud in shade */
const hex = s => [0, 2, 4].map(i => (parseInt(s.slice(i, i + 2), 16) / 255) ** 2);
const KEYS = [[-18, '04060f', '080d20', '0d152c', '141e3a', '1a1a30', '2b3650', '0b1120'], [-12, '070c22', '0d1839', '182851', '2a3a68', '46365c', '36425f', '101830'], [-8, '0c1738', '162a60', '304787', '64618f', 'c56f5c', '6f6a8e', '1d2748'],
  [-5, '132454', '25427f', '5767a0', 'b08c9a', 'ff8c5a', 'c58a94', '333d68'], [-2, '1c366c', '385a9a', '8a8cb4', 'e4a48c', 'ff8f48', 'f2a786', '4d5480'], [0, '234479', '46699f', '9c9dbb', 'f0b084', 'ff9d48', 'ffbd8c', '606a94'], [3, '27528e', '4d7fba', '93b0d0', 'efcca2', 'ffc06c', 'ffdcb4', '7486aa'],
  [8, '2460a8', '4889cc', '84b5df', 'cbdde6', 'ffdf9f', 'fff3e0', '869cbb'], [20, '1d5db0', '3a84d0', '72b0e6', 'b2d6ef', 'fff0c8', 'ffffff', '8fa7c6'], [50, '1858b2', '307ccf', '64a8e6', 'a0cdf0', 'fff6dc', 'ffffff', '94adcc']].map(k => [k[0], ...k.slice(1).map(hex)]);
export function palette(el) { let i = 0; while (i < KEYS.length - 2 && KEYS[i + 1][0] < el) i++; const a = KEYS[i], b = KEYS[i + 1], k = sst(a[0], b[0], el); return a.slice(1).map((c, j) => c.map((v, m) => mix(v, b[j + 1][m], k))); }
export const css = c => 'rgb(' + c.map(x => Math.round(Math.sqrt(clamp(x)) * 255)) + ')';
// A still sky for the city list, from the same colours
export const backdrop = (el, cover) => { const [z, m, l, h, , , sh] = palette(el), g = (c, k = clamp(cover / 100) * .55) => css(c.map((x, i) => mix(x, sh[i], k))); return 'linear-gradient(200deg,' + [g(z), g(m), g(l)] + ')'; };

const NOISE = (() => { const o = new Uint8Array(262144); let s = 1337; const a = Float32Array.from({ length: 65536 }, () => (s = (s * 16807) % 2147483647) / 2147483647); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = (y * 256 + x) * 4; o[i] = a[i / 4] * 255; o[i + 1] = a[((y - 239 + 256) & 255) * 256 + ((x - 37 + 256) & 255)] * 255; o[i + 2] = o[i + 3] = 255; } return o; })();
const noise = (x, y) => { const X = Math.floor(x), Y = Math.floor(y), f = x - X, g = y - Y, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), q = (a, b) => NOISE[(((Y + b) & 255) * 256 + ((X + a) & 255)) * 4] / 255; return mix(mix(q(0, 0), q(1, 0), u), mix(q(0, 1), q(1, 1), u), w); };
export function paintMoon(cv, ph) {   // the moon card: the true phase, with seas and craters
  const n = cv.width, c = cv.getContext('2d'), im = c.createImageData(n, n), e = ph * R, L = [Math.sin(e), -Math.cos(e)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i - n / 2 + .5) / (n / 2 - 3), y = -(j - n / 2 + .5) / (n / 2 - 3), r2 = x * x + y * y; if (r2 > 1.03) continue; const X = .94 * x - .34 * y, Y = .34 * x + .94 * y, z = Math.sqrt(Math.max(0, 1 - r2)), rough = (noise(X * 26 + 60, Y * 26 + 60) - .5) * .16 * (1 - z * .5), l = sst(-.05, .3, X * L[0] + z * L[1] + rough), m = sst(.42, .68, noise(X * 2.1 + 11.3, Y * 2.1 + 4.2) * .65 + noise(X * 5 + 3, Y * 5 + 3) * .35), b = (1 - .36 * m - noise(X * 15 + 40, Y * 15 + 40) * .14) * (l * .97 + .05), k = (j * n + i) * 4; im.data[k] = 255 * b; im.data[k + 1] = 249 * b; im.data[k + 2] = 236 * b; im.data[k + 3] = 255 * clamp((1 - Math.sqrt(r2)) * n / 2 + .5); }
  c.putImageData(im, 0, 0);
}

export const LOOKS = { natural: 'Natural', vivid: 'Vivid', film: 'Film', cobalt: 'Cobalt', noir: 'Noir', pastel: 'Pastel' }, GROUNDS = { hills: 'Hills', lake: 'Lake', city: 'City', none: 'Just sky' };
export class Sky {
  constructor(canvas) {
    this.cv = canvas; this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); this.ok = false; this.scale = Math.min(devicePixelRatio || 1, 2); this.cost = 16; this.slowAt = 0; this.wind = [Math.random() * 60, Math.random() * 60]; this.flash = 0; this.flashAt = [0, 0]; this.next = 0; this.n = 0; this.L = null; this.onflash = null;
    if (this.gl) { this.setup(); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; }); canvas.addEventListener('webglcontextrestored', () => this.setup()); }
  }
  prog(fs) { const gl = this.gl, p = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, '#version 300 es\nout vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}'], [gl.FRAGMENT_SHADER, fs]]) { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); gl.attachShader(p, o); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = [gl.getUniformLocation(p, a.name), a.type]; } return { p, u }; }
  set(P, o) { const gl = this.gl; for (const k in o) { const u = P.u[k], v = o[k]; if (u) u[1] === gl.FLOAT ? gl.uniform1f(u[0], v) : u[1] === gl.FLOAT_VEC2 ? gl.uniform2fv(u[0], v) : u[1] === gl.FLOAT_VEC3 ? gl.uniform3fv(u[0], v) : gl.uniform1i(u[0], v); } }
  setup() { try { const gl = this.gl; this.A = this.prog(SCENE); this.B = this.prog(FINAL); gl.bindVertexArray(gl.createVertexArray()); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, NOISE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); this.tex = gl.createTexture(); this.fbo = gl.createFramebuffer(); this.w = this.h = 0; this.ok = true; } catch (e) { console.error('Skylight sky:', e.message); this.ok = false; } }
  size() { const { cv, gl } = this, w = Math.max(2, Math.round(cv.clientWidth * this.scale)), h = Math.max(2, Math.round(cv.clientHeight * this.scale)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const H = Math.round(Math.min(560, h * .42)), W = Math.round(Math.min(960, H * w / h)); if (W === this.w && H === this.h) return false; this.w = W; this.h = H; gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0); return true; }
  // Where the camera sees a place in the sky. The compass is squeezed, so the sun crosses a phone's narrow view from edge to edge.
  see(p, asp, south) { const az = (south ? ((p.az + 360) % 360) - 180 : p.az) * (south ? -1 : 1) * .2 * Math.max(1, asp * 1.3) * R + (asp < 1 ? .13 : .2), el = Math.min(p.el, 66) * .78 * R, x = Math.sin(az) * Math.cos(el), y = Math.sin(el), z = Math.cos(az) * Math.cos(el), Y = .9597 * y - .2812 * z, Z = .9597 * z + .2812 * y; return { dir: [x, y, z], uv: [x / Z / 1.453 / asp + .5, Y / Z / 1.453 + .5] }; }
  /* v: the weather. H: sun and moon. o: { dt, ms, frost, quick, play, still, south, look, ground, fx, eco } */
  draw(v, H, o) {
    const { gl, cv, wind } = this, asp = cv.clientWidth / Math.max(1, cv.clientHeight), k = o.jump ? 1 : 1 - Math.exp(-o.dt * (o.quick ? 9 : 3.4)), wet = v.c >= 51, sn = snowy(v.c), storm = v.c >= 95;
    const goal = { cov: clamp(Math.max(v.cl / 100, wet ? .85 : 0, v.c === 3 ? .8 : 0)), rain: wet && !sn ? clamp(Math.sqrt(Math.max(v.p, .12) / 7), .12) : 0, snow: sn ? clamp(Math.sqrt(Math.max(v.p, .1) / 1.8), .22) : 0, gloom: storm ? 1 : wet && !sn ? clamp(.35 + v.p / 9) : sn ? .15 : 0, fog: clamp(v.c === 45 || v.c === 48 ? .85 : v.v < 4 ? (4 - v.v) / 5 : 0), white: clamp(Math.max(sn ? .75 : 0, (v.gs || 0) * 14, v.T < -6 && v.gs === undefined ? .4 : 0)), wind: v.w * Math.sin((v.d + 180) * R), sp: v.w, storm: +storm };
    if (!this.L) this.L = { ...goal }; const L = this.L; for (const q in goal) L[q] += (goal[q] - L[q]) * k;
    const e = H.sun.el, [zen, mid, low, hor, glow, lit, shade] = palette(e), g = L.gloom, dim = (c, a) => c.map(x => x * a), gray = (c, a) => { const m = c[0] * .3 + c[1] * .55 + c[2] * .15; return c.map((x, i) => mix(x, m * [.86, .97, 1.13][i], a)); }, over = sst(.55, 1, L.cov), night = sst(-5, -13, e), day = sst(-4, 2, e), moonLit = H.moon.el > 0 ? H.lit * night * sst(0, 12, H.moon.el) : 0;
    const s = this.see(H.sun, asp, o.south), m = this.see(H.moon, asp, o.south), litC = dim(gray(lit, over * .75), mix(1, .36, g) * mix(1, .8, over) * (1 + moonLit * 1.5)), shC = dim(gray(shade, over * .4), mix(1, .42, g) * mix(1, .92, over) * (1 + moonLit * .6)), key = day > .02 ? s.dir : m.dir, dt = o.still ? 0 : o.dt;
    wind[0] -= dt * (.012 + L.wind * .0011 + (o.play ? .5 : 0) * Math.sign(L.wind || 1)); wind[1] += dt * (.004 + L.sp * .0003); for (const i of [0, 1]) if (Math.abs(wind[i]) > 200) wind[i] = 0;
    if (L.storm > .4 && !o.still) { if (o.ms > this.next) { this.flash = 1; this.flashAt = [.15 + Math.random() * .7, .5 + Math.random() * .35]; this.next = o.ms + 2500 + Math.random() * 6000; this.onflash?.(); } } this.flash *= Math.exp(-o.dt * 7);
    this.tint = [mid, shade, L.cov, g];
    if (!this.ok) { cv.style.background = 'linear-gradient(' + [zen, mid, low, hor].map(css) + ')'; return; }
    const tt = o.still ? 40 : o.ms / 1000 % 3600, F = [...this.flashAt, this.flash * (.7 + .3 * Math.sin(o.ms / 17))], fresh = this.size();
    if (fresh || o.quick || o.still || this.n++ % (o.eco ? 3 : 2) === 0) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo); gl.viewport(0, 0, this.w, this.h); gl.useProgram(this.A.p); const c = (x, a) => dim(gray(x, over * .62), 1 - g * a);
      this.set(this.A, { uAsp: asp, uTime: tt, uCov: L.cov, uFog: L.fog, uSteps: o.eco ? 16 : o.fine ? 36 : 26, uWind: wind, uZen: c(zen, .5), uMid: c(mid, .5), uLow: c(low, .45), uHor: c(hor, .5), uGlow: glow, uLit: litC, uShade: shC, uSun: s.dir, uKey: [key[0], key[1], Math.max(day, .001) * (1 - over * .85)], uFlash: F, uNoise: 0 });
      gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(this.B.p);
    this.set(this.B, { uAsp: asp, uTime: tt, uRain: L.rain * Math.min(1, o.fx * 1.2), uSnow: L.snow * Math.min(1, o.fx * 1.2), uGlass: o.fx, uFog: L.fog, uNight: night * (1 - .35 * H.lit * +(H.moon.el > 0)), uFrost: o.frost, uSlant: clamp(L.wind / 90, -.55, .55), uWhite: L.white, uMoonR: 34 / cv.clientHeight, uPhase: H.ph * R, uMoonOn: sst(-1, 5, H.moon.el) * mix(1, .35, day), uSunOn: sst(-1.6, .6, e), uPx: cv.height / this.scale * Math.min(this.scale, 1.6), uSunP: s.uv, uMoonP: m.uv, uHill: dim([.012, .022, .05], 1 + day * 2.2), uLit: litC, uGlow: glow, uFlash: F, uGround: Object.keys(GROUNDS).indexOf(o.ground), uLook: Object.keys(LOOKS).indexOf(o.look), uScene: 1, uNoise: 0 });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // If this phone cannot keep up, draw fewer pixels
    this.cost = mix(this.cost, o.dt * 1000, .05); if (this.n > 60 && this.cost > 26 && this.scale > 1 && o.ms - this.slowAt > 3000) { this.scale = Math.max(1, this.scale - .3); this.slowAt = o.ms; }
  }
  quality(q) { this.scale = q === 'eco' ? 1.2 : Math.min(devicePixelRatio || 1, q === 'high' ? 3 : 2); this.cost = 16; this.n = 0; }
}

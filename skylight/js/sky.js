/* Skylight: the sky. Two WebGL passes: clouds and light at low resolution, then stars, sun, moon, land, rain and snow at full. */
import { clamp, mix, sst, snowy } from './data.js';
const R = Math.PI / 180;

const CAM = `const float PC=.9724,PS=.2333,FV=1.453,HZ=.335;`;   // the camera looks 13 degrees up, 72 degrees tall: the horizon is a third of the way up the screen
const SCENE = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 uv;out vec4 o;
uniform float uAsp,uTime,uCov,uFog,uSteps,uStorm,uJit;uniform vec2 uWind,uTilt;uniform vec3 uZen,uMid,uLow,uHor,uGlow,uLit,uShade,uSun,uKey,uFlash,uBelt;uniform sampler2D uNoise;
${CAM}
float n3(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 q=p.xy+vec2(37.,239.)*p.z+f.xy;vec2 r=textureLod(uNoise,(q+.5)/256.,0.).yx;return mix(r.x,r.y,f.z);}
vec3 ray(vec2 p){p=(p-.5+uTilt)*vec2(uAsp,1.)*FV;vec3 r=normalize(vec3(p,1.));return vec3(r.x,PC*r.y+PS*r.z,PC*r.z-PS*r.y);}
const float B=1.3,H=1.7;
float dens(vec3 p,int oct){float h=(p.y-B)/H;if(h<0.||h>1.)return 0.;
  vec3 q=p*vec3(.58,.9,.58)+vec3(uWind.x,uTime*.005,uWind.y);
  float f=.5*n3(q);vec3 a=q*2.03+3.1;f+=.27*n3(a);a=a*2.05+1.7;f+=.135*n3(a);if(oct>3){a=a*2.1+5.;f+=.068*n3(a);}
  float big=n3(p*vec3(.2,.1,.2)+vec3(uWind.x*.4,7.,uWind.y*.4));f+=(big-.5)*.4*(1.-uCov*.45);
  float th=mix(.95,.2,pow(uCov,.6)),sh=smoothstep(0.,.18,h)*smoothstep(1.,.3,h);
  float d=(f*mix(.62,1.,sh)-th)*mix(5.4,3.1,uCov);
  if(oct>4&&d>0.&&d<.85){vec3 e=a*2.2;float w=.62*abs(2.*n3(e)-1.)+.38*abs(2.*n3(e*2.3+4.)-1.);d-=w*.34*(1.-d);}
  return clamp(d,0.,1.)*smoothstep(0.,.07,h);}
void main(){vec3 rd=ray(uv);float el=max(rd.y,0.);
  vec3 sky=mix(uHor,uLow,smoothstep(0.,.14,el));sky=mix(sky,uMid,smoothstep(.08,.42,el));sky=mix(sky,uZen,smoothstep(.3,.78,el));
  float sd=max(dot(rd,uSun),0.),az=max(dot(normalize(rd.xz+1e-5),normalize(uSun.xz+1e-5)),0.);
  sky=mix(sky,uBelt,exp(-pow((el-.17)*8.5,2.))*.55*(1.-.6*az));
  sky=mix(sky,uGlow,clamp(exp(-el*6.)*pow(az,5.)*.8+pow(sd,30.)*.30+pow(sd,300.)*.4,0.,1.)*step(-.25,uSun.y)*uKey.z);
  float T=1.;vec3 C=vec3(0.);
  if(rd.y>.012){
    // ice cloud, far above: long combed fibres
    vec2 c=rd.xz/(rd.y+.13)+uWind*.25;float w0=n3(vec3(c*vec2(.7,1.6),1.)),w=n3(vec3(c*vec2(1.2,4.2)+w0*1.6,2.));w=.52*w+.3*n3(vec3(c*vec2(3.4,13.)+w0*3.,5.))+.18*n3(vec3(c*vec2(7.,31.)+w*3.,9.));
    float ci=smoothstep(.46,.86,w*(.72+.55*w0))*.62*smoothstep(.02,.25,rd.y)*smoothstep(0.,.14,uCov)*(1.-uCov*.8);sky=mix(sky,mix(uShade,uLit,.8)*(1.+.8*pow(sd,8.)*uKey.z),ci);
    float t0=B/rd.y,t1=min((B+H)/rd.y,t0+7.5),dt=(t1-t0)/uSteps,jit=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))+uJit);
    if(t0<27.&&uCov>.01){float t=t0+dt*jit;vec3 L=normalize(vec3(uKey.x,max(uKey.y,.1),1.));
      float ph=.56+.80*pow(sd,5.)+1.1*pow(sd,48.);
      for(int i=0;i<48;i++){if(float(i)>=uSteps)break;vec3 p=rd*t;float d=dens(p,5);
        if(d>.004){float s=dens(p+L*.2,4)+.85*dens(p+L*.55,3)+.6*dens(p+L*1.15,3),li=exp(-s*1.35)+.22*exp(-s*.35),h=(p.y-B)/H,pw=1.-exp(-d*5.);
          vec3 c2=mix(uShade*(.62+.55*h),uLit*mix(1.,ph,uKey.z),clamp(li*(.42+.8*h)*mix(.72,1.,pw)+.07,0.,1.));
          float bl=n3(vec3(p.x*.8+uWind.x*.8,p.y*1.3,p.z*.8+uWind.y*.8)),bm=n3(vec3(p.x*2.1+uWind.x*1.3+bl*1.5,p.y*2.,p.z*2.1+uWind.y*1.3));c2*=mix(.66+.62*bl,.40+.86*bl+.42*bm*bm,uCov*uCov);
          c2+=uFlash.z*vec3(.78,.84,1.)*exp(-5.*distance(uv*vec2(uAsp,1.),uFlash.xy*vec2(uAsp,1.)))*(.35+li)*1.2;
          float a=1.-exp(-d*dt*5.6);C+=T*a*c2;T*=1.-a;if(T<.015)break;}
        t+=dt;}
      float hz=smoothstep(27.,8.5,t0);C*=hz;T=mix(1.,T,hz);C+=T*(1.-hz)*mix(uHor,uShade,uCov*.6)*uCov*.8;T*=1.-(1.-hz)*uCov*.8;}
    else{C=mix(uHor,uShade,uCov*.6)*uCov*.8;T=1.-uCov*.8;}
    // curtains of rain or snow under the far clouds
    if(uStorm>.02){float v=n3(vec3(rd.x/(rd.z+.1)*5.+uWind.x*2.+el*1.4,uTime*.02,3.))*smoothstep(.24,.03,el);C=mix(C,uShade*.82,v*uStorm*.62);}
  }else{C=mix(uHor,uShade,uCov*.6)*uCov*.8;T=1.-uCov*.8;}
  vec3 c=sky*T+C;c=mix(c,mix(uHor,uLit,.35),uFog*smoothstep(.75,.0,el)*.85);
  o=vec4(sqrt(clamp(c,0.,1.))+(fract(52.98*fract(dot(gl_FragCoord.xy+uJit*61.,vec2(.0671,.00584))))-.5)/255.,T*(1.-uFog*.8));}`;

/* The night: the Milky Way where it really is, then 41,000 catalogued stars and the planets as points of light */
const MILKY = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 uv;out vec4 o;uniform float uAsp,uNight,uDim;uniform vec2 uTilt;uniform mat3 uGal;uniform sampler2D uNoise;
${CAM}
float n3(vec3 x){vec3 p=floor(x),f=fract(x);f=f*f*(3.-2.*f);vec2 q=p.xy+vec2(37.,239.)*p.z+f.xy;vec2 r=textureLod(uNoise,(q+.5)/256.,0.).yx;return mix(r.x,r.y,f.z);}
float fb(vec3 p){float a=.5,s=0.;for(int i=0;i<6;i++){s+=a*n3(p);p=p*2.07+1.3;a*=.52;}return s;}
void main(){vec2 p=(uv-.5+uTilt)*vec2(uAsp,1.)*FV;vec3 r=normalize(vec3(p,1.)),w=vec3(r.x,PC*r.y+PS*r.z,PC*r.z-PS*r.y),g=normalize(uGal*w);
  float b=asin(clamp(g.z,-1.,1.)),core=.5+.5*g.x;vec3 q=g*3.1+11.;float wp=fb(q),bb=b+(wp-.5)*.10,wd=mix(.13,.24,core*core);
  float band=exp(-pow(bb/wd,2.)),halo=exp(-abs(bb)/(wd*1.9)),cl=fb(g*8.+wp*1.4+20.),fine=fb(g*34.+3.),fil=1.-abs(2.*fb(g*vec3(9.,9.,16.)+31.+wp*2.2)-1.);
  float dust=smoothstep(.70,.95,fil)*exp(-pow(bb/(wd*.50),2.))*(.35+.65*core);
  float br=(band*(.30+1.15*cl*cl*1.8)*(.62+.76*fine)+halo*.13)*(.46+.90*core*core)*(1.-.80*dust);
  float grain=n3(vec3(gl_FragCoord.xy*1.7,3.));br*=.80+.40*grain;
  vec3 c=mix(vec3(.40,.52,.95),vec3(1.,.80,.62),clamp(core*core*1.25*band-.12,0.,1.))*br*.235;
  c+=vec3(.55,.20,.42)*pow(max(fb(g*15.+50.)-.56,0.),1.6)*band*1.1;                     // glowing hydrogen
  c+=vec3(.10,.16,.34)*halo*.16+vec3(.03,.11,.09)*exp(-max(w.y,0.)*5.)*(.55+.6*fb(vec3(w.x*3.,w.y*9.,2.)));   // airglow, low down
  o=vec4(c*uNight*uDim*smoothstep(-.02,.2,w.y),1.);}`;
const STARV = `#version 300 es
precision highp float;layout(location=0)in vec3 aP;layout(location=1)in vec2 aM;out vec3 vC;out float vB;out float vS;
uniform mat3 uEq;uniform float uAsp,uDpr,uTime,uLim,uNight;uniform vec2 uTilt;
${CAM}
void main(){vec3 w=uEq*aP,c=vec3(w.x,PC*w.y-PS*w.z,PC*w.z+PS*w.y);if(c.z<.15||w.y<-.05){gl_Position=vec4(9.);gl_PointSize=0.;return;}
  vec2 s=c.xy/c.z/FV/vec2(uAsp,1.)-uTilt;gl_Position=vec4(s*2.,0.,1.);float m=aM.x+.9*exp(-max(w.y,0.)*7.),k=fract(sin(dot(aP,vec3(91.7,47.3,71.9)))*43758.5);
  float b=pow(2.05,(uLim-m)*.60)*.26,tw=1.+(.16+.34*exp(-max(w.y,0.)*4.))*sin(uTime*(2.2+k*5.)+k*50.)*step(m,5.5);b*=tw;
  vS=smoothstep(3.1,-.4,m);vB=min(b,1.75)*uNight*smoothstep(-.02,.09,w.y);float z=(1.75+2.4*smoothstep(6.2,1.5,m)+15.*vS)*uDpr*.62;gl_PointSize=max(z,1.6);
  float t=clamp((aM.y+.3)/1.9,0.,1.);vC=t<.35?mix(vec3(.60,.74,1.),vec3(1.,.985,.96),t/.35):mix(vec3(1.,.985,.96),vec3(1.,.68,.42),(t-.35)/.65);}`;
const STARF = `#version 300 es
precision highp float;in vec3 vC;in float vB;in float vS;out vec4 o;
void main(){vec2 d=(gl_PointCoord-.5)*2.;float r=dot(d,d);if(r>1.)discard;float core=exp(-r*mix(2.8,52.,vS)),halo=exp(-r*5.)*.26*vS,x=(exp(-abs(d.x)*32.)*exp(-abs(d.y)*4.5)+exp(-abs(d.y)*32.)*exp(-abs(d.x)*4.5))*.30*vS;
  o=vec4((mix(vC,vec3(1.),core*.55)*core+vC*(halo+x))*vB,1.);}`;
const LINEV = `#version 300 es
precision highp float;layout(location=0)in vec3 aA;layout(location=1)in vec3 aB;uniform mat3 uEq;uniform float uAsp;uniform vec2 uTilt;
${CAM}
vec3 cam(vec3 w){return vec3(w.x,PC*w.y-PS*w.z,PC*w.z+PS*w.y);}
void main(){vec3 a=uEq*aA,b=uEq*aB,p=cam(a),q=cam(b),s=cam(mix(a,b,gl_VertexID==0?.09:.91));if(p.z<.15||q.z<.15||a.y<-.02||b.y<-.02){gl_Position=vec4(2.,2.,2.,1.);return;}gl_Position=vec4((s.xy/s.z/FV/vec2(uAsp,1.)-uTilt)*2.,0.,1.);}`;
const LINEF = `#version 300 es
precision highp float;out vec4 o;uniform float uNight;void main(){o=vec4(vec3(.42,.58,.95)*.34*uNight,1.);}`;

const FINAL = `#version 300 es
precision highp float;precision highp sampler2D;
in vec2 uv;out vec4 o;
uniform float uPile,uDry,uAsp,uTime,uRain,uSnow,uFog,uNight,uFrost,uSlant,uWhite,uMoonR,uPhase,uMoonOn,uSunOn,uPx,uGlass,uRays,uIce,uHalo,uMetT,uSight;uniform vec2 uEnd,uWind;uniform vec3 uTopC,uLowC,uVeil,uPage;uniform vec4 uE[5];uniform int uGround,uLook;
uniform vec2 uSunP,uMoonP,uTilt;uniform vec3 uHill,uLit,uGlow,uFlash;uniform vec4 uMet,uBolt;uniform sampler2D uScene,uNoise,uStars,uMilk;
${CAM}
float h1(float n){return fract(sin(n*91.345)*47453.5453);}
vec2 h2(vec2 p){vec3 a=fract(p.xyx*vec3(.1031,.103,.0973));a+=dot(a,a.yzx+33.33);return fract((a.xx+a.yz)*a.zy);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return textureLod(uNoise,(i+f+.5)/256.,0.).x;}
float ridge(float x,float s){return n2(vec2(x*1.6,s))*.55+n2(vec2(x*4.1,s+7.))*.28+n2(vec2(x*11.,s+13.))*.1+n2(vec2(x*46.,s+19.))*.035;}
// how much of iOS's veil lies over this height: 0 below it, 1 under the clock
float under(float y){return uVeil.z>0.?smoothstep(uVeil.x,uVeil.y,1.-y):0.;}
vec4 scene(vec2 p,float lod){p=clamp(p,.002,.998);if(lod<.6)return textureLod(uScene,p,lod);vec2 e=vec2(exp2(lod)*.55)/vec2(textureSize(uScene,0));
  return(textureLod(uScene,p,lod)*2.+textureLod(uScene,p+e,lod)+textureLod(uScene,p-e,lod)+textureLod(uScene,p+vec2(e.x,-e.y),lod)+textureLod(uScene,p+vec2(-e.x,e.y),lod))/6.;}
float crater(vec2 p,float g){vec2 i=floor(p*g),f=fract(p*g)-.5;float o=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 n=vec2(x,y),r=h2(i+n),c=n+(r-.5)*.7-f;float s=.12+.26*r.x*r.x,d=length(c)/s;o+=(smoothstep(1.25,.95,d)-1.7*smoothstep(1.,.45,d))*step(.45,r.y)*(.4+.6*dot(normalize(c+1e-4),vec2(-.7,.4)));}return o;}
vec3 moon(vec3 c,vec2 md,float a){float ml=length(md);
  c+=vec3(.34,.40,.56)*(exp(-ml*.42)*.62+exp(-ml*1.6)*.25)*uMoonOn*(.16+.84*a)*(.5-.5*cos(uPhase));
  if(ml<1.04){vec2 d=mat2(.94,.34,-.34,.94)*md;float z=sqrt(max(0.,1.-dot(d,d)));vec3 n=vec3(d,z),L=vec3(sin(uPhase),0.,-cos(uPhase));vec2 s=d/(.62+.38*z);
    float cr=crater(s+7.,5.)*.5+crater(s+3.,11.)*.34+crater(s,24.)*.18,lit=smoothstep(-.05,.26,dot(n,L)+cr*.13);
    float ma=smoothstep(.41,.66,n2(d*2.1+vec2(11.3,4.2))*.62+n2(d*5.+3.)*.28+n2(d*14.)*.1),fi=n2(d*30.+1.)*.09+n2(d*70.)*.05,ray=smoothstep(.55,1.,n2(vec2(atan(d.y+.62,d.x+.12)*7.,2.)))*exp(-length(d-vec2(-.12,-.62))*2.6);
    vec3 mc=vec3(1.,.978,.93)*(1.-.40*ma-fi+.10*cr+.22*ray)*(lit*(.80+.20*z)+.03);
    c=mix(c,mix(c*1.04+mc*.6,mc*1.06,clamp(lit*1.25,0.,1.)*(.35+.65*uNight)),smoothstep(1.03,.985,ml)*a*a*uMoonOn*(1.-uFrost));}return c;}
vec3 heaven(vec2 p,float lod){vec4 s=scene(p,max(lod,.55));float vz=under(p.y),cl=1.-s.a;if(lod<1.6)s.rgb+=(s.rgb-textureLod(uScene,clamp(p,.002,.998),2.6).rgb)*(.30+1.15*vz)*(1.-lod/1.6);vec3 c=max(s.rgb,0.)*max(s.rgb,0.);vec2 q=vec2(p.x*uAsp,p.y);
  if(cl>.04&&lod<2.2){vec3 r=normalize(vec3((p-.5+uTilt)*vec2(uAsp,1.)*FV,1.));float el=PC*r.y+PS*r.z,k=smoothstep(.02,.20,el);if(k>0.){vec2 u=vec2(r.x,PC*r.z-PS*r.y)/(el+.24)*vec2(.95,1.35)+uWind*.8;u+=(vec2(n2(u*1.3),n2(u*1.3+31.))-.5)*.36;
    float f=n2(u*1.9)*.50+n2(u*4.3+3.)*.27+n2(u*9.4+9.)*.15+n2(u*21.)*.08,g=smoothstep(.34,.68,f),h=n2(u*vec2(27.,33.)+f*3.)*.6+n2(u*61.)*.4;c*=1.+((g-.44)*.70+(h-.5)*.20*(.4+g))*k*cl*(1.-lod/2.2)*(1.+.45*vz);}}
  if(uSight>.01){vec2 z=clamp(p,.001,.999);float a=s.a*s.a*uSight;c+=textureLod(uMilk,z,0.).rgb*a*(1.-uFrost*.5);if(lod<2.6){vec3 st=textureLod(uStars,z,0.).rgb;if(vz>.02){vec2 e=1.4/vec2(textureSize(uStars,0));st=st*(1.+3.*vz)+(textureLod(uStars,z+e,0.).rgb+textureLod(uStars,z-e,0.).rgb+textureLod(uStars,z+vec2(e.x,-e.y),0.).rgb+textureLod(uStars,z-vec2(e.x,-e.y),0.).rgb)*1.1*vz;}c+=st*a*(1.-lod/2.6);}}
  if(uMetT>0.&&lod<1.){vec2 a=uMet.xy+uMet.zw*uMetT,b=a-uMet.zw*min(uMetT,.34),pa=q-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.),d=length(pa-ba*h);c+=vec3(.85,.93,1.)*(1.-h)*(1.-h)*(.0011/(d+.0009))*sin(3.14159*min(uMetT,1.))*s.a*.9;}
  if(uMoonOn>.01)c=moon(c,(q-vec2(uMoonP.x*uAsp,uMoonP.y))/uMoonR,s.a);
  vec2 sp=vec2(uSunP.x*uAsp,uSunP.y);
  if(uSunOn>.01){float d=distance(q,sp);c+=uGlow*(smoothstep(.034+.05*uFrost,.026-.02*uFrost,d)*1.25*(1.-.85*uFrost)+exp(-d*19.)*.40+exp(-d*5.)*.10)*uSunOn*s.a*s.a*(1.-.6*uRain);
    if(uHalo>.01){float r=abs(d-.30);c+=mix(vec3(1.,.72,.5),vec3(.7,.82,1.),smoothstep(-.012,.014,d-.30))*exp(-r*95.)*.20*uHalo*uSunOn;vec2 e=abs(q-sp)-vec2(.31,0.);c+=vec3(1.,.86,.66)*exp(-length(e*vec2(26.,40.)))*.55*uHalo*uSunOn;}}
  if(uRays>.01&&lod<2.){vec2 st=(uSunP-p)/14.,u=p+st*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));float a=0.,w=1.,t=0.;for(int i=0;i<14;i++){float v=textureLod(uScene,clamp(u,.002,.998),1.).a;a+=v*v*w;t+=w;w*=.93;u+=st;}float d=distance(q,sp);c+=uGlow*pow(a/t,1.6)*exp(-d*2.5)*uRays*.52*(.35+.65*(1.-s.a));}
  if(uBolt.z>.01){float y=p.y,sd=uBolt.y,bx=uBolt.x*uAsp+(n2(vec2(y*5.,sd))-.5)*.20+(n2(vec2(y*17.,sd+5.))-.5)*.10+(n2(vec2(y*52.,sd+9.))-.5)*.045+(n2(vec2(y*140.,sd+3.))-.5)*.012,g=(.0019/(abs(q.x-bx)+.0009))*smoothstep(uBolt.w,uBolt.w-.05,y)*step(HZ-.02,y);
    for(int k=0;k<4;k++){float kk=float(k),yb=mix(HZ+.09,uBolt.w-.07,h1(sd+kk*3.7)),ln=.07+.13*h1(sd+kk*9.1),sl=(h1(sd+kk*5.3)-.5)*2.6;if(y<yb&&y>yb-ln){float x0=uBolt.x*uAsp+(n2(vec2(yb*5.,sd))-.5)*.20+(n2(vec2(yb*17.,sd+5.))-.5)*.10+(n2(vec2(yb*52.,sd+9.))-.5)*.045,x=x0+(yb-y)*sl+(n2(vec2(y*26.,sd+20.+kk))-.5)*.07*min(1.,(yb-y)*30.);g+=(.0008/(abs(q.x-x)+.0008))*(1.-(yb-y)/ln);}}
    c+=vec3(.80,.84,1.)*min(g,2.6)*uBolt.z;}
  return c;}
// conifers along a ridge: is this height inside a tree?
float pines(float x,float dy,float g,float s){float m=0.;for(int j=0;j<3;j++){float jj=float(j),X=x*(g*(1.+jj*.43))+s+jj*7.3,i=floor(X),r=h1(i*1.7+jj*13.+s),f=abs(fract(X)-.5+(h1(i+jj*31.)-.5)*.5),h=(.10+.34*r*r+.10*h1(i+5.))/g*1.15,v=dy/h;if(r<.16)continue;if(v<1.&&v>-1.5){float w=pow(1.-max(v,0.),.86)*.30*(.72+.34*fract(-v*7.+r*3.)*(1.-v*.5))+.012*(1.-v);w*=1.-smoothstep(.0,-1.5,v)*.2;m=max(m,smoothstep(w+.045,w-.025,f));}}return m;}
vec3 hazeAt(float x){vec3 h=textureLod(uScene,vec2(x,HZ+.03),4.).rgb;return h*h;}
vec3 land(vec3 c,vec2 p,float lod,float base,int n){float sf=.0012+.004*lod;vec3 hz=hazeAt(p.x);
  for(int i=0;i<5;i++){if(i>=n)break;float k=float(i),x=(p.x-.5+uTilt.x*(.4+.5*k))*uAsp,py=p.y+uTilt.y*(.25+.25*k),amp=.10-.014*k,y=base+.060-k*.029-max(k-3.,0.)*.030+(ridge(x*(1.+k*.45)+k*5.3,k*3.1+2.)-.45)*amp,a=smoothstep(y+sf,y-sf,py);
    if(k>1.5&&lod<2.5)a=max(a,pines(x,py-y,k>3.5?9.5:k>2.5?19.:34.,k*9.)*(1.-lod*.3));
    float dp=y-py;vec3 hc=mix(hz,uHill,min(.36+.19*k,.97));
    float slope=ridge(x*(1.+k*.45)+k*5.3+.012,k*3.1+2.)-ridge(x*(1.+k*.45)+k*5.3-.012,k*3.1+2.);
    hc*=1.+slope*1.6*(1.-k*.2);hc=mix(hc,uLit*(.80+slope*2.),uWhite*(.62-.06*k)*smoothstep(.10,.0,dp+.03*n2(vec2(x*40.,py*60.)))*(k>1.5?.50:1.));
    hc=mix(hc,hz*1.03,max(.56-.13*k,.0)*smoothstep(.0,.06,dp)+uFog*(.72-.10*k));
    if(uNight>.05&&k>.5&&k<2.5&&lod<1.5){vec2 g=vec2(x*(30.+k*14.),(dp-.012)*90.),gi=floor(g),r=h2(gi+k*17.);if(dp>.010&&dp<.05&&r.x>.90){float d=length((fract(g)-.5)*vec2(1.,.8));hc+=mix(vec3(1.,.66,.30),vec3(1.,.86,.62),r.y)*(exp(-d*d*130.)*1.1+exp(-d*7.)*.07)*uNight*(.35+.65*r.y);}}
    c=mix(c,hc,a);}
  if(uFog>.02||uRain>.02||uSnow>.02){float m=smoothstep(HZ+.13,HZ-.06,p.y)*(.35+.65*n2(vec2(p.x*uAsp*2.2+uTime*.03,p.y*9.)));c=mix(c,hz*1.04,m*clamp(uFog*.8+uRain*.42+uSnow*.40,0.,.8));}
  return c;}
vec3 city(vec3 c,vec2 p,float lod){vec3 hz=hazeAt(p.x);
  c+=vec3(.30,.19,.10)*uNight*.5*exp(-max(p.y-HZ,0.)*9.)*(1.-uFrost);
  for(int k=0;k<3;k++){float kk=float(k),x=(p.x-.5+uTilt.x*(.5+.5*kk))*uAsp,sc=16.-3.2*kk,cx=floor(x*sc+kk*3.7),fx=fract(x*sc+kk*3.7),r=h1(cx+kk*70.),mid=exp(-pow((cx-kk*3.7)/sc*2.2,2.));
    float top=HZ-.026*kk+.012+(r*r*.12+.02)*(.35+.9*mid)*(1.-.12*kk),gap=.04+.12*h1(cx*3.+kk),st=h1(cx*5.+kk);if(st>.55)top-=.012*step(.22,abs(fx-.5));if(r>.86)top+=smoothstep(.5,.44,abs(fx-.5)*8.)*.034;
    float in_=step(gap,fx)*step(fx,1.-gap*.5)*smoothstep(top+.0012+.003*lod,top-.0012,p.y);vec3 b=mix(hz,uHill*.8,.46+.22*kk);b*=1.+.25*(fx-.5);b=mix(b,hz,.35*smoothstep(top,HZ-.12,p.y)+uFog*.6+uSnow*.25);
    vec2 g=vec2(fx*(5.+floor(r*4.)),p.y*uPx/8.),gi=floor(g),gf=fract(g);float hs=h1(gi.x*7.+gi.y*13.+cx*31.+kk),on=step(.60,hs),win=on*step(.25,gf.x)*step(gf.x,.75)*step(.3,gf.y)*step(gf.y,.74)*step(p.y,top-.004);
    b+=win*mix(vec3(1.,.70,.36),vec3(.78,.88,1.),step(.82,h1(gi.x+gi.y*5.)))*uNight*(.22+.5*fract(hs*17.))*(1.-uFog*.7)*step(lod,1.);
    if(r>.86){float d=length(vec2((fx-.5)/sc,p.y-top+.001));b+=vec3(1.,.12,.08)*exp(-d*420.)*uNight*(.5+.5*sin(uTime*2.+cx));}c=mix(c,b,in_);}return c;}
vec3 world(vec2 p,float lod){float sh=HZ-uTilt.y*.4;
  if(uGround==1&&p.y<sh-.004){float d=(sh-p.y)/sh,w=(n2(vec2(p.x*uAsp*18.*(1.3-d),p.y*220./(.25+d)+uTime*.9))-.5)+(n2(vec2(p.x*uAsp*44.,p.y*420./(.25+d)-uTime*1.4))-.5)*.6;
    float rp=0.;if(uRain>.05){vec2 g=vec2(p.x*uAsp,p.y*3.)*(9./(.3+d)),i=floor(g),r=h2(i);float t=fract(uTime*1.1+r.x*9.),l=length(fract(g)-.5-(r-.5)*.4);rp=sin((l-t*.5)*50.)*exp(-abs(l-t*.5)*26.)*(1.-t)*uRain;}
    vec2 q=vec2(p.x+(w+rp)*.016*(.3+d),2.*sh-p.y+(w+rp)*.03*(.25+d)+.004);vec3 c=land(heaven(q,max(lod,.8)),q,lod+1.,HZ,2);c=mix(c*vec3(.74,.82,.90),uHill*1.3,.10+.32*d);return c+smoothstep(.36,.5,w)*.06*(uLit+.2);}
  vec3 c=heaven(p,lod);
  if(uGround==0)c=land(c,p,lod,HZ-.012,5);else if(uGround==1)c=land(c,p,lod,HZ,2);else if(uGround==2)c=city(c,p,lod);
  if(uGround==3&&p.y<HZ){vec3 s=scene(vec2(p.x,HZ+.01),3.).rgb;c=mix(c,s*s,smoothstep(HZ,HZ-.1,p.y));}
  return c;}
vec3 bead(vec2 d,float r){float l=length(d)/r;return l<1.?vec3(d/r*l,smoothstep(1.,.75,l)):vec3(0.);}
vec4 glass(vec2 p,float t,float amt){vec3 b=vec3(0.);float clear=0.;
  for(int k=0;k<3;k++){float cols=k==0?6.:k==1?10.:15.,kk=float(k);vec2 q=p+vec2(kk*.31,kk*.7);float id=floor(q.x*cols),fx=fract(q.x*cols)-.5,a=h1(id*7.3+kk*31.+1.),cyc=1.25;
    float y=q.y/cyc+t*(.05+.09*a)+h1(id*3.1+9.),row=floor(y),fy=fract(y),rr=h1(id*1.7+row*17.3+kk);if(rr>amt)continue;
    float w=t*(.5+a)+rr*40.,pos=.42+.12*sin(w)+.05*sin(w*2.3),px=(h1(rr*77.)-.5)*.44+.1*sin(q.y*10.+id*3.)+.05*sin(q.y*23.+id);vec2 d=vec2((fx-px)/cols,(fy-pos)*cyc);
    float r=.0098+.0075*h1(rr*13.)-.0028*kk;d.y*=d.y>0.?.62:1.;d.x*=1.+.12*sin(d.y*300.);vec3 v=bead(d,r);if(v.z>b.z)b=v;
    float up=(fy-pos)*cyc;if(up>0.&&up<.42){float ww=r*.62*(1.-up/.42);clear=max(clear,smoothstep(ww,ww*.55,abs(d.x)));float g=fract(q.y*34.)-.5;vec3 v2=bead(vec2(d.x+(h1(floor(q.y*34.)+id)-.5)*.004,g/34.),ww*.7);if(v2.z>b.z)b=v2;}}
  for(int k=0;k<3;k++){float g=k==0?22.:k==1?42.:80.;vec2 q=p*g+float(k)*5.,i=floor(q),r=h2(i+float(k)*40.);float life=fract(t*(.04+.05*r.y)+r.x*9.);if(r.x<amt*(k==2?.72:k==1?.5:.34)){vec2 c=(h2(i+3.)-.5)*.6,e=(fract(q)-.5-c)/g;e.y*=.9+.2*r.x;vec3 v=bead(e,(.10+.20*r.y*r.y)/g*smoothstep(0.,.08,life)*smoothstep(1.,.75,life)+1e-4);if(v.z>b.z)b=v;}}
  return vec4(b,clear);}
vec3 grade(vec3 c){float l=dot(c,vec3(.3,.55,.15));
  if(uLook==1)return mix(vec3(l),c,1.38)*1.02;
  if(uLook==2){c=mix(vec3(l),c,.86);c=c*vec3(1.06,.99,.88)+vec3(.018,.012,.022);return mix(c,smoothstep(0.,1.,c),.25);}
  if(uLook==3)return mix(vec3(l),c,.42)*.72+vec3(.02,.05,.13)+l*vec3(-.02,.05,.2);
  if(uLook==4)return vec3(pow(l,1.12)*1.04);
  if(uLook==5)return mix(vec3(l),c,.7)*.62+vec3(.17,.12,.2)+l*vec3(.16,.08,.12);
  return mix(vec3(l),c,1.10);}
// Rain at five depths. Each drop is a streak of light with a bright head; the near ones are long, quick and out of focus. Gusts sweep through as bands.
float rainy(vec2 q,float vz){float s=0.,gust=.62+.76*n2(vec2(q.x*2.2+q.y*uSlant*2.2-uTime*.9*sign(uSlant+.01),uTime*.35));
  for(int k=0;k<5;k++){float kk=float(k),f=kk/4.,sc=k==0?6.:k==1?12.:k==2?21.:k==3?36.:60.,len=mix(.23,.045,pow(f,.7)),per=len*(k==0?6.:3.4),X=(q.x+q.y*uSlant*(1.+.25*(1.-f))+kk*.371)*sc,c0=floor(X),hc=h1(c0*1.37+kk*57.3),V=(q.y+uTime*mix(2.5,1.05,f)*(.86+.28*hc))/per+hc*17.,row=floor(V),y=fract(V)*per/len,a=h1(row*7.7+c0*3.1+kk*13.);
    if(y>1.||a>uRain*gust*(k==0?.55:1.05)+.035)continue;float w=mix(.00175,.00052,f)*(1.+1.5*vz),x=(fract(X)-.5-(h1(a*91.+row)-.5)*.66)/sc;
    s+=exp(-x*x/(w*w))*smoothstep(0.,.07,y)*pow(1.-y,1.25)*(k==0?.32:k==1?.54:k==2?.60:k==3?.50:.36);}
  return s*(1.+.75*vz);}
// The top edge of a piece of glass over this spot
float edge(vec4 e,float x){float d=max(max(e.x+e.w-x,x-e.y+e.w),0.);return d<e.w*.90?e.z-e.w+sqrt(e.w*e.w-d*d):-9.;}
// Where drops land on the panel, the bubbles and the alert: a crown of droplets, and a film of water that shines
float splash(vec2 q){float s=0.;for(int i=0;i<5;i++){vec4 e=uE[i];if(e.w<=0.||q.x<e.x-.02||q.x>e.y+.02||q.y>e.z+.036||q.y<e.z-e.w-.004)continue;float y0=edge(e,clamp(q.x,e.x+e.w*.12,e.y-e.w*.12));if(q.y<y0-.003||q.y>y0+.036)continue;
    if(q.x>e.x+e.w*.2&&q.x<e.y-e.w*.2)s+=smoothstep(.0016,0.,abs(q.y-y0))*(.12+.5*n2(vec2(q.x*90.,uTime*5.)))*min(1.,uRain*2.2);
    for(int l=0;l<2;l++)for(int j=-1;j<2;j++){float cw=.0165,id=floor(q.x/cw)+float(j),T=uTime*(1.75+.5*float(l))+h1(id*3.3+float(l)*9.)*7.,n=floor(T),t=fract(T),a=h1(id*1.7+n*5.3+float(l)*3.);if(a>uRain*.95+.10)continue;float ox=(id+.15+.7*h1(a*57.+n))*cw,oy=edge(e,ox);if(oy<0.)continue;vec2 d=q-vec2(ox,oy);
      s+=exp(-d.x*d.x/(.000006+.00012*t))*exp(-abs(d.y)/.0013)*(1.-t)*(1.-t)*.75;
      for(int m=0;m<4;m++){float mm=float(m),g=h1(a*29.+mm*3.7),vx=(h1(a*13.+mm*7.1)-.5)*.052;vec2 o=d-vec2(vx*t,(.040+.046*g)*t-.088*t*t);s+=smoothstep(.0015,.0004,length(o))*(1.-t*t)*(.55+.45*g);}}}
  return s;}
// Snow that has settled on the glass
vec4 drift(vec2 q){for(int i=0;i<5;i++){vec4 e=uE[i];if(e.w<=0.||q.x<e.x||q.x>e.y||q.y>e.z+.024)continue;float y0=edge(e,q.x);if(y0<0.)continue;float d=max(max(e.x+e.w-q.x,q.x-e.y+e.w),0.)/e.w,h=uPile*(.0072+.0070*n2(vec2(q.x*30.,float(i)*5.))+.0026*n2(vec2(q.x*120.,3.+float(i))))*pow(max(0.,1.-d*(e.y-e.x>.2?1.7:1.25)),.6)*(e.y-e.x>.2?1.1:.85),y=q.y-y0;
    if(h>.0008&&y<h+.0012&&y>-.004){float k=clamp(y/max(h,.0005),0.,1.);vec3 c=mix(uLit*.62+vec3(.10,.14,.24),mix(uLit,vec3(1.),.62),smoothstep(.05,.8,k))*(.94+.10*n2(q*420.))*(1.-.42*uNight);return vec4(c,smoothstep(h+.0010,h-.0006,y));}}
  return vec4(0.);}
float ferns(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){float n=n2(p);s+=a*(1.-abs(2.*n-1.));p=mat2(1.62,1.18,-1.18,1.62)*p+n*.6;a*=.55;}return s;}
void main(){vec2 p=uv,q=vec2(uv.x*uAsp,uv.y);float lod=uFrost*4.3,gl=uRain*(1.-uFrost)*uGlass;vec4 d=vec4(0.);float ice=0.;
  if(uIce>.01){vec2 co=min(vec2(q.x,uv.y),vec2(uAsp-q.x,1.-uv.y));float e=min(co.x,co.y)+.55*max(co.x,co.y)*.28,f=ferns(q*9.+3.),v=e/(.012+.105*uIce);ice=smoothstep(.30,.66,f*1.2-v*.62)*(1.-uFrost);p+=(vec2(n2(q*60.),n2(q*60.+9.))-.5)*.02*ice;lod=max(lod,ice*2.);}
  if(gl>.02){d=glass(q,uTime,clamp(.10+gl*.62,0.,.80));p=mix(p,p-d.xy*vec2(1./uAsp,1.)*.19,d.z);lod=max(lod,.72*min(1.,gl*2.)*(1.-d.z)*(1.-d.w));}
  vec3 c=world(p,lod);
  if(d.z>0.){float e=length(d.xy),sp=smoothstep(.45,.95,dot(normalize(d.xy+1e-4),vec2(-.5,.86))*e),lo=smoothstep(.5,1.,dot(normalize(d.xy+1e-4),vec2(.45,-.89))*e);c=mix(c,c*(1.10-.40*e*e*e)+(.24*sp+.10*lo)*(uLit+.22),d.z*min(1.,gl*4.));}
  float vis=1.-.75*uFrost;
  float vz=under(uv.y);
  if(uRain>.01){float r=min(1.,rainy(q,vz)*vis),l=dot(c,vec3(.3,.55,.15));c=mix(c,c*1.12+mix(uLit,vec3(1.),.35)*(.26+.34*(1.-uNight))+l*.12,r*.92);if(uDry<1.){float sp=min(1.,splash(q))*(1.-uDry);c=mix(c,c*1.1+mix(uLit,vec3(1.),.55)*(.34+.40*(1.-uNight)),sp*.9);}}
  if(uSnow>.01){float s=0.;for(int k=0;k<9;k++){float kk=float(k),sc=2.6+kk*3.5;vec2 r=q*sc;r.y+=uTime*(.36+.06*kk)*(1.+kk*.26);r.x+=r.y*uSlant*.9+sin(uTime*.45+kk*2.+r.y*.6)*.34;vec2 i=floor(r),a=h2(i+kk*31.);if(a.x<uSnow*.66+.12){vec2 e=fract(r)-.5-(h2(i+7.)-.5)*.56;float l=length(e);
      if(k<2){float z=.10+.16*a.y;s+=exp(-l*l/(z*z)*2.4)*.20;}
      else if(k<4){float z=.05+.055*a.y,th=atan(e.y,e.x)+uTime*(a.y-.5)*1.5,m=abs(mod(th,1.0472)-.5236),arm=l*sin(m),al=l*cos(m);float f=smoothstep(.0085,.0,arm)*step(al,z)+smoothstep(.007,.0,abs(arm-(al-z*.45)*.62))*step(z*.45,al)*step(al,z*.8);s+=min(1.,f+smoothstep(z*.28,.0,l))*.72;}
      else{float z=.105*(.45+a.y*.75);s+=smoothstep(z,z*.3,l)*(.86-.05*kk);}}}
    c=mix(c,mix(uLit,vec3(1.),.65)*(1.-.45*uNight),clamp(s*(1.+.7*vz),0.,1.)*vis);}
  if(uPile>.02&&uDry<1.){vec4 b=drift(q);c=mix(c,b.rgb,b.a*(1.-uDry));}
  if(ice>0.){float g=pow(ferns(q*22.),2.2),h=pow(ferns(q*58.+9.),3.);c=mix(c,c*.86+mix(uLit,vec3(.80,.90,1.),.6)*(.05+.42*g+.30*h)*(1.-.5*uNight),ice*.85);}
  c+=uFlash.z*vec3(.35,.4,.55)*.38;c=grade(c);
  vec3 bl=textureLod(uScene,uv,5.).rgb;c+=bl*bl*bl*.05*(1.-uFrost);
  c*=mix(1.,.74,smoothstep(.40,.72,uv.y)*(1.-.25*smoothstep(.9,1.,uv.y))*(1.-uNight));c*=mix(1.,.66,smoothstep(.46,.28,uv.y)*(uGround==2?1.:1.-uNight*.6)*(1.-uFrost));c*=mix(1.,.6,uFrost);
  c*=1.-.16*dot(uv-.5,uv-.5)*(1.-uFrost);
  c=sqrt(clamp(c,0.,1.));c+=(fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/255.;
  c=mix(c,uTopC,smoothstep(1.-uEnd.x,1.-uEnd.x*.03,uv.y)*step(1e-5,uEnd.x));c=mix(c,uLowC,smoothstep(uEnd.y,uEnd.y*.22,uv.y)*step(1e-5,uEnd.y));
  // iOS blends the page's own colour over the top of a Home Screen app. Here the sky is pushed exactly as far the other way, so what you see behind the clock and round the Dynamic Island is the sky as it should be.
  if(vz>0.)c=clamp(uPage+(c-uPage)/(1.-uVeil.z*vz),0.,1.);
  o=vec4(c,1.);}`;

/* Colours by the height of the sun over the horizon: overhead, middle, low, horizon, glow of the sun, lit cloud, cloud in shade */
const hex = s => [0, 2, 4].map(i => (parseInt(s.slice(i, i + 2), 16) / 255) ** 2);
const KEYS = [[-18, '070c22', '0c1738', '142a58', '22457a', '1a1a30', '3a4a72', '0e1734'], [-12, '0a1030', '122050', '243c74', '3a4f8a', '56406e', '46507c', '141f42'], [-8, '0e1a48', '1c337a', '3c4f98', '7a689c', 'd2705c', '7c7096', '212c54'],
  [-5, '152a66', '2b4a92', '6470ae', 'c08c9c', 'ff865a', 'd48c94', '37407a'], [-2, '1d3b7c', '3c64a8', '9088b8', 'f0a488', 'ff8a48', 'ffa67e', '555886'], [0, '244c8c', '4a74ae', 'a69cbc', 'f8b07e', 'ff9840', 'ffb882', '686c98'], [3, '27549a', '4d84c4', '98b2d2', 'f6cd9c', 'ffbc64', 'ffdaac', '7887ac'],
  [8, '2060b0', '4490d6', '84badf', 'd2dfe2', 'ffdc98', 'fff1dc', '869ebf'], [20, '1659b6', '3587d8', '6fb3ea', 'b4d9f1', 'fff0c8', 'ffffff', '8fa9ca'], [50, '1153b6', '2a7ed4', '61a9ea', 'a2d0f2', 'fff6dc', 'ffffff', '94afd0']].map(k => [k[0], ...k.slice(1).map(hex)]);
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
const QUAD = '#version 300 es\nout vec2 uv;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}';
const PC = .9724, PS = .2333, FV = 1.453, HZ = .335;   // the same camera as in the shaders
const GAL = [[-.0548755604, -.8734370902, -.4838350155], [.4941094279, -.44482963, .7469822445], [-.867666149, -.1980763734, .4559837762]];   // from the stars' own grid to the Milky Way's
let catalogue = null; const stars = () => catalogue ??= fetch(new URL('../data/stars.bin', import.meta.url)).then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => {
  const d = new DataView(b), n = d.getUint32(0, true), m = d.getUint32(4, true), P = new Float32Array(n * 5), Q = new Float32Array(m * 6), at = (o, A, j) => { const ra = d.getUint16(o, true) / 65535 * 6.2831853, de = (d.getUint16(o + 2, true) / 65535 - .5) * 3.14159265; A[j] = Math.cos(de) * Math.cos(ra); A[j + 1] = Math.cos(de) * Math.sin(ra); A[j + 2] = Math.sin(de); };
  for (let i = 0; i < n; i++) { const o = 8 + i * 6; at(o, P, i * 5); P[i * 5 + 3] = d.getUint8(o + 4) / 24 - 2; P[i * 5 + 4] = d.getUint8(o + 5) / 100 - .4; } for (let i = 0; i < m; i++) { const o = 8 + n * 6 + i * 8; at(o, Q, i * 6); at(o + 4, Q, i * 6 + 3); } return { n, m, P, Q };
}).catch(() => { catalogue = null; return null; });

export class Sky {
  constructor(canvas) {
    this.cv = canvas; this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); this.ok = false; this.scale = Math.min(devicePixelRatio || 1, 2); this.cost = 16; this.slowAt = 0; this.wind = [Math.random() * 60, Math.random() * 60]; this.flash = 0; this.flashAt = [0, 0]; this.bolt = [0, 0, 0, 0]; this.next = 0; this.n = 0; this.L = null; this.onflash = null; this.met = null; this.metAt = 0; this.tilt = [0, 0]; this.top = [12, 23, 56]; this.low = [12, 23, 56]; this.ends = null; this.S = null; this.veil = false; this.page = [.05, .09, .2]; this.edges = new Float32Array(20); this.pile = 0; this.lean = [0, 0];
    if (this.gl) { canvas.style.opacity = 0; this.setup(); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; }); canvas.addEventListener('webglcontextrestored', () => this.setup()); }
  }
  // The programs are built by the phone's graphics chip in its own time. Asking for one before it is ready would freeze the screen, so nobody asks: they are looked at every few milliseconds.
  make(fs, vs = QUAD) { const gl = this.gl, p = gl.createProgram(), s = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([k, q]) => { const o = gl.createShader(k); gl.shaderSource(o, q); gl.compileShader(o); gl.attachShader(p, o); return o; }); gl.linkProgram(p); return { p, s }; }
  finish({ p, s }) { const gl = this.gl; if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(s.map(x => gl.getShaderInfoLog(x)).join('') || gl.getProgramInfoLog(p) || 'lost'); const u = {}; for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = [gl.getUniformLocation(p, a.name), a.type]; } return { p, u }; }
  async build(...list) { const gl = this.gl, x = gl.getExtension('KHR_parallel_shader_compile'), nap = ms => new Promise(r => setTimeout(r, ms)), out = []; for (const a of list) { const q = this.make(...a); await nap(0); if (x) for (let i = 0; i < 900 && !gl.getProgramParameter(q.p, x.COMPLETION_STATUS_KHR) && !gl.isContextLost(); i++) await nap(8); out.push(this.finish(q)); await nap(0); } return out; }
  set(P, o) { const gl = this.gl; for (const k in o) { const u = P.u[k], v = o[k]; if (u) u[1] === gl.FLOAT ? gl.uniform1f(u[0], v) : u[1] === gl.FLOAT_VEC2 ? gl.uniform2fv(u[0], v) : u[1] === gl.FLOAT_VEC3 ? gl.uniform3fv(u[0], v) : u[1] === gl.FLOAT_VEC4 ? gl.uniform4fv(u[0], v) : u[1] === gl.FLOAT_MAT3 ? gl.uniformMatrix3fv(u[0], false, v) : gl.uniform1i(u[0], v); } }
  target(unit, mip) { const gl = this.gl, t = gl.createTexture(), f = gl.createFramebuffer(); return { t, f, unit, mip, w: 0, h: 0 }; }
  fit(T, w, h) { if (T.w === w && T.h === h) return false; const gl = this.gl; T.w = w; T.h = h; gl.activeTexture(gl.TEXTURE0 + T.unit); gl.bindTexture(gl.TEXTURE_2D, T.t); T.fine && this.fine ? gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null) : gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, T.mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, T.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.t, 0); return true; }
  into(T, P) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, T ? T.f : null); gl.viewport(0, 0, T ? T.w : this.cv.width, T ? T.h : this.cv.height); gl.useProgram(P.p); gl.bindVertexArray(this.none); }
  async setup() {
    const turn = this.turnN = (this.turnN || 0) + 1, alive = () => turn === this.turnN && !this.gl.isContextLost(); this.ok = false;
    try {
      const gl = this.gl; this.none = gl.createVertexArray(); gl.bindVertexArray(this.none); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, NOISE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      this.fine = !!(gl.getExtension('EXT_color_buffer_half_float') || gl.getExtension('EXT_color_buffer_float')); this.scene = this.target(1, true); this.scene.fine = true;   /* the soft air in 16-bit colour, so that no band can show */ this.sky = this.target(2); this.milk = this.target(3); this.fit(this.sky, 2, 2); this.fit(this.milk, 2, 2); this.S = null; this.lst = 1e9; this.pack = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack); gl.bufferData(gl.PIXEL_PACK_BUFFER, 2048, gl.STREAM_READ); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.sync = null; this.M = this.P = this.Q = null; this.sight = 0;
      const [A, B] = await this.build([SCENE], [FINAL]); if (!alive()) return; this.A = A; this.B = B; this.n = 0; this.ok = true; this.cv.style.opacity = '';   // air, cloud and land: with these the sky opens
      const cat = stars(), [M, P, Q] = await this.build([MILKY], [STARF, STARV], [LINEF, LINEV]); if (!alive()) return; this.M = M; this.P = P; this.Q = Q;   // the night comes a moment later, and fades in
      cat.then(c => { if (!c || !this.ok) return; const vao = (data, size, step) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); let o = 0; size.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, size.reduce((a, b) => a + b) * 4, o); if (step) gl.vertexAttribDivisor(i, 1); o += n * 4; }); gl.bindVertexArray(this.none); return v; }; this.S = { n: c.n, m: c.m, p: vao(c.P, [3, 2]), q: vao(c.Q, [3, 3], true) }; });
    } catch (e) { console.error('Skylight sky:', e.message); this.ok = false; }
  }
  size() { const { cv } = this, w = Math.max(2, Math.round(cv.clientWidth * this.scale)), h = Math.max(2, Math.round(cv.clientHeight * this.scale)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const H = Math.round(Math.min(600, h * .42)), W = Math.round(Math.min(960, H * w / h)); return this.fit(this.scene, W, H); }
  // Where the camera shows the sun and the moon. Their height and side follow the real ones, drawn closer together so that both stay on a narrow screen.
  see(p, asp, south) { const az = south ? -(((p.az + 360) % 360) - 180) : p.az, u = .5 + (this.small ? .07 : asp < 1 ? .37 : .42) * Math.tanh(az / 62), v = p.el >= 0 ? HZ + (asp < 1 ? .094 : .225) * Math.sin(Math.min(p.el * 1.6, 90) * R) : HZ + p.el * .0085, x = (u - .5) * asp * FV, y = (v - .5) * FV, l = Math.hypot(x, y, 1); return { dir: [x / l, (PC * y + PS) / l, (PC - PS * y) / l], uv: [u - this.tilt[0], v - this.tilt[1]] }; }
  // The real stars, for a person who looks south (north, below the equator)
  turn(H) { const f = H.lat * R, a = H.lst * R, k = H.lat < 0 ? -1 : 1, X = [Math.sin(a) * k, -Math.cos(a) * k, 0], Y = [Math.cos(f) * Math.cos(a), Math.cos(f) * Math.sin(a), Math.sin(f)], Z = [Math.sin(f) * Math.cos(a) * k, Math.sin(f) * Math.sin(a) * k, -Math.cos(f) * k], E = [X, Y, Z], eq = [], gal = []; for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) { eq.push(E[r][c]); gal.push(GAL[r][0] * E[c][0] + GAL[r][1] * E[c][1] + GAL[r][2] * E[c][2]); } return { eq, gal }; }
  /* v: the weather. H: sun, moon and stars. o: { dt, ms, frost, quick, play, still, south, look, ground, fx, eco, lines, sway } */
  draw(v, H, o) {
    const { gl, cv, wind } = this; if (this.ok && document.body.style.background) document.body.style.background = ''; const asp = cv.clientWidth / Math.max(1, cv.clientHeight), k = o.jump ? 1 : 1 - Math.exp(-o.dt * (o.quick ? 7 : 2.6)), wet = v.c >= 51, sn = snowy(v.c), storm = v.c >= 95;
    const goal = { cov: clamp(Math.max(v.cl / 100, wet ? .85 : 0, v.c === 3 ? .8 : 0)), rain: wet && !sn ? clamp(Math.sqrt(Math.max(v.p, .12) / 7), .12) : 0, snow: sn ? clamp(Math.sqrt(Math.max(v.p, .1) / 1.8), .22) : 0, gloom: storm ? 1 : wet && !sn ? clamp(.35 + v.p / 9) : sn ? .15 : 0, fog: clamp(v.c === 45 || v.c === 48 ? .85 : v.v < 4 ? (4 - v.v) / 5 : 0), white: clamp(Math.max(sn ? .75 : 0, (v.gs || 0) * 14, v.T < -6 && v.gs === undefined ? .4 : 0)), wind: v.w * Math.sin((v.d + 180) * R), sp: v.w, storm: +storm, ice: sst(-7, -20, v.T) };
    if (!this.L) this.L = { ...goal }; const L = this.L; for (const q in goal) L[q] += (goal[q] - L[q]) * k;
    const e = H.sun.el, [zen, mid, low, hor, glow, lit, shade] = palette(e), g = L.gloom * (1 - .5 * sst(-5, -13, e)), dim = (c, a) => c.map(x => x * a), gray = (c, a) => { const m = c[0] * .3 + c[1] * .55 + c[2] * .15; return c.map((x, i) => mix(x, m * [.86, .97, 1.13][i], a)); }, over = sst(.55, 1, L.cov), night = sst(-5, -13, e), day = sst(-4, 2, e), lamp = 1 + .55 * night * over, moonLit = H.moon.el > 0 ? H.lit * night * sst(0, 12, H.moon.el) : 0, dt = o.still ? 0 : o.dt;
    const sway = o.still ? [0, 0] : [clamp((o.sway || 0) * .02, -.03, .03) + Math.sin(o.ms / 9000) * .004 + this.lean[0] * .16, (o.frost || 0) * .05 + this.lean[1] * .10]; for (const i of [0, 1]) this.tilt[i] += (sway[i] - this.tilt[i]) * (1 - Math.exp(-o.dt * 4));
    const s = this.see(H.sun, asp, o.south), m = this.see(H.moon, asp, o.south), litC = dim(gray(lit, over * .7), mix(1, .36, g) * mix(1, .8, over) * (1 + moonLit * 1.7) * lamp), shC = dim(gray(shade, over * .35), mix(1, .42, g) * mix(1, .92, over) * (1 + moonLit * .6) * lamp), key = day > .02 ? s.dir : m.dir;
    wind[0] -= dt * (.012 + L.wind * .0011 + (o.play ? .5 : 0) * Math.sign(L.wind || 1)); wind[1] += dt * (.004 + L.sp * .0003); for (const i of [0, 1]) if (Math.abs(wind[i]) > 200) wind[i] = 0;
    if (L.storm > .4 && !o.still && o.ms > this.next) { this.flash = 1; const x = .16 + Math.random() * .68, y = .62 + Math.random() * .2; this.flashAt = [x, y]; this.bolt = [x, Math.random() * 90, 1, y]; this.next = o.ms + (Math.random() < .3 ? 260 : 2600 + Math.random() * 6500); this.onflash?.(); } this.flash *= Math.exp(-o.dt * 6); this.bolt[2] = this.flash * (.55 + .45 * Math.sin(o.ms / 23)) + this.flash * .3;
    if (night > .7 && L.cov < .55 && !o.still) { if (!this.met && o.ms > this.metAt) { if (this.metAt) this.met = { t: 0, v: [(.12 + Math.random() * .7) * asp, .58 + Math.random() * .28, (Math.random() < .5 ? -1 : 1) * (.12 + Math.random() * .16), -.09 - Math.random() * .12] }; this.metAt = o.ms + 7000 + Math.random() * 16000; } if (this.met && (this.met.t += dt * 1.25) > 1.34) this.met = null; } else this.met = null;
    this.pile = o.jump ? +(L.snow > .1) : clamp(this.pile + (L.snow > .1 && v.T < 2 ? (this.pile < .3 ? .22 : .022) * (.5 + L.snow) : -.10) * o.dt * (o.still ? 0 : 1)); this.tint = [mid, shade, L.cov, g]; const grim = x => dim(gray(x, over * .62), 1 - g * .5);
    if (!this.ok) { document.body.style.background = 'linear-gradient(' + [zen, mid, low, hor].map(grim).map(css) + ')'; this.top = grim(zen).map(x => Math.sqrt(clamp(x)) * 255); this.low = grim(hor).map(x => Math.sqrt(clamp(x)) * 255); return; }
    const tt = o.still ? 40 : o.ms / 1000 % 3600, F = [...this.flashAt, this.flash * (.7 + .3 * Math.sin(o.ms / 17))], fresh = this.size(), px = this.scale, tilt = this.tilt, U = { uAsp: asp, uTime: tt, uTilt: tilt, uWind: wind, uNoise: 0, uScene: 1, uStars: 2, uMilk: 3, uDpr: px };
    // 1. air and cloud, at a lower resolution, every second frame
    if (fresh || o.still || this.n++ % (o.eco ? 3 : 2) === 0) {
      this.into(this.scene, this.A); const c = (x, a) => dim(gray(x, over * .62), 1 - g * a), pink = Math.exp(-(((e + 2.2) / 3.4) ** 2)) * (1 - over);
      this.set(this.A, { ...U, uCov: L.cov, uFog: L.fog, uSteps: o.eco ? 16 : o.fine ? 40 : 28, uWind: wind, uZen: c(zen, .5), uMid: c(mid, .5), uLow: c(low, .45), uHor: c(hor, .5), uGlow: glow, uLit: litC, uShade: shC, uSun: s.dir, uBelt: c(mid.map((x, i) => mix(x, [.62, .30, .36][i], pink * .8)), .5), uKey: [key[0], key[1], Math.max(day, moonLit * .18, .001) * (1 - over * .85)], uFlash: F, uStorm: Math.max(L.rain * .9, L.snow * .5), uJit: this.n * .618034 % 1 });
      const blend = fresh || this.again || o.jump || this.flash > .04 || o.still ? 1 : o.quick ? .5 : .22; if (blend < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, blend); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.scene.t); gl.generateMipmap(gl.TEXTURE_2D);
    }
    // 2. the night: the Milky Way when it has moved, the stars each frame, for they twinkle
    const sight = night * (1 - .42 * H.lit * +(H.moon.el > 0)) * (1 - L.cov * .35), see = this.P && sight > .01 && (o.frost || 0) < .62 && H.lst !== undefined; this.sight = o.still ? 1 : see && this.S ? Math.min(1, this.sight + o.dt * 1.1) : this.P && this.S ? this.sight : 0;
    if (see) {
      const { eq, gal } = this.turn(H), mh = Math.round(cv.height * (o.eco ? .22 : .34)), mw = Math.max(2, Math.round(mh * asp)), step = Math.abs(((H.lst - this.lst + 540) % 360) - 180) + Math.abs(tilt[0] - this.mt) * 60 + Math.abs(tilt[1] - this.mu) * 60;
      if (this.fit(this.milk, mw, mh) || !(step < .12) || H.lat !== this.mla) { this.lst = H.lst; this.mt = tilt[0]; this.mu = tilt[1]; this.mla = H.lat; this.into(this.milk, this.M); this.set(this.M, { ...U, uGal: gal, uNight: 1, uDim: 1 }); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      this.fit(this.sky, cv.width, cv.height); this.into(this.sky, this.P); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT);
      if (this.S) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); this.set(this.P, { ...U, uEq: eq, uLim: mix(7.7, 5.9, H.lit * +(H.moon.el > 0)), uNight: 1 }); gl.bindVertexArray(this.S.p); gl.drawArrays(gl.POINTS, 0, o.eco ? 9000 : this.S.n); if (o.lines) { gl.useProgram(this.Q.p); this.set(this.Q, { ...U, uEq: eq, uNight: 1 }); gl.bindVertexArray(this.S.q); gl.drawArraysInstanced(gl.LINES, 0, 2, this.S.m); } gl.disable(gl.BLEND); gl.bindVertexArray(this.none); }
    }
    // 3. land, light, glass and weather
    this.into(null, this.B); const fx = Math.min(1, o.fx * 1.2);
    this.set(this.B, { ...U, uRain: L.rain * fx, uSnow: L.snow * fx, uGlass: o.shot ? 0 : o.fx, uFog: L.fog, uNight: night, uSight: see ? sight * this.sight : 0, uFrost: o.frost, uSlant: clamp(L.wind / 95 + this.lean[0] * 1.1, -.7, .7), uWhite: L.white, uMoonR: 37 / cv.clientHeight, uPhase: H.ph * R, uMoonOn: sst(-1, 5, H.moon.el) * mix(1, .35, day), uSunOn: sst(-1.6, .6, e), uPx: cv.height / px * Math.min(px, 1.6), uSunP: s.uv, uMoonP: [m.uv[0], m.uv[1]], uHill: [.012, .022, .05].map((x, i) => mix(x, mix([.030, .055, .088][i], [.028, .066, .046][i], sst(4, 16, v.T)), day)), uLit: litC, uGlow: glow, uFlash: F, uBolt: this.bolt, uMet: this.met?.v ?? [0, 0, 0, 0], uMetT: this.met?.t ?? 0, uRays: o.eco ? 0 : day * sst(.12, .35, L.cov) * (1 - sst(.82, .97, L.cov)) * sst(34, 12, e) * sst(-3, 2, e) * (1 - g), uHalo: day * sst(.12, .3, L.cov) * (1 - sst(.45, .75, L.cov)) * sst(3, -8, v.T) * sst(2, 8, e), uIce: o.shot ? 0 : L.ice * o.fx, uPile: this.pile, uDry: o.dry ?? 1, uE: this.edges, uVeil: this.veil && !o.shot ? [102 / cv.clientHeight, 32 / cv.clientHeight, .57] : [0, 0, 0], uPage: this.page, uEnd: this.ends ? [120 / cv.clientHeight, 44 / cv.clientHeight] : [0, 0], uTopC: this.ends?.[0] ?? [0, 0, 0], uLowC: this.ends?.[1] ?? [0, 0, 0], uGround: Object.keys(GROUNDS).indexOf(o.ground), uLook: Object.keys(LOOKS).indexOf(o.look) });
    gl.drawArrays(gl.TRIANGLES, 0, 3); if (o.shot) return; this.again = false; this.peek(o.ms);
    // If this phone cannot keep up, draw fewer pixels. If fewer pixels do not help, iOS itself is holding the pace (Low Power Mode): then the full picture comes back.
    this.cost = mix(this.cost, o.dt * 1000, .05); if (this.n > 90 && !this.capped && this.cost > 21 && o.ms - this.slowAt > 2600) { this.slowAt = o.ms; if (this.was && this.cost > this.was * .9) { this.scale = this.full; this.capped = true; } else if (this.scale > 1.05) { this.was = this.cost; this.scale = Math.max(1, this.scale - .35); } }
  }
  // The colour of the sky under the status bar, read back without making the phone wait. The page takes it, so iOS's veil round the Dynamic Island has the colour of the sky.
  peek(ms) {
    const { gl, cv } = this, n = 32, px = this.scale, rows = this.ends ? [cv.height - Math.round(128 * px), Math.round(50 * px)] : [cv.height - Math.round(46 * px), Math.round(20 * px)];   // from just inside the part that runs out into them
    if (this.sync) { const r = gl.clientWaitSync(this.sync, 0, 0); if (r !== gl.ALREADY_SIGNALED && r !== gl.CONDITION_SATISFIED) return; gl.deleteSync(this.sync); this.sync = null; const a = new Uint8Array(2 * 5 * n * 4), m = o => { const c = [0, 0, 0]; for (let i = 0; i < 5 * n * 4; i++) if (i % 4 < 3) c[i % 4] += a[o + i] / n / 5; return c; }; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.top = m(0); this.low = m(5 * n * 4); }
    if (ms - (this.peekAt || -1e9) < 120) return; this.peekAt = ms; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack); rows.forEach((y, k) => { for (let i = 0; i < 5; i++) gl.readPixels(Math.max(0, Math.round(cv.width * (.1 + .2 * i)) - n / 2), clamp(y, 0, cv.height - 1), n, 1, gl.RGBA, gl.UNSIGNED_BYTE, (k * 5 + i) * n * 4); }); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
  }
  // One picture of another place's sky: drawn on the big canvas, copied, and drawn over again before anyone can see it
  shot(v, H, o, to) {
    const keep = [this.L, this.pile, this.sight, this.lst, this.flash, this.n, this.cost, this.tint, this.tilt, this.ends, this.met]; this.L = null; this.tilt = [0, 0]; this.ends = null; this.met = null; this.flash = 0;
    this.small = true; this.draw(v, H, { ms: 41000, dt: 0, frost: 0, ...o, jump: true, still: true, shot: true }); this.small = false; const { cv } = this, h = cv.width * to.height / to.width; to.getContext('2d').drawImage(cv, 0, cv.height * .585 - h / 2, cv.width, h, 0, 0, to.width, to.height);
    [this.L, this.pile, this.sight, this.lst, this.flash, this.n, this.cost, this.tint, this.tilt, this.ends, this.met] = keep; this.lst = 1e9; this.n = 0; this.again = true;
  }
  quality(q) { this.scale = this.full = q === 'eco' ? 1.2 : Math.min(devicePixelRatio || 1, q === 'high' ? 3 : 2); this.cost = 16; this.n = 0; this.was = 0; this.capped = false; }
}

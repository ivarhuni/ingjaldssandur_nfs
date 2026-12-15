// NORTHBOUND / FRACTURE — original score for the valley film.
// All events are in seconds. 120 bpm, one bar in two seconds, 48 kHz stereo.
#pragma once
#include <array>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <cstdio>
#include <vector>
using std::array;
using std::vector;
constexpr int SR=48000,N=224*SR;
constexpr double tau=6.283185307179586, dt=1./SR;
struct LR {float l=0,r=0;};
using Bus=vector<LR>;
Bus kit(N),metal(N),low(N),guitar(N),air(N),keys(N),voice(N),fx(N);
vector<float> duck(N);
unsigned int seed=0xeade0173u;
inline double randf(){seed^=seed<<13;seed^=seed>>17;seed^=seed<<5;return seed*(1./2147483648.)-1.;}
inline double slew(double t){return std::clamp(t,0.,1.);}
inline double curve(double u){u=slew(u);return u*u*(3-2*u);}
inline double hz(double m){return 440.*exp2((m-69.)/12.);}
inline double sat(double v){return v/std::sqrt(1.+v*v);}
inline double coeff(double f){return 1.-exp(-tau*f/SR);}
struct Pole {double z=0;inline double operator()(double x,double c){return z+=c*(x-z);}};
struct Biquad {
 double a,b,c,d,e,s=0,t=0;
 Biquad(double f,double q,int mode=0){
   double w=tau*f/SR, k=cos(w), y=sin(w)/(2*q), norm=1/(1+y);
   d=-2*k*norm;e=(1-y)*norm;
   if(mode==0){a=c=.5*(1-k)*norm;b=2*a;}
   if(mode==1){a=c=.5*(1+k)*norm;b=-2*a;}
   if(mode==2){a=y*norm;b=0;c=-a;}
 }
 inline double operator()(double x){double z=a*x+s;s=b*x+t-d*z;t=c*x-e*z;return z;}
};
constexpr int W=4096;
using Table=array<float,W+1>;
Table sine;
array<Table,4> bowed;
void initTables(){
 for(int i=0;i<=W;++i) sine[i]=sin(tau*i/W);
 for(int k=0;k<4;++k){
   auto &table=bowed[k];
   int count[]={16,25,18,12};
   for(int h=1;h<=count[k];++h){
    double ph=.4*randf(),gain=pow(h,k==0?1.42:k==1?.93:k==2?1.1:1.35);
    if(k==1)gain*=1.+.34*sin(h*2.7);
    if(k==2)gain/=1.+1.75*exp(-.45*(h-3)*(h-3));
    if(k==3)gain/=1.+2.1*exp(-.47*(h-2)*(h-2))+.85*exp(-.29*(h-5)*(h-5));
    for(int i=0;i<=W;++i)table[i]+=sin(tau*h*i/W+ph)/gain;
   }
 }
}
inline double wave(const Table &w,double x) {
 const double f=(x-floor(x))*W;const int i=int(f);return w[i]+(w[i+1]-w[i])*(f-i);
}
inline double sn(double cycles){return wave(sine,cycles);}
template<class Func> void sound(Bus &bus,double t0,double len,double level,double pan,double a,double r,Func func){
 if(len<=0||level==0)return;
 const int first=lround(t0*SR),last=std::min(N,first+int(lround(len*SR)));
 const double l=level*sqrt(1.-pan),h=level*sqrt(1.+pan);
 for(int i=first;i<last;++i) {
   double t=(i-first)*dt;
   double x=func(t,i)*slew(t/a)*slew((len-t)/r);
   if(i>=0){bus[i].l+=l*x;bus[i].r+=h*x;}
 }
}

// Small bow attacks, drift, delayed vibrato and contrasting section sizes.
void bow(double start,double len,int m,double v,int type=0,double pan=0,double scoop=0){
 const bool lead=type==1, horn=type==2, shortNote=type==4;
 const int n=lead?4:shortNote?2:horn?3:4;
 const double attack=shortNote?.013:lead?.054:horn?.121:.23;
 const double release=shortNote?.079:lead?.20:horn?.25:.47;
 for(int j=0;j<n;++j){
   double u=(2.*j/(n-1))-1,f=hz(m)*(1+u*(lead?.0023:.0041)+randf()*.001);
   double phase=.72*randf(),wob=randf(),rate=(lead?5.48:4.73)+randf()*.35,amount=(lead?.0044:.0028)*f/(tau*rate);
   const Table &tab=bowed[shortNote?1:type];
   double g=v*(shortNote?.044:lead?.053:horn?.044:.030)/sqrt(n);
   double offset=.005*randf()+(j+1)*.003;
   double vibrato=.12+.09*randf();
   double spread=lead?.26:horn?.42:shortNote?.43:.59;
   double tail=len+release-offset;
   Pole wood,horsehair;
   sound(lead?voice:air,start+offset,tail,g,std::clamp(pan+spread*u,-.95,.95),attack,release,[&](double t,int){
    double p=phase+f*(t+.063*(1-exp(-t/.063))*scoop)+amount*sn(rate*t+wob)*curve((t-vibrato)/.32)
      +.08*sn((.48+.08*u)*t+wob);
    double drift=(.87+.13*sn((.47+.08*u)*t+wob));
    double noise=horsehair(randf(),.34);
    double body=wave(tab,p+.00092*noise)*(shortNote?.47+.64*exp(-13*t):drift);
    double brightness=lead?.49:shortNote?.38:horn?.24:.21;
    return wood(body,brightness)+noise*(.07*exp(-38*t)+.011)*(horn?.46:1.);
   });
 }
}

// Felt hammers. Each partial has its own inharmonicity and damping time.
// Unison courses do not share a decay or tuning table.
void piano(double at,double len,int midi,double vel,double pan=0,bool glass=false){
 double f=hz(midi);
 for(int j=0;j<2;++j) {
  double hz0=f*(j?1.00129:.99896);
  double slow=glass?.63:1.;
  double d=len+(glass?.86:1.28);
  double tilt=(glass?.69:.92)+.16*(1-vel);
  array<double,9> ph,step,env,fall;
  for(int k=0;k<9;++k){
    double h=k+1;
    ph[k]=.115*randf();
    step[k]=hz0*h*sqrt(1.+(glass?.00096:.000091)*h*h)*dt;
    env[k]=pow(h,-tilt)*(.91+.09*randf())*(k==3?.53:1.);
    if(glass && k==1)step[k]*=1.344;
    if(glass && k==3)step[k]*=1.048;
    fall[k]=exp(-dt*(.49+.0016*f+.22*k+.062*k*k)/slow);
  }
  Biquad hammer(glass?3460:1320,.92,2);
  sound(keys,at+j*.0034,d,vel*(glass?.041:.051),pan+(j?.16:-.16),.0027,.74,[&](double t,int){
    double v=0;
    for(int k=0;k<9;++k){v+=sn(ph[k])*env[k];ph[k]+=step[k];env[k]*=fall[k];}
    return v+.74*hammer(randf())*exp(-116*t);
  });
 }
}

// Steel strings feed a hard-driven cabinet as a pair of separately played
// power chords. Delay is corrected for the loop filter phase delay.
void chord(double at,double len,int midi,double v,bool muted=false,bool single=false){
 for(int side=-1;side<=1;side+=2){
  const int strings=single?1:3;
  double start=at+(side>0?.009:0)+.002*randf();
  for(int k=0;k<strings;++k){
   double f=hz(midi+(k==1?7:k==2?12:0))*(1.+.0021*side+.00078*randf());
   double damping=muted?.62:.32;
   double delay=SR/f-damping/(1-damping);
   int n=int(delay);double frac=delay-n;
   vector<double> ring(n+2);
   Pole wood;
   double p=.2*randf();
   for(int i=0;i<n+2;i++) {
     double x=double(i)/n;
     ring[i]=.7*wood(randf(),.39)+.32*sn(x+p)+.17*sn(2*x+.07)+.14*sn(3*x-.15);
   }
   int i=0;
   double prev=0,old=0;
   const double dur=muted?std::min(.153,len):len+.05;
   double pickup=(.17+.06*randf())*n;
   const double feedback=exp(-(muted?7.5:.56)/f);
   Biquad pick(2050,1.4,2);
   sound(guitar,start+k*.004,dur,v*(k==2?.048:.071),side*.99,.0013,muted?.045:.034,[&](double t,int){
    double a=ring[i],b=ring[(i+1)%n];
    double x=frac*old+(1.-frac)*a;old=a;
    double y=prev=damping*prev+(1.-damping)*x;
    double resistance=muted?.17:.11;
    ring[i]=feedback*y;
    int q=(i+int(pickup))%n;
    double z=(1.-resistance)*a+.13*b-.34*ring[q];
    i=(i+1)%n;
    return z+.24*pick(randf())*exp(-178*t);
   });
  }
 }
}
void bass(double t0,double len,int m,double vol,bool drive=true,double slide=0){
 const double f=hz(m);
 Pole body,bite;
 double ph=0;
 sound(low,t0,len+.018,.129*vol,0,.005,.034,[&](double t,int){
   ph+=f*dt*(1.+.070*exp(-81*t)+slide*curve((t-.69*len)/(.31*len)));
   double p=sn(ph),q=sn(ph*2);
   double pulse=.90*p+.31*q+.15*sn(ph*3);
   if(!drive)return pulse*.87;
   double grain=sat(2.4*q+.95*sn(3*ph)+.56*sn(5*ph)+.28*sn(9*ph));
   return pulse+.67*body(grain,.06+.35*exp(-t*14))+.11*bite(randf(),.33)*exp(-t*125);
 });
}
void kick(double at,double gain,double pitch=51){
 Pole snap;
 sound(kit,at,.354,.245*gain,0,.00033,.063,[&](double t,int i){
   double p=t*pitch+2.52*(1-exp(-44*t))+.94*(1-exp(-169*t))+.36*(1-exp(-t*466));
   double v=sn(p)+.36*sn(2*p)*exp(-t*22)+.17*sn(3*p)*exp(-t*100);
   if(i>=0)duck[i]=std::max(duck[i],float(gain*exp(-t*13)));
   return .96*sat(2.5*v)*exp(-t*10.1)+.74*snap(randf(),.57)*exp(-t*258);
 });
}
void snare(double at,double gain,bool ghost=false){
 double f=(ghost?223:186)+randf()*6;
 Biquad shell(1310,1.1,2),wire(3780,.89,2),tap(780,1.7,2);
 sound(kit,at,.285,.154*gain,-.029,.00046,.056,[&](double t,int){
   const double p=f*t+1.09*(1-exp(-100*t)),noise=randf();
   double drum=.87*sn(p)+.37*sn(1.58*p+.28)+.18*sn(2.28*p);
   double hit=.62*tap(noise)*exp(-86*t)+(.78*shell(noise)+1.05*wire(noise))*exp(-20*t);
   return drum*exp(-t*(ghost?41:23))+hit;
 });
 if(ghost)return;
 for(int side:{-1,1}) {
  Biquad snap(2130,.78,2),sand(4290,1.53,2);
  sound(kit,at+(side>0?.012:.006),.33,.114*gain,side*.66,.001,.063,[&](double t,int){
    double grain=randf(),hit=.73*snap(grain)+.77*sand(grain);
    double env=exp(-11*t)*(1.+.84*sn(79*t)*exp(-34*t));
    return hit*env;
  });
 }
}
void cymbal(double at,double v,double pan,int type=0){
 double length=type==0?.094:type==1?.385:type==2?1.7:2.65;
 double fall=type==0?46:type==1?10:type==2?3.18:2.07;
 Biquad lowCut(5100,.71,1),sparkle(7900,1.4,2),hollow(3120,1.69,2);
 double f=1+.043*randf();
 sound(metal,at,length,(type>1?.079:.052)*v,pan,.00065,.048,[&](double t,int){
  double x=t*f;
  double shatter=.048*(sn(6729*x+.75*sn(3391*x))+sn(7981*x+2.1*sn(4126*x))+sn(9891*x));
  double noise=randf();
  double y=lowCut(noise)+.6*sparkle(noise);
  if(type>1)y+=1.03*hollow(noise);
  return (y+shatter)*(.47+.53*exp(-t*52))*exp(-t*fall);
 });
}
void tom(double at,double f,double v,double pan){
 Biquad skin(1650,.67,2);
 sound(kit,at,.57,.14*v,pan,.001,.105,[&](double t,int){
   double p=f*t+.63*(1-exp(-44*t));
   return (sn(p)+.26*sn(1.54*p)+.14*sn(2.23*p))*exp(-10*t)+.9*skin(randf())*exp(-52*t);
 });
}
void hit(double at,double gain,int root=26){
 kick(at,gain*.67,45.2);
 double f=hz(root);
 sound(fx,at,2.15,.146*gain,0,.006,.55,[&](double t,int){
   double p=t*f+3.37*(1-exp(-13*t));return (sn(p)+.5*sn(p*2)+.22*sn(p*3))*exp(-2.67*t);
 });
 for(int side:{-1,1}) {
  Biquad smack(780,.92,2),heavy(241,.86,2);
  sound(fx,at+(side>0?.016:.002),1.45,.13*gain,.72*side,.002,.35,[&](double t,int){
   double x=randf();return (heavy(x)*1.6*exp(-4*t)+smack(x)*exp(-8.4*t));
  });
  cymbal(at+.011,.67*gain,.61*side,3);
 }
}
void sweep(double end,double length,double v,bool reverse=false){
 for(double side:{-1.,1.}){
  Pole lo,hi;
  sound(fx,reverse?end:end-length,length,.145*v,.82*side,.008,.025,[&](double t,int){
    double u=reverse?1-t/length:t/length;u*=u;
    double a=lo(randf(),.045+u*.48);
    return u*(a-hi(a,.034+.11*u))*(.79+.21*sn(3.8*t+side*.08));
  });
 }
}

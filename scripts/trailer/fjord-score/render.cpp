#include "chart.hpp"
#include <fstream>
#include <string>
#include <numeric>

struct Cabinet {
 Biquad hp{92,.65,1},low{4280,.66},cut{4970,.8},dip{638,1.1,2},hi{2120,.71,2},body{194,1.33,2},in{107,.69,1};
 Pole warmth;
 double prev=0;
 double operator()(double x){
   x=in(x);
   double y=warmth(x,.41),drive=37*(x+.43*y);
   double z=(sat((drive+prev)*.5+.12)+sat(drive+.12))*.5-.119;
   prev=drive;
   z=hp(cut(low(z)));
   return .102*(z-.56*dip(z)+.49*hi(z)+.10*body(z));
 }
};
// Stereo FDN. Incommensurate delay lengths and an orthogonal scattering
// matrix blend the tails without mono cancellation or an audible pulse.
struct Space{
 array<int,8> size={{2101,2341,2741,2957,3203,3547,3911,4261}};
 array<vector<double>,8> delay;
 array<Pole,8> hf,lf;
 array<int,8> head{};
 array<double,8> gain{};
 Space(double scale,double rt60) {
   for(int i=0;i<8;i++) {
     size[i]=int(size[i]*scale)|1;
     delay[i].resize(size[i]);
     gain[i]=pow(.001,size[i]/(SR*rt60));
   }
 }
 LR operator()(double l,double r){
   array<double,8> h;
   for(int j=0;j<8;++j)h[j]=delay[j][head[j]];
   LR out{float((h[0]-h[2]+h[5]+h[7])*.44),float((h[1]+h[3]-h[4]+h[6])*.44)};
   for(int step=1;step<8;step*=2)for(int j=0;j<8;j+=step*2)for(int i=j;i<j+step;i++){
     double a=h[i],b=h[i+step];h[i]=a+b;h[i+step]=a-b;
   }
   for(int j=0;j<8;++j){
     double f=hf[j](h[j],.55);
     f-=.68*lf[j](f,.023);
     double send=(j%2?r:l)*((j==1||j==2||j==5)?.53:-.53);
     delay[j][head[j]]=f*gain[j]*.35355339+send;
     if(++head[j]>=size[j])head[j]=0;
   }
   return out;
 }
};
struct Sum {
 Cabinet amp;
 Biquad cut{27,.68,1},edge{16300,.69},lowCutAir{125,.72,1},boom{238,.7,2},mask{880,.54,2},brass{1830,.77,2};
 Pole dryLo,dryHi;
};
void mix(){
  Space hall(1.29,4.32),room(.41,1.56);
  Sum sum[2];
  Pole tilt[2];
  FILE *perf=fopen("balance.csv","w");
  fprintf(perf,"sec,kit,cymbals,bass,guitars,strings,keys,melody,swells,space,master,peak,correlation\n");
  double meters[12]={},barpeak=0,pk=0,rms=0;
  double env=0,compression=1;
  for(int i=0;i<N;++i){
    const double t=i*dt;
    double h[2],r[2],d[2],l[2];
    // Let the landscape breathe, then open the headroom on the runway.
    auto window=[&](double in0,double in1,double out0,double out1) {
      return curve((t-in0)/(in1-in0))*(1.-curve((t-out0)/(out1-out0)));
    };
    double ride=1.-.18*(1.-curve((t-8)/8))-.35*window(99.5,102,116,130)
                  +.145*window(158,162,190,193)+.041*window(191,193,210,212)
                  -.175*window(212.14,212.42,213.26,213.5)-.14*curve((t-219)/2.0);
    double end=1-curve((t-221.37)/2.58);
    double send=1.+.56*(1.-curve((t-14)/4))+.56*curve((t-99)/3)*(1.-curve((t-126)/6))+.47*curve((t-215)/2);
    auto side=[](LR v,int index){return index?v.r:v.l;};
    LR from=i>=18000?guitar[i-18000]:LR{};
    LR repeat=i>=30000?guitar[i-30000]:LR{};
    for(int j=0;j<2;++j){
      auto &b=sum[j];
      double pump=duck[i];
      double drums=side(kit[i],j)*1.01;
      double hats=side(metal[i],j)*1.67;
      double bass=side(low[i],j)*(1-.69*pump)*.78;
      double guitars=b.amp(side(guitar[i],j))*(1-.25*pump);
      double strings=b.lowCutAir(side(air[i],j))*(1-.30*pump)*.88;
      double notes=side(keys[i],j)*.96*(1-.28*pump);
      double theme=side(voice[i],j);
      theme=(theme+.15*b.brass(theme))*(1-.16*pump)*1.25;
      double sweep=side(fx[i],j)*.92;
      double tap=.235*side(from,1-j)+.104*side(repeat,1-j);
      double echoes=b.dryHi(tap,.42);
      echoes-=b.dryLo(echoes,.044);
      if(j)guitar[i].r=notes+.83*theme+echoes*1.43;
      else guitar[i].l=notes+.83*theme+echoes*1.43;
      h[j]=send*(.39*strings+.43*notes+.29*theme+.24*sweep+.19*echoes+.11*guitars);
      r[j]=.15*drums+.13*hats+.18*guitars+.10*strings+.13*notes+.13*theme;
      d[j]=drums+hats+bass+guitars+strings+notes+theme+sweep+echoes;
      for(int k=0;k<8;k++){
        double q=array<double,8>{drums,hats,bass,guitars,strings,notes,theme,sweep}[k];
        meters[k]+=q*q;
      }
    }
    LR longTail=hall(h[0],h[1]),roomTail=room(r[0],r[1]);
    for(int j=0;j<2;++j) {
      auto &b=sum[j];
      double space=side(longTail,j)+side(roomTail,j);
      meters[8]+=space*space;
      double x=d[j]+space;
      x=b.edge(b.cut(x));
      x+=.22*(x-tilt[j](x,.21));
      l[j]=x-.083*b.boom(x)-.064*b.mask(x);
    }
    double width=.105*(l[0]-l[1]);l[0]+=width;l[1]-=width;
    double loud=.5*(l[0]*l[0]+l[1]*l[1]);
    env+=(loud-env)*(loud>env?.0011:.000128);
    double gain=pow(std::max(1.,env/.0205),-.17);
    compression+=(gain-compression)*(gain<compression?.00132:.000191);
    for(auto& x:l)x*=ride*end*compression*curve(t/.012);
    double current=std::max(fabs(l[0]),fabs(l[1]));
    pk=std::max(pk,current);barpeak=std::max(barpeak,current);
    meters[9]+=l[0]*l[0];meters[10]+=l[1]*l[1];meters[11]+=l[0]*l[1];
    kit[i]={float(l[0]),float(l[1])};
    rms+=l[0]*l[0]+l[1]*l[1];
    if((i+1)%(SR*2)==0){
      fprintf(perf,"%d,",int(t)-1);
      auto db=[](double x){return 10*log10(std::max(x,1.e-12));};
      for(int k=0;k<9;k++)fprintf(perf,"%.1f,",db(meters[k]/(SR*4)));
      fprintf(perf,"%.1f,%.1f,%.3f\n",db((meters[9]+meters[10])/(SR*4)),db(barpeak*barpeak),meters[11]/sqrt(meters[9]*meters[10]+1.e-18));
      memset(meters,0,sizeof meters);barpeak=0;
    }
  }
  fclose(perf);
  double gain=pow(10.,-5./20.)/pk;
  for(auto &a:kit){a.l*=gain;a.r*=gain;}
  fprintf(stderr,"unscaled peak %.6f, scale %.6f, output rms %.1f dBFS\n",pk,gain,10*log10(gain*gain*rms/(2*N)));
}
void wav(const char *name){
  FILE *f=fopen(name,"wb");
  auto u32=[&](uint32_t n){fwrite(&n,4,1,f);};
  auto u16=[&](uint16_t n){fwrite(&n,2,1,f);};
  auto id=[&](const char* x){fwrite(x,1,4,f);};
  id("RIFF");u32(48+8*N);id("WAVE");id("fmt ");u32(16);u16(3);u16(2);
  u32(SR);u32(SR*8);u16(8);u16(32);id("fact");u32(4);u32(N);id("data");u32(8*N);
  fwrite(kit.data(),8,N,f);fclose(f);
}
int main(int argc,char **argv){
 initTables();
 fprintf(stderr,"strings\n");atmosphere();
 fprintf(stderr,"melody\n");melodies();
 fprintf(stderr,"rhythm\n");rhythm();
 fprintf(stderr,"mix\n");mix();wav(argc>1?argv[1]:"score.wav");
}

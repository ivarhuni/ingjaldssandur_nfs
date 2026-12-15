#pragma once
#include "instruments.hpp"
// Close middle voices sit above the low Ds, with open fifths left for
// the two guitars. The raised sixth in the return gives the Dorian lift.
enum Harmony {D,Bb,Gm,C,F,A,As,G,D5,E,F9,Ds};
struct Tune {
 int sub,guitar; array<int,4> pad,arp;
};
const Tune note[]={
 {26,38,{50,57,65,64},{62,69,77,76}},   // Dm add9
 {34,34,{46,53,62,69},{58,65,74,69}},   // Bb maj7
 {31,43,{43,50,58,65},{55,62,70,65}},   // Gm7
 {36,36,{48,55,64,62},{60,67,76,74}},   // C add9
 {29,41,{45,53,60,65},{57,65,72,69}},   // F
 {33,45,{45,52,61,67},{57,64,73,67}},   // A7
 {33,45,{45,52,62,64},{57,64,74,69}},   // Asus
 {31,43,{43,50,59,64},{55,62,71,64}},   // G6
 {26,38,{50,57,62,64},{62,69,74,76}},   // D open
 {28,40,{47,52,55,62},{59,64,67,74}},   // Em7
 {29,41,{48,53,60,67},{60,65,72,67}},   // Fsus2
 {26,38,{50,57,66,64},{62,69,74,76}},   // D major, only in the coda
};
constexpr Harmony harmony[]={
 D5,Bb,Gm,As,  D5,D5,Bb,C, D,Bb,Gm,As,             //  0  Brekka
 D,F,Bb,Gm, D,C,G,As,                             // 12  Ástún
 D,D5,C,Bb, D5,C,Gm,A,                            // 20  Samkomuhúsið
 D,Bb,Gm,C, D5,Bb,F,C,                            // 28  Hraun
 D,C,Bb,Gm, Bb,C,As,                              // 36  Villingadalur
 D,F,C,G, Bb,C,A,                                 // 43  Háls
 D5,D,Bb,Bb, F9,F,C,As,                           // 50  Álfadalur
 Gm,D,Bb,C, D5,Bb,As,                             // 58  Sæból 3
 D,E,Bb,C, Gm,Bb,C,                               // 65  Sæból 1
 F,C,Gm,D, Bb,C,D,As,A,                           // 72  Sæból
 D,C,Bb,G, D,E,As,                                // 81  Superstock
 D5,D,Bb,F,C, Gm,Bb,As,                           // 88  Redline
 D,C,F,Bb, G,Bb,D,C, Bb,C,As,A,                   // 96  Road 624
 D5,D5,Ds,Ds                                      //108  Sea
};
static_assert(sizeof(harmony)/sizeof(*harmony)==112);
bool within(int b,int first,int last){return b>=first && b<=last;}
bool oneOf(int n,std::initializer_list<int> s){return std::find(s.begin(),s.end(),n)!=s.end();}
void roll(double t,int m,double v){
 for(int j=0;j<4;j++) {
   int n=m+int(array<int,4>{12,7,3,0}[j]);
   tom(t+j*.125,hz(n),v*(.69+.09*j),.49-.30*j);
 }
}
void atmosphere(){
 for(int b=0;b<112;b++){
   auto c=note[harmony[b]];
   double t=b*2;
   const bool quiet=b<6||within(b,50,64)||b>=108;
   const bool race=within(b,20,35)||within(b,81,95);
   const double g=b<4?1.12:b<6?.66:b<12?.88:race?.64:quiet?.96:b>=96?1.18:1.;
   double hold=(b==49||b==87||b==95)?1.38:b==88?.75:b==111?.8:1.9;
   if(b>=108)continue;
   for(int j=0;j<4;++j) {
    const int m=c.pad[j];
    double pan[]={-.14,.17,-.25,.16};
    bow(t-.086+j*.016,hold,m,g*(j<2?1:.69),j==2 && (quiet||b>=96)?3:0,pan[j]);
   }
   if(quiet || b>=96 || b>=36 && b<50) {
    constexpr int oct=12;
    bow(t,hold-.09,c.sub+oct,g*.97,2,-.11,-.011);
   }
   if((within(b,4,7)||within(b,50,64)||b<4) && b!=5)bass(t,hold-.02,c.sub,.53,false);
   if(b<4 || within(b,58,64)) {
     double vol=b<4?.88:.79;
     piano(t,2.15,c.sub+12,vol,-.21);
     piano(t+.032,2.08,c.pad[1],vol*.65,.24);
     piano(t+.52,1.64,c.pad[2],vol*.70,-.21);
     if(b%2==0)piano(t+1.14,1.04,c.pad[3]+12,vol*.52,.24,true);
   }
   // The right hand answers the racing voice in dotted groupings of
   // three. On the return the left hand takes over and climbs in register.
   if(within(b,7,19)||within(b,36,49)||within(b,54,57)||within(b,63,80)||within(b,96,106)) {
    int order[]={0,1,3,1,2,1};
    double beats[]={0,3,6,8,11,14};
    if(b%4==3){order[2]=2;order[4]=3;beats[4]=10;beats[5]=13;}
    for(int i=0;i<6;++i) {
     if((b==49||b==80||b==106)&&i>=3)continue;
     if((b>=54&&b<=57) && i%2==1)continue;
     double weight=(i==0||i==3)?.51:.36;
     piano(t+beats[i]*.125+.003*randf(),.24,c.arp[order[i]]-(b<12?12:0),weight+.037*randf(),(i%2?.39:-.4),true);
    }
   }
   if(within(b,8,19)||within(b,36,49)||within(b,65,79)||within(b,92,105)) {
    for(int i=0;i<8;++i){
     if((b==49||b==79||b==95)&&i>4)break;
     int m=c.pad[(i%4==3)?2:i%2];
     const double vel=(i%3==0?1.:.65)*(b>=96?.89:b<12?.43:.57);
     bow(t+i*.25+randf()*.004,.151+randf()*.016,m,vel,4,i%2?.17:-.21);
     if(i%2==0&&b>=96)bow(t+i*.25,.18,m+12,vel*.72,4,.22);
    }
   }
 }
}
// Eighth-note units. Overlapping attacks tie the phrases. The last
// note of each arc leaves the new section a full breath on the cut.
struct Line {double onset,duration;int pitch;double level=1,bend=0;};
void phrase(int bar,int style,double g,std::initializer_list<Line> notes){
 for(const Line &event:notes){
  double t=bar*2+.25*event.onset,d=event.duration*.25,m=event.pitch,v=event.level*g;
  if(style==0) piano(t,d,m,v,.08);
  if(style==1||style==2||style==3) {
    bow(t,d,m,.89*v,1,-.05,event.bend);
    if(style==2||style==3)bow(t+.024,d,m-12,.91*v,2,.09,event.bend*.67);
    if(style==3)bow(t-.018,d,m+12,.58*v,0,.03,event.bend*.55);
    if(d>.68&&style>1)piano(t+.009,.46,m,.52*v,.17,true);
  }
  if(style==4){bow(t,d,m,v,2,.06,event.bend);bow(t+.034,d,m-12,v*.72,0,-.14);}
  if(style==5){piano(t,d,m,.68*v,-.21);bow(t,d,m,v*.83,3,.13,event.bend);}
 }
}
void melodies(){
 // Signature rise D–E–F, a reaching fifth, then the delayed descending answer.
 phrase(0,0,1.06,{{0,4,62},{5,2,64,.59},{7,5,65,.8},{12,4,69,.86},{16,6,67,.94},{22,3,65,.63},{25,4,64,.76},{30,2,57,.56}});
 phrase(0,4,.68,{{7.9,7,62},{16,5,58},{22,3,57},{25,5,52}});
 phrase(4,4,.67,{{0,4,57,.91,-.025},{6,4,62,.84},{12,3,64,.8},{16,7,65,1.03,-.066},{24,3,67},{28,3,64,.82}});
 phrase(8,1,.71,{{0,6,57,.87,-.021},{6,2,62},{8,5,65},{14,2,64,.78},{16,5,62},{22,2,58},{24,4,57},{28,2,64}});
 phrase(12,2,.92,{
  {0,3,62,1,-.078},{3,2,64,.89},{5,5,65},{11,3,69,1.05,-.035},{14,2,67,.83},
  {16,5.6,65},{22,2,62,.9},{24,5.6,67,1.01,-.044},{30,1.4,65,.72},
  {32,4,69},{36,2,67,.82},{38,2,65,.87},{40,4.6,64},{45,2.7,60},
  {48,5,59,.92},{53,2,62,.83},{56,3,57},{60,3,64,.94}});
 phrase(20,1,.72,{
  {0,2.7,62},{5,1,57,.81},{6,4,62,1,-.07},{12,2,69},
  {16,2.8,67},{20,1.8,64},{23,4,62,.96,-.06},{29,2,65},
  {32,4.7,69,.99,-.075},{38,2,67},{40,4,64},{46,2,62},{48,3,58},{53,2,62},{56,4,61}});
 phrase(28,4,.81,{
  {0,4,50},{6,2,57},{8,6,58},{16,3,55},{20,3,58},{24,5,60},
  {32,4,62,1,-.075},{38,2,64},{40,5.5,65},{46,2,62},{48,3,60},{54,2,57},{56,6,55}});
 phrase(36,2,.96,{
  {0,4.8,69,1,-.064},{5.5,2,65},{8,3.7,64},{13,3,67},
  {16,4.9,65},{21,2,62},{24,4.7,58},{29,2.8,62},
  {32,4,65},{36,2,67,.89},{38,4,69,1,-.028},{43,4,67},{48,3,64},{52,3.1,57}});
 phrase(43,3,.86,{
  {0,4,62,1,-.081},{4,1.7,64},{6,4.3,65},{11,3.7,69},
  {16,5.2,72,1,-.048},{22,2,67},{24,6.8,71},
  {32,5,70,1,-.042},{37,3,69},{40,4.5,67},{46,2,64},{48,4.3,61}});
 // Fragile middle. Quaver echoes of the opening phrase under a low bow.
 phrase(50,5,.96,{
  {2,5,57},{7.5,5,62,.79},{13,2.2,64,.68},{16,7.6,65,1,-.042},
  {24,3,69,.84},{29,3.8,65,.55},{34,6,60},{42,4,57,.86},{47,5,55,.86},{54,2,60,.63},{56,6,57}});
 phrase(58,0,1.09,{
  {0,6,62},{6,2,65},{8,7.5,69},{16,4,70,.79},{21,2,69,.62},{24,6,67},
  {32,5,64},{37,2,62,.76},{40,5,65},{46,2,62},{48,6,57}});
 phrase(60,1,.66,{{0,7,62,1,-.07},{9,5.7,60},{16,7,57,.97},{24,3,58},{29,2,62},{32,6,64}});
 phrase(65,2,.73,{
   {0,4,62},{5,2,64},{8,3.5,67},{12,3,71},{16,4,70},{21,3,65},
   {24,4.6,67},{30,2,64},{32,5,62},{38,2,58},{40,5,65},{48,5.5,67}});
 phrase(72,3,.84,{
   {0,7,69,1,-.056},{8,4,67},{13,2.5,64},{16,6.5,62},{22.8,1,65},{24,6,69},
   {32,5,70,1,-.06},{37,2.8,69},{40,4.4,67},{45,2.6,72},
   {48,6.3,74,1.02,-.056},{55,1.5,72},{57,3,69},{60,3,64},{64,4,61}});
 // Runway, shortened answers. The Redline downbeat arrives only after
 // the exhaust and second countdown have had their own space.
 phrase(81,2,.96,{
  {0,3.7,62,1,-.071},{5,1,64},{6,2,65},{8,4,67},{14,2,64},
  {16,4.3,65},{22,2,62},{24,3,59},{27,2,62},{30,2,67},
  {32,4,69,1,-.08},{38,2,65},{40,4.2,67},{46,2,64},{48,5,57}});
 phrase(89,3,.92,{
   {0,3,62,1,-.087},{3,2,64},{5,5,65},{11,4.6,69,1.09,-.048},
   {16,6.3,72,1.1,-.067},{22,1.8,69},{24,6.1,67},{30,2,64},
   {32,3,62},{35,2,65},{37,2.8,67},{40,4.3,70},{45,2.6,69},{48,4,64}});
 phrase(96,3,.87,{
   {0,6.6,69,1,-.041},{7,1,65},{8,5.6,67},{14,2,72},
   {16,5.4,69},{22,2,67},{24,6.8,65},{32,6.3,71,.97,-.061},{40,5.2,70},
   {45,3.1,65},{48,4,69},{52,1.7,72},{54,6.6,74,1.07,-.063},{61,2.9,72},
   {64,5.4,70},{70,2,69},{72,4.3,67},{76,4.7,64},{86,2,64},{88,5,61}});
 // The title is a Picardy third then an open fifth above the same D.
 phrase(108,0,1.0,{{0,5,62,1},{5,3,64,.68},{8,5,69,.92},{14,2,64,.54},{16,6,66,.79},{22,5,62,.7}});
 piano(216,3.7,38,.8,-.14); piano(216.022,3.5,57,.68,.25);
 piano(220,2.4,50,.55,-.2);piano(220.028,2.3,57,.48,.2);
 for(int m:{38,50,57,64}) bow(216,3.86,m,.73,0,.06,-.012);
 for(int m:{50,57,62,66}) bow(219.93,2.27,m,.59,3,-.09);
}
void rhythm() {
 // Humanized breaks: late ghosts and backbeats, swung sixteenths,
 // slightly different lengths and tone on every cymbal.
 const vector<int> kicks[]={{0,6,9,14},{0,3,7,10,14},{0,6,8,11},{0,2,7,10,15},
   {0,3,6,10,13},{0,7,8,10,14},{0,5,6,10,15},{0,3,6,8,11,14}};
 const vector<int> riffs[]={{0,3,6,8,11,14},{0,3,6,10,13},{0,4,6,8,11,14},{0,3,7,10,12,14}};
 const vector<int> turn={0,4,8,14};
 for(int b=0;b<108;b++){
  auto c=note[harmony[b]];
  double t=b*2;
  if(b<6 || b==88 || b==106)continue;
  if(within(b,50,64)){
   if(b<58){
    if(b%2==0)kick(t,.62,47);
    if(b!=50&&b!=57)tom(t+.84,98,.52,-.14);
    if(b>51&&b<57)snare(t+1.01,.46);
    if(b>=54){cymbal(t+.38,.46,.44,1);tom(t+1.74,147,.37,.4);}
   }else if(b>=61){
    tom(t,73.4,.72,-.28);
    tom(t+.76,110,.49,.37);
    if(b==64) roll(t+1.27,38,.86);
    else if(b>=62)snare(t+1,.46);
   }
   continue;
  }
  bool heavy=within(b,20,35)||within(b,81,95),big=b>=81;
  bool half=(b<12||within(b,28,31)||within(b,72,75)||b>=96);
  bool fill=oneOf(b,{11,19,27,31,35,42,49,71,79,80,87,95,103,107});
  double cut=b==87||b==49||b==95?1.42:b==80?1.17:b==107?1.48:2.;
  double g=b<8?.61:b<12?.74:b<16?.85:within(b,65,67)?.79:big?1.04:.94;
  int p=(b+int(b/4))%8;
  const auto& pattern=half?turn:kicks[p];
  for(int i:pattern) {
    if(i*.125>=cut || fill&&i>=12 || half&&i==4 || half&&i==8) continue;
    if(!i&&oneOf(b,{12,20,28,36,43,65,72,81,89,96}))continue;
    kick(t+i*.125+(i%2?.005:0),g*(i%4?.84:1.01));
  }
  if(half && b>=8) {
   kick(t+.733,.71*g);
   if(b%2==0)kick(t+1.363,.72*g);
  }
  if(half) {
   if(b>6)snare(t+1.008,.96*g);
   if(b>=8&&b%2==1)snare(t+.872,.29*g,true);
  } else {
   snare(t+.505,g);
   if(cut>1.5)snare(t+1.508,g*(b%3?.97:1.09));
   for(int i:{1,3,7,9,11,15})if(i*.125<cut && (i+3*b)%7<2)
    snare(t+i*.125+.011,(.3+.07*randf())*g,true);
  }
  if(b>=7)for(int i=0;i<16;++i){
   if(i*.125>=cut || fill&&i>=13)continue;
   if(i%2 && (half||randf()<(big?-.53:.05)))continue;
   if(i%4==0 && b<11)continue;
   double at=t+.125*i+(i%2?.010:.002)+.0035*randf();
   double v=(i%4==0?.71:i%2?.39:.82)+randf()*.073;
   int open=(i==14||i==6&&b%2==1||i==10&&big);
   cymbal(at,v*g,i%2?-.46:.38,open);
   if(big && i%4==2 && !half)cymbal(at+.022,.27,-.58,2);
  }
  if(fill){
    if(b==87||b==49||b==95||b==80)roll(t+.9,38,.94);
    else if(b==71||b==11||b==35){
      for(int j=0;j<6;j++)snare(t+1.5+j/12.,g*(.43+.10*j),j<4);
    }else roll(t+1.5,38,g);
  }
  if(heavy || within(b,16,19)||within(b,43,49)||within(b,68,71)){
    const auto &riff=riffs[(b+int(b/3))%4];
    for(int j=0;j<int(riff.size());++j) {
     int i=riff[j];
     double offset=.125*i, next=j+1<int(riff.size())?.125*riff[j+1]:2.;
     if(offset>=cut)break;
     double d=std::min(next,cut)-offset;
     bool open=!j || (j==3&&b%2==1);
     int n=j==int(riff.size())-1 && b%3==0?12:0;
     bass(t+offset,d-.019,c.sub+n,g*(open?1.:.84),true,n?-.21:0.);
     if(heavy || j==0||j==3) {
       bool muted=!open || b==29||b==32||b==86;
       chord(t+offset,d-.024,c.guitar,g*(heavy?1.:.61),muted,muted&&i%2==1);
     }
    }
    if(heavy && b%2==0)chord(t+.003,std::min(1.55,cut)-.01,c.guitar+12,.45,false,true);
  } else {
    double length=b<8?.79:half?.945:.72;
    bass(t,length,c.sub,g, b>=12);
    if(b>=8 && cut>1.34)bass(t+(half?1.:.75),half?.66:.463,c.sub,g*.83,true);
    if(!half)bass(t+1.25,.47,c.sub+((b%4==3)?12:0),g*.94,true);
    if(!fill&&b>10)bass(t+1.753,.19,c.sub+12,g*.67,true,-.13);
    if(within(b,36,42)||within(b,76,79)||within(b,96,105))chord(t,1.76,c.guitar,b>=96?.94:.75);
  }
 }
 for(int i=0;i<8;++i) {
   double t=8+.5*i;
   if(i==0||i==2||i==4)tom(t,73.4,.38,-.05);
   if(i==6){kick(t,.76);cymbal(t,.46,-.45,2);}
 }
 for(int b:{0,4,12,20,28,36,43,50,58,65,72,81,88,89,96,108}){
   double g=b==0?.49:b==4?.41:b==58?.47:b==88?.61:b==108?.54:b==50?.75:1.04;
   hit(b*2,g,note[harmony[b]].sub);
   sweep(b*2,1.63,g*.57,true);
   if(b && b!=89)sweep(b*2,b==81?3.96:b==50?1.24:2.18,.84*g);
 }
 for(int b:{8,16,24,32,40,47,54,68,76,84,92,100,104}) {
   cymbal(b*2,.83,b%3?.52:-.52,3);tom(b*2,73.4,.8,-.21);
 }
 // Mechanized quarters. Re-pitching the struck metal around each new root
 // binds the pickup to the half-time body of the second movement.
 for(int b:{20,21,22,23,28,29,30,31,50,51,52,53,54,55,56,57,81,82,83,84,89,90,91,92}){
   auto c=note[harmony[b]];
   for(int i:{0,3,6,10,14}){
    if(b>=50&&b<58&&i==10)continue;
    int tone=(i==3?1:i==6?2:i==14?3:0);
    piano(b*2+i*.125+.003*randf(),.079,c.arp[tone]-12,(i==0?.7:.53),i%4?.36:-.49,true);
   }
 }
 sweep(11,1.09,.39);sweep(178,.51,.58);
 kick(212,.84);bass(212,.32,33,.86);tom(212.03,110,.67,.22);
 tom(213.48,110,.8,-.49);tom(213.735,98,.75,.37);
 roll(215.38,38,.89);
 // Left / right shaker trail behind the heavier motor rhythm.
 for(int b=0;b<108;++b){
   if(!(within(b,12,19)||within(b,32,48)||within(b,65,70)||within(b,76,79)||within(b,81,86)||within(b,89,94))) continue;
   for(int i=1;i<16;i+=2) {
     double t=2*b+i*.125+.006*randf();
     Biquad wire(5600+500*randf(),.77,2);
     double a=(i%4==3?.055:.030)*(b>=81?1.16:.88);
     sound(metal,t-.025,.078,a,i%4==3?-.64:.52,.027,.042,[&](double s,int){
       return wire(randf())*(.55+.38*sn(65*s)+.26*sn(148*s));
     });
   }
 }
 // The roofline cuts and the two launches get short reversed steel pickups.
 for(double end:{24.,40.,56.,72.,86.,100.,130.,144.,162.,178.,192.,216.}) {
  int root=note[harmony[int(end/2)]].guitar;
  for(int s:{-1,1}){
   double f=hz(root+24+s*.058);
   sound(keys,end-.66,.67,.03,.73*s,.09,.026,[&](double t,int){
    double r=.67-t,p=r*f;return exp(-r*5.1)*(sn(p)+.36*sn(2.28*p)+.15*sn(4.19*p));
   });
  }
 }
}

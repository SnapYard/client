// Offline light baker for the Lost Heart sets. Only the quantised result ships.
// Deterministic per-sample random streams, including on a different worker count.
#include <array>
#include <vector>
#include <cstdio>
#include <cstdint>
#include <cstring>
#include <string>
#include <fstream>
#include <thread>
#include <atomic>
#include <algorithm>
#include <cmath>
#include <chrono>
using namespace std;
struct V{
 float x,y,z;
 float operator[](int i)const{return i==0?x:i==1?y:z;}
 V operator+(V a)const{return {x+a.x,y+a.y,z+a.z};}
 V operator-(V a)const{return {x-a.x,y-a.y,z-a.z};}
 V operator*(V a)const{return {x*a.x,y*a.y,z*a.z};}
 V operator*(float a)const{return {x*a,y*a,z*a};}
 V operator/(float a)const{return *this*(1.f/a);}
 float dot(V a)const{return x*a.x+y*a.y+z*a.z;}
 V cross(V a)const{return {y*a.z-z*a.y,z*a.x-x*a.z,x*a.y-y*a.x};}
 float sq()const{return dot(*this);}
 V unit()const{return *this/sqrtf(max(sq(),1e-20f));}
 V lo(V a)const{return {min(x,a.x),min(y,a.y),min(z,a.z)};}
 V hi(V a)const{return {max(x,a.x),max(y,a.y),max(z,a.z)};}
};
struct Source{V pos,n;float colour,surface,mask,reserved;};
struct Face{uint32_t i,j,k;};
struct Lamp{V pos;float r;V colour;};
struct Plane{float x,y,z,w,d,nx,ny;};
struct Triangle {
 V a,e,f;
 bool hit(V o,V r,float& dist)const{
  const V p=r.cross(f);
  const float d=e.dot(p);
  if(fabsf(d)<.00000008f)return false;
  const V s=o-a;
  const float mul=1.f/d;
  const float u=s.dot(p)*mul;
  if(u<0||u>1)return false;
  const V q=s.cross(e);
  const float v=r.dot(q)*mul;
  if(v<0||u+v>1)return false;
  float k=f.dot(q)*mul;
  if(k<.0005f||k>=dist)return false;
  dist=k;return true;
 }
};
struct Box{
 V a{1e10f,1e10f,1e10f},b{-1e10f,-1e10f,-1e10f};
 void add(V p){a=a.lo(p);b=b.hi(p);}
 void add(const Box&o){a=a.lo(o.a);b=b.hi(o.b);}
 float area()const{V r=b-a;return r.x*r.y+r.y*r.z+r.z*r.x;}
 bool test(V o,V inv,float d)const{
   const V n=(a-o)*inv,f=(b-o)*inv,low=n.lo(f),high=n.hi(f);
   return max(max(0.f,low.x),max(low.y,low.z))<=min(min(d,high.x),min(high.y,high.z));
 }
};
struct Node{Box box;int first=0,count=0,l=0,r=0,axis=0;};
struct Raw{Box box;V center;int id;};
vector<Triangle> tris;
vector<Node> nodes;
vector<Raw> dataSet;
int build(int first,int end){
 Node n;
 int id=int(nodes.size());
 nodes.push_back(n);
 Box range;
 for(int i=first;i<end;i++){n.box.add(dataSet[i].box);range.add(dataSet[i].center);}
 const int count=end-first;
 if(count<=6){n.first=first;n.count=count;nodes[id]=n;return id;}
 // Sixteen-bin surface area split keeps the exceptionally large floor
 // triangles from swamping the cost of tracing through small statues.
 constexpr int bins=16;
 float best=1e25f;
 int bestAxis=0,mid=(end+first)/2;
 float cut=0;
 for(int axis=0;axis<3;axis++){
   const float w=range.b[axis]-range.a[axis];
   if(w<1e-5f)continue;
   array<Box,bins> boxes;
   int totals[bins]={};
   for(int i=first;i<end;i++){
    const auto &r=dataSet[i];
    const int k=clamp(int((r.center[axis]-range.a[axis])*(bins/w)),0,bins-1);
    boxes[k].add(r.box);totals[k]++;
   }
   Box left,right;
   int l=0,r=0;
   float cost[bins]={};
   for(int i=0;i<bins-1;i++){
    left.add(boxes[i]);l+=totals[i];
    right.add(boxes[bins-1-i]);r+=totals[bins-1-i];
    cost[i]+=left.area()*l;
    cost[bins-2-i]+=right.area()*r;
   }
   for(int i=0;i<bins-1;i++)if(cost[i]<best){
    best=cost[i];bestAxis=axis;cut=range.a[axis]+w*(float(i+1)/bins);
   }
 }
 if(best<1e24f){
   auto m=partition(dataSet.begin()+first,dataSet.begin()+end,[&](const Raw&x){return x.center[bestAxis]<cut;});
   if(m!=dataSet.begin()+first&&m!=dataSet.begin()+end)mid=int(m-dataSet.begin());
 }
 n.axis=bestAxis;n.l=build(first,mid);n.r=build(mid,end);nodes[id]=n;return id;
}
float cast(V o,V r,float dist,bool any){
 int stack[128],size=1;stack[0]=0;
 const V inv{1.f/(r.x+1e-15f),1.f/(r.y+1e-15f),1.f/(r.z+1e-15f)};
 while(size){
   const Node&n=nodes[stack[--size]];
   if(!n.box.test(o,inv,dist))continue;
   if(n.count){
    for(int i=0;i<n.count;i++)if(tris[n.first+i].hit(o,r,dist)&&any)return dist;
   }else if(r[n.axis]>0){stack[size++]=n.r;stack[size++]=n.l;}
   else{stack[size++]=n.l;stack[size++]=n.r;}
 }
 return dist;
}
struct Stream{
 uint32_t s;
 float next(){
   s^=s<<13;s^=s>>17;s^=s<<5;
   return (s>>8)*(1.f/16777216);
 }
 V ball(){
   V v;
   do{v={2*next()-1,2*next()-1,2*next()-1};}while(v.sq()>1);
   return v;
 }
};
V sun,sky,bounce,key,baseLight;
vector<Lamp> lamps;
vector<Plane> planes;
vector<Source> P;
int samples;
using Pixel=array<uint8_t,4>;
uint8_t pack(float a){return uint8_t(clamp(int(124*sqrtf(max(0.f,a))+.5f),0,255));}
Pixel shade(V o,V n,int layer,int mask,uint32_t i,bool plane){
 if(layer==3)return {180,180,180,255};
 Stream dice{(i+2298917u)*198491317u};
 o=o+n*(plane?.055f:.012f);
 n=n.unit();
 const V u=n.cross({.79f,-.15f,.47f}).unit(),v=n.cross(u);
 const bool loose=mask==1;
 float ao=0,ambient=0,skyvis=0;
 const int num=loose?0:plane?max(4,samples/2):samples;
 const float a0=6.2831853f*dice.next();
 for(int j=0;j<num;j++){
   const float y=(j+.5f)/num;
   const float a=a0+2.3999632f*j;
   const V ray=n*sqrtf(1-y)+(u*cosf(a)+v*sinf(a))*sqrtf(y);
   float d=cast(o,ray,18.f,false);
   float s=min(1.f,d/(.45f+d)*1.08f);
   ao+=s;
   ambient+=min(1.f,d*.14f);
   skyvis+=max(0.f,ray.y)*min(d*.07f,1.f);
 }
 if(num){ao/=num;ambient/=num;skyvis/=num;}
 else{ao=1;ambient=.53f;skyvis=.45f;}
 const float up=.5f+.5f*n.y,edge=max(0.f,.3f+ao*.7f);
 V irradiance=baseLight*(.23f+.77f*ao);
 irradiance=irradiance+sky*((.1f+up*.24f)*ao+.36f*skyvis+.19f*ambient);
 irradiance=irradiance+bounce*((.1f+.18f*(1-up))*ao+.115f*ambient);
 float direct=0;
 const float sunPower=max(n.dot(sun),layer==4?.23f:0.f);
 if(sunPower>0&&key.sq()>.01f){
   const int count=loose?0:max(4,samples/4);
   for(int j=0;j<count;j++){
     V ray=(sun+dice.ball()*.036f).unit();
     if(cast(o,ray,90,true)>89.99f)direct++;
   }
   direct=loose?.4f:direct/count;
   irradiance=irradiance+key*(sunPower*direct*edge);
 }
 for(const auto &lamp:lamps){
   V L=lamp.pos-o;
   const float d2=L.sq();
   if(d2>=lamp.r*lamp.r)continue;
   const float d=sqrtf(max(.0001f,d2));
   const float ndl=n.dot(L)/d;
   const float t=1-d2/(lamp.r*lamp.r);
   float visibility=1;
   if(!loose&&ndl>0){
    const int nlight=max(2,samples/6);visibility=0;
    for(int j=0;j<nlight;j++){
     V r=L+dice.ball()*min(.44f,.09f*lamp.r);
     if(cast(o,r.unit(),d-.23f,true)>=d-.232f)visibility+=1.f/nlight;
    }
   }
   const float power=t*t*((.14f+.18f*ao)+visibility*max(0.f,ndl)*.86f)/(1+d2*.29f);
   irradiance=irradiance+lamp.colour*(power*edge);
 }
 return {pack(irradiance.x),pack(irradiance.y),pack(irradiance.z),uint8_t(clamp(int((.18f+ao*.44f+direct*.38f)*255),0,255))};
}
int main(int argc,char**argv){
 if(argc!=4)return 1;
 string file=argv[1];
 samples=clamp(atoi(argv[2]),1,256);
 int workers=clamp(atoi(argv[3]),1,24);
 ifstream in(file+".geo",ios::binary);
 if(!in)return 2;
 auto t=chrono::steady_clock::now();
 uint32_t h[4];
 in.read((char*)h,sizeof h);
 auto read=[&](auto&v,size_t size){v.resize(size);in.read((char*)v.data(),sizeof(v[0])*size);};
 vector<Face> faces;
 for(auto p:{&sun,&sky,&bounce,&key,&baseLight})in.read((char*)p,sizeof(V));
 sun=sun.unit();
 read(lamps,h[2]);read(planes,h[3]);read(P,h[0]);read(faces,h[1]);
 if(!in)return 3;
 vector<Triangle> raw;
 for(auto f:faces){
   if(P[f.i].mask)continue;
   V a=P[f.i].pos,b=P[f.j].pos,c=P[f.k].pos;
   Box box;box.add(a);box.add(b);box.add(c);
   dataSet.push_back({box,(a+b+c)/3.f,int(raw.size())});
   raw.push_back({a,b-a,c-a});
 }
 build(0,int(dataSet.size()));
 tris.reserve(raw.size());
 for(auto&x:dataSet)tris.push_back(raw[x.id]);
 dataSet.clear();raw.clear();
 int total=int(P.size());
 for(auto q:planes)total+=int(q.nx)*int(q.ny);
 vector<Pixel> result(total);
 atomic<int> head{0};
 auto work=[&](){
  while(true){
    int left=head.fetch_add(256);
    if(left>=total)return;
    for(int k=left;k<min(total,left+256);k++){
     if(k<int(P.size())){
       Source s=P[k];
       if(int(s.surface)>>4)result[k]={0,0,0,0};
       else result[k]=shade(s.pos,s.n,int(s.surface),int(s.mask),k,false);
     }else{
       int a=k-int(P.size());
       for(auto q:planes){
        if(a>=int(q.nx)*int(q.ny)){a-=int(q.nx)*int(q.ny); continue;}
        V at{q.x+((a%int(q.nx))+.5f)*q.w/q.nx,q.y,q.z+((a/int(q.nx))+.5f)*q.d/q.ny};
        result[k]=shade(at,V{0,1,0},0,0,k,true);break;
       }
     }
    }
  }
 };
 vector<thread> threads;
 for(int i=0;i<workers;i++)threads.emplace_back(work);
 for(auto&th:threads)th.join();
 ofstream out(file+".light",ios::binary);
 out.write((char*)result.data(),4*result.size());
 fprintf(stderr,"%d probes in %.2fs\n",total,chrono::duration<double>(chrono::steady_clock::now()-t).count());
}

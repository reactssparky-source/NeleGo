// Offline maintainer tool. Build with g++ -O3 -std=c++17 compile.cpp -o compile.
// Standard input is extract.py's little-endian road stream. Standard output is NG02.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <vector>
#include <unordered_map>
#include <numeric>
#include <cassert>
using namespace std;
struct Vertex {int y,x,uses,head=-1;};
struct Edge {int target,next;uint8_t direction;};
struct Segment {int a,b; uint8_t speed;};
struct Way {int begin,end;uint8_t speed;};
vector<Vertex> v;
vector<Edge> adj;
vector<Segment> roads;
vector<int> nodes, ids;
void arc(int a,int b,int type){
 adj.push_back({b,v[a].head,(uint8_t)type});v[a].head=adj.size()-1;
}
void linkRoad(int a,int b,uint8_t speed){
 if(a==b)return;
 roads.push_back({a,b,speed});
 arc(a,b,speed&128?1:3);arc(b,a,speed&128?2:3);
}
// Keep all real road junctions, simplify bends by at most 2.2 metres.
void shape(int start,int end,uint8_t speed){
 auto a=v[nodes[start]], b=v[nodes[end]];
 double dx=(b.x-a.x)*.107,dy=(b.y-a.y)*.111;
 double best=2.2*2.2;int split=0;
 for(int i=start+1;i<end;i++){
   const auto &p=v[nodes[i]];
   double x=(p.x-a.x)*.107,y=(p.y-a.y)*.111;
   double t=clamp((x*dx+y*dy)/max(.00001,dx*dx+dy*dy),0.,1.);
   double d=(x-t*dx)*(x-t*dx)+(y-t*dy)*(y-t*dy);
   if(d>best){best=d;split=i;}
 }
 if(split){shape(start,split,speed);shape(split,end,speed);}
 else linkRoad(nodes[start],nodes[end],speed);
}
vector<char> reach(int start,int mask){
 vector<char> seen(v.size()); vector<int> stack={start}; seen[start]=1;
 while(!stack.empty()){
   int id=stack.back(); stack.pop_back();
   for(int e=v[id].head;e!=-1;e=adj[e].next){
     const auto &t=adj[e];if((t.direction&mask)&&!seen[t.target]){
      stack.push_back(t.target);seen[t.target]=1;
     }
   }
 }
 return seen;
}
uint64_t shuffle(uint64_t x) {
 x=(x|(x<<16))&0x0000FFFF0000FFFFull;
 x=(x|(x<<8))&0x00ff00ff00ff00ffull;
 x=(x|(x<<4))&0x0f0f0f0f0f0f0f0full;
 x=(x|(x<<2))&0x3333333333333333ull;
 return (x|(x<<1))&0x5555555555555555ull;
}
void var(uint32_t x){while(x>=128){putchar((x&127)|128);x>>=7;}putchar(x);}
void delta(int a){var(a<0?(-a)*2-1:a*2);}
int main(){
 unordered_map<uint64_t,int> refs;refs.reserve(6000000);
 vector<Way> ways;
 uint32_t n;
 while(fread(&n,4,1,stdin)==1){
  int s=getchar(),one=getchar();int begin=nodes.size();
  for(unsigned i=0;i<n;i++){
    uint64_t id;int y,x;
    if(fread(&id,8,1,stdin)!=1||fread(&y,4,1,stdin)!=1||fread(&x,4,1,stdin)!=1)return 2;
    auto item=refs.emplace(id,v.size());
    if(item.second)v.push_back({(y+5)/10,(x+5)/10,0});
    int a=item.first->second;v[a].uses++;nodes.push_back(a);
  }
  ways.push_back({begin,(int)nodes.size()-1,(uint8_t)(s|one<<7)});
 }
 refs.clear();refs.rehash(0);
 for(auto way:ways){
   int start=way.begin;
   for(int i=start+1;i<=way.end;i++)if(i==way.end||v[nodes[i]].uses>1){
     shape(start,i,way.speed);start=i;
   }
 }
 // Use the connected public driving network. Do not bridge islands with imaginary roads.
 size_t count=0;vector<char> keep;
 for(int i=0;i<60&&count<roads.size()/2;i++){
   int start=roads[(size_t)(i+1)*7919%roads.size()].a;
   auto f=reach(start,1),r=reach(start,2);size_t c=0;
   for(size_t j=0;j<v.size();j++){f[j]&=r[j];c+=f[j];}
   if(c>count){count=c;keep.swap(f);}
 }
 vector<pair<uint64_t,int>> order;
 for(size_t j=0;j<v.size();j++)if(keep[j]){
  auto p=v[j];order.emplace_back(shuffle(p.y-10000000)|(shuffle(p.x-70000000)<<1),j);
 }
 sort(order.begin(),order.end());ids.assign(v.size(),-1);
 for(size_t i=0;i<order.size();i++)ids[order[i].second]=i;
 vector<Segment> kept;
 for(auto s:roads)if(keep[s.a]&&keep[s.b])kept.push_back({ids[s.a],ids[s.b],s.speed});
 sort(kept.begin(),kept.end(),[](auto a,auto b){return a.a!=b.a?a.a<b.a:a.b<b.b;});
 fprintf(stderr,"Retained %zu vertices and %zu of %zu segments\n",order.size(),kept.size(),roads.size());
 fwrite("NG02",1,4,stdout); var(order.size());var(kept.size());
 int x=0,y=0;size_t pos=0;
 for(size_t i=0;i<order.size();i++){
   auto p=v[order[i].second];delta(p.y-y);delta(p.x-x);y=p.y;x=p.x;
   size_t start=pos;
   while(pos<kept.size()&&kept[pos].a==(int)i)pos++;
   var(pos-start);
   for(size_t j=start;j<pos;j++){delta(kept[j].b-(int)i);putchar(kept[j].speed);}
 }
}


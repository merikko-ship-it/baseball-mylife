// オーナーペナントの計算部分（参考用）
// 12球団・143試合のリーグ、1打席ずつの試合計算、成績・タイトル・新人王、オフの成長・引退・新人補充、
// 作戦（走塁/打撃/継投）と手動オーダー、入団予定キューを含む。DOM は使っていない（Node で動く）。
// 使い方の例: const S = PN.newLeague(0, []); PN.playDays(S, 143); PN.offseason(S);

var PN=(function(){
"use strict";
var TEAMS=[["東京タイタンズ",0],["神奈川ベイコメッツ",0],["愛知ワイバーンズ",0],["大阪チーターズ",0],["瀬戸内シャークス",0],["東京カモメーズ",0],["北海道ウォリアーズ",1],["東北クロウズ",1],["千葉セイラーズ",1],["埼玉パンサーズ",1],["大阪バイソンズ",1],["博多イエローズ",1]];
var LG=["セントラル","パシフィック"];
var FL=["ミート","パワー","走力","肩力","守備力","精神"],PL=["球速","コントロール","スタミナ","変化球","精神"];
var POS=["捕手","一塁手","二塁手","三塁手","遊撃手","左翼手","中堅手","右翼手"];
var SEI="佐藤 鈴木 高橋 田中 伊藤 渡辺 山本 中村 小林 加藤 吉田 山田 佐々木 山口 松本 井上 木村 林 斎藤 清水 山崎 森 池田 橋本 阿部 石川 山下 中島 石井 小川 前田 岡田 長谷川 藤田 後藤 近藤 村上 遠藤 青木 坂本 西村 福田 太田 三浦 藤井 岡本 松田 原田 中野 小野".split(" ");
var MEI="翔 蓮 湊 陽翔 大和 颯太 樹 陸 健太 悠真 拓海 大輝 翼 海斗 隼人 涼 優斗 亮 健 誠 直樹 大地 翔太 和也 達也 雄大 慎吾 将 剛 智也 光 航 匠 晴 奏 碧 律 蒼 朝陽 凌".split(" ");
var TAL_M=[0.8,0.91,1,1.1,1.22,1.36],TAL_P=[25,30,25,13,5,2];
var DAYS=143;
function R(){return Math.random()}
function ri(a,b){return a+Math.floor(R()*(b-a+1))}
function pick(a){return a[Math.floor(R()*a.length)]}
function cl(v,a,b){return v<a?a:v>b?b:v}
function gs(){var u=R()||1e-9;return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*R())}
function wd(w){var s=0,i;for(i=0;i<w.length;i++)s+=w[i];var u=R()*s;for(i=0;i<w.length;i++){u-=w[i];if(u<0)return i}return w.length-1}
function mean(a){var s=0;for(var i=0;i<a.length;i++)s+=a[i];return s/a.length}
function ovr(p){return Math.round(mean(p.v))}
function blank(r){return r==="p"?{g:0,gs:0,w:0,l:0,sv:0,out:0,er:0,h:0,bb:0,so:0,hr:0}:{g:0,pa:0,ab:0,h:0,d:0,t:0,hr:0,rbi:0,bb:0,so:0,sb:0,r:0}}
function add(a,b){for(var k in b)a[k]=(a[k]||0)+b[k]}
function genPlayer(S,r,age,lvl){
 var n=r==="p"?5:6,v=[],i,good=ri(0,n-1);
 for(i=0;i<n;i++)v.push(Math.round(cl(lvl+gs()*7,20,95)));
 v[good]=Math.round(cl(v[good]+6,20,97));
 if(r==="p"&&v[2]<35)v[2]=35+ri(0,10);
 var p={id:S.nid++,n:pick(SEI)+" "+pick(MEI),r:r,pos:r==="p"?"投手":pick(POS),v:v,age:age,gt:wd([25,50,25]),tl:wd(TAL_P),gd:good,bd:(good+ri(1,n-1))%n,cr:0,s:blank(r),c:blank(r),yrs:0,tt:[]};
 S.pl[p.id]=p;return p;
}
function newLeague(my,pending){
 var S={v:2,year:1,my:my,nid:1,pl:{},teams:[],hist:[],hall:[],news:[],pending:[]};
 for(var t=0;t<12;t++){
  var T={name:TEAMS[t][0],lg:TEAMS[t][1],ro:[],rot:0,rec:{w:0,l:0,t:0,rs:0,ra:0},st:{run:1,bat:1,pen:1,use:1},man:null};
  var base=63+gs()*1.5;
  for(var i=0;i<13;i++)T.ro.push(genPlayer(S,"f",ri(19,35),base-(i>=9?5:0)).id);
  for(i=0;i<12;i++)T.ro.push(genPlayer(S,"p",ri(19,35),base-(i>=7?3:0)).id);
  S.teams.push(T);
 }
 newSeason(S);
 (pending||[]).forEach(function(c){registerInto(S,c,c.t!=null?c.t:my,c.y||1)});
 return S;
}
function schedule(){
 var lg=[[0,1,2,3,4,5],[6,7,8,9,10,11]],rr=[],days=[],k,i;
 function rounds(a){var t=a.slice(),out=[];for(var r=0;r<5;r++){var day=[];for(i=0;i<3;i++)day.push([t[i],t[5-i]]);out.push(day);t.splice(1,0,t.pop())}return out}
 var A=rounds(lg[0]),B=rounds(lg[1]);
 for(k=0;k<25;k++)for(var r=0;r<5;r++){var d=[];A[r].concat(B[r]).forEach(function(m){d.push(k%2?[m[1],m[0]]:m)});rr.push(d)}
 var inter=[];for(k=0;k<3;k++)for(var s=0;s<6;s++){var d2=[];for(i=0;i<6;i++){var a=lg[0][i],b=lg[1][(i+s)%6];d2.push(k%2?[b,a]:[a,b])}inter.push(d2)}
 days=rr.slice(0,60).concat(inter).concat(rr.slice(60));
 return days;
}
function newSeason(S){
 S.day=0;S.sched=schedule();S.done=false;S.js=null;S.ttl=null;
 S.teams.forEach(function(T){T.rec={w:0,l:0,t:0,rs:0,ra:0};T.rot=0});
 Object.keys(S.pl).forEach(function(id){var p=S.pl[id];p.s=blank(p.r);p.rk=p.c.g===0?1:0});
}
function roster(S,T){return T.ro.map(function(id){return S.pl[id]})}
function batR(p){return p.v[0]*0.46+p.v[1]*0.4+p.v[2]*0.08+p.v[5]*0.06}
function pq(p){return 0.35*p.v[0]+0.3*p.v[1]+0.35*p.v[3]}
function autoLU(f,use){
 var dw=[0,0.12,0.4][use==null?1:use];
 f=f.slice().sort(function(a,b){return (batR(b)+dw*b.v[4])-(batR(a)+dw*a.v[4])}).slice(0,9);
 var rest=f.slice();
 function take(fn){rest.sort(fn);return rest.shift()}
 var lead=take(function(a,b){return (b.v[0]+b.v[2])-(a.v[0]+a.v[2])});
 var two=take(function(a,b){return (b.v[0]*1.2+b.v[5]*.3)-(a.v[0]*1.2+a.v[5]*.3)});
 var four=take(function(a,b){return b.v[1]-a.v[1]});
 var three=take(function(a,b){return batR(b)-batR(a)});
 var five=take(function(a,b){return batR(b)-batR(a)});
 rest.sort(function(a,b){return batR(b)-batR(a)});
 return [lead,two,three,four,five].concat(rest).filter(Boolean);
}
function lineup(S,T){
 var all=roster(S,T),st=T.st||{run:1,bat:1,pen:1,use:1},inT={};all.forEach(function(p){inT[p.id]=1});
 var fs=all.filter(function(p){return p.r==="f"}),auto=autoLU(fs,st.use),lu=auto,man=T.man;
 function valid(ids,r){var out=[],seen={};(ids||[]).forEach(function(id){var p=S.pl[id];if(p&&inT[id]&&p.r===r&&!seen[id]){seen[id]=1;out.push(p)}});return out}
 if(man&&man.lu){lu=valid(man.lu,"f");auto.concat(fs).forEach(function(p){if(lu.length<9&&lu.indexOf(p)<0)lu.push(p)});lu=lu.slice(0,9)}
 var p=all.filter(function(x){return x.r==="p"}).sort(function(a,b){return (pq(b)+0.25*b.v[2])-(pq(a)+0.25*a.v[2])});
 var sp=p.filter(function(x){return x.v[2]>=45}).slice(0,6);if(sp.length<6)sp=p.slice(0,6);
 if(man&&man.sp){var ms=valid(man.sp,"p");sp.concat(p).forEach(function(x){if(ms.length<6&&ms.indexOf(x)<0)ms.push(x)});sp=ms.slice(0,6)}
 var others=p.filter(function(x){return sp.indexOf(x)<0}).sort(function(a,b){return pq(b)-pq(a)});
 if(man&&man.cl){var c=S.pl[man.cl];if(c&&inT[c.id]&&c.r==="p"&&sp.indexOf(c)<0){others.splice(others.indexOf(c),1);others.unshift(c)}}
 var def=lu.length?mean(lu.map(function(x){return x.v[4]*0.7+x.v[3]*0.3})):50;
 var cat=lu.filter(function(x){return x.pos==="捕手"})[0],carm=cat?cat.v[3]:(lu.length?mean(lu.map(function(x){return x.v[3]})):60);
 return {lu:lu,sp:sp,cl:others[0],rp:others.slice(1),def:def,carm:carm,st:st};
}
function roles(S,T){var L=lineup(S,T),m={};L.lu.forEach(function(p,i){m[p.id]=(i+1)+"番"});L.sp.forEach(function(p){m[p.id]="先発"});if(L.cl)m[L.cl.id]="抑え";L.rp.forEach(function(p){m[p.id]="中継ぎ"});return m}
function side(S,ti,rec){
 var T=S.teams[ti],L=lineup(S,T),st=L.sp[T.rot%L.sp.length];if(rec)T.rot++;
 return {ti:ti,T:T,L:L,g:L.st,bi:0,cur:st,st:st,bf:0,ra:0,used:[st],rp:L.rp.slice(),clUsed:false,wc:null,lc:null,firstRel:null,ent:{}};
}
function pst(P,p,rec){if(!rec)return null;return p.s}
function game(S,hi,ai,rec){
 var H=side(S,hi,rec),A=side(S,ai,rec),sc=[0,0],sd=[A,H],inn=1;H.o0=rec?H.st.s.out:0;A.o0=rec?A.st.s.out:0;
 if(rec){H.st.s.gs++;A.st.s.gs++;H.st.s.g++;A.st.s.g++}
 function lineupG(X){if(rec)X.L.lu.forEach(function(p){p.s.g++})}
 lineupG(H);lineupG(A);
 function change(F,np){F.cur=np;F.bf=0;F.ra=0;F.used.push(np);if(rec)np.s.g++;if(!F.firstRel)F.firstRel=np;F.ent[np.id]=sc[F===H?1:0]-sc[F===H?0:1]}
 function half(b){
  var B=sd[b],F=sd[1-b],outs=0,bases=[null,null,null];
  var lead=function(){return sc[1-b]-sc[b]};
  if(inn>=9&&!F.clUsed&&F.L.cl&&lead()>=1&&lead()<=3&&F.cur!==F.L.cl){F.clUsed=true;change(F,F.L.cl)}
  while(outs<3){
   var c=F.cur;
   var pg=F.g.pen;
   if(c===F.st){var lim=(20+c.v[2]*0.15)*[1.25,1,0.8][pg];if(F.bf>=lim||F.ra>=[6,5,4][pg]||(F.ra>=[5,4,3][pg]&&inn>=4)){if(F.rp.length)change(F,F.rp.shift());}}
   else if(c!==F.L.cl&&F.bf>=[7,5,3][pg]&&outs===0&&!bases[0]&&!bases[1]&&!bases[2]){if(F.rp.length)change(F,F.rp.shift())}
   c=F.cur;
   var rm=[1.6,1,0.4][B.g.run];
   if(bases[0]&&!bases[1]){var sp=bases[0].v[2];if(sp>=56&&R()<cl((sp-58)/SBA,0,SBC)*rm){if(R()<cl(0.6+(sp-60)*0.008-(F.L.carm-60)*0.004,0.4,0.95)){bases[1]=bases[0];bases[0]=null;if(rec)bases[1].s.sb++}else{bases[0]=null;outs++;if(rec)c.s.out++;if(outs>=3)break}}}
   else if(bases[1]&&!bases[2]&&outs<2){var s2=bases[1].v[2];if(s2>=70&&R()<cl((s2-68)/SB3,0,0.25)*rm){if(R()<cl(0.55+(s2-70)*0.01-(F.L.carm-60)*0.004,0.35,0.92)){bases[2]=bases[1];bases[1]=null;if(rec)bases[2].s.sb++}else{bases[1]=null;outs++;if(rec)c.s.out++;if(outs>=3)break}}}
   var bt=B.L.lu[B.bi%B.L.lu.length];B.bi++;F.bf++;
   var bs=rec?bt.s:null,ps=rec?c.s:null;if(bs)bs.pa++;
   var q=pq(c)*(1-Math.max(0,F.bf-20-c.v[2]*0.15)*0.01),con=bt.v[0],pw=bt.v[1],spd=bt.v[2],men=bt.v[5];
   var bg=B.g.bat,pBB=cl(0.083-(c.v[1]-62)*0.0016+(men-62)*0.0005,0.025,0.16),pK=cl(0.19+(q-con)*0.0045,0.05,0.42)*[1.08,1,0.88][bg];
   var u=R(),runs=0,ev;
   if(u<pBB)ev="BB";else if(u<pBB+pK)ev="K";else{
    var pH=cl(0.305+(con-q)*0.0042-(F.L.def-62)*0.0018,0.17,0.47)*[0.97,1,1.035][bg];
    if(R()<pH){var hr=cl(0.10+(pw-62)*0.0058-(q-62)*0.0012,0.012,0.42)*[1.2,1,0.8][bg],t=R();ev=t<hr?"HR":t<hr+0.19?"2B":t<hr+0.19+cl(0.018+(spd-62)*0.0009,0.004,0.06)?"3B":"1B"}else ev="OUT";
   }
   var scored=[];
   if(ev==="BB"){if(bs)bs.bb++;if(ps)ps.bb++;if(bases[0]){if(bases[1]){if(bases[2])scored.push(bases[2]);bases[2]=bases[1]}bases[1]=bases[0]}bases[0]=bt}
   else if(ev==="K"){if(bs){bs.ab++;bs.so++}if(ps){ps.so++;ps.out++}outs++}
   else if(ev==="OUT"){if(bs)bs.ab++;
    if(bases[0]&&outs<2&&R()<0.11){outs+=2;if(ps)ps.out+=2;bases[0]=null;if(outs<3&&bases[2]){/*no score on dp*/}}
    else{outs++;if(ps)ps.out++;if(outs<3&&bases[2]&&R()<0.33){scored.push(bases[2]);bases[2]=null}if(outs<3&&bases[1]&&!bases[2]&&R()<0.25){bases[2]=bases[1];bases[1]=null}}}
   else{if(bs){bs.ab++;bs.h++}if(ps)ps.h++;
    if(ev==="HR"){if(bs)bs.hr++;if(ps)ps.hr++;bases.forEach(function(x){if(x)scored.push(x)});scored.push(bt);bases=[null,null,null]}
    else if(ev==="3B"){if(bs)bs.t++;bases.forEach(function(x){if(x)scored.push(x)});bases=[null,null,bt]}
    else if(ev==="2B"){if(bs)bs.d++;if(bases[2])scored.push(bases[2]);if(bases[1])scored.push(bases[1]);var r1=bases[0];bases=[null,bt,null];if(r1){if(R()<0.4+(r1.v[2]-62)*0.01)scored.push(r1);else bases[2]=r1}}
    else{if(bases[2])scored.push(bases[2]);var n3=null,n2=null;if(bases[1]){if(R()<0.6+(bases[1].v[2]-62)*0.01)scored.push(bases[1]);else n3=bases[1]}if(bases[0]){if(!n3&&R()<0.27+(bases[0].v[2]-62)*0.008)n3=bases[0];else n2=bases[0]}bases=[bt,n2,n3]}}
   if(scored.length){var before=sc[b]-sc[1-b];sc[b]+=scored.length;F.ra+=scored.length;
    if(rec){scored.forEach(function(x){x.s.r++});if(ev!=="OUT"||true)bs.rbi+=scored.length;ps.er+=scored.length}
    var after=sc[b]-sc[1-b];if(before<0&&after>=0){F.wc=null;B.lc=null}if(before<=0&&after>0){B.wc=B.cur;F.lc=F.cur}
    if(b===1&&inn>=9&&sc[1]>sc[0])return;}
  }
 }
 while(true){
  half(0);
  if(inn>=9&&sc[1]>sc[0])break;
  half(1);
  if(inn>=9&&sc[0]!==sc[1])break;
  if(inn>=12)break;
  inn++;
 }
 var res={hs:sc[1],as:sc[0],inn:inn};
 if(rec){
  var HT=H.T.rec,AT=A.T.rec;HT.rs+=sc[1];HT.ra+=sc[0];AT.rs+=sc[0];AT.ra+=sc[1];
  if(sc[0]===sc[1]){HT.t++;AT.t++}
  else{var W=sc[1]>sc[0]?H:A,Lz=W===H?A:H;W.T.rec.w++;Lz.T.rec.l++;
   var wp=W.wc||W.st;if(wp===W.st&&W.used.length>1&&outsOf(W)<15)wp=W.firstRel||W.st;
   wp.s.w++;(Lz.lc||Lz.st).s.l++;
   var fin=W.cur;if(fin!==wp&&fin===W.L.cl&&W.ent[fin.id]!==undefined&&W.ent[fin.id]>=1&&W.ent[fin.id]<=3)fin.s.sv++;}
 }
 return res;
 function outsOf(X){return X.st.s.out-X.o0}
}
function playDays(S,n){
 var log=[];
 for(var k=0;k<n&&S.day<DAYS;k++){
  S.sched[S.day].forEach(function(m){
   game(S,m[0],m[1],true);
  });
  S.day++;
 }
 if(S.day>=DAYS&&!S.done)finishSeason(S);
}
function standings(S,lg){
 var t=S.teams.map(function(T,i){return {i:i,T:T,r:T.rec,pct:(T.rec.w+T.rec.l)?T.rec.w/(T.rec.w+T.rec.l):0}}).filter(function(x){return x.T.lg===lg});
 t.sort(function(a,b){return b.pct-a.pct||(b.r.w-a.r.w)});
 var top=t[0];t.forEach(function(x){x.gb=((top.r.w-x.r.w)+(x.r.l-top.r.l))/2});
 return t;
}
function teamOf(S,id){for(var i=0;i<12;i++)if(S.teams[i].ro.indexOf(id)>=0)return i;return -1}
function avg(s){return s.ab?s.h/s.ab:0}
function era(s){return s.out?s.er*27/s.out:99}
function obp(s){return (s.ab+s.bb)?(s.h+s.bb)/(s.ab+s.bb):0}
function slg(s){return s.ab?(s.h+s.d+2*s.t+3*s.hr)/s.ab:0}
function ops(s){return obp(s)+slg(s)}
function f3(x){return x.toFixed(3).replace(/^0/,"")}
function leaders(S,lg){
 var ps=[];S.teams.forEach(function(T,i){if(T.lg===lg)T.ro.forEach(function(id){ps.push(S.pl[id])})});
 var f=ps.filter(function(p){return p.r==="f"}),pp=ps.filter(function(p){return p.r==="p"});
 var qa=Math.round(3.1*Math.max(1,S.day)),qi=Math.max(1,S.day)*3;
 function top(arr,fn,cmp,filt){return arr.filter(filt||function(){return true}).sort(function(a,b){return cmp?fn(a)-fn(b):fn(b)-fn(a)}).slice(0,5)}
 return [
  ["打率",top(f,function(p){return avg(p.s)},0,function(p){return p.s.pa>=qa}),function(p){return avg(p.s).toFixed(3).replace(/^0/,"")}],
  ["出塁率",top(f,function(p){return obp(p.s)},0,function(p){return p.s.pa>=qa}),function(p){return f3(obp(p.s))}],
  ["OPS",top(f,function(p){return ops(p.s)},0,function(p){return p.s.pa>=qa}),function(p){return f3(ops(p.s))}],
  ["本塁打",top(f,function(p){return p.s.hr}),function(p){return p.s.hr}],
  ["打点",top(f,function(p){return p.s.rbi}),function(p){return p.s.rbi}],
  ["安打",top(f,function(p){return p.s.h}),function(p){return p.s.h}],
  ["盗塁",top(f,function(p){return p.s.sb}),function(p){return p.s.sb}],
  ["防御率",top(pp,function(p){return era(p.s)},1,function(p){return p.s.out>=qi}),function(p){return era(p.s).toFixed(2)}],
  ["勝利",top(pp,function(p){return p.s.w}),function(p){return p.s.w}],
  ["奪三振",top(pp,function(p){return p.s.so}),function(p){return p.s.so}],
  ["セーブ",top(pp,function(p){return p.s.sv}),function(p){return p.s.sv}]
 ];
}
var TITLE={"打率":"首位打者","出塁率":"最高出塁率","本塁打":"本塁打王","打点":"打点王","安打":"最多安打","盗塁":"盗塁王","防御率":"最優秀防御率","勝利":"最多勝","奪三振":"最多奪三振","セーブ":"最多セーブ"};
function mvpScore(p){var s=p.s;return p.r==="f"?(s.h+s.bb)*1+s.hr*3+s.rbi*0.6+s.sb*0.5+s.d*0.6:s.w*11+s.sv*4+s.so*0.5+s.out/3*0.6-s.er*1.6}
function finishSeason(S){
 S.done=true;var champs=[],ttl=[],mvp=[],roy=[];
 for(var lg=0;lg<2;lg++){
  var st=standings(S,lg);champs.push(st[0].i);
  leaders(S,lg).forEach(function(c){var p=c[1][0];if(!p)return;if(c[0]==="セーブ"&&p.s.sv<1)return;var tn=TITLE[c[0]];if(!tn)return;ttl.push({k:tn,lg:lg,id:p.id,n:p.n,t:teamOf(S,p.id),val:c[2](p)});p.tt.push(S.year+"年目 "+tn)});
  var ps=[];S.teams.forEach(function(T,i){if(T.lg===lg)T.ro.forEach(function(id){ps.push(S.pl[id])})});
  ps.sort(function(a,b){return mvpScore(b)-mvpScore(a)});var m=ps[0];if(m){mvp.push({lg:lg,id:m.id,n:m.n,t:teamOf(S,m.id)});m.tt.push(S.year+"年目 MVP")}
  var rks=ps.filter(function(p){return p.rk&&(p.r==="f"?p.s.pa>=150:(p.s.out>=150||p.s.sv>=10))});var rk=rks[0];if(rk){roy.push({lg:lg,id:rk.id,n:rk.n,t:teamOf(S,rk.id)});rk.tt.push(S.year+"年目 新人王")}
 }
 var w=[0,0],g=0,log=[];
 while(w[0]<4&&w[1]<4&&g<9){var home=(g<2||g>=5)?0:1;var r=game(S,champs[home],champs[1-home],false);g++;if(r.hs===r.as){log.push("引き分け");continue}var winner=r.hs>r.as?home:1-home;w[winner]++;log.push((winner===home?r.hs+"-"+r.as:r.as+"-"+r.hs))}
 var jw=w[0]>=w[1]?0:1;
 S.js={w:champs[jw],l:champs[1-jw],ww:w[jw],ll:w[1-jw]};
 S.ttl={titles:ttl,mvp:mvp,roy:roy,champs:champs};
 var my=S.teams[S.my],myst=standings(S,my.lg),rank=0;myst.forEach(function(x,i){if(x.i===S.my)rank=i+1});
 S.hist.unshift({y:S.year,champs:champs.map(function(i){return S.teams[i].name}),js:S.teams[S.js.w].name,jsl:S.teams[S.js.l].name,jsr:S.js.ww+"勝"+S.js.ll+"敗",my:{rank:rank,w:my.rec.w,l:my.rec.l,t:my.rec.t},myt:ttl.filter(function(x){return x.t===S.my}).map(function(x){return x.k+" "+x.n}).concat(mvp.filter(function(x){return x.t===S.my}).map(function(x){return "MVP "+x.n})).concat(roy.filter(function(x){return x.t===S.my}).map(function(x){return "新人王 "+x.n}))});
 if(S.hist.length>60)S.hist.length=60;
 Object.keys(S.pl).forEach(function(id){var p=S.pl[id];if(p.s.g>0){add(p.c,p.s);p.yrs++;if(p.cr){p.lines=p.lines||[];p.lines.push(S.year+"年目 "+S.teams[teamOf(S,p.id)].name.replace(/ズ$|ス$/,"")+" "+line(p))}}});
}
function line(p){var s=p.s;if(p.r==="f")return "打率"+f3(avg(s))+" "+s.hr+"本 "+s.rbi+"点"+(s.sb>=10?" "+s.sb+"盗":"")+" OPS"+f3(ops(s));return s.w+"勝"+s.l+"敗"+(s.sv?s.sv+"S":"")+" 防"+(s.out?era(s).toFixed(2):"-.--")}
function cline(p){var s=p.c;if(p.r==="f")return s.g+"試合 "+s.h+"安打 "+s.hr+"本 "+s.rbi+"打点 "+s.sb+"盗塁 打率"+f3(avg(s))+" OPS"+f3(ops(s));return s.g+"試合 "+s.w+"勝"+s.l+"敗"+s.sv+"S "+s.so+"奪三振 防御率"+(s.out?era(s).toFixed(2):"-.--")}
function proCfg(){var Q={original:{grow:0,decline:1,ra:34,max:45},strong:{grow:0.7,decline:0.6,ra:37,max:45},legend:{grow:1.5,decline:0.2,ra:40,max:47},myth:{grow:2.5,decline:0,ra:45,max:50}},k="original";try{k=localStorage.getItem("yakyuPro")||k}catch(e){}return Q[k]||Q.original}
function grow(p,pc){
 var ea=p.age-[-2,0,2][p.gt],G=[[22,1.6],[26,0.9],[29,0.25],[32,-0.6],[35,-1.1],[99,-2]],base=0;
 for(var i=0;i<G.length;i++)if(ea<=G[i][0]){base=G[i][1];break}
 base*=base>0?TAL_M[p.tl]:(2-TAL_M[p.tl]);
 if(p.cr){base+=pc.grow;if(base<0)base*=pc.decline}
 for(i=0;i<p.v.length;i++){var d=base+(i===p.gd?0.4:i===p.bd?-0.2:0)+gs()*1.2;if(p.cr&&d<0&&pc.decline===0)d=0;p.v[i]=Math.round(cl(p.v[i]+d,1,100))}
}
function release(S,ti,id,why){var T=S.teams[ti],k=T.ro.indexOf(id);if(k>=0)T.ro.splice(k,1);var p=S.pl[id];if(p&&p.cr){S.hall.unshift({n:p.n,r:p.r,pos:p.pos,yrs:p.yrs,end:S.year,age:p.age,c:cline(p),tt:p.tt.slice(),lines:(p.lines||[]).slice(-30),why:why})}delete S.pl[id]}
function fill(S,ti,rookie){
 var T=S.teams[ti],ps=roster(S,T),f=ps.filter(function(p){return p.r==="f"}).length,pp=ps.length-f;
 while(f<13){T.ro.push(genPlayer(S,"f",rookie?ri(18,23):ri(22,30),rookie?57+gs()*4:60).id);f++}
 while(pp<12){T.ro.push(genPlayer(S,"p",rookie?ri(18,23):ri(22,30),rookie?57+gs()*4:60).id);pp++}
}
function trim(S,ti,cap){
 var T=S.teams[ti];
 while(T.ro.length>cap){var ps=roster(S,T).filter(function(p){return !p.cr});if(!ps.length)return false;
  var nf=roster(S,T).filter(function(p){return p.r==="f"}).length,np=T.ro.length-nf;
  var role=nf-13>np-12?"f":"p";var cand=ps.filter(function(p){return p.r===role});if(!cand.length)cand=ps;
  cand.sort(function(a,b){return ovr(a)-ovr(b)});release(S,ti,cand[0].id,"戦力外")}
 return true;
}
function offseason(S){
 var pc=proCfg(),news=[];
 S.teams.forEach(function(T,ti){
  roster(S,T).forEach(function(p){
   p.age++;grow(p,pc);
   var o=ovr(p),ret=false;
   if(p.cr){if(p.age>=pc.max)ret=true;else if(p.age>=pc.ra&&R()<0.12*(p.age-pc.ra+1)*(o>=80?0.3:1))ret=true}
   else{if(p.age>=33&&R()<0.13*(p.age-32)*(o>=75?0.5:1))ret=true;else if(o<50&&p.age>=27&&R()<0.4)ret=true}
   if(ret){if(p.cr)news.push("★"+p.n+"("+T.name+")が"+p.age+"歳で引退。通算 "+cline(p));release(S,ti,p.id,"引退")}
  });
  fill(S,ti,true);
 });
 S.year++;newSeason(S);
 news=news.concat(processQueue(S));
 S.news=news.concat(S.news).slice(0,40);
 return news;
}
function fromLife(L){
 if(!L||L.stage!=="done")return null;
 var age=L.draft?L.draft.age:L.reach==="college"?22:L.reach==="corp"?(L.corpFrom==="大学"?22:18)+(L.corpYears||2):18;
 var v=(L.draftVals||L.vals).slice();
 return {n:L.name,r:L.role==="pitcher"?"p":"f",pos:L.pos,v:v,age:age,gt:L.gtype,tl:L.talent,gd:L.good,bd:L.bad,from:L.draft?L.draft.from+(L.draft.ikusei?"(育成)":""):"アマ"};
}
function joinTeam(S,p,ti){
 var T=S.teams[ti];T.ro.push(p.id);
 if(!trim(S,ti,31)){T.ro.pop();return null}
 trim(S,ti,25);delete p.q;p.rk=p.c.g===0?1:0;
 return p;
}
function registerInto(S,c,ti,yr){
 ti=ti==null?S.my:ti;yr=yr||S.year;
 var p={id:S.nid++,n:c.n,r:c.r,pos:c.pos,v:c.v.slice(),age:c.age,gt:c.gt,tl:c.tl,gd:c.gd,bd:c.bd,cr:1,from:c.from,s:blank(c.r),c:blank(c.r),yrs:0,tt:[],lines:[],rk:1};
 S.pl[p.id]=p;
 if(yr>S.year){p.q={t:ti,y:yr};S.news.unshift("★"+p.n+"が"+yr+"年目に"+S.teams[ti].name+"へ入団予定");return p}
 if(!joinTeam(S,p,ti)){delete S.pl[p.id];return null}
 S.news.unshift("★"+p.n+"が"+S.teams[ti].name+"に入団（"+c.age+"歳・"+c.from+"）");
 return p;
}
function processQueue(S){
 var out=[];
 Object.keys(S.pl).forEach(function(k){var p=S.pl[k];if(p&&p.q&&p.q.y<=S.year){var ti=p.q.t;if(joinTeam(S,p,ti))out.push("★"+p.n+"が"+S.teams[ti].name+"に入団（"+p.age+"歳）");else out.push("★"+p.n+"は"+S.teams[ti].name+"の枠がいっぱいで入団できませんでした")}});
 return out;
}
function fresh(p){return p.c.g===0&&p.s.g===0}
function moveCreated(S,id,ti,yr){
 var p=S.pl[id];if(!p||!p.cr)return "選手が見つかりません";
 var cur=teamOf(S,id);yr=Math.max(yr||S.year,S.year);
 if(yr>S.year){
  if(!fresh(p))return "すでに出場した選手は入団年度を変えられません";
  if(cur>=0){S.teams[cur].ro.splice(S.teams[cur].ro.indexOf(id),1);fill(S,cur,false)}
  p.q={t:ti,y:yr};return p.n+"を"+yr+"年目に"+S.teams[ti].name+"へ入団する予定にしました";
 }
 if(cur===ti)return "";
 if(cur>=0){S.teams[cur].ro.splice(S.teams[cur].ro.indexOf(id),1)}
 if(!joinTeam(S,p,ti)){if(cur>=0)S.teams[cur].ro.push(id);else p.q={t:ti,y:yr};return S.teams[ti].name+"は★選手でいっぱいです"}
 if(cur>=0)fill(S,cur,false);
 return p.n+"が"+S.teams[ti].name+"に"+(cur>=0?"移籍":"入団")+"しました";
}
function removeQueued(S,id){var p=S.pl[id];if(p&&p.q)delete S.pl[id]}
function mig(S){
 if(!S)return S;
 S.teams.forEach(function(T){if(!T.st)T.st={run:1,bat:1,pen:1,use:1};if(T.man===undefined)T.man=null});
 Object.keys(S.pl).forEach(function(k){var p=S.pl[k];if(p.rk==null)p.rk=(p.c.g===0)?1:0});
 S.v=2;return S;
}
var SBA=110,SB3=200,SBC=0.45;
return {mig:mig,moveCreated:moveCreated,removeQueued:removeQueued,obp:obp,slg:slg,ops:ops,f3:f3,setSB:function(a,b,c){SBA=a;SB3=b;if(c)SBC=c},TEAMS:TEAMS,LG:LG,FL:FL,PL:PL,newLeague:newLeague,playDays:playDays,standings:standings,leaders:leaders,roster:roster,roles:roles,lineup:lineup,offseason:offseason,fromLife:fromLife,registerInto:registerInto,release:release,fill:fill,ovr:ovr,line:line,cline:cline,avg:avg,era:era,teamOf:teamOf,DAYS:DAYS,game:game};
})();

if (typeof module !== "undefined") module.exports = PN;

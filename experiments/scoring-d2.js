// Experimental Scoring 2.0, prototype B. No network calls.
// All output metrics are fictional. Fallback attributes are proxies, not verified career statistics.
const scoringV2=(()=>{
const clamp=(x,l=0,h=100)=>Math.max(l,Math.min(h,x)),avg=a=>a.reduce((s,v)=>s+v,0)/Math.max(1,a.length);
function fallback(a){let s=a.scores,dir=String(a.id).startsWith('d'),best=Math.max(...s),mean=avg(s),awarded=a.tags?.includes('oscar'),nominated=a.tags?.includes('nominee');return {source:'curated proxy',star:clamp(25+(s[0]-55)*1.75),commercial:clamp(25+(s[0]-55)*1.7),acclaim:clamp(20+(mean-55)*1.85+(awarded?8:nominated?4:0)),appeal:clamp(20+((dir?s[0]:s[4])-55)*1.85),consistency:clamp(20+(best-55)*1.75),award:awarded?94:nominated?82:clamp(20+(mean-55)*1.65),roles:s.map(v=>clamp(10+(v-55)*2.05)),genreFit:Object.fromEntries(['action','comedy','crime','drama','fantasy','horror','romance','scifi','thriller','western'].map(g=>[g,a.genres.includes(g)?100:25]))}}
function rating(a,i,g){let p=a.profileV2||fallback(a),role=p.roles[i===5?0:i],fit=p.genreFit[g]??25;return clamp(.68*role+.32*fit)}
function outcome(cast,g,chem=0){const p=cast.map(a=>a.profileV2||fallback(a)),roles=p.map((a,i)=>a.roles[i===5?0:i]),fits=p.map(a=>a.genreFit[g]??25),c=clamp(chem,0,4),w=(a,weights)=>a.reduce((n,x,i)=>n+x*weights[i],0),attr=(key,weights)=>w(p.map(x=>x[key]),weights),wm=[.35,.20,.10,.05,.05,.25],wc=[.20,.15,.10,.10,.10,.35],wa=[.25,.20,.15,.10,.15,.15],ww=wc,q=avg(roles),fit=avg(fits),scale=({action:1.18,scifi:1.22,fantasy:1.14,comedy:.85,romance:.68,drama:.65,crime:.82,thriller:.9,horror:.68,western:.55})[g]||1;
const stretch=n=>clamp(75+(n-75)*1.65+-2),market=clamp(.42*attr('star',wm)+.23*attr('commercial',wm)+.20*w(roles,wm)+.15*w(fits,wm)+c),crit=Math.round(stretch(.40*attr('acclaim',wc)+.32*w(roles,wc)+.18*w(fits,wc)+.10*attr('consistency',wc)+c*1.5)),aud=Math.round(stretch(.40*attr('appeal',wa)+.28*w(roles,wa)+.22*w(fits,wa)+.10*attr('star',wa)+c*1.5)),awardPower=stretch(.37*attr('acclaim',ww)+.28*attr('award',ww)+.25*w(roles,ww)+.10*w(fits,ww)+c),gross=Math.round(Math.max(1,1650*scale*Math.pow(market/100,4.7)*(.45+.55*aud/100))),budget=Math.round((8+100*Math.pow(attr('star',wm)/100,3)+35*Math.pow(attr('commercial',wm)/100,3))*scale),profit=Math.round(gross*.5-budget*1.65),wins=[71,79,86,93,98].filter(t=>awardPower>=t).length,perfect=gross>=1000&&crit===100&&aud===100&&wins===5,score=perfect?100:Math.min(99.4,clamp(.34*crit+.34*aud+.12*clamp(50+profit/4)+.20*stretch(.68*q+.32*fit+c)));
return {score,gross,budget,profit,critics:crit,audience:aud,wins,perfect,market,awardPower,genreFit:fit,roleQuality:q,directorQuality:roles[5]}}
// Derive a decade profile from the same person credits and up to five movie detail responses.
// TMDB votes are audience observations, not critic reviews or individual acting awards.
function eligibleChemCredit(f,isDir){if(!f.id||!f.title||!f.release_date||f.release_date>new Date().toISOString().slice(0,10))return false;let ids=f.genre_ids||f.genres?.map(g=>g.id)||[];if(ids.includes(99)||ids.includes(10770)||!ids.length)return false;let title=f.title.toLowerCase();if(/\b(documentary|archive footage|behind the scenes|making of|making-of|compilation|retrospective|tribute|reunion special|clip show|outtakes|bloopers|final cut: ladies and gentlemen)\b/i.test(title)||/^(the making of|the story behind|the making-of)/i.test(title))return false;if(isDir)return f.job==='Director';let role=(f.character||'').trim();if(!role||/\b(uncredited|archive|archival|stock footage|footage only|voice archive|reused footage|deleted scene|interviewee|himself|herself|themself|themselves|self|as himself|as herself)\b/i.test(role)||role.toLowerCase()===String(f.name||'').toLowerCase())return false;return true}
const genreIds={28:'action',35:'comedy',80:'crime',18:'drama',14:'fantasy',27:'horror',10749:'romance',878:'scifi',53:'thriller',37:'western'};
function liveProfile(a,credits,details=[]){
 const base=fallback(a),dir=String(a.id).startsWith('d'),list=dir?credits.crew||[]:credits.cast||[];
 const films=[...new Map(list.filter(f=>eligibleChemCredit(f,dir)&&(+f.release_date.slice(0,4)>=a.era)&&(+f.release_date.slice(0,4)<a.era+10)&&(!f.character||f.character.trim().toLowerCase()!==a.name.toLowerCase())).map(f=>[f.id,f])).values()];
 const rated=films.filter(f=>Number.isFinite(f.vote_average)&&f.vote_average>0&&f.vote_count>=20);if(!rated.length)return {...base,source:'curated fallback',confidence:{career:'low',revenue:'low'},evidence:{eligible:films.length,rated:0,revenue:0}};
 const weight=f=>Math.min(3,Math.max(1,Math.log10(1+f.vote_count)/2));
 const weighted=(fs,fn)=>fs.reduce((n,f)=>n+weight(f)*fn(f),0)/Math.max(1,fs.reduce((n,f)=>n+weight(f),0));
 const quality=f=>clamp(( (f.vote_average*f.vote_count+6.3*80)/(f.vote_count+80)-3)*100/5.5);
 const reach=f=>clamp(Math.log10(1+f.vote_count)*24);
 const prominence=f=>dir?1:Math.exp(-Math.max(0,Number.isFinite(f.order)?f.order:12)/9);
 const blend=(v,prior,n,k=4)=>clamp((v*n+prior*k)/(n+k));
 const reception=weighted(rated,quality),visibility=weighted(rated,reach),lead=weighted(rated,f=>prominence(f)*100);
 const audience=blend(.75*reception+.25*visibility,base.appeal,rated.length),star=blend(dir?.85*visibility+.15*reception:.68*visibility+.32*lead,base.star,rated.length);
 const eligibleIds=new Set(films.map(f=>f.id));const revenues=details.filter(f=>eligibleIds.has(f.id)&&Number.isFinite(f.revenue)&&f.revenue>0);
 const commercial=blend(revenues.length?avg(revenues.map(f=>clamp((Math.log10(f.revenue)-5)*25))):visibility,base.commercial,revenues.length||rated.length,revenues.length?3:7);
 const variance=weighted(rated,f=>(quality(f)-reception)**2),consistency=blend(clamp(reception+15-Math.sqrt(variance)),base.consistency,rated.length);
 const acclaim=blend(reception,base.acclaim,rated.length,6); // proxy, not critic data
 const award=blend(acclaim,Number.isFinite(a.awardDecadeRating)?a.awardDecadeRating:clamp(20+(avg(a.scores)-55)*1.65),rated.length,12); // undated award tags excluded
 const roleEvidence=dir?[.55*reception+.30*visibility+.15*consistency]:[
 weighted(rated,f=>.60*prominence(f)*100+.25*quality(f)+.15*reach(f)),
 weighted(rated,f=>.40*prominence(f)*100+.45*quality(f)+.15*reach(f)),
 base.roles[2], // villain identity cannot be inferred from billing
 weighted(rated,f=>.45*clamp(100-Math.abs((f.order??12)-5)*8)+.45*quality(f)+.10*reach(f)),
 base.roles[4] // scene stealing is not measured by credits
 ];
 const roles=roleEvidence.map((v,i)=>blend(v,base.roles[i],rated.length,6));
 const genreFit={};for(const g of Object.keys(base.genreFit)){let subset=rated.filter(f=>(f.genre_ids||f.genres?.map(x=>x.id)||[]).some(id=>genreIds[id]===g));let experience=1-Math.exp(-subset.length/3);let strength=subset.length?weighted(subset,quality):0;let specialization=subset.length/rated.length;let impact=subset.length?weighted(subset,f=>prominence(f)*100):0;let measured=clamp(15+experience*(25+.30*strength+.20*impact)+25*Math.sqrt(specialization));genreFit[g]=Math.round(blend(measured,base.genreFit[g],rated.length,3))}
 return {source:'TMDB-derived proxies',star,commercial,acclaim,appeal:audience,consistency,award,roles,genreFit,confidence:{career:rated.length>=10?'high':rated.length>=4?'medium':'low',revenue:revenues.length>=4?'high':revenues.length>=2?'medium':'low'},evidence:{eligible:films.length,rated:rated.length,revenue:revenues.length}};
}

return {fallback,rating,outcome,liveProfile}})();
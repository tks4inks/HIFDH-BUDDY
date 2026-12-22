// Rules shared by the app and the server: goals, points, streaks and merging of card progress.
export const GOALS=[15,20,25,30,45,60];
export const MAX_SECONDS=4*3600;
const DAY=864e5,num=d=>Date.parse(d+'T00:00:00Z')/DAY,str=n=>new Date(n*DAY).toISOString().slice(0,10);
export const addDays=(d,n)=>str(num(d)+n);
/* Points for one day. They stop growing after 30 minutes and 200 answer points, so a steady half hour
   is worth as much as a marathon. How a card is graded does not change them, so honest grading costs nothing. */
export const points=({seconds,cards,correct,met})=>Math.min(30,Math.floor(seconds/60))*10+Math.min(200,cards+3*correct)+(met?50:0);
/* A streak counts days on which the goal was met. Every 7 of them earn a rest day (2 at most),
   and a rest day covers a missed day by itself. The streak lives up to and including "until". */
export function streak(metDays){
  let n=0,best=0,rests=0,last=null;
  for(const d of [...new Set(metDays)].sort().map(num)){
    const gap=last==null?0:d-last-1;
    if(gap>rests){n=0;rests=0}else rests-=gap;
    n++;last=d;if(n%7==0)rests=Math.min(2,rests+1);best=Math.max(best,n);
  }
  return{n,best,rests,until:last==null?null:str(last+1+rests)};
}
/* A card is [box, due day, minute it was graded]. The later grading wins; old cards have no minute. */
export const GAP=[0,1,3,7,14,30];
const when=c=>c[2]||(num(c[1])-GAP[c[0]])*1440;
export const later=(a,b)=>!a?b:!b?a:when(b)>=when(a)?b:a;

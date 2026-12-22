// The daily path: which short steps make up today's goal, and which cards a Recall step serves.
export const STEPS={recite:'Recite the pages',recall:'Recall cards',understand:'Understand the story',test:'Test yourself',recall2:'More recall cards',test2:'One more test',more:'Keep going'};
/* Five minutes a step up to 30 minutes, then six longer steps. With three steps, story days and test days take turns. */
export function stepsFor(goal,b){
  const n=goal<=30?Math.max(1,Math.floor(goal/5)):6;
  const ks=n==3?['recite','recall',b%2?'understand':'test']:['recite','recall','understand','test','recall2','test2'].slice(0,n);
  return{ks,len:goal*60/n};
}
/* rank: 0 = due, 1 = never seen, 2 = known and not due yet. Due cards come first, then new ones with the kinds taking turns. */
export function mix(cards,rank){
  const by=[[],[],[]];for(const c of cards)by[rank(c)].push(c);
  const lanes=Object.values(by[1].reduce((o,c)=>((o[c.kind]??=[]).push(c),o),{})),fresh=[];
  for(let i=0;fresh.length<by[1].length;i++)for(const l of lanes)if(l[i])fresh.push(l[i]);
  return[...by[0],...fresh,...by[2]];
}

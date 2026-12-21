import {initialState,reduce,replayLedger} from '../../src/economy/state.js';

// Rehearsal starting at the doorstep. Earn every item via the real opening.
// Not imported by the online game.
export function firstBed(now=Date.now()-120000,robin=false){
  let s=initialState(now);
  const act=(type,params={})=>{
    const r=reduce(s,{type,...params,now:now+=1000});
    if(!r.ok)throw Error(type+' '+r.message);
    s=r.state;
  };
  const take=id=>act('GATHER',{id});
  act('SELECT',{id:robin?'paths1':'ember1',hero:'witch'});act('INTRO',{step:'hook1'});
  act('CLEAN',{id:'rubbish'});take('wood1');act('REPAIR',{target:'hearth'});
  act('CAST',{spell:'fire',target:'hearth'});act('REPAIR',{target:'cauldron'});
  act('CAST',{spell:'telekinesis',target:'log'});take('mushroom1');take('herb1');
  for(const item of ['herb','mushroom'])act('ADD',{item});
  act('BREW');now=s.brewing.readyAt;act('COLLECT',{orderId:s.brewing.orderId});act('HEAL');
  act('FREE_START',{id:'trial7'});act('EXPANSION_START');
  if(robin)return s;
  const orderId='job-story-agafya';
  act('FREE_ACCEPT',{orderId});
  for(const id of ['herb4','herb3','mushroom3','mushroom2'])take(id);
  act('FREE_BREW',{kind:'P'});now=s.brewing.readyAt;act('COLLECT',{orderId:s.brewing.orderId});
  act('FREE_SELL',{orderId,target:'gardener'});
  act('PLACE',{valid:true,position:{x:1185,y:4714}});act('PLANT');
  if(s.coins!==20||s.inventory.resin||!replayLedger(s)?.crop)throw Error('First garden changed');
  return s;
}

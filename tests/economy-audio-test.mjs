import assert from 'node:assert/strict';
import {test} from 'node:test';
import {audioSettings,audioCue,actionSound} from '../src/economy/estateAudio.js';
const base={stage:'free',coins:0,sapphires:0,inventory:{},free:{expansion:{scene:null}}};
test('audio settings default to separate, bounded values and preserve old music mute',()=>{
 assert.deepEqual(audioSettings({music:false}),{music:false,musicVolume:35,effects:true,effectsVolume:55});
 assert.deepEqual(audioSettings({musicVolume:200,effects:false,effectsVolume:-9}),{music:true,musicVolume:100,effects:false,effectsVolume:0});
});
test('location scores follow real region and resist boundary wobble',()=>{
 assert.equal(audioCue({stage:'select'}),null);
 assert.equal(audioCue(base,{x:900,y:5200}), 'cozy');
 assert.equal(audioCue(base,{x:2000,y:4400}), 'shop');
 assert.equal(audioCue(base,{x:1768,y:4848},'shop'), 'cozy');
 assert.equal(audioCue(base,{x:1600,y:4500},'shop'), 'shop');
 assert.equal(audioCue(base,{x:1600,y:4500},'cozy'), 'cozy');
 assert.equal(audioCue(base,{x:1310,y:4000,atShrine:true}), 'forest');
 for(const scene of ['forest','swamp','chamber'])assert.equal(audioCue({...base,free:{expansion:{scene}}}), 'forest');
 for(const scene of ['mill','garden'])assert.equal(audioCue({...base,free:{expansion:{scene}}}), 'shop');
});
test('actions use the selected effects, never audio for replay/idle ticks',()=>{
 const sound=(type,props={},after=base)=>actionSound({type,...props},base,after);
 assert.equal(sound('GATHER',{id:'herb1'}),'herb');
 assert.equal(sound('GATHER',{id:'mushroom1'}),'mushroom');
 assert.equal(sound('CAST',{target:'resin1'},{...base,inventory:{resin:1}}),'resin');
 assert.equal(sound('CAST',{target:'hearth'}),'cast');
 assert.equal(sound('ECON_WATER'),'water');
 assert.equal(sound('COLLECT'),'potion');
 assert.equal(sound('DAILY',{}, {...base,sapphires:5}),'coins');
 assert.equal(sound('ECON_BUY'),'upgrade');
 assert.equal(sound('TICK'),null);
 assert.equal(sound('EXP_WALK'),null);
});

'use strict';
// Only TT instants cross this boundary. No location, user data, forecast or registry.
importScripts('./meeus_core_v1.js');
self.onmessage=({data:{id,times}})=>{
 const result=times.map(tt=>[tt,MeeusCore.calcMoonLongitude(tt),MeeusCore.calcSunLongitude(tt)]);
 self.postMessage({id,result});
};

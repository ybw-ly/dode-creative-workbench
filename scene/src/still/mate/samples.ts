import {piece} from '../assembly'
function pair(name,shape){
 const a=piece('a',shape,'基座'),b=piece('b',shape,'活动件')
 b.p=[0.35,0,0]
 return {name,parts:[a,b],selection:{}}
}
export const samples={mate:pair('重合','block'),'mate-axis':pair('同轴','tube'),'mate-angle':pair('夹角','beam')}

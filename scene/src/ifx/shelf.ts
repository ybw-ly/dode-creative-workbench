import {api} from '../document'
import {blankFlat,zone} from '../block'
import {mark} from '../flat'
export async function register(name,shape,rec){
 let a=blankFlat(650,650),l=zone(name,142,'steel')
 l.shapes=[shape];a.layers=[l]
 a.scale=1
 a.ifx={v:1,mode:'single',records:[rec],focus:shape.id,finish:'hull',weather:.74,title:name}
 const entry=await api('units',{name,format:'studio.shape/1',art:a})
 mark({units:await api('units')})
 return entry
}

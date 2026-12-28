import {create} from 'zustand'
export const useFitting=create(()=>({opened:null}))
export function openFit(l,s,type=''){
 if(l&&s)useFitting.setState({opened:{zone:l.id,shape:s.id,type}})
}
export function closeFit(){useFitting.setState({opened:null})}

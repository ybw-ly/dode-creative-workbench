// The edition uses authored footprints in the same pixel frame as the scene canvas.
// Heights are for displaying the encounter. No heights are recovered from a raster image.
export function pier(){
 return {
  edition:'west-quay-1',active:true,water:-.88,
  land:[[0,0,700,1600],[2100,0,500,1600]],
  wood:[[700,600,1400,400],[1100,500,400,600],[1200,279,200,224],[1000,0,700,301]],
  posts:[...[614,988].flatMap(y=>[712,919,1109,1490,1718,1901,2092].map(x=>[x,y])),[1019,184],[1684,118],[1022,279],[1685,279],[1198,301],[1398,301],[1124,511],[1477,511],[1124,1091],[1477,1091]],
  crates:[[132,148,1,9],[261,250,.86,13],[132,261,.87,-4],[557,364,1.09,11],[105,1131,.94,-7],[205,1170,.79,14],[517,1510,1.06,-5],[1102,111,.97,3],[1201,132,.82,13],[1505,234,.75,-3],[2246,216,.87,-13],[2215,768,.9,-9],[2309,838,.89,5],[2236,909,.89,11],[2485,348,.95,-7],[2477,457,.88,3],[1823,692,.77,-12],[2253,1542,.92,4],[2361,1505,.88,4],[2518,1199,1.08,0]]
 }
}
export const inside=(x,y,[a,b,w,h])=>x>=a&&x<=a+w&&y>=b&&y<=b+h
export function heightAt(doc,x,y){
 const p=doc.pier3d
 let z=p?.active&&![...p.wood,...p.land].some(a=>inside(x,y,a))?p.water:0
 if(doc.layers.terrain.visible){
  let terrain=-Infinity,other=-Infinity
  for(const r of doc.rooms){
   if(x<r.x||y<r.y||x>=r.x+r.width||y>=r.y+r.height)continue
   if(r.deck?.v===1)terrain=Math.max(terrain,r.rise||0)
   else other=Math.max(other,r.rise||0)
  }
  z=Math.max(terrain===-Infinity?z:terrain,other)
 }
 return z
}

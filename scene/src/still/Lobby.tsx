import React from 'react'
import {ArrowUpRight,ArrowRight,Boxes,Layers} from 'lucide-react'
import {kits,sceneCover} from './catalog'
export function Lobby(){
 return <div className="sd sdHome sdLobby">
 <nav><strong><img src="/brand.svg"/>编辑器-场景搭建</strong><span>本机工作台　 /　 二维与三维</span><a href="/?flows=1">工作流画布 <ArrowUpRight size={16}/></a></nav>
 <main>
 <div className="sdEyebrow">选择工作台</div><h1>从一件实物，或一块场地开始</h1>
 <div className="lbChoices">
 <section>
 <a className="lbArt object" href="/?item=1"><img src={kits.air.art}/><img src={kits.jar.art}/><img src={kits.beacon.art}/></a>
 <div className="lbText"><h2><Boxes/>实物创作</h2><p>从空台或样件开始。装配部件，试组合姿态，换材料，存到成品架。</p>
 <div><a className="sdJump" href="/?item=1">选择实物或新建 <ArrowRight size={16}/></a><a href="/?item=blank">空白实物</a><a href="/?ifx=1">画册与生物</a></div></div>
 </section>
 <section>
 <a className="lbArt scene" href="/?ground=terrain">{sceneCover?<img src={sceneCover}/>:<Layers size={120}/>}</a>
 <div className="lbText"><h2><Layers/>场景搭建</h2><p>画陆地、挖河道、架桥，再从成品架取件摆放。二维地图和三维场景共用铺设范围。</p>
 <div><a className="sdJump" href="/?ground=terrain">新建地形 · 水域与桥</a><a href="/?ground=new">地板与铺块 <ArrowRight size={16}/></a><a href="/?pilot=1">创作试点</a><a href="/?scene=1">继续场景</a><a href="/?scene=2">二维地图</a><a href="/?scene=salvage">回收区样例</a></div></div>
 </section>
 </div>
 <div className="lbBottom">实物与场景分开暂存。<a href="/?open=1">打开已有工程　↗</a></div>
 </main>
 </div>
}

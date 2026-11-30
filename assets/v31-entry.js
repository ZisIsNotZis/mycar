// mm; x increases toward tail, y is above ground, z increases to the drawn right.
(() => {
  const base={ L:4460, W:1800, floor:460, seat:810, cushionBottom:750, roof:1900, raised:2640,
    opening:[1600,4400], deck:[1600,4400,1860,1900], beam:[2685,2765,1840,1900],
    wells:[[1240,1690],[2050,2460]], cushions:[[1690,2050],[2460,2830]],
    backs:[[[1690,810],[1561.5,1538.76],[1463.02,1521.39],[1591.52,792.64]],[[2927.03,785.81],[3106.05,1503.83],[3009.02,1528.02],[2830,810]]],
    hull:[[0,160],[0,900],[1240,900],[1564.92,1900],[4460,1900],[4460,160]],
    bunks:{1550:2738.316,1750:2534.197,1950:2330.200} }; // displayed front edge: defaults measured in v27
  const cut={x:[2000,2450],z:[-450,450]}; // replaces part of the board, not the whole board
  const options={
    stock:{label:'原布局',stand:[2225,0]},
    fold:{label:'靠边折踏',stand:[2225,-185], grip:[2350,1670,75],
      step:{x:[2145,2450],y:660,z:[45,365]}, deployed:{x:[2145,2450],z:[35,415]},
      stowed:{x:[2145,2450],z:[365,415]}, vertical:[2380,2450], stepX:2290, stepZ:150},
    ladder:{label:'独立斜梯',stand:[1605,0], grip:[1810,1550,190],
      step:{x:[1645,1915],y:660,z:[-220,220]}, deployed:{x:[1540,2450],z:[-240,240]},
      foot:[1590,460],head:[2450,1900],stepX:1780}
  };
  const span=(a,b)=>Math.max(0,Math.min(a[1],b[1])-Math.max(a[0],b[0]));
  const pad=(a,b)=>Math.min(a[0]-b[0],b[1]-a[1]);
  const score=(ok,mm)=>({ok,mm:Math.abs(mm)<1e-9?0:mm});
  const foot=(x,z,k)=>({x:[x-130*k,x+130*k],z:[z-50*k,z+50*k]});
  const inWell=f=>Math.max(...base.wells.map(w=>pad(f.x,w)));
  function compare(id,{height=1750,shift=0,stage='stand'}={}) {
    const o=options[id], k=height/1750, [origin,z]=o.stand, x=origin+shift;
    const head=[x,base.floor+height-115*k,z], shoulder=[x,base.floor+1420*k,z];
    const hip=[x,base.floor+900*k,z];
    const feet=[foot(x,z-78*k,k),foot(x,z+78*k,k)];
    const ground=Math.min(...feet.map(inWell));
    // Head and shoulder bar must fit the cut wherever their envelopes enter the board height.
    const headX=[x-115*k,x+115*k], headZ=[z-115*k,z+115*k];
    const shoulderX=[x-70*k,x+70*k], shoulderZ=[z-245*k,z+245*k];
    const cutGap=(a,b)=>Math.min(pad(a,cut.x),pad(b,cut.z));
    const headIn= head[1]+115*k<=base.deck[2] ? base.deck[2]-head[1]-115*k : id==='stock' ? base.deck[2]-head[1]-115*k : cutGap(headX,headZ);
    const shoulderIn=shoulder[1]+70*k<=base.deck[2] ? Infinity : id==='stock' ? base.deck[2]-shoulder[1]-70*k : cutGap(shoulderX,shoulderZ);
    const boxGap=(a,b)=>Math.max(a[0]-b[1],b[0]-a[1]);
    // At the first tread height, check each straight shin envelope vs the deployed tread.
    const shins=o.step ? feet.map(f=>{
      const dx=boxGap([x-50*k,x+50*k],o.step.x), dz=boxGap(f.z,o.step.z);
      return dx<0&&dz<0?Math.max(dx,dz):Math.hypot(Math.max(0,dx),Math.max(0,dz));
    }) : [];
    const shin=Math.min(...shins);
    const board=Math.min(headIn,shoulderIn), standing=ground>=0&&board>=0&&shin>=0;
    const lay=base.bunks[height]-(id==='stock'?base.opening[0]:cut.x[1]);
    const result={o,k,x,z,head,shoulder,hip,feet,score:{ground:score(ground>=0,ground),board:score(board>=0,board),lay:score(lay>=0,lay),...(o.step?{shin:score(shin>=0,shin)}:{})},standing};
    if (!o.grip) return result;
    // Coordinate trial, not a validated comfort limit: retain 100 mm of reach below straight-arm length.
    const start=[x,shoulder[1],z+175*k], armDist=Math.hypot(...start.map((v,i)=>v-o.grip[i]));
    const reach=455*k-armDist;
    result.arm={start,end:o.grip,dist:armDist}; result.score.grip=score(reach>=0,reach);
    const shoe=foot(o.stepX+shift,o.stepZ??z+78*k,k);
    const patch={x:[Math.max(shoe.x[0],o.step.x[0]),Math.min(shoe.x[1],o.step.x[1])],z:[Math.max(shoe.z[0],o.step.z[0]),Math.min(shoe.z[1],o.step.z[1])]};
    const soleX=span(shoe.x,o.step.x),soleZ=span(shoe.z,o.step.z), percent=100*soleX*soleZ/((260*k)*(100*k));
    // Seat intersection at this parked step: shoe is 95 mm high above sole; and reaches the actual y=750..810 cushion slab.
    const seatOverlap=o.step.y+95>base.cushionBottom && o.step.y<base.seat ? Math.max(...base.cushions.map(c=>span(shoe.x,c))) : 0;
    result.shoe={...shoe,y:o.step.y,patch,soleX,soleZ,percent,seatOverlap};
    result.score.step=score(percent>=99.999 && seatOverlap===0,seatOverlap ? -seatOverlap : Math.min(pad(shoe.x,o.step.x),pad(shoe.z,o.step.z)));
    result.use={wide:o.deployed.z[1]-o.deployed.z[0],long:o.deployed.x[1]-o.deployed.x[0],
      split:[o.deployed.z[0]+base.W/2,base.W/2-o.deployed.z[1]],well:span(o.deployed.x,base.wells[1]),
      stow:o.stowed?o.stowed.z[1]-o.stowed.z[0]:null};
    result.stage=stage; return result;
  }
  globalThis.V31={base,cut,options,compare};
})();

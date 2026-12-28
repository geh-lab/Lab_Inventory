// The two drafts share the same camera, walk and ray-picking primitives.
// This adapter is the only interface between a mounted model and the inventory.
const spaceFrame = (() => {
  const send = detail => window.frameElement?.dispatchEvent(new CustomEvent("walk-change", {detail}));
  const stopZone = i => isLab ? 1 : stops[i][5];
  const currentZone = () => isLab ? 1 : zone;
  let pointer, previous, liveRoom, chosen = null, targetName = "", cameraStart, targetMesh;
  const label = document.createElement("button");
  label.className = "roomPin target";
  label.hidden = true;
  label.onclick = () => send({key:highlighted, stop:chosen});
  $("mapNames").append(label);
  const rooms = anchors.map(([name,x,y,stop]) => ({name,x,y,stop,zone:stopZone(stop)}));
  if(!isLab) {
    rooms.push({name:"중앙 복도", x:3.9,y:17,zone:1,stop:0});
    rooms.push({name:"1동", x:3.9,y:12,zone:0,stop:10}, {name:"2동",x:13.2,y:15,zone:0,stop:13});
  }
  for(const [i,room] of rooms.entries()) {
    const el = pins[i] || document.createElement("button");
    el.type = "button";
    el.className = "roomPin";
    el.textContent = room.name;
    el.title = room.name+" 선택";
    el.onclick = () => send({room:room.stop});
    $("mapNames").append(el);
    room.el = el;
  }
  function roomAt(x,y) {
    const location = placeName(x,y);
    const name = location.split(" · ").pop().replace(/ 쪽$/,"");
    if(isLab) {
      if(name==="중앙 실험실")return y<1.4&&x>5 ? 4 : 0;
      if(name==="냉장·냉동고")return 1;
    }
    return rooms.find(r=>r.name===name)?.stop ?? (location.startsWith("2동") ? 20 : 8);
  }
  function roomForStop(stop) {
    const title = stops[stop][0];
    const exact = rooms.find(r=>r.stop===stop);
    if(exact)return exact.stop;
    if(!isLab && title.startsWith("외부"))return title.includes("앞 외부")?52:title.includes("뒤 외부")?53:8;
    const room = rooms.find(r=>title.includes(r.name)&&r.zone!==0);
    return room?.stop ?? roomAt(...stops[stop][3]);
  }
  const position = (o) => {
    const [x0,y0,x1,y1,z0,z1] = bounds(o);
    return [(x0+x1)/2,(y0+y1)/2,(z0+z1)/2];
  };
  function roomForItem(o) {
    if(!isLab){
      const stop=houseZones.byMesh.get(o.k)?.stop??houseZones.annex(o.k);
      if(stop||o.k.startsWith("복도 · "))return stop;
    }
    if(isLab && /^안쪽 창고/.test(o.k))return 6;
    if(isLab && /^(실험실 세척대|세척대 앞 용기)/.test(o.k))return 3;
    if(isLab && /^(실험실 철제 건조대|건조대 옆|벽면 수납장|작업 책상|갈색 유리 시약장|노란 보관장)/.test(o.k))return 0;
    if(isLab && /^(유리문 냉장고|스테인리스 냉장고|냉동고|유리 시약장)/.test(o.k))return 1;
    const byName = rooms.find(r=>o.k.startsWith(r.name)&&r.zone!==0);
    return byName?.stop ?? roomAt(...position(o));
  }
  let bench=null, part="", cells=[];
  function benchCamera(w,h){
    // Orthographic projection keeps shelf edges parallel. Look down slightly to expose the worktop.
    if(bench.regions){
      const a=bench.angle*DEG, F=[sin(a),cos(a),0],R=[cos(a),-sin(a),0],U=[0,0,1];
      const p=[bench.x-20*F[0],bench.y-20*F[1],bench.z];
      const height=Math.max(bench.height*1.38,bench.width*1.29*h/w)/scale;
      const row=(axis,m)=>[...axis,-dot(axis,p)].map(v=>v*m);
      return {F,R,U,p,height,persp:false,x:row(R,2*h/w/height),y:row(U,2/height),z:row(F,1)};
    }
    const d=bench.dir||1, a=bench.cols?0:24*DEG;
    const F=[-d*cos(a),0,-sin(a)], R=[0,d,0], U=[-d*sin(a),0,cos(a)];
    const center=bench.cols?[bench.x,bench.y,bench.z]:[bench.x+d*.32,3.75,1.48];
    const p=center.map((x,i)=>x-20*F[i]);
    const height=bench.cols?Math.max(bench.height*1.7,bench.width*1.19*h/w)/scale:Math.max(2.35,3.58*h/w)/scale;
    const row=(axis,m)=>[...axis,-dot(axis,p)].map(v=>v*m);
    return {F,R,U,p,height,persp:false,x:row(R,2*h/w/height),y:row(U,2/height),z:row(F,1)};
  }
  function paintBench(cam,w,h){
    const px=h/cam.height;
    const levels=[2.39,1.99,1.66,1.39];
    const edge=z=>h/2-px*((z-1.48)*cam.U[2]+.082*sin(24*DEG));
    const parts=bench.parts||labBenches.parts;
    if(cells.length!==parts.length||cells[0]?.title!==parts[0]){
      cells.forEach(b=>b.remove());
      cells=parts.map(name=>{
      const b=document.createElement("button");
      b.type="button";
      b.className="bench-cell";
      b.title=name;
      b.setAttribute("aria-label",name);
      b.onclick=()=>send({key:bench.key,side:bench.side,stop:chosen,part:part===name?"":name});
      $("mapNames").append(b);
      return b;
      });
    }
    cells.forEach((b,i)=>{
      const row=Math.floor(i/2), work=i===6;
      const top=edge(levels[row]),bottom=work?h/2+px*.80:edge(levels[row+1]);
      const left=w/2+(i%2?0:-1.5*px);
      b.hidden=!opt.equip;
      b.setAttribute("aria-pressed",String(part===b.title));
      if(bench.regions){
        const [,x1,y1,x2,y2]=bench.regions[i],dw=px*bench.width,dh=px*bench.height;
        Object.assign(b.style,{left:(w/2+dw*(x1-.5))+"px",top:(h/2+dh*(y1-.5))+"px",
          width:(x2-x1)*dw+"px",height:(y2-y1)*dh+"px"});
      }else if(bench.cols){
        const width=px*bench.width/bench.cols,height=px*bench.height*bench.cols/parts.length;
        Object.assign(b.style,{left:(w/2-px*bench.width/2+i%bench.cols*width)+"px",
          top:(h/2-px*bench.height/2+Math.floor(i/bench.cols)*height)+"px",width:width+"px",height:height+"px"});
      }else Object.assign(b.style,{left:left+"px",top:top+"px",width:px*(work?3:1.5)+"px",height:bottom-top+"px"});
    });
  }
  function benchLayer(key){
    if(bench.members)return bench.members.includes(key);
    return key===bench.key || (bench.cols===3 && /^작업 책상 3/.test(key));
  }
  function faceEquipment(o,stop,side,sink){
    const [x0,y0,x1,y1,z0,z1]=bounds(o);
    const [cx,cy,cz]=position(o);
    const key=o.k;
    const area=!isLab&&houseZones.byKey.get(key);
    if(area){
      const [x,y,z,a,b,v]=area.eye;
      focus=[x,y,z];yaw=a*DEG;pitch=b*DEG;fov=v;
      return;
    }
    const face=isLab&&labBenches.faceFor(key,side);
    if(sink){
      focus=[face.x,6.81,1.52];yaw=Math.PI;pitch=-.44;fov=70;
      return;
    }
    if(face?.dir){
      focus=[face.x+face.dir*1.42,3.75,1.62];yaw=-face.dir*Math.PI/2;pitch=-.22;fov=90;
      return;
    }
    if(isLab&&key==="흄후드"){
      focus=[cx,2.13,1.31];yaw=Math.PI;pitch=-.13;fov=87;
      return;
    }
    if(isLab&&key==="실험실 철제 건조대"){
      focus=[6.57,6.74,1.34];yaw=Math.PI;pitch=-.38;fov=79;
      return;
    }
    if(isLab&&/^(스테인리스 냉장고|유리문 냉장고|냉동고 [12]|유리 시약장)$/.test(key)){
      focus=[x0-1.04,cy,cz+.10];yaw=Math.PI/2;pitch=-.09;fov=96;
      return;
    }
    // Use the nearest accessible aisle side for freestanding objects.
    const [ex,ey]=stops[stop][3];
    let dx=0,dy=0;
    if(isLab && /^(흄후드|실험실 세척대|사무실 책상 2|사무실 세면대)/.test(key))dy=1;
    else if(isLab && /^(창가|안쪽 창고 창가|사무실 책상 1|안쪽 창고 소형 냉장고)/.test(key))dy=-1;
    else if(isLab && /^(작업 책상|벽면 수납장|물품 창고|안쪽 창고 보조)/.test(key))dx=1;
    else if(isLab && /^(노란 보관장|사무실 프린터|냉동고 옆|출입구 카트)/.test(key))dx=-1;
    else if(isLab && key==="갈색 유리 시약장")dx=1;
    else if(x1-x0<(y1-y0)*.78 || (x1-x0<(y1-y0)*1.28&&Math.abs(cx-ex)>Math.abs(cy-ey)))dx=ex<cx?-1:1;
    else dy=ey<cy?-1:1;
    const width=dx?y1-y0:x1-x0, depth=dx?x1-x0:y1-y0;
    const distance=lim(Math.max(width*.62,(z1-z0)*.72),.55,isLab?1.24:2.8);
    const eye=lim(z1+.34,1.14,1.63);
    focus=[cx+dx*(depth/2+distance),cy+dy*(depth/2+distance),eye];
    yaw=Math.atan2(-dx,-dy);
    pitch=Math.atan2(cz-eye,distance+depth*.32);
    fov=lim(2*Math.atan(Math.max(z1-z0,width*.74)*.64/distance)/DEG,56,102);
  }
  function markObject(key, name) {
    targetMesh=key;
    highlighted = mode==="inside"||mode==="bench" ? "" : key || "";
    targetName = name || highlighted;
    label.textContent = targetName;
    label.title = targetName+" 물품 보기";
    label.hidden = !key;
  }
  function select(key, name, stop) {
    chosen = stop;
    markObject(key,name);
    dirty();
  }
  function visit(type, stop, key, name, side, section) {
    if(flat || !ready)return;
    cameraStart=null;
    settings(false);
    const mesh=isLab?labBenches.parent(key):key;
    const o = items.get(mesh);
    if(o){opt.equip=true;$("equip").checked=true}
    if(!isLab && mode==="inside" && type!=="inside") {
      // Exiting a walk uses the room selected in the sidebar, even across buildings.
      walkReset();
      mode="orbit";
    }
    const roomZone=!isLab&&type==="plan"&&[52,53].includes(stop)?1:stopZone(stop);
    if(!isLab && type!=="inside" && roomZone!==zone)showZone(roomZone,type==="bench"?"plan":type);
    if(!isLab && type!=="inside" && roomZone)opt.shell=false;
    chosen = stop;
    bench=type==="bench"?(isLab?labBenches.faceFor(key,side):houseZones.byKey.get(key)?.front):null;
    part=section||"";
    if(!bench&&type==="bench")type="orbit";
    highlighted="";
    jump(type,stop);
    markObject(mesh,name);
    if(type==="inside"){
      if(o)faceEquipment(o,stop,side,mesh!==key);
      else if(isLab && stop===3)faceEquipment(items.get("흄후드"),3);
      cameraStart=focus.slice();
      liveRoom=roomForStop(idx);
      window.focus();
    } else if(!bench) {
      const room=rooms.find(r=>r.stop===stop);
      const center = o ? position(o) : room && [room.x,room.y,.6];
      const box=!isLab&&mode==="plan"&&houseZones.rooms[stop];
      if(box){
        const [x,y,X,Y]=box,w=view.clientWidth,h=view.clientHeight;
        focus=[(x+X)/2,(y+Y)/2,0];
        const width=horizontal?Y-y:X-x,height=horizontal?X-x:Y-y;
        scale=lim(camera(w,h).height/Math.max(height*1.46,width*1.2*h/w),1,16);
      }else if(center) {
        focus = center;
        scale = o ? (isLab?2.25:4.4) : (isLab?1.64:2.6);
      }
    }
    render();
  }
  function overview(z=1,type="orbit") {
    if(!ready)return;
    chosen=null;
    markObject("");
    settings(false);
    bench=null;
    if(isLab)jump(type,0);
    else {
      walkReset();
      mode="orbit";
      showZone(z,type);
    }
  }
  const areas=isLab?[]:houseZones.zones.map(area=>{
    const b=document.createElement("button");
    b.type="button";b.className="plan-area";b.hidden=true;
    b.title=houseZones.label(area.key);
    b.setAttribute("aria-label",b.title);
    b.onclick=()=>send({key:area.key,stop:area.stop});
    $("mapNames").append(b);
    return {...area,el:b};
  });
  function paintAreas(cam,w,h){
    const point=p=>[(1+dot(cam.x,p)+cam.x[3])*w/2,(1-dot(cam.y,p)-cam.y[3])*h/2];
    for(const {key,box,el,area,stop} of areas){
      el.hidden=true;
      if(mode!=="plan"||zone!==1||!opt.equip||!$("showNames").checked)continue;
      const [x,y,X,Y]=box,[l,t]=point([x,y,0]),[r,b]=point([X,Y,0]);
      const width=Math.abs(r-l),height=Math.abs(b-t);
      if(Math.max(l,r)<0||Math.min(l,r)>w||Math.max(t,b)<0||Math.min(t,b)>h)continue;
      if(chosen!=null&&scale>2&&stop!==chosen)continue;
      el.hidden=false;
      const n=scale>1.2 && Math.min(width,height)>=(chosen===stop?10:24)?String(area):"";
      if(el.textContent!==n)el.textContent=n;
      el.setAttribute("aria-pressed",String(key===highlighted));
      Object.assign(el.style,{left:Math.min(l,r)+"px",top:Math.min(t,b)+"px",width:width+"px",height:height+"px"});
    }
  }
  function paint(cam,w,h) {
    if(!isLab)paintAreas(cam,w,h);
    const inside = mode==="inside";
    const moved = inside && cameraStart && Math.hypot(focus[0]-cameraStart[0],focus[1]-cameraStart[1])>.16;
    if(moved) {
      $("liveName").textContent=placeName(...focus);
      $("spots").value="-1";
      const here=roomAt(...focus);
      if(here!==liveRoom) {
        liveRoom=chosen=here;
        markObject("");
        send({room:here, walking:true});
      }
    }
    if(inside && !moved && targetName){
      $("liveName").textContent=targetName;
      $("spots").value="-1";
    }
    const status = [mode,idx,currentZone()].join("/");
    if(previous!==status && ready) {
      previous=status;
      send({mode,idx,zone:currentZone()});
    }
    if(mode==="bench"){
      $("mapNames").hidden=false;
      for(const r of rooms)r.el.hidden=true;
      label.hidden=true;
      paintBench(cam,w,h);
      return;
    }
    for(const b of cells)b.hidden=true;
    const showNames=!inside && $("showNames").checked && (isLab || !zone || !hasCover());
    $("mapNames").hidden=!showNames&&!highlighted;
    const occupied=[];
    function project(el,p,active=false,side=0,annex=false) {
      let u=dot(cam.x,p)+cam.x[3],v=dot(cam.y,p)+cam.y[3];
      if(cam.persp) {
        const depth=dot(cam.z,p)+cam.z[3];
        if(depth<=.04){el.hidden=true;return}
        u/=depth;v/=depth;
      }
      const anchor=(1+u)*w/2,y=(1-v)*h/2;
      const half=Math.min(105,el.textContent.length*(w<600?5.2:6.2)+18);
      const x=anchor+side*(half+12);
      const top=annex&&horizontal?Math.min(y,h/2-3.95*h/cam.height-40):y;
      el.hidden=anchor<0||y<0||anchor>w||y>h||(!active&&!annex&&occupied.some(([a,b,r])=>Math.abs(x-a)<r+half&&Math.abs(top-b)<(side?26:w<600?32:43)));
      if(el.hidden)return;
      occupied.push([x,top,half]);
      const left=lim(x,half,w-half);
      const rise=annex?Math.max(0,y-Math.max(top,45)):0;
      el.style.setProperty("--rise",rise+"px");
      el.style.setProperty("--anchor",(anchor-left)+"px");
      el.style.setProperty("--angle",Math.atan((anchor-left)/((w<=690?7:12)+rise))+"rad");
      el.style.left=left+"px";
      el.style.top=lim(top,45,h-8)+"px";
      el.classList.toggle("current",active);
    }
    const o=items.get(highlighted);
    label.hidden=!o||!opt.equip||areas.some(a=>a.key===highlighted&&!a.el.hidden);
    if(!label.hidden)project(label,position(o),true);
    for(const r of rooms) {
      r.el.hidden=true;
      if(!isLab&&mode==="plan"&&scale>2&&zone===1&&houseZones.rooms[chosen])continue;
      if(!showNames||r.zone!==currentZone()&&!(!isLab&&mode==="plan"&&zone===1&&[52,53].includes(r.stop)))continue;
      const annex=!isLab&&zone===1&&mode==="plan"&&scale<1.6&&[52,53].includes(r.stop);
      const side=annex&&!horizontal?(r.stop===53?1.5:-1.5):
        !isLab&&zone===1&&!horizontal&&scale<=1.2&&w<600?Math.sign(r.x-3.9):0;
      project(r.el,[r.x,r.y,mode==="plan"?0:r.zone===0?2.35:.84],!o&&chosen===r.stop,side,annex);
    }
  }
  // A pointer gesture belongs to the camera. Only a single stationary click picks.
  view.addEventListener("pointerdown",e=>{
    pointer=e.target===cvs && e.button===0 && e.isPrimary ? e : null;
  },true);
  view.addEventListener("pointermove",e=>{
    if(pointer&&Math.hypot(e.clientX-pointer.clientX,e.clientY-pointer.clientY)>5)pointer=null;
  },true);
  view.addEventListener("pointercancel",()=>pointer=null);
  view.addEventListener("pointerup",e=>{
    if(!ready||!pointer||e.pointerId!==pointer.pointerId||e.target!==cvs)return;
    pointer=null;
    if(!opt.equip)return;
    const r=cvs.getBoundingClientRect();
    if(mode==="bench")return;
    const hit={};
    const key=rayHit(camera(r.width,r.height),r.width,r.height,e.clientX-r.left,e.clientY-r.top,hit);
    if(isLab&&hit.y>5.26&&labBenches.sink(key)){
      send({key:labBenches.sink(key),stop:0});
      return;
    }
    const area=!isLab&&houseZones.hitLocation(key,hit);
    if(area){send(area);return}
    const face=isLab&&labBenches.faces.find(f=>f.key===key&&(hit.x-f.x)*f.dir>=0);
    if(key)send({key,stop:roomForItem(items.get(key)),side:face?.side});
  });
  function nextStop(i){
    const stop=(i+stops.length)%stops.length;
    markObject("");
    visit("inside",stop);
    send({room:roomForStop(stop),walking:true});
  }
  $("prev").onclick=()=>nextStop(idx-1);
  $("next").onclick=()=>nextStop(idx+1);
  $("spots").onchange=e=>{nextStop(Number(e.target.value));e.target.blur()};
  $("showNames").parentNode.firstChild.textContent="구역 이름 표시";
  $("notice").textContent="현장 자료를 바탕으로 만든 모형입니다. 일부 치수와 배치는 실제와 다를 수 있습니다.";
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape"){
      if(!$("settings").hidden)settings(false);
      else send({escape:true});
    }
  });
  function command(action) {
    if(action!=="options")settings(false);
    if(action==="options")settings($("settings").hidden);
    else if(["plus","minus"].includes(action))$(action).click();
    else if(action==="stop")walkReset();
  }
  async function start() {
    installWalk();
    await boot();
    const equipment = [...items.values()].filter(o=>!o.del).map(o=>({key:o.k,stop:roomForItem(o)}));
    if(!isLab)for(const o of equipment)o.area=houseZones.byKey.get(o.key)?.area;
    if(isLab)for(const key of ["왼쪽 실험대","오른쪽 실험대"])equipment.push({key:labBenches.sink(key),stop:0});
    const places = rooms.map(({name,stop,zone})=>({name,stop,zone}));
    if(!isLab)places.push({name:"야외 통로",stop:8,zone:0});
    send({init:true,flat,equipment,places,photos:photos.map(p=>p && new URL(p,location.href).href)});
  }
  function resetView(){
    if(bench){scale=1;dirty()}
    else if(chosen==null)overview(currentZone(),mode);
  }
  function reframe(){
    if(chosen!=null)visit(mode,chosen,targetMesh,targetName,bench?.side,part);
    else choose(mode);
  }
  function occludesFront(key){
    return key==="실험실 철제 건조대"&&/^냉동고 [12]$/.test(targetMesh)&&cameraStart&&
      Math.hypot(focus[0]-cameraStart[0],focus[1]-cameraStart[1])<.16;
  }
  return {paint, start, overview, select, visit, command, benchCamera, benchLayer, resetView, reframe, occludesFront};
})();
window.walkViewer=spaceFrame;
spaceFrame.start();

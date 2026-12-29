// Map view: a single selection drives the camera, title, breadcrumbs and stock.
const spaces = (() => {
  const byId = id => document.getElementById(id);
  const lab = "laboratory", house = "greenhouse";
  const sites = {[lab]:"농업생명과학대학",[house]:"온실"};
  const {buildings,sectionFor}=houseZones;
  const short = s => String(s||"").normalize("NFKC").toLowerCase().replace(/[\s·°_.-]/g,"");
  const cold = s => /^4(?:c|도씨)냉장고/.test(short(s));
  const fridge = "유리문 냉장고";
  const faceFor = (key,side) => site===lab ? labBenches.faceFor(key,side) : houseZones.byKey.get(key)?.front;
  const inLayout = r => r && (site===lab || r.zone===zone && sectionFor(r.stop).building===building);
  const isGrow = l => /재배실|끝방|제\s*2\s*실험실/.test([l.major,l.label,l.middle,l.minor].join(" "));
  const siteFor = l => l.type==="greenhouse" || /온실/.test([l.major,l.label,l.group].join(" ")) || l.id.startsWith("greenhouse") ? house : lab;
  const home = () => site===lab?0:zone===2?20:zone===0?(building===2?12:8):0;
  const retired = l => siteFor(l)===lab && isGrow(l);
  const isHere = l => siteFor(l)===site && !retired(l) &&
    (site===house || /농업생명과학대학|실험실|사무실|공동기기실/.test(l.major+" "+l.label) || ["instrument","second-floor"].includes(l.id));
  let site=lab,building=1,zone=1,tab="rooms",selection=null,frame,api,model,queued,expanded=false;
  let view={mode:"orbit"}, shown=30;
  const room = stop => model?.places.find(r=>r.stop===stop);
  const stock = () => getItems().filter(i=>{
    if(retired(i.location))return false;
    if(houseZones.explicit(i))return site===house;
    return isHere(i.location) || (site===lab && labBenches.cabinetFor(i));
  });
  const encoded=s=>encodeURIComponent(s).replaceAll(".","%2E");
  const shared=()=>typeof settingsRaw==="undefined"?{}:settingsRaw;
  let draft=null, reopen=null;
  const catalogs=new Map(Object.entries(mapCatalog).map(([scope,groups])=>[scope,
    Object.entries(groups).flatMap(([stop,{keys}])=>keys.map(key=>({key,stop:Number(stop)})))]));
  const bucket=(scope,stop)=>scope===house?(stop===32?"greenhouse-storage":"greenhouse"):
    stop===5?"office":stop===6||stop===7?"lab-storage":"lab";
  const index=new Map();
  for(const [scope,entries] of catalogs){
    const source=scope===house?houseZones:labBenches;
    for(const entry of entries){
      for(const name of [entry.key,source.label(entry.key)])index.set(scope+"/"+short(name),entry);
    }
  }
  // A saved label may predate the 3D map. Resolve that label once for all views.
  function resolve(item){
    const scope=houseZones.explicit(item)?house:siteFor(item.location);
    const isHouse=scope===house;
    const numbered=isHouse&&(houseZones.numbered(item.loc)||houseZones.numbered(item.location.label));
    if(numbered)return {scope,stop:numbered.stop,name:numbered.name};
    const cabinet=!isHouse&&labBenches.cabinetFor(item);
    if(cabinet)return {scope,key:cabinet.key,stop:cabinet.stop};
    const spot=(isHouse?houseZones.match(item):labBenches.match(item))||
      index.get(scope+"/"+short(item.loc))||index.get(scope+"/"+short(item.location.label));
    if(spot)return {...spot,scope};
  }
  const records=(scope=site)=>Object.entries(shared().layouts?.[scope]||{})
    .filter(([id,r])=>typeof r?.key==="string"&&id===encoded(r.key)).map(([,r])=>r);
  const archived=(key,scope=site)=>!!key&&!!shared().layouts?.[scope]?.[encoded(scope===lab?labBenches.parent(key):key)]?.archived;
  const copies=rows=>JSON.stringify(rows.filter(r=>r.source).map(r=>[r.key,r.source,r.name]).sort());
  function syncSettings(){
    for(const r of records(lab))labBenches.registerCopy(r);
    for(const r of records(house))houseZones.registerCopy(r);
    if(!frame)return;
    const rows=records();
    if(JSON.stringify(rows)===JSON.stringify(frame.atlasLayout))return;
    draft=null;
    if(copies(rows)!==copies(frame.atlasLayout)){
      const prev=selection, pending=queued;
      frame.removeEventListener("walk-change",receive);
      frame=null;
      load(site,zone);
      queued=pending;reopen=prev;
    }else{
      frame.atlasLayout=rows;
      if(api&&!model.flat){
        model.equipment=api.layout(rows);
        if(archived(selection?.key))back();
        else if(selection?.key)api.reframe();
      }
    }
  }
  function alias(key,scope=site){
    const value=shared().aliases?.[scope]?.[encoded(key)];
    return typeof value==="string"?value.trim().slice(0,48):"";
  }
  function defaultTitle(key,scope){
    const shelf=scope===house&&houseZones.shelfName(key);
    return shelf?"창고 · "+shelf:(scope===lab?labBenches:houseZones).label(key);
  }
  function display(key,scope=site){
    return alias(key,scope)||defaultTitle(key,scope);
  }
  function addressTitle(p,scope=site){
    return [display(p.key,scope),p.side,p.part].filter(Boolean).join(" · ");
  }
  // A shelf (and, for benches, a face) is one filter; its sections share it.
  // Persist the canonical name, never a user-editable display alias.
  function mapPlace({scope,stop,key,side,name}){
    const locationId=bucket(scope,stop);
    const source=scope===house?houseZones:labBenches;
    const mapAddress=key?[source.label(key),side].filter(Boolean).join(" · "):name;
    const prefix=scope===house?"온실":locationId==="office"?"사무실":locationId==="lab-storage"?"물품 창고":"실험실";
    const title=key?addressTitle({key,side},scope):name;
    return {id:["map",scope,stop,key,side].join("/"),locationId,mapAddress,
      label:title.startsWith(prefix+" ")?title:prefix+" · "+title,icon:scope===house?"sprout":"location"};
  }
  function title(){
    if(selection.key)return addressTitle(selection);
    if(selection.id)return getLocation(selection.id).label;
    return room(selection.stop)?.name || layoutName();
  }
  const layoutName = () => site===lab?"실험실·창고":buildings[building]+" - "+(zone?"내부":"외부");
  const overview = (mode="orbit") => api?.overview(zone,mode,building);
  function currentStock(){
    if(site===lab)return stock();
    return stock().filter(i=>{
      const spot=resolve(i);
      if(spot)return inLayout({...spot,zone:sectionFor(spot.stop).zone});
      const desc=i.location.label+" "+i.loc;
      return building===(/2동/.test(desc)?2:1) && (zone===0)===/야외|외부/.test(desc);
    });
  }
  function storageMatcher(key,side,part) {
    const names=[key,display(key),(site===lab?labBenches:houseZones).label(key)].map(short).filter(Boolean);
    if(key==="창가 유리 수납장")names.push("비커보관함","유리기구보관함","비커보관장");
    return i=>{
      const detail=short(i.loc),label=short(i.location.label);
      const spot=resolve(i);
      if(spot)return spot.scope===site&&spot.key===key&&(!side||spot.side===side)&&(!part||spot.part===part);
      if(part||side)return false;
      if(site===house)return names.some(n=>label===n||detail===n);
      if(cold(label)||cold(detail))return key===fridge;
      return names.some(n=>label===n||detail===n||detail.startsWith(n+"(")||detail.startsWith(n+"칸"));
    };
  }
  function inRoom(i,stop) {
    const l=i.location, detail=short(i.loc), label=short(l.label);
    const spot=resolve(i);
    if(spot)return spot.scope===site&&spot.stop===stop;
    if(site===house){
      const n=short(room(stop)?.name);
      if(!n)return false;
      if(houseZones.numbered(stop))return false;
      if(stop===0)return /복도/.test(label+detail);
      if(stop===4)return /사무실/.test(label+detail);
      const annex=houseZones.annex(i.loc||l.label);
      if(annex)return annex===stop;
      const second=/2동/.test(label+detail),outdoor=/외부|야외/.test(label+detail);
      if(stop===49||stop===52||stop===53)return second===(stop===49)&&[label,detail].some(s=>s.includes(n.replace(/^2동/,"")));
      if(stop===32)return !outdoor&&!second&&(l.id==="greenhouse-storage"||/^(온실|1동)?창고/.test(label)||/^(온실|1동)?창고/.test(detail));
      if(stop===20)return second&&!outdoor;
      if(stop===8||stop===12)return outdoor&&second===(stop===12)&&!/외부창고/.test(label+detail);
      return label.includes(n)||detail.includes(n);
    }
    switch(stop){
      case 0:return /실험대|외부건조대|실험실철제건조대|책상아래보관함|벽면수납장|작업책상|갈색유리시약장|시약장\(염산제외\)/.test(label+detail);
      case 1:return /냉장|냉동|디프리저|유리시약장|시약장\(염산등\)/.test(label+detail);
      case 2:return /창가|분석대|유리기구보관|비커보관/.test(label+detail);
      case 3:return /흄후드|세척대/.test(label+detail);
      case 4:return /출입구|입구/.test(label+detail);
      case 5:return l.id==="office" || /사무실/.test(label+detail);
      case 6:case 7:return l.id==="lab-storage" || /물품창고|실험실창고|안쪽(창고|보관실)/.test(label+detail);
      default:return false;
    }
  }
  function filtered() {
    if(selection?.id)return getItems().filter(i=>(i.placeId||i.locationId)===selection.id);
    if(!selection)return currentStock();
    return stock().filter(selection.key?storageMatcher(selection.key,selection.side,selection.part):i=>inRoom(i,selection.stop));
  }
  function pick(next,action="visit"){
    if(draft)cancelDraft();
    if(archived(next.key)){
      if(next.itemRef)openItemModal(findItemByRef(next.itemRef));
      else showToast("보관함에 있는 배치입니다.","warning");
      return;
    }
    const face=faceFor(next.key,next.side);
    if(face&&(!face.dir||next.side||!next.itemRef))next={...next,side:face.side};
    selection=next;shown=30;
    const r=room(next.stop);
    if(site===house && next.stop!=null)({zone,building}=sectionFor(next.stop));
    if(next.id)state.selectedMapLocation=next.id;
    if(api){
      const name=title();
      const roomPlan=site===house&&houseZones.rooms[next.stop]&&!next.key&&!next.itemRef;
      const mode=face&&(!face.dir||next.side)?"bench":roomPlan?"plan":next.key||next.itemRef||site===lab&&next.stop===3||site===house&&houseZones.numbered(next.stop)?"inside":view.mode==="bench"?"orbit":view.mode;
      if(action==="visit"&&r)api.visit(mode,next.stop,next.key,name,next.side,next.part);
      else api.select(next.key,name,next.stop);
    }
    refresh(true);
  }
  function receive(event){
    if(event.currentTarget!==frame)return;
    const d=event.detail;
    if(d.init){
      api=frame.contentWindow.walkViewer;
      model=d;
      if(zone!==1 && !d.flat)overview();
      const prev=reopen;reopen=null;
      if(queued){const target=queued;queued=null;openLocation(...target)}
      else if(prev&&!archived(prev.key)&&!d.flat)pick(prev);
      else refresh();
    } else if(d.mode){
      view=d;
      controls();
    } else if(d.escape){
      escapeMap();
    } else if(d.key){
      pick({key:d.key,stop:d.stop,side:d.side,part:d.part});
    } else if(d.room!=null){
      pick({stop:d.room},d.walking?"select":"visit");
    }
  }
  function load(nextSite,nextZone=1,nextBuilding=nextZone||building){
    cancelDraft();reopen=null;
    const replace = site!==nextSite||!frame;
    site=nextSite;building=nextBuilding;zone=nextZone;selection=null;queued=null;tab="rooms";shown=30;
    if(!replace && api)overview(view.mode==="plan"?"plan":"orbit");
    if(replace){
      if(frame)frame.removeEventListener("walk-change",receive);
      api=model=frame=null;view={mode:"orbit"};
      byId("scene").replaceChildren();
      frame=document.createElement("iframe");
      frame.title=sites[site]+" 3D 공간 탐색";
      frame.addEventListener("walk-change",receive);
      frame.atlasLayout=records();
      frame.src="./assets/walk/"+site+".html?v=20261229-members";
      byId("scene").append(frame);
      frame.addEventListener("load",event=>{
        if(event.currentTarget===frame&&!frame.contentWindow.walkViewer){
          model={flat:true,places:[],photos:[],equipment:[]};
          refresh();
        }
      });
    }
    refresh(true);
  }
  function openLocation(l,detail="",itemRef){
    if(retired(l))return;
    const item={name:itemRef?findItemByRef(itemRef)?.name:"",loc:detail,location:l};
    const next=houseZones.explicit(item)?house:siteFor(l);
    const bench=resolve(item);
    const {zone:nextZone,building:nextBuilding}=next===house?sectionFor(bench?.stop??(/2동/.test(l.label)?20:0)):{zone:1,building:1};
    if(site!==next || zone!==nextZone || building!==nextBuilding)load(next,nextZone,nextBuilding);
    if(!model){queued=[l,detail,itemRef];return}
    const numbered=site===house&&(houseZones.numbered(detail)||houseZones.numbered(l.label));
    if(numbered){pick({stop:numbered.stop,itemRef});return}
    const gear=bench||model?.equipment.find(o=>storageMatcher(o.key)(item));
    const place=model?.places.find(r=>short(r.name)===short(l.label)) ||
      model?.places.find(r=>detail && inRoom({location:{id:"",label:""},loc:detail},r.stop)) ||
      model?.places.find(r=>inRoom(item,r.stop));
    const stop=gear?.stop??place?.stop;
    if(gear){
      pick({...gear,itemRef});
    }else if(detail && place && inRoom({location:{id:"",label:""},loc:detail},place.stop)){
      pick({stop,itemRef});
    }else{
      if(stop==null && api)overview();
      pick({id:l.id,stop,itemRef});
    }
  }
  function controls(){
    const s=els.spaceMap;
    s.dataset.site=site;
    s.dataset.mode=view.mode;
    s.querySelectorAll("[data-site]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.site===site));
    for(const b of s.querySelectorAll("[data-cam]")){
      const a=b.dataset.cam;
      b.disabled=!api || model.flat;
      if(a==="bench")b.hidden=!faceFor(selection?.key);
      if(["orbit","plan","inside","bench"].includes(a))b.setAttribute("aria-pressed",String(view.mode===a));
    }
    const isWalk=view.mode==="inside";
    byId("mapSpaceTabs").hidden=isWalk||view.mode==="bench";
    byId("gestureText").textContent=view.mode==="bench"?"구역이나 서랍을 선택하세요":isWalk?"드래그로 둘러보기 · 방향키로 이동":view.mode==="plan"?"드래그로 이동 · 휠로 확대":"드래그로 회전 · 휠로 확대";
    const link=byId("targetLink");
    link.hidden=!selection && !model?.flat;
    link.innerHTML=model?.flat?"모델을 열 수 없습니다 · 다시 시도":selection?
      icon("location")+"<span>"+escapeHtml(title())+"</span>"+(inventoryLoaded?"<b>"+filtered().length+"</b>":"")+icon("next"):"";
  }
  function escapeMap(){
    if(!["map","admin"].includes(state.view)||topModal())return;
    if(draft){cancelDraft();refresh(true);return}
    if(byId("spaceHeading").querySelector("#renameGear:not([hidden])"))refresh(true);
    else if(view.mode==="bench"&&selection?.key)camera("inside");
    else if(expanded)expand(false);
    else if(view.mode==="inside")camera("orbit");
  }
  function camera(action){
    if(!api||model.flat)return;
    if(!["plus","minus","options"].includes(action))cancelDraft();
    const key=selection?.key,stop=selection?.stop??home();
    if(action==="reset"){back();return}
    if(action==="bench"){pick(selection);return}
    if(["orbit","plan","inside"].includes(action)) {
      if(action==="inside" && selection?.stop==null && room(stop)){pick({stop},"select")}
      if(action==="inside" || selection?.stop!=null)api.visit(action,stop,key,key?title():"",selection?.side,selection?.part);
      else overview(action);
      refresh();
    }else api.command(action);
  }
  function back(){
    cancelDraft();
    selection=null;shown=30;
    overview(view.mode==="plan"?"plan":"orbit");
    refresh(true);
  }
  function expand(on){
    expanded=on;
    els.spaceMap.classList.toggle("wide",on);
    const btn=els.spaceMap.querySelector("[data-expand]");
    btn.setAttribute("aria-pressed",String(on));
    btn.title=on?"전체 화면 닫기":"전체 화면";
    btn.setAttribute("aria-label",btn.title);
    btn.innerHTML=icon(on?"x":"walkFull");
    for(const selector of [".directory",".mast"])document.querySelector(selector).inert=on;
    document.body.classList.toggle("stage-wide",on);
  }
  function changeTab(value){
    cancelDraft();
    tab=value;selection=null;shown=30;
    if(view.mode==="bench")overview();
    else api?.select("","",null);
    refresh(true);
  }
  function row(attr,name,note,src,symbol="box") {
    const thumb=src?`<img loading="lazy" src="${escapeAttr(src)}" alt="">`:icon(symbol);
    return `<button class="place-row" ${attr}>
      <span class="place-thumb">${thumb}</span>
      <span class="place-copy"><strong>${escapeHtml(name)}</strong><small>${escapeHtml(note)}</small></span>
      ${icon("next")}</button>`;
  }
  function inventoryRows(records){
    if(!inventoryLoaded) return `<p class="quiet">${firebaseError?"네트워크 연결 후 물품을 확인해 주세요.":"물품을 불러오는 중입니다."}</p>`;
    if(!records.length)return `<div class="quiet">${icon("boxes")}이 위치에 연결된 물품이 없습니다.</div>`;
    return `<div class="stock-list">${records.slice(0,shown).map(compactItem).join("")}</div>`+
      (records.length>shown?`<button class="more-stock" data-more>물품 더 보기 · ${shown} / ${records.length}</button>`:"");
  }
  function zones(places,equipment) {
    if(!model)return `<div class="quiet">3D 공간을 불러오는 중입니다.</div>`;
    const counts=countBy(equipment,"stop");
    const placesList=places.map(r=>{
      const count=counts.get(r.stop);
      const note=count?`가구·장비 ${count}개`:"구역 둘러보기";
      return row(`data-room="${r.stop}"`,r.name,note,model.photos[r.stop],"location");
    }).join("");
    const records=currentStock(), byLocation=countBy(records,"placeId");
    const available=getAllLocationsFromData().filter(l=>isHere(l)&&!(site===house&&houseZones.numbered(l.label)));
    const mapped=new Map(records.filter(i=>i.place?.key||i.place?.mapAddress).map(i=>[i.placeId,i.place]));
    const shortcuts=[...available,...mapped.values()].filter(l=>byLocation.has(l.id)||site===lab&&l.image).map(l=>
      row(l.mapAddress?`data-place-match="${l.locationId}" data-address="${escapeAttr(l.mapAddress)}"`:
        l.key?`data-gear="${escapeAttr(l.key)}"`:`data-room-id="${escapeAttr(l.id)}"`,l.label,
        `물품 ${byLocation.get(l.id)||0}개`,l.image,l.icon)).join("");
    return placesList+(shortcuts?`<h3 class="subhead">등록된 보관 장소</h3>${shortcuts}`:"");
  }
  function benchControls(){
    const {key,side,part}=selection;
    const cabinet=faceFor(key,side);
    if(cabinet?.regions){
      const row=(title,parts,cols)=>parts.length?`<h3 class="subhead">${title}</h3>
        <div class="cabinet-parts ${cols}" role="group" aria-label="${title}">${parts.map(p=>partButton(p)).join("")}</div>`:"";
      const equipment=cabinet.parts.filter(p=>!p.startsWith("구역 "));
      const lower=cabinet.parts.filter(p=>p.startsWith("구역 "));
      return `<div class="bench-address">${row("상단",equipment,"shelves")}${row("하단 보관 위치",lower,"cols-"+lower.length)}</div>`;
    }
    if(cabinet?.cols){
      const boxes=cabinet.parts.map(p=>partButton(p));
      return `<div class="bench-address">
        <h3 class="subhead">${cabinet.cols===6?"보관 구역 · 왼쪽 열부터 위에서 아래로":"책상 아래 구역"}</h3>
        <div class="cabinet-parts cols-${cabinet.cols}" role="group" aria-label="보관 칸">${boxes.join("")}</div></div>`;
    }
    const source=shared().layouts?.[site]?.[encoded(key)]?.source;
    const faces=labBenches.faces.map((f,i)=>{
      const dest=source===f.key?key:f.key;
      return `<button data-gear="${escapeAttr(dest)}" data-side="${f.side}" ${archived(dest)?"disabled":""} aria-pressed="${key===dest&&side===f.side}"><small>0${i+1}</small> ${f.side}</button>`;
    });
    const cells=labBenches.parts.map(p=>partButton(p));
    const drawers=cabinet?.drawers?.map(d=>partButton(d.name,`grid-column:${d.col+1};grid-row:${d.row+1}/span ${d.span}`))||[];
    return `<div class="bench-address">
      <div class="bench-faces" role="group" aria-label="실험대 정면">
        ${["왼쪽 실험대","오른쪽 실험대"].map(k=>`<strong>${escapeHtml(display(source===k?key:k))}</strong>`).join("")}
        ${faces[0]}${faces[2]}${faces[1]}${faces[3]}
      </div>
      ${side?`<div class="bench-parts" role="group" aria-label="보관 칸">
        ${cells.join("")}</div>`:""}
      ${cabinet?.equipment&&side?`<div class="cabinet-parts shelves">${partButton(cabinet.equipment.name)}</div>`:""}
      ${drawers.length?`<h3 class="subhead">서랍</h3><div class="cabinet-parts cols-6 drawers">${drawers.join("")}</div>`:""}</div>`;
  }
  function partButton(part,style=""){
    const name=escapeHtml(part);
    return `<button data-part="${escapeAttr(part)}" style="${style}" aria-pressed="${selection.part===part}">${name}</button>`;
  }
  function houseControls(list){
    const {key,part}=selection, front=faceFor(key);
    const groups=houseZones.shelfRows(selection.stop);
    if(groups.length&&(!key||houseZones.shelfRow(key))){
      const available=k=>list.some(o=>o.key===k);
      const groupNames=selection.stop===32?["선반 1~4","선반 5~7","선반 8"]:["흰 선반 1~2","흰 선반 3","검은 선반 1~2"];
      const rows=groups.map((row,i)=>{
        const target=row.find(available);
        return target?'<button data-gear="'+escapeAttr(target)+'" aria-pressed="'+row.includes(key)+'">'+groupNames[i]+'</button>':"";
      });
      const row=houseZones.shelfRow(key);
      const cols=row?.filter(available).map(k=>{
        const name=houseZones.shelfName(k)||houseZones.label(k).split(" · ").at(-1);
        return '<button data-gear="'+escapeAttr(k)+'" aria-pressed="'+(k===key)+'">'+escapeHtml(name)+'</button>';
      })||[];
      return '<div class="bench-address"><h3 class="subhead">선반 정면</h3><div class="cabinet-parts cols-3">'+rows.join("")+'</div>'+
        (cols.length>1?'<div class="cabinet-parts shelf-row">'+cols.join("")+'</div>':"")+
        (front?.parts.length?'<h3 class="subhead">보관 위치</h3><div class="cabinet-parts shelves">'+front.parts.map(p=>partButton(p)).join("")+'</div>':"")+
        (row&&!front.parts.length?'<p class="quiet">차광포·단열판 보관 위치</p>':"")+'</div>';
    }
    if(front){
      const drawers=front.parts.length===15;
      const buttons=front.parts.map(p=>partButton(p));
      return `<div class="bench-address"><h3 class="subhead">${drawers?"서랍 · 위에서부터 1~5단":"보관 위치"}</h3>
        <div class="cabinet-parts ${drawers?"cols-3":"shelves"}">${buttons.join("")}</div></div>`;
    }
    const areas=list.filter(o=>o.area).sort((a,b)=>a.area-b.area);
    if(key||!areas.length)return "";
    return `<div class="bench-address"><h3 class="subhead">보관 구역 ${areas.length}</h3>
      <div class="area-index">${areas.map(o=>`<button data-gear="${escapeAttr(o.key)}"><small>${o.area}</small>${escapeHtml(display(o.key).replace(/^.+? · /,""))}</button>`).join("")}</div></div>`;
  }
  function details(records) {
    const {key,stop,id}=selection;
    const name=title();
    const list=model?.equipment.filter(o=>o.stop===stop)||[];
    const img=id?getLocation(id).image:null;
    const bucket=records[0]?.placeId;
    const fullLocation=bucket && records.every(i=>i.placeId===bucket) &&
      getItems().filter(i=>i.placeId===bucket).length===records.length;
    const gear=list.filter(o=>!faceFor(o.key)?.dir&&!o.area).map(o=>`<button type="button" data-gear="${escapeAttr(o.key)}">${escapeHtml(display(o.key))}</button>`);
    const chosen=selection.itemRef&&records.find(i=>i.refKey===selection.itemRef);
    const editable=key&&canEdit()&&settingsLoaded&&api?.offsets&&!model.flat;
    const header=`<button type="button" class="return" data-back>${icon("prev")} ${escapeHtml(layoutName())}</button>
      <div class="place-title"><h2>${escapeHtml(name)}</h2>${key&&canEdit()?`<button class="tool" data-edit-name title="명칭 변경" aria-label="명칭 변경">${icon("edit")}</button>`:""}</div>
      ${key&&canEdit()?`<form id="renameGear" hidden><label>가구·장비 명칭 · 모두에게 표시<input name="alias" value="${escapeAttr(display(key))}" maxlength="48" placeholder="비우면 기본 명칭으로 복원"></label>
      <div><button type="button" data-cancel-name>취소</button><button>저장</button></div></form>`:""}
      ${key&&room(stop)&&name!==room(stop).name?`<button class="crumb" data-room="${stop}">${icon("location")} ${room(stop).name}</button>`:""}
      ${stop!=null&&model&&!model.flat?`<div class="go-actions">
        ${faceFor(key)?`<button data-cam="bench">${icon("plan")} 정면 맞추기</button>`:
          `<button data-cam="inside">${icon("inside")} ${view.mode==="inside"?"시점 맞추기":"여기서 걷기"}</button>`}
      </div>`:`<p class="unmapped">3D 세부 위치가 지정되지 않았습니다.</p>`}`;
    const body=`${img?`<img class="location-photo" src="${escapeAttr(img)}" alt="${escapeAttr(name)}">`:""}
      ${editable?layoutControls():""}
      ${chosen?`<div class="selected-stock">${compactItem(chosen,true)}</div>`:""}
      ${site===lab&&(faceFor(key)||stop===0&&!key)?benchControls():""}
      ${site===house?houseControls(list):""}
      ${gear.length&&!key?`<details class="gear-list" ${stop!==0&&(!records.length||stop===1)?"open":""}>
        <summary>가구·장비 ${gear.length}</summary><div>${gear.join("")}</div></details>`:""}
      <div class="stock-heading"><h3 class="subhead">보관 물품 ${inventoryLoaded?records.length:""}</h3>
      ${fullLocation?`<button data-location-filter="${escapeAttr(bucket)}">목록에서 보기 ${icon("next")}</button>`:""}</div>
      ${key||id||site===house&&houseZones.numbered(stop)?`<button class="editable-only more-stock" data-place-add>${icon("plus")} 여기에 물품 등록</button>`:""}
      ${chosen&&records.length===1&&records[0].refKey===chosen.refKey?"":inventoryRows(chosen?records.filter(i=>i.refKey!==chosen.refKey):records)}
      ${!records.length&&inventoryLoaded?`<button class="more-stock" data-page="stock">${sites[site]} 물품 보기</button>`:""}`;
    return [header,body];
  }
  function refresh(reset=false) {
    const panel=els.mapDetailPanel,heading=byId("spaceHeading");
    if(!reset&&heading.querySelector("#renameGear:not([hidden])"))return;
    const records=filtered(), places=model?.places.filter(inLayout)||[];
    const equipment=model?.equipment.filter(o=>inLayout(room(o.stop)))||[];
    let head,body;
    if(selection) [head,body]=details(records);
    else {
      const buildingsNav=Object.entries(buildings).map(([n,t])=>`<button data-building="${n}" aria-pressed="${building===Number(n)}">${t}</button>`).join("");
      const tabs=[["rooms","구역",places.length],["gear","가구·장비",equipment.length],["stock",site===house?"온실 물품":"물품",inventoryLoaded?records.length:null]];
      const sectionNav=tabs.map(([id,t,n])=>`<button data-page="${id}" aria-pressed="${tab===id}">${t} ${n!=null&&model?`<small>${n}</small>`:""}</button>`).join("");
      const layoutsNav=site===house?`<div class="layouts" role="group" aria-label="온실 동">${buildingsNav}</div>
        <div class="layouts" role="group" aria-label="${buildings[building]} 내부·외부">
          <button data-zone="${building}" aria-pressed="${zone!==0}">내부</button>
          <button data-zone="0" aria-pressed="${zone===0}">외부</button>
        </div>`:"";
      head=`<h2>${sites[site]}</h2>${layoutsNav}<div class="directory-tabs" role="group" aria-label="탐색 목록">${sectionNav}</div>`;
      if(tab==="stock")body=inventoryRows(records);
      else if(tab==="gear")body=equipment.map(o=>row(`data-gear="${escapeAttr(o.key)}"`,display(o.key),room(o.stop).name)).join("")||'<p class="quiet">표시할 장비가 없습니다.</p>';
      else body=zones(places,equipment);
    }
    const y=reset?0:panel.scrollTop;
    heading.innerHTML=head;
    panel.innerHTML=body;
    panel.scrollTop=y;
    controls();
  }
  function handleClick(e){
    const b=e.target.closest("button");
    if(!b)return;
    const d=b.dataset;
    if(matchMedia("(max-width:760px)").matches && !expanded &&
       (d.room!=null || d.gear || d.roomId || d.zone!=null || d.side || d.cam==="inside" || d.back!=null)){
      window.scrollTo(0,0);
    }
    if(d.layout){editLayout(d.layout,b);return}
    if(d.placeAdd!=null){
      const {id,key,stop}=selection;
      const location=getAllLocationsFromData().filter(isHere).find(l=>id?l.id===id:
        (key===fridge && cold(l.label)) || short(l.label)===short(key));
      const fallback=bucket(site,stop);
      const roomName=site===house?houseZones.numbered(stop)?.name:"";
      openItemModal(null,{locationId:location?.id||fallback,detail:key?labBenches.address({...selection,key:(site===lab?labBenches:houseZones).label(key)}):roomName||""});
    }
    else if(d.site)load(d.site);
    else if(d.building)load(site,zone===0?0:Number(d.building),Number(d.building));
    else if(d.zone!=null)load(site,Number(d.zone));
    else if(d.page)changeTab(d.page);
    else if(d.back!=null)back();
    else if(d.roomId)openLocation(getLocation(d.roomId));
    else if(d.room!=null)pick({stop:Number(d.room)});
    else if(d.gear){
      const gear=model.equipment.find(o=>o.key===d.gear);
      if(gear)pick({...gear,side:d.side});
    }
    else if(d.part)pick({key:selection.key,side:selection.side,stop:selection.stop,part:selection.part===d.part?"":d.part});
    else if(d.cam)camera(d.cam);
    else if(d.expand!=null)expand(!expanded);
    else if(d.more!=null){shown+=30;refresh()}
    else if(d.editName!=null && canEdit()){
      const form=byId("renameGear");
      form.hidden=false;form.elements.alias.select();
    }else if(d.cancelName!=null)refresh(true);
    else if(b.id==="targetLink"){
      if(model?.flat){frame=null;load(site,zone);return}
      if(expanded)expand(false);
      els.mapDetailPanel.scrollTop=0;
      byId("spaceHeading").scrollIntoView({block:matchMedia("(max-width:760px)").matches?"start":"nearest"});
      byId("spaceHeading").querySelector("button")?.focus({preventScroll:true});
    }
  }
  function init(){
    byId("mapView").addEventListener("click",handleClick);
    document.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&!e.defaultPrevented&&!e.repeat&&!e.isComposing)escapeMap();
    });
    byId("spaceHeading").addEventListener("submit",async e=>{
      e.preventDefault();
      if(!canEdit()||!settingsLoaded||!selection?.key)return;
      const name=e.target.elements.alias.value.trim();
      const key=selection.key,scope=site;
      const original=defaultTitle(key,scope);
      try{
        await dbSet("settings/aliases/"+site+"/"+encoded(key),name&&name!==original?name:null);
        if(site===scope&&selection?.key===key){
          api.select(key,title(),selection.stop);
          refresh(true);
        }
        showToast("명칭을 저장했습니다.","success");
      }catch{showToast("명칭을 저장하지 못했습니다.","warning")}
    });
    load(site);
  }
  function searchPlaces(query){
    const q=short(query);
    if(!q)return "";
    const matches=targets().filter(t=>{
      const names=[t.raw,t.title,t.address,...t.aliases,labBenches.keywords(t.key)];
      return t.part?names.some(n=>short(n)===q)||(labBenches.equipmentNames.has(t.part)&&short(t.part).includes(q)):names.some(n=>short(n).includes(q));
    });
    return matches.slice(0,5).map(({id,address,title})=>`<button type="button" data-place-match="${id}" data-address="${escapeAttr(address)}">${icon("location")}${escapeHtml(title)}${icon("next")}</button>`).join("");
  }
  function pause(){
    cancelDraft();
    if(expanded)expand(false);
    api?.command("stop");
  }
  function roomInfo({scope,stop}){
    const numbered=scope===house&&houseZones.numbered(stop);
    const label=numbered?.name||mapCatalog[scope][stop]?.label||"";
    return {group:scope===house?sectionFor(stop).label:sites[scope],label:label.replace(/^2동 /,"")};
  }
  function roomTitle(t){
    const {group,label}=roomInfo(t);
    return [group,label].filter(Boolean).join(" · ");
  }
  function targets(){
    const options=new Map();
    for(const {name,stop} of houseZones.numberedRooms)options.set("greenhouse/"+name,{id:"greenhouse",scope:house,stop,address:name,title:"온실 · "+name});
    for(const source of [labBenches,houseZones]){
      const isLab=source===labBenches;
      const scope=isLab?lab:house;
      const entries=[...source.places,...catalogs.get(scope),...records(scope).filter(r=>r.source)];
      for(const p of entries){
        if(archived(p.key,scope))continue;
        const {locationId:id,mapAddress:base,label}=mapPlace({...p,scope});
        const address=p.part?base+" · "+p.part:base;
        const raw=[p.key,p.side,p.part].filter(Boolean).join(" · ");
        options.set(id+"/"+address,{id,address,base,raw,scope,key:p.key,stop:p.stop,side:p.side,part:p.part,
          title:p.part?label+" · "+p.part:label});
      }
    }
    for(const t of options.values()){
      t.aliases=[];
      if(t.scope===lab){
        if(labBenches.equipmentNames.has(t.part))t.aliases.push(t.part);
        continue;
      }
      const shelf=houseZones.shelfName(t.key);
      if(shelf)t.aliases.push(["창고",shelf,t.part].filter(Boolean).join(" · "));
      const {group}=roomInfo(t);
      const tail=t.title.replace(/^온실 · /,"").replace(/^(?:야외 · )?[12]동[ ·]+/,"");
      for(const prefix of new Set([group,group.replace("(Main)",""),group.replace("(Main)","").replace(" - "," ")])){
        t.aliases.push(prefix+" · "+tail);
      }
    }
    return [...options.values()];
  }
  function layoutControls(){
    const button=(value,text)=>`<button type="button" class="btn small" data-layout="${value}">${text}</button>`;
    if(!draft)return `<div class="layout-actions">${button("move","배치 이동")}${button("copy","복사 추가")}${button("archive","배치 삭제")}</div>`;
    return `<div class="layout-editor"><label>한 번에 이동할 거리
      <select id="layoutStep"><option value=".05">5 cm</option><option value=".2" selected>20 cm</option><option value=".5">50 cm</option></select></label>
      <div class="layout-actions">${button("left","← 왼쪽")}${button("up","↑ 위")}${button("down","↓ 아래")}${button("right","→ 오른쪽")}</div>
      <div class="layout-actions">${button("cancel","취소")}${button("save","배치 저장")}</div></div>`;
  }
  function cancelDraft(){
    if(!draft)return;
    draft=null;
    api?.layout(records());
  }
  async function writeLayout(scope,rows,button,message){
    if(!canEdit()||!settingsLoaded||activeOperations.has("layout")||!rows.length)return;
    const done=beginOperation("layout",button,"저장 중");
    try{
      await dbUpdate(Object.fromEntries(rows.map(r=>{
        const id=encoded(r.key),old=shared().layouts?.[scope]?.[id];
        const record=old?.source?{name:old.name||display(r.key,scope),stop:old.stop??0,...r}:r;
        return ["settings/layouts/"+scope+"/"+id,record];
      })));
      showToast(message,"success");
    }catch{
      showToast("배치를 저장하지 못했습니다. 연결과 권한을 확인하세요.","warning");
    }finally{done()}
  }
  async function editLayout(action,button){
    if(!canEdit()||!settingsLoaded||!inventoryLoaded||!selection?.key||!api||activeOperations.has("layout"))return;
    const scope=site,key=selection.key,rows=api.offsets(key),row=rows[0];
    if(!row)return;
    if(action==="move"){
      camera("plan");
      draft={key,rows};
      refresh(true);
      return;
    }
    if(action==="cancel"){cancelDraft();refresh(true);return}
    if(draft?.key===key){
      if(action==="save"){
        const changed=draft.rows;
        draft=null;
        await writeLayout(scope,changed,button,"배치를 저장했습니다.");
        if(site===scope&&api&&!draft){api.layout(records());refresh(true)}
        return;
      }
      const direction={left:[-1,0],right:[1,0],up:[0,1],down:[0,-1]}[action];
      if(direction){
        const step=Number(byId("layoutStep").value);
        draft.rows=api.preview(key,direction[0]*step,direction[1]*step);
      }
      return;
    }
    if(action==="archive"){
      const keys=rows.flatMap(r=>[r.key,scope===lab&&labBenches.sink(r.key)]).filter(Boolean);
      const content=stock().filter(i=>keys.some(k=>storageMatcher(k)(i)));
      if(content.length){
        showToast("등록된 물품 "+content.length+"건을 먼저 이동하거나 보관해 주세요.","warning");return;
      }
      if(!await showDialog("배치 삭제",display(row.key)+" 배치를 보관함으로 옮길까요? 관리에서 복원할 수 있습니다."))return;
      if(scope!==site||selection?.key!==key)return;
      const group=newRecordKey();
      await writeLayout(scope,rows.map(r=>({...r,archived:true,group})) ,button,"배치를 보관함으로 옮겼습니다.");
    }else if(action==="copy"){
      const source=row.source||row.key;
      if(!await showDialog("배치 복사 추가",display(row.key)+" 모형을 하나 더 추가할까요? 등록된 물품은 복사되지 않습니다."))return;
      if(scope!==site||selection?.key!==key)return;
      const copy=source+" 복사본 "+newRecordKey().slice(0,8);
      const name=display(source)+" 복사본 "+(1+records().filter(r=>r.source===source).length);
      const dest={...row,key:copy,source,name,stop:selection.stop};
      camera("plan");
      const preview=api.preview(key,.5,0)[0];
      if(preview){dest.x=preview.x;dest.y=preview.y}
      api.layout(records());
      selection={key:copy,stop:selection.stop};
      await writeLayout(scope,[dest],button,"배치를 추가했습니다. 배치 이동으로 위치를 맞춰 주세요.");
      if(site===scope&&selection?.key===copy&&!records().some(r=>r.key===copy))back();
    }
  }
  function management(){
    const groups=new Map();
    for(const t of targets()){
      if(t.part)continue;
      const room=roomTitle(t);
      if(!groups.has(room))groups.set(room,[]);
      const label=t.key?addressTitle(t,t.scope):t.address;
      groups.get(room).push(`<button type="button" class="btn small" data-place-match="${t.id}" data-address="${escapeAttr(t.address)}">${escapeHtml(label)}</button>`);
    }
    const rooms=[...groups].sort(([a],[b])=>a.localeCompare(b,"ko",{numeric:true}));
    return `<h3>구역·명칭 관리</h3><p>공간을 펼치고 가구·장비를 선택하면 이름과 배치를 변경할 수 있습니다.</p>`+
      rooms.map(([name,buttons])=>`<details><summary>${escapeHtml(name)} <small>${buttons.length}</small></summary>
        <div class="atlas-links">${buttons.join("")}</div></details>`).join("");
  }
  function archivedLayouts(){
    const rows=[],seen=new Set();
    for(const scope of [lab,house])for(const r of records(scope)){
      if(!r.archived||r.group&&seen.has(r.group))continue;
      if(r.group)seen.add(r.group);
      rows.push(archiveRow(display(r.key,scope),sites[scope]+" · 배치","restore-layout",scope+"/"+encoded(r.key)));
    }
    return rows;
  }
  async function restoreLayout(value,button){
    if(!canEdit()||!settingsLoaded)return;
    const [scope,id]=value.split("/");
    if(![lab,house].includes(scope))return;
    const list=records(scope),r=list.find(v=>encoded(v.key)===id);
    if(!r?.archived)return;
    const group=list.filter(v=>v===r||v.archived&&r.group&&v.group===r.group);
    await writeLayout(scope,group.map(({group,archived,...v})=>v),button,"배치를 복원했습니다.");
  }
  return {init,refresh,openLocation,pause,searchPlaces,retired,targets,resolve,roomInfo,mapPlace,management,archivedLayouts,addressTitle,syncSettings,restoreLayout};
})();

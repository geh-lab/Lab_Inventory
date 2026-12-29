// Stable inventory addresses are independent of the names a user gives the equipment.
const labBenches = (() => {
  const faces=[
    {key:"왼쪽 실험대", side:"중앙 통로 쪽", x:2.7, dir:1},
    {key:"왼쪽 실험대", side:"벽 쪽", x:2.7, dir:-1},
    {key:"오른쪽 실험대", side:"중앙 통로 쪽", x:5.6, dir:-1},
    {key:"오른쪽 실험대", side:"냉장고 쪽", x:5.6, dir:1}
  ];
  // Screen order on each face, numbered down columns as seen from that aisle.
  const numbered=cols=>Array.from({length:cols*3},(_,i)=>"구역 "+(i%cols*3+Math.floor(i/cols)+1));
  const parts=[...numbered(2),"작업대"];
  const legacy=["왼쪽 상단","오른쪽 상단","왼쪽 중단","오른쪽 중단","왼쪽 하단","오른쪽 하단","작업대"];
  for(const face of faces){
    face.drawers=[];
    if(face.key==="오른쪽 실험대"){
      const columns=face.dir===-1?[2,4,2,2,2,4]:[4,2,2,2,4,2];
      columns.forEach((count,col)=>{
        for(let row=0;row<count;row++){
          face.drawers.push({name:"서랍 "+(face.drawers.length+1),col,row,span:count===2&&row===1?3:1});
        }
      });
    }
    face.parts=[...parts,...face.drawers.map(d=>d.name)];
  }
  const cabinets=[
    {key:"벽면 수납장",x:.4,y:4.01,z:2.13,width:3.96,height:1.2,cols:6,
      parts:numbered(6),legacy:["상단","중단","하단"].flatMap(row=>Array.from({length:6},(_,i)=>row+" "+(i+1)+"칸"))},
    {key:"작업 책상 3 아래 보관함",x:.5,y:5.55,z:.33,width:1.32,height:.65,cols:3,
      parts:["왼쪽 상자","가운데 상자","오른쪽 바구니"]}
  ];
  const copies=[];
  const faceFor=(key,side)=>faces.find(f=>f.key===key&&(!side||f.side===side))||cabinets.find(c=>c.key===key)||
    copies.find(c=>c.key===key&&(!side||c.side===side));
  const names={
    "왼쪽 실험대":"중앙 실험대 1","오른쪽 실험대":"중앙 실험대 2",
    "벽면 수납장":"벽 선반","노란 보관장":"가연성 물질 보관함",
    "싱크대(왼쪽 실험대)":"싱크대(중앙 실험대 1)","싱크대(오른쪽 실험대)":"싱크대(중앙 실험대 2)",
    "냉동고 1":"디프리저 1","냉동고 2":"디프리저 2","냉동고 옆 장비":"디프리저 옆 장비",
    "유리문 냉장고":"4℃ 냉장고","유리 시약장":"유리 시약장(염산 등)","갈색 유리 시약장":"갈색 유리 시약장(염산 제외)",
    "실험실 철제 건조대":"외부 건조대","창가 유리 수납장":"유리기구 보관장",
    "작업 책상 3 아래 보관함":"책상 아래 보관함","실험실 세척대":"싱크대(흄후드 옆)",
    "세척대 앞 용기":"싱크대 앞 용기","안쪽 창고 소형 냉장고":"물품 창고 소형 냉장고"
  };
  const label=key=>Object.hasOwn(names,key)?names[key]:String(key||"").replace(/^안쪽 창고 /,"물품 창고 안쪽 ");
  function sink(key){
    return key==="왼쪽 실험대"?"싱크대(왼쪽 실험대)":key==="오른쪽 실험대"?"싱크대(오른쪽 실험대)":"";
  }
  const parent=key=>faces.find(f=>sink(f.key)===key)?.key||key;
  const join=({key,side,part})=>[key,side,part].filter(Boolean).join(" · ");
  const address=p=>join({...p,key:label(p.key)});
  const places=faces.flatMap(f=>["",...f.parts].map(part=>({key:f.key,side:f.side,part,stop:0})));
  for(const c of cabinets)for(const part of ["",...c.parts])places.push({key:c.key,part,stop:0});
  for(const [key,stop] of [["냉동고 1",1],["냉동고 2",1],["흄후드",3],["노란 보관장",0]])places.push({key,stop});
  const unspace=s=>String(s||"").normalize("NFKC").replace(/[\s·]/g,"");
  const brown="갈색 유리 시약장", glass="유리 시약장";
  const cabinetNames=new Map();
  const cabinetKeys=[brown,glass];
  for(const key of cabinetKeys){
    for(const name of [key,label(key),label(key).slice(label(key).indexOf("시약장"))]){
      cabinetNames.set(unspace(name),key);
    }
  }
  // The old "hood" bucket contains two different cabinets. A specific new
  // address always takes precedence, even if the item is later renamed.
  function cabinetFor(item){
    const l=item.location;
    if(l.type==="greenhouse" || /온실/.test([l.major,l.label,l.group].join(" ")))return null;
    const detail=unspace(item.loc||""), group=unspace(l.label||"");
    const side=detail.match(/(좌측|우측|왼쪽|오른쪽)$/)?.[1]||"";
    const base=detail.slice(0,detail.length-side.length);
    let key=cabinetNames.get(base)||(!lookup.has(detail)&&cabinetNames.get(group));
    if(!key && group==="시료보관함(후드)" && base==="시약보관함" && item.name){
      key=/^(?:염산|hydrochloric\s*acid|hcl)(?=$|[\s(,./%\d-])/i.test(item.name.normalize("NFKC").trim())?glass:brown;
    }
    return key?{key,stop:key===brown?0:1,side}:null;
  }
  const lookup=new Map();
  for(const p of places){
    const face=faceFor(p.key,p.side);
    const old=face&&(face.dir?legacy:face.legacy)?.[face.parts.indexOf(p.part)];
    const keys=[p.key,label(p.key)];
    if(face?.dir)keys.push(label(p.key).replace("중앙 ",""));
    if(p.key==="흄후드")keys.push("흡후드");
    for(const key of keys)for(const part of old?[old,p.part]:[p.part])lookup.set(unspace(join({...p,key,part})),p);
  }
  function registerCopy({key,source,name,stop}){
    if(!source||!key.startsWith(source+" 복사본 ")||Object.hasOwn(names,key))return;
    names[key]=name||label(source)+" 복사본";
    for(const f of [...faces,...cabinets].filter(f=>f.key===source))copies.push({...f,key});
    const entries=places.filter(p=>p.key===source);
    for(const p of entries.length?entries:[{stop}]){
      const entry={...p,key};
      places.push(entry);
      for(const k of [key,label(key)])lookup.set(unspace(join({...entry,key:k})),entry);
    }
  }
  function match(item){
    if(item.location?.type==="greenhouse")return;
    const resolve=s=>lookup.get(unspace(s).replace(/(구역\d+)\([^()]*\)$/,"$1"));
    return resolve(item.loc)||resolve(item.location?.label);
  }
  const searchable=[...Object.keys(names),...new Set(faces.map(f=>f.key)),...cabinets.map(c=>c.key),
    "흄후드","스테인리스 냉장고",sink("왼쪽 실험대"),sink("오른쪽 실험대")];
  const keywords=key=>key==="창가 유리 수납장"?"비커 비커보관함 비커 보관장 유리기구 보관함":key==="흄후드"?"흡후드":"";
  return {faces,parts,faceFor,address,places,match,label,sink,parent,searchable,keywords,cabinetFor,cabinetKeys,registerCopy};
})();

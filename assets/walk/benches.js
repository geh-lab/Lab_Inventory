// Stable inventory addresses are independent of the names a user gives the equipment.
const labBenches = (() => {
  const faces=[
    {key:"왼쪽 실험대", side:"중앙 통로 쪽", x:2.7, dir:1},
    {key:"왼쪽 실험대", side:"벽 쪽", x:2.7, dir:-1},
    {key:"오른쪽 실험대", side:"중앙 통로 쪽", x:5.6, dir:-1},
    {key:"오른쪽 실험대", side:"냉장고 쪽", x:5.6, dir:1}
  ];
  const parts=["왼쪽 상단","오른쪽 상단","왼쪽 중단","오른쪽 중단","왼쪽 하단","오른쪽 하단","작업대"];
  const cabinets=[
    {key:"벽면 수납장",x:.4,y:4.01,z:2.13,width:3.96,height:1.2,cols:6,
      parts:["상단","중단","하단"].flatMap(row=>Array.from({length:6},(_,i)=>row+" "+(i+1)+"칸"))},
    {key:"작업 책상 3 아래 보관함",x:.5,y:5.55,z:.33,width:1.32,height:.65,cols:3,
      parts:["왼쪽 상자","가운데 상자","오른쪽 바구니"]}
  ];
  const faceFor=(key,side)=>faces.find(f=>f.key===key&&(!side||f.side===side))||cabinets.find(c=>c.key===key);
  const names={
    "냉동고 1":"디프리저 1","냉동고 2":"디프리저 2","냉동고 옆 장비":"디프리저 옆 장비",
    "유리문 냉장고":"4℃ 냉장고","유리 시약장":"유리 시약장(염산 등)","갈색 유리 시약장":"갈색 유리 시약장(염산 제외)",
    "실험실 철제 건조대":"외부 건조대","창가 유리 수납장":"유리기구 보관장",
    "작업 책상 3 아래 보관함":"책상 아래 보관함","실험실 세척대":"싱크대(흄후드 옆)",
    "세척대 앞 용기":"싱크대 앞 용기","안쪽 창고 소형 냉장고":"물품 창고 소형 냉장고"
  };
  const label=key=>names[key]||String(key||"").replace(/^안쪽 창고 /,"물품 창고 안쪽 ");
  function sink(key){
    return key==="왼쪽 실험대"?"싱크대(왼쪽 실험대)":key==="오른쪽 실험대"?"싱크대(오른쪽 실험대)":"";
  }
  const parent=key=>faces.find(f=>sink(f.key)===key)?.key||key;
  const address=({key,side,part})=>[key,side,part].filter(Boolean).join(" · ");
  const places=faces.flatMap(f=>["",...parts].map(part=>({key:f.key,side:f.side,part,stop:0})));
  for(const c of cabinets)for(const part of ["",...c.parts])places.push({key:c.key,part,stop:0});
  const unspace=s=>s.normalize("NFKC").replace(/[\s·]/g,"");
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
    let key=cabinetNames.get(base)||cabinetNames.get(group);
    if(!key && group==="시료보관함(후드)" && base==="시약보관함" && item.name){
      key=/^(?:염산|hydrochloric\s*acid|hcl)(?=$|[\s(,./%\d-])/i.test(item.name.normalize("NFKC").trim())?glass:brown;
    }
    return key?{key,stop:key===brown?0:1,side}:null;
  }
  const lookup=new Map();
  for(const p of places)for(const key of [p.key,label(p.key)])lookup.set(unspace(address({...p,key})),p);
  function match(item){
    return lookup.get(unspace(item.loc||""))||lookup.get(unspace(item.location.label));
  }
  const searchable=[...Object.keys(names),...new Set(faces.map(f=>f.key)),...cabinets.map(c=>c.key),
    "흄후드","스테인리스 냉장고",sink("왼쪽 실험대"),sink("오른쪽 실험대")];
  const keywords=key=>key==="창가 유리 수납장"?"비커 비커보관함 비커 보관장 유리기구 보관함":"";
  return {faces,parts,faceFor,address,places,match,label,sink,parent,searchable,keywords,cabinetFor,cabinetKeys};
})();

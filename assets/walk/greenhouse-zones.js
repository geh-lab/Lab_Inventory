// World coordinates (metres) for the 1동 floor plan and the fronts of storage units.
// Each key is also the stable location stored with an item, including after renaming.
const houseZones=(()=>{
  const buildings={1:"1동(Main)",2:"2동"};
  // Both outdoor views share the same geometry (zone 0), but not the same inventory.
  function sectionFor(stop){
    const building=[12,13,20,43,46,48,49,50].includes(stop)?2:1;
    const outdoor=[8,10,12,13,48,49,50,52,53].includes(stop);
    return {building,zone:outdoor?0:building,label:buildings[building]+" - "+(outdoor?"외부":"내부")};
  }
  // Camera IDs are also used by photos and walking routes. Keep them stable
  // while the public tour shows just one stop per numbered room, in order.
  const numberedRooms=[23,24,25,26,27,3,28,29,1].map((stop,i)=>({
    stop,name:(i+1)+"번방",goal:["2.91,13.36","2.93,16.21","2.93,19.15","2.77,23.60","3.91,27.93",
      "5.94,24.10","4.96,19.37","5.12,14.15","6.08,7.70"][i]
  }));
  function numbered(value){
    if(typeof value==="number")return numberedRooms.find(r=>r.stop===value);
    const n=String(value||"").match(/^\s*(?:온실[\s·-]*)?(?:1동(?:\(Main\))?[\s·-]*(?:내부[\s·-]*)?)?([1-9])\s*번\s*방(?!\s*(?:앞|옆|밖|으로|에서))/i);
    return n?numberedRooms[Number(n[1])-1]:undefined;
  }
  function tour(stops){
    return stops.flatMap(([name],i)=>i===23?numberedRooms.map(r=>r.stop):/번방/.test(name)?[]:[i]);
  }
  const rooms={
    0:[3.05,10.55,5.9,18.25], 4:[0,6.7,4.2,11.77],
    30:[4.2,0,7.84,4],32:[0,0,4.2,6.7],
    49:[9.86,29.08,16.64,31.12],52:[.82,-3.05,5.15,0],53:[-.1,29.31,7.91,31.83]
  };
  const zones=[];
  function add(stop,key,box,eye,members=[],front){
    const area=zones.filter(z=>z.stop===stop).length+1;
    const z={key,stop,box,eye,members:[key,...members],area};
    if(front){
      const [x,y,z0,angle,width,height,regions]=front;
      z.front={key,x,y,z:z0,angle,width,height,regions,parts:regions.map(r=>r[0]),members:z.members};
    }
    zones.push(z);
  }
  const white="복도 · 공구 걸이",pink="복도 · 9번방 옆 분홍 공구판";
  add(0,white,[3.27,10.89,4.13,11.66],[4.34,12.02,1.36,-139,0,70]);
  add(0,pink,[4.8,11.8,5.65,12.55],[4.56,11.42,1.42,41,0,74]);
  const hanger="복도 · 계량컵 걸이";
  add(0,hanger,[4.42,15.505,4.644,18.005],[3.39,16.755,1.48,90,0,78]);

  const shelf="사무실 · 용기 선반",sink="사무실 · 세척대",drawers="사무실 · 미니 냉장고와 부품 서랍장";
  // Front rectangles: name, left, top, right, bottom as fractions of the face.
  add(4,shelf,[1.91,11.05,2.91,11.71],[2.41,9.68,1.29,0,0,91],
    ["사무실 · 탁상용 서큘레이터","사무실 · 전기주전자와 컵 보관대","사무실 · 아래 선반 바구니와 상자"],
    [2.41,11.35,1.17,0,.99,2.24,[
      ["구역 1",0,0,1,.26],["구역 2",0,.26,1,.51],
      ["구역 3",0,.51,1,.75],["구역 4",0,.75,1,1]]]);
  add(4,sink,[.02,11.19,1.82,11.7],[.92,9.96,1.12,0,0,87],
    ["사무실 · 세척대 상부 정리함과 계량컵","사무실 · 2단 식기건조대와 컵","사무실 · 싱크 하부 바구니와 용기"],
    [.92,11.4,1.04,0,1.8,1.88,[
      ["상부 선반",0,-.16,1,.11],["식기건조대",.66,.38,1,.65],["싱크대 아래",.04,.67,1,1]]]);
  add(4,"사무실 · 공유기와 케이블 선반",[2.35,6.79,4.13,7.29],[3.24,8.82,1.5,180,0,62],["사무실 · 작업대"]);
  const leaf="사무실 · 보조대와 3단 서랍", desk="사무실 · 보조대 덮개와 빈 트레이", main="사무실 · 작업 테이블",cube="사무실 · 실험용 프레임";
  add(4,leaf,[.02,8.09,.57,8.64],[1.38,8.37,.66,-90,-14,61],[],
    [.55,8.348,.408,-90,.51,.76,[["구역 1",0,0,1,.24],["구역 2",0,.24,1,.495],["구역 3",0,.495,1,.75],["구역 4",0,.75,1,1]]]);
  add(4,drawers,[3.37,10.44,3.98,11.05],[3.08,10.06,.96,41,-5,49],[],
    [3.615,10.673,.868,41,.389,.31,Array.from({length:15},(_,i)=>{
      const r=Math.floor(i/3),c=i%3;
      return [(r+1)+"단 "+(c+1)+"칸",c/3,r/5,(c+1)/3,(r+1)/5];
    })]);
  add(4,main,[3.47,8.57,4.08,9.01],[2.48,8.78,.45,90,-7,56],[],
    [3.53,8.784,.365,90,.408,.682,[["구역 1",0,0,1,.46],["구역 2",0,.46,1,1]]]);
  add(4,"사무실 · 벽걸이 도구",[.03,9.9,.27,11.08],[1.05,10.49,1.45,-90,0,62]);
  add(4,desk,[.02,8.68,.66,10.27],[1.56,9.48,.44,-90,-6,66],[],
    [.62,9.47,.316,-90,1.53,.58,[["책상 아래",0,0,1,1]]]);
  // The cupboard and table base share one mesh. Keep separate selection areas.
  zones.at(-1).front.members=[desk,leaf];
  add(4,cube,[.01,6.75,1.87,7.88],[.94,9.05,1.67,180,25,80],[],
    [.935,7.76,2.55,180,1.83,.9,[["상단 선반",0,0,1,1]]]);
  // Match each red outline to a physical shelf edge. The top surface is
  // counted only where it was marked, and each shelf restarts at zone 1.
  function tiers(x,y,angle,width,levels){
    const height=levels[0]-levels.at(-1);
    const edge=z=>(levels[0]-z)/height;
    return [x,y,(levels[0]+levels.at(-1))/2,angle,width,height,
      levels.slice(1).map((z,i)=>["구역 "+(i+1),0,edge(levels[i]),1,edge(z)])];
  }
  const rack=[2.74,2.21,1.67,1.13,.585,.045];
  const contents={
    7:["배선 릴과 케이블 상자"],
    6:["흰 호스와 대형 포대","보관 용기와 포장 부품"],
    5:["조명 배선과 긴 LED 등기구 묶음"],
    4:["노란 공구 바구니와 드릴 케이스"]
  };
  for(let i=7;i>=4;i--){
    const y=i-1.3;
    add(32,"창고 · 오단 선반 0"+i,[3.35,y,4.15,y+1],[2.08,y+.5,1.27,90,-3,94],
      contents[i].map(k=>"창고 · "+k),tiers(3.35,y+.5,90,1,rack));
  }
  add(32,"창고 · 오단 선반 01",[2.91,0,4.15,.8],[3.52,2.1,1.23,180,-4,94],
    ["창고 · 남쪽 선반 공구함과 소형 자재","창고 · 말아 둔 차광막과 타공 보드"],tiers(3.53,.8,180,1.24,rack));
  add(32,"창고 · 창가 차광포와 단열판 더미",[.91,.02,2.91,.79],[1.93,2.37,1.61,180,-19,74],[],
    [1.91,.79,1.665,180,2,2.07,[]]);
  add(32,"창고 · 오단 선반 02",[.09,.06,.89,1.06],[2.27,.56,1.27,-90,-4,95],
    ["창고 · 부품함 두 개와 택배 상자","창고 · 스프레이 캔과 보관 용기","창고 · 백색 홈통과 스티로폼 묶음"],
    tiers(.89,.56,-90,1,rack.slice(1).map(z=>z+.02)));
  add(32,"창고 · 급수 탱크 상부 철제 선반",[.03,2.25,1.56,6.56],[2.74,4.4,1.74,-90,18,99],
    ["창고 · 흰색 급수 호스와 노란 전선 릴","창고 · 탱크 위 상자와 예비 호스"],tiers(1.56,4.406,-90,4.302,[2.67,2.04]));
  add(30,"현관 · 오단 선반 03",[6.9,.13,7.8,1.13],[5.58,.63,1.26,90,-4,94],[],
    tiers(7,.63,90,1,[2.56,...rack.slice(1)]));
  add(30,"현관 · 냉장고",[7.08,1.21,7.74,1.97],[5.65,1.59,1.22,90,-4,82],[],
    tiers(7.1,1.59,90,.756,[2.125,1.55,.81,.10]));
  // The source export combines three white racks and the first black one.
  // Keep its original key for the large white rack so old links still open.
  const store="야외 · 1동 앞 외부 창고 ";
  const racks=[store+"수납대",store+"흰 선반 2",store+"흰 선반 3",store+"검은 선반 1",store+"작업 선반"];
  add(52,racks[0],[2.86,-2.885,4.98,-2.195],[3.92,-.89,1.48,180,0,100],[],
    tiers(3.92,-2.195,180,2.12,[3.1,2.57,1.99,1.38,.745,.16]));
  add(52,racks[1],[1.635,-2.825,2.825,-2.235],[2.23,-.9,1.46,180,0,100],[],
    tiers(2.23,-2.235,180,1.19,[2.85,2.43,1.86,1.29,.72,.155]));
  add(52,racks[2],[.92,-1.73,1.6,-.215],[2.87,-1,1.45,-90,0,100],[],
    tiers(1.6,-.97,-90,1.48,[2.73,2.33,1.735,1.13,.65,.145]));
  add(52,racks[3],[1.64,-.684,3.56,-.124],[2.6,-2.08,1.26,0,0,88],[],
    tiers(2.6,-.684,0,1.92,[2.39,2.02,1.485,.995,.565,.135]));
  add(52,racks[4],[3.574,-.684,4.91,-.124],[4.24,-2.06,1.3,0,0,90],[],
    tiers(4.24,-.684,0,1.336,[2.53,2.11,1.555,1.07,.63,.19]));
  const names={
    ...Object.fromEntries(racks.map((k,i)=>[k,"앞 외부 창고 · "+(i<3?"흰 선반 "+(i+1):"검은 선반 "+(i-2))])),
    [white]:"중앙 복도 벽걸이 공구 거치대 2",[pink]:"중앙 복도 벽걸이 공구 거치대 1",[hanger]:"중앙 복도 행거",
    [drawers]:"사무실 · 부품 서랍장","사무실 · 공유기와 케이블 선반":"사무실 · 모니터 위 선반",
    [main]:"사무실 · 메인 책상 서랍","사무실 · 벽걸이 도구":"사무실 · 벽걸이 계량컵",
    [leaf]:"사무실 · 엽면적 측정기 서랍",[desk]:"사무실 · 엽면적 측정기 책상",[cube]:"사무실 · 식물 촬영 큐브 선반",
  };
  const label=k=>names[k]||k;
  const annex=k=>/^2동 · (태양 건조기|출구 · |뒤 외부 창고)/.test(k)?49:
    /^(Porch|야외 · 1동 (앞 외부 창고|접이식 의자|쓰레받기|노란 운반차|삽과|포개진|종이 상자|앞 검정|앞 적벽돌|외부 자재))/.test(k)?52:
    /^(Rear|야외 · (뒤창고|1동 (뒤편|접이식 사다리|손수레)))/.test(k)?53:0;
  const byKey=new Map(zones.map(z=>[z.key,z]));
  const byMesh=new Map(zones.flatMap(z=>z.members.map(k=>[k,z])));
  // Order follows the floor plan, not the source model's equipment numbers.
  const stockroom=zones.filter(z=>z.stop===32).map(z=>z.key);
  const rows=[stockroom.slice(0,4),stockroom.slice(4,7),stockroom.slice(7),
    racks.slice(0,2),[racks[2]],racks.slice(3)];
  const shelfRow=key=>rows.find(row=>row.includes(key));
  const shelfRows=stop=>rows.filter(row=>byKey.get(row[0]).stop===stop);
  const shelfName=key=>stockroom.includes(key)?"선반 "+byKey.get(key).area:"";
  // Unfold adjoining walls for the front view only; each column keeps its
  // own mesh orientation, dimensions and inventory key.
  function shelfStrip(key,visible){
    const row=shelfRow(key);
    if(!row)return;
    const columns=[],members=new Map();
    let width=0,top=0;
    for(const k of row){
      if(!visible(k))continue;
      const f=byKey.get(k).front;
      const column={front:f,left:width,title:shelfName(k)||label(k).split(" · ").at(-1)};
      columns.push(column);
      for(const member of f.members)members.set(member,column);
      width+=f.width;
      top=Math.max(top,f.z+f.height/2);
    }
    if(!columns.length)return;
    return {columns,members,width,top};
  }
  // Project a 3D hit into the same local coordinates as the front-view buttons.
  function hitLocation(key,hit){
    const zone=key===leaf && hit.y>8.69 ? byKey.get(desk) : byMesh.get(key);
    if(!zone || (key==="사무실 · 작업대"&&hit.z<1.37))return;
    const {front,stop}=zone;
    let part;
    if(front){
      const angle=front.angle*Math.PI/180;
      const u=.5+((hit.x-front.x)*Math.cos(angle)-(hit.y-front.y)*Math.sin(angle))/front.width;
      const v=.5-(hit.z-front.z)/front.height;
      part=front.regions.find(([,l,t,r,b])=>u>=l&&u<=r&&v>=t&&v<=b)?.[0];
    }
    return {key:zone.key,stop,part};
  }
  const places=zones.flatMap(({key,stop,front})=>["",...front?.parts||[]].map(part=>({key,stop,part})));
  const norm=s=>String(s||"").normalize("NFKC").replace(/[\s·]/g,"");
  const lookup=new Map();
  const oldNames={[white]:"복도 · 흰색 공구판",[pink]:"복도 · 9번방 옆 공구판",
    [main]:"사무실 · 작업 테이블 아래 서랍",[leaf]:"사무실 · 3단 서랍",[desk]:"사무실 · 보조대 아래 수납공간"};
  for(const p of places){
    const name=label(p.key);
    if(shelfName(p.key))lookup.set(norm("창고"+shelfName(p.key)+p.part),p);
    for(const k of [p.key,name,name.replace(/^사무실 · /,""),oldNames[p.key]].filter(Boolean))lookup.set(norm(k+p.part),p);
  }
  ["상단 · 선풍기","중상단 · 주전자와 컵","중하단 · 용기","하단 · 바구니와 상자"].forEach((part,i)=>{
    lookup.set(norm(shelf+part),lookup.get(norm(shelf+"구역 "+(i+1))));
  });
  for(const [alias,key,part] of [
    ["창고 · 오단 선반 02와 흰 상자","창고 · 오단 선반 02"],
    ["사무실 컴퓨터 선반","사무실 · 공유기와 케이블 선반"],
    ["사무실 싱크대 밑",sink,"싱크대 아래"],["사무실 싱크대 아래",sink,"싱크대 아래"],
    ["사무실 싱크대 옆",shelf],["사무실 냉장고 위",drawers]
  ])lookup.set(norm(alias),{key,stop:byKey.get(key).stop,part});
  function registerCopy({key,source,name,stop}){
    if(!source||!key.startsWith(source+" 복사본 ")||byKey.has(key))return;
    const base=byKey.get(source);
    if(!base&&!Number.isInteger(stop))return;
    names[key]=name||label(source)+" 복사본";
    const front=base?.front?{...base.front,key,members:[key]}:null;
    const z={...base,stop:base?.stop??stop,key,front,members:[key],area:null};
    byKey.set(key,z);byMesh.set(key,z);
    for(const part of ["",...front?.parts||[]]){
      const p={key,stop:z.stop,part};
      places.push(p);
      for(const k of [key,label(key)])lookup.set(norm(k+part),p);
    }
  }
  const resolve=s=>lookup.get(norm(s).replace(/^(온실)?(1동(?:\(Main\))?(?:내부|외부)?)?/i,"").replace(/(구역\d+)\([^()]*\)$/,"$1"));
  const explicit=i=>/^온실/.test(norm(i.loc))&&resolve(i.loc);
  function match(i){
    return resolve(i.loc)||resolve(i.location?.label);
  }
  return {rooms,zones,byKey,byMesh,annex,label,places,match,explicit,hitLocation,numbered,numberedRooms,tour,racks,registerCopy,buildings,sectionFor,shelfRow,shelfRows,shelfName,shelfStrip};
})();

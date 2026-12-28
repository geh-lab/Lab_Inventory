// Spark only extracts intent. Lookups, disambiguation and proposals stay here.
// The assistant has no database write path: the normal item form owns saving.
const inventoryAssistant=(()=>{
  const byId=id=>document.getElementById(id);
  const norm=s=>searchKey(s||"").replace(/[\s·]/g,"");
  const acid=/^(염산|hydrochloricacid|hcl)$/;
  const clean=s=>s.trim().replace(/[?.!。]+$/u,"").trim();
  const stripParticle=s=>clean(s).replace(/(?:을|를|은|는|이|가|의)$/u,"").trim();
  const qtyPattern=/(?:^|[^\d.,+\-])(\d{1,6})\s*(?:개|병|통|팩|세트|박스)/g;
  const relative=/증가|감소|추가로|더\s*(?:샀|추가)|늘[려리]|줄[여이]|남기고|썼|사용했|빼|차감|더해|증감|입고|출고|차이/;
  const fieldNames={location:"위치",quantity:"수량",newName:"이름"};

  function find(query){
    const q=norm(query);
    if(!q)return [];
    const items=getItems();
    const cabinet=labBenches.cabinetFor({location:{label:""},loc:query});
    if(cabinet)return items.filter(i=>i.place.key===cabinet.key);
    const byName=items.filter(i=>{
      const name=norm(i.name);
      return name.includes(q) || (acid.test(q)&&acid.test(name));
    });
    if(byName.length)return byName.sort((a,b)=>Number(norm(b.name)===q)-Number(norm(a.name)===q));
    return items.filter(i=>norm(i.address).includes(q) || norm(i.searchText).includes(q));
  }

  function destinations(input){
    const q=norm(input);
    if(!q)return [];
    const available=getAllLocationsFromData().filter(l=>!spaces.retired(l)&&!l.hidden);
    const choices=[];
    const add=(locationId,detail,aliases=[])=>{
      const location=available.find(l=>l.id===locationId);
      if(!location)return;
      const label=detail?location.label+" · "+detail:location.label;
      const names=[label,detail,...aliases].filter(Boolean).map(norm);
      const exact=names.includes(q);
      if(exact || (!detail && names.some(n=>n.includes(q)))){
        choices.push({locationId,detail,label,exact});
      }
    };
    for(const l of available)add(l.id,"",[l.major+l.label]);
    for(const key of new Set(labBenches.searchable)){
      const label=labBenches.label(key);
      add("lab",label,[key,label.replace(/^(갈색 )?유리 /,"")]);
    }
    for(const source of [labBenches,houseZones]){
      for(const place of source.places){
        const id=source===labBenches?"lab":place.stop===32?"greenhouse-storage":"greenhouse";
        const detail=labBenches.address({...place,key:source.label(place.key)});
        add(id,detail,[labBenches.address(place)]);
      }
    }
    const exact=choices.filter(c=>c.exact);
    return Array.from(new Map((exact.length?exact:choices).map(c=>[c.locationId+"/"+c.detail,c])).values());
  }

  function interpret(input,model=null){
    const text=clean(input.normalize("NFKC"));
    if(/삭제|지워|없애|폐기|취소해/.test(text))return {action:"unknown"};
    const literal=value=>typeof value==="string" && value.trim() && norm(text).includes(norm(value)) ? value.trim() : null;
    const add=/새\s*물품|신규|등록|새로\s*추가|추가해|추가$/;
    const edit=/옮[겼긴겨길기]|이동|바[꿔꾸꾼뀌뀐]|변경|수정|정정|달라졌|갱신|고쳐|뒀|두었|보관했|조정|배치했/;
    const quantities=[...text.matchAll(qtyPattern)].map(m=>Number(m[1]));
    const number=text.match(/(?:수량|총)\s*(?:은|을|이|:)?\s*(\d{1,6})(?:\s*(?:으로|로|$))/);
    const quantity=relative.test(text) || quantities.length>1 ? null : (quantities[0]??(number?Number(number[1]):null));
    const action=add.test(text) && !relative.test(text)?"add":
      edit.test(text)||relative.test(text)||(/수량/.test(text)&&quantity!==null)?"edit":
      ["edit","add","search","unknown"].includes(model?.action)?model.action:"search";

    const rename=text.match(/(?:이름|제품명|물품명|명칭)(?:을|를|은|:)?\s*(.+?)(?:으로|로)\s*(?:바|변경|수정|고쳐)/);
    const newName=rename?.[1]?.trim()||literal(model?.newName);
    let location=literal(model?.location);
    const move=!newName && text.match(/^(.+?)(?:[을를]\s*|\s+(?:위치(?:를)?\s+)?)(.+?)(?:으로|로|에)\s*(?:옮|이동|바|변경|뒀|두었|보관|배치|수정)/);
    if(!location && move && !/\d+\s*(?:개|병|통|팩|세트|박스)|수량/.test(move[2]))location=move[2].trim();
    const contents=text.match(/^(.+?)에(?:는)?\s*(?:뭐|무엇|어떤|있는|보관된)/);
    let query=literal(model?.query)||contents?.[1];
    if(!query){
      const prefix=move?.[1]||text.replace(/^(?:새\s*물품|물품|신규)\s*/,"")
        .split(/\s*(?:어디|어딨|어느|몇\s*개|[찾]아|위치|장소|수량|이름|명칭|제품명|물품명|알려|검색|등록|옮[겨겼기]|이동|변경|수정|추가해|바꿔|고쳐|갱신|정정)/)[0]
        .replace(/\s*\d+\s*(개|병|통|팩|세트|박스)(?:로|으로)?.*$/,"").trim();
      query=prefix && getItems().some(i=>norm(i.name)===norm(prefix))?prefix:stripParticle(prefix);
    }
    if(/^(수량|위치|이름|명칭|장소|제품명|이거|그거)$/.test(query))query="";
    const field=/수량|몇\s*개/.test(text)||relative.test(text)?"quantity":/이름|제품명|물품명|명칭/.test(text)?"newName":
      /위치|이동|옮|보관|배치|장소/.test(text)?"location":null;
    return {action,query,quantity,location,newName,field};
  }

  let thread,input,mode,request,waiting,selected;
  let actions=[];
  function node(tag,cls,text){
    const el=document.createElement(tag);
    el.className=cls;
    if(text!=null)el.textContent=text;
    return el;
  }
  function say(text,cls="reply"){
    const line=node("p","assistant-"+cls,text);
    thread.append(line);
    return line;
  }
  function next(){
    for(const button of actions)button.disabled=true;
    actions=[];
    waiting=null;
  }
  function reveal(){
    thread.scrollTop=thread.scrollHeight;
    input.focus({preventScroll:true});
  }
  function button(parent,label,fn,primary=false){
    const el=node("button",primary?"btn primary":"btn ghost",label);
    el.type="button";
    el.addEventListener("click",()=>{
      if(el.disabled||request)return;
      next();
      fn();
      if(byId("assistantModal").classList.contains("open"))reveal();
    });
    actions.push(el);
    parent.append(el);
  }
  function choices(){
    const group=node("div","assistant-choices");
    thread.append(group);
    return group;
  }
  function access(){
    if(canEdit())return true;
    say("수정과 사진 등록은 편집 권한이 있는 관리자 계정으로 로그인해 주세요. 위치와 수량은 바로 조회할 수 있어요.");
    return false;
  }
  function current(item){
    if(!inventoryLoaded || !settingsLoaded || (item&&!itemUnchanged(item))){
      say("재고나 위치 정보가 바뀌었거나 불러오는 중이에요. 잠시 후 다시 검색해 주세요.");
      selected=null;
      return false;
    }
    return true;
  }
  function review(item,preset,summary){
    if(!access()||!current(item))return;
    closeModal("assistantModal");
    openItemModal(item,{...preset,review:{uid:currentUser.uid,summary}});
  }
  function showItem(item){
    const card=node("div","assistant-item");
    card.append(node("strong","",item.name+" · "+item.qty.toLocaleString()+"개"),node("span","",item.address));
    thread.append(card);
    const group=node("div","assistant-choices");
    card.append(group);
    return group;
  }

  function askField(item,field,draft={}){
    if(!access()||!current(item))return;
    selected=item;
    if(!field){
      say(item.name+"의 어떤 정보를 바꿀까요?");
      const group=choices();
      for(const [key,label] of Object.entries(fieldNames))button(group,label,()=>askField(item,key));
      waiting={item,draft,field:"choose"};
      return;
    }
    const questions={
      quantity:"변경 후 총수량은 몇 개인가요? 숫자로 알려 주세요.",
      location:"어디로 옮겼나요? 등록된 장소나 장비 이름을 알려 주세요.",
      newName:"새 물품명을 정확히 입력해 주세요."
    };
    say(item.name+" · "+questions[field]);
    waiting={item,draft,field};
  }

  function propose(item,draft,destination){
    if(!access()||!current(item))return;
    selected=item;
    const {quantity,location,newName,field}=draft;
    if(location && !destination){
      const matches=destinations(location);
      if(matches.length===1&&matches[0].exact)destination=matches[0];
      else{
        say(matches.length?"어느 보관 장소인가요?":"‘"+location+"’과 일치하는 보관 장소를 찾지 못했어요.");
        const group=choices();
        for(const dest of matches.slice(0,8))button(group,dest.label,()=>propose(item,draft,dest));
        button(group,"양식에서 직접 선택",()=>review(item,{},"보관 장소와 세부 위치를 직접 선택해 주세요."));
        askField(item,"location",draft);
        return;
      }
    }
    const preset={},changes=[];
    if(destination){
      preset.locationId=destination.locationId;
      preset.detail=destination.detail;
      changes.push("위치: "+item.address+" → "+destination.label);
    }
    if(quantity!=null){
      preset.qty=quantity;
      changes.push("수량: "+item.qty+"개 → "+quantity+"개");
    }
    if(newName){
      preset.name=newName;
      changes.push("이름: "+item.name+" → "+newName);
    }
    if(!changes.length){askField(item,field,draft);return}
    const summary=changes.join("\n");
    say(item.name+" 수정 제안\n"+summary+"\n아직 저장되지 않았어요.");
    const group=choices();
    button(group,"수정안 검토",()=>review(item,preset,summary),true);
    button(group,"다시 입력",()=>askField(item));
    button(group,"취소",reset);
  }

  function register(draft={}){
    if(!access()||!current())return;
    const preset={name:draft.query||"",qty:draft.quantity??1};
    const places=destinations(draft.location);
    if(places.length===1&&places[0].exact){
      preset.locationId=places[0].locationId;
      preset.detail=places[0].detail;
    }
    review(null,preset,"직접 사진을 선택하고 이름, 수량, 보관 장소를 확인해 주세요.");
  }
  function results(items,draft,start=0){
    const editing=draft.action==="edit";
    if(!start)say(items.length+"건을 찾았어요."+(editing?" 수정할 물품을 하나 선택해 주세요.":""));
    const page=items.slice(start,start+5);
    for(const item of page){
      const group=showItem(item);
      if(!spaces.retired(item.location)){
        button(group,"지도에서 보기",()=>{
          if(!current(item))return;
          closeModal("assistantModal");
          setView("map");
          window.scrollTo(0,0);
          spaces.openLocation(item.location,item.loc,item.refKey);
        });
      }
      button(group,"상세 보기",()=>{
        if(!current(item))return;
        closeModal("assistantModal");
        openItemModal(item);
      });
      if(canEdit())button(group,editing?"이 물품 선택":"수정 제안",()=>propose(item,editing?draft:{}),editing);
    }
    const after=start+page.length;
    if(after<items.length)button(choices(),"다음 결과 보기",()=>results(items,draft,after));
  }
  function handle(draft){
    if(draft.action==="unknown"){
      say("물품 위치·수량을 묻거나 변경할 내용을 알려 주세요. 대화에서 삭제할 수는 없어요.");
      return;
    }
    if(draft.action==="add"){register(draft);return}
    const edit=draft.action==="edit";
    if(edit&&!access())return;
    if(!draft.query){
      if(edit && selected){propose(selected,draft);return}
      waiting={field:"query",draft};
      say("어떤 물품인가요? 물품명을 알려 주세요.");
      return;
    }
    const items=find(draft.query);
    selected=items.length===1?items[0]:null;
    if(!items.length){
      say("‘"+draft.query+"’에 해당하는 재고를 찾지 못했어요. 제품 라벨에 적힌 이름으로 다시 찾아보세요.");
      if(canEdit())button(choices(),"사진으로 새 물품 등록",()=>register({query:draft.query}));
      return;
    }
    if(edit&&selected)propose(selected,draft);
    else results(items,draft);
  }

  function answer(prompt,text){
    const {item,draft,field}=prompt;
    if(field==="query"){handle({...draft,query:clean(text)});return}
    if(!access()||!current(item))return;
    if(field==="choose"){
      const change=interpret(text);
      const key=Object.keys(fieldNames).find(k=>fieldNames[k]===text);
      if(key)askField(item,key);
      else if(change.quantity!=null||change.location||change.newName)propose(item,change);
      else if(destinations(text).length)propose(item,{location:text});
      else askField(item,change.field);
      return;
    }
    let value=clean(text);
    if(field==="quantity"){
      const total=value.match(/^(?:총\s*|수량\s*)?(\d{1,6})\s*(?:개|병|통|세트|팩|박스)?$/);
      if(!total){askField(item,field,draft);return}
      value=Number(total[1]);
    }else if(field==="location"){
      value=value.replace(/(?:으로|로|에)\s*(?:옮겼.*|이동.*|변경.*|뒀.*)?$/,"");
    }else if(!value||value.length>160){
      say("이름은 160자 이내로 입력해 주세요.");
      askField(item,field,draft);
      return;
    }
    propose(item,{...draft,[field]:value});
  }

  async function askSpark(text,signal){
    // On a static host or before Spark is configured, no question or token
    // needs to leave the device. Only the empty HEAD probe is sent.
    const probe=await fetch("/api/inventory",{method:"HEAD",signal,redirect:"error",cache:"no-store"});
    if(probe.status!==204)return null;
    const token=await currentUser.getIdToken();
    const response=await fetch("/api/inventory",{
      method:"POST",signal,redirect:"error",
      headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({message:text})
    });
    if(!response.ok)throw new Error("offline");
    const data=await response.json();
    if(!["add","edit","search","unknown"].includes(data?.action))throw new Error("invalid");
    return data;
  }

  function busy(on){
    byId("assistantSend").disabled=on;
    input.readOnly=on;
    thread.setAttribute("aria-busy",String(on));
  }
  async function submit(event){
    event.preventDefault();
    const text=input.value.trim();
    if(!text||request)return;
    if(/^(취소|그만|새 대화|초기화)$/.test(text)){reset();return}
    const prompt=waiting;
    next();
    input.value="";
    say(text,"mine");
    reveal();
    if(!inventoryLoaded||!settingsLoaded){
      say("재고와 장소를 불러온 뒤 다시 시도해 주세요.");
    }else if(prompt){
      answer(prompt,text);
    }else{
      let model=null;
      if(currentUser){
        const user=currentUser;
        const task=request=new AbortController();
        const timer=setTimeout(()=>task.abort(),22000);
        mode.textContent="질문을 확인하고 있어요…";
        busy(true);
        try{
          model=await askSpark(text,task.signal);
        }catch{
          // Keep the same read-only inventory lookup when Spark is unavailable.
        }finally{
          clearTimeout(timer);
        }
        if(task!==request||currentUser!==user)return;
        request=null;
        busy(false);
        mode.textContent=model?"GEH Lab AI · 재고 조회":"기본 검색 · AI 미연결";
      }
      handle(interpret(text,model));
    }
    if(byId("assistantModal").classList.contains("open"))reveal();
  }

  function clear(){
    request?.abort();
    request=null;
    selected=null;
    next();
    input.value="";
    busy(false);
    thread.replaceChildren();
  }
  function reset(){
    clear();
    mode.textContent=currentUser?"로그인됨 · "+(canEdit()?"편집 가능":"읽기 전용"):"기본 검색 · 읽기 전용";
    byId("assistantNotice").textContent=currentUser?"AI 연결 시 입력한 질문만 보냅니다. 사진은 보내지 않습니다.":"로그인 없이도 물품 위치와 수량을 확인할 수 있습니다.";
    say("어떤 물품을 찾으세요?","title");
    say("이름을 입력하면 보관 위치와 수량을 찾아드려요.");
    const group=choices();
    button(group,"염산 어디 있어?",()=>{input.value="염산 어디 있어?";byId("assistantForm").requestSubmit()});
    if(canEdit()){
      button(group,"물품 수정",()=>handle({action:"edit"}));
      button(group,"사진으로 등록",()=>register(),true);
    }else say("변경과 등록은 관리자만 할 수 있습니다.","note");
    if(byId("assistantModal").classList.contains("open"))reveal();
  }
  function init(){
    thread=byId("assistantThread");
    input=byId("assistantText");
    mode=byId("assistantMode");
    byId("assistantOpen").addEventListener("click",()=>{
      reset();
      openModal("assistantModal",{initialFocus:input});
    });
    byId("assistantReset").addEventListener("click",reset);
    byId("assistantForm").addEventListener("submit",submit);
  }
  return {init,reset,clear,interpret,find,destinations};
})();

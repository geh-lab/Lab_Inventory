"use strict";
const {createHmac,randomInt,randomUUID,timingSafeEqual}=require("node:crypto");
const {matchMember}=require("./member");
function digest(secret,value){
  return createHmac("sha256",secret).update(value).digest("hex");
}
function createEmail({clock=Date.now,roster,secret,transact,deliver,issue}){
  return async body=>{
    const invalid={error:"code"};
    if(!secret||secret.length<32)throw Error("config");
    if(!body||typeof body!=="object"||Object.keys(body).some(k=>!["family","given","email","code"].includes(k)))return invalid;
    const {family,given,email,code}=body;
    if(![family,given].every(s=>typeof s==="string"&&s.trim()&&s.length<=80)||
      typeof email!=="string"||email.length>254||!/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)||
      code!==undefined&&(typeof code!=="string"||!/^\d{6}$/.test(code)))return invalid;
    const address=email.toLowerCase();
    const hash=digest(secret,address),path="mailChallenges/"+hash;
    const member=matchMember(await roster(),{mail:true,name:family+" "+given,email:address});
    if(!code){
      const now=clock(),receipt={seconds:120};
      if(!member)return receipt;
      const pin=String(randomInt(1000000)).padStart(6,"0"),nonce=randomUUID();
      const accepted=await transact(path,old=>{
        if(old?.sent>now-60000)return;
        const count=old?.start>now-3600000?old.count+1:1;
        if(count>5)return;
        return {nonce,proof:digest(secret,nonce+pin),attempts:0,sent:now,start:count===1?now:old.start,count};
      });
      if(accepted)await deliver(address,pin);
      return receipt;
    }
    if(!member)return invalid;
    let verified=false;
    const done=await transact(path,old=>{
      verified=false;
      if(!old?.proof||old.sent+120000<=clock()||old.attempts>=5)return;
      verified=timingSafeEqual(Buffer.from(old.proof),Buffer.from(digest(secret,old.nonce+code)));
      return {...old,attempts:old.attempts+1,proof:verified?null:old.proof};
    });
    return done&&verified?issue(member,hash):invalid;
  };
}
module.exports={digest,createEmail};

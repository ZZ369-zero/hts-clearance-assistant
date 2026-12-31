import { flagGroups, noticesFor } from "../public/flag-evidence.js";

// Do not accept a page merely because the agency name or flag appeared somewhere.
export function checkBulletin(notice, html) {
  const text = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi," ")
    .replace(/<[^>]*>/g,"").replace(/&(?:nbsp|ldquo|rdquo|#160|#8220|#8221);/gi," ")
    .replace(/[\s“”"]/g,"").toUpperCase();
  if (!text.includes("CSMS#"+notice.id)) throw Error("Wrong CBP bulletin");
  if (!notice.groups.length) {
    const marker = notice.id==="68290408" ?
      "EPAREMOVED8EP5ANDEP7FLAGS,ADDED19EP5ANDEP7FLAGS,ANDADDED1EP6TARIFFFLAG." :
      "EP1,EP3,EP5,ANDEP7";
    if (!text.includes("EPA") || !text.includes(marker)) throw Error("EPA flag statement missing");
    return [];
  }
  const result = [];
  for (const [from,flag,keys] of notice.groups) {
    const marker = notice.id==="65047297" ? "FDATARIFFFLAGWASUPDATEDFROM"+from+"TO"+flag :
      from ? from+"WAS"+(notice.id==="68290408"?"ALSO":"")+"CHANGEDTO"+flag :
      "("+flag+")WASADDEDTO";
    const section = text.split(marker);
    if (section.length!==2) throw Error("Missing or ambiguous CBP flag change");
    const chunk = section[1].split(/THEFDATARIFFFLAG|QUESTIONSORCONCERNS|FORQUESTIONS/)[0];
    const listed = [...chunk.matchAll(/HTS(\d{4})\.(\d{2})\.(\d{4})(?!\d)/g)].map(m=>m[1]+m[2]+m[3]);
    if (listed.join(" ")!==keys) throw Error("CBP HTS references changed");
    for (const code of listed) result.push({id:notice.id,code,flag});
  }
  return result;
}

async function readBulletin(n) {
  const r = await fetch(n.url,{signal:AbortSignal.timeout(16000)});
  if (!r.ok || new URL(r.url).hostname!=="content.govdelivery.com") throw Error("CBP bulletin unavailable");
  return r.text();
}

export async function compareBulletins(id,data,active,load=readBulletin) {
  const notices = noticesFor(id);
  const checked = await Promise.all(notices.map(async n=>{
    try {
      const samples = checkBulletin(n,await load(n)).map(item=>{
        const listed = data.codes[item.code]?.map(row=>row.flag) || [];
        const status = !active.has(item.code) ? "historical" : listed.length===1 && listed[0]===item.flag ? "agrees" : "different";
        return {...item,listed,status};
      });
      return {id:n.id,samples};
    } catch (error) {
      console.warn("CBP bulletin check failed",n.id,error.message.slice(0,120));
      return {id:n.id,failed:true,samples:[]};
    }
  }));
  const sourceHashes = Object.fromEntries(flagGroups[id].map(flag=>[flag,data.flags?.[flag]?.sha256]));
  return {sourceGeneratedAt:data.generatedAt, sourceHashes, bulletinIds:checked.filter(x=>!x.failed).map(x=>x.id),
    failedBulletins:checked.filter(x=>x.failed).map(x=>x.id), samples:checked.flatMap(x=>x.samples)};
}

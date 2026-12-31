import { instructions } from "./cbp-instructions.js?v=20261231-14";

const hour=3600000;
const reasons = {
  inactive:"CBP 已将指令标为停用",
  missing:"原指令未在公开有效记录中唯一匹配",
  newer:"发现同日或后续指令，需核对执行范围",
  changed:"指令正文、日期或状态发生变化",
  unavailable:"本次未能完整核实 CBP 数据",
  mismatch:"指令版本与核查记录不一致",
  stale:"超过 36 小时未核实 CBP 指令",
  due:"超过 18 小时未复核，请留意后续变动"
};

function stamp(value) {
  return typeof value==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString()===value.replace("Z",".000Z") ? Date.parse(value) : NaN;
}

// The public status file can withhold a reviewed table but cannot supply a rate.
export function checkInstruction(id, monitor, now=Date.now()) {
  const pin=instructions[id], item=monitor?.cases?.[id];
  const attempted=stamp(monitor?.attemptedAt), verified=stamp(item?.verifiedAt);
  const result={id,message:pin.number};
  let status;
  if (!item || !Number.isFinite(attempted) || attempted>now+5*60000) status="unavailable";
  else if (item.revision!==pin.revision || item.message!==pin.number) status="mismatch";
  else if (item.status!=="ok") {
    status=["inactive","missing","newer","changed"].includes(item.status) ? item.status : "unavailable";
    if ((status==="newer" || (pin.scopeRuling && item.related===pin.scopeRuling.number)) &&
        /^\d{7}$/.test(item.related)) result.related=String(item.related);
    if (item.retryFailed===true) result.retryFailed=true;
  } else if (verified!==attempted) status="unavailable";
  else status=now-verified>=36*hour ? "stale" : now-verified>=18*hour ? "due" : "ok";
  if (verified<=attempted && attempted<=now+5*60000 && item?.revision===pin.revision && item.message===pin.number)
    result.verifiedAt=item.verifiedAt;
  result.status=status;
  result.blocked=!["ok","due"].includes(status);
  if (status!=="ok") result.reason=(result.related && result.related===pin.scopeRuling?.number ?
    "关联范围裁定待复核" : reasons[status]) + (result.related ? "（消息 "+result.related+"）" : "") +
    (result.retryFailed ? "，本轮复查未完成" : "");
  return result;
}

export function cbpSummary(monitor,now=Date.now()) {
  const rows=Object.keys(instructions).map(id=>checkInstruction(id,monitor,now));
  const alerts=rows.filter(r=>r.status!=="ok");
  const attempted=stamp(monitor?.attemptedAt);
  return {total:rows.length, passed:rows.length-alerts.length, blocked:alerts.filter(r=>r.blocked).length,
    attemptedAt:Number.isFinite(attempted) && attempted<=now+5*60000 ? monitor.attemptedAt : "",alerts};
}

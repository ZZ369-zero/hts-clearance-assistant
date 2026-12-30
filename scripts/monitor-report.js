import { duration, period, slot } from "./monitor-cycle.js";

const labels = {
  htsStatus:"HTS 普通税率",chapter99:"Chapter 99 附加税",chinaTariffs301:"301 对华映射",
  policyRules:"官方政策监控",forcedLabor301:"新 301",forcedLaborExemptions:"新 301 排除",
  section122:"Section 122 历史表",section232:"Section 232",cotton:"棉花评估费",
  adcvdOfficial:"AD/CVD 官方案件",adcvdLocal:"AD/CVD 基础库",epaFlags:"EPA 标记",
  fdaFlags:"FDA 标记",translations:"中文翻译"
};
const esc = s => String(s??"").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const time = n => n ? new Date(n).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}) : "—";

export function stats(start,now,events,reviews) {
  const planned = Math.min(duration/period, Math.max(0,slot(start,now)+1));
  const completed = new Set(events.map(e=>slot(start,e.now))).size;
  const read = events.filter(e=>!e.failedProbe).length;
  const incidents = events.flatMap(e=>e.opened.map(id=>e.now+"/"+id));
  const reviewed = key=>incidents.filter(id=>reviews[key]?.includes(id)).length;
  return {planned,completed,missing:Math.max(0,planned-completed),read,incidents:incidents.length,
    falsePositive:reviewed("falsePositive"), confirmed:reviewed("confirmed"),
    missed:reviews.missed?.length||0};
}

export function report(config,state,events,reviews,now) {
  const {start} = config, finished = now >= start+duration;
  const t = stats(start,now,events,reviews), last = events.at(-1);
  const alerts = Object.entries(state.alerts||{});
  const title = finished ? "试运行结束" : alerts.length ? "发现异常" : !last ? "等待首检" : last.waiting ? "等待发布核对" : "监测中";
  const blocks = [["已覆盖日 / 计划日", t.completed+" / "+t.planned],["未覆盖日",t.missing],
    ["成功读取次数",t.read],["新增异常事件",t.incidents],["当前报警",alerts.length]];
  const history = events.filter(e=>e.opened.length||e.closed.length).slice(-40).reverse();
  return '<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    (finished ? "" : '<meta http-equiv="refresh" content="86400">') +
    '<title>HTS 独立监测 · 七天试运行</title><style>body{font:15px/1.6 system-ui,"Microsoft YaHei";max-width:1080px;margin:36px auto;padding:0 16px;background:#f3f7fa;color:#173550}h1{font-size:26px}h2{font-size:18px;margin-top:26px}section{display:flex;flex-wrap:wrap;gap:10px}article,table{background:white;border-radius:10px}article{padding:12px 18px;flex:auto}b{display:block;font-size:23px}table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #e2ebf1;text-align:left}th{background:#e2eaf4}p,small{color:#49657d}div{overflow:auto}aside{padding:12px;background:#fdebe5;margin:6px 0;overflow-wrap:anywhere}.alert,aside{color:#ac3523}.ok{color:#087459}.review{color:#995500}li{overflow-wrap:anywhere}</style>' +
    '<small>本地只读 · 北京时间 · 每天静默复查一次</small><h1>HTS 独立监测　'+title+'</h1><p>'+
    time(start)+' 至 '+time(start+duration)+'　最近检查 '+time(last?.now)+'</p><section>'+
    blocks.map(([k,v])=>'<article>'+k+'<b>'+v+'</b></article>').join("")+'</section>'+
    (state.reminder ? '<p class="review">'+esc(state.reminder)+'</p>' : '')+
    alerts.map(([id,text])=>'<aside>'+esc(id)+'　'+esc(text)+'</aside>').join("")+
    '<p>正式站 '+esc(last?.release || "未知")+'　USITC '+esc(last?.official || "未知")+'　最近通过发布复验 '+time(state.verifiedAt)+
    (state.verifiedRun ? '　<a href="https://github.com/ZZ369-zero/hts-clearance-assistant/actions/runs/'+encodeURIComponent(state.verifiedRun)+'">查看工作流</a>' : "")+'</p>'+
    '<h2>数据源检查</h2><p>第 99 章最近完成比对 '+time(state.lastChapter)+'　最近完整数据核验 '+time(state.lastDeep)+
    '。待核项保留来源局限或待审提示。税率变化须人工判断。</p><div><table><tr><th>来源</th><th>状态</th><th>记录数</th><th>上次检查</th><th>情况说明</th></tr>'+
    (state.feeds||[]).map(f=>'<tr><td>'+esc(labels[f.id])+'</td><td class="'+f.level+'">'+
      ({ok:"正常",review:"待核",alert:"异常"})[f.level]+'</td><td>'+esc(f.count)+'</td><td>'+time(f.checkedAt)+'</td><td>'+
      esc([...f.reasons,...f.notes].join(" · ") || "检查通过")+'</td></tr>').join("")+
    '</table></div><h2>复核记录</h2><p>确认异常 '+t.confirmed+'　已标注误报 '+t.falsePositive+
    '　未判定 '+(t.incidents-t.falsePositive-t.confirmed)+'　另行发现漏报 '+t.missed+
    '。未经独立复核，不能推定误报或漏报为零。缺测时段不作正常计算。</p>'+
    '<h2>最近异常与恢复</h2><ol>'+history.map(e=>'<li>'+time(e.now)+'　'+esc([
      ...e.opened.map(k=>e.now+"/"+k+" "+e.alerts[k]),...e.closed.map(k=>k+" 已解除")].join(" · "))+'</li>').join("")+
    '</ol><p>按试运行起点每 24 小时计一个复查日，切换前的历史检查仍计入读取次数。完整记录保存在 events.jsonl。数据检测覆盖发布清单与抽取文件，未逐项作法律认定。</p></html>';
}

// A bounded local trial. This entry point has no workflow write operation.
import { appendFileSync, existsSync, readFileSync,
  renameSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { live } from "./hts-watchdog.js";
import { checkPublished, prepareRuntime, rates } from "./monitor-snapshot.js";
import { cycle, due, duration, slot } from "./monitor-cycle.js";
import { report, stats } from "./monitor-report.js";

const root = fileURLToPath(new URL("../",import.meta.url));
const dir = resolve(".tools","monitor-7d");
const runtime = join(dir,"runtime");
const file = name=>join(dir,name);
const read = name=>JSON.parse(readFileSync(file(name),"utf8"));
function save(name,content) {
  const temp = file(name+"."+process.pid+".tmp");
  writeFileSync(temp,typeof content==="string"?content:JSON.stringify(content));
  renameSync(temp,file(name));
}

function init() {
  if (existsSync(file("config.json"))) throw Error("试运行已存在，禁止覆盖");
  prepareRuntime(runtime);
  const local = name=>JSON.parse(readFileSync(join(root,"public","data",name+".json"),"utf8"));
  save("baseline.json",rates(local));
  save("reviews.json",{confirmed:[],falsePositive:[],missed:[]});
  save("state.json",{});
  save("events.jsonl","");
  const start = Date.now();
  save("config.json",{start, end:start+duration, baselineAt:local("manifest").generatedAt,
    gh:process.env.HTS_MONITOR_GH});
  console.log("Read-only trial",new Date(start),new Date(start+duration));
}

function notify(event) {
  if (process.platform !== "win32" || !(event.opened.length || event.closed.length)) return;
  const text = [...event.opened.map(id=>id+" "+event.alerts[id]),...event.closed.map(id=>id+" 已解除")].join("，");
  try {
    const ps = [
      "Add-Type -AssemblyName System.Windows.Forms",
      "$icon = New-Object System.Windows.Forms.NotifyIcon",
      "$icon.Icon = [System.Drawing.SystemIcons]::Information",
      "$icon.Visible = $true",
      "try { $icon.ShowBalloonTip(6000,'HTS Monitor',$env:HTS_MESSAGE,[System.Windows.Forms.ToolTipIcon]::Info); Start-Sleep -Seconds 7 } finally { $icon.Dispose() }"
    ].join("; ");
    execFileSync("powershell.exe",["-NoProfile","-NonInteractive","-Command",ps],{
      env:{...process.env,HTS_MESSAGE:text.slice(0,220)},timeout:15000,windowsHide:true,stdio:"pipe"});
    event.notice = "requested";
  } catch { event.notice = "unavailable"; }
}

async function run() {
  const arg = process.argv[2];
  if (process.argv.length !== 3 || !["--start","--tick","--summary"].includes(arg))
    throw Error("仅支持 --start、--tick、--summary");
  if (arg === "--start") return init();
  const config = read("config.json");
  const previous = read("state.json"), now = Date.now();
  if (config.gh) process.env.HTS_MONITOR_GH = config.gh;
  let state = previous;
  if (arg === "--tick" && due(config.start,now,previous.lastSlot)) {
    const {pages,main,official,chapter,file:readFile,runs,failedSteps} = live;
    const io = {pages,main,official,chapter,file:readFile,runs,failedSteps};
    const verify = (manifest,deep)=>checkPublished({io,manifest,now,runtime,deep,
      baseline:deep ? read("baseline.json") : null});
    const result = await cycle({io,verify,previous,now});
    state = {...result.state,feeds:result.feeds || [],lastSlot:slot(config.start,now)};
    if (result.rateDiff) save("rate-differences.json",result.rateDiff);
    notify(result.event);
    appendFileSync(file("events.jsonl"),JSON.stringify(result.event)+"\n");
    save("state.json",state);
    console.log(JSON.stringify(result.event));
  }
  const events = readFileSync(file("events.jsonl"),"utf8").split("\n").filter(Boolean).map(v=>JSON.parse(v));
  const reviews = read("reviews.json");
  save("report.html",report(config,state,events,reviews,now));
  if (arg==="--summary") console.log(JSON.stringify(stats(config.start,now,events,reviews)));
}
run().catch(error=> {
  if (existsSync(dir)) appendFileSync(file("errors.log"),new Date().toISOString()+" "+error.message+"\n");
  console.error(error.message);
  process.exitCode = 1;
});

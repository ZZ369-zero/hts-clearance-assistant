import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildProductIndex} from "./product-index.js";
import {codeQuery,createFinder} from "../public/product-finder.js";
import {buildChineseSearchPlan} from "../public/chinese-search-helper.js";

const data=JSON.parse(readFileSync(new URL("../public/data/product-index.json",import.meta.url)));
assert.deepEqual(data,buildProductIndex(),"Rebuild the compact name index");
const search=createFinder(data);
const codes=q=>search(q).items.map(i=>i.code);
const first=(q,code)=>assert.equal(codes(q)[0],code,q);
assert.equal(codeQuery("HTS Code: 8504.40.9510"),"8504409510");
assert.equal(codeQuery("８５０４．４０．９５．２０"),"8504409520");
assert.equal(codeQuery("充电宝 10000mAh"),"");
assert.equal(codeQuery("USB 3.0 cable"),"");
assert.equal(buildChineseSearchPlan("plastic bags").prefixBoosts.includes("8542"),false);
assert.equal(buildChineseSearchPlan("IC").prefixBoosts.includes("8542"),true);
assert.deepEqual(codes("电源适配器").slice(0,4),["8504409510","8504409520","8504409530","8504409540"]);
assert.deepEqual(codes("power adapters"),codes("电源适配器"));
for(const [q,code] of Object.entries({
  "100-240V 50/60Hz 电源适配器 65W":"8504409520","USB-C 65W充电器":"8504409520","50W 电源适配器":"8504409510","电源适配器 50.1瓦":"8504409520","power adapter 65 watts":"8504409520",
  "150W AC/DC adapter":"8504409520","电源适配器 200W":"8504409530","power supply 0.5kW":"8504409530",
  "501W power adapter":"8504409540","电源适配器 ６００Ｗ":"8504409540","笔记本电脑电源适配器 90W":"8504407007",
  "电脑内置电源适配器 300W":"8504406012","电信设备电源适配器":"8504408500",
  "塑料袋":"3923210095","plastic bags":"3923210095","聚乙烯塑料袋":"3923210095","PP袋":"3923290000",
  "空气净化器":"8421390115","air purifier":"8421390115","engine air filter":"8421310000",
  "喷雾器配件":"8424909080","hedge shears":"8201600000","充电宝 10000mAh":"8507600090",
  "wireless bluetooth earbuds":"8518302000","保温杯":"9617001000","stainless steel vacuum flask 1.5L":"9617003000",
  "手机壳":"3926909989","手机":"8517130000","laptop":"8471300100","USB charging cable":"8544429090",
  "电动牙刷":"8509805045","cotton t-shirts":"6109100012","女士棉T恤":"6109100040","女式牛仔裤":"6204628011",
  "不锈钢六角螺栓":"7318152061",
  "棉质床单":"6302319020","cotton bed sheet":"6302319020","printed cotton sheet":"6302219020",
  "陶瓷杯":"6912004400","ceramic mug":"6912004400","porcelain mug":"6911104500",
  "玻璃杯":"7013372090","drinking glass":"7013372090","门锁":"8301406030","door lock":"8301406030",
  "扳手":"8204110030","wrench":"8204110030","adjustable wrench":"8204120000",
  "智能手表":"8517620090","smart watch":"8517620090","数码相机":"8525894000","laser printer":"8443321020",
  "真皮手提包":"4202219000","leather handbag":"4202219000","电动剃须刀":"8510100000",
  "不锈钢锅":"7323930045","铝制平底锅":"7615107155","网线":"8544422000","无接头网线":"8544491000",
  "electric drill":"8467210010","office desk":"9403308090","金属办公桌":"9403100040",
  "实木椅":"9401696011","LED台灯":"9405216010","rolling suitcase":"4202122120","橡胶瑜伽垫":"4016910000"
}))first(q,code);
for(const q of ["电源适配器","电源适配器 65W/100W","电源适配器 50-150W","power adapter 12Wh"])
  assert.equal(search(q).matched,false,q);
for(const q of ["","其他","未知商品xyz123","手机支架","汽车门锁","气动扳手","电源适配器线","空气净化器滤芯","electric toothbrush head","瑜伽垫","yoga mat","电动螺丝刀","8504409510"])assert.deepEqual(codes(q),[],q);
assert.match(search("瑜伽垫").hint,/材质/);
assert.ok(codes("running shoes")[0].startsWith("6404"));
const sample={...data,items:data.items.filter(([code])=>code!=="8504409520")};
assert.deepEqual(createFinder(sample)("电源适配器 65W").items,[]);

// Regression probes are intended directions at the heading level only.
// They are never a validation of the final statistical suffix for a shipment.
const directions=[["保鲜膜","plastic cling film","3920,3921"],
  ["塑料水瓶","plastic water bottle","3923,3924"],
  ["不锈钢餐叉","stainless steel fork","8215"],
  ["玻璃花瓶","glass vase","7013"],
  ["瓷碗","porcelain bowl","6911"],
  ["纸箱","cardboard box","4819"],
  ["胶带","self adhesive plastic tape","3919"],
  ["棉袜","cotton socks","6115"],
  ["牛仔裤","denim jeans","6203,6204"],
  ["棒球帽","baseball cap","6505"],
  ["皮带","leather belt","4203"],
  ["登山包","hiking backpack","4202"],
  ["儿童玩具车","toy car","9503"],
  ["足球","soccer ball","9506"],
  ["宠物牵引绳","dog leash","4201"],
  ["美工刀","utility knife","8211"],
  ["螺丝刀","screwdriver","8205"],
  ["六角螺栓","hex bolt","7318"],
  ["钢卷尺","measuring tape","9017"],
  ["打气筒","bicycle pump","8414"],
  ["吹风机","hair dryer","8516"],
  ["电热水壶","electric kettle","8516"],
  ["榨汁机","electric juicer","8509"],
  ["电饭锅","rice cooker","8516"],
  ["蓝牙音箱","bluetooth speaker","8518"],
  ["液晶显示器","LCD monitor","8528"],
  ["行车记录仪","dash cam","8525"],
  ["平板电脑","tablet computer","8471"],
  ["固态硬盘","solid state drive","8523,8471"]];
for(const [zh,en,headings] of directions){
  for(const q of [zh,en]){
    const result=codes(q);
    assert.ok(headings.split(",").includes(result[0]?.slice(0,4)),q);
    assert.ok(result.every(code=>/^\d{10}$/.test(code)&&Number(code.slice(0,2))<=97));
    assert.equal(new Set(result).size,result.length);
  }
}
console.log("Product search verified",data.release,data.items.length,"codes, 29 bilingual heading pairs plus clarification, numeric, accessory and boundary probes.");

import {chineseSearchCatalog, isMaterialCatalogEntry} from "./search-catalog.js";

// Only a whole code goes to the numeric lookup. Specifications and model
// numbers embedded in names (10000 mAh, 220 V, USB 3.0) stay with the name.
export function codeQuery(raw) {
  const text=String(raw||"").normalize("NFKC").trim()
    .replace(/^(?:hts(?:us)?|hs)(?:\s*code)?\s*[:#-]?\s*(?=\d)/i,"")
    .replace(/^(?:税号|海关编码)\s*[:#]?\s*(?=\d)/,"");
  return /^\d[\d.\s-]*$/.test(text) ? text.replace(/\D/g,"") : "";
}

function stem(word) {
  if (/^(?:glasses|jeans|gas|canvas|dress|stainless|series|chassis|lens|wireless|electronics|goods|us|abs)$/.test(word)) return word;
  return word.replace(/([^aeiou])ies$/,"$1y").replace(/(sh|ch|x|ss)es$/,"$1")
    .replace(/([a-z]{2}[^sui])s$/,"$1");
}
function normalize(raw) {
  return String(raw||"").normalize("NFKC").toLowerCase()
    .replace(/['’]s\b/g,"").replace(/\bt[\s-]?shirts?\b/g,"tshirt")
    .replace(/[^a-z0-9\u3400-\u9fff]+/g," ").replace(/[a-z]+/g,stem).trim();
}
const chinese = /[\u3400-\u9fff]/;
const clean = s=>s.replace(/[：:;.。]+$/,"").trim();
const normTerm=s=>chinese.test(s)?normalize(s).replaceAll(" ",""):normalize(s);
const wordHit=(text,word)=>(" "+text+" ").includes(" "+word+" ");
function matches(text,word) {
  return chinese.test(word) ? text.replaceAll(" ","").includes(word) : wordHit(text,word);
}
const ignored = /^(?:a|an|the|and|for|of|with|or|in|new|set|pack|pcs|piece|pc|item|other|product|made|[0-9]+[a-z]*)$/;
const unknown = /^(other|others|其他|其它|其他的|其他制品|其他类|parts|零件|配件|商品|产品|制品|样品|sample|test)$/i;
const part = /(?:零件|配件|部件|备件|零配件|\b(?:part|accessory|spare|component|replacement)\b)/;
const groups=chineseSearchCatalog.map(row=>({
  material:isMaterialCatalogEntry(row),
  terms:[...new Set([...row.terms,...row.queries].map(normTerm).filter(Boolean))],
  prefixes:(row.prefixBoosts||[]).map(s=>s.replace(/\D/g,"")),
  chapters:row.chapters||[]
}));

// Limit each family to the published tariff branches. A profile never
// creates a code, assigns a duty or bypasses an actual leaf in the index.
const profiles=[];
function family(label, words, prefixes, hint, options={}) {
  profiles.push({label,keys:words.split("|").map(normTerm),prefixes:prefixes.split(" "),hint,...options});
}
const adapterHint="请核对用途和额定输出功率。普通整流电源、电脑专用电源及通信设备电源分属不同分支。";
family("电源适配器","电源适配器|电源转换器|电源适配|电源充电器|电源转接器|AC适配器|充电头|手机充电器|快充头|usb充电器|usb电源|开关电源|外接电源|电源供应器|电源供应器模块|ac adapter|ac dc adapter|power adapter|power adaptor|power supply adapter|ac adaptor|power supply|power brick|usb charger|wall charger|laptop charger|电源变换器","85044095 85044060 85044070 85044085",adapterHint,{type:"adapter"});
family("电源适配器","充电器|charger|适配器|adapter|adaptor","85044095 85044060 85044070 85044085","以下按电源适配器试查。若是转接头或接口转换器，请补充接口和用途。",{type:"adapter",alone:true});
family("空气净化器","空气净化器|空气净化机|净化空气机|除尘器|空气清净机|air purifier|air cleaner|air purification equipment|air purifying machine","84213901","先区分一般除尘与空气净化设备、机床专用设备及工业气体净化装置。若为发动机进气过滤器，请另查。",{type:"air"});
family("发动机进气过滤器","发动机进气过滤器|发动机空气滤清器|engine air filter|intake air filter","842131","仅适合内燃机用进气过滤器。");
family("喷雾器零件","喷雾器配件|喷雾器零件|喷雾装置配件|喷雾器部件|喷枪配件|喷枪零件|sprayer parts|spray gun parts|sprayer accessories|spray nozzle parts","842490","请核对所配设备。简易活塞泵喷雾器、喷砂机及蒸汽喷射机的零件分别列名。",{type:"spray",parts:true});
family("双手修枝剪","绿篱剪|篱笆剪|双手修枝剪|双手剪枝剪|hedge shears|two handed pruning shears","820160","仅按手动双手式剪具及其零件检索。");
family("修枝剪","修枝剪|剪枝剪|园艺剪|花剪|pruning shears|pruner|secateurs","820150 820160","请区分单手与双手操作，电动剪具应另查。");
family("塑料包装袋","塑料袋|塑胶袋|塑料包装袋|包装塑料袋|塑料购物袋|自封袋|密实袋|聚乙烯袋|聚乙烯包装袋|pe袋|pe塑料袋|pe包装袋|opp袋|pp袋|plastic bag|plastic packaging bag|poly bag|polybag|polyethylene bag|ziplock bag|zipper bag|resealable bag|pe bag|hdpe bag|ldpe bag|pp bag","392321 392329","请核对树脂种类、是否有挤出式封口或提手、最长边是否超过 75 毫米。非包装用途请另核。",{type:"bags"});
family("真空保温容器","保温杯|保温壶|保温瓶|真空杯|真空瓶|真空保温杯|保温水杯|thermos|insulated bottle|vacuum bottle|vacuum flask|vacuum tumbler|insulated tumbler|travel mug","9617","以下按真空隔热结构推荐。请确认是否真空、容量和是否为整件，非真空杯按材质另查。",{type:"flask",parts:true});
family("充电宝","充电宝|移动电源|移动充电器|充电宝电池|power bank|powerbank|portable charger|external battery","850760","按便携式锂离子蓄电池试查。核对电芯类型与主要功能，单凭 mAh 不能确定归类。",{type:"portable"});
family("耳机","蓝牙耳机|无线耳机|头戴耳机|有线耳机|耳机|耳塞式耳机|earphone|headphone|earbud|ear bud|headset|airpods|tws耳机|tws earbuds","851830","按耳机或耳麦本体推荐。电话听筒、保护套及单独充电盒需区分。",{type:"audio"});
family("笔记本电脑","手提电脑|笔记本电脑|笔记型电脑|laptop|laptop computer|notebook computer|notebook pc","847130","核对整机重量是否不超过 10 千克，以及处理器、键盘和显示器配置。");
family("智能手机","手机|智能手机|smartphone|smart phone|cell phone|cellphone|mobile phone","851713 851714","请区分智能手机、其他移动电话和附件。");
family("手机保护壳","手机壳|手机套|手机保护壳|手机保护套|手机外壳|手机硅胶壳|iphone壳|phone case|phone cover|smartphone case|cellphone case|iphone case|手机防摔壳","39269099 420232","首选按塑料包边或背壳检索。请核实材质、有无收纳功能、是否为翻盖式携带套。",{type:"case"});
family("带接头的绝缘电线","数据线|充电线|usb线|usb电缆|usb cable|charging cable|usb c cable|data cable|charging cord|usb type c cable","854442","按带接头、额定电压不超过 1,000 V 试查。请区分电信用途、普通充电、延长线和电话接头。",{type:"cable"});
family("电动牙刷","电动牙刷|电动牙刷整机|electric toothbrush|powered toothbrush|sonic toothbrush","850980","按带电机的家用整机推荐，单独牙刷头需另核。",{include:/electric toothbrush/});
family("手动牙刷","牙刷|手动牙刷|toothbrush|manual toothbrush","960321","电动牙刷整机另查。");
family("咖啡机","家用咖啡机|咖啡机|咖啡壶|coffee machine|coffee maker|coffeemaker|espresso machine","851671","按家用电热咖啡机试查。确认滴滤式、泵式或渗滤式，商用设备另查。",{include:/coffee makers?:/i});
family("键盘","电脑键盘|键盘|keyboard|computer keyboard","84716020","仅按自动数据处理设备的输入单元推荐。");
family("电脑鼠标","鼠标|滑鼠|computer mouse|wireless mouse|optical mouse|gaming mouse","84716090","核实是否为电脑输入设备。",{include:/^other$/i});
family("运动鞋","跑鞋|跑步鞋|运动鞋|运动跑鞋|running shoes|sports shoes|athletic shoes|sneakers|trainers","640411 640419 6402","请核对鞋面和外底材质、结构、价格和穿着人群。首选按纺织鞋面、橡胶或塑料外底方向试查。",{type:"shoes"});
family("针织 T 恤","t恤|短袖t恤|t shirt|tee shirt|tshirt","610910 610990","核对棉或化纤成分、针织结构、款式及穿着人群。",{type:"tee"});
family("空气炸锅","空气炸锅|air fryer|airfryer","851660","按家用电热烹饪器具试查，确认加热原理与用途。",{include:/oven|cooker/i});
family("电风扇","风扇|电风扇|桌面风扇|台扇|electric fan|desk fan|table fan","841451 841459","请核对风扇形式、安装方式以及电动机输出功率。");
family("铝制钱包","铝制钱包|铝钱包|铝合金钱包|aluminum wallet|aluminium wallet","761699","请核对材质和产品结构。",{include:/wallet/});
family("家用吸尘器","吸尘器|扫地机器人|vacuum cleaner|robot vacuum|robotic vacuum","850811 850819","按带自备电机的吸尘设备试查，确认额定功率及集尘容量。");
family("水过滤设备","净水器|净水机|饮水过滤器|滤水器|water purifier|water filter","842121","按水的过滤或净化设备试查，请核对用途及是否为整机。");
family("喷墨打印机","喷墨打印机|inkjet printer|ink jet printer","844332","请核实是否可连接电脑或网络，是否兼有扫描复印等功能。",{include:/ink jet/});
family("充气轮胎","汽车轮胎|轿车轮胎|car tire|car tyre|passenger car tire","401110","按乘用车用新充气轮胎检索，请核对规格及车辆类型。");
family("钢制真空杯以外的杯具","不锈钢杯|stainless steel cup","732393","按非真空不锈钢家用杯试查。真空保温杯请另查。");

family("手持雨伞","折叠伞|雨伞|折叠雨伞|晴雨伞|umbrella|folding umbrella","660191 660199 660110","请先确认是否带伸缩伞杆，庭院伞另列。");
family("网络路由器","路由器|无线路由器|router","8517620020","按交换或路由设备试查，调制解调器另列。");
family("计算机服务器","服务器|server|computer server","8471500150 8471500110","按单独的处理单元试查。成套系统、网络专用设备需另查。");
family("光伏组件","太阳能电池板|光伏板|光伏组件|solar panel|photovoltaic module","8541430080 8541430010","按已组成组件的光伏电池试查。须核实是否符合本章统计注释 12 的晶硅电池条件。");
family("集成电路","ic|集成电路|integrated circuit","8542390090 854231 854232 854233 854239","需要先确定功能。请区分处理器、控制器、存储器、放大器与其他集成电路。",{alone:true});
family("棉毛圈毛巾","毛巾|浴巾|棉毛巾|cotton towel|bath towel|towel","6302600020 6302600010 6302600030","按棉制毛圈织物试查。需确认材质、织法及是否用于厨房。",{alone:true});
family("LED 灯泡","led灯泡|led球泡灯|led bulb|led light bulb","8539520091 853952","按 LED 光源试查，核对第 85 章统计注释 8 和灯管形状。灯具总成另查。");
family("羽绒外套","羽绒服|羽绒外套|羽绒夹克|down jacket|down coat","62014055 62024055 62014010 62024010 62014025 62024025","按化纤制非针织外套试查。需确认面料、羽绒重量占比、款式和穿着人群。",{type:"down"});
// Everyday trade names where a material or an accessory alone is a
// misleading search key. Prefixes limit the search to merchandise branches.
// The descriptions below state the assumptions that need verification.
family("食品保鲜膜","保鲜膜|保鲜薄膜|cling film|cling wrap|food wrap","392010 392043 392049 3921","首选按非泡沫、未增强的聚乙烯薄膜试查。请核对树脂、层压及增强结构。");
family("塑料水瓶","塑料水瓶|塑料水壶|塑料运动水杯|plastic water bottle|plastic sports bottle","3924905650 3923300090 3923300010","首选按可重复使用的家用水瓶试查。盛装商品运输的包装瓶需区分容量。");
family("餐叉","餐叉|西餐叉|不锈钢叉|table fork|dinner fork|steel fork","82159926 82159920 82159924 82159130","按单独进口的贱金属餐叉试查。核对手柄、贵金属镀层及是否成套。");
family("玻璃花瓶","玻璃花瓶|玻璃花器|glass vase","7013999090 7013998090 7013995090 7013994001 701399","首项暂按单价超过 5 美元的普通装饰玻璃器皿。请核对单价、切刻和水晶材质。");
family("瓷制餐具","瓷碗|瓷盘|瓷餐具|porcelain bowl|porcelain plate|porcelain dinnerware","6911108010 69111010 69111015 69111025 69111035 69111037 69111038","按可接触食品的家用瓷器试查。需区分骨瓷、酒店用具、是否成套及价格。");
family("纸箱","瓦楞纸箱|纸箱|纸盒|cardboard box|corrugated carton|carton box","4819100040 481920 4819100020","请区分瓦楞、非瓦楞折叠纸盒和卫生食品包装。");
family("塑料自粘胶带","透明胶带|塑料胶带|封箱胶带|封箱带|胶带|adhesive plastic tape|adhesive tape|packing tape","3919102055 39191020 391990","首项按塑料基材自粘带、卷宽不超过 20 厘米试查。确认宽度、长度、透明度及是否电工用或纤维增强。");
family("棉制袜子","棉袜|棉短袜|cotton sock","6115959000 6115956000","按普通棉制针织袜试查，确认是否含网眼或花边。压力袜和连裤袜另查。");
family("牛仔裤","牛仔裤|牛仔长裤|jeans|denim trousers","6203424511 6204628011 6203424536 6204628041","暂按机织棉制蓝色牛仔长裤试查。需核实男女、成人或儿童及纱线种类。",{type:"jeans"});
family("棒球帽","棒球帽|鸭舌帽|baseball cap","6505002590 6505008090 6505001540 6505006090","首项按棉或亚麻制、非针织且遮盖头顶试查。请确认面料及织法。");
family("皮腰带","真皮腰带|皮带|皮腰带|leather belt","420330","仅按服饰用皮革或再生皮革腰带检索。传动带另查。");
family("背包","双肩包|双肩背包|登山包|背包|旅行背包|backpack|rucksack|daypack","4202923120 4202923316 4202919030","暂按化纤外表面试查。确认外表面是纺织物、皮革还是塑料片材。");
family("充气足球","足球|soccer ball","9506624080","按可充气足球试查。美式橄榄球、玩具球另查。",{alone:true});
family("犬用牵引绳","宠物牵引绳|狗牵引绳|狗绳|遛狗绳|dog lead|dog leash|pet leash","42010030 42010060","先确认动物种类、是否属于专用挽具。普通绳索另查。");
family("手动美工刀","美工刀|裁纸刀|utility knife|utility knives|box cutter","8211930060 8211929060","按手动可伸缩刀具试查。核对刀片是否固定，单独刀片另查。");
family("手动螺丝刀","螺丝刀|螺丝起子|螺丝批|改锥|screwdriver|screw driver","820540","仅适用于手动工具方向。电动工具和可更换批头应另查。");
family("六角头螺栓","六角螺栓|六角头螺栓|hex bolt|hex head bolt","7318152065 7318152061 7318152010","按钢制螺栓试查。需确认杆径或螺纹直径是否小于 6 毫米、是否为不锈钢及是否属于结构螺栓。",{type:"bolt"});
family("手用卷尺","卷尺|钢卷尺|measuring tape|tape measure","901780","按手用长度测量器具试查。激光测距仪另查。");
family("手动气泵","打气筒|自行车气筒|脚踏气泵|bicycle pump|hand air pump|foot air pump","841420","适用于手动或脚踏气泵，电动气泵另查。");
family("电吹风","吹风机|电吹风|吹风筒|hair dryer|hairdryer|blow dryer","851631","按头发干燥器试查。工业热风枪另查。");
family("电热水壶","电热水壶|电水壶|烧水壶|electric kettle|electric water kettle","851679","按家用电热烧水壶试查。储水式热水器、茶或咖啡冲泡机另查。");
family("家用榨汁机","榨汁机|原汁机|果汁机|juicer|juice extractor","8509400030 8509400015","请区分家用电动果蔬榨汁机、搅拌机及商用机器。");
family("家用电饭锅","电饭锅|电饭煲|rice cooker","8516606000 8516604070","暂按家用电热烹饪器具试查。功能、加热结构及商用属性需核实。");
family("扬声器","蓝牙音箱|音响|扬声器|蓝牙音响|bluetooth speaker|loudspeaker","851821 851822 851829","请核实单箱内扬声器数量、箱体和独立播放或收音功能。");
family("显示器","液晶显示器|电脑显示器|computer monitor|lcd monitor","852852 852859","首选按可直接连接且设计用于计算机的显示器检索，电视机另查。");
family("行车记录仪","行车记录仪|车载摄像机|dash cam|dashcam|dashboard camera","8525895050 8525895030 85258930","请区分自主录制、视频传输、夜视及是否集成其他设备。");
family("平板电脑","平板电脑|tablet computer|tablet pc","847130","按便携自动数据处理设备试查。需核对处理器、显示及输入功能，专用终端另查。");
family("固态硬盘","固态硬盘|固态存储器|solid state drive|ssd","852351 847170","按固态非易失性存储器试查。核对接口、结构及是否为完整的存储单元。");

family("橡胶瑜伽垫","橡胶瑜伽垫|rubber yoga mat","401691","仅按硫化橡胶铺地垫试查。需复核是否为运动专用器材及泡沫材料构成。");

// Commercial names from the first live comparison. Give each candidate
// an explicit distinguishing feature instead of displaying repeated “Other”.
function variants(label,names,hint,choices,options={}) {
  const codes=choices.map(([code])=>code);
  family(label,names,codes.join(" "),hint,{...options,choices});
}
variants("棉制床单","棉床单|全棉床单|棉质床单|纯棉床单|cotton bed sheet|cotton bedsheet|cotton sheet",
  "暂按未起绒、无特殊装饰的棉制床单。需确认织法、印花、起绒及是否带刺绣等装饰。",[
  ["6302319020","非针织 · 非印花"],
  ["6302219020","非针织 · 印花",/^(?!.*(?:非印花|未印花|not printed|针织|knitted)).*(?:印花|printed)/],
  ["6302100008","针织或钩编",/^(?!.*(?:非针织|not knitted)).*(?:针织|钩编|knitted|crocheted)/]
]);
variants("陶瓷杯","陶瓷杯|陶瓷马克杯|瓷马克杯|马克杯|ceramic mug|porcelain mug|stoneware mug",
  "先按马克杯杯型试查。核实胎体是否为瓷、杯型和餐饮用途，普通茶杯另查。",[
  ["6912004400","非瓷质陶制马克杯"],
  ["6911104500","瓷制马克杯",/porcelain|白瓷|^瓷马克杯/]
]);
variants("玻璃饮用杯","玻璃杯|玻璃水杯|玻璃饮用杯|drinking glass|drinking glasses|glass tumbler",
  "暂按普通无柄杯。请确认是否有高脚、是否为水晶或刻花、是否压制钢化及每件单价。",[
  ["7013372090","每件超过 0.30 至 3 美元 · 其他"],
  ["7013371001","每件不超过 0.30 美元"],
  ["7013375090","每件超过 3 至 5 美元 · 其他"],
  ["7013376090","每件超过 5 美元 · 其他"],
  ["7013370500","压制并钢化",/压制钢化|pressed and toughened/]
]);
family("建筑用门锁","门锁|房门锁|入户门锁|door lock|door lockset","8301406030",
  "按建筑用贱金属门锁试查，车门锁、家具锁和单独锁具零件另查。",{alone:true});
variants("手动扳手","扳手|手动扳手|开口扳手|活动扳手|活扳手|wrench|spanner|adjustable wrench|open end wrench|combination wrench",
  "按手动扳手试查，先确认是否可调。电动、气动工具及单独套筒另查。",[
  ["8204110030","不可调 · 开口、梅花或两用扳手"],
  ["8204120000","可调式",/活动|活扳手|adjustable/],
  ["8204110060","不可调 · 其他"]
],{alone:true});
variants("皮革外表面手提包","真皮手提包|皮革手提包|leather handbag",
  "请核对外表面、是否属于手提包以及单件价格。高尔夫球袋和旅行袋另查。",[
  ["4202219000","其他皮革 · 每件超过 20 美元"],
  ["4202216000","其他皮革 · 每件不超过 20 美元"],
  ["4202213000","爬行动物皮革",/reptile|蛇皮|鳄鱼皮/]
]);
family("智能手表","智能手表|smart watch|smartwatch","8517620090",
  "仅按以接收、转换和传输数据为主要功能的设备试查。需确认独立通话能力、配对方式及主要功能。仅用于计时的手表应另查第 91 章。");
family("数码相机","数码相机|digital camera|digital still camera","8525894000",
  "按普通数码静态照相机试查。确认有无特殊高速、耐辐射或夜视功能。",{alone:true});
variants("激光打印机","激光打印机|laser printer",
  "暂按可连接电脑或网络的单功能打印机。需确认每分钟打印速度。复印或扫描一体机另查。",[
  ["8443321020","每分钟不超过 20 页"],
  ["8443321010","每分钟超过 20 页"]
],{alone:true});
family("电动剃须刀","电动剃须刀|电动刮胡刀|electric shaver|electric razor","851010","按带自备电动机的剃须刀整机试查，手动剃刀或替换刀头另查。");
family("不锈钢锅具","不锈钢锅|不锈钢平底锅|stainless steel pot|stainless steel pan","7323930045 7323930035","首项按可在炉灶上使用的非电热炊具试查，仅适合烘烤的器皿另列。");
variants("铝制平底锅","铝制平底锅|铝平底锅|aluminum frying pan|aluminium frying pan",
  "按炉灶用炊具试查。请区分铸造与非铸造，核对搪瓷、釉面和内侧不粘涂层。",[
  ["7615107155","非铸造 · 无上述涂层"],
  ["7615105040","铸造 · 无上述涂层"],
  ["7615103025","非铸造 · 有上述涂层"],
  ["7615102025","铸造 · 有上述涂层"]
],{alone:true});
variants("电信网线","网线|以太网线|网络跳线|ethernet cable|lan cable",
  "首项按两端带接头、额定电压不超过 1,000 V 的电信导体试查。光纤线、同轴电缆另查。",[
  ["8544422000","带接头 · 电信用"],
  ["8544491000","不带接头 · 不超过 80 V",/不带接头|无接头|without connector/]
]);
variants("手持电钻","电钻|手电钻|手持电钻|充电电钻|electric drill|cordless drill|electric hand drill",
  "按带自备电动机的手持工具检索。核实供电方式、旋转或冲击功能及夹头尺寸。",[
  ["8467210010","旋转式 · 电池供电"],
  ["8467210030","其他旋转式 · 夹头容量小于 12.7 毫米"],
  ["8467210050","其他旋转式 · 其他"],
  ["8467210070","包括冲击钻的其他钻机",/冲击|hammer/]
]);

variants("办公桌","办公桌|写字台|办公台|office desk|writing desk",
  "按办公室用整件家具试查。确认主要材质、木种和是否为曲木家具，桌面收纳用品另查。",[
  ["9403308090","其他木制办公家具"],
  ["9403100040","金属制 · 非文件柜",/钢制|金属|metal|steel/]
]);
variants("木框架座椅","木椅|木制椅子|实木椅|木质椅子|软垫木椅|wooden chair|wood chair|upholstered wooden chair",
  "按家用成人座椅试查。核实框架、是否软垫以及有无特殊结构，儿童座椅另查。",[
  ["9401696011","非软垫 · 其他家用"],
  ["9401616011","软垫 · 其他家用",/软垫|upholstered/]
],{alone:true});
variants("家用台灯","台灯|床头灯|桌灯|led台灯|desk lamp|table lamp|bedside lamp|led desk lamp",
  "暂按家用灯具检索，需核实主要材质和设计上是否仅使用 LED 光源。黄铜及非家用灯具另查。",[
  ["9405296010","其他贱金属制 · 非 LED 专用"],
  ["9405216010","其他贱金属制 · LED 专用",/led/],
  ["9405218010","其他材质 · LED 专用"],
  ["9405298010","其他材质 · 非 LED 专用"]
],{alone:true});
variants("旅行箱","拉杆箱|行李箱|旅行箱|滚轮行李箱|rolling suitcase|wheeled suitcase|suitcase",
  "先区分外表面材料和箱体结构。真皮、铝制等外表面另查。",[
  ["4202122120","塑料外表面 · 各面均为硬质"],
  ["4202122150","塑料外表面 · 其他"],
  ["4202128170","化纤外表面 · 其他"]
],{alone:true});
function profileFor(q) {
  let picked=null, longest=0;
  for(const p of profiles) for(const k of p.keys) {
    if(k.length<=longest || (p.alone?q!==k:!matches(q,k))) continue;
    picked=p; longest=k.length;
  }
  if(picked && /电动|充电式|electric|cordless|powered/.test(q) && /手动|修枝剪/.test(picked.label))return null;
  if(!part.test(q) && (/(?:笔记本电脑|laptop)/.test(q) && /充电器|适配器|电源|charger|adapter|power supply/.test(q) ||
    /(?:手机|iphone|usb|快充)/.test(q) && /充电器|charger/.test(q) && !/车载|无线|wireless|cable|线/.test(q)))picked=profiles[0];
  if(picked && ((!picked.parts && part.test(q)) ||
    /(?:手机|耳机|电脑|笔记本|平板)(?:保护)?(?:套|壳|膜|支架|包|盒)|\b(?:case|cover|stand|holder|sleeve|protector)\b/.test(q) && picked.type!=="case")) return null;
  return picked;
}

const stages=["不超过 50 W","超过 50 W 至 150 W","超过 150 W 至 500 W","超过 500 W"];
function watts(raw) {
  const values=[...raw.matchAll(/(\d+(?:\.\d+)?)\s*(kw|千瓦|w(?:att)?s?(?![a-z])|瓦(?:特)?)/gi)].map(m=>Number(m[1])*(/kw|千瓦/i.test(m[2])?1000:1));
  if (values.length!==1 || !(values[0]>0) || /(?:[<>≤≥~至]|不?超过|大于|小于|以下|以上|under|over|up to|between|(?:\d\s*[-–/]))\s*\d*\.?\d*\s*(?:k?w|[千]?瓦)|(?:[千]?瓦|k?w)\s*(?:以下|以上)/i.test(raw)) return null;
  return values[0];
}
function specialize(profile,raw,q) {
  if(!profile)return null;
  const p={...profile};
  if(p.choices){
    p.rank=code=>{
      const index=p.choices.findIndex(([id])=>code===id);
      if(index<0)return null;
      const [,title,match]=p.choices[index];
      return [(match?.test(q)?80:40)-index,title];
    };
  }
  if(p.type==="adapter"){
    const w=watts(raw);
    const step=w===null?null:w<=50?0:w<=150?1:w<=500?2:3;
    const purpose=/通信|通讯|电信|telecom|router|路由器/.test(q)?'telecom':
      /笔记本|电脑|计算机|laptop|notebook|computer|\bpc\b/.test(q)?(/内置|internal|incorporat/.test(q)?'internal':'computer'):'regular';
    const lookup={};
    for(const [kind,head,suffix,title] of [
      ["regular","85044095",["10","20","30","40"],"整流电源"],
      ["computer","85044070",["01","07","12","18"],"电脑等设备电源 · 其他"],
      ["internal","85044060",["01","07","12","18"],"适合装入电脑等设备的电源"]
    ]) suffix.forEach((s,i)=>lookup[head+s]={kind,i,title:title+" · "+stages[i]});
    lookup["8504408500"]={kind:"telecom",title:"电信设备用静止式变流器"};
    p.rank=code=>{
      const a=lookup[code];if (!a) return null;
      const priority=a.kind===purpose?200:a.kind==="regular"?100:a.kind==="computer"?70:a.kind==="internal"?40:10;
      return [priority+(a.i===step?20:0)-(a.i||0),a.title];
    };
    p.steps=Object.entries(lookup).filter(([,a])=>a.kind===purpose&&a.i!=null).map(([code,a])=>({code,label:stages[a.i]}));
    if(p.steps.length) p.hint=(step===null?"功率待确认，暂列首个区间。":"按输出 "+w+" W 匹配。")+p.hint;
    p.matched=step!==null && p.steps.length>0;
    if(p.matched)p.requestedCode=p.steps[step].code;
  } else if(p.type==="flask"){
    const vol=raw.match(/(\d+(?:\.\d+)?)\s*(毫升|ml|升|l\b)/i);
    const liters=vol?Number(vol[1])*(/毫升|ml/i.test(vol[2])?.001:1):null;
    const slot=part.test(q)?3:!liters||liters<=1?0:liters<=2?1:2;
    const labels=["整件 · 不超过 1 升","整件 · 超过 1 升至 2 升","整件 · 超过 2 升","零件"];
    p.rank=code=>{const i=["10","30","40","60"].indexOf(code.slice(6,8));return i<0?null:[i===slot?50:10-i,labels[i]]};
  } else if(p.type==="bags"){
    const other=/聚丙烯|聚酯|聚氯乙烯|尼龙|(?:^|\s)(?:pp|opp|pvc|pet)(?:袋|塑料|\s|$)|polypropylene/.test(q);
    const pe=/聚乙烯|polyethylene|(?:^|\s)(?:pe|hdpe|ldpe)(?:袋|塑料|包装|\s|$)/.test(q);
    const seal=/自封|密实|夹链|滑块|拉链|reclosable|resealable|zip|slider/.test(q);
    const small=/最长边不超过\s*75|不大于\s*75/.test(raw);
    const target=other?"29":seal?(small?"11":/滑块|slider/.test(q)?"20":"30"):small?"80":/购物|提手|背心袋|carrier|handle/.test(q)?"85":"95";
    const names=new Map([["95","乙烯聚合物制 · 其他非自封包装袋"],["29","其他塑料制包装袋"],["85","带提手的聚乙烯零售购物袋 · 长宽均为 6 至 40 英寸"],
      ["30","乙烯聚合物制 · 一体挤出封口，其他"],["20","乙烯聚合物制 · 带滑块的挤出封口"],["11","挤出式封口 · 各边不超过 75 毫米"],["80","其他乙烯聚合物制 · 各边不超过 75 毫米"]]);
    p.rank=code=>{const k=code.startsWith("392329")?"29":code.slice(-2);return names.has(k)?[k===target?60:k==="29"?35:k==="95"?30:10,names.get(k)]:null};
    if(!other&&!pe)p.hint="首选暂按乙烯聚合物制包装袋。"+p.hint;
  } else if (p.type==="air") {
    p.rank=code=>code.endsWith("15")?[/机床|machine tool/.test(q)?10:40,"除尘及空气净化设备 · 非指定机床专用"]:
      code.endsWith("05")?[/机床|machine tool/.test(q)?40:10,"供税目 8456 至 8465 的机床使用"]:null;
  } else if(p.type==="audio") {
    p.rank=code=>code.startsWith("85183020")?[40,"耳机及耳麦 · 非有线电话听筒"]:null;
  } else if(p.type==="portable") {
    p.rank=code=>code.endsWith("90")?[40,"锂离子蓄电池 · 其他用途"]:null;
  } else if(p.type==="spray") {
    p.rank=code=>code.startsWith("84249010")?[/活塞|piston/.test(q)?60:10,"简易活塞泵喷雾器等零件"]:
      code.endsWith("9080")?[40,"喷雾装置零件 · 其他未单列零件"]:null;
  } else if(p.type==="case") {
    p.rank=code=>code==="3926909989"?[40,"塑料保护背壳 · 其他塑料制品"]:
      code.startsWith("420232")?[10,"可携带的收纳套 · 需核实外表面材质"]:null;
  } else if(p.type==="cable"){
    p.rank=code=>code.endsWith("9090")?[40,"其他带接头电导体 · 非延长线"]:code.endsWith("2000")?[30,"电信用带接头电导体"]:null;
  }
  return p;
}

const genericHint="按税表品名和上下级描述推荐。请结合材质、用途及商品结构核对完整归类路径。";
function describe(labels) {
  const path=labels.map(([en,zh])=>clean(zh||en)).filter(s=>s && !unknown.test(s));
  const leaf=path.at(-1);
  const parent=path.at(-2);
  return [parent?.length<=48?parent:null,leaf].filter(Boolean).join(" · ") || "其他";
}
function inFamily(code,prefixes){return prefixes.findIndex(prefix=>code.startsWith(prefix))}
function branchRank(p,q,code,path) {
  const pos=inFamily(code,p.prefixes);
  if(pos<0)return null;
  if(p.rank)return p.rank(code);
  const en=path.map(node=>node[0].toLowerCase()).join(" / ");
  const leaf=clean(path.at(-1)[0]).toLowerCase();
  if(p.include && !p.include.test(p.include.source.startsWith("^")?leaf:en))return null;
  let score=40-pos*6;
  if(p.type==="bolt" && /不锈钢|stainless/.test(q) && code.startsWith("7318152061"))score+=20;
  if(p.type==="jeans" && code.startsWith("6204")===/女|\bwomen\b/.test(q))score+=24;
  if(p.type==="down" && code.startsWith("6202")===/女|\bwomen\b/.test(q))score+=24;
  if(p.type==="tee"){
    if(!/t-shirts?:.*? \/ (men|women|boy|girl)/i.test(en) && !/t-shirts?, all white/.test(leaf))return null;
    const target=/女童|女孩|\bgirl\b/.test(q)?"girl":/男童|男孩|\bboy\b/.test(q)?"boy":/女|\bwomen\b/.test(q)?"women":"men";
    score+=leaf.startsWith(target)?18:0;
    score+=code.startsWith("610990")===/聚酯|涤纶|化纤|polyester|synthetic/.test(q)?26:0;
    if(leaf.includes("all white"))score+=/全白|all white/.test(q)?25:-20;
  }
  if(p.type==="shoes"){
    if(!/sports footwear|training shoes|athletic/i.test(en)||/ski-boots|golf shoes/.test(en))return null;
    const target=/女|women/.test(q)?/\bwomen\b/:/\bmen\b/;
    score+=target.test(leaf)?10:0;
    score+=code.startsWith("640411")?24:0;
  }
  if(/^(parts|accessories)\b/.test(leaf))score-=30;
  return [score,describe(path)];
}
function dictionary(q){
  const hits=[];
  for(const group of groups)for(const k of group.terms){
    if((k.length>1||q===k)&&matches(q,k))hits.push({group,k});
  }
  hits.sort((a,b)=>Number(a.group.material)-Number(b.group.material)||b.k.length-a.k.length);
  return hits[0]?.group;
}

// Evaluate text once per distinct label. A leaf match carries more weight
// than a word appearing only in a broad parent such as "parts thereof".
function lexical(q,nodes,items){
  const group=dictionary(q);
  // Do not rank raw steel or glass for an unknown finished product.
  // A product head such as "花瓶" still has to match the tariff path.
  const product=q.replace(/不锈钢|塑料|塑胶|棉质|纯棉|玻璃|铝合金|陶瓷|木制|橡胶|硅胶|皮革|真皮|尼龙|化纤|聚酯|\b(?:stainless steel|metal|cotton|plastic|glass|wooden|rubber|leather|nylon|polyester|ceramic)\b/g," ").trim().replace(/^制/,"");
  const materialOnly=!!product && product!==q && (!group||group.material||!group.terms.some(t=>matches(product,t)));
  const terms=q.split(" ").filter(t=>t.length>1&&!ignored.test(t));
  const exact=chinese.test(q)?q.replaceAll(" ",""):q;
  const aliases=group?.terms.filter(t=>t.length>=2&&t!==exact)||[];
  const scores=new Int16Array(nodes.length);
  const needPart=part.test(q);
  const bigrams=[...new Set(Array.from(exact.matchAll(/(?=([\u3400-\u9fff]{2}))/g),m=>m[1]))];
  if(!group && !terms.length && !chinese.test(q))return [];
  for(let i=0;i<nodes.length;i++){
    const {zh,en}=nodes[i];
    const has=t=>chinese.test(t)?zh.includes(t):en.includes(" "+t+" ");
    let score=0;
    if(zh===exact || en===" "+exact+" ")score=150;
    else if(exact.length>=2 && has(exact))score=115;
    else if(aliases.some(has))score=72;
    if(terms.length>1){
      const hits=terms.filter(has).length;
      if(hits>=Math.ceil(terms.length*.65))score=Math.max(score,Math.round(92*hits/terms.length));
    }
    if(bigrams.length>=2 && score<68){
      const hits=bigrams.filter(has).length;
      if(hits>=Math.ceil(bigrams.length*.65))score=Math.round(68*hits/bigrams.length);
    }
    if(materialOnly && !(product.length>=2 && has(product)) && !has(exact))continue;
    if(score)scores[i]=score-Math.min(20,Math.floor((zh.length+en.length)/18));
  }
  const ranked=[];
  for(const item of items){
    const code=item[0];
    const pos=group?inFamily(code,group.prefixes):-1;
    let best=0, isPart=false;
    for(let i=2;i<item.length;i++){
      const n=item[i];
      best=Math.max(best,scores[n]-Math.min(32,(item.length-1-i)*9));
      isPart||=nodes[n].parts;
    }
    if((needPart&&!isPart)||(!best&&pos<0))continue;
    if(!best && (materialOnly||group.material||group.prefixes[pos].length<4))continue;
    const boost=pos>=0?70-pos*4:group?.chapters.includes(code.slice(0,2))?15:0;
    const score=best+boost+(isPart&&!needPart?-65:0);
    if(score>12)ranked.push({item,score});
  }
  return ranked;
}

export function createFinder(index){
  if(index?.format!==1 || !index.items?.length || !index.nodes?.length)throw Error("品名索引不可用");
  const nodes=index.nodes.map(([en,zh])=>({en:" "+normalize(en)+" ",zh:normalize(zh).replaceAll(" ",""),
    parts:/^(?:parts|accessories|components|spare parts)\b/i.test(en)}));
  const path=item=>item.slice(2).map(n=>index.nodes[n]);
  return (raw,limit=36)=>{
    raw=String(raw||"").normalize("NFKC").trim();
    const q=normalize(raw);
    const empty={items:[],total:0,hint:"未找到可靠的十位候选。请补充具体商品、材质或用途，或改用英文品名。"};
    if(!q||q.length>150||unknown.test(q)||codeQuery(raw))return empty;
    if(/瑜伽垫|yoga mat/.test(q) && !/橡胶|rubber/.test(q))
      return {...empty,hint:"请补充瑜伽垫的主要材质和发泡结构，例如“橡胶瑜伽垫”。材质不明时不自动试算。"};
    if(/(?:汽车|车用|家具|车辆|车|柜)门锁|(?:car|cabinet|auto) door lock|(?:电动|气动)扳手|(?:pneumatic|impact|electric) wrench/.test(q))
      return {...empty,hint:"请补充锁具的使用对象或工具的驱动方式，本次暂不套用建筑门锁或手动工具税号。"};
    if(/电源适配器(?:连接)?线|(?:净化器|吸尘器|净水器)(?:的)?(?:滤芯|滤网)|(?:手机|电脑|笔记本|耳机|吹风机|适配器)(?:保护)?(?:支架|外壳)|(?:air purifier|vacuum cleaner) filter|power adapter (?:cable|cord)|电动牙刷头|electric toothbrush head/.test(q))
      return {...empty,hint:"该品名可能是配件。请补充配件的具体功能和材质，避免按整机试算。"};
    if(/电动螺丝|电动修枝|传动皮带|皮带轮|电源适配器外壳|工业吹风机|充电器外壳|手机充电器线|\b(?:electric|cordless) screwdriver\b/.test(q))return empty;
    const p=specialize(profileFor(q),raw,q);
    let ranked=[];
    if(p){
      for(const item of index.items){
        if(inFamily(item[0],p.prefixes)<0)continue;
        const match=branchRank(p,q,item[0],path(item));
        if(match)ranked.push({item,score:match[0],title:match[1]});
      }
    }else{
      // Do not turn an unknown accessory into a finished phone/computer.
      if(/(?:手机|耳机|电脑|笔记本|平板)(?:保护)?(?:套|壳|膜|支架|包|盒)|\b(?:phone|laptop|tablet) (?:cover|stand|holder|sleeve|protector)\b/.test(q))return empty;
      ranked=lexical(q,nodes,index.items);
    }
    if(!ranked.length)return empty;
    if(p?.matched && !ranked.some(r=>r.item[0]===p.requestedCode))
      return {...empty,hint:"当前版本缺少对应的功率段，请按用途和功率核对第 85 章。"};
    ranked.sort((a,b)=>b.score-a.score || a.item[0].localeCompare(b.item[0]));
    const items=ranked.slice(0,limit).map(({item,title})=>({
      code:item[0],general:item[1],title:title||describe(path(item))
    }));
    const steps=p?.steps?.filter(step=>items.some(item=>item.code===step.code))||[];
    return {label:p?.label||"",hint:p?.hint||genericHint,total:ranked.length,items,steps,matched:!!p?.matched};
  };
}

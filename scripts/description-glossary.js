// Match whole HTS fragments only. These drafts remain eligible for model review.
const phrases = new Map([
  ["Scaled (whether or not heads, viscera and/or fins have been removed, but not otherwise processed), in immediate containers weighing with their contents 6.8 kg or less", "已去鳞（不论是否去头、去内脏和（或）去鳍，但未经其他加工），每件连同直接包装重量不超过6.8千克的"],
  ["Skinned, whether or not divided into pieces, and frozen into blocks each weighing over 4.5 kg, imported to be minced, ground or cut into pieces of uniform weights and dimensions", "已去皮，不论是否分切，冻成每块重量超过4.5千克的块状，进口后供切碎、绞碎或切成重量和尺寸均一致的块的"],
  ["Panels not exceeding in any dimension 3.6 mm in thickness, 1.2 m in width and 2.2 m in length", "厚度不超过3.6毫米、宽度不超过1.2米且长度不超过2.2米的板材"],
  ["Having an outer surface impregnated, coated, covered or laminated with rubber or plastics material which completely obscures the underlying fabric", "外表面用橡胶或塑料浸渍、涂布、覆盖或层压，且完全遮盖底层织物的"],
  ["With cutting part containing by weight over 0.2 percent of chromium, molybdenum, or tungsten or over 0.1 percent of vanadium", "切削部分按重量计含铬、钼或钨超过0.2%，或含钒超过0.1%的"],
  ["With strap, band or bracelet of textile material or of base metal, whether or not gold- or silver-plated", "配有纺织材料或贱金属制的表带或表链，不论是否镀金或镀银"],
  ["If entered for consumption outside the above stated period, or if withdrawn for consumption at any time", "在上述期间以外申报进口供消费，或在任何时间提取出库供消费的"],
  ["Tiles, the largest surface area of which is capable of being enclosed in a square the side of which is 30 cm or less", "最大表面可完全置于边长不超过30厘米的正方形内的砖"],
  ["Heat-treatable industrial alloys of a kind described in statistical note 7 to this chapter", "本章统计注释7所述的可热处理工业合金"],
  ["If entered for consumption during the period from May 1 to August 31, inclusive, in any year", "在任何一年的5月1日至8月31日（含首尾两日）期间申报进口供消费的"],
  ["In containers holding less than 1.4 kg", "容器装量不足1.4千克的"],
  ["With textile components in which vegetable fibers predominate by weight over any other single textile fiber", "纺织部分中植物纤维的重量超过其他任何一种单一纺织纤维的"],
  ["With textile components in which man-made fibers predominate by weight over any other single textile fiber", "纺织部分中化学纤维的重量超过其他任何一种单一纺织纤维的"],
  ["Not surface covered (except for oil treatment)", "表面未经覆盖的（涂油处理除外）"],
  ["Of man-made textile materials", "化学纤维纺织材料制"],
  ["Over 70 percent by weight of rubber or plastics", "橡胶或塑料按重量计超过70%的"],
  ["Open-work fabrics, warp knit (229)", "经编透孔织物（229）"],
  ["Tennis shoes, basketball shoes, gym shoes, training shoes and the like", "网球鞋、篮球鞋、体操鞋、训练鞋及类似鞋类"],
  ["The largest surface area of which is capable of being enclosed in a square the side of which is less than 7 cm", "最大表面可完全置于边长小于7厘米的正方形内的"],
  ["Ostriches; emus (Dromaius novaehollandiae)", "鸵鸟；鸸鹋（Dromaius novaehollandiae）"],
  ["Koi (common) carp (Cyprinus carpio)", "锦鲤（普通鲤）（Cyprinus carpio）"],
  ["Bighead carp (Aristichthys nobilis)", "鳙鱼（Aristichthys nobilis）"],
  ["Atlantic salmon (Salmo salar)", "大西洋鲑（Salmo salar）"],
  ["Atlantic Salmon (Salmo salar)", "大西洋鲑（Salmo salar）"],
  ["Sole (Solea spp.)", "鳎鱼（Solea spp.）"],
  ["Turbots (Psetta maxima)", "大菱鲆（Psetta maxima）"],
  ["Bigeye tunas (Thunnus obesus)", "大眼金枪鱼（Thunnus obesus）"],
  ["Southern Bluefin tunas (Thunnus maccoyii)", "南方蓝鳍金枪鱼（Thunnus maccoyii）"],
  ["Southern bluefin tunas (Thunnus maccoyii)", "南方蓝鳍金枪鱼（Thunnus maccoyii）"],
  ["Anchovies (Engraulis spp.)", "鳀鱼（Engraulis spp.）"],
  ["Cobia (Rachycentron canadum)", "军曹鱼（Rachycentron canadum）"],
  ["Swordfish (Xiphias gladius)", "剑鱼（Xiphias gladius）"],
  ["Haddock (Melanogrammus aeglefinus)", "黑线鳕（Melanogrammus aeglefinus）"],
  ["Alaska pollock (Theragra chalcogramma)", "黄线狭鳕（Theragra chalcogramma）"],
  ["Tilapias (Oreochromis spp.)", "罗非鱼（Oreochromis spp.）"],
  ["Toothfish (Dissostichus spp.)", "犬牙鱼（Dissostichus spp.）"],
  ["Sable fish (Anoplopoma fimbria)", "裸盖鱼（Anoplopoma fimbria）"],
  ["Monkfish (Lophius spp.)", "鮟鱇鱼（Lophius spp.）"],
  ["Sockeye salmon (red salmon) (Oncorhynchus nerka)", "红鲑（Oncorhynchus nerka）"],
  ["Antarctic krill (Euphausia superba)", "南极磷虾（Euphausia superba）"],
  ["Peas (Pisum sativum)", "豌豆（Pisum sativum）"],
  ["Truffles (Tuber spp.)", "松露（Tuber spp.）"],
  ["Of maple (Acer spp.)", "枫木制（Acer spp.）"],
  ["Of beech (Fagus spp.)", "山毛榉木制（Fagus spp.）"],
  ["Of teak (Tectona spp.)", "柚木制（Tectona spp.）"],
  ["Of birch (Betula spp.)", "桦木制（Betula spp.）"],
  ["Walnut (Juglans spp.)", "胡桃木（Juglans spp.）"],
  ["Of copper-tin base alloys (bronze)", "铜锡基合金（青铜）制"],
  ["With self-contained electric motor", "装有独立电动机的"],
  ["Tin tubes, pipes and tube or pipe fittings (for example, couplings, elbows, sleeves)", "锡管及锡制管子附件（例如接头、弯头、套管）"],
  ["Manicure or pedicure sets and instruments (including nail files), and parts thereof", "修指甲或修脚用成套用具及器具（包括指甲锉）及其零件"],
  ["Oxide", "氧化物"],
  ["Head-on", "带头的"],
  ["O-Rings", "O形密封圈"],
  ["V-belts", "三角传动带（V带）"],
  ["I-beams", "工字梁"],
  ["In-shell", "带壳的"],
  ["Hair-nets", "发网"],
  ["Hand-held", "手持式"],
  ["Sun-cured", "日晒干燥的"],
  ["Non-ionic", "非离子型"],
  ["Multi-ply", "多层的"],
  ["Ski-suits", "滑雪套装"],
  ["Wheel-type", "轮式"],
  ["End-jointed", "端接的"],
  ["Spring-type", "弹簧式"],
  ["Plasma-type", "等离子型"],
  ["Half-shafts", "半轴"],
  ["Hand-knotted", "手工打结的"],
  ["Leg-warmers", "保暖腿套"],
  ["Tie-rod type", "拉杆式"],
  ["Wind-powered", "风力驱动的"],
  ["Push-button", "按钮式"],
  ["Lamp-holders", "灯座"],
  ["Of cast-iron", "铸铁制"],
  ["Paper-wrapped", "纸包的"],
  ["Three-wheeled", "三轮的"],
  ["Finger-jointed", "指接的"],
  ["Hand-made lace", "手工花边"],
  ["Grain-oriented", "晶粒取向的"],
  ["Self-propelled", "自推进式"],
  ["Servo-presses", "伺服压力机"],
  ["Single-in-line", "单列直插式"],
  ["Of X-ray tubes", "X射线管用的"],
  ["Of amino-resins", "氨基树脂制"],
  ["On-the-highway", "公路用"],
  ["Off-the-highway", "非公路用"],
  ["Self-copy paper", "自印复写纸"],
  ["Non-agglomerated", "未结团的"],
  ["Lead-tin solders", "铅锡焊料"],
  ["Other, cold-drawn", "其他，冷拔的"],
  ["Non-driving axles", "非驱动桥"],
  ["Lawn-tennis balls", "网球"],
  ["Ice-hockey sticks", "冰球杆"],
  ["Non-alcoholic beer", "无酒精啤酒"],
  ["Milk-based drinks", "以乳为基础的饮料"],
  ["Virginia sun-cured", "弗吉尼亚型晒烟"],
  ["Virginia fire-cured", "弗吉尼亚型熏烟"],
  ["Fire-cured Kentucky and Tennessee", "肯塔基型和田纳西型熏烟"],
  ["Of glass-ceramics", "微晶玻璃制"],
  ["Sheath-type knives", "带鞘刀"],
  ["Non-rotating type", "非旋转式"],
  ["Sunflower-seed oil", "葵花籽油"],
  ["Sub-bituminous coal", "次烟煤"],
  ["Motion-picture film", "电影胶片"],
  ["Other amino-resins", "其他氨基树脂"],
  ["High-strength steel", "高强度钢"],
  ["Heat-resisting steel", "耐热钢"],
  ["Magnetic tape-type", "磁带式"],
  ["Non-high definition", "非高清晰度的"],
  ["Light-sensing tubes", "光敏管"],
  ["Self-tapping screws", "自攻螺钉"],
  ["Pre-cooked and frozen", "预煮后冷冻的"],
  ["Of polyvinyl chloride", "聚氯乙烯制"],
  ["Paper-forming fabrics", "造纸用成形网"],
  ["Piezo-electric quartz", "压电石英"],
  ["Sleepers (cross-ties)", "铁路轨枕（枕木）"],
  ["Lithium-ion batteries", "锂离子电池"],
  ["Hand-drying apparatus", "干手机"],
  ["Metal oxide varistors", "金属氧化物压敏电阻器"],
  ["Of cathode-ray tubes", "阴极射线管用的"],
  ["System on chip (SoCs)", "片上系统"],
  ["Jet fuel, naphtha-type", "石脑油型喷气燃料"],
  ["Kerosene-type jet fuel", "煤油型喷气燃料"],
  ["Spliced or end-jointed", "拼接或端接的"],
  ["Of man-made filaments", "化学纤维长丝制"],
  ["Products described in additional U.S. note 3 to section VI", "第六类美国附加注释3所述的产品"],
  ["If entered during the effective period of safeguards based upon value", "在按价值实施的保障措施有效期内申报进口的"],
  ["If entered during the effective period of safeguards based upon quantity announced by the Secretary of Agriculture", "在美国农业部长公布的按数量实施的保障措施有效期内申报进口的"],
  ["Of high-nickel alloy steel", "高镍合金钢制"],
  ["Of ball-bearing steel", "滚珠轴承钢制"],
  ["Of high-strength steel", "高强度钢制"],
  ["Of high-speed steel", "高速钢制"],
  ["Of copper-zinc base alloys (brass)", "铜锌基合金（黄铜）制"],
  ["Not cold-formed", "未经冷成形的"],
  ["With a video display diagonal not exceeding 34.29 cm", "视频显示屏对角线长度不超过34.29厘米的"],
  ["Monofilament; multifilament, untwisted or with twist of less than 5 turns per meter", "单丝；未加捻或每米捻度不足5捻的复丝"],
  ["Multifilament, with twist of 5 turns or more per meter (606)", "每米捻度为5捻或以上的复丝（606）"],
  ["Coveralls, jumpsuits and similar apparel", "连体工作服、连身裤及类似服装"],
  ["Round, of a kind described in statistical note 2 to this chapter", "本章统计注释2所述的圆形产品"],
  ["In containers each holding over 4 liters", "每个容器装量超过4升的"],
  ["In containers each holding not over 4 liters", "每个容器装量不超过4升的"],
  ["In bulk or in immediate containers weighing with their contents over 6.8 kg each", "散装或每件连同直接包装重量超过6.8千克的"],
  ["In immediate containers weighing with their contents 6.8 kg or less each", "每件连同直接包装重量不超过6.8千克的"],
  ["Weighing with the immediate container under 18 kg", "连同直接包装重量不足18千克的"],
  ["Not surface covered, or surface covered with a clear or transparent material which does not obscure the grain, texture or markings of the face ply", "表面未覆盖，或仅覆盖清透或透明材料且不遮挡面板木纹、质地或斑纹的"],
  ["In strips or rolls of a width exceeding 15 cm or in rectangular (including square) sheets with one side exceeding 36 cm and the other side exceeding 15 cm in the unfolded state", "宽度超过15厘米的条状或卷状，或展开后一边超过36厘米、另一边超过15厘米的矩形（包括正方形）片状"],
  ["Mixed mainly or solely with wool or fine animal hair (220)", "主要或仅与羊毛或动物细毛混纺的（220）"],
  ["Insulated, for cold weather protection (659)", "用于防寒的保暖型（659）"],
  ["Silica filament fabric of filaments with silica content greater than 93 percent (622)", "由二氧化硅含量超过93%的二氧化硅长丝制成的织物（622）"],
  ["Containing more than 500 ppm of sulfur", "硫含量超过百万分之500的"],
  ["Containing not more than 15 ppm of sulfur", "硫含量不超过百万分之15的"],
  ["Containing more than 15 ppm but not more than 500 ppm of sulfur", "硫含量超过百万分之15但不超过百万分之500的"],
  ["With two or more colors in the warp and/or the filling", "经纱和（或）纬纱有两种或以上颜色的"],
  ["Telephone, telegraph and electrical power poles", "电话、电报及输电用电杆"],
  ["Tapestry fabrics and upholstery fabrics of a weight not exceeding 140 g/m2 (414)", "每平方米重量不超过140克的挂毯织物及家具装饰织物（414）"],
  ["Tapestry fabrics and upholstery fabrics of a weight exceeding 300 g/m2 (414)", "每平方米重量超过300克的挂毯织物及家具装饰织物（414）"],
  ["Open-work fabrics (229)", "透孔织物（229）"],
  ["Stitch-bonded goods (223)", "缝编制品（223）"],
  ["Waistcoats imported as parts of suits (359)", "作为西服套装组成部分进口的背心（359）"],
  ["Overcoats, carcoats, capes, cloaks and similar coats", "大衣、短大衣、披肩、斗篷及类似外套"],
  ["Pillowcases, other than bolster cases (360)", "枕套，长枕套除外（360）"],
  ["Weighing 185 grams or less per square meter (622)", "每平方米重量不超过185克的（622）"],
  ["Of yarns of different colors, except blue denim or jacquard weave (218)", "用不同颜色的纱线织成的，蓝色牛仔布或提花织物除外（218）"],
  ["Having engines with more than 4 cylinders but not more than 6 cylinders", "装有超过4缸但不超过6缸的发动机的"],
  ["Having engines with more than 6 cylinders", "装有超过6缸的发动机的"],
  ["Having a width less than four times the thickness", "宽度小于厚度四倍的"],
  ["Having a width measuring less than four times the thickness", "宽度小于厚度四倍的"],
  ["Printed in whole or in part by a lithographic process", "全部或部分采用平版印刷的"],
  ["Wholly or in part of fine animal hair", "全部或部分由动物细毛制成的"],
  ["Wholly or in part of braid", "全部或部分由编带制成的"],
  ["Not in part of braid", "不含编带的"],
  ["With a face ply of birch (Betula spp.)", "面板为桦木（桦木属）的"],
  ["With a face ply of walnut (Juglans spp.)", "面板为胡桃木（胡桃属）的"]
]);

const templates = [
  [/^Insulated, for cold weather protection \((\d{3})\)$/, "用于防寒的保暖型（$1）"],
  [/^Coveralls, jumpsuits and similar apparel \((\d{3})\)$/, "连体工作服、连身裤及类似服装（$1）"],
  [/^Purchased and entered pursuant to the Secretary of Agriculture's Special Cotton Import Quota Announcement Number (\d+)$/, "根据美国农业部长第$1号特别棉花进口配额公告购买并申报进口的"],
  [/^Provided for in subheadings enumerated in U\.S\. note (\d+\([a-z]\)) to this subchapter$/, "归入本分章美国注释$1列举的子目的"],
  [/^Goods of Canada provided for in note (\d+\([a-zA-Z]\)) *to this subchapter$/, "本分章注释$1所列的加拿大货物"],
  [/^Goods of Mexico or goods of the United States provided for in note (\d+\([a-zA-Z]\)) to this subchapter$/, "本分章注释$1所列的墨西哥货物或美国货物"],
  [/^Goods provided for in note (\d+(?:\([a-zA-Z0-9]\)){1,2}) to this subchapter$/, "本分章注释$1所列的货物"],
  [/^Jackets and blazers described in heading (\d{4}) \((\d{3})\)$/, "品目$1所述的上衣及西装外套（$2）"],
  [/^Jackets and jacket-type garments excluded from heading (\d{4}) \((\d{3})\)$/, "品目$1不包括的夹克及夹克式服装（$2）"],
  [/^Parts and accessories of machines of heading (\d{4}) or of their auxiliary machinery$/, "品目$1所列机器或其辅助机械的零件及附件"],
  [/^Of articles covered by subheading (\d{4}\.\d{2}(?:\.\d{2})?)$/, "子目$1所列物品的"]
];

const measures = new Map([
  ["Having a wall thickness", "壁厚"], ["Having an outside diameter", "外径"],
  ["With a diameter", "直径"], ["Of a width", "宽度"],
  ["With a maximum cross-sectional dimension", "最大横截面尺寸"],
  ["With a diameter or cross section measuring", "直径或横截面尺寸"],
  ["Having a power handling capacity", "额定容量"], ["Of an output", "输出功率"],
  ["With a net engine power", "发动机净功率"], ["Of a cylinder capacity", "气缸排量"]
]);
const units = new Map([
  ["mm", "毫米"], ["cm", "厘米"], ["cc", "立方厘米"], ["kW", "千瓦"],
  ["W", "瓦"], ["kVA", "千伏安"], ["VA", "伏安"]
]);
const comparisons = new Map([
  ["less than", "小于"], ["under", "低于"], ["not exceeding", "不超过"],
  ["not over", "不超过"], ["exceeding", "超过"], ["over", "超过"],
  ["or more", "不低于"], ["or greater", "不低于"], ["or less", "不超过"]
]);

function measureFragment(text) {
  const match = text.match(/^(?:(less than|under|not exceeding|not over|exceeding|over) )?(\d+(?:,\d{3})*(?:\.\d+)?) (mm|cm|cc|kW|W|kVA|VA)(?: (or more|or greater|or less))?$/);
  if (!match) return "";
  const [, prefix, value, unit, suffix] = match;
  if (Boolean(prefix) === Boolean(suffix)) return "";
  return comparisons.get(prefix || suffix) + value + units.get(unit);
}

function translateFragment(text) {
  if (phrases.has(text)) return phrases.get(text);
  for (const [pattern, replacement] of templates) {
    if (pattern.test(text)) return text.replace(pattern, replacement);
  }
  const list = text.match(/^(Goods provided|Provided) for in subheadings? (.+)$/);
  if (list) {
    const codes = list[2].split(/,? or |, /);
    if (codes.every(code => /^\d{4}\.\d{2}(?:\.\d{2})?$/.test(code))) {
      return "归入子目" + list[2].replace(/,? or /g, "或").replace(/, /g, "、")
        + (list[1] === "Provided" ? "的" : "的货物");
    }
  }
  for (const [label, zh] of measures) {
    if (!text.startsWith(label + " ")) continue;
    const bounds = text.slice(label.length + 1).replace(/^of /, "").split(" but ");
    const translated = bounds.map(measureFragment);
    if (bounds.length <= 2 && translated.every(Boolean)) return zh + translated.join("但") + "的";
  }
  return "";
}

export function lookupGlossary(description) {
  const text = description.replace(/\s+/g, " ").trim();
  const translated = translateFragment(text.replace(/\s*[:.]$/, ""));
  return translated && translated + (text.endsWith(":") ? "：" : "");
}

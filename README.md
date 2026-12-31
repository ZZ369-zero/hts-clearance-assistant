# 美国 HTS 清关税金助手

一个网页版 MVP：查询美国 HTS CODE 和税率、按章节浏览全品类、估算进口税金，并通过 USITC 官方 HTS 接口刷新数据。

## 运行

```powershell
node server.js
```

打开：

```text
http://localhost:4173
```

## 数据源

- HTS 查询、章节数据、版本信息来自 USITC HTS：`https://hts.usitc.gov/`
- 服务端对官方接口做短时缓存，点击页面右上角刷新按钮会清空缓存并重新拉取。

## 已实现

- 商品名 / HTS CODE 查询。
- 常见中文品名简单映射到英文关键词。
- 商品描述中英双语展示；中文为内置词典辅助翻译，英文保留 USITC 原文。
- 清关方案切换：T01 Formal Entry / T11 Informal Entry。
- 运输方式切换：海运 / 空运，海运默认纳入 HMF，空运默认关闭 HMF。
- 01-99 章全品类浏览。
- 税率详情、单位、脚注、附加税字段展示。
- 从脚注提取 Chapter 99 附加税编码，并在选中商品后单独展示附加税税率。
- 进口税金估算：普通从价税、手动附加税、固定税额、MPF、HMF。
- 可录入清关服务费，并在总额中单独体现。

### 越南、印度、墨西哥和加拿大输美分项试算

在查询栏右侧选择原产国，再查十位商品号。静态模式按快照美东日期试算第 01–97 章一般商业进口。默认单列普通关税和可能的新 301 金额。选“假设不适用排除”才按该情形合计。支持 Free、单一从价税和每件美分加从价税。232、双反、其他贸易措施及 MPF/HMF 等均需独立核实。

- [CBP 执行指引 69326983](https://content.govdelivery.com/accounts/USDHSCBP/bulletins/421d887) 与 [USITC 2026 Rev 24 第 99 章注释 52](https://hts.usitc.gov/reststop/file?release=2026HTSRev24&filename=Chapter%2099#page=566) 及 [2027 基础版同一注释](https://hts.usitc.gov/reststop/file?release=2027HTSBasic&filename=Chapter%2099#page=566) 用于校对四国条款。9903.05.86 只按注释 52(b) 的八位清单处理。其他条件排除待逐项核实。
- 对墨西哥、加拿大，只有已核原产资格和证明并按 USMCA 免税申报时才可选协定情形。仅有 Free 或 S 不足以确定，详见[一般注释 11](https://learning.usitc.gov/hts-docs/documents/General%20Note%2011.pdf)。本工具未覆盖配额、S+ 专项待遇和特殊章节。
- 试算绑定已复核的税表版本。换版后请重新核对四国税项、排除范围和 52(b) 清单，更新 `public/origin-estimate.js` 的校验值并运行 `npm run check:ustr-exclusions`。清单校验使用安全上下文，请在 localhost、127.0.0.1 或 HTTPS 使用。

## 注意

HTS 中存在复合税率、数量税率、Chapter 99 附加税、配额、反倾销/反补贴等情形。本工具会自动解析简单百分比税率；其他情形需要人工确认后录入计算器。

## 本地发布前核查

合并各来源的快照后，依次运行 `npm run check` 和 `npm run check:preflight`。后者只读取本地文件，按执行时刻检查来源时效、CBP 指令、监管源表、政策依据、译文与税表版本及各章行数。第 91 章按统计注释展开的报告号另计。预检不访问线上服务，不刷新时间或自动发布。

超时、缺文件、证据版本冲突或核查中清单变化会导致预检失败。应核对各来源的实际获取记录，更新对应数据并重建清单后再检。待复核项目会单列，仍须按商品与案件核对。通过预检不能证明每个税号的适用条件已经确认。

## GitHub Pages + GitHub Actions 静态部署

本项目已支持 GitHub Pages 静态部署模式。部署后页面不再依赖常驻 Node 后台，而是读取 `public/data/*.json` 快照数据。

静态数据生成命令：

```powershell
npm run export:static
```

GitHub Pages 的同步任务由 `.github/workflows/static-pages.yml` 运行。计划时间以 UTC 为准，Actions 排队可能延迟。北京时间每天 08:17、20:17 各启动一次（UTC 00:17、12:17）。手动更新和代码发布仍可触发部署。浏览器只加载已发布的快照。

- HTS、Chapter 99、对华 301 和政策监控每 12 小时计划更新一次。每次定时更新均全量导出 HTS，失败时保留可用快照并记录异常。
- Section 122 原措施移入历史归档，每 24 小时检索联邦公报候选公告，新公告需复核。
- Section 232 清单每 12 小时检查。
- EPA 和 FDA 每 12 小时检查 CustomsInfo 的六张税号表与官方指引。数据中心区分源表日期、抓取时间和公告核对时间。
  FDA 对照 CBP 历史公告的 11 个十位号，EPA 对照标记类别和变动数量。两者都没有取得完整的 ACE 实时清单。源表版本、抽查记录或实际标记不符时，页面撤下公告一致提示。
  [USITC 2017 对照表](https://www.usitc.gov/publications/tariff_affairs/usitc_inv-1205-11_hs_2017_final_508.pdf#page=212)列出 1901.10.8500 与 1901.10.4400 的对应关系。[修订文本](https://www.usitc.gov/publications/tariff_affairs/pub4653.pdf#page=33)列有新子目。换号只用于查找记录，监管标记按现行号独立核对。
- AD/CVD 每 12 小时检查站点、发现候选案号并轮查至多 32 个 ITA 案件。未提供新 CSV 时沿用基础快照。十位编码匹配用于提示，案件范围和税率需另外确认。
  - [美国商务部 A-570-899](https://beta.trade.gov/adcvd?adcvdcase=A-570-899) 的范围原文列出原税号 3921.19.0000 及拆分后的 3921.19.0010、3921.19.0090。页面提示核查中国艺术画布的书面范围，不自动计入反倾销税。
- 棉费 Import Assessment 每 24 小时检查。
- 中文翻译并入每天两次的定时更新，每次处理一批。定时翻译失败时保留导出的词库，下一轮再尝试，不另外启动发布。每批默认 60 条，约 80% 补缺译，20% 复核已有中文，任一队列不足时由另一队列补齐。优先尝试失败次数少、能覆盖更多行的词条。整批未通过时保留尝试次数，下次轮换。

### 双反历史税号核对

查询旧号时先查现行税表。已换号的商品按材质、尺寸、用途等条件选择现行十位号。缺少换号依据时只显示中国原产的历史案件线索，不带入保证金率。可用 `0306170003` 查看养殖与非养殖分支，用 `7306305025` 核对两个外径分支的反倾销和反补贴记录。

- `public/adcvd-transfers.js` 仅提供导航和出处。2022 年跨版对照需同时核对 [USITC 对照表](https://www.usitc.gov/publications/other/pub5171.pdf#page=303)、[实施文本](https://www.usitc.gov/publications/tariff_affairs/pub5240.pdf#page=166)和[历史版本](https://www.usitc.gov/harmonized_tariff_information/hts/archive/list?page=3)。后续再次拆分时逐段保留来源。对照冲突须单独标明。
- `scripts/source-integrity.js` 逐个旧号检查所有现行分支，再由 `public/adcvd-index.js` 按原案号分别核对。各分支均有同案十位记录或已核书面依据才可结束编码核对。仅有八位号、相邻号、旧别名、沿用的快照或另一案号都不够。案件适用范围仍需核对书面描述和后续裁定，参见 [ITA 案件示例](https://beta.trade.gov/adcvd?adcvdcase=A-570-893)。
- 调整后运行 `node scripts/check-review-evidence.js` 和 `npm run check`。发布前重新生成清单的完整性统计，保持各数据源实际抓取时间。

### 双反企业保证金公告核查

在数据同步中心展开“对华反倾销 / 反补贴案件检索”，按案号、完整企业子案号、CBP 消息号、商品或 HTS 缩小范围，再查企业英文名。也可在商品详情的“保证金公告”里直接筛选。例用 8708.29.5150 和 Ningbo Scarman Auto Parts 对照[货厢盖修正初裁](https://www.govinfo.gov/content/pkg/FR-2026-11-02/html/2026-22353.htm)。艺术画布 A-570-899 的[续令](https://www.govinfo.gov/content/pkg/FR-2022-10-12/html/2022-22152.htm)没有企业表，仅提供范围及指令核查入口。

- 第十一批核查了 54 个案号对应的 54 份 [CBP 公开指令](https://trade.cbp.dhs.gov/ace/adcvd/adcvd-public/)（2026-12-30 UTC）。原有 38 份公报涉及 37 案，另补 17 案。1 案按停止暂停清算指令隐藏原比例，余下 53 案有 388 条列名企业或产销组合及 39 条中国统一实体或其他企业记录。部分征税令引用之前的终裁表，须同时查阅两份文件。企业名筛选只定位文本，实际适用须核对书面范围、生产商和出口商、关联企业、入境日、临时措施空档、复审及 [CBP 指令](https://trade.cbp.dhs.gov/ace/adcvd/adcvd-public/)。反倾销与反补贴分别手动录入，保证金估算不代表最终清算。
- [活性炭行政复审结果](https://www.govinfo.gov/content/pkg/FR-2026-12-21/html/2026-25918.htm)中的金额为美元/公斤。核对出口商和附录 II、III 后，可在专项税费选择按重量试算并手动填写单价和重量。切换单位会清空 AD 输入，不改变单独录入的 CVD 或棉费。
- [C-570-915](https://www.govinfo.gov/content/pkg/FR-2026-11-24/html/2026-23940.htm) 公告摘要与正文不一致，可查子案号 `C-570-915-004` 或消息 `6335406` 对照执行依据。[C-570-229](https://www.govinfo.gov/content/pkg/FR-2026-12-04/html/2026-24569.htm) 按消息 `6343401` 分别标注暂停清算与收保证金的日期。大直径石墨电极按消息 `6331403` 更新反倾销保证金参考，反补贴按 `6331401` 标注自 2026-11-27 起停止暂停清算，早期入境及后续恢复须另查。
- 仅将企业全名、产销角色、单位和数值一致的原公告行与子案号关联。修正前指令、缺位子案号及其他国家案号不作当前企业子案号使用。对明确列名归入统一实体的企业标明 `-000`，查无结果不套用统一实体率。消息号可以在 ACE 的 Message #/Case # 栏复查。
- [轮胎复审](https://www.govinfo.gov/content/pkg/FR-2026-11-24/html/2026-23939.htm)可用 `6335403` 和 `Triangle Tyre` 检索。输入已停用的 `A-570-016-183` 仅提示核对消息及入境日。另补[卧室木家具](https://www.govinfo.gov/content/pkg/FR-2026-08-12/html/2026-16446.htm)、[圆锥滚子轴承](https://www.govinfo.gov/content/pkg/FR-2026-09-21/html/2026-19262.htm)、[制冷剂 R-134a](https://www.govinfo.gov/content/pkg/FR-2026-06-22/html/2026-12506.htm)与[味精](https://www.govinfo.gov/content/pkg/FR-2026-06-16/html/2026-12101.htm)。味精案仅列中国统一实体条款。
- GitHub Pages 同步工作流在北京时间 08:17、20:17 以及全量或双反更新时运行 `npm run monitor:cbp`。脚本逐案查 ACE 公开索引、消息头和正文，核对编号、状态、日期、指纹和同日或后续相关消息。仅把核查时间、消息号、版本及结果写入 `public/data/cbp-status.json`。每日 14:47 及部署后由只读工作流检查已发布状态及时间，异常在数据中心和 Actions 摘要显示。时间为计划值。
- 发现指令停用、公开记录缺失、后续指令、消息变更、网络失败或版本不一致时，暂停该案金额，保留上次成功时间。单纯超时未运行，满 18 小时提醒，满 36 小时暂停。两项为本工具的更新时限，不能用作法定到期日。最新核查失败时不清除已有停用预警。核查恢复并与原依据一致，且 ITA 和公报校验通过后可重新展示。
- 运行 `npm run check:cbp-sources`（PowerShell 7、Python、Node.js）严格复查 54 案及新增 17 份联邦公报 XML。原始响应在忽略的 `.tools/cbp-*` 目录，离线复核用 `python scripts/review-cbp.py <目录>`。人工核对变更后维护 `scripts/cbp-pins.json` 和规则，用 `--write` 生成公开表，再运行 `npm run monitor:cbp` 和 `npm run check`。自动任务不改写税率或企业关系。
- 沿用每日两次的 ITA 和联邦公报检查。抓取失败、案件页沿用旧记录、范围指纹变化、关联公告换版或同日多公告冲突时，相关企业表暂停展示。更新后的静态清单记录暂停案号及原因。公告表按审核版本冻结，不自动将新公告的数值用于试算。
- 手动执行 `npm run check:deposit-sources`，重新下载联邦公报 XML 并比对原文指纹、案号、国家、列名和提取结果。离线复核可执行 `python scripts/review-deposit-tables.py --source-dir <目录>`，原文按文号末五位命名，例如 `22353.xml`。复核新公告和脚注、修正关系、列别与日期后，维护脚本中的固定清单并加 `--write` 重建表，再运行 `npm run check`。

### 双反历史号与商品条件

历史编码按十位、八位和六位分别显示待核内容。数据中心只有在全部现行分支都有同案独立列名且没有证据冲突时才结束编码核对。案件适用范围、企业及入境日另外核查。

- 旧号 `8202390000`、`6804210000` 分别按 2011、2015、2019 年 USITC 变更表查找锯片分支。[A-570-900 书面范围](https://www.govinfo.gov/content/pkg/FR-2026-11-16/html/2026-23253.htm)另列排除条件。
- `2818102000` 的两个分支见 [USITC 第 37 页](https://www.usitc.gov/publications/701_731/pub5645.pdf#page=37)。精制棕刚玉 A-570-882 的提示只在对应命中时显示。铸造焦旧号 `2704000010` 仅按[案件公告](https://www.govinfo.gov/content/pkg/FR-2023-10-31/html/2023-23963.htm)给出线索。
- `3907600030` 经 2017 年换号和 [2019 年再拆分](https://www.usitc.gov/tariff_affairs/documents/fall_2018_484_f_meeting_minutes_summary.pdf#page=5)展示四个归类分支。[USITC 第 93 页](https://www.usitc.gov/publications/701_731/pub5298.pdf#page=93)正文与脚注 18 的 3907.69 尾号有差异。按[反倾销公告](https://www.govinfo.gov/content/pkg/FR-2022-04-13/html/2022-07863.htm)和[反补贴公告](https://www.govinfo.gov/content/pkg/FR-2022-04-11/html/2022-07721.htm)分别核对商品条件。
- `public/adcvd-guidance.js` 只解释已匹配的案号。原文有变、抓取失败、记录重复或沿用旧记录时暂停引用商品条件。更新提示前请重新比对 ITA 书面范围及公报，不能只更新摘要值。

### 301 排除期限与 232 换号复核

数据中心分别列出 `9903.88.69` 和 `9903.88.70` 的第 99 章起止日期。按美东日期在截止前 30 天内提醒，剩余 7 天、3 天、1 天和截止当天分别提示。期限冲突、条款重复或日期无法识别时，暂停对应条款的自动排除。公告抓取超时和新公告只提示复核，工具不会自动续期。条款期间仍须结合具体商品和入境条件判断。

232 换号核查从 HTS 索引对应的基础版或修订版下载第 99 章 PDF。固定地址下载失败时才尝试当前版，页眉、版本、时效和来源仍须一致。分别读取注 16(c)(i)–(xi) 全部金属清单及 33(g)、38(i) 车辆零件清单。每组记录条数，重复、整组缺失、缺少旧号或后续号的核查记录时停止使用该比对。2026 第 24 修订版的旧快照仍标明原核查范围为六组。

- 换号表仅供导航。现行十位号、上级税目、未列名和未能比对分别显示。8479909510 须区分钢与铝的依据，8413919044 合并显示两个旧号。旧号不会自动带入附加税或企业保证金，未列名不能确认豁免。
- [2027 年 1 月 1 日换号表](https://www.usitc.gov/tariff_affairs/documents/list_of_committee_changes_for_january_1_2027.pdf) 第 27、30 页分拆 7616995190、8536908585，第 21、35–36 页另列钢管及健身器材变化。若本版仍收录旧号，优先查询该号。新税表提前可见时按美东日期标明预览。
- [2027 基础版第 99 章](https://hts.usitc.gov/reststop/file?release=2027HTSBasic&filename=Chapter%2099) 第 236–242、521、536 页用于比对 232 清单。第 566–578 页注 52 及相关税目已与 2026 第 24 修订版比对。越南、印度、加拿大、墨西哥的试算保留逐项核查及版本限制。

当新页面读到旧版核对记录时，须核实原有的 9903.88.69 起止日期、已核实公告截止日及当前第 99 章原文。新版缺少单个条款时仅暂停该条款，公告期限或第 99 章版本冲突时暂停两条。临时读取失败提示复核，保留此前已识别的冲突。正式发布前在生成快照后强制执行 `npm run check:preflight`，新版发布数据须含两条独立记录及第 99 章生成时间。

每日只读核验和发布后核验均检查两条 301 期限以及 232 核对记录。核对记录满 14 小时、缺失或版次不一致时提示复核。该时限用于检测数据更新延迟。

### 可选的 HTS 补抓监测

监测工具在独立于 GitHub 定时触发器的主机上运行，默认只读。它直接读取 USITC 当前版本和正式站数据，使用 HTS 自己的核查时间，翻译任务不会重置计时。单次命令不注册计划任务。需要 Node.js 20 或更高版本。发现异常时，还需已登录的 GitHub CLI 读取该仓库的主分支和工作流记录。

- `npm run monitor:hts` 只读检查一次。退出码 0 表示正常或补抓请求已提交，2 表示发现需要处理的情况，1 表示检查失败。
- `npm run monitor:hts -- --watch` 每 24 小时只读检查一次。按 Ctrl+C 停止。请仅启动一个实例。
- 获得上线和自动补抓授权后，才使用 `npm run monitor:hts -- --watch --dispatch`。它会按需要触发正式仓库 main 分支已有的 HTS 全量更新及 Pages 发布，不上传本地改动。该操作依赖 GitHub Actions 可用及当前账户具备工作流执行权限。

版本不一致、HTS 更新失败、距检查或全量更新达到 14 小时时，工具会先核对主分支和线上状态。主分支与线上不同、已有任务在执行或排队、工作流完成未满 10 分钟或手动任务完成未满 30 分钟时，暂停补抓。检查失败时不会发起发布。监测按发布清单分别检查 14 个来源。即使 HTS 版本未变，也会将第 99 章的两个线上副本与 USITC 导出表比对。仅 HTS、第 99 章与对华 301 映射属于 HTS 补抓范围。主机休眠、断网或进程退出会中断监测。

### 正式站只读监测

`.github/workflows/monitor-pages.yml` 每天北京时间 14:47（UTC 06:47）独立核对正式站 14 项来源、USITC 第 99 章及发布任务。Pages 工作流结束后另做完整核验，用发布前快照比对税率，下载线上文件运行数据与页面测试。手动启动监测工作流也执行完整核验。任务只有仓库内容及 Actions 的读取权限，不触发补抓。检查结果在 GitHub Actions 的 HTS read-only monitoring 摘要中，异常会标为失败，待核项单独列出。GitHub 调度可能延迟，本地七天试运行独立记录实际间隔。

### 本地七天只读试运行

在 Windows 项目根目录用 PowerShell 运行 `.\scripts\start-monitor-trial.ps1`。需要当前用户已登录 GitHub CLI。脚本会保存本地检测代码和税率基线，注册一个限时、普通权限的 Windows 计划任务并立即首检。试运行入口不接受 `--dispatch`，不修改仓库数据及线上服务。只有当前用户登录且电脑开机时才能执行，断网记录为读取失败，休眠等缺测单独统计。每个 24 小时窗口只做一次复查，期满停止读取网络，保存最终报告。运行同一脚本加 `-Migrate` 可更新既有任务，保留初始基线、历史记录和原截止时间。

- 每天读取正式站发布清单、主分支清单、USITC 版本及 Pages 工作流。计划周期外预留 2 小时调度时间，抓取失败和校验异常仍会在检查时单独记录。切换前的历史检查保留在日志中。
- 每日比对 USITC 第 99 章税号、描述、税率与有效期字段。重读正式站 24 个 JSON 文件，核对 14 项完整性、税号和税率变化，再用冻结的本地代码回放政策及页面测试。与基线不同仅触发复核，不能据此认定计税错误。正式站复验通过才记录对应的成功工作流。
- 打开 `.tools/monitor-7d/report.html` 查看结果，`events.jsonl` 保留记录，`rate-differences.json` 保存最近一次完整核查的变化。Windows 计划任务使用无控制台启动器静默运行。异常和恢复仅写入本地报告与日志，不弹出桌面通知。
- 复核人员可在 `reviews.json` 的 `confirmed` 或 `falsePositive` 数组填写报告中的事件编号，每个编号只归入一类。将独立查证的漏报及证据写入 `missed` 数组。运行 `npm run monitor:trial -- --summary` 刷新统计。没有独立核查的时段无法评估漏报率。
- 如需提前停用，运行 `Disable-ScheduledTask -TaskName (Get-Content .tools/monitor-7d/task.txt)`。试运行目录包含结果与基线，重复启动不会覆盖。

### 维护中文词库

在同步中心查看「商品中文描述缓存」。缺中文为零代表每个英文词条都有中文，已有中文待复核为零代表本地词条已处理完。历史校准统计包含人工指定、模型和结构化化学品规则，不等于全部经人工审校。最终归类请核对英文原文。

搜索结果和详情会给“其他”“零件”等末级描述补上所属类别。长标题以上级编码和摘要显示，展开归类路径可看完整内容。中文层级数不含章名。打开「中英对照」可同时查看各级原文，末级原文保留在标题区。缺译时保留英文。

具体品名只译成“其他”、普通句子中夹杂英文或结构化化学品文本与源文不符时，系统拒用该译文。经比对的整句修正放在 `scripts/reviewed-descriptions.json`，按完整英文匹配。单个税号特有的译法只用于该行。离线重建只读取本地章节和词库，无需启动接口或调用翻译模型。

1. 固定译法和完整句型写在 `scripts/description-glossary.js`。推送到 main 时自动合并到 `public/data/translations.json`，标为待复核。离线重建使用 `npm run export:static:translations`。
2. 需要加速时，在 GitHub Actions 的 Static data and GitHub Pages 中选择 Run workflow，scope 选 translations，单次上限和检查点可设为 60，auto_continue 选 false。开启连续运行会消耗额外的 Copilot 额度。检查点保存后由 Pages 发布。
3. 在同步中心下载待复核清单，或运行 `node scripts/export-description-review.js`。按尝试至少 3 次、缺少中文、影响行数多的顺序展示，附最多 3 个税号和上级例子。没有历史原因时显示“历史原因未记录”。日志 Retry reasons 区分未返回译文、复核未通过、数字或限定词不一致。模型未明确同意时不会计入本轮校准。
4. 可选离线草稿使用本机已安装的 Argos 英中 1.9 模型及 Python 的 ctranslate2、sentencepiece。运行 `python scripts/build-description-drafts.py`，结果追加到本地 `.tools/description-drafts.jsonl`，不会自动发布。按英文原文核对后再将选定译文写入词库。模型来源为 Jörg Tiedemann 和 Santhosh Thottingal 的 OPUS-MT（CC BY 4.0）。

Actions 会生成并提交 `public/data`，然后部署 `public` 到 GitHub Pages。页面在 GitHub Pages 上会自动切换到静态数据模式；本地或云服务器运行 `server.js` 时仍优先使用动态 API。

静态数据导出后会运行政策哨兵校验：

```powershell
npm run check:policy-sentinel
```

当前哨兵覆盖 Section 122 Annex II 豁免、`8471.30.0100` 不计入 122、`6307.90.98.91` 不误继承 `9903.91.01`、相关电子类 Annex II 前缀、`3304100000` 的 AM7/FD2 认证提示、232 清单和 AD/CVD 快照。校验失败时 Actions 会停止提交和部署，避免后台数据刷新成功但页面业务结论仍然异常。

`npm run check:ustr-exclusions` 额外验证 301 排除规则及前端实际计算链路：`3923.21.00.95`（U.S. note 20(vvv)(iii)(8)）和 `8424.90.90.80`（U.S. note 20(vvv)(iii)(12)）是清单列名项，在中国原产及美国入境日期 `2024-06-15` 至 `2027-01-09`（含两端）时，`9903.88.03` 的 25% 由 `9903.88.69` 排除。`8421.39.01.15` 对应 note 20(vvv)(i)(13)，另需用户明确确认商品为电动空气净化设备且单台商品重量低于 36 公斤（不含 36 公斤），才排除 `9903.88.01` 的 25%；未确认或取消勾选时该 25% 仍计入。条件按当前商品保存于本次浏览会话，切换商品不会误用。页面默认按中国原产、当前美国东部日期估算，保留被排除税项及官方依据，但不计入小计或税金。此排除不影响普通关税、新301 `9903.05.31` 的 12.5% 和其他独立税项（包括适用时的 232 铝制品税项）；其他需核商品描述/重量的排除仍保留待核状态。有效期依据 [2026-11-10 官方延期通知](https://www.govinfo.gov/content/pkg/FR-2026-11-10/html/2026-22925.htm)；到期后恢复原有 301 计算，延期须重新核实更新。

确认各上下文均适用且数字、单位和限定条件完整后，把已复核的译文按英文原文为键、中文为值写入 `scripts/reviewed-descriptions.json`。此文件只放确认过的译文，导出后标为 curated，后续模型任务跳过。内置税号和指定词条优先。不同税号含义不同的短语应使用 `public/description-helper.js` 中的税号专用译文。

手动测试静态模式：

```text
http://localhost:4173/?static=1
```

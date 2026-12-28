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

## 注意

HTS 中存在复合税率、数量税率、Chapter 99 附加税、配额、反倾销/反补贴等情形。本工具会自动解析简单百分比税率；其他情形需要人工确认后录入计算器。

## GitHub Pages + GitHub Actions 静态部署

本项目已支持 GitHub Pages 静态部署模式。部署后页面不再依赖常驻 Node 后台，而是读取 `public/data/*.json` 快照数据。

静态数据生成命令：

```powershell
npm run export:static
```

GitHub Pages 的同步任务由 `.github/workflows/static-pages.yml` 运行。计划时间以 UTC 为准，Actions 排队可能延迟。每小时第 7 和第 37 分钟触发，启动时同时检查其他到期的数据源。浏览器只加载已发布的快照。

- HTS、Chapter 99、对华 301 和政策监控每 30 分钟检查。
- Section 122 原措施移入历史归档，每 24 小时检索联邦公报候选公告，新公告需复核。
- Section 232 清单每小时检查。
- EPA 和 FDA 每 12 小时更新 CustomsInfo 标记，并检查官方说明页是否变动。
- AD/CVD 每 6 小时检查站点、发现候选案号并轮查至多 32 个 ITA 案件。未提供新 CSV 时沿用基础快照。十位编码匹配用于提示，案件范围和税率需另外确认。
  - [美国商务部 A-570-899](https://beta.trade.gov/adcvd?adcvdcase=A-570-899) 的范围原文列出原税号 3921.19.0000 及拆分后的 3921.19.0010、3921.19.0090。页面提示核查中国艺术画布的书面范围，不自动计入反倾销税。
- 棉费 Import Assessment 每 24 小时检查。
- 中文翻译缓存每天计划运行 4 次。每批默认 60 条，约 80% 补缺译，20% 复核已有中文，任一队列不足时由另一队列补齐。优先尝试失败次数少、能覆盖更多行的词条。整批未通过时保留尝试次数，下次轮换。

### 维护中文词库

在同步中心查看「商品中文描述缓存」。缺中文为零代表每个英文词条都有中文，已有中文待复核为零代表本地词条已处理完。历史校准统计包含人工指定、模型和结构化化学品规则，不等于全部经人工审校。最终归类请核对英文原文。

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

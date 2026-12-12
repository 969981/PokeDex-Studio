# 产品与技术架构

## 产品定位
收藏图鉴而非存档编辑器；用户可以发现差异、对照普通/异色、查看种族参数、只读导入存档、查看个体及收藏缺失。Windows x64 优先，离线工作，无登录或联网依赖。

## 分层
```mermaid
flowchart TD
 UI[React + TypeScript] --> IPC[Tauri Rust commands]
 IPC --> DB[SQLite: catalog / collection]
 IPC --> ASSET[Local HOME asset pack]
 IPC --> CORE[PKHeX.Core sidecar: JSONL]
 CORE --> SAVE[Read-only local save / PKM]
 BUILD[Asset importer + PKHeX catalog exporter] --> DB
 BUILD --> ASSET
```
- React: Vite、路由、虚拟滚动、TanStack Query/Table、Zustand 用于 UI 状态；暗色/亮色、键盘导航、简繁中/英日。
- Rust: serde、rusqlite (bundled)、image PNG/WebP、sha2、tracing；资源校验、数据库迁移、查询和本地收藏持久化。运行时无任意 shell 命令，无远程页面权限。Tauri capability 按窗口最小授权。
- PKHeX: 固定提交 cd20cbed02fb817663cd52ee711418a5d4563a4c (969981/PKHeX master 已核实)。Core 为 net10.0 与 GPL-3.0-or-later。用自包含 .NET 10 sidecar，Rust 管理生命周期、超时、取消、错误、版本握手。JSONL stdin/stdout，stderr 为日志；不监听网络端口。初期不用 FFI 或 NativeAOT，避免未验证的 trimming/反射兼容性。
- SQLite：catalog.db 只读版本化，collection.db 用户可写；升级资源包不覆盖收藏。SQLite 内置索引、FTS5 可行性测试；图片按内容哈希去重，运行时懒加载。
- PKHeX sidecar 不写入原始存档，不与 HOME 云端通信。导入时保存原文件 SHA256、快照信息和源盒位，用户可删除本地索引。

## 视图
1. 图鉴：左侧分类（全物种、公母差异、全形态、异色、地区、特殊），上方搜索与游戏/世代筛选，中部虚拟化图片网格，右侧详情。
2. 差异对比：同物种按形态/性别分组，可并排对照普通/异色；图片缺失显式标记，不静默用另一形态替代。
3. 物种详情：编号、多语言名称、属性、特性、身高体重、性别比例、蛋组、成长率、种族值（HP/攻击/防御/特攻/特防/速度及总和）、进化链、版本差异、招式。
4. 个体详情：导入实际 PKM/存档后展示等级、性格/薄荷、六项IV和EV、实际能力值、特性、球种、招式、OT/TID/SID、语言、来源版本、遭遇信息、闪光类型、标记、大小、证章、PID/EC（高级页）、适用时显示其他世代特有数据。不适用字段显示 N/A；未知显示未知；超训练与实际IV区分。合法性为 PKHeX 当前规则结果，不代表历史获得或官方服务接受。
5. 收藏：自建清单、目标版本、缺失、实际拥有、重复、只读存档来源和 CSV/JSON 导出。初期以 USUM 公母/形态/霸主为回归模板；不公开私人存档。

## 数据模型
- species(species_id, national_no, generation)
- form(form_id, species_id, game_context, pkhex_form, kind, persistence, gender_rule)
- localized_name(entity_kind, entity_key, locale, name)
- personal_stats(form_id, game_context, hp, atk, def, spa, spd, spe, ...)，每版本独立
- asset(asset_id, sha256, width, height, path, source_name, raw_tokens, source_revision)
- asset_mapping(form_id, gender, appearance_variant, shiny, view, asset_id, evidence, status)
- availability(form_id, game_context, storage, acquisition, shiny, source, confidence)
- snapshot / specimen / specimen_stats：实际个体独立于种族参数；标准六项顺序 HP/ATK/DEF/SPA/SPD/SPE。
- collection_target / collection_match：收藏定义独立于图片和实际个体，明确缺失与未知。
主键以稳定上下文和枚举构成；绝不以本地化名字、图片编号、文件顺序作为跨游戏唯一键。PKHeX form 与 HOME raw form 需显式 crosswalk。可显示但不可获得、战斗临时、存盒后还原、锁闪等分别建模，禁止从图片推断可获得性。

## Sidecar v1 JSONL 协议
每行 UTF-8 JSON，一次请求一个 id，响应返回同 id、ok、result 或结构化 error；含 protocol_version、core_revision。初始命令 health、export_catalog、inspect_save、inspect_pkm、analyze_legality。限定本地用户选择路径、允许大小与文件类型，批量读盒支持分页与取消。版本不匹配拒绝静默降级。测试固定版本的合成/获准使用 fixture；导入前后源 SHA256 一致。

## 工程结构（目标）
src/ (React), src-tauri/ (Rust/Tauri), crates/catalog, crates/collection, crates/asset-index, sidecars/PKHeXBridge, tools/asset-pack, schemas, tests/fixtures, docs, .github/workflows。
assets/cache、用户存档、生成图片包不入 Git。发行软件与可更新本地资源包分离；可以为有授权素材的个人使用构建离线完整包。发布前确认第三方代码及图片权利。

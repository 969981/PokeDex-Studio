# PokéDex Studio · 宝可梦全形态收藏图鉴

一个离线优先、以外观差异和收藏管理为核心的桌面图鉴。面向 Windows x64，后续评估 Linux/macOS。

## 技术路线

- Tauri 2 + React + TypeScript + Vite：界面与桌面外壳。
- Rust：资源导入、SQLite、缓存、搜索、收藏与任务调度。
- PKHeX.Core (.NET 10)：独立只读 sidecar，负责物种/形态/多语言/种族参数导出，以及本地存档、PKM 个体解析与合法性报告。
- HOME 4.1.0：用户本地合法持有的图片素材，独立资源包。公开仓库仅保存导入工具与元数据规范，不重复发布游戏美术或私有存档。

## 开发入口

- [产品与架构](docs/ARCHITECTURE.md)
- [开发里程碑](docs/ROADMAP.md)
- [HOME 资源包规范](docs/ASSET_PACK.md)
- [资源包构建器](tools/asset-pack/)
- [第一阶段资源验收](.github/workflows/asset-audit.yml)

## 当前状态

P0 资源索引与规划阶段。尚未提供可运行的桌面软件、完整语义映射或发布版素材包。

## 上游与合规

PKHeX.Core 来源于 [PKHeX](https://github.com/kwsch/PKHeX)，当前计划固定 [969981/PKHeX](https://github.com/969981/PKHeX) 的已验证提交。PKHeX.Core 为 GPL-3.0-or-later，集成与发布前完成许可证、对应源码及第三方声明审查；不将 sidecar 当作自动豁免 GPL 的依据。游戏美术权利归原权利人，应用不与官方 Pokémon HOME 关联。

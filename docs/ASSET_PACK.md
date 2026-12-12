# HOME 4.1.0 本地资源包

## 已确认的输入
- 仓库：969981/PokeHome_Resources，分支 4.1.0，固定提交 8b1e0cd9d48a100f0c034ff2c30478d96c3d8d1a
- PNG 路径：Unpack/57b83ea8c0af21ef26e2519b9580b373_NCA/1/bin/pokemon/compress_capture_pokemon
- 对应 Git 树：76f193552d0ca798264cf8a3e90e5e2a01a7e985，未截断；3538 PNG，372732101 字节，1026 个不同编号（含 0000 占位）。
- 仅文件名盘点已验证，逐张解码和语义尚待 CI。
- 原始资源名：poke_capture_0025_000_fd_n_00000000_f_n.png。
- 保留 species、raw_form、raw_gender、raw_flag、raw_variant、raw_view、raw_color 六类外观字段；末尾 n/r 与普通/异色的映射、f/b 视角、mf/md/fd/mo/fo/uk 性别标签必须实证后才开放语义。n/g、八位字段不盲猜。

## 包格式 v1
```
home41-assets/
  manifest.json
  images/<sha256>.png
```
manifest 是 UTF-8 JSON，记录 schema_version、source_revision、输入数、唯一图片数、输入字节、每个源文件名与 raw tokens、真实宽高、SHA256、字节数、内容寻址相对路径。排序稳定。无损保留 PNG 原字节，按 SHA256 去重；不混入其他资源。输出必须是尚不存在的新目录，先构建临时目录，成功后重命名。校验失败不得生成成功包。编号0不计入可收藏物种。
用户本地素材合法来源，由用户提供，不默认联网下载或公开分发图像。GitHub CI 只输出总量与验证统计，不保存含图像的 artifact。
```powershell
cargo run --manifest-path tools/asset-pack/Cargo.toml --release -- build "D:\Resources\PokeHome_Resources\Unpack\57b83ea8c0af21ef26e2519b9580b373_NCA\1\bin\pokemon\compress_capture_pokemon" "D:\Tool\PokeDex-Studio\assets\home41" 8b1e0cd9d48a100f0c034ff2c30478d96c3d8d1a
```
后续 WebP 只作为派生缩略图缓存，不覆盖原 PNG；保持原始图片、映射与收藏数据库分别版本化。

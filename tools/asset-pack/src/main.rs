use anyhow::{bail, ensure, Context, Result};
use image::ImageFormat;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{collections::BTreeSet, env, fs, path::{Path, PathBuf}};

#[derive(Debug, Serialize)]
struct Tokens {
    species: u16,
    raw_form: u16,
    raw_gender: String,
    raw_flag: String,
    raw_variant: String,
    raw_view: String,
    raw_color: String,
}
fn tokens(name: &str) -> Result<Tokens> {
    let s = name.strip_prefix("poke_capture_").and_then(|s| s.strip_suffix(".png"))
        .context("unexpected capture filename")?;
    let t: Vec<_> = s.split('_').collect();
    ensure!(t.len() == 7, "expected seven filename fields");
    let numeric = |s: &str, n: usize| s.len() == n && s.bytes().all(|c| c.is_ascii_digit());
    ensure!(numeric(t[0],4) && numeric(t[1],3) && numeric(t[4],8), "invalid numeric field");
    ensure!(t[2].len()==2 && t[2].bytes().all(|c| c.is_ascii_lowercase()), "invalid gender token syntax");
    for i in [3,5,6] {
        ensure!(t[i].len()==1 && t[i].bytes().all(|c| c.is_ascii_lowercase()), "invalid flag token syntax");
    }
    Ok(Tokens { species:t[0].parse()?, raw_form:t[1].parse()?,
        raw_gender:t[2].into(), raw_flag:t[3].into(), raw_variant:t[4].into(),
        raw_view:t[5].into(), raw_color:t[6].into() })
}
#[derive(Serialize)]
struct Entry {
    source_name: String,
    #[serde(flatten)] tokens: Tokens,
    width: u32, height: u32, bytes: u64, sha256: String, path: String,
}
#[derive(Serialize)]
struct Manifest {
    schema_version: u32, source_revision: String,
    source_count: usize, unique_image_count: usize,
    input_bytes: u64, unique_image_bytes: u64,
    nonzero_species_count: usize, placeholder_count: usize,
    entries: Vec<Entry>,
}
fn build(source: &Path, output: &Path, revision: &str) -> Result<()> {
    ensure!(revision.len()==40 && revision.bytes().all(|x| x.is_ascii_hexdigit()), "source revision must be a full Git SHA");
    let source = source.canonicalize().context("source directory")?;
    ensure!(source.is_dir(), "source must be a directory");
    ensure!(!output.exists() && fs::symlink_metadata(output).is_err(), "output already exists");
    let parent = output.parent().filter(|p| !p.as_os_str().is_empty()).unwrap_or(Path::new("."));
    fs::create_dir_all(parent)?;
    let output = parent.canonicalize()?.join(output.file_name().context("output name missing")?);
    ensure!(!output.starts_with(&source), "output must be outside source");
    let staging = output.with_extension(format!("staging-{}",std::process::id()));
    fs::create_dir(&staging).context("create fresh staging directory")?;
    let result = (|| -> Result<()> {
        let image_dir = staging.join("images");
        fs::create_dir(&image_dir)?;
        let mut paths: Vec<PathBuf> = Vec::new();
        for e in fs::read_dir(&source)? {
            let e = e?;
            if e.path().extension().and_then(|x|x.to_str()) == Some("png") {
                ensure!(e.file_type()?.is_file(), "PNG entry must be regular file");
                paths.push(e.path());
            }
        }
        paths.sort();
        ensure!(!paths.is_empty(), "no PNG inputs");
        let mut seen = BTreeSet::new();
        let mut species = BTreeSet::new();
        let mut entries = Vec::new();
        let (mut input_bytes, mut unique_bytes, mut placeholders) = (0u64,0u64,0usize);
        for p in paths {
            let name = p.file_name().and_then(|n|n.to_str()).context("filename UTF-8")?.to_owned();
            let token = tokens(&name).with_context(||name.clone())?;
            let length = fs::metadata(&p)?.len();
            ensure!(length <= 32*1024*1024, "oversized PNG {name}");
            let bytes = fs::read(&p)?;
            ensure!(bytes.len() >= 33 && &bytes[..8] == b"\x89PNG\r\n\x1a\n" && &bytes[12..16] == b"IHDR", "invalid PNG header {name}");
            let w = u32::from_be_bytes(bytes[16..20].try_into()?);
            let h = u32::from_be_bytes(bytes[20..24].try_into()?);
            ensure!((1..=4096).contains(&w) && (1..=4096).contains(&h), "unsupported PNG dimensions {name}");
            let decoded = image::load_from_memory_with_format(&bytes, ImageFormat::Png).with_context(||format!("decode {name}"))?;
            ensure!(decoded.width()==w && decoded.height()==h, "dimension mismatch {name}");
            let hash = format!("{:x}",Sha256::digest(&bytes));
            let path = format!("images/{hash}.png");
            if seen.insert(hash.clone()) {
                fs::write(staging.join(&path),&bytes)?;
                unique_bytes += bytes.len() as u64;
            }
            input_bytes += bytes.len() as u64;
            if token.species == 0 { placeholders += 1; } else { species.insert(token.species); }
            entries.push(Entry { source_name:name,tokens:token,width:w,height:h,bytes:bytes.len() as u64,sha256:hash,path });
        }
        let manifest = Manifest { schema_version:1, source_revision:revision.into(),
            source_count:entries.len(),unique_image_count:seen.len(),input_bytes,unique_image_bytes:unique_bytes,
            nonzero_species_count:species.len(),placeholder_count:placeholders,entries };
        let data = serde_json::to_vec_pretty(&manifest)?;
        fs::write(staging.join("manifest.json"),data)?;
        // Verify the stored bytes, not just the input digest.
        for hash in &seen {
            let b = fs::read(image_dir.join(format!("{hash}.png")))?;
            ensure!(format!("{:x}",Sha256::digest(&b))==*hash, "output hash mismatch");
        }
        ensure!(!output.exists(), "output created concurrently");
        fs::rename(&staging,&output)?;
        println!("source_count={} unique_image_count={} input_bytes={} unique_image_bytes={} nonzero_species_count={} placeholder_count={}",
            manifest.source_count,manifest.unique_image_count,manifest.input_bytes,manifest.unique_image_bytes,manifest.nonzero_species_count,manifest.placeholder_count);
        Ok(())
    })();
    if result.is_err() { let _ = fs::remove_dir_all(&staging); }
    result
}
fn main() -> Result<()> {
    let a: Vec<_> = env::args_os().collect();
    if a.len()!=5 || a[1]!="build" { bail!("usage: pokedex-asset-pack build SOURCE_PNG_DIR NEW_OUTPUT_DIR SOURCE_GIT_SHA"); }
    build(Path::new(&a[2]),Path::new(&a[3]),a[4].to_str().context("revision UTF-8")?)
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn raw_filename_fields() {
        let t=tokens("poke_capture_0025_000_fd_n_00000000_f_r.png").unwrap();
        assert_eq!(t.species,25); assert_eq!(t.raw_gender,"fd"); assert_eq!(t.raw_color,"r");
        assert!(tokens("poke_capture_25_000_fd_n_00000000_f_r.png").is_err());
        assert!(tokens("other.png").is_err());
    }
}

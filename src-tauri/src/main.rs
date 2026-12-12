#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{fs,path::{Path,PathBuf},sync::Mutex,collections::HashSet};
use tauri::State;
use base64::{Engine as _,engine::general_purpose::STANDARD};
use sha2::{Digest,Sha256};
use serde_json::Value;
#[derive(Default)] struct Pack {root:Option<PathBuf>,hashes:HashSet<String>}
fn read_json(p:&Path,max:u64)->Result<Value,String>{
 let meta=fs::metadata(p).map_err(|e|e.to_string())?;
 if !meta.is_file() || meta.len()>max{return Err("Invalid or oversized JSON file".into())}
 serde_json::from_slice(&fs::read(p).map_err(|e|e.to_string())?).map_err(|e|e.to_string())
}
#[tauri::command] fn open_pack(path:String, state:State<'_,Mutex<Pack>>)->Result<Value,String>{
 let (pack,m)=read_pack(Path::new(&path))?;
 *state.lock().map_err(|e|e.to_string())?=pack;
 Ok(m)
}
fn read_pack(path:&Path)->Result<(Pack,Value),String>{
 let root=path.canonicalize().map_err(|e|e.to_string())?;
 let m=read_json(&root.join("manifest.json"),32*1024*1024)?;
 if m["schema_version"]!=1{return Err("Unsupported asset schema".into())}
 let entries=m["entries"].as_array().ok_or("Invalid entries")?;
 if entries.is_empty() || entries.len()>20000{return Err("Invalid entry count".into())}
 let mut hashes=HashSet::new();
 for e in entries{
  let h=e["sha256"].as_str().ok_or("Missing image hash")?;
  if h.len()!=64||!h.bytes().all(|b|b.is_ascii_hexdigit()){return Err("Invalid image hash".into())}
  hashes.insert(h.to_string());
 }
 if m["source_count"].as_u64()!=Some(entries.len() as u64)||m["unique_image_count"].as_u64()!=Some(hashes.len() as u64){return Err("Manifest count mismatch".into())}
 Ok((Pack{root:Some(root),hashes},m))
}
fn portable_root()->Result<PathBuf,String>{
 let exe=std::env::current_exe().map_err(|e|e.to_string())?;
 Ok(exe.parent().ok_or("Executable directory missing")?.join("assets").join("home41"))
}
#[tauri::command] fn auto_open_pack(state:State<'_,Mutex<Pack>>)->Result<Option<Value>,String>{
 let root=portable_root()?;
 if !root.join("manifest.json").is_file(){return Ok(None)}
 let (pack,m)=read_pack(&root)?;
 *state.lock().map_err(|e|e.to_string())?=pack;
 Ok(Some(m))
}
fn verify_portable()->Result<(),String>{
 let root=portable_root()?;
 let (pack,m)=read_pack(&root)?;
 let canonical=pack.root.as_ref().ok_or("No pack")?;
 let entries=m["entries"].as_array().ok_or("No entries")?;
 if entries.len()!=3538||pack.hashes.len()!=3169||m["source_revision"]!="8b1e0cd9d48a100f0c034ff2c30478d96c3d8d1a"{return Err("Unexpected HOME asset revision/count".into())}
 let mut bytes=0u64;
 for h in &pack.hashes {
  let p=canonical.join("images").join(format!("{h}.png")).canonicalize().map_err(|e|e.to_string())?;
  if !p.starts_with(canonical){return Err("Image outside pack".into())}
  let meta=fs::metadata(&p).map_err(|e|e.to_string())?;
  if !meta.is_file()||meta.len()>32*1024*1024{return Err("Invalid PNG file".into())}
  let b=fs::read(p).map_err(|e|e.to_string())?;
  if !b.starts_with(b"\x89PNG\r\n\x1a\n")||format!("{:x}",Sha256::digest(&b))!=*h{return Err(format!("Image verification failed: {h}"))}
  bytes+=b.len() as u64;
 }
 if bytes!=334476210{return Err("Unexpected unique image bytes".into())}
 let report=serde_json::json!({"status":"PORTABLE_ASSET_VERIFIED","source_count":entries.len(),"unique_image_count":pack.hashes.len(),"unique_image_bytes":bytes,"source_revision":m["source_revision"]});
 let dest=root.parent().and_then(Path::parent).ok_or("Portable directory missing")?.join("portable-verification.json");
 fs::write(dest,serde_json::to_vec_pretty(&report).map_err(|e|e.to_string())?).map_err(|e|e.to_string())
}
#[tauri::command] fn open_catalog(path:String)->Result<Value,String>{
 let m=read_json(Path::new(&path),128*1024*1024)?;
 if m["schema_version"]!=1||!m["species"].is_array()||!m["records"].is_array(){return Err("Invalid PKHeX catalog".into())}Ok(m)
}
#[tauri::command] fn load_sprite(hash:String,state:State<'_,Mutex<Pack>>)->Result<String,String>{
 let pack=state.lock().map_err(|e|e.to_string())?;
 if !pack.hashes.contains(&hash){return Err("Image not in loaded manifest".into())}
 let root=pack.root.as_ref().ok_or("No pack")?;
 let path=root.join("images").join(format!("{hash}.png")).canonicalize().map_err(|e|e.to_string())?;
 if !path.starts_with(root) {return Err("Image outside pack".into())}
 if fs::metadata(&path).map_err(|e|e.to_string())?.len()>32*1024*1024{return Err("Oversized image".into())}
 let b=fs::read(path).map_err(|e|e.to_string())?;
 if format!("{:x}",Sha256::digest(&b))!=hash{return Err("Image hash mismatch".into())}
 Ok(format!("data:image/png;base64,{}",STANDARD.encode(b)))
}
fn main(){if std::env::args_os().nth(1).is_some_and(|a|a=="--verify-portable"){match verify_portable(){Ok(())=>std::process::exit(0),Err(e)=>{eprintln!("{e}");std::process::exit(1)}}}tauri::Builder::default().manage(Mutex::new(Pack::default())).plugin(tauri_plugin_dialog::init()).invoke_handler(tauri::generate_handler![open_pack,auto_open_pack,open_catalog,load_sprite]).run(tauri::generate_context!()).expect("Tauri startup failed");}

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
 let root=PathBuf::from(path).canonicalize().map_err(|e|e.to_string())?;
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
 *state.lock().map_err(|e|e.to_string())?=Pack{root:Some(root),hashes};
 Ok(m)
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
fn main(){tauri::Builder::default().manage(Mutex::new(Pack::default())).plugin(tauri_plugin_dialog::init()).invoke_handler(tauri::generate_handler![open_pack,open_catalog,load_sprite]).run(tauri::generate_context!()).expect("Tauri startup failed");}

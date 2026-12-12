import React,{useEffect,useMemo,useRef,useState} from "react";
import{createRoot}from"react-dom/client";import{invoke}from"@tauri-apps/api/core";import{open}from"@tauri-apps/plugin-dialog";import{useVirtualizer}from"@tanstack/react-virtual";import"./style.css";
type ImageEntry={source_name:string;species:number;raw_form:number;raw_gender:string;raw_flag:string;raw_variant:string;raw_view:string;raw_color:string;sha256:string;width:number;height:number};
type Pack={entries:ImageEntry[];source_count:number;unique_image_count:number;nonzero_species_count:number};
type RecordRow={game:string;species:number;form:number;form_zh:string;form_en:string;stats:number[];bst:number;type_zh:string[];gender_ratio:number;stat_source:string;totem:boolean};
type Catalog={species:{id:number;zh:string;en:string;ja:string;zht:string}[];records:RecordRow[];core_revision:string};
type Filter="all"|"gender"|"forms"|"color";
const names=["HP","攻击","防御","特攻","特防","速度"];
const imageCache=new Map<string,string>();
function Sprite({entry}:{entry:ImageEntry|undefined}){
 const [src,setSrc]=useState("");const [error,setError]=useState(false);
 useEffect(()=>{let active=true;setSrc("");setError(false);if(!entry)return;const cached=imageCache.get(entry.sha256);if(cached){setSrc(cached);return;}
 invoke<string>("load_sprite",{hash:entry.sha256}).then(s=>{if(!active)return;if(imageCache.size>=128)imageCache.delete(imageCache.keys().next().value!);imageCache.set(entry.sha256,s);setSrc(s)}).catch(()=>{if(active)setError(true)});return()=>{active=false}},[entry?.sha256]);
 return src?<img className="sprite" src={src} alt={entry?.source_name}/>:<div className="sprite blank">{error?"图片校验失败":entry?"加载中":"无素材"}</div>
}
const appearanceKey=(e:ImageEntry)=>[e.raw_form,e.raw_gender,e.raw_flag,e.raw_variant,e.raw_view].join("/");
const sexToken=(g:string)=>["md","mo"].includes(g)?"male":["fd","fo"].includes(g)?"female":"other";
const genderLabel=(g:string)=>({md:"♂ 雄性",fd:"♀ 雌性",mo:"♂ 雄性",fo:"♀ 雌性",mf:"公母共用（候选）",uk:"无性别/未知（候选）"} as Record<string,string>)[g]??g;
function verifiedForm(e:ImageEntry,game:string|undefined):number|undefined{
 if(!game||e.raw_flag!=="n"||e.raw_variant!=="00000000")return;
 if(e.species===25&&e.raw_form===0&&["md","fd"].includes(e.raw_gender))return 0;
 if(e.species===386&&e.raw_form<=3&&["USUM","SM","ORAS","XY","B2W2","BW","HGSS","PT","DP","SV"].includes(game))return e.raw_form;
 if(e.species===876&&e.raw_form<=1&&["SWSH","SV"].includes(game))return e.raw_form;
}
const sexFormSpecies=new Set([678,876,902,916]);
function App(){
 const[pack,setPack]=useState<Pack>();const[catalog,setCatalog]=useState<Catalog>();const[query,setQuery]=useState("");const[filter,setFilter]=useState<Filter>("all");const[color,setColor]=useState("n");const[game,setGame]=useState("AUTO");const[chosen,setChosen]=useState(25);const[error,setError]=useState("");const[busy,setBusy]=useState(false);
 const bySpecies=useMemo(()=>{const m=new Map<number,ImageEntry[]>();for(const e of pack?.entries??[]){if(!e.species)continue;let a=m.get(e.species);if(!a)m.set(e.species,a=[]);a.push(e)}return m},[pack]);
 const species=useMemo(()=>new Map((catalog?.species??[]).map(s=>[s.id,s])),[catalog]);
 const stats=useMemo(()=>{const m=new Map<number,RecordRow[]>();for(const r of catalog?.records??[]){let a=m.get(r.species);if(!a)m.set(r.species,a=[]);a.push(r)}return m},[catalog]);
 const games=useMemo(()=>Array.from(new Set(catalog?.records.map(r=>r.game)??[])),[catalog]);
 const filtered=useMemo(()=>{const ids=new Set([...bySpecies.keys(),...species.keys()]);return [...ids].sort((a,b)=>a-b).filter(id=>{const e=bySpecies.get(id)??[];const q=query.trim().toLowerCase();const s=species.get(id);if(q&&!String(id).padStart(4,"0").includes(q)&&!String(id).includes(q)&&![s?.zh,s?.en,s?.ja,s?.zht].some(n=>n?.toLowerCase().includes(q)))return false;
 if(filter==="gender"){const g=new Map<string,Set<string>>();for(const a of e.filter(x=>x.raw_color==="n"&&sexToken(x.raw_gender)!=="other")){const k=[sexFormSpecies.has(id)?"sex-form":a.raw_form,a.raw_flag,a.raw_variant,a.raw_view].join("/");const z=g.get(k)??new Set();z.add(sexToken(a.raw_gender));g.set(k,z)}return [...g.values()].some(z=>z.size===2)}
 if(filter==="forms")return new Set(e.map(a=>a.raw_form)).size>1;
 if(filter==="color"){const map=new Map<string,Map<string,string>>();for(const a of e){const k=appearanceKey(a);const z=map.get(k)??new Map();z.set(a.raw_color,a.sha256);map.set(k,z)}return [...map.values()].some(z=>z.has("n")&&z.has("r")&&z.get("n")!==z.get("r"))}return true})},[bySpecies,species,query,filter]);
 useEffect(()=>{let active=true;setBusy(true);invoke<Pack|null>("auto_open_pack").then(p=>{if(active&&p)setPack(p)}).catch(e=>{if(active)setError("自动加载 HOME 图片包失败："+String(e))}).finally(()=>{if(active)setBusy(false)});return()=>{active=false}},[]);
 useEffect(()=>{fetch("./catalog.json").then(r=>{if(!r.ok)throw Error("No bundled catalog");return r.json()}).then((d:Catalog)=>{if(Array.isArray(d.species)&&Array.isArray(d.records))setCatalog(d)}).catch(()=>{})},[]);
 const scroll=useRef<HTMLDivElement>(null);const columns=4;const virtual=useVirtualizer({count:Math.ceil(filtered.length/columns),getScrollElement:()=>scroll.current,estimateSize:()=>164,overscan:3});
 useEffect(()=>{virtual.scrollToOffset(0)},[query,filter]);
 async function choose(kind:"pack"|"catalog"){setBusy(true);setError("");try{const path=await open(kind==="pack"?{directory:true,multiple:false}:{multiple:false,filters:[{name:"PKHeX Catalog",extensions:["json"]}]});if(typeof path!=="string")return;if(kind==="pack"){imageCache.clear();setPack(await invoke<Pack>("open_pack",{path}))}else setCatalog(await invoke<Catalog>("open_catalog",{path}));}catch(e){setError(String(e))}finally{setBusy(false)}}
 const entries=bySpecies.get(chosen)??[];const groups=useMemo(()=>{const m=new Map<string,ImageEntry[]>();for(const e of entries){const k=appearanceKey(e);let a=m.get(k);if(!a)m.set(k,a=[]);a.push(e)}return [...m.values()].sort((a,b)=>a[0].raw_form-b[0].raw_form||appearanceKey(a[0]).localeCompare(appearanceKey(b[0])))},[entries]);
 const available=(stats.get(chosen)??[]).filter(r=>game==="AUTO"||r.game===game);
 const preferredGame=game==="AUTO"?available.find(r=>r.form===0)?.game??available[0]?.game:game;
 const rows=available.filter(r=>r.game===preferredGame);
 const [selectedForm,setSelectedForm]=useState(0); const[compare,setCompare]=useState<"color"|"gender"|"forms">("color");
 useEffect(()=>setSelectedForm(0),[chosen,game]);
 const row=rows.find(r=>r.form===selectedForm);
 const genderGroups=useMemo(()=>{const m=new Map<string,ImageEntry[]>();for(const e of entries.filter(x=>x.raw_color===color&&sexToken(x.raw_gender)!=="other")){let k=[sexFormSpecies.has(chosen)?"sex-form":e.raw_form,e.raw_flag,e.raw_variant,e.raw_view].join("/");const a=m.get(k)??[];a.push(e);m.set(k,a)}return [...m.values()].filter(a=>a.some(x=>sexToken(x.raw_gender)==="male")&&a.some(x=>sexToken(x.raw_gender)==="female"))},[entries,color,chosen]);
 const formCards=groups.map(g=>g.find(e=>e.raw_color===color)).filter((e):e is ImageEntry=>!!e);
 function selectSprite(e:ImageEntry){const f=verifiedForm(e,preferredGame);if(f!==undefined&&rows.some(r=>r.form===f))setSelectedForm(f)}
 function labelForm(e:ImageEntry){const f=verifiedForm(e,preferredGame);return f!==undefined?rows.find(r=>r.form===f)?.form_zh||"基础形态":"资源形态 "+e.raw_form+"（未核对）"}
 const label=(id:number)=>species.get(id)?.zh??species.get(id)?.en??"未加载名称";
 return <main><header><div><h1>PokéDex Studio</h1><small>HOME 全形态收藏图鉴 · V0.4 开发预览</small></div><div className="actions"><button disabled={busy} onClick={()=>choose("pack")}>{pack?"更换 HOME 图片包":"导入 HOME 图片包"}</button><button disabled={busy} onClick={()=>choose("catalog")}>导入 PKHeX 图鉴</button></div></header>
 {error&&<div role="alert" className="error">{error}</div>}
 <section className="workspace"><aside><h2>收藏图鉴</h2>{([["all","全部图鉴"],["gender","公母差异候选"],["forms","全形态资源"],["color","普通/异色候选"]] as const).map(([v,t])=><button key={v} className={filter===v?"active":""} onClick={()=>setFilter(v)}>{t}</button>)}<div className="note">HOME 标记尚在交叉验证，资源筛选不等于游戏可获得性。</div><div className="note">{pack?pack.source_count+" 张源图 / "+pack.unique_image_count+" 张唯一图":"尚未导入图片包"}<br/>{catalog?catalog.species.length+" 个物种 / "+catalog.records.length+" 版本形态记录":"尚未导入 PKHeX 图鉴"}</div></aside>
 <section className="browser"><div className="toolbar"><input aria-label="搜索" placeholder="名称 / 全国图鉴编号" value={query} onChange={e=>setQuery(e.target.value)}/><select aria-label="颜色" value={color} onChange={e=>setColor(e.target.value)}><option value="n">颜色 n（普通候选）</option><option value="r">颜色 r（异色候选）</option></select><span>{filtered.length} 种</span></div>
 <div className="scroll" ref={scroll}>{!filtered.length&&<p className="empty">正在读取图鉴，若未自动加载图片，可手动导入 HOME 图片包。</p>}<div style={{height:virtual.getTotalSize(),position:"relative"}}>{virtual.getVirtualItems().map(v=><div key={v.key} className="dexrow" style={{transform:"translateY("+v.start+"px)"}}>{filtered.slice(v.index*columns,v.index*columns+columns).map(id=>{const a=bySpecies.get(id)??[];const entry=a.find(e=>e.raw_form===0&&e.raw_color===color&&e.raw_flag==="n"&&e.raw_view==="f")??a.find(e=>e.raw_color===color);return <button key={id} className={"tile "+(id===chosen?"selected":"")} onClick={()=>setChosen(id)}><small>#{String(id).padStart(4,"0")}</small><Sprite entry={entry}/><strong>{label(id)}</strong><small>{new Set(a.map(e=>e.raw_form)).size} 资源形态</small></button>})}</div>)}</div></div></section>
 <section className="detail"><h2>#{String(chosen).padStart(4,"0")} {label(chosen)}</h2><p>{species.get(chosen)?.en} · {species.get(chosen)?.ja}</p><h3>种族值（PKHeX）</h3><div className="toolbar"><select aria-label="游戏版本" value={game} onChange={e=>setGame(e.target.value)}><option value="AUTO">自动选择可用版本</option>{games.map(g=><option key={g}>{g}</option>)}</select><select aria-label="PKHeX形态" value={selectedForm} onChange={e=>setSelectedForm(+e.target.value)}>{rows.map(r=><option key={r.form} value={r.form}>{r.form} · {r.form_zh||"基础形态"}</option>)}</select></div>
 {row?<><small>{row.game} · {row.type_zh.join(" / ")} · {row.stat_source==="base_form_shared"?"共享基础种族值":"独立参数"}</small>{names.map((name,i)=><div className="stat" key={name}><label>{name}</label><div><i style={{width:row.stats[i]/255*100+"%"}}/></div><b>{row.stats[i]}</b></div>)}<p className="bst">种族值总和 <b>{row.bst}</b></p></>:<p className="note">该版本/形态无数据，请选择其他版本。</p>}
 <h3>HOME 外观对比</h3><div className="toolbar">{([["color","普通/异色"],["gender","公母并排"],["forms","全形态"]] as const).map(([mode,name])=><button key={mode} className={compare===mode?"active":""} onClick={()=>setCompare(mode)}>{name}</button>)}</div><p className="note">已核对形态可点击同步种族值；未核对的 HOME 编号独立显示。图片存在不代表可获得或可异色。</p>
 <div className="variants">{compare==="color"?groups.map(g=><div className="variant" key={appearanceKey(g[0])}><small>{labelForm(g[0])} · {genderLabel(g[0].raw_gender)} · {g[0].raw_flag}/{g[0].raw_variant}/{g[0].raw_view}</small><div className="pair">{["n","r"].map(c=><button key={c} onClick={()=>selectSprite(g[0])}><Sprite entry={g.find(e=>e.raw_color===c)}/><small>{c==="n"?"普通色 n":"异色 r"}</small></button>)}</div></div>):compare==="gender"?genderGroups.length?genderGroups.map((g,i)=><div className="variant" key={i}><div className="pair">{["male","female"].map(sex=>{const e=g.find(x=>sexToken(x.raw_gender)===sex)!;return <button key={sex} onClick={()=>selectSprite(e)}><Sprite entry={e}/><small>{genderLabel(e.raw_gender)} · {labelForm(e)}</small></button>})}</div></div>):<p className="note">没有匹配的公母资源对。</p>:<div className="pair">{formCards.map(e=><button key={appearanceKey(e)} onClick={()=>selectSprite(e)}><Sprite entry={e}/><small>{labelForm(e)} · {genderLabel(e.raw_gender)}<br/>{e.raw_flag}/{e.raw_variant}/{e.raw_view}</small></button>)}</div>}</div></section></section></main>
}
createRoot(document.getElementById("root")!).render(<App/>);

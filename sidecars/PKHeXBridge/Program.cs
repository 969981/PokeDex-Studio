using System.Text.Json;
using PKHeX.Core;
if(args.Length!=2 || args[0]!="export-catalog") throw new ArgumentException("export-catalog OUTPUT.json");
const string revision="cd20cbed02fb817663cd52ee711418a5d4563a4c";
var games=new (string key,EntityContext context,IPersonalTable table)[]{
 ("ZA",EntityContext.Gen9a,PersonalTable.ZA),("SV",EntityContext.Gen9,PersonalTable.SV),
 ("LA",EntityContext.Gen8a,PersonalTable.LA),("BDSP",EntityContext.Gen8b,PersonalTable.BDSP),
 ("SWSH",EntityContext.Gen8,PersonalTable.SWSH),("LGPE",EntityContext.Gen7b,PersonalTable.GG),
 ("USUM",EntityContext.Gen7,PersonalTable.USUM),("SM",EntityContext.Gen7,PersonalTable.SM),
 ("ORAS",EntityContext.Gen6,PersonalTable.AO),("XY",EntityContext.Gen6,PersonalTable.XY),
 ("B2W2",EntityContext.Gen5,PersonalTable.B2W2),("BW",EntityContext.Gen5,PersonalTable.BW),
 ("HGSS",EntityContext.Gen4,PersonalTable.HGSS),("PT",EntityContext.Gen4,PersonalTable.Pt),
 ("DP",EntityContext.Gen4,PersonalTable.DP),("FRLG",EntityContext.Gen3,PersonalTable.FR),
 ("E",EntityContext.Gen3,PersonalTable.E),("RS",EntityContext.Gen3,PersonalTable.RS),
 ("C",EntityContext.Gen2,PersonalTable.C),("GS",EntityContext.Gen2,PersonalTable.GS),
 ("Y",EntityContext.Gen1,PersonalTable.Y),("RB",EntityContext.Gen1,PersonalTable.RB)};
var en=GameInfo.GetStrings("en");var zh=GameInfo.GetStrings("zh-Hans");var ja=GameInfo.GetStrings("ja");var zht=GameInfo.GetStrings("zh-Hant");
Console.WriteLine($"Name tables: zh={zh.specieslist.Length},en={en.specieslist.Length},ja={ja.specieslist.Length},zht={zht.specieslist.Length}");
string NameAt(string[] list,int index)=>index>=0&&index<list.Length?list[index]:"";
var species=Enumerable.Range(1,1025).Select(i=>new {id=i,zh=NameAt(zh.specieslist,i),en=NameAt(en.specieslist,i),ja=NameAt(ja.specieslist,i),zht=NameAt(zht.specieslist,i)}).ToArray();
if(species.Any(x=>string.IsNullOrEmpty(x.zh)||string.IsNullOrEmpty(x.en)||string.IsNullOrEmpty(x.ja)||string.IsNullOrEmpty(x.zht)))throw new Exception("Missing localized species name");
if(species[24].zh!="皮卡丘")throw new Exception("Simplified Chinese resource mismatch");
int TypeIndex(int t,EntityContext c)=>c is EntityContext.Gen1 or EntityContext.Gen2?t switch{0=>0,1=>1,2=>2,3=>3,4=>4,5=>5,7=>6,8=>7,9=>8,20=>9,21=>10,22=>11,23=>12,24=>13,25=>14,26=>15,27=>16,_=>-1}:t;
string TypeName(int t,EntityContext c){var i=TypeIndex(t,c);return i>=0&&i<zh.types.Length?zh.types[i]:$"未知属性({t})";}
var records=new List<object>();
var seen=new HashSet<(string,ushort,byte)>();
foreach(var (game,context,table) in games){
 Console.WriteLine($"Export {game}, species max={table.MaxSpeciesID}");
 for(ushort s=1;s<=Math.Min(1025,(int)table.MaxSpeciesID);s++){
  if(!table.IsSpeciesInGame(s))continue;
  var p0=table[s,0];var cn=FormConverter.GetFormList(s,zh.types,zh.forms,context);var eng=FormConverter.GetFormList(s,en.types,en.forms,context);
  for(int f=0;f<Math.Max(p0.FormCount,cn.Length);f++){
   byte form=(byte)f;if(!table.IsPresentInGame(s,form))continue;
   if(!seen.Add((game,s,form)))throw new Exception("duplicate key");
   var p=table.GetFormEntry(s,form);int[] stats=[p.HP,p.ATK,p.DEF,p.SPA,p.SPD,p.SPE];
   if(stats.Any(x=>x<=0||x>255))throw new Exception($"invalid stats {game} {s} {form}");
   records.Add(new{game,species=s,form,form_zh=f<cn.Length?cn[f]:"",form_en=f<eng.Length?eng[f]:"",
    stats,bst=stats.Sum(),types=new[]{TypeIndex(p.Type1,context),TypeIndex(p.Type2,context)},raw_types=new[]{(int)p.Type1,(int)p.Type2},type_zh=new[]{TypeName(p.Type1,context),TypeName(p.Type2,context)},
    gender_ratio=p.Gender,ability_ids=Enumerable.Range(0,p.AbilityCount).Select(p.GetAbilityAtIndex).ToArray(),
    stat_source=form==0||p0.HasForm(form)?"personal_entry":"base_form_shared",present=true,
    totem=context==EntityContext.Gen7&&FormInfo.IsTotemForm(s,form)});
  }
 }
}
Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(args[1]))!);
File.WriteAllText(args[1],JsonSerializer.Serialize(new{schema_version=1,core_revision=revision,species,records}));
Console.WriteLine($"Exported {species.Length} species, {records.Count} game-form records");

// Original geometric dex icon, no game artwork.
import {mkdirSync,writeFileSync} from "node:fs";
import {deflateSync} from "node:zlib";
const n=64;
function crc32(b){let c=0xffffffff;for(const x of b){c^=x;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
function chunk(t,d){const a=Buffer.alloc(4),c=Buffer.alloc(4),k=Buffer.from(t);a.writeUInt32BE(d.length);c.writeUInt32BE(crc32(Buffer.concat([k,d])));return Buffer.concat([a,k,d,c])}
const raw=Buffer.alloc((1+n*4)*n);
for(let y=0;y<n;y++)for(let x=0;x<n;x++){
 const i=y*(1+n*4)+1+x*4;
 const inside=x>=8&&x<56&&y>=8&&y<56;
 const cell=x>=15&&x<49&&y>=16&&y<48;
 const line=cell&&((x>=30&&x<=33)||(y>=30&&y<=33));
 const [r,g,b,a]=!inside?[0,0,0,0]:line?[18,43,49,255]:cell?[139,228,203,255]:[24,98,98,255];
 raw.set([r,g,b,a],i)
}
const ih=Buffer.alloc(13);ih.writeUInt32BE(n,0);ih.writeUInt32BE(n,4);ih[8]=8;ih[9]=6;
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ih),chunk("IDAT",deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]);
const ico=Buffer.alloc(22);ico.writeUInt16LE(1,2);ico.writeUInt16LE(1,4);ico[6]=n;ico[7]=n;ico.writeUInt16LE(1,10);ico.writeUInt16LE(32,12);ico.writeUInt32LE(png.length,14);ico.writeUInt32LE(22,18);
mkdirSync("src-tauri/icons",{recursive:true});writeFileSync("src-tauri/icons/icon.png",png);writeFileSync("src-tauri/icons/icon.ico",Buffer.concat([ico,png]));

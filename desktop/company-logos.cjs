const https = require("node:https");
const path = require("node:path");
const fs = require("node:fs/promises");
const { randomUUID } = require("node:crypto");
const { parseDocument, DomUtils } = require("htmlparser2");
const { lookupPublic } = require("./sources.cjs");

// Exact employer aliases only. Never fetch a logo for an untrusted listing URL,
// infer a hostname from the company text, or send that text to a logo API.
const sites = [
  ["github.githubassets.com", ["GitHub"], "/favicons/favicon.png"],
  ["www.ericsson.com", ["Ericsson", "Telefonaktiebolaget LM Ericsson"]],
  ["www.spotify.com", ["Spotify", "Spotify AB"]],
  ["www.cloudflare.com", ["Cloudflare"]],
  ["www.forsakringskassan.se", ["Försäkringskassan", "Forsakringskassan"]],
  ["www.skatteverket.se", ["Skatteverket"]],
  ["www.telia.se", ["Telia", "Telia Company", "Telia Sverige"]],
  ["www.advania.se", ["Advania", "Advania Sverige"]],
  ["www.saab.com", ["Saab", "Saab Aktiebolag", "Saab AB", "Saab Group"]],
  ["www.polisen.se", ["Polisen", "Polismyndigheten"]],
  ["www.trafikverket.se", ["Trafikverket"]],
  ["arbetsformedlingen.se", ["Arbetsförmedlingen", "Arbetsformedlingen"]],
  ["www.transportstyrelsen.se", ["Transportstyrelsen"]],
  ["www.seb.se", ["SEB", "Skandinaviska Enskilda Banken"]],
  ["www.swedbank.se", ["Swedbank"]],
  ["www.nordea.com", ["Nordea"]],
  ["www.svt.se", ["SVT", "Sveriges Television"]],
  ["www.kth.se", ["KTH", "Kungliga Tekniska Högskolan"]],
  ["careers.cern", ["CERN"]],
  ["www.scandit.com", ["Scandit"]],
  ["www.netcompany.com", ["Netcompany"]],
  ["www.getyourguide.com", ["GetYourGuide"]],
  ["www.nexergroup.com", ["Nexer", "Nexer Group"]],
  ["www.capgemini.com", ["Capgemini", "Capgemini Sweden"]],
  ["www.atea.se", ["Atea", "Atea Sverige"]],
  ["www.tietoevry.com", ["Tietoevry"]],
  ["www.knowit.se", ["Knowit"]],
  ["afry.com", ["AFRY", "AFRY AB"]],
  ["www.volvogroup.com", ["Volvo Group", "AB Volvo"]],
  ["www.volvocars.com", ["Volvo Cars", "Volvo Car Corporation"]],
  ["www.microsoft.com", ["Microsoft", "Microsoft Sverige"]],
];

const key = (name) => String(name || "").slice(0, 180).normalize("NFC").toLowerCase()
  .trim().replace(/\s+/g, " ").replace(/\s+(?:ab|aktiebolag|ltd|inc\.?|as|aps)$/i, "");
const aliases = new Map(sites.flatMap(([host, names, icon]) =>
  names.map(name => [key(name), { host, icon: icon || "/favicon.ico" }])));
const MAX = 256 * 1024;
const MISS_TIME = 7 * 86400_000;
const signature = Buffer.from([137,80,78,71,13,10,26,10]);
function pngSize(b) {
  if (!Buffer.isBuffer(b) || b.length < 24 || b.length > MAX || !b.subarray(0,8).equals(signature) ||
      b.readUInt32BE(8) !== 13 || b.toString("ascii",12,16) !== "IHDR") return null;
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  return w > 0 && h > 0 && w <= 1024 && h <= 1024 ? [w, h] : null;
}
function asImage(bytes, nativeImage) {
  if (pngSize(bytes)) return nativeImage.createFromBuffer(bytes);
  if (bytes.length < 22 || bytes.readUInt16LE(0) || bytes.readUInt16LE(2) !== 1) return null;
  const count = bytes.readUInt16LE(4);
  if (!count || count > 32 || 6 + count * 16 > bytes.length) return null;
  const entries = Array.from({length:count}, (_,i) => 6+i*16).sort((a,b) => {
    const score = i => Math.abs((bytes[i] || 256) - 48);
    return score(a)-score(b);
  });
  for (const i of entries) {
    const n=bytes.readUInt32LE(i+8), o=bytes.readUInt32LE(i+12);
    if (o < 6+count*16 || n < 24 || o+n > bytes.length) continue;
    const frame=bytes.subarray(o,o+n);
    if (pngSize(frame)) return nativeImage.createFromBuffer(frame);
    // Common ICO frames are uncompressed 24- or 32-bit Windows bitmaps.
    if (n<40 || frame.readUInt32LE(0)!==40 || frame.readUInt32LE(16)!==0) continue;
    const w=frame.readInt32LE(4), h=frame.readInt32LE(8)/2, bits=frame.readUInt16LE(14);
    if (!(w>0 && w<=256 && Number.isInteger(h) && h>0 && h<=256 && (bits===24 || bits===32))) continue;
    const stride=Math.ceil(w*bits/32)*4, maskStride=Math.ceil(w/32)*4, mask=40+stride*h;
    if (mask>n) continue;
    const raw=Buffer.alloc(w*h*4);
    let alpha=false;
    if(bits===32) for(let y=0;y<h&&!alpha;y++) for(let x=0;x<w;x++) if(frame[40+y*stride+x*4+3]) {alpha=true;break;}
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const row=h-y-1, inx=40+row*stride+x*(bits/8), out=(y*w+x)*4;
      const hidden=mask+maskStride*h<=n && (frame[mask+row*maskStride+(x>>3)] & (128>>(x&7)));
      const a=alpha?frame[inx+3]:hidden?0:255;
      for(let c=0;c<3;c++) raw[out+c]=Math.round(frame[inx+c]*a/255);
      raw[out+3]=a;
    }
    return nativeImage.createFromBitmap(raw,{width:w,height:h});
  }
  return null;
}
function fetchPublic(url, host, signal, hops=0) {
  const clean=new URL(url);
  const domain=host.replace(/^www\./,"");
  if (clean.protocol!=="https:" || clean.port || clean.username || clean.password ||
      (![host,domain,"www."+domain].includes(clean.hostname) && !(host === "www.advania.se" && clean.href === "https://25168988.fs1.hubspotusercontent-eu1.net/hubfs/25168988/Advania-brand-elements/Advania%20Icon_RGB.png"))) return Promise.reject(Error("Unapproved logo host"));
  return new Promise((resolve,reject)=>{
    const req=https.get(clean,{lookup:lookupPublic,signal,headers:{Accept:"image/png,image/x-icon,text/html;q=0.5","User-Agent":"JobAngler-CompanyIcons/1"}},res=>{
      if([301,302,303,307,308].includes(res.statusCode) && res.headers.location && hops<2){
        res.resume();
        try { resolve(fetchPublic(new URL(res.headers.location,clean),host,signal,hops+1)); } catch(e) { reject(e); }
        return;
      }
      if(res.statusCode!==200){res.resume();reject(Error("Image unavailable"));return;}
      let size=0; const chunks=[];
      res.on("data",b=>{ size+=b.length; if(size>MAX) res.destroy(Error("Logo too large")); else chunks.push(b); });
      res.on("error",reject);
      res.on("end",()=>resolve({body:Buffer.concat(chunks),url:clean.href}));
    });
    req.on("error",reject);
  });
}
function createLogoCache(folder, nativeImage, request=fetchPublic) {
  const dir=path.join(folder,"company-icons");
  const inFlight=new Map(), ready=new Map();
  let active=0, queue=[];
  async function get(site) {
    const file=path.join(dir,site.host+".png"), miss=file+".miss";
    try {
      // Read only a bounded cache file. Passing a company name cannot specify a path.
      const s=await fs.stat(file);
      if(s.size<=MAX) {
        const png=await fs.readFile(file);
        if(pngSize(png)) return "data:image/png;base64,"+png.toString("base64");
      }
    } catch {}
    try { if(Date.now()-(await fs.stat(miss)).mtimeMs<MISS_TIME) return null; } catch {}
    async function decoded(url, signal) {
      try {
        const {body}=await request(url,site.host,signal);
        const bitmap=asImage(body,nativeImage);
        if(bitmap && !bitmap.isEmpty()) return bitmap.resize({width:64,height:64,quality:"best"}).toPNG();
      } catch {}
      return null;
    }
    const root="https://"+site.host+"/";
    let png=await decoded(new URL(site.icon,root).href,AbortSignal.timeout(4500));
    if(!png) try {
      const signal=AbortSignal.timeout(6000), {body,url}=await request(root,site.host,signal);
      const links=DomUtils.findAll(n=>n.name==="link" &&
        /^(?:icon|shortcut icon|apple-touch-icon(?:-precomposed)?)$/i.test(n.attribs?.rel || "") &&
        n.attribs?.href && !/svg/i.test(n.attribs?.type || "") &&
        !/\.svg(?:[?#]|$)/i.test(n.attribs.href),parseDocument(body.toString("utf8")).children);
      links.sort((a,b)=>Number(/png/i.test(b.attribs.type||b.attribs.href))-Number(/png/i.test(a.attribs.type||a.attribs.href)));
      for(const node of links.slice(0,3)) {
        png=await decoded(new URL(node.attribs.href,url).href,signal);
        if(png) break;
      }
    } catch {}
    try {
      await fs.mkdir(dir,{recursive:true});
      if(!png || !pngSize(png)) {await fs.writeFile(miss,""); return null;}
      const tmp=file+"."+randomUUID()+".tmp";
      try { await fs.writeFile(tmp,png,{flag:"wx"});await fs.rename(tmp,file); }
      finally {await fs.unlink(tmp).catch(()=>{});}
    } catch {}
    return png&&pngSize(png) ? "data:image/png;base64,"+png.toString("base64") : null;
  }
  function pump() {
    while(active<3 && queue.length) {
      active++;
      const [site,resolve]=queue.shift();
      get(site).catch(()=>null).then(value=>{
        ready.set(site.host,value);
        inFlight.delete(site.host);
        resolve(value);
      }).finally(()=>{active--;pump();});
    }
  }
  return name => {
    const site=aliases.get(key(name));
    if(!site) return Promise.resolve(null);
    if(ready.has(site.host)) return Promise.resolve(ready.get(site.host));
    if(!inFlight.has(site.host)) {
      const pending=new Promise(resolve=>queue.push([site,resolve]));
      inFlight.set(site.host,pending);
      pump();
    }
    return inFlight.get(site.host);
  };
}
module.exports={ createLogoCache, pngSize };

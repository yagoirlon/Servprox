"use client";
import {useEffect,useState} from "react";
const base=(process.env.NEXT_PUBLIC_API_URL??"http://localhost:3001").replace(/\/$/,"");
export function MarketplaceAvatar({profileId,name,size="h-14 w-14",src}:{profileId?:string;name:string;size?:string;src?:string|null}){
 const url=src??(profileId?base+"/api/marketplace/profiles/"+encodeURIComponent(profileId)+"/avatar":"");
 const [failed,setFailed]=useState(false);
 useEffect(()=>setFailed(false),[url]);
 const initials=name.trim().split(/\s+/).slice(0,2).map(v=>v[0]?.toUpperCase()).join("")||"SP";
 return <span className={size+" grid shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-teal-50 font-bold text-teal-800"}>{url&&!failed?<img src={url} alt={"Imagem de "+name} className="h-full w-full object-cover" onError={()=>setFailed(true)} loading="lazy"/>:initials}</span>;
}
export function organizationLogoUrl(orgId:string,version?:string|null){
 return base+"/api/public/"+encodeURIComponent(orgId)+"/logo"+(version?"?v="+encodeURIComponent(version):"");
}

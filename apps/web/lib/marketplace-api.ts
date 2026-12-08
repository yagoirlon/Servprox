const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
export class MarketplaceError extends Error {
  constructor(public status:number, message:string){super(message);}
}
export async function marketplaceRequest<T>(path:string, method="GET", data?:unknown):Promise<T>{
  const response=await fetch(BASE+"/api"+path,{method,credentials:"include",cache:"no-store",...(data!==undefined?{headers:{"Content-Type":"application/json"},body:JSON.stringify(data)}:{})}).catch(()=>{throw new MarketplaceError(0,"Não foi possível conectar ao servidor. Confira se a API está ativa.");});
  const result=await response.json().catch(()=>null);
  if(!response.ok)throw new MarketplaceError(response.status,typeof result?.error==="string"?result.error:"Não foi possível concluir a operação. Confira os dados.");
  return result as T;
}
export type PublicProfile={id:string;displayName:string;category:string;city:string;state:string;description:string;whatsapp:string;sponsored:boolean;verified?:boolean};
export type ProfileInput=Omit<PublicProfile,"id"|"sponsored"|"verified">&{published:boolean};
export type Profile=ProfileInput&{id:string;blocked:boolean;verificationStatus?:VerificationStatus};
export type Lead={id:string;customerName:string;contact:string;message:string;status:"new"|"contacted"|"closed"|"quoted"|"approved"|"declined";proposalTitle?:string|null;proposalDescription?:string|null;proposalCents?:number|null;proposalDate?:string|null;jobId?:string|null;createdAt:string};
export type Campaign={id:string;plan:string;days:number;priceCents:number;status:string;endsAt:string|null;createdAt:string};
export type MarketplaceAccount={currency:"BRL"|"USD";profile:Profile|null;leads:Lead[];campaigns:Campaign[];isPlatformAdmin?:boolean;isVerificationAdmin?:boolean};
export const money=(cents:number)=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);

export type VerificationStatus="unverified"|"pending"|"approved"|"rejected"|"revoked";
export type VerificationSummary={id:string;status:VerificationStatus;revision:number;published:boolean;blocked:boolean;requestedAt:string|null;reviewedAt:string|null;reason:string|null};
export type VerificationAccount={profile:VerificationSummary|null;emailVerified:boolean;history:{action:string;status:VerificationStatus;createdAt:string;reason:string|null}[]};
export type VerificationQueueItem=VerificationSummary&Pick<PublicProfile,"displayName"|"category"|"city"|"state"|"description"|"whatsapp">;

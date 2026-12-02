import net from "node:net";
const base = "http://localhost:3001";
const mode = process.argv[2] ?? "api";
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
async function free(port){
  for (const host of ["127.0.0.1","::1"]) {
    await new Promise((resolve,reject)=>{
      const server=net.createServer();
      server.once("error",error=>error.code==="EAFNOSUPPORT"||error.code==="EADDRNOTAVAIL"?resolve():reject(new Error("Porta "+port+" ocupada ou indisponível ("+host+"). Feche os servidores antigos. "+error.code)));
      server.listen({host,port,exclusive:true},()=>server.close(resolve));
    });
  }
}
async function get(path,options={}){
  const res=await fetch(base+path,{...options,signal:AbortSignal.timeout(3000)});
  const data=await res.json().catch(()=>null);
  return {res,data};
}
try {
  if(mode==="ports"){
    await free(3000);await free(3001);console.log("Portas 3000 e 3001 livres.");
  } else {
    let ready=false;
    for(let i=0;i<45;i++){
      try{const {res,data}=await get("/api/health/live");if(res.ok&&data?.ok===true){ready=true;break;}}catch{}
      await sleep(1000);
    }
    if(!ready)throw new Error("API não iniciou. Confira o erro no terminal ServProx API.");
    console.log("API respondendo na porta 3001.");
    const {res,data}=await get("/api/marketplace/profiles?state=PI");
    if(!res.ok||!Array.isArray(data?.items))throw new Error("Marketplace respondeu HTTP "+res.status+". Confira as migrações e o terminal API.");
    console.log("Marketplace e consulta ao banco funcionando.");
    if(mode==="login"){
      const {res:login,data:session}=await get("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:"owner@demo.test",password:"demo12345"})});
      if(!login.ok||!session?.token)throw new Error("Login de demonstração respondeu HTTP "+login.status+". A senha não foi alterada.");
      const cookie=login.headers.get("set-cookie")?.split(";")[0];
      if(!cookie)throw new Error("O servidor não enviou o cookie de sessão.");
      const {res:me,data:user}=await get("/api/auth/me",{headers:{Cookie:cookie}});
      if(!me.ok||user?.email!=="owner@demo.test")throw new Error("Falha na validação da sessão de demonstração.");
      console.log("Login de demonstração e cookie de sessão verificados.");
    }
  }
} catch(error) {console.error(error instanceof Error?error.message:String(error));process.exitCode=1;}

// Load the root environment before pnpm launches a workspace. Existing environment variables win.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const root=fileURLToPath(new URL("../",import.meta.url));
const envFile=fileURLToPath(new URL("../.env",import.meta.url));
if(existsSync(envFile)){
  try{process.loadEnvFile(envFile);}catch(error){console.error("Não foi possível ler .env:",error.message);process.exit(1);}
}
const args=process.argv.slice(2);
if(!args.length){console.error("Informe um comando pnpm.");process.exit(1);}
const cli=process.env.npm_execpath;
const jsCli=cli&&/\.(?:cjs|mjs|js)$/i.test(cli);
const command=jsCli?process.execPath:process.platform==="win32"?"pnpm.cmd":"pnpm";
const child=spawn(command,jsCli?[cli,...args]:args,{cwd:root,env:process.env,stdio:"inherit",shell:!jsCli&&process.platform==="win32"});
child.on("error",error=>{console.error("Não foi possível iniciar pnpm:",error.message);process.exitCode=1;});
child.on("exit",(code,signal)=>{process.exitCode=code??(signal?1:0);});
for(const signal of ["SIGINT","SIGTERM"]){process.on(signal,()=>{if(!child.killed)child.kill(signal);});}

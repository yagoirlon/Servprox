import { expect, test } from "@playwright/test";

for (const [kind,path] of [["prestador","/auth/account"],["cliente","/marketplace/consumer/security"]] as const) {
  test(`account contact verification: ${kind}`, async ({page})=>{
    await page.setViewportSize({width:390,height:844});
    const state={email:"teste@example.test",emailVerified:false,mailAvailable:true,phoneVerified:false,phoneNumber:null as string|null,pendingPhone:null as string|null,smsAvailable:true};
    await page.route("http://127.0.0.1:3001/api"+path+"/**",async route=>{
      const endpoint=new URL(route.request().url()).pathname.split("/").at(-1);
      if(endpoint==="status")return route.fulfill({json:state});
      if(endpoint==="request-verification")return route.fulfill({status:202,json:{message:"E-mail aceito para envio."}});
      if(endpoint==="request-phone-verification"){
        expect(route.request().postDataJSON()).toEqual({phone:"(86) 99999-0000"});
        state.pendingPhone="+5586999990000";
        return route.fulfill({status:202,json:{message:"SMS solicitado."}});
      }
      if(endpoint==="verify-phone"){
        if(route.request().postDataJSON().code!=="123456")return route.fulfill({status:400,json:{error:"Código incorreto ou expirado."}});
        state.phoneVerified=true;state.phoneNumber=state.pendingPhone;state.pendingPhone=null;
        return route.fulfill({json:{message:"Celular confirmado com sucesso."}});
      }
      return route.fulfill({status:404,json:{error:"Rota não encontrada."}});
    });
    const url="/seguranca?tipo="+kind+"&modo=conta";
    await page.goto(url);
    await expect(page.getByText("Confirme primeiro seu e-mail", {exact:false})).toBeVisible();
    await page.getByRole("button",{name:"Enviar confirmação de e-mail"}).click();
    await expect(page.getByText("E-mail aceito para envio.")).toBeVisible();
    state.emailVerified=true;
    await page.reload();
    await expect(page.getByText("E-mail confirmado",{exact:true})).toBeVisible();
    await page.getByLabel("Celular com DDD").fill("(86) 99999-0000");
    await page.getByRole("button",{name:"Enviar código por SMS"}).click();
    await expect(page.getByLabel("Código de seis dígitos")).toBeVisible();
    await page.getByLabel("Código de seis dígitos").fill("000000");
    await page.getByRole("button",{name:"Confirmar celular"}).click();
    await expect(page.getByText("Código incorreto ou expirado.")).toBeVisible();
    await page.getByLabel("Código de seis dígitos").fill("123456");
    await page.getByRole("button",{name:"Confirmar celular"}).click();
    await expect(page.getByText("Celular confirmado: +5586999990000")).toBeVisible();
    await expect(page.getByLabel("Código de seis dígitos")).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });
}

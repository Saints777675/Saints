import { randomUUID } from "node:crypto";
import { expect } from "@playwright/test";
import { test } from "../fixtures/csp";

test("API comercial mantém os vínculos exatos além das primeiras 100 opções",async ({page,request,baseURL})=>{
  const provider = "http://127.0.0.1:3182";
  const email = `${randomUUID()}@saints.example`;
  const signup = await request.post(`${provider}/auth/v1/signup`,{data:{email,password:`${randomUUID()}-Aa1!`,data:{full_name:"Equipe Contextual"}}});
  expect(signup.ok()).toBeTruthy();
  const confirmation = await request.get(`${provider}/test/latest-email`,{params:{address:email}});
  const {hash,type} = await confirmation.json();
  await page.goto(`/auth/confirm?${new URLSearchParams({token_hash:hash,type})}`);
  await page.getByLabel("Nome do seu espaço").fill("Comercial com histórico");
  await page.getByRole("button",{name:"Criar meu espaço"}).click();
  await expect(page).toHaveURL(/\/app(?:#primeiro-orcamento)?$/);

  const seed = await request.post(`${provider}/test/seed-commercial-context`,{data:{email}});
  expect(seed.ok()).toBeTruthy();
  const {org,company,person,archived,deal,dealWithArchivedContact,document} = await seed.json();
  const endpoint = `/api/v1/organizations/${org}/commercial`;
  const headers = {origin:baseURL!};
  const list = (data:Record<string,string>,params:Record<string,string>={})=>page.request.put(endpoint,{headers,data,params});

  const unlinked = await list({view:"documents"});
  expect(unlinked.ok()).toBeTruthy();
  const defaults = (await unlinked.json()).data;
  expect(defaults.deals).toHaveLength(100);
  expect(defaults.deals).not.toEqual(expect.arrayContaining([expect.objectContaining({id:deal.id})]));
  expect(defaults.contacts).not.toEqual(expect.arrayContaining([expect.objectContaining({id:person.id})]));

  const linked = await list({view:"proposals"},{deal:deal.id});
  expect(linked.ok()).toBeTruthy();
  expect(linked.headers()["cache-control"]).toBe("private, no-store");
  expect((await linked.json()).data).toEqual(expect.objectContaining({
    deals:expect.arrayContaining([expect.objectContaining({id:deal.id,contact_id:person.id})]),
    contacts:expect.arrayContaining([expect.objectContaining({id:person.id})]),
  }));

  const fromContact = await list({view:"documents"},{contact:person.id});
  expect(fromContact.ok()).toBeTruthy();
  expect((await fromContact.json()).data.contacts).toEqual(expect.arrayContaining([expect.objectContaining({id:person.id})]));

  const current = await list({view:"documents",id:document.id});
  expect(current.ok()).toBeTruthy();
  expect((await current.json()).data).toEqual(expect.objectContaining({
    deals:expect.arrayContaining([expect.objectContaining({id:deal.id})]),
    contacts:expect.arrayContaining([expect.objectContaining({id:person.id})]),
  }));

  const opportunity = await list({view:"opportunities",id:dealWithArchivedContact.id});
  expect(opportunity.ok()).toBeTruthy();
  expect((await opportunity.json()).data.contacts).toEqual(expect.arrayContaining([expect.objectContaining({id:archived.id})]));

  const profile = await list({view:"contacts",id:person.id});
  expect(profile.ok()).toBeTruthy();
  expect((await profile.json()).data.companies).toEqual(expect.arrayContaining([expect.objectContaining({id:company.id})]));

  expect((await list({view:"documents"},{deal:randomUUID()})).status()).toBe(404);
  expect((await list({view:"documents"},{contact:archived.id})).status()).toBe(404);
  expect((await list({view:"documents"},{deal:deal.id,contact:archived.id})).status()).toBe(404);
  expect((await list({view:"documents"},{contact:"id inválido"})).status()).toBe(400);
});

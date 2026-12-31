"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { authClient, authEnabled, requireUser, setSessionPersistence } from "@/lib/auth";
import { siteOrigin } from "@/config/site";
import { leakedPasswordError } from "@/server/modules/account/password-breach";
import { postLoginWorkspace } from "@/server/modules/organizations/experience";
import { ensureAutomotiveWorkspace } from "@/server/modules/organizations/bootstrap";
import { listOrganizations } from "@/server/modules/organizations/access";
import { formatStudioLocationLine } from "@/features/reviews/google-maps-link";
import { newPasswordLength, newPasswordRange } from "./password-policy";

const email = z.email().max(254);
const password = z.string().min(newPasswordLength.minLength).max(newPasswordLength.maxLength);
const short = z.string().trim().min(2).max(100);

export async function submitAccount(mode: string, _state: string, form: FormData): Promise<string> {
  if (!authEnabled()) return "O acesso a contas está indisponível neste ambiente.";
  const value = (key: string) => String(form.get(key) ?? "");
  const address = value("email").trim();
  const pass = value("password");
  const site = siteOrigin();
  if (mode !== "reset-password" && !email.safeParse(address).success) return "Confira o endereço de e-mail.";
  if (mode === "login") {
    if (!pass || pass.length > 128) return "Confira suas credenciais.";
    await setSessionPersistence(form.has("remember"));
    const client = await authClient();
    const { error, data } = await client.auth.signInWithPassword({ email: address, password: pass });
    if (error) return "Não foi possível entrar. Confira seu e-mail e sua senha.";
    if (data.user) {
      const name = typeof data.user.user_metadata?.full_name === "string" ? data.user.user_metadata.full_name : "Meu perfil";
      if (!await ensureAutomotiveWorkspace(client, data.user.id, name)) redirect("/onboarding");
    }
    redirect(await postLoginWorkspace());
  }
  if (mode === "forgot-password") {
    if (!site) return "O endereço de recuperação precisa ser configurado.";
    const client = await authClient();
    const { error } = await client.auth.resetPasswordForEmail(address, { redirectTo: site + "/auth/confirm?flow=recovery" });
    if (error && error.status === 429) return "Aguarde antes de tentar novamente.";
    return "Se o e-mail estiver cadastrado, confira as instruções na caixa de entrada.";
  }
  if (!password.safeParse(pass).success || value("confirm") !== pass) return "Use " + newPasswordRange + " e confirme a mesma senha.";
  if (mode === "reset-password") {
    const { client } = await requireUser();
    const warning = await leakedPasswordError(pass);
    if (warning) return warning;
    const { error } = await client.auth.updateUser({ password: pass });
    if (error) return "Solicite um novo link de recuperação ou escolha outra senha.";
    await client.auth.signOut({ scope: "others" }).catch(() => undefined);
    redirect("/app");
  }
  if (mode !== "register") return "Operação indisponível.";
  if (!short.safeParse(value("name")).success || !form.has("terms")) return "Confira o nome e o aceite dos termos.";
  const warning = await leakedPasswordError(pass);
  if (warning) return warning;
  await setSessionPersistence(form.has("remember"));
  const client = await authClient();
  const { error, data } = await client.auth.signUp({
    email: address,
    password: pass,
    options: {
      data: {
        full_name: value("name").trim(),
        terms_version: "minuta-1",
      },
    },
  });
  if (error?.code === "user_already_exists" || (error?.status === 422 && /user_already_exists|user already registered/i.test(error.message))) {
    return "Este e-mail já tem uma conta na Saints. Use Entrar com a senha dessa conta.";
  }
  if (error) return "Não foi possível concluir o cadastro. Confira os dados e tente mais tarde.";
  if (!data.session) return "Não foi possível iniciar a sessão. Tente entrar com seu e-mail e sua senha.";
  if (!data.user || !await ensureAutomotiveWorkspace(client, data.user.id, value("name"))) redirect("/onboarding");
  redirect(await postLoginWorkspace());
}

export async function signOut() {
  const { client } = await requireUser();
  const { error } = await client.auth.signOut({ scope: "local" });
  if (error) throw new Error("Não foi possível encerrar a sessão.");
  await setSessionPersistence(true);
  redirect("/login");
}

export async function saveWorkspace(_prior: string, form: FormData): Promise<string> {
  const { client, user } = await requireUser();
  const schema = z.object({
    name: short,
    segment: z.string().max(80).optional(),
    objective: z.string().max(120).optional(),
    display_name: short,
    studio_location: z.string().trim().max(120).optional(),
    studio_address: z.string().trim().max(200).optional(),
    studio_whatsapp: z.string().trim().max(40).optional(),
  });
  const values = Object.fromEntries(form);
  const result = schema.safeParse(values);
  if (!result.success) return "Confira o nome do perfil e do espaço.";
  const { studio_location, studio_address, studio_whatsapp, ...workspaceFields } = result.data;
  const updated = await client.from("personal_workspaces").update(workspaceFields).eq("owner_id", user.id).select("owner_id").maybeSingle();
  if (updated.error) return "Não foi possível salvar o espaço. Verifique a configuração do banco.";
  if (!updated.data) {
    const { error } = await client.from("personal_workspaces").insert(workspaceFields);
    if (error?.code === "23505") return "Este espaço já existe. Recarregue a página para editar.";
    if (error) return "Não foi possível salvar o espaço. Verifique a configuração do banco.";
  }
  const metaLocation = typeof user.user_metadata?.studio_location === "string" ? user.user_metadata.studio_location : "";
  const metaAddress = typeof user.user_metadata?.studio_address === "string" ? user.user_metadata.studio_address : "";
  const metaWhatsapp = typeof user.user_metadata?.studio_whatsapp === "string" ? user.user_metadata.studio_whatsapp : "";
  const fullLocation = formatStudioLocationLine({
    address: studio_address || metaAddress,
    location: studio_location || metaLocation,
  });
  const whatsappNumber = (studio_whatsapp || metaWhatsapp).trim();
  if (fullLocation || whatsappNumber) {
    const memberships = await listOrganizations(true).catch(() => []);
    const targetOrg = memberships.find(item => item.role === "owner")?.id ?? memberships[0]?.id;
    if (targetOrg) {
      const profilePayload = {
        business_name: workspaceFields.name,
        location: fullLocation,
        whatsapp_number: whatsappNumber,
      };
      const existing = await client
        .from("organization_business_profiles")
        .update(profilePayload)
        .eq("organization_id", targetOrg)
        .select("organization_id")
        .maybeSingle();
      if (!existing.error && !existing.data) {
        await client.from("organization_business_profiles").insert({
          organization_id: targetOrg,
          hours: "",
          services: "",
          payment: "",
          ...profilePayload,
        });
      }
    }
  }
  redirect("/app");
}

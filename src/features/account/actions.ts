"use server";
import { z } from "zod";
import { redirect } from "next/navigation";
import { authClient, authEnabled, requireUser, setSessionPersistence } from "@/lib/auth";
import { siteOrigin } from "@/config/site";
import { leakedPasswordError } from "@/server/modules/account/password-breach";
import { postLoginWorkspace } from "@/server/modules/organizations/experience";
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
    const { error } = await client.auth.signInWithPassword({ email: address, password: pass });
    if (error) return "Não foi possível entrar. Confira suas credenciais e a confirmação de e-mail.";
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
    redirect("/app");
  }
  if (mode !== "register") return "Operação indisponível.";
  const studioName = value("studio_name").trim();
  const studioLocation = value("studio_location").trim();
  const studioAddress = value("studio_address").trim();
  const studioWhatsapp = value("studio_whatsapp").trim();
  if (!short.safeParse(value("name")).success || !form.has("terms")) return "Confira o nome e o aceite dos termos.";
  if (!short.safeParse(studioName).success || studioLocation.length < 2 || studioAddress.length < 3 || studioWhatsapp.replace(/\D/g, "").length < 10) {
    return "Informe o nome da estética automotiva, a localização, o endereço completo e o WhatsApp do estúdio.";
  }
  if (!site) return "O endereço de confirmação precisa ser configurado.";
  const warning = await leakedPasswordError(pass);
  if (warning) return warning;
  await setSessionPersistence(form.has("remember"));
  const client = await authClient();
  const { error, data } = await client.auth.signUp({
    email: address,
    password: pass,
    options: {
      emailRedirectTo: site + "/auth/confirm",
      data: {
        full_name: value("name").trim(),
        company: studioName,
        studio_name: studioName,
        studio_location: studioLocation.slice(0, 120),
        studio_address: studioAddress.slice(0, 200),
        studio_whatsapp: studioWhatsapp.slice(0, 40),
        terms_version: "minuta-1",
      },
    },
  });
  if (error) return "Não foi possível concluir o cadastro. Confira os dados e tente mais tarde.";
  redirect(data.session ? "/onboarding" : "/verify-email");
}

export async function resendVerification(_state: string, form: FormData): Promise<string> {
  if (!authEnabled()) return "O acesso a contas está indisponível neste ambiente.";
  const address = String(form.get("email") ?? "").trim();
  if (!email.safeParse(address).success) return "Informe um endereço de e-mail válido.";
  const site = siteOrigin();
  if (!site) return "O endereço de confirmação ainda não está configurado.";
  const client = await authClient();
  const { error } = await client.auth.resend({
    type: "signup",
    email: address,
    options: { emailRedirectTo: site + "/auth/confirm" },
  });
  if (error?.status === 429) return "Aguarde alguns minutos antes de pedir outro e-mail.";
  if (error) return "Não foi possível reenviar agora. Confira o endereço e tente novamente.";
  return "Se o cadastro existir, enviamos um novo link de confirmação. Confira também o spam.";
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

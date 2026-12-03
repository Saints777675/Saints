import { z } from "../../lib/validation.mjs";

const singleLine = /^[^\p{Cc}\p{Zl}\p{Zp}]*$/u;
const label = z.string().trim().min(1).max(40).regex(singleLine);
const distinct = (minimum, maximum) => z.array(label).min(minimum).max(maximum)
  .refine(values => new Set(values.map(value => value.normalize("NFKC").toLocaleLowerCase("pt-BR"))).size === values.length);

export const builderDescription = z.string().trim().min(10).max(400);
const crmBuilderModel = z.strictObject({
  name: z.string().trim().min(2).max(80).regex(singleLine),
  segment: label,
  goal: z.string().trim().max(140).regex(singleLine),
  fields: distinct(1, 8),
  stages: distinct(1, 8),
  views: z.array(z.enum(["Kanban", "Tabela", "Lista"])).min(1).max(3)
    .refine(values => new Set(values).size === values.length),
});

export const crmBuilderPlan = crmBuilderModel.extend({
  tags: distinct(0, 8),
  templates: distinct(1, 6),
  automations: z.array(z.string().trim().min(1).max(100).regex(singleLine)).max(4),
});

export const crmBuilderApply = z.strictObject({ model: crmBuilderModel, confirmed: z.literal(true) });

const digitIdentifier = /(?:\d[ .()/+-]*){8,}/u;
const privateData = /[\p{L}\d.+-]+@[\p{L}\d.-]+\.[a-z]{2,}|(?:AIza[\w-]{20,}|AQ\.[\w-]{20,}|(?:sk|sb_secret)-[\w-]{18,}|eyJ[\w-]{10,}\.[\w-]{10,}\.[\w-]{10,})|(?:senha|password|token|secret|api[_ -]?key|chave de api)\s*[:=]/iu;

export function includesPrivateData(value) {
  return privateData.test(value) || digitIdentifier.test(value);
}

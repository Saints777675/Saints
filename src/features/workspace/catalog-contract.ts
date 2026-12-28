import { z } from "@/lib/validation.mjs";
import { maximumDealCents } from "@/features/commercial/deal-money";

const name = z.string().trim().min(1,"Informe um nome.").max(90,"Use até 90 caracteres no nome.");
const target = z.strictObject({id:z.uuid(),revision:z.int().positive().max(2147483646)});
const durationUnit = z.enum(["hours","days"]);
const optionalPriceCents = z.int().min(0).max(maximumDealCents).nullable().optional();

export const vehicleSizes = ["hatch","sedan","suv","picape"] as const;
export type VehicleSize = (typeof vehicleSizes)[number];
export const vehicleSizeLabels:Record<VehicleSize,string> = {
  hatch:"Hatch",
  sedan:"Sedan",
  suv:"SUV",
  picape:"Picape",
};

export const studioServiceInput = z.strictObject({
  name,
  duration_value:z.number().positive("Informe uma duração maior que zero.")
    .multipleOf(0.01,"Use até duas casas decimais na duração."),
  duration_unit:durationUnit,
  base_price_cents:z.int().min(0).max(maximumDealCents),
  is_package:z.boolean().optional(),
  package_items:z.string().trim().max(400,"Use até 400 caracteres nos itens do pacote.").optional(),
  price_hatch_cents:optionalPriceCents,
  price_sedan_cents:optionalPriceCents,
  price_suv_cents:optionalPriceCents,
  price_picape_cents:optionalPriceCents,
}).refine(value=>value.duration_value<=(value.duration_unit==="hours"?8760:365),{
  path:["duration_value"],message:"A duração pode ser de até 365 dias ou 8.760 horas.",
});

export const studioBoxInput = z.strictObject({
  name,description:z.string().trim().max(400,"Use até 400 caracteres na descrição."),
  display_order:z.int().min(0,"A ordem começa em zero.").max(9999,"Use um número entre 0 e 9.999."),
});

export const studioCatalogCommand = z.discriminatedUnion("action",[
  z.strictObject({action:z.literal("save_service"),value:studioServiceInput,target:target.optional()}),
  z.strictObject({action:z.literal("save_box"),value:studioBoxInput,target:target.optional()}),
  z.strictObject({action:z.literal("set_active"),kind:z.enum(["services","boxes"]),target,active:z.boolean()}),
]);

type CatalogRow = {id:string;revision:number;active:boolean};
export type StudioService = CatalogRow & {
  name:string;
  duration_value:number;
  duration_unit:"hours"|"days";
  base_price_cents:number;
  is_package:boolean;
  package_items:string;
  price_hatch_cents:number|null;
  price_sedan_cents:number|null;
  price_suv_cents:number|null;
  price_picape_cents:number|null;
};
export type StudioBox = CatalogRow & z.infer<typeof studioBoxInput>;
export type StudioCatalog = {
  services:StudioService[]; boxes:StudioBox[]; moreServices:boolean; moreBoxes:boolean;
};

export function resolveServicePriceCents(
  service:Pick<StudioService,"base_price_cents"|"price_hatch_cents"|"price_sedan_cents"|"price_suv_cents"|"price_picape_cents">,
  size?:VehicleSize|null,
):number {
  if (!size) return service.base_price_cents;
  return service[`price_${size}_cents`] ?? service.base_price_cents;
}

const durationNumber = new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2});
export function serviceDuration(service:Pick<StudioService,"duration_value"|"duration_unit">) {
  const unit = service.duration_unit==="hours" ? "hora" : "dia";
  return `${durationNumber.format(service.duration_value)} ${unit}${service.duration_value===1?"":"s"}`;
}

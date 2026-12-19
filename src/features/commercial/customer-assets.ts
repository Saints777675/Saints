import { z } from "@/lib/validation.mjs";

export const vehicleInput = z.strictObject({
  brand:z.string().trim().min(1,"Informe a marca.").max(60,"Use até 60 caracteres para a marca."),
  model:z.string().trim().min(1,"Informe o modelo.").max(80,"Use até 80 caracteres para o modelo."),
  color:z.string().trim().max(40,"Use até 40 caracteres para a cor."),
  year:z.int().min(1886,"Informe um ano a partir de 1886.").max(9999,"Informe um ano com até quatro dígitos.").nullable(),
  identifier:z.string().trim().max(12,"Confira a placa.").transform(value=>value.toUpperCase().replace(/[\s-]/g,""))
    .pipe(z.string().regex(/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/,"Use uma placa como ABC-1234 ou ABC1D23.")),
  notes:z.string().trim().max(1000,"Use até 1.000 caracteres nas observações."),
});

export type VehicleAsset = z.output<typeof vehicleInput> & {
  id: string;
  last_service_name?: string | null;
  last_service_at?: string | null;
  next_maintenance_on?: string | null;
};

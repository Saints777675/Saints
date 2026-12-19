"use client";

import { useState, type FormEvent } from "react";
import { Button, Field } from "@/components/ui/controls";
import { vehicleInput, type VehicleAsset } from "./customer-assets";

type Props = {
  vehicles?:VehicleAsset[];
  page:number;
  more?:boolean;
  onPage:(page:number)=>void;
  writable:boolean;
  onLink:(vehicle:Omit<VehicleAsset,"id">)=>Promise<unknown>;
};

export function CustomerVehicles({vehicles,page,more,onPage,writable,onLink}:Props) {
  const [busy,setBusy] = useState(false);
  const [status,setStatus] = useState("");
  const [failure,setFailure] = useState<{message:string;field?:string}>();

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const checked = vehicleInput.safeParse({...fields,year:fields.year ? Number(fields.year) : null});
    setStatus("");
    setFailure(undefined);
    if (!checked.success) {
      const issue = checked.error.issues[0];
      const field = String(issue.path[0]??"");
      setFailure({message:issue.message,field});
      const input = form.elements.namedItem(field);
      if (input instanceof HTMLElement) input.focus();
      return;
    }
    setBusy(true);
    try {
      await onLink(checked.data);
      form.reset();
      setStatus("Veículo vinculado ao cliente.");
    } catch (error) {
      setFailure({message:error instanceof Error ? error.message : "Não foi possível vincular o veículo."});
    } finally {
      setBusy(false);
    }
  }

  if (!vehicles) return <section className="customer-vehicles" aria-labelledby="vehicles-heading">
    <h3 id="vehicles-heading">Veículos</h3>
    <p role="status">O cadastro de veículos está indisponível neste ambiente.</p>
  </section>;

  return <section className="customer-vehicles" aria-labelledby="vehicles-heading">
    <h3 id="vehicles-heading">Veículos</h3>
    {vehicles.length ? <ul className="commercial-rows">{vehicles.map(vehicle=><li key={vehicle.id}>
      <strong>{vehicle.brand} {vehicle.model}</strong>
      <span>{[vehicle.identifier,vehicle.color,vehicle.year].filter(Boolean).join(" · ")}</span>
      {vehicle.notes && <p>{vehicle.notes}</p>}
      <dl className="vehicle-service-dates">
        <dt>Último serviço</dt><dd>—</dd>
        <dt>Próxima manutenção</dt><dd>—</dd>
      </dl>
    </li>)}</ul> : <p>Nenhum veículo vinculado.</p>}
    {(page>1||more) && <nav className="sa-actions" aria-label="Paginação de veículos">
      <Button variant="secondary" disabled={page===1} onClick={()=>onPage(page-1)}>Anterior</Button>
      <span>Página {page}</span>
      <Button variant="secondary" disabled={!more} onClick={()=>onPage(page+1)}>Próxima</Button>
    </nav>}
    {writable && <details>
      <summary>Vincular veículo</summary>
      <form className="sa-form" onSubmit={save}>
        <Field label="Marca" name="brand" help="" maxLength={60} required error={failure?.field==="brand"?failure.message:undefined}/>
        <Field label="Modelo" name="model" help="" maxLength={80} required error={failure?.field==="model"?failure.message:undefined}/>
        <Field label="Placa" name="identifier" help="Ex.: ABC-1234 ou ABC1D23." autoCapitalize="characters"
          spellCheck={false} maxLength={12} required error={failure?.field==="identifier"?failure.message:undefined}/>
        <Field label="Cor" name="color" help="" maxLength={40}/>
        <Field label="Ano" name="year" help="" type="number" inputMode="numeric" min={1886} max={9999} step={1}/>
        <label>Observações do veículo<textarea name="notes" maxLength={1000} rows={3}/></label>
        {failure && <p role="alert" className="commercial-error">{failure.message}</p>}
        <Button type="submit" disabled={busy}>{busy?"Salvando…":"Salvar veículo"}</Button>
      </form>
    </details>}
    <p role="status">{status}</p>
  </section>;
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/controls";
import { formatDealAmount } from "@/features/commercial/deal-money";
import { serviceDuration, type StudioService } from "./catalog-contract";

export function StudioServicePicker({services,onApply,label="Usar serviço"}:{
  services:StudioService[];
  onApply:(service:StudioService)=>void;
  label?:string;
}) {
  const [id,setId] = useState("");
  const selected = services.find(service=>service.id===id);
  if (!services.length) return null;
  return <div className="studio-service-picker">
    <label>Serviço do estúdio<select value={id} onChange={event=>setId(event.target.value)}>
      <option value="">Selecione um serviço ativo</option>
      {services.map(service=><option key={service.id} value={service.id}>
        {service.name} · {serviceDuration(service)} · {formatDealAmount(service.base_price_cents)}
      </option>)}
    </select></label>
    <Button variant="secondary" disabled={!selected} onClick={()=>{if (selected) onApply(selected);}}>{label}</Button>
  </div>;
}

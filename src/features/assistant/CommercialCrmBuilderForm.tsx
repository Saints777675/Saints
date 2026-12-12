"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { Button, Checkbox, Field } from "@/components/ui/controls";
import { opportunityUrl } from "@/features/workspace/command-catalog";
import { previewCommercialCrm, saveCommercialCrm, type BuilderPreviewState } from "./crm-builder-actions";

type Preview = NonNullable<BuilderPreviewState["preview"]>;
const sourceLabel = {
  provider: "Sugestão gerada pela Saints IA a partir da descrição.",
  template: "Sugestão baseada nos modelos da Saints.",
  fallback: "A geração online ficou indisponível. A prévia usa os modelos da Saints.",
};

function Blueprint({ organizationId, preview }: { organizationId: string; preview: Preview }) {
  const [state, action, pending] = useActionState(saveCommercialCrm.bind(null, organizationId), {});
  const model = preview.plan;
  const [reviewed, setReviewed] = useState(false);
  const [name, setName] = useState(model.name);
  const [segment, setSegment] = useState(model.segment);
  const [goal, setGoal] = useState(model.goal);
  const [fields, setFields] = useState(model.fields.join("\n"));
  const [stages, setStages] = useState(model.stages.join("\n"));
  const [views, setViews] = useState<string[]>(model.views);

  if (state.modelId) return <div className="sa-row">
    <p role="status">CRM criado neste espaço.</p>
    <Link className="button secondary" href={opportunityUrl(organizationId, state.modelId)} prefetch={false}>Abrir CRM criado</Link>
  </div>;

  return <form className="sa-form" action={action}>
    <h3>Revisar modelo antes de criar</h3>
    <p role="status">{sourceLabel[preview.source]}</p>
    <Field name="name" label="Nome do CRM" help="" minLength={2} maxLength={80} value={name} required
      onChange={event => { setName(event.target.value); setReviewed(false); }}/>
    <Field name="segment" label="Segmento" help="" maxLength={40} value={segment} required
      onChange={event => { setSegment(event.target.value); setReviewed(false); }}/>
    <Field name="goal" label="Objetivo" help="" maxLength={140} value={goal}
      onChange={event => { setGoal(event.target.value); setReviewed(false); }}/>
    <label>Campos do modelo, um por linha<textarea name="fields" value={fields} required maxLength={328}
      onChange={event => { setFields(event.target.value); setReviewed(false); }}/></label>
    <label>Etapas na ordem do funil, uma por linha<textarea name="stages" value={stages} required maxLength={328}
      onChange={event => { setStages(event.target.value); setReviewed(false); }}/></label>
    <fieldset><legend>Visualizações sugeridas</legend>
      {["Kanban", "Tabela", "Lista"].map(view => <Checkbox key={view} name="views" value={view} checked={views.includes(view)}
        onChange={event => { setViews(event.target.checked ? [...views, view] : views.filter(item => item !== view)); setReviewed(false); }}>{view}</Checkbox>)}
    </fieldset>
    <details><summary>Sugestões de tags, modelos e lembretes</summary>
      <p>Use estas sugestões como referência para configurar o fluxo comercial.</p>
      <ul className="sa-list">
        {model.tags.length > 0 && <li>Tags · {model.tags.join(", ")}</li>}
        <li>Modelos · {model.templates.join(", ")}</li>
        {model.automations.length > 0 && <li>Lembretes · {model.automations.join(". ")}</li>}
      </ul>
    </details>
    <Checkbox name="confirmed" checked={reviewed} required onChange={event => setReviewed(event.target.checked)}>
      Revisei os campos, as etapas e as visualizações. Criar neste espaço.
    </Checkbox>
    <Button type="submit" disabled={pending || !reviewed}>{pending ? "Criando…" : "Confirmar criação do CRM"}</Button>
    {state.error && <p role="alert">{state.error}</p>}
  </form>;
}

export function CommercialCrmBuilderForm({ organizationId, providerAvailable }: { organizationId: string; providerAvailable: boolean }) {
  const [state, action, pending] = useActionState(previewCommercialCrm.bind(null, organizationId), {});
  const [description, setDescription] = useState("");
  const [useProvider, setUseProvider] = useState(false);
  return <section className="sa-card" id="construtor-crm" aria-labelledby="crm-builder-heading">
    <h2 id="crm-builder-heading">Montar CRM com a Saints IA</h2>
    <p>Descreva o que sua empresa vende e como acompanha as negociações. Você pode ajustar a sugestão antes de criar o modelo.</p>
    <form className="sa-form" action={action} aria-busy={pending}>
      <label>Como funciona sua operação comercial?<textarea name="description" minLength={10} maxLength={400} required
        placeholder="Tenho uma agência de sites e preciso organizar clientes, propostas e vendas." value={description}
        readOnly={pending} onChange={event => { setDescription(event.target.value); setUseProvider(false); }}/></label>
      {providerAvailable && <Checkbox name="useProvider" checked={useProvider} disabled={pending} onChange={event => setUseProvider(event.target.checked)}>
        Usar serviço externo de IA nesta descrição. Retire dados de clientes e informações confidenciais.
      </Checkbox>}
      <Button type="submit" disabled={pending}>{pending ? "Preparando prévia…" : "Preparar prévia do CRM"}</Button>
      {state.error && <p role="alert">{state.error}</p>}
    </form>
    {state.preview && !pending && <Blueprint key={state.preview.id} organizationId={organizationId} preview={state.preview}/>}
  </section>;
}

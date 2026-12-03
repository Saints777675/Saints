"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/controls";
import { openBudgetForm } from "./opportunity-actions";

export function BudgetStart({organization}:{organization?:string}){
  const [message,action,pending]=useActionState(openBudgetForm.bind(null,organization),"");
  return <form action={action}>
    <Button type="submit" disabled={pending}>{pending?"Abrindo formulário…":"Novo orçamento"}</Button>
    <p role="status">{message}</p>
  </form>;
}

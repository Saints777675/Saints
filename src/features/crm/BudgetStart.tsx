"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/controls";
import { openBudgetForm } from "./opportunity-actions";

export function BudgetStart({organization,first=false}:{organization?:string;first?:boolean}){
  const [message,action,pending]=useActionState(openBudgetForm.bind(null,organization),"");
  return <form action={action}>
    <Button type="submit" disabled={pending}>{pending?"Abrindo formulário…":first?"Cadastrar primeiro orçamento":"Cadastrar orçamento"}</Button>
    <p role="status">{message}</p>
  </form>;
}

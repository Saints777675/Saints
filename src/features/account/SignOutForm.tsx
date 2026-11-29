import { Button } from "@/components/ui/controls";
import { signOut } from "./actions";

export function SignOutForm() {
  return <form action={signOut}>
    <Button type="submit" variant="secondary">Sair da conta</Button>
  </form>;
}

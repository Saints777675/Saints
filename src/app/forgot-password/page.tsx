import { AccountPage } from "@/features/account/AccountPage";

export const dynamic = "force-dynamic";

export default function Page(props: { searchParams: Promise<{ invalid?: string }> }) {
  return <AccountPage mode="forgot-password" searchParams={props.searchParams} />;
}

import { AccountPage } from "@/features/account/AccountPage";
export default function Page(props: {searchParams: Promise<{invalid?: string}>}){
  return <AccountPage mode="forgot-password" searchParams={props.searchParams}/>;
}

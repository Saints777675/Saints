export const maximumDealCents = 999999999;

const brl = new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"});
export const formatDealAmount = (cents:number) => brl.format(cents / 100);
export const dealAmountInput = (cents:number|null) => cents===null ? "" : (cents/100).toFixed(2).replace(".",",");

export function parseDealAmount(value:string):number|null|undefined {
  const input=value.trim();
  if (!input) return null;
  const grouped=/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/u.test(input);
  if (!grouped && input.includes(".") && input.includes(",")) return;
  const normalized=(grouped ? input.replace(/\./gu,"") : input).replace(",",".");
  if (!/^\d{1,7}(?:\.\d{1,2})?$/u.test(normalized)) return;
  const [reais,cents=""]=normalized.split(".");
  const amount=Number(reais)*100+Number(cents.padEnd(2,"0"));
  if (amount<=maximumDealCents) return amount;
}

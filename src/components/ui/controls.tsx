import { useId } from "react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;
export function Button({ className = "", variant = "primary", ...props }: ButtonProps & {variant?: "primary"|"secondary"}) {
  return <button type="button" className={`button ${variant} ${className}`} {...props}/>;
}
export function IconButton({ label, children, ...props }: ButtonProps & {label: string; children: ReactNode}) {
  return <button type="button" className="icon-button" aria-label={label} {...props}>{children}</button>;
}
export function Field({label, help, error, trailing, ...props}: React.ComponentPropsWithRef<"input"> & {label: string; help: string; error?: string; trailing?: ReactNode}) {
  const id = useId();
  const input = <input {...props} id={id} aria-invalid={Boolean(error)} aria-describedby={id + "-note"}/>;
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    {trailing ? <div className="field-input-row">{input}{trailing}</div> : input}
    <small id={id+"-note"} className={error ? "error" : ""}>{error || help}</small>
  </div>;
}
export function Checkbox({children, ...props}: InputHTMLAttributes<HTMLInputElement> & {children: ReactNode}) {
  return <label className="checkbox"><input type="checkbox" {...props}/>{children}</label>;
}
export function Status({children}: {children: ReactNode}) {
  return <span className="status"><i aria-hidden="true"/>{children}</span>;
}

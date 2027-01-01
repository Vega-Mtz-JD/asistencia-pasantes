import { cn } from "@/lib/utils";

const control =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function Field({
  label, hint, className, ...props
}: { label: string; hint?: string } & React.ComponentProps<"input">) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="font-medium">{label}</span>
      <input className={cn(control, className)} {...props} />
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function TextField({
  label, hint, className, ...props
}: { label: string; hint?: string } & React.ComponentProps<"textarea">) {
  return (
    <label className="grid content-start gap-1.5">
      <span className="font-medium">{label}</span>
      <textarea className={cn(control, "h-auto py-2.5", className)} {...props} />
      {hint && <span className="text-sm text-muted-foreground">{hint}</span>}
    </label>
  );
}

export function SelectField({
  label, className, children, ...props
}: { label: string } & React.ComponentProps<"select">) {
  return (
    <label className="grid min-w-0 grid-cols-1 content-start gap-1.5">
      <span className="font-medium">{label}</span>
      <select className={cn(control, className)} {...props}>{children}</select>
    </label>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-destructive">{children}</p>
  );
}

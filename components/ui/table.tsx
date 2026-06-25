import { cn } from "@/lib/utils";

export function Table({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full overflow-x-auto">
      <table className="w-full text-sm border-collapse">{children}</table>
    </div>
  );
}

export function THead({ children }: { children: React.ReactNode }) {
  return <thead className="border-b border-border text-left text-muted-foreground">{children}</thead>;
}

export function TR({ children, className }: { children: React.ReactNode; className?: string }) {
  return <tr className={cn("border-b border-border/60", className)}>{children}</tr>;
}

export function TH({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return <th className={cn("px-3 py-2 font-medium", className)}>{children}</th>;
}

export function TD({
  children,
  className,
}: {
  children?: React.ReactNode;
  className?: string;
}) {
  return <td className={cn("px-3 py-2", className)}>{children}</td>;
}

/** Right-aligned money cell with red text for negatives. */
export function Money({ cents }: { cents: number | null | undefined }) {
  const v = cents ?? 0;
  return (
    <span className={cn("tabular-nums", v < 0 ? "text-red-600" : "")}>
      {new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(v / 100)}
    </span>
  );
}

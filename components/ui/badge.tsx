import { cn } from "@/lib/utils";

const styles: Record<string, string> = {
  critical: "bg-red-100 text-red-800 border-red-200",
  high: "bg-orange-100 text-orange-800 border-orange-200",
  medium: "bg-yellow-100 text-yellow-800 border-yellow-200",
  low: "bg-blue-100 text-blue-800 border-blue-200",
  info: "bg-gray-100 text-gray-700 border-gray-200",
  open: "bg-red-50 text-red-700 border-red-200",
  acknowledged: "bg-yellow-50 text-yellow-700 border-yellow-200",
  resolved: "bg-green-50 text-green-700 border-green-200",
  dismissed: "bg-gray-50 text-gray-500 border-gray-200",
  default: "bg-gray-100 text-gray-700 border-gray-200",
};

export function Badge({
  variant = "default",
  children,
}: {
  variant?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium",
        styles[variant] ?? styles.default,
      )}
    >
      {children}
    </span>
  );
}

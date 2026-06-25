import Link from "next/link";

const links: Array<[string, string]> = [
  ["/", "Dashboard"],
  ["/settlements", "Settlements"],
  ["/inventory", "Inventory"],
  ["/skus", "SKUs"],
  ["/pos", "POs"],
  ["/findings", "Findings"],
  ["/landed-costs", "Landed Costs"],
  ["/uploads", "Uploads"],
  ["/settings", "Settings"],
];

export function Nav() {
  return (
    <nav className="border-b border-border bg-background">
      <div className="mx-auto max-w-7xl px-4 flex items-center gap-1 h-12 overflow-x-auto">
        <span className="font-semibold text-sm mr-3 whitespace-nowrap">63tp</span>
        {links.map(([href, label]) => (
          <Link
            key={href}
            href={href}
            className="px-2 py-1 rounded-md text-sm text-muted-foreground hover:text-foreground hover:bg-muted whitespace-nowrap"
          >
            {label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

export function DbError({ error }: { error: string }) {
  return (
    <div className="rounded-lg border border-yellow-200 bg-yellow-50 p-4 text-sm text-yellow-900">
      <p className="font-medium">Couldn’t load data.</p>
      <p className="mt-1">
        This usually means the database isn’t configured yet. Set{" "}
        <code className="rounded bg-yellow-100 px-1">DATABASE_URL</code> in{" "}
        <code className="rounded bg-yellow-100 px-1">.env.local</code> and run{" "}
        <code className="rounded bg-yellow-100 px-1">pnpm db:migrate</code>.
      </p>
      <p className="mt-2 text-xs text-yellow-700">{error}</p>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}

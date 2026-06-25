export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; next?: string }>;
}) {
  const params = await searchParams;
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted">
      <form
        action="/api/login"
        method="post"
        className="w-full max-w-sm rounded-lg border border-border bg-background p-6 shadow-sm"
      >
        <h1 className="text-lg font-semibold mb-1">63tp Dashboard</h1>
        <p className="text-sm text-muted-foreground mb-4">
          Enter the app password to continue.
        </p>
        <input type="hidden" name="next" value={params.next ?? "/"} />
        <input
          type="password"
          name="password"
          placeholder="Password"
          autoFocus
          className="w-full rounded-md border border-border px-3 py-2 text-sm mb-3"
        />
        {params.error ? (
          <p className="text-sm text-red-600 mb-3">Incorrect password.</p>
        ) : null}
        <button
          type="submit"
          className="w-full rounded-md bg-foreground text-background py-2 text-sm font-medium"
        >
          Sign in
        </button>
      </form>
    </div>
  );
}

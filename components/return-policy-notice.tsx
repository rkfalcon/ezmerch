import { RETURN_POLICY } from "@/lib/return-policy";

export function ReturnPolicyNotice() {
  return (
    <section aria-label="Returns and refunds" className="rounded-md border bg-muted/50 p-4 text-sm">
      <h2 className="mb-1 font-semibold">Returns and refunds</h2>
      <p>{RETURN_POLICY}</p>
    </section>
  );
}

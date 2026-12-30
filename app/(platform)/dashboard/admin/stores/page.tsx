import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default async function AdminStoresPage({searchParams}:{searchParams:Promise<{page?:string}>}) {
  await requireAdmin();
  const query=await searchParams;
  const requested=Number(query.page);
  const page=Number.isFinite(requested)?Math.max(1,Math.floor(requested)):1;
  const offset=(page-1)*50;
  const supabase = await createClient();

  const { data: stores, count, error } = await supabase
    .from("stores")
    .select("*",{count:"exact"})
    .order("created_at", { ascending: false }).order("id",{ascending:false}).range(offset,offset+49);
  if(error)throw new Error("Could not load stores");

  // owner_email is stored directly on the stores table

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Stores</h1>
          <p className="text-muted-foreground">Manage all storefronts</p>
        </div>
        <Link href="/dashboard/admin/stores/new">
          <Button>Create Store</Button>
        </Link>
      </div>

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Slug</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Claimed By</TableHead>
              <TableHead>Claimed At</TableHead>
              <TableHead>Shipping</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {stores && stores.length > 0 ? (
              stores.map((store) => {
                return (
                  <TableRow key={store.id}>
                    <TableCell className="font-medium">{store.name}</TableCell>
                    <TableCell className="font-mono text-sm">
                      /{store.slug}
                    </TableCell>
                    <TableCell>
                      {store.claimed ? (
                        <Badge variant="default">Claimed</Badge>
                      ) : (
                        <Badge variant="secondary">Unclaimed</Badge>
                      )}
                      {store.stripe_account_id && (
                        <Badge variant="outline" className="ml-1">
                          Stripe
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {store.owner_email ? (
                        <span className="text-sm">{store.owner_email}</span>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {store.claimed_at ? (
                        <span className="text-sm">
                          {new Date(store.claimed_at).toLocaleDateString()}{" "}
                          <span className="text-muted-foreground">
                            {new Date(store.claimed_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </span>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="capitalize">
                      {store.shipping_policy?.replace("_", " ")}
                    </TableCell>
                    <TableCell>
                      {new Date(store.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/dashboard/admin/stores/${store.id}`}>
                        <Button variant="ghost" size="sm">
                          Edit
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                );
              })
            ) : (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  No stores yet. Create your first store to get started.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <nav className="flex gap-4 mt-5" aria-label="Stores pages">{page>1&&<Link className="underline" href={`?page=${page-1}`}>Previous</Link>}<span>Page {page} · {count??0} stores</span>{offset+50<(count??0)&&<Link className="underline" href={`?page=${page+1}`}>Next</Link>}</nav>
    </div>
  );
}

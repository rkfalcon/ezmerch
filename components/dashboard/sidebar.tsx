"use client";

import { VeryMerchBrand } from "@/components/verymerch-brand";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { logout } from "@/app/actions/auth";

interface UserWithRole {
  email?: string;
  isAdmin: boolean;
  isStoreOwner: boolean;
}

const adminLinks = [
  { href: "/dashboard/admin", label: "Overview" },
  { href: "/dashboard/admin/quality", label: "Artwork quality" },
  { href: "/dashboard/admin/emails", label: "Emails" },
  { href: "/dashboard/admin/earnings", label: "Owner earnings" },
  { href: "/dashboard/admin/templates", label: "Product templates" },
  { href: "/dashboard/notifications", label: "Notifications" },
  { href: "/dashboard/admin/stores", label: "Stores" },
  { href: "/dashboard/admin/orders", label: "Orders" },
];

const storeOwnerLinks = [
  { href: "/dashboard/store/share", label: "Share your store" },
  { href: "/dashboard/store/earnings", label: "Earnings" },
  { href: "/dashboard/onboarding", label: "Store setup" },
  { href: "/dashboard/notifications", label: "Notifications" },
  { href: "/dashboard/store", label: "Overview" },
  { href: "/dashboard/store/products", label: "Products" },
  { href: "/dashboard/store/orders", label: "Orders" },
  { href: "/dashboard/store/settings", label: "Settings" },
  { href: "/dashboard/store/connect", label: "Stripe Connect" },
];

export function DashboardSidebar({ user }: { user: UserWithRole }) {
  const pathname = usePathname();

  return (
    <Sidebar>
      <SidebarHeader className="border-b px-4 py-3">
        <Link href="/dashboard" className="text-lg font-bold">
          <VeryMerchBrand />
        </Link>
        <p className="text-xs text-muted-foreground truncate">{user.email}</p>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup><SidebarMenu><SidebarMenuItem><SidebarMenuButton render={<Link href="/dashboard/my-orders" />}>My orders</SidebarMenuButton></SidebarMenuItem><SidebarMenuItem><SidebarMenuButton render={<Link href="/dashboard/notifications" />}>Order alerts</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup>
        {!user.isAdmin && !user.isStoreOwner && (
          <SidebarGroup>
            <Link href="/dashboard/onboarding" className="p-2 text-sm">
              Set up your store
            </Link>
          </SidebarGroup>
        )}
        {user.isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {adminLinks.map((link) => (
                  <SidebarMenuItem key={link.href}>
                    <SidebarMenuButton
                      isActive={pathname === link.href}
                      render={<Link href={link.href} />}
                    >
                      {link.label}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
        {user.isStoreOwner && (
          <SidebarGroup>
            <SidebarGroupLabel>My Store</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {storeOwnerLinks.map((link) => (
                  <SidebarMenuItem key={link.href}>
                    <SidebarMenuButton
                      isActive={pathname === link.href}
                      render={<Link href={link.href} />}
                    >
                      {link.label}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t p-4">
        <form action={logout}>
          <Button variant="outline" size="sm" className="w-full" type="submit">
            Sign out
          </Button>
        </form>
      </SidebarFooter>
    </Sidebar>
  );
}

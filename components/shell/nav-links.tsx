"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import {
  IconBike,
  IconClipboard,
  IconHome,
  IconPackage,
  IconShield,
  IconStore,
  IconUpload,
} from "@/components/ui/icons";

export type NavIcon = "home" | "upload" | "orders" | "store" | "rider" | "ops" | "package";

const ICONS: Record<NavIcon, (props: { className?: string }) => React.ReactElement> = {
  home: IconHome,
  upload: IconUpload,
  orders: IconClipboard,
  store: IconStore,
  rider: IconBike,
  ops: IconShield,
  package: IconPackage,
};

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  hint?: string;
}

export function NavLinks({
  items,
  orientation = "vertical",
}: {
  items: NavItem[];
  orientation?: "vertical" | "horizontal";
}) {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Workspace"
      className={cn(
        orientation === "vertical"
          ? "flex flex-col gap-1"
          : "flex items-center gap-1 overflow-x-auto pb-1",
      )}
    >
      {items.map((item) => {
        const Icon = ICONS[item.icon];
        const active =
          pathname === item.href ||
          (item.href !== "/" && pathname.startsWith(`${item.href}/`)) ||
          (item.href === "/pharmacy" && pathname.startsWith("/pharmacy/"));

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-2.5 rounded-lg text-sm font-medium transition-colors",
              orientation === "vertical" ? "px-3 py-2" : "px-3 py-1.5 whitespace-nowrap",
              active
                ? "bg-brand-50 text-brand-800"
                : "text-ink-muted hover:bg-surface-muted hover:text-ink",
            )}
          >
            <Icon
              className={cn(
                "size-[18px] shrink-0",
                active ? "text-brand-700" : "text-ink-soft group-hover:text-ink-muted",
              )}
            />
            <span>{item.label}</span>
            {item.hint && (
              <span className="ml-auto rounded-full bg-surface-sunken px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">
                {item.hint}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

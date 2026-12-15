import { BookOpen, FileText, Layers, Repeat, Settings, TrendingUp, Trophy, Users, type LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Shown only to the admin account. */
  adminOnly?: boolean;
}

export const NAV: NavItem[] = [
  { label: "Market", href: "/dashboard", icon: TrendingUp },
  { label: "Cards", href: "/cards", icon: BookOpen },
  { label: "Decks", href: "/decks", icon: Layers },
  { label: "Trade", href: "/trade", icon: Repeat },
  { label: "Tournaments", href: "/tournaments", icon: Trophy },
  { label: "Errata & bans", href: "/rulings", icon: FileText },
  { label: "Users", href: "/admin/users", icon: Users, adminOnly: true },
  { label: "Settings", href: "/settings", icon: Settings },
];

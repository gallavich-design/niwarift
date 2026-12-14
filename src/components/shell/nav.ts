import { BookOpen, FileText, Layers, Repeat, Settings, type LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const NAV: NavItem[] = [
  { label: "Cards", href: "/cards", icon: BookOpen },
  { label: "Decks", href: "/decks", icon: Layers },
  { label: "Trade", href: "/trade", icon: Repeat },
  { label: "Errata & bans", href: "/rulings", icon: FileText },
  { label: "Settings", href: "/settings", icon: Settings },
];

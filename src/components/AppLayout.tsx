import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth, AppRole } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import {
  LayoutDashboard,
  ShoppingBag,
  UtensilsCrossed,
  Package,
  Wallet,
  BarChart3,
  Users,
  LogOut,
  ClipboardList,
  Armchair,
  ChefHat,
  UserCog,
  Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: AppRole[];
}

const navItems: NavItem[] = [
  { to: "/", label: "Tableau de bord", icon: LayoutDashboard, roles: ["admin", "serveur", "caissier"] },
  { to: "/orders", label: "Commandes", icon: ClipboardList, roles: ["admin", "serveur"] },
  { to: "/sale", label: "Nouvelle vente", icon: ShoppingBag, roles: ["admin", "serveur"] },
  { to: "/products", label: "Produits", icon: UtensilsCrossed, roles: ["admin"] },
  { to: "/tables", label: "Tables", icon: Armchair, roles: ["admin"] },
  { to: "/recipes", label: "Recettes", icon: ChefHat, roles: ["admin"] },
  { to: "/stock", label: "Stock", icon: Package, roles: ["admin"] },
  { to: "/cash", label: "Caisse", icon: Wallet, roles: ["admin", "caissier"] },
  { to: "/reports", label: "Rapports", icon: BarChart3, roles: ["admin", "caissier"] },
  { to: "/analytics", label: "Analytique", icon: Activity, roles: ["admin"] },
  { to: "/hr", label: "RH & Opérations", icon: UserCog, roles: ["admin", "serveur", "caissier"] },
  { to: "/users", label: "Utilisateurs", icon: Users, roles: ["admin"] },
];

export default function AppLayout() {
  const { user, roles, signOut } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await signOut();
    navigate("/auth", { replace: true });
  };

  const visibleItems = navItems.filter((item) => item.roles.some((r) => roles.includes(r)));

  return (
    <div className="min-h-screen flex w-full bg-background">
      <aside className="w-64 bg-sidebar text-sidebar-foreground flex flex-col shadow-elegant">
        <div className="p-6 border-b border-sidebar-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-gold flex items-center justify-center shadow-gold">
              <UtensilsCrossed className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="font-display text-2xl leading-none">H-Restaurant</h1>
              <p className="text-xs text-sidebar-foreground/60 tracking-wider uppercase mt-1">
                Excellence
              </p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {visibleItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-smooth",
                  isActive
                    ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-card font-medium"
                    : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                )
              }
            >
              <item.icon className="w-4 h-4" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="p-4 border-t border-sidebar-border space-y-3">
          <div className="text-xs">
            <div className="text-sidebar-foreground/90 truncate font-medium">{user?.email}</div>
            <div className="flex flex-wrap gap-1 mt-1.5">
              {roles.map((r) => (
                <span
                  key={r}
                  className="px-2 py-0.5 rounded-full bg-sidebar-primary/20 text-sidebar-primary text-[10px] uppercase tracking-wider"
                >
                  {r}
                </span>
              ))}
            </div>
          </div>
          <Button
            onClick={handleLogout}
            variant="ghost"
            size="sm"
            className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Déconnexion
          </Button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <Outlet />
      </main>
    </div>
  );
}

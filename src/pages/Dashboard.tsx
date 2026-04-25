import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { ShoppingBag, Wallet, Package, AlertTriangle, TrendingUp } from "lucide-react";

interface Stats {
  ordersToday: number;
  revenueToday: number;
  expensesToday: number;
  lowStock: number;
  openSession: boolean;
}

export default function Dashboard() {
  const { user, roles } = useAuth();
  const [stats, setStats] = useState<Stats>({
    ordersToday: 0,
    revenueToday: 0,
    expensesToday: 0,
    lowStock: 0,
    openSession: false,
  });
  const [profileName, setProfileName] = useState<string>("");

  useEffect(() => {
    const load = async () => {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const iso = today.toISOString();

      const [ordersRes, paymentsRes, expensesRes, ingRes, eqRes, sessionRes, profileRes] = await Promise.all([
        supabase.from("orders").select("id", { count: "exact", head: true }).gte("created_at", iso),
        supabase.from("payments").select("amount").gte("created_at", iso),
        supabase.from("expenses").select("amount").gte("created_at", iso),
        supabase.from("ingredients").select("id, quantity, alert_threshold"),
        supabase.from("equipment").select("id, quantity, alert_threshold"),
        supabase.from("cash_sessions").select("id").eq("status", "ouverte").limit(1),
        user ? supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null } as any),
      ]);

      const revenue = (paymentsRes.data ?? []).reduce((s, p) => s + Number(p.amount), 0);
      const expenses = (expensesRes.data ?? []).reduce((s, e) => s + Number(e.amount), 0);
      const lowIng = (ingRes.data ?? []).filter((i) => Number(i.quantity) <= Number(i.alert_threshold)).length;
      const lowEq = (eqRes.data ?? []).filter((e) => e.quantity <= e.alert_threshold).length;

      setStats({
        ordersToday: ordersRes.count ?? 0,
        revenueToday: revenue,
        expensesToday: expenses,
        lowStock: lowIng + lowEq,
        openSession: (sessionRes.data?.length ?? 0) > 0,
      });
      setProfileName(profileRes.data?.full_name ?? "");
    };
    load();
  }, [user]);

  const balance = stats.revenueToday - stats.expensesToday;

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Tableau de bord</p>
          <h1 className="font-display text-5xl mb-2">
            Bonsoir, {profileName || "bienvenue"}
          </h1>
          <p className="text-primary-foreground/70">
            Aperçu de l'activité du jour — {new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
          </p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-8">
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          <StatCard icon={ShoppingBag} label="Commandes du jour" value={stats.ordersToday.toString()} accent />
          <StatCard icon={TrendingUp} label="Recettes" value={`${stats.revenueToday.toLocaleString("fr-FR")} F`} />
          <StatCard icon={Wallet} label="Dépenses" value={`${stats.expensesToday.toLocaleString("fr-FR")} F`} />
          <StatCard
            icon={TrendingUp}
            label="Bilan du jour"
            value={`${balance.toLocaleString("fr-FR")} F`}
            highlight={balance >= 0 ? "positive" : "negative"}
          />
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          <Card className="p-6 shadow-card">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent-soft flex items-center justify-center">
                <Wallet className="w-6 h-6 text-accent" />
              </div>
              <div className="flex-1">
                <h3 className="font-display text-2xl mb-1">État de la caisse</h3>
                <p className="text-muted-foreground text-sm mb-3">
                  {stats.openSession
                    ? "Une session de caisse est actuellement ouverte."
                    : "Aucune session ouverte. Le caissier doit ouvrir la caisse."}
                </p>
                <span
                  className={`inline-block px-3 py-1 rounded-full text-xs font-medium ${
                    stats.openSession ? "bg-success/15 text-success" : "bg-warning/15 text-warning"
                  }`}
                >
                  {stats.openSession ? "OUVERTE" : "FERMÉE"}
                </span>
              </div>
            </div>
          </Card>

          <Card className="p-6 shadow-card">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-lg bg-accent-soft flex items-center justify-center">
                <Package className="w-6 h-6 text-accent" />
              </div>
              <div className="flex-1">
                <h3 className="font-display text-2xl mb-1">Alertes stock</h3>
                <p className="text-muted-foreground text-sm mb-3">
                  {stats.lowStock === 0
                    ? "Tous les niveaux de stock sont satisfaisants."
                    : `${stats.lowStock} article(s) sous le seuil d'alerte.`}
                </p>
                {stats.lowStock > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-destructive/15 text-destructive">
                    <AlertTriangle className="w-3 h-3" />
                    Réapprovisionnement requis
                  </span>
                )}
              </div>
            </div>
          </Card>
        </div>

        <Card className="p-6 shadow-card bg-gradient-emerald text-primary-foreground">
          <h3 className="font-display text-2xl mb-2">Vos rôles actifs</h3>
          <p className="text-primary-foreground/80 text-sm mb-4">
            Le menu latéral s'adapte automatiquement à vos permissions.
          </p>
          <div className="flex flex-wrap gap-2">
            {roles.length === 0 && (
              <span className="text-primary-foreground/70 text-sm italic">
                Aucun rôle attribué — contactez un administrateur.
              </span>
            )}
            {roles.map((r) => (
              <span
                key={r}
                className="px-4 py-1.5 rounded-full bg-accent text-accent-foreground text-sm font-medium uppercase tracking-wider"
              >
                {r}
              </span>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

const StatCard = ({
  icon: Icon,
  label,
  value,
  accent,
  highlight,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  accent?: boolean;
  highlight?: "positive" | "negative";
}) => (
  <Card className={`p-5 shadow-card transition-smooth hover:shadow-elegant ${accent ? "bg-gradient-emerald text-primary-foreground" : ""}`}>
    <div className="flex items-center justify-between mb-3">
      <span className={`text-xs uppercase tracking-wider ${accent ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
        {label}
      </span>
      <Icon className={`w-4 h-4 ${accent ? "text-accent" : "text-primary"}`} />
    </div>
    <div
      className={`font-display text-3xl ${
        highlight === "positive" ? "text-success" : highlight === "negative" ? "text-destructive" : ""
      }`}
    >
      {value}
    </div>
  </Card>
);

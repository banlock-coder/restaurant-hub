import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import {
  Activity,
  TrendingUp,
  TrendingDown,
  Wallet,
  Receipt,
  Users,
  Clock,
  Trophy,
  PieChart as PieIcon,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
  AreaChart,
  Area,
} from "recharts";

type Payment = { id: string; amount: number; method: string; created_at: string; order_id: string; received_by: string | null };
type Expense = { id: string; amount: number; created_at: string };
type OrderItem = {
  id: string;
  quantity: number;
  unit_price: number;
  product_id: string;
  order_id: string;
  created_at: string;
  products: { name: string; category_id: string | null } | null;
};
type Order = { id: string; total: number; created_at: string; server_id: string | null; status: string };

const fmt = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", maximumFractionDigits: 0 }).format(n);

const fmtShort = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;

const todayISO = () => new Date().toISOString().slice(0, 10);
const daysAgoISO = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
};

const COLORS = ["hsl(var(--primary))", "hsl(var(--accent))", "hsl(var(--success))", "hsl(var(--warning))", "hsl(var(--destructive))", "hsl(var(--muted-foreground))"];

export default function Analytics() {
  const [from, setFrom] = useState(daysAgoISO(29));
  const [to, setTo] = useState(todayISO());
  const [loading, setLoading] = useState(false);

  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [serverNames, setServerNames] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    const fromTs = new Date(from + "T00:00:00").toISOString();
    const toTs = new Date(to + "T23:59:59").toISOString();

    const [p, e, o, oi, profiles] = await Promise.all([
      supabase.from("payments").select("id, amount, method, created_at, order_id, received_by").gte("created_at", fromTs).lte("created_at", toTs),
      supabase.from("expenses").select("id, amount, created_at").gte("created_at", fromTs).lte("created_at", toTs),
      supabase.from("orders").select("id, total, created_at, server_id, status").gte("created_at", fromTs).lte("created_at", toTs),
      supabase.from("order_items").select("id, quantity, unit_price, product_id, order_id, created_at, products(name, category_id)").gte("created_at", fromTs).lte("created_at", toTs),
      supabase.from("profiles").select("id, full_name"),
    ]);

    if (p.error || e.error || o.error || oi.error) {
      toast({ title: "Erreur", description: "Chargement impossible", variant: "destructive" });
    } else {
      setPayments((p.data ?? []) as Payment[]);
      setExpenses((e.data ?? []) as Expense[]);
      setOrders((o.data ?? []) as Order[]);
      setItems((oi.data ?? []) as unknown as OrderItem[]);
      const map: Record<string, string> = {};
      (profiles.data ?? []).forEach((pr: any) => (map[pr.id] = pr.full_name ?? "—"));
      setServerNames(map);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const kpis = useMemo(() => {
    const recettes = payments.reduce((s, p) => s + Number(p.amount), 0);
    const depenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const nb = orders.length;
    const panier = nb > 0 ? recettes / nb : 0;
    const couverts = items.reduce((s, i) => s + Number(i.quantity), 0);
    return { recettes, depenses, solde: recettes - depenses, nb, panier, couverts };
  }, [payments, expenses, orders, items]);

  const dailySeries = useMemo(() => {
    const map: Record<string, { date: string; recettes: number; depenses: number; commandes: number }> = {};
    const start = new Date(from);
    const end = new Date(to);
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const key = d.toISOString().slice(0, 10);
      map[key] = { date: key, recettes: 0, depenses: 0, commandes: 0 };
    }
    payments.forEach((p) => {
      const k = p.created_at.slice(0, 10);
      if (map[k]) map[k].recettes += Number(p.amount);
    });
    expenses.forEach((e) => {
      const k = e.created_at.slice(0, 10);
      if (map[k]) map[k].depenses += Number(e.amount);
    });
    orders.forEach((o) => {
      const k = o.created_at.slice(0, 10);
      if (map[k]) map[k].commandes += 1;
    });
    return Object.values(map).map((d) => ({
      ...d,
      label: new Date(d.date).toLocaleDateString("fr-FR", { day: "2-digit", month: "short" }),
      solde: d.recettes - d.depenses,
    }));
  }, [payments, expenses, orders, from, to]);

  const methodData = useMemo(() => {
    const m: Record<string, number> = {};
    payments.forEach((p) => (m[p.method] = (m[p.method] ?? 0) + Number(p.amount)));
    return Object.entries(m).map(([name, value]) => ({ name, value }));
  }, [payments]);

  const topProducts = useMemo(() => {
    const map: Record<string, { name: string; qty: number; revenue: number }> = {};
    items.forEach((i) => {
      const name = i.products?.name ?? "—";
      const k = i.product_id;
      if (!map[k]) map[k] = { name, qty: 0, revenue: 0 };
      map[k].qty += Number(i.quantity);
      map[k].revenue += Number(i.quantity) * Number(i.unit_price);
    });
    return Object.values(map).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  }, [items]);

  const hourlyData = useMemo(() => {
    const arr = Array.from({ length: 24 }, (_, h) => ({ hour: `${h}h`, commandes: 0, recettes: 0 }));
    orders.forEach((o) => {
      const h = new Date(o.created_at).getHours();
      arr[h].commandes += 1;
    });
    payments.forEach((p) => {
      const h = new Date(p.created_at).getHours();
      arr[h].recettes += Number(p.amount);
    });
    return arr;
  }, [orders, payments]);

  const weekdayData = useMemo(() => {
    const labels = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
    const arr = labels.map((l) => ({ jour: l, recettes: 0 }));
    payments.forEach((p) => {
      const d = new Date(p.created_at).getDay();
      arr[d].recettes += Number(p.amount);
    });
    return arr;
  }, [payments]);

  const topServers = useMemo(() => {
    const map: Record<string, { name: string; nb: number; total: number }> = {};
    orders.forEach((o) => {
      const id = o.server_id ?? "unknown";
      const name = serverNames[id] ?? "—";
      if (!map[id]) map[id] = { name, nb: 0, total: 0 };
      map[id].nb += 1;
      map[id].total += Number(o.total);
    });
    return Object.values(map).sort((a, b) => b.total - a.total).slice(0, 5);
  }, [orders, serverNames]);

  const setQuickRange = (n: number) => {
    setFrom(daysAgoISO(n - 1));
    setTo(todayISO());
  };

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Intelligence d'affaires</p>
          <h1 className="font-display text-5xl flex items-center gap-3">
            <Activity className="w-10 h-10 text-accent" />
            Analytique avancée
          </h1>
          <p className="text-primary-foreground/70 mt-2">
            Tendances, performances et indicateurs détaillés sur la période sélectionnée.
          </p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-6">
        <Card className="shadow-card">
          <CardContent className="p-5 flex flex-wrap items-end gap-4">
            <div className="space-y-1.5">
              <Label>Du</Label>
              <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Au</Label>
              <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </div>
            <Button onClick={load} disabled={loading}>
              {loading ? "Chargement..." : "Appliquer"}
            </Button>
            <div className="flex gap-2 ml-auto flex-wrap">
              <Button variant="outline" size="sm" onClick={() => setQuickRange(1)}>Aujourd'hui</Button>
              <Button variant="outline" size="sm" onClick={() => setQuickRange(7)}>7 jours</Button>
              <Button variant="outline" size="sm" onClick={() => setQuickRange(30)}>30 jours</Button>
              <Button variant="outline" size="sm" onClick={() => setQuickRange(90)}>90 jours</Button>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-3 lg:grid-cols-6">
          <KpiCard icon={TrendingUp} label="Recettes" value={fmt(kpis.recettes)} tone="primary" />
          <KpiCard icon={TrendingDown} label="Dépenses" value={fmt(kpis.depenses)} tone="destructive" />
          <KpiCard icon={Wallet} label="Solde net" value={fmt(kpis.solde)} tone={kpis.solde >= 0 ? "success" : "destructive"} />
          <KpiCard icon={Receipt} label="Commandes" value={String(kpis.nb)} />
          <KpiCard icon={Trophy} label="Panier moyen" value={fmt(kpis.panier)} />
          <KpiCard icon={Users} label="Articles vendus" value={String(kpis.couverts)} />
        </div>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-lg">Évolution recettes vs dépenses</CardTitle>
          </CardHeader>
          <CardContent className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries}>
                <defs>
                  <linearGradient id="grRecettes" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="grDepenses" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--destructive))" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="hsl(var(--destructive))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={fmtShort} />
                <Tooltip
                  contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                  formatter={(v: number) => fmt(Number(v))}
                />
                <Legend />
                <Area type="monotone" dataKey="recettes" name="Recettes" stroke="hsl(var(--primary))" fill="url(#grRecettes)" strokeWidth={2} />
                <Area type="monotone" dataKey="depenses" name="Dépenses" stroke="hsl(var(--destructive))" fill="url(#grDepenses)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2"><Receipt className="w-5 h-5 text-primary" /> Commandes par jour</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={dailySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  <Line type="monotone" dataKey="commandes" stroke="hsl(var(--accent))" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2"><PieIcon className="w-5 h-5 text-primary" /> Répartition par mode de paiement</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              {methodData.length === 0 ? (
                <div className="h-full flex items-center justify-center text-muted-foreground">Aucune donnée</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={methodData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} label={(e: any) => e.name}>
                      {methodData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                      formatter={(v: number) => fmt(Number(v))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2"><Clock className="w-5 h-5 text-primary" /> Heures de pointe</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={hourlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="hour" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }} />
                  <Bar dataKey="commandes" fill="hsl(var(--accent))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2"><Activity className="w-5 h-5 text-primary" /> Recettes par jour de semaine</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={weekdayData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="jour" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={fmtShort} />
                  <Tooltip
                    contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8 }}
                    formatter={(v: number) => fmt(Number(v))}
                  />
                  <Bar dataKey="recettes" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2"><Trophy className="w-5 h-5 text-accent" /> Top produits</CardTitle>
            </CardHeader>
            <CardContent>
              {topProducts.length === 0 ? (
                <p className="text-muted-foreground text-sm py-6 text-center">Aucune vente sur la période</p>
              ) : (
                <div className="space-y-3">
                  {topProducts.map((p, i) => {
                    const max = topProducts[0].revenue || 1;
                    const pct = (p.revenue / max) * 100;
                    return (
                      <div key={p.name} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            <Badge variant="outline" className="shrink-0">#{i + 1}</Badge>
                            <span className="truncate font-medium">{p.name}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-muted-foreground text-xs">×{p.qty}</span>
                            <span className="font-display text-primary">{fmt(p.revenue)}</span>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-gradient-gold" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2"><Users className="w-5 h-5 text-accent" /> Top serveurs</CardTitle>
            </CardHeader>
            <CardContent>
              {topServers.length === 0 ? (
                <p className="text-muted-foreground text-sm py-6 text-center">Aucune donnée</p>
              ) : (
                <div className="space-y-3">
                  {topServers.map((s, i) => {
                    const max = topServers[0].total || 1;
                    const pct = (s.total / max) * 100;
                    return (
                      <div key={s.name + i} className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2 min-w-0">
                            <Badge variant="outline" className="shrink-0">#{i + 1}</Badge>
                            <span className="truncate font-medium">{s.name}</span>
                          </div>
                          <div className="flex items-center gap-3 shrink-0">
                            <span className="text-muted-foreground text-xs">{s.nb} cmd</span>
                            <span className="font-display text-primary">{fmt(s.total)}</span>
                          </div>
                        </div>
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div className="h-full bg-gradient-emerald" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

const KpiCard = ({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  tone?: "primary" | "destructive" | "success";
}) => {
  const color =
    tone === "destructive" ? "text-destructive" : tone === "success" ? "text-success" : tone === "primary" ? "text-primary" : "";
  return (
    <Card className="p-4 shadow-card hover:shadow-elegant transition-smooth">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</span>
        <Icon className="w-4 h-4 text-muted-foreground" />
      </div>
      <div className={`font-display text-2xl ${color}`}>{value}</div>
    </Card>
  );
};

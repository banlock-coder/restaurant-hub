import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { BarChart3, Download, TrendingUp, TrendingDown, Wallet, Receipt, Search } from "lucide-react";
import * as XLSX from "xlsx";

type Payment = { id: string; amount: number; method: string; created_at: string; order_id: string };
type Expense = { id: string; label: string; amount: number; created_at: string };
type OrderRow = {
  id: string;
  total: number;
  status: string;
  created_at: string;
  notes: string | null;
  restaurant_tables: { number: number } | null;
};

const fmt = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "XOF", maximumFractionDigits: 0 }).format(n);

const todayISO = () => new Date().toISOString().slice(0, 10);
const monthStartISO = () => {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
};

export default function Reports() {
  const [from, setFrom] = useState(todayISO());
  const [to, setTo] = useState(todayISO());
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");

  const load = async () => {
    setLoading(true);
    const fromTs = new Date(from + "T00:00:00").toISOString();
    const toTs = new Date(to + "T23:59:59").toISOString();

    const [p, e, o] = await Promise.all([
      supabase.from("payments").select("id, amount, method, created_at, order_id").gte("created_at", fromTs).lte("created_at", toTs).order("created_at", { ascending: false }),
      supabase.from("expenses").select("id, label, amount, created_at").gte("created_at", fromTs).lte("created_at", toTs).order("created_at", { ascending: false }),
      supabase.from("orders").select("id, total, status, created_at, notes, restaurant_tables(number)").gte("created_at", fromTs).lte("created_at", toTs).order("created_at", { ascending: false }),
    ]);

    if (p.error || e.error || o.error) {
      toast({ title: "Erreur", description: "Chargement impossible", variant: "destructive" });
    } else {
      setPayments((p.data ?? []) as Payment[]);
      setExpenses((e.data ?? []) as Expense[]);
      setOrders((o.data ?? []) as unknown as OrderRow[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totals = useMemo(() => {
    const recettes = payments.reduce((s, p) => s + Number(p.amount), 0);
    const depenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
    const byMethod = payments.reduce<Record<string, number>>((acc, p) => {
      acc[p.method] = (acc[p.method] ?? 0) + Number(p.amount);
      return acc;
    }, {});
    return { recettes, depenses, solde: recettes - depenses, byMethod, count: orders.length };
  }, [payments, expenses, orders]);

  const q = search.trim().toLowerCase();
  const filteredOrders = q
    ? orders.filter((o) =>
        String(o.restaurant_tables?.number ?? "").includes(q) ||
        o.status.toLowerCase().includes(q) ||
        String(o.total).includes(q) ||
        (o.notes ?? "").toLowerCase().includes(q) ||
        o.id.slice(0, 8).toLowerCase().includes(q),
      )
    : orders;
  const filteredPayments = q
    ? payments.filter((p) => p.method.toLowerCase().includes(q) || String(p.amount).includes(q))
    : payments;
  const filteredExpenses = q
    ? expenses.filter((e) => e.label.toLowerCase().includes(q) || String(e.amount).includes(q))
    : expenses;

  const setQuickRange = (mode: "today" | "month" | "7d") => {
    if (mode === "today") {
      setFrom(todayISO());
      setTo(todayISO());
    } else if (mode === "month") {
      setFrom(monthStartISO());
      setTo(todayISO());
    } else {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      setFrom(d.toISOString().slice(0, 10));
      setTo(todayISO());
    }
  };

  const exportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summary = [
      ["H-Restaurant — Rapport"],
      [`Période`, `${from} → ${to}`],
      [],
      ["Recettes (XOF)", totals.recettes],
      ["Dépenses (XOF)", totals.depenses],
      ["Solde (XOF)", totals.solde],
      ["Nb commandes", totals.count],
      [],
      ["Recettes par mode de paiement"],
      ...Object.entries(totals.byMethod).map(([k, v]) => [k, v]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), "Résumé");

    const paySheet = [
      ["Date", "Mode", "Montant", "Commande"],
      ...payments.map((p) => [new Date(p.created_at).toLocaleString("fr-FR"), p.method, Number(p.amount), p.order_id]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(paySheet), "Paiements");

    const expSheet = [
      ["Date", "Libellé", "Montant"],
      ...expenses.map((e) => [new Date(e.created_at).toLocaleString("fr-FR"), e.label, Number(e.amount)]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(expSheet), "Dépenses");

    const ordSheet = [
      ["Date", "Table", "Statut", "Total", "Notes"],
      ...orders.map((o) => [
        new Date(o.created_at).toLocaleString("fr-FR"),
        o.restaurant_tables?.number ?? "—",
        o.status,
        Number(o.total),
        o.notes ?? "",
      ]),
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ordSheet), "Commandes");

    XLSX.writeFile(wb, `H-Restaurant_Rapport_${from}_${to}.xlsx`);
    toast({ title: "Export terminé", description: "Le fichier Excel a été téléchargé." });
  };

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">H-Restaurant</p>
            <h1 className="font-display text-5xl flex items-center gap-3">
              <BarChart3 className="w-10 h-10 text-accent" />
              Rapports
            </h1>
          </div>
          <Button onClick={exportExcel} variant="gold" size="lg">
            <Download className="w-4 h-4" /> Exporter Excel
          </Button>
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
            <div className="flex gap-2 ml-auto">
              <Button variant="outline" size="sm" onClick={() => setQuickRange("today")}>Aujourd'hui</Button>
              <Button variant="outline" size="sm" onClick={() => setQuickRange("7d")}>7 jours</Button>
              <Button variant="outline" size="sm" onClick={() => setQuickRange("month")}>Ce mois</Button>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-4 md:grid-cols-4">
          <Card className="shadow-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground font-normal">
                <TrendingUp className="w-4 h-4 text-primary" /> Recettes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="font-display text-3xl text-primary">{fmt(totals.recettes)}</div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground font-normal">
                <TrendingDown className="w-4 h-4 text-destructive" /> Dépenses
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="font-display text-3xl text-destructive">{fmt(totals.depenses)}</div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground font-normal">
                <Wallet className="w-4 h-4 text-accent" /> Solde
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`font-display text-3xl ${totals.solde >= 0 ? "text-primary" : "text-destructive"}`}>
                {fmt(totals.solde)}
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-card">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2 text-muted-foreground font-normal">
                <Receipt className="w-4 h-4" /> Commandes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="font-display text-3xl">{totals.count}</div>
            </CardContent>
          </Card>
        </div>

        {Object.keys(totals.byMethod).length > 0 && (
          <Card className="shadow-card">
            <CardHeader>
              <CardTitle className="text-lg">Recettes par mode de paiement</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              {Object.entries(totals.byMethod).map(([k, v]) => (
                <div key={k} className="px-4 py-3 rounded-lg bg-muted/50 border">
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">{k}</div>
                  <div className="font-display text-xl text-primary">{fmt(v)}</div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher (table, mode, montant, statut, libellé)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Tabs defaultValue="orders" className="space-y-4">
          <TabsList>
            <TabsTrigger value="orders">Commandes ({filteredOrders.length})</TabsTrigger>
            <TabsTrigger value="payments">Paiements ({filteredPayments.length})</TabsTrigger>
            <TabsTrigger value="expenses">Dépenses ({filteredExpenses.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="orders">
            <Card className="shadow-card">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Table</TableHead>
                      <TableHead>Statut</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredOrders.map((o) => (
                      <TableRow key={o.id}>
                        <TableCell>{new Date(o.created_at).toLocaleString("fr-FR")}</TableCell>
                        <TableCell>{o.restaurant_tables?.number ?? "—"}</TableCell>
                        <TableCell><Badge variant="outline">{o.status}</Badge></TableCell>
                        <TableCell className="text-right font-medium">{fmt(Number(o.total))}</TableCell>
                      </TableRow>
                    ))}
                    {filteredOrders.length === 0 && (
                      <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">Aucune commande</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="payments">
            <Card className="shadow-card">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Mode</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredPayments.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{new Date(p.created_at).toLocaleString("fr-FR")}</TableCell>
                        <TableCell><Badge variant="outline">{p.method}</Badge></TableCell>
                        <TableCell className="text-right font-medium text-primary">{fmt(Number(p.amount))}</TableCell>
                      </TableRow>
                    ))}
                    {filteredPayments.length === 0 && (
                      <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-8">Aucun paiement</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="expenses">
            <Card className="shadow-card">
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Libellé</TableHead>
                      <TableHead className="text-right">Montant</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredExpenses.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell>{new Date(e.created_at).toLocaleString("fr-FR")}</TableCell>
                        <TableCell>{e.label}</TableCell>
                        <TableCell className="text-right font-medium text-destructive">{fmt(Number(e.amount))}</TableCell>
                      </TableRow>
                    ))}
                    {filteredExpenses.length === 0 && (
                      <TableRow><TableCell colSpan={3} className="text-center text-muted-foreground py-8">Aucune dépense</TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

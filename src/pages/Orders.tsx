import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { Plus, Eye, Clock, CheckCircle2, XCircle, CreditCard, Search } from "lucide-react";

type OrderStatus = "en_cours" | "validee" | "payee" | "annulee";

interface OrderRow {
  id: string;
  total: number;
  status: OrderStatus;
  created_at: string;
  notes: string | null;
  table_id: string | null;
  server_id: string | null;
}

interface OrderItem {
  id: string;
  quantity: number;
  unit_price: number;
  product_id: string;
  product_name?: string;
}

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n) + " F";
const fmtDate = (s: string) =>
  new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

const statusMeta: Record<OrderStatus, { label: string; className: string; icon: typeof Clock }> = {
  en_cours: { label: "En cours", className: "bg-accent/15 text-accent border-accent/30", icon: Clock },
  validee: { label: "Validée", className: "bg-primary/10 text-primary border-primary/30", icon: CheckCircle2 },
  payee: { label: "Payée", className: "bg-success/15 text-success border-success/30", icon: CreditCard },
  annulee: { label: "Annulée", className: "bg-destructive/10 text-destructive border-destructive/30", icon: XCircle },
};

export default function Orders() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [tables, setTables] = useState<Record<string, number>>({});
  const [servers, setServers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<OrderStatus | "all">("all");
  const [search, setSearch] = useState("");

  const [detailOpen, setDetailOpen] = useState(false);
  const [detailOrder, setDetailOrder] = useState<OrderRow | null>(null);
  const [detailItems, setDetailItems] = useState<OrderItem[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    const [o, t, p] = await Promise.all([
      supabase.from("orders").select("*").order("created_at", { ascending: false }).limit(200),
      supabase.from("restaurant_tables").select("id, number"),
      supabase.from("profiles").select("id, full_name"),
    ]);
    if (o.error) toast.error(o.error.message);
    setOrders((o.data ?? []) as OrderRow[]);
    const tMap: Record<string, number> = {};
    (t.data ?? []).forEach((r: { id: string; number: number }) => (tMap[r.id] = r.number));
    setTables(tMap);
    const sMap: Record<string, string> = {};
    (p.data ?? []).forEach((r: { id: string; full_name: string | null }) => (sMap[r.id] = r.full_name ?? ""));
    setServers(sMap);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const openDetail = async (o: OrderRow) => {
    setDetailOrder(o);
    setDetailOpen(true);
    const { data } = await supabase
      .from("order_items")
      .select("id, quantity, unit_price, product_id")
      .eq("order_id", o.id);
    const items = (data ?? []) as OrderItem[];
    if (items.length) {
      const ids = Array.from(new Set(items.map((i) => i.product_id)));
      const { data: prods } = await supabase.from("products").select("id, name").in("id", ids);
      const pMap: Record<string, string> = {};
      (prods ?? []).forEach((p: { id: string; name: string }) => (pMap[p.id] = p.name));
      items.forEach((i) => (i.product_name = pMap[i.product_id]));
    }
    setDetailItems(items);
  };

  const updateStatus = async (o: OrderRow, status: OrderStatus) => {
    const { error } = await supabase.from("orders").update({ status }).eq("id", o.id);
    if (error) return toast.error(error.message);
    if (status === "payee" || status === "annulee") {
      if (o.table_id) await supabase.from("restaurant_tables").update({ status: "libre" }).eq("id", o.table_id);
    }
    toast.success("Statut mis à jour");
    if (detailOrder?.id === o.id) setDetailOrder({ ...o, status });
    load();
  };

  const q = search.trim().toLowerCase();
  const filtered = orders.filter((o) => {
    if (filter !== "all" && o.status !== filter) return false;
    if (!q) return true;
    const tableNum = o.table_id ? String(tables[o.table_id] ?? "") : "";
    const serverName = o.server_id ? (servers[o.server_id] ?? "").toLowerCase() : "";
    const notes = (o.notes ?? "").toLowerCase();
    const total = String(o.total);
    const idShort = o.id.slice(0, 8).toLowerCase();
    return (
      tableNum.includes(q) ||
      serverName.includes(q) ||
      notes.includes(q) ||
      total.includes(q) ||
      idShort.includes(q)
    );
  });

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Service</p>
            <h1 className="font-display text-5xl mb-2">Commandes</h1>
            <p className="text-primary-foreground/70">Suivi des commandes en cours et historique.</p>
          </div>
          <Button asChild variant="gold" size="lg">
            <Link to="/sale"><Plus className="w-4 h-4" /> Nouvelle vente</Link>
          </Button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher (table, serveur, total, notes, #id)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <span className="text-sm text-muted-foreground">Filtrer:</span>
          <Select value={filter} onValueChange={(v) => setFilter(v as OrderStatus | "all")}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes</SelectItem>
              <SelectItem value="en_cours">En cours</SelectItem>
              <SelectItem value="validee">Validées</SelectItem>
              <SelectItem value="payee">Payées</SelectItem>
              <SelectItem value="annulee">Annulées</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <Card className="p-12 text-center text-muted-foreground">Chargement...</Card>
        ) : filtered.length === 0 ? (
          <Card className="p-12 text-center text-muted-foreground">Aucune commande.</Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((o) => {
              const meta = statusMeta[o.status];
              const Icon = meta.icon;
              return (
                <Card key={o.id} className="p-5 shadow-card hover:shadow-elegant transition-smooth">
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="text-xs uppercase tracking-wider text-muted-foreground">
                        {fmtDate(o.created_at)}
                      </div>
                      <div className="font-display text-2xl text-primary mt-1">
                        Table {o.table_id ? tables[o.table_id] ?? "?" : "—"}
                      </div>
                    </div>
                    <Badge variant="outline" className={meta.className}>
                      <Icon className="w-3 h-3 mr-1" />{meta.label}
                    </Badge>
                  </div>
                  <div className="text-sm text-muted-foreground mb-1">
                    Serveur: {o.server_id ? servers[o.server_id] ?? "—" : "—"}
                  </div>
                  <div className="font-display text-3xl text-accent mb-4">{fmt(o.total)}</div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => openDetail(o)}>
                      <Eye className="w-3.5 h-3.5" /> Détails
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              Commande — Table {detailOrder?.table_id ? tables[detailOrder.table_id] ?? "?" : "—"}
            </DialogTitle>
          </DialogHeader>
          {detailOrder && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge variant="outline" className={statusMeta[detailOrder.status].className}>
                  {statusMeta[detailOrder.status].label}
                </Badge>
                <span className="text-sm text-muted-foreground">{fmtDate(detailOrder.created_at)}</span>
              </div>
              <div className="border rounded-md divide-y">
                {detailItems.length === 0 ? (
                  <div className="p-3 text-sm text-muted-foreground text-center">Chargement des articles...</div>
                ) : detailItems.map((i) => (
                  <div key={i.id} className="p-3 flex items-center justify-between text-sm">
                    <div>
                      <span className="font-medium">{i.product_name ?? "Produit"}</span>
                      <span className="text-muted-foreground ml-2">× {i.quantity}</span>
                    </div>
                    <span className="font-medium">{fmt(i.quantity * i.unit_price)}</span>
                  </div>
                ))}
              </div>
              {detailOrder.notes && (
                <div className="text-sm bg-muted/40 rounded-md p-3">
                  <span className="font-medium">Notes:</span> {detailOrder.notes}
                </div>
              )}
              <div className="flex items-baseline justify-between pt-2 border-t">
                <span className="text-sm uppercase tracking-wider text-muted-foreground">Total</span>
                <span className="font-display text-3xl text-primary">{fmt(detailOrder.total)}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {detailOrder.status === "en_cours" && (
                  <>
                    <Button size="sm" variant="outline" onClick={() => updateStatus(detailOrder, "validee")}>
                      Marquer validée
                    </Button>
                    <Button size="sm" variant="outline" className="text-destructive" onClick={() => updateStatus(detailOrder, "annulee")}>
                      Annuler
                    </Button>
                  </>
                )}
                {detailOrder.status === "validee" && (
                  <Button size="sm" variant="hero" onClick={() => updateStatus(detailOrder, "payee")}>
                    <CreditCard className="w-3.5 h-3.5" /> Marquer payée
                  </Button>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailOpen(false)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

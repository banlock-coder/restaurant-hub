import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  Wallet,
  Lock,
  Unlock,
  Receipt,
  TrendingDown,
  CreditCard,
  Banknote,
  Smartphone,
  Plus,
  Search,
} from "lucide-react";

type SessionStatus = "ouverte" | "fermee";
type PaymentMethod = "especes" | "carte" | "mobile";

interface CashSession {
  id: string;
  cashier_id: string;
  opening_amount: number;
  closing_amount: number | null;
  expected_amount: number | null;
  status: SessionStatus;
  opened_at: string;
  closed_at: string | null;
  notes: string | null;
}

interface Payment {
  id: string;
  amount: number;
  method: PaymentMethod;
  order_id: string;
  created_at: string;
}

interface Expense {
  id: string;
  label: string;
  amount: number;
  created_at: string;
}

interface PendingOrder {
  id: string;
  total: number;
  table_id: string | null;
  created_at: string;
}

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n) + " F";
const fmtTime = (s: string) =>
  new Date(s).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

const methodMeta: Record<PaymentMethod, { label: string; icon: typeof Banknote }> = {
  especes: { label: "Espèces", icon: Banknote },
  carte: { label: "Carte", icon: CreditCard },
  mobile: { label: "Mobile", icon: Smartphone },
};

export default function Cash() {
  const { user } = useAuth();
  const [session, setSession] = useState<CashSession | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [pending, setPending] = useState<PendingOrder[]>([]);
  const [tables, setTables] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const [openDialog, setOpenDialog] = useState(false);
  const [openingAmount, setOpeningAmount] = useState("0");

  const [closeDialog, setCloseDialog] = useState(false);
  const [closingAmount, setClosingAmount] = useState("0");
  const [closingNotes, setClosingNotes] = useState("");

  const [payDialog, setPayDialog] = useState<PendingOrder | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("especes");

  const [expDialog, setExpDialog] = useState(false);
  const [expLabel, setExpLabel] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    const { data: ses } = await supabase
      .from("cash_sessions")
      .select("*")
      .eq("status", "ouverte")
      .order("opened_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setSession((ses as CashSession) ?? null);

    if (ses) {
      const [p, e, t] = await Promise.all([
        supabase.from("payments").select("*").eq("cash_session_id", ses.id).order("created_at", { ascending: false }),
        supabase.from("expenses").select("*").eq("cash_session_id", ses.id).order("created_at", { ascending: false }),
        supabase.from("restaurant_tables").select("id, number"),
      ]);
      setPayments((p.data ?? []) as Payment[]);
      setExpenses((e.data ?? []) as Expense[]);
      const tMap: Record<string, number> = {};
      (t.data ?? []).forEach((r: { id: string; number: number }) => (tMap[r.id] = r.number));
      setTables(tMap);

      const { data: orders } = await supabase
        .from("orders")
        .select("id, total, table_id, created_at")
        .eq("status", "validee")
        .order("created_at", { ascending: false });
      setPending((orders ?? []) as PendingOrder[]);
    } else {
      setPayments([]);
      setExpenses([]);
      setPending([]);
    }
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const openSession = async () => {
    if (!user) return;
    const amount = parseFloat(openingAmount) || 0;
    const { error } = await supabase.from("cash_sessions").insert({
      cashier_id: user.id,
      opening_amount: amount,
      status: "ouverte",
    });
    if (error) return toast.error(error.message);
    toast.success("Caisse ouverte");
    setOpenDialog(false);
    setOpeningAmount("0");
    load();
  };

  const totalPayments = payments.reduce((s, p) => s + Number(p.amount), 0);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const expectedCash =
    (session?.opening_amount ?? 0) +
    payments.filter((p) => p.method === "especes").reduce((s, p) => s + Number(p.amount), 0) -
    totalExpenses;

  const closeSession = async () => {
    if (!session) return;
    const amount = parseFloat(closingAmount) || 0;
    const { error } = await supabase
      .from("cash_sessions")
      .update({
        status: "fermee",
        closing_amount: amount,
        expected_amount: expectedCash,
        closed_at: new Date().toISOString(),
        notes: closingNotes || null,
      })
      .eq("id", session.id);
    if (error) return toast.error(error.message);
    toast.success("Caisse fermée");
    setCloseDialog(false);
    setClosingAmount("0");
    setClosingNotes("");
    load();
  };

  const submitPayment = async () => {
    if (!payDialog || !session || !user) return;
    const { error } = await supabase.from("payments").insert({
      order_id: payDialog.id,
      amount: payDialog.total,
      method: payMethod,
      cash_session_id: session.id,
      received_by: user.id,
    });
    if (error) return toast.error(error.message);
    await supabase.from("orders").update({ status: "payee" }).eq("id", payDialog.id);
    if (payDialog.table_id) {
      await supabase.from("restaurant_tables").update({ status: "libre" }).eq("id", payDialog.table_id);
    }
    toast.success("Paiement encaissé");
    setPayDialog(null);
    load();
  };

  const submitExpense = async () => {
    if (!session || !user) return;
    const amount = parseFloat(expAmount);
    if (!expLabel.trim()) return toast.error("Libellé requis");
    if (isNaN(amount) || amount <= 0) return toast.error("Montant invalide");
    const { error } = await supabase.from("expenses").insert({
      label: expLabel.trim(),
      amount,
      cash_session_id: session.id,
      created_by: user.id,
    });
    if (error) return toast.error(error.message);
    toast.success("Dépense enregistrée");
    setExpDialog(false);
    setExpLabel("");
    setExpAmount("");
    load();
  };

  if (loading) {
    return (
      <div className="min-h-full flex items-center justify-center text-muted-foreground">
        Chargement de la caisse...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-full bg-gradient-subtle">
        <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
          <div className="max-w-7xl mx-auto">
            <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Trésorerie</p>
            <h1 className="font-display text-5xl">Caisse</h1>
          </div>
        </header>
        <div className="max-w-2xl mx-auto px-8 py-16">
          <Card className="p-10 text-center shadow-elegant">
            <Wallet className="w-16 h-16 mx-auto text-muted-foreground mb-4" />
            <h2 className="font-display text-3xl text-primary mb-2">Aucune caisse ouverte</h2>
            <p className="text-muted-foreground mb-6">
              Ouvrez une session de caisse pour commencer à enregistrer paiements et dépenses.
            </p>
            <Button variant="hero" size="lg" onClick={() => setOpenDialog(true)}>
              <Unlock className="w-4 h-4" /> Ouvrir la caisse
            </Button>
          </Card>
        </div>

        <Dialog open={openDialog} onOpenChange={setOpenDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="font-display text-2xl">Ouverture de caisse</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <Label>Fond de caisse initial (F CFA)</Label>
              <Input
                type="number"
                min="0"
                value={openingAmount}
                onChange={(e) => setOpeningAmount(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Montant en espèces présent dans la caisse à l'ouverture.
              </p>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setOpenDialog(false)}>Annuler</Button>
              <Button variant="hero" onClick={openSession}>Ouvrir</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  const balance = totalPayments - totalExpenses;

  const q = search.trim().toLowerCase();
  const filteredPending = q
    ? pending.filter((o) => {
        const t = o.table_id ? String(tables[o.table_id] ?? "") : "";
        return t.includes(q) || String(o.total).includes(q) || o.id.slice(0, 8).toLowerCase().includes(q);
      })
    : pending;
  const filteredPayments = q
    ? payments.filter((p) =>
        methodMeta[p.method].label.toLowerCase().includes(q) ||
        p.method.includes(q) ||
        String(p.amount).includes(q),
      )
    : payments;
  const filteredExpenses = q
    ? expenses.filter((e) => e.label.toLowerCase().includes(q) || String(e.amount).includes(q))
    : expenses;

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Trésorerie</p>
            <h1 className="font-display text-5xl mb-2">Caisse</h1>
            <p className="text-primary-foreground/70">
              Ouverte depuis {fmtTime(session.opened_at)} · Fond initial {fmt(session.opening_amount)}
            </p>
          </div>
          <Button variant="gold" size="lg" onClick={() => { setClosingAmount(String(expectedCash)); setCloseDialog(true); }}>
            <Lock className="w-4 h-4" /> Fermer la caisse
          </Button>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-5 shadow-card">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Recettes</div>
            <div className="font-display text-3xl text-success mt-1">{fmt(totalPayments)}</div>
            <div className="text-xs text-muted-foreground mt-1">{payments.length} paiement{payments.length > 1 ? "s" : ""}</div>
          </Card>
          <Card className="p-5 shadow-card">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Dépenses</div>
            <div className="font-display text-3xl text-destructive mt-1">{fmt(totalExpenses)}</div>
            <div className="text-xs text-muted-foreground mt-1">{expenses.length} entrée{expenses.length > 1 ? "s" : ""}</div>
          </Card>
          <Card className="p-5 shadow-card">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Solde du jour</div>
            <div className="font-display text-3xl text-primary mt-1">{fmt(balance)}</div>
            <div className="text-xs text-muted-foreground mt-1">recettes − dépenses</div>
          </Card>
          <Card className="p-5 shadow-card border-accent/40">
            <div className="text-xs uppercase tracking-wider text-accent">Espèces attendues</div>
            <div className="font-display text-3xl text-accent mt-1">{fmt(expectedCash)}</div>
            <div className="text-xs text-muted-foreground mt-1">fond + espèces − dépenses</div>
          </Card>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher (table, montant, libellé, mode)..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Tabs defaultValue="pending" className="space-y-4">
          <TabsList>
            <TabsTrigger value="pending">À encaisser ({filteredPending.length})</TabsTrigger>
            <TabsTrigger value="payments">Paiements ({filteredPayments.length})</TabsTrigger>
            <TabsTrigger value="expenses">Dépenses ({filteredExpenses.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="pending">
            <Card className="p-5 shadow-card">
              {filteredPending.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">
                  Aucune commande en attente d'encaissement.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredPending.map((o) => (
                    <Card key={o.id} className="p-4 border-accent/30 hover:shadow-elegant transition-smooth">
                      <div className="flex items-start justify-between mb-2">
                        <div>
                          <div className="text-xs uppercase tracking-wider text-muted-foreground">
                            {fmtTime(o.created_at)}
                          </div>
                          <div className="font-display text-2xl text-primary">
                            Table {o.table_id ? tables[o.table_id] ?? "?" : "—"}
                          </div>
                        </div>
                        <Badge variant="outline" className="bg-accent/15 text-accent border-accent/30">Validée</Badge>
                      </div>
                      <div className="font-display text-2xl text-accent mb-3">{fmt(o.total)}</div>
                      <Button size="sm" variant="hero" className="w-full" onClick={() => { setPayMethod("especes"); setPayDialog(o); }}>
                        <Receipt className="w-3.5 h-3.5" /> Encaisser
                      </Button>
                    </Card>
                  ))}
                </div>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="payments">
            <Card className="p-5 shadow-card">
              {filteredPayments.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Aucun paiement enregistré.</p>
              ) : (
                <div className="divide-y">
                  {filteredPayments.map((p) => {
                    const M = methodMeta[p.method].icon;
                    return (
                      <div key={p.id} className="flex items-center justify-between py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-success/15 text-success flex items-center justify-center">
                            <M className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="text-sm font-medium">{methodMeta[p.method].label}</div>
                            <div className="text-xs text-muted-foreground">{fmtTime(p.created_at)}</div>
                          </div>
                        </div>
                        <div className="font-display text-lg text-success">+{fmt(Number(p.amount))}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="expenses">
            <Card className="p-5 shadow-card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-display text-xl">Dépenses</h3>
                <Button size="sm" variant="gold" onClick={() => setExpDialog(true)}>
                  <Plus className="w-3.5 h-3.5" /> Nouvelle dépense
                </Button>
              </div>
              {filteredExpenses.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Aucune dépense enregistrée.</p>
              ) : (
                <div className="divide-y">
                  {filteredExpenses.map((e) => (
                    <div key={e.id} className="flex items-center justify-between py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-destructive/10 text-destructive flex items-center justify-center">
                          <TrendingDown className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-sm font-medium">{e.label}</div>
                          <div className="text-xs text-muted-foreground">{fmtTime(e.created_at)}</div>
                        </div>
                      </div>
                      <div className="font-display text-lg text-destructive">−{fmt(Number(e.amount))}</div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Encaissement */}
      <Dialog open={!!payDialog} onOpenChange={(o) => !o && setPayDialog(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Encaisser la commande</DialogTitle>
          </DialogHeader>
          {payDialog && (
            <div className="space-y-4">
              <div className="p-4 rounded-md bg-muted/40 flex items-baseline justify-between">
                <span className="text-sm text-muted-foreground">Montant</span>
                <span className="font-display text-3xl text-primary">{fmt(payDialog.total)}</span>
              </div>
              <div className="space-y-2">
                <Label>Mode de paiement</Label>
                <Select value={payMethod} onValueChange={(v) => setPayMethod(v as PaymentMethod)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="especes">Espèces</SelectItem>
                    <SelectItem value="carte">Carte bancaire</SelectItem>
                    <SelectItem value="mobile">Mobile money</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPayDialog(null)}>Annuler</Button>
            <Button variant="hero" onClick={submitPayment}>Valider le paiement</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dépense */}
      <Dialog open={expDialog} onOpenChange={setExpDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Nouvelle dépense</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Libellé</Label>
              <Input value={expLabel} onChange={(e) => setExpLabel(e.target.value)} placeholder="Ex: Achat boissons" />
            </div>
            <div className="space-y-2">
              <Label>Montant (F CFA)</Label>
              <Input type="number" min="0" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setExpDialog(false)}>Annuler</Button>
            <Button variant="gold" onClick={submitExpense}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Fermeture */}
      <Dialog open={closeDialog} onOpenChange={setCloseDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">Fermeture de caisse</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-md bg-muted/40">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Recettes</div>
                <div className="font-display text-xl text-success">{fmt(totalPayments)}</div>
              </div>
              <div className="p-3 rounded-md bg-muted/40">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">Dépenses</div>
                <div className="font-display text-xl text-destructive">{fmt(totalExpenses)}</div>
              </div>
              <div className="p-3 rounded-md bg-accent/10 col-span-2">
                <div className="text-xs uppercase tracking-wider text-accent">Espèces attendues en caisse</div>
                <div className="font-display text-2xl text-accent">{fmt(expectedCash)}</div>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Espèces comptées (F CFA)</Label>
              <Input
                type="number"
                min="0"
                value={closingAmount}
                onChange={(e) => setClosingAmount(e.target.value)}
              />
              {parseFloat(closingAmount) !== expectedCash && !isNaN(parseFloat(closingAmount)) && (
                <p className={`text-xs ${parseFloat(closingAmount) < expectedCash ? "text-destructive" : "text-success"}`}>
                  Écart: {fmt(parseFloat(closingAmount) - expectedCash)}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Notes (optionnel)</Label>
              <Textarea value={closingNotes} onChange={(e) => setClosingNotes(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCloseDialog(false)}>Annuler</Button>
            <Button variant="gold" onClick={closeSession}>Fermer la caisse</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

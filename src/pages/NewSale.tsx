import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { toast } from "sonner";
import { Plus, Minus, Trash2, ShoppingCart, Search, Armchair, Check } from "lucide-react";
import { useNavigate } from "react-router-dom";

interface Category { id: string; name: string }
interface Product { id: string; name: string; price: number; category_id: string | null; is_available: boolean }
interface RTable { id: string; number: number; capacity: number; status: "libre" | "occupee" | "reservee" }
interface CartItem { product: Product; quantity: number }

const fmt = (n: number) => new Intl.NumberFormat("fr-FR").format(n) + " F";

export default function NewSale() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [tables, setTables] = useState<RTable[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const [tableId, setTableId] = useState<string | null>(null);
  const [activeCat, setActiveCat] = useState<string | "all">("all");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [t, c, p] = await Promise.all([
      supabase.from("restaurant_tables").select("*").order("number"),
      supabase.from("categories").select("*").order("name"),
      supabase.from("products").select("*").eq("is_available", true).order("name"),
    ]);
    if (t.error) toast.error(t.error.message);
    if (c.error) toast.error(c.error.message);
    if (p.error) toast.error(p.error.message);
    setTables(t.data ?? []);
    setCategories(c.data ?? []);
    setProducts(p.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (activeCat !== "all" && p.category_id !== activeCat) return false;
      if (search && !p.name.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [products, activeCat, search]);

  const addToCart = (p: Product) => {
    setCart((prev) => {
      const found = prev.find((i) => i.product.id === p.id);
      if (found) return prev.map((i) => i.product.id === p.id ? { ...i, quantity: i.quantity + 1 } : i);
      return [...prev, { product: p, quantity: 1 }];
    });
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) => prev
      .map((i) => i.product.id === id ? { ...i, quantity: i.quantity + delta } : i)
      .filter((i) => i.quantity > 0));
  };

  const removeItem = (id: string) => setCart((prev) => prev.filter((i) => i.product.id !== id));

  const total = cart.reduce((s, i) => s + i.product.price * i.quantity, 0);
  const itemCount = cart.reduce((s, i) => s + i.quantity, 0);

  const validate = async () => {
    if (!user) return toast.error("Non authentifié");
    if (!tableId) return toast.error("Sélectionnez une table");
    if (cart.length === 0) return toast.error("Le panier est vide");
    setSubmitting(true);
    const { data: order, error } = await supabase
      .from("orders")
      .insert({ table_id: tableId, server_id: user.id, total, notes: notes || null, status: "en_cours" })
      .select()
      .single();
    if (error || !order) {
      setSubmitting(false);
      return toast.error(error?.message ?? "Erreur création commande");
    }
    const items = cart.map((i) => ({
      order_id: order.id,
      product_id: i.product.id,
      quantity: i.quantity,
      unit_price: i.product.price,
    }));
    const { error: ie } = await supabase.from("order_items").insert(items);
    if (ie) {
      setSubmitting(false);
      return toast.error(ie.message);
    }
    await supabase.from("restaurant_tables").update({ status: "occupee" }).eq("id", tableId);
    toast.success("Commande envoyée");
    setSubmitting(false);
    navigate("/orders");
  };

  const selectedTable = tables.find((t) => t.id === tableId);

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-8 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Service</p>
          <h1 className="font-display text-4xl">Nouvelle vente</h1>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6">
        <div className="space-y-6">
          <Card className="p-5 shadow-card">
            <div className="flex items-center gap-2 mb-4">
              <Armchair className="w-4 h-4 text-primary" />
              <h2 className="font-display text-xl">Table</h2>
              {selectedTable && (
                <Badge variant="secondary" className="ml-auto">Table {selectedTable.number}</Badge>
              )}
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2">
              {tables.map((t) => {
                const active = t.id === tableId;
                const isOcc = t.status === "occupee";
                return (
                  <button
                    key={t.id}
                    onClick={() => setTableId(t.id)}
                    className={`relative aspect-square rounded-lg border-2 font-display text-2xl transition-smooth ${
                      active
                        ? "bg-gradient-emerald text-primary-foreground border-primary shadow-elegant"
                        : isOcc
                        ? "bg-destructive/10 text-destructive border-destructive/30"
                        : "bg-card border-border hover:border-primary/50"
                    }`}
                  >
                    {t.number}
                    {isOcc && !active && (
                      <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-destructive" />
                    )}
                  </button>
                );
              })}
              {tables.length === 0 && (
                <p className="col-span-full text-sm text-muted-foreground">Aucune table configurée.</p>
              )}
            </div>
          </Card>

          <Card className="p-5 shadow-card">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 mb-4">
              <h2 className="font-display text-xl">Menu</h2>
              <div className="relative sm:ml-auto sm:w-64">
                <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>
            <div className="flex gap-2 mb-4 overflow-x-auto pb-2">
              <button
                onClick={() => setActiveCat("all")}
                className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap border transition-smooth ${
                  activeCat === "all"
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-card border-border hover:border-primary/50"
                }`}
              >
                Tout
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  onClick={() => setActiveCat(c.id)}
                  className={`px-3 py-1.5 rounded-full text-sm whitespace-nowrap border transition-smooth ${
                    activeCat === c.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card border-border hover:border-primary/50"
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
            {loading ? (
              <p className="text-center text-muted-foreground py-8">Chargement...</p>
            ) : filtered.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">Aucun produit.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-3">
                {filtered.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => addToCart(p)}
                    className="text-left p-3 rounded-lg border border-border bg-card hover:border-accent hover:shadow-card transition-smooth group"
                  >
                    <div className="font-medium text-foreground group-hover:text-primary transition-colors line-clamp-2">
                      {p.name}
                    </div>
                    <div className="font-display text-lg text-accent mt-1">{fmt(p.price)}</div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        <Card className="p-5 shadow-elegant lg:sticky lg:top-4 h-fit">
          <div className="flex items-center gap-2 mb-4">
            <ShoppingCart className="w-4 h-4 text-primary" />
            <h2 className="font-display text-xl">Panier</h2>
            <Badge variant="secondary" className="ml-auto">{itemCount} article{itemCount > 1 ? "s" : ""}</Badge>
          </div>
          {cart.length === 0 ? (
            <p className="text-center text-muted-foreground py-8 text-sm">
              Le panier est vide.<br />Sélectionnez des produits.
            </p>
          ) : (
            <>
              <ScrollArea className="max-h-[40vh] pr-2">
                <div className="space-y-2">
                  {cart.map((i) => (
                    <div key={i.product.id} className="flex items-center gap-2 p-2 rounded-md bg-muted/40">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium truncate">{i.product.name}</div>
                        <div className="text-xs text-muted-foreground">{fmt(i.product.price)}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => updateQty(i.product.id, -1)}>
                          <Minus className="w-3 h-3" />
                        </Button>
                        <span className="w-6 text-center text-sm font-medium">{i.quantity}</span>
                        <Button size="icon" variant="outline" className="h-7 w-7" onClick={() => updateQty(i.product.id, 1)}>
                          <Plus className="w-3 h-3" />
                        </Button>
                        <Button size="icon" variant="ghost" className="h-7 w-7 text-destructive" onClick={() => removeItem(i.product.id)}>
                          <Trash2 className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
              <Separator className="my-4" />
              <Textarea
                placeholder="Notes (optionnel)..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mb-4 min-h-[60px]"
              />
              <div className="flex items-baseline justify-between mb-4">
                <span className="text-sm uppercase tracking-wider text-muted-foreground">Total</span>
                <span className="font-display text-3xl text-primary">{fmt(total)}</span>
              </div>
              <Button onClick={validate} disabled={submitting} variant="hero" className="w-full" size="lg">
                <Check className="w-4 h-4" /> Valider la commande
              </Button>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

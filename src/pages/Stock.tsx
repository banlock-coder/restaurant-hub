import { useEffect, useState, useCallback, useMemo } from "react";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  Plus,
  Pencil,
  Trash2,
  ArrowDownCircle,
  ArrowUpCircle,
  AlertTriangle,
  Package,
  Wrench,
  History,
  Search,
} from "lucide-react";

type ItemType = "ingredient" | "equipment";
type MovementType = "entree" | "sortie";

interface Ingredient {
  id: string;
  name: string;
  unit: string;
  quantity: number;
  alert_threshold: number;
}
interface Equipment {
  id: string;
  name: string;
  quantity: number;
  alert_threshold: number;
}
interface Movement {
  id: string;
  item_type: ItemType;
  movement_type: MovementType;
  ingredient_id: string | null;
  equipment_id: string | null;
  quantity: number;
  note: string | null;
  created_at: string;
}

const fmtQty = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
const fmtDate = (s: string) =>
  new Date(s).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function Stock() {
  const { user } = useAuth();
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Item dialog
  const [itemOpen, setItemOpen] = useState(false);
  const [itemType, setItemType] = useState<ItemType>("ingredient");
  const [editingItem, setEditingItem] = useState<Ingredient | Equipment | null>(null);
  const [itemForm, setItemForm] = useState({ name: "", unit: "unité", quantity: "0", alert_threshold: "0" });

  // Delete
  const [confirmDel, setConfirmDel] = useState<{ type: ItemType; item: Ingredient | Equipment } | null>(null);

  // Movement dialog
  const [movOpen, setMovOpen] = useState(false);
  const [movForm, setMovForm] = useState({
    item_type: "ingredient" as ItemType,
    movement_type: "entree" as MovementType,
    item_id: "",
    quantity: "",
    note: "",
  });

  const load = useCallback(async () => {
    setLoading(true);
    const [i, e, m] = await Promise.all([
      supabase.from("ingredients").select("*").order("name"),
      supabase.from("equipment").select("*").order("name"),
      supabase.from("stock_movements").select("*").order("created_at", { ascending: false }).limit(50),
    ]);
    if (i.error) toast.error(i.error.message);
    if (e.error) toast.error(e.error.message);
    setIngredients((i.data ?? []) as Ingredient[]);
    setEquipment((e.data ?? []) as Equipment[]);
    setMovements((m.data ?? []) as Movement[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const alertsCount = useMemo(
    () =>
      ingredients.filter((x) => Number(x.quantity) <= Number(x.alert_threshold)).length +
      equipment.filter((x) => Number(x.quantity) <= Number(x.alert_threshold)).length,
    [ingredients, equipment],
  );

  const openNewItem = (type: ItemType) => {
    setItemType(type);
    setEditingItem(null);
    setItemForm({ name: "", unit: "unité", quantity: "0", alert_threshold: "0" });
    setItemOpen(true);
  };
  const openEditItem = (type: ItemType, item: Ingredient | Equipment) => {
    setItemType(type);
    setEditingItem(item);
    setItemForm({
      name: item.name,
      unit: "unit" in item ? item.unit : "unité",
      quantity: String(item.quantity),
      alert_threshold: String(item.alert_threshold),
    });
    setItemOpen(true);
  };

  const saveItem = async () => {
    if (!itemForm.name.trim()) return toast.error("Nom requis");
    const quantity = parseFloat(itemForm.quantity) || 0;
    const alert_threshold = parseFloat(itemForm.alert_threshold) || 0;
    if (itemType === "ingredient") {
      const payload = { name: itemForm.name.trim(), unit: itemForm.unit || "unité", quantity, alert_threshold };
      const { error } = editingItem
        ? await supabase.from("ingredients").update(payload).eq("id", editingItem.id)
        : await supabase.from("ingredients").insert(payload);
      if (error) return toast.error(error.message);
    } else {
      const payload = {
        name: itemForm.name.trim(),
        quantity: Math.round(quantity),
        alert_threshold: Math.round(alert_threshold),
      };
      const { error } = editingItem
        ? await supabase.from("equipment").update(payload).eq("id", editingItem.id)
        : await supabase.from("equipment").insert(payload);
      if (error) return toast.error(error.message);
    }
    toast.success(editingItem ? "Modifié" : "Créé");
    setItemOpen(false);
    load();
  };

  const doDelete = async () => {
    if (!confirmDel) return;
    const { error } = confirmDel.type === "ingredient"
      ? await supabase.from("ingredients").delete().eq("id", confirmDel.item.id)
      : await supabase.from("equipment").delete().eq("id", confirmDel.item.id);
    if (error) toast.error(error.message);
    else toast.success("Supprimé");
    setConfirmDel(null);
    load();
  };

  const openMovement = (type: ItemType, mtype: MovementType, itemId?: string) => {
    setMovForm({ item_type: type, movement_type: mtype, item_id: itemId ?? "", quantity: "", note: "" });
    setMovOpen(true);
  };

  const saveMovement = async () => {
    if (!user) return;
    if (!movForm.item_id) return toast.error("Sélectionnez un article");
    const qty = parseFloat(movForm.quantity);
    if (isNaN(qty) || qty <= 0) return toast.error("Quantité invalide");

    // 1. Insert mouvement
    const isIngredient = movForm.item_type === "ingredient";
    const movPayload = {
      item_type: movForm.item_type,
      movement_type: movForm.movement_type,
      ingredient_id: isIngredient ? movForm.item_id : null,
      equipment_id: !isIngredient ? movForm.item_id : null,
      quantity: qty,
      note: movForm.note || null,
      created_by: user.id,
    };
    const { error: me } = await supabase.from("stock_movements").insert(movPayload);
    if (me) return toast.error(me.message);

    // 2. Update stock quantity
    const list = isIngredient ? ingredients : equipment;
    const item = list.find((x) => x.id === movForm.item_id);
    if (item) {
      const delta = movForm.movement_type === "entree" ? qty : -qty;
      const newQty = Math.max(0, Number(item.quantity) + delta);
      if (isIngredient) {
        await supabase.from("ingredients").update({ quantity: newQty }).eq("id", item.id);
      } else {
        await supabase.from("equipment").update({ quantity: Math.round(newQty) }).eq("id", item.id);
      }
    }
    toast.success("Mouvement enregistré");
    setMovOpen(false);
    load();
  };

  const isLow = (q: number, t: number) => Number(q) <= Number(t);

  const q = search.trim().toLowerCase();
  const filteredIngredients = q
    ? ingredients.filter((i) => i.name.toLowerCase().includes(q) || i.unit.toLowerCase().includes(q))
    : ingredients;
  const filteredEquipment = q
    ? equipment.filter((e) => e.name.toLowerCase().includes(q))
    : equipment;
  const filteredMovements = q
    ? movements.filter((m) => {
        const item = m.ingredient_id
          ? ingredients.find((x) => x.id === m.ingredient_id)
          : equipment.find((x) => x.id === m.equipment_id);
        return (
          (item?.name ?? "").toLowerCase().includes(q) ||
          (m.note ?? "").toLowerCase().includes(q) ||
          m.movement_type.includes(q) ||
          m.item_type.includes(q)
        );
      })
    : movements;

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Approvisionnement</p>
          <h1 className="font-display text-5xl mb-2">Stock</h1>
          <p className="text-primary-foreground/70">Ingrédients, matériel et mouvements de stock.</p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-5 shadow-card">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Ingrédients</div>
            <div className="font-display text-3xl text-primary mt-1">{ingredients.length}</div>
          </Card>
          <Card className="p-5 shadow-card">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Équipements</div>
            <div className="font-display text-3xl text-primary mt-1">{equipment.length}</div>
          </Card>
          <Card className="p-5 shadow-card">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Mouvements</div>
            <div className="font-display text-3xl text-accent mt-1">{movements.length}</div>
          </Card>
          <Card className={`p-5 shadow-card ${alertsCount > 0 ? "border-destructive/40" : ""}`}>
            <div className="text-xs uppercase tracking-wider text-destructive flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Alertes
            </div>
            <div className="font-display text-3xl text-destructive mt-1">{alertsCount}</div>
          </Card>
        </div>

        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Rechercher un article, une note..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <Tabs defaultValue="ingredients" className="space-y-4">
          <TabsList>
            <TabsTrigger value="ingredients"><Package className="w-3.5 h-3.5 mr-1" />Ingrédients</TabsTrigger>
            <TabsTrigger value="equipment"><Wrench className="w-3.5 h-3.5 mr-1" />Équipements</TabsTrigger>
            <TabsTrigger value="movements"><History className="w-3.5 h-3.5 mr-1" />Mouvements</TabsTrigger>
          </TabsList>

          <TabsContent value="ingredients">
            <Card className="p-5 shadow-card">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-xl">Ingrédients</h2>
                <Button variant="gold" size="sm" onClick={() => openNewItem("ingredient")}>
                  <Plus className="w-3.5 h-3.5" /> Nouvel ingrédient
                </Button>
              </div>
              {loading ? (
                <p className="text-center text-muted-foreground py-8">Chargement...</p>
              ) : filteredIngredients.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Aucun ingrédient.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredIngredients.map((i) => {
                    const low = isLow(i.quantity, i.alert_threshold);
                    return (
                      <Card key={i.id} className={`p-4 ${low ? "border-destructive/40" : ""}`}>
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <div className="font-medium">{i.name}</div>
                            <div className="text-xs text-muted-foreground">Seuil: {fmtQty(i.alert_threshold)} {i.unit}</div>
                          </div>
                          {low && (
                            <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">
                              <AlertTriangle className="w-3 h-3 mr-1" />Faible
                            </Badge>
                          )}
                        </div>
                        <div className="font-display text-2xl text-primary mb-3">
                          {fmtQty(i.quantity)} <span className="text-sm text-muted-foreground">{i.unit}</span>
                        </div>
                        <div className="flex gap-1">
                          <Button size="sm" variant="outline" className="flex-1 text-success" onClick={() => openMovement("ingredient", "entree", i.id)}>
                            <ArrowDownCircle className="w-3.5 h-3.5" />Entrée
                          </Button>
                          <Button size="sm" variant="outline" className="flex-1 text-destructive" onClick={() => openMovement("ingredient", "sortie", i.id)}>
                            <ArrowUpCircle className="w-3.5 h-3.5" />Sortie
                          </Button>
                          <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEditItem("ingredient", i)}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" onClick={() => setConfirmDel({ type: "ingredient", item: i })}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="equipment">
            <Card className="p-5 shadow-card">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-xl">Équipements</h2>
                <Button variant="gold" size="sm" onClick={() => openNewItem("equipment")}>
                  <Plus className="w-3.5 h-3.5" /> Nouvel équipement
                </Button>
              </div>
              {filteredEquipment.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Aucun équipement.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {filteredEquipment.map((eq) => {
                    const low = isLow(eq.quantity, eq.alert_threshold);
                    return (
                      <Card key={eq.id} className={`p-4 ${low ? "border-destructive/40" : ""}`}>
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <div className="font-medium">{eq.name}</div>
                            <div className="text-xs text-muted-foreground">Seuil: {fmtQty(eq.alert_threshold)}</div>
                          </div>
                          {low && (
                            <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">
                              <AlertTriangle className="w-3 h-3 mr-1" />Faible
                            </Badge>
                          )}
                        </div>
                        <div className="font-display text-2xl text-primary mb-3">{fmtQty(eq.quantity)}</div>
                        <div className="flex gap-1">
                          <Button size="sm" variant="outline" className="flex-1 text-success" onClick={() => openMovement("equipment", "entree", eq.id)}>
                            <ArrowDownCircle className="w-3.5 h-3.5" />Entrée
                          </Button>
                          <Button size="sm" variant="outline" className="flex-1 text-destructive" onClick={() => openMovement("equipment", "sortie", eq.id)}>
                            <ArrowUpCircle className="w-3.5 h-3.5" />Sortie
                          </Button>
                          <Button size="icon" variant="ghost" className="h-9 w-9" onClick={() => openEditItem("equipment", eq)}>
                            <Pencil className="w-3.5 h-3.5" />
                          </Button>
                          <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" onClick={() => setConfirmDel({ type: "equipment", item: eq })}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </Card>
          </TabsContent>

          <TabsContent value="movements">
            <Card className="p-5 shadow-card">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-xl">Historique des mouvements</h2>
                <Button variant="gold" size="sm" onClick={() => openMovement("ingredient", "entree")}>
                  <Plus className="w-3.5 h-3.5" /> Nouveau mouvement
                </Button>
              </div>
              {filteredMovements.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">Aucun mouvement.</p>
              ) : (
                <div className="divide-y">
                  {filteredMovements.map((m) => {
                    const item = m.ingredient_id
                      ? ingredients.find((x) => x.id === m.ingredient_id)
                      : equipment.find((x) => x.id === m.equipment_id);
                    const isIn = m.movement_type === "entree";
                    return (
                      <div key={m.id} className="flex items-center justify-between py-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-9 h-9 rounded-full flex items-center justify-center ${isIn ? "bg-success/15 text-success" : "bg-destructive/10 text-destructive"}`}>
                            {isIn ? <ArrowDownCircle className="w-4 h-4" /> : <ArrowUpCircle className="w-4 h-4" />}
                          </div>
                          <div>
                            <div className="text-sm font-medium">
                              {item?.name ?? "Article"}
                              <Badge variant="secondary" className="ml-2 text-[10px]">
                                {m.item_type === "ingredient" ? "Ingrédient" : "Équipement"}
                              </Badge>
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {fmtDate(m.created_at)}{m.note ? ` · ${m.note}` : ""}
                            </div>
                          </div>
                        </div>
                        <div className={`font-display text-lg ${isIn ? "text-success" : "text-destructive"}`}>
                          {isIn ? "+" : "−"}{fmtQty(Number(m.quantity))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Item dialog */}
      <Dialog open={itemOpen} onOpenChange={setItemOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {editingItem ? "Modifier" : "Nouveau"} {itemType === "ingredient" ? "ingrédient" : "équipement"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nom</Label>
              <Input value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} />
            </div>
            {itemType === "ingredient" && (
              <div className="space-y-2">
                <Label>Unité</Label>
                <Input value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} placeholder="kg, L, unité..." />
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Quantité</Label>
                <Input type="number" min="0" step={itemType === "ingredient" ? "0.01" : "1"} value={itemForm.quantity} onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Seuil d'alerte</Label>
                <Input type="number" min="0" step={itemType === "ingredient" ? "0.01" : "1"} value={itemForm.alert_threshold} onChange={(e) => setItemForm({ ...itemForm, alert_threshold: e.target.value })} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setItemOpen(false)}>Annuler</Button>
            <Button variant="gold" onClick={saveItem}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Movement dialog */}
      <Dialog open={movOpen} onOpenChange={setMovOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              Mouvement de stock
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Type d'article</Label>
                <Select value={movForm.item_type} onValueChange={(v) => setMovForm({ ...movForm, item_type: v as ItemType, item_id: "" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ingredient">Ingrédient</SelectItem>
                    <SelectItem value="equipment">Équipement</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Sens</Label>
                <Select value={movForm.movement_type} onValueChange={(v) => setMovForm({ ...movForm, movement_type: v as MovementType })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="entree">Entrée (+)</SelectItem>
                    <SelectItem value="sortie">Sortie (−)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Article</Label>
              <Select value={movForm.item_id} onValueChange={(v) => setMovForm({ ...movForm, item_id: v })}>
                <SelectTrigger><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
                <SelectContent>
                  {(movForm.item_type === "ingredient" ? ingredients : equipment).map((x) => (
                    <SelectItem key={x.id} value={x.id}>
                      {x.name} ({fmtQty(x.quantity)}{"unit" in x ? ` ${x.unit}` : ""})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Quantité</Label>
              <Input type="number" min="0" step={movForm.item_type === "ingredient" ? "0.01" : "1"} value={movForm.quantity} onChange={(e) => setMovForm({ ...movForm, quantity: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Note (optionnel)</Label>
              <Textarea value={movForm.note} onChange={(e) => setMovForm({ ...movForm, note: e.target.value })} placeholder="Fournisseur, motif..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMovOpen(false)}>Annuler</Button>
            <Button variant="hero" onClick={saveMovement}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {confirmDel?.item.name} ?</AlertDialogTitle>
            <AlertDialogDescription>Cette action est irréversible.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

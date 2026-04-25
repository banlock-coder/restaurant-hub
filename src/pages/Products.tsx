import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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
  DialogTrigger,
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
import { Plus, Pencil, Trash2, UtensilsCrossed, Tag, Search } from "lucide-react";

interface Category {
  id: string;
  name: string;
}

interface Product {
  id: string;
  name: string;
  description: string | null;
  price: number;
  is_available: boolean;
  category_id: string | null;
}

export default function Products() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState<string>("all");

  // Category dialog
  const [catOpen, setCatOpen] = useState(false);
  const [catEditing, setCatEditing] = useState<Category | null>(null);
  const [catName, setCatName] = useState("");

  // Product dialog
  const [prodOpen, setProdOpen] = useState(false);
  const [prodEditing, setProdEditing] = useState<Product | null>(null);
  const [prodForm, setProdForm] = useState({
    name: "",
    description: "",
    price: "",
    category_id: "",
    is_available: true,
  });

  // Delete confirm
  const [confirmDel, setConfirmDel] = useState<{ type: "cat" | "prod"; id: string; name: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: cats, error: cErr }, { data: prods, error: pErr }] = await Promise.all([
      supabase.from("categories").select("*").order("name"),
      supabase.from("products").select("*").order("name"),
    ]);
    if (cErr || pErr) toast.error("Erreur de chargement");
    setCategories(cats ?? []);
    setProducts(prods ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ----- Categories -----
  const openCatNew = () => {
    setCatEditing(null);
    setCatName("");
    setCatOpen(true);
  };
  const openCatEdit = (c: Category) => {
    setCatEditing(c);
    setCatName(c.name);
    setCatOpen(true);
  };
  const saveCat = async () => {
    const name = catName.trim();
    if (!name) return toast.error("Nom requis");
    if (catEditing) {
      const { error } = await supabase.from("categories").update({ name }).eq("id", catEditing.id);
      if (error) return toast.error(error.message);
      toast.success("Catégorie modifiée");
    } else {
      const { error } = await supabase.from("categories").insert({ name });
      if (error) return toast.error(error.message);
      toast.success("Catégorie créée");
    }
    setCatOpen(false);
    load();
  };

  // ----- Products -----
  const openProdNew = () => {
    setProdEditing(null);
    setProdForm({ name: "", description: "", price: "", category_id: "", is_available: true });
    setProdOpen(true);
  };
  const openProdEdit = (p: Product) => {
    setProdEditing(p);
    setProdForm({
      name: p.name,
      description: p.description ?? "",
      price: String(p.price),
      category_id: p.category_id ?? "",
      is_available: p.is_available,
    });
    setProdOpen(true);
  };
  const saveProd = async () => {
    const name = prodForm.name.trim();
    const price = parseFloat(prodForm.price);
    if (!name) return toast.error("Nom requis");
    if (isNaN(price) || price < 0) return toast.error("Prix invalide");
    const payload = {
      name,
      description: prodForm.description.trim() || null,
      price,
      category_id: prodForm.category_id || null,
      is_available: prodForm.is_available,
    };
    if (prodEditing) {
      const { error } = await supabase.from("products").update(payload).eq("id", prodEditing.id);
      if (error) return toast.error(error.message);
      toast.success("Produit modifié");
    } else {
      const { error } = await supabase.from("products").insert(payload);
      if (error) return toast.error(error.message);
      toast.success("Produit créé");
    }
    setProdOpen(false);
    load();
  };

  const toggleAvailable = async (p: Product) => {
    const { error } = await supabase
      .from("products")
      .update({ is_available: !p.is_available })
      .eq("id", p.id);
    if (error) toast.error(error.message);
    else load();
  };

  const doDelete = async () => {
    if (!confirmDel) return;
    const table = confirmDel.type === "cat" ? "categories" : "products";
    const { error } = await supabase.from(table).delete().eq("id", confirmDel.id);
    if (error) toast.error(error.message);
    else toast.success("Supprimé");
    setConfirmDel(null);
    load();
  };

  const filteredProducts = products.filter((p) => {
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
    const matchCat = filterCat === "all" || p.category_id === filterCat;
    return matchSearch && matchCat;
  });

  const catName_ = (id: string | null) => categories.find((c) => c.id === id)?.name ?? "—";

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Carte</p>
          <h1 className="font-display text-5xl mb-2">Produits & menu</h1>
          <p className="text-primary-foreground/70">
            Organisez vos catégories, produits, prix et disponibilité.
          </p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-8">
        {/* Categories */}
        <Card className="shadow-card overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b bg-secondary/40">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-primary" />
              <h2 className="font-display text-xl">Catégories</h2>
              <span className="text-sm text-muted-foreground">({categories.length})</span>
            </div>
            <Button onClick={openCatNew} size="sm" variant="gold">
              <Plus className="w-4 h-4 mr-1" /> Nouvelle catégorie
            </Button>
          </div>
          <div className="p-4 flex flex-wrap gap-2">
            {categories.length === 0 ? (
              <p className="text-sm text-muted-foreground p-4">Aucune catégorie. Créez-en une pour commencer.</p>
            ) : (
              categories.map((c) => (
                <div
                  key={c.id}
                  className="group flex items-center gap-2 px-3 py-2 rounded-md bg-card border hover:border-primary/40 transition-smooth"
                >
                  <span className="font-medium text-sm">{c.name}</span>
                  <button
                    onClick={() => openCatEdit(c)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-primary"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setConfirmDel({ type: "cat", id: c.id, name: c.name })}
                    className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Products */}
        <Card className="shadow-card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b bg-secondary/40">
            <div className="flex items-center gap-2">
              <UtensilsCrossed className="w-4 h-4 text-primary" />
              <h2 className="font-display text-xl">Produits</h2>
              <span className="text-sm text-muted-foreground">({products.length})</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Rechercher..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 w-48"
                />
              </div>
              <Select value={filterCat} onValueChange={setFilterCat}>
                <SelectTrigger className="w-44">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Toutes catégories</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button onClick={openProdNew} variant="gold" size="sm">
                <Plus className="w-4 h-4 mr-1" /> Nouveau produit
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-12 gap-4 px-6 py-3 bg-secondary/30 border-b text-xs uppercase tracking-wider text-muted-foreground font-medium">
            <div className="col-span-4">Nom</div>
            <div className="col-span-3">Catégorie</div>
            <div className="col-span-2 text-right">Prix</div>
            <div className="col-span-2 text-center">Disponible</div>
            <div className="col-span-1 text-right">Actions</div>
          </div>

          {loading ? (
            <div className="p-12 text-center text-muted-foreground">Chargement...</div>
          ) : filteredProducts.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground">Aucun produit.</div>
          ) : (
            filteredProducts.map((p) => (
              <div
                key={p.id}
                className="grid grid-cols-12 gap-4 px-6 py-3 border-b last:border-b-0 items-center hover:bg-secondary/20 transition-smooth"
              >
                <div className="col-span-4">
                  <div className="font-medium">{p.name}</div>
                  {p.description && (
                    <div className="text-xs text-muted-foreground line-clamp-1">{p.description}</div>
                  )}
                </div>
                <div className="col-span-3 text-sm text-muted-foreground">{catName_(p.category_id)}</div>
                <div className="col-span-2 text-right font-display text-lg text-primary">
                  {Number(p.price).toLocaleString("fr-FR")} F
                </div>
                <div className="col-span-2 flex justify-center">
                  <Switch checked={p.is_available} onCheckedChange={() => toggleAvailable(p)} />
                </div>
                <div className="col-span-1 flex justify-end gap-1">
                  <button
                    onClick={() => openProdEdit(p)}
                    className="p-1.5 rounded hover:bg-secondary text-muted-foreground hover:text-primary transition-smooth"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setConfirmDel({ type: "prod", id: p.id, name: p.name })}
                    className="p-1.5 rounded hover:bg-destructive/10 text-muted-foreground hover:text-destructive transition-smooth"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </Card>
      </div>

      {/* Category dialog */}
      <Dialog open={catOpen} onOpenChange={setCatOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {catEditing ? "Modifier la catégorie" : "Nouvelle catégorie"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Nom</Label>
            <Input
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="ex: Entrées, Plats, Boissons..."
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCatOpen(false)}>Annuler</Button>
            <Button variant="gold" onClick={saveCat}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Product dialog */}
      <Dialog open={prodOpen} onOpenChange={setProdOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {prodEditing ? "Modifier le produit" : "Nouveau produit"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Nom</Label>
              <Input
                value={prodForm.name}
                onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                placeholder="ex: Poulet braisé"
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                placeholder="Brève description du plat..."
                rows={2}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Prix (F CFA)</Label>
                <Input
                  type="number"
                  min="0"
                  step="100"
                  value={prodForm.price}
                  onChange={(e) => setProdForm({ ...prodForm, price: e.target.value })}
                  placeholder="0"
                />
              </div>
              <div className="space-y-2">
                <Label>Catégorie</Label>
                <Select
                  value={prodForm.category_id}
                  onValueChange={(v) => setProdForm({ ...prodForm, category_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sélectionner..." />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.length === 0 ? (
                      <div className="px-2 py-1.5 text-sm text-muted-foreground">
                        Créez d'abord une catégorie
                      </div>
                    ) : (
                      categories.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-between rounded-md border p-3">
              <div>
                <Label className="text-base">Disponible à la vente</Label>
                <p className="text-xs text-muted-foreground">Les produits indisponibles n'apparaissent pas en caisse</p>
              </div>
              <Switch
                checked={prodForm.is_available}
                onCheckedChange={(v) => setProdForm({ ...prodForm, is_available: v })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProdOpen(false)}>Annuler</Button>
            <Button variant="gold" onClick={saveProd}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirm */}
      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer {confirmDel?.name} ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action est irréversible.
              {confirmDel?.type === "cat" && " Les produits liés perdront leur catégorie."}
            </AlertDialogDescription>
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

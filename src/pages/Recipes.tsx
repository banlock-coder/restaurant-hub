import { useEffect, useMemo, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Search, Plus, Trash2, ChefHat } from "lucide-react";

interface Product { id: string; name: string }
interface Ingredient { id: string; name: string; unit: string; quantity: number }
interface Recipe {
  id: string;
  product_id: string;
  ingredient_id: string;
  quantity: number;
}

export default function Recipes() {
  const [products, setProducts] = useState<Product[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const [newIngredient, setNewIngredient] = useState<string>("");
  const [newQty, setNewQty] = useState<string>("");

  const load = useCallback(async () => {
    setLoading(true);
    const [p, i, r] = await Promise.all([
      supabase.from("products").select("id,name").order("name"),
      supabase.from("ingredients").select("id,name,unit,quantity").order("name"),
      supabase.from("recipes").select("*"),
    ]);
    if (p.error) toast.error(p.error.message);
    if (i.error) toast.error(i.error.message);
    if (r.error) toast.error(r.error.message);
    setProducts(p.data ?? []);
    setIngredients(i.data ?? []);
    setRecipes(r.data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredProducts = useMemo(() => {
    if (!search) return products;
    const s = search.toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(s));
  }, [products, search]);

  const productRecipes = useMemo(
    () => recipes.filter((r) => r.product_id === selectedProduct),
    [recipes, selectedProduct]
  );

  const ingMap = useMemo(() => {
    const m = new Map<string, Ingredient>();
    ingredients.forEach((i) => m.set(i.id, i));
    return m;
  }, [ingredients]);

  const recipeCount = (productId: string) =>
    recipes.filter((r) => r.product_id === productId).length;

  const addRecipe = async () => {
    if (!selectedProduct || !newIngredient || !newQty) {
      return toast.error("Sélectionnez un ingrédient et une quantité");
    }
    const qty = parseFloat(newQty);
    if (!(qty > 0)) return toast.error("Quantité invalide");
    const { error } = await supabase.from("recipes").insert({
      product_id: selectedProduct,
      ingredient_id: newIngredient,
      quantity: qty,
    });
    if (error) return toast.error(error.message);
    toast.success("Ingrédient ajouté à la recette");
    setNewIngredient("");
    setNewQty("");
    load();
  };

  const removeRecipe = async (id: string) => {
    const { error } = await supabase.from("recipes").delete().eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Ingrédient retiré");
    load();
  };

  const availableIngredients = ingredients.filter(
    (i) => !productRecipes.some((r) => r.ingredient_id === i.id)
  );

  const selectedProductName = products.find((p) => p.id === selectedProduct)?.name;

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-8 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Cuisine</p>
          <h1 className="font-display text-4xl">Recettes</h1>
          <p className="text-primary-foreground/70 mt-2 text-sm">
            Liez vos produits aux ingrédients consommés. Le stock se déduit automatiquement à chaque vente.
          </p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 md:px-8 py-6 grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6">
        <Card className="p-5 shadow-card h-fit">
          <div className="flex items-center gap-2 mb-3">
            <ChefHat className="w-4 h-4 text-primary" />
            <h2 className="font-display text-lg">Produits</h2>
          </div>
          <div className="relative mb-3">
            <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher un produit..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8"
            />
          </div>
          <div className="space-y-1 max-h-[60vh] overflow-y-auto">
            {loading ? (
              <p className="text-sm text-muted-foreground text-center py-4">Chargement...</p>
            ) : filteredProducts.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">Aucun produit.</p>
            ) : (
              filteredProducts.map((p) => {
                const count = recipeCount(p.id);
                const active = p.id === selectedProduct;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedProduct(p.id)}
                    className={`w-full text-left px-3 py-2 rounded-md text-sm transition-smooth flex items-center justify-between ${
                      active
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted"
                    }`}
                  >
                    <span className="truncate">{p.name}</span>
                    <Badge variant={active ? "secondary" : "outline"} className="ml-2">
                      {count}
                    </Badge>
                  </button>
                );
              })
            )}
          </div>
        </Card>

        <Card className="p-5 shadow-card">
          {!selectedProduct ? (
            <div className="text-center py-16 text-muted-foreground">
              <ChefHat className="w-10 h-10 mx-auto mb-3 opacity-40" />
              Sélectionnez un produit pour gérer sa recette.
            </div>
          ) : (
            <>
              <div className="mb-5">
                <p className="text-xs uppercase tracking-wider text-muted-foreground">Recette de</p>
                <h2 className="font-display text-2xl">{selectedProductName}</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px_auto] gap-2 mb-5 p-3 rounded-lg bg-muted/40">
                <Select value={newIngredient} onValueChange={setNewIngredient}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choisir un ingrédient" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableIngredients.length === 0 ? (
                      <div className="px-2 py-1.5 text-sm text-muted-foreground">
                        Tous les ingrédients sont déjà utilisés
                      </div>
                    ) : (
                      availableIngredients.map((i) => (
                        <SelectItem key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Quantité"
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                />
                <Button onClick={addRecipe} variant="hero">
                  <Plus className="w-4 h-4" /> Ajouter
                </Button>
              </div>

              {productRecipes.length === 0 ? (
                <p className="text-center text-muted-foreground py-8 text-sm">
                  Aucun ingrédient pour ce produit. Ajoutez-en pour activer la décrémentation auto du stock.
                </p>
              ) : (
                <div className="space-y-2">
                  {productRecipes.map((r) => {
                    const ing = ingMap.get(r.ingredient_id);
                    return (
                      <div
                        key={r.id}
                        className="flex items-center gap-3 p-3 rounded-md border border-border bg-card"
                      >
                        <div className="flex-1 min-w-0">
                          <div className="font-medium truncate">{ing?.name ?? "—"}</div>
                          <div className="text-xs text-muted-foreground">
                            Stock actuel : {ing?.quantity ?? 0} {ing?.unit}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-display text-lg text-primary">
                            {r.quantity} {ing?.unit}
                          </div>
                          <div className="text-xs text-muted-foreground">par unité vendue</div>
                        </div>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive"
                          onClick={() => removeRecipe(r.id)}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}

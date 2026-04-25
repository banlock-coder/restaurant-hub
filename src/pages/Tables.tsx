import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Plus, Pencil, Trash2, Users, Armchair } from "lucide-react";

type TableStatus = "libre" | "occupee" | "reservee";

interface RestaurantTable {
  id: string;
  number: number;
  capacity: number;
  status: TableStatus;
}

const statusLabel: Record<TableStatus, string> = {
  libre: "Libre",
  occupee: "Occupée",
  reservee: "Réservée",
};

const statusStyle: Record<TableStatus, string> = {
  libre: "bg-success/15 text-success border-success/30",
  occupee: "bg-destructive/10 text-destructive border-destructive/30",
  reservee: "bg-accent/15 text-accent border-accent/40",
};

export default function Tables() {
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loading, setLoading] = useState(true);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RestaurantTable | null>(null);
  const [form, setForm] = useState({ number: "", capacity: "4", status: "libre" as TableStatus });
  const [confirmDel, setConfirmDel] = useState<RestaurantTable | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("restaurant_tables")
      .select("*")
      .order("number");
    if (error) toast.error(error.message);
    setTables(data ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openNew = () => {
    setEditing(null);
    const next = tables.length ? Math.max(...tables.map((t) => t.number)) + 1 : 1;
    setForm({ number: String(next), capacity: "4", status: "libre" });
    setOpen(true);
  };

  const openEdit = (t: RestaurantTable) => {
    setEditing(t);
    setForm({ number: String(t.number), capacity: String(t.capacity), status: t.status });
    setOpen(true);
  };

  const save = async () => {
    const number = parseInt(form.number, 10);
    const capacity = parseInt(form.capacity, 10);
    if (isNaN(number) || number < 1) return toast.error("Numéro invalide");
    if (isNaN(capacity) || capacity < 1) return toast.error("Capacité invalide");
    const payload = { number, capacity, status: form.status };
    if (editing) {
      const { error } = await supabase
        .from("restaurant_tables")
        .update(payload)
        .eq("id", editing.id);
      if (error) return toast.error(error.message);
      toast.success("Table modifiée");
    } else {
      const { error } = await supabase.from("restaurant_tables").insert(payload);
      if (error) return toast.error(error.message);
      toast.success("Table créée");
    }
    setOpen(false);
    load();
  };

  const updateStatus = async (t: RestaurantTable, status: TableStatus) => {
    const { error } = await supabase
      .from("restaurant_tables")
      .update({ status })
      .eq("id", t.id);
    if (error) toast.error(error.message);
    else load();
  };

  const doDelete = async () => {
    if (!confirmDel) return;
    const { error } = await supabase.from("restaurant_tables").delete().eq("id", confirmDel.id);
    if (error) toast.error(error.message);
    else toast.success("Table supprimée");
    setConfirmDel(null);
    load();
  };

  const counts = {
    total: tables.length,
    libre: tables.filter((t) => t.status === "libre").length,
    occupee: tables.filter((t) => t.status === "occupee").length,
    reservee: tables.filter((t) => t.status === "reservee").length,
  };

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Salle</p>
          <h1 className="font-display text-5xl mb-2">Tables</h1>
          <p className="text-primary-foreground/70">
            Gérez le plan de salle, la capacité et l'état de chaque table.
          </p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card className="p-4 shadow-card">
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Total</div>
            <div className="font-display text-3xl text-primary mt-1">{counts.total}</div>
          </Card>
          <Card className="p-4 shadow-card border-success/30">
            <div className="text-xs uppercase tracking-wider text-success">Libres</div>
            <div className="font-display text-3xl text-success mt-1">{counts.libre}</div>
          </Card>
          <Card className="p-4 shadow-card border-destructive/30">
            <div className="text-xs uppercase tracking-wider text-destructive">Occupées</div>
            <div className="font-display text-3xl text-destructive mt-1">{counts.occupee}</div>
          </Card>
          <Card className="p-4 shadow-card border-accent/40">
            <div className="text-xs uppercase tracking-wider text-accent">Réservées</div>
            <div className="font-display text-3xl text-accent mt-1">{counts.reservee}</div>
          </Card>
        </div>

        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl">Plan de salle</h2>
          <Button onClick={openNew} variant="gold">
            <Plus className="w-4 h-4 mr-1" /> Nouvelle table
          </Button>
        </div>

        {loading ? (
          <Card className="p-12 text-center text-muted-foreground">Chargement...</Card>
        ) : tables.length === 0 ? (
          <Card className="p-12 text-center text-muted-foreground">
            Aucune table. Ajoutez-en pour commencer.
          </Card>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {tables.map((t) => (
              <Card
                key={t.id}
                className={`group p-5 shadow-card border-2 transition-smooth hover:shadow-elegant ${statusStyle[t.status]}`}
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <Armchair className="w-5 h-5" />
                    <span className="text-xs uppercase tracking-wider font-medium">Table</span>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => openEdit(t)}
                      className="p-1 rounded hover:bg-background/50"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setConfirmDel(t)}
                      className="p-1 rounded hover:bg-background/50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="font-display text-5xl text-foreground mb-2">{t.number}</div>
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground mb-3">
                  <Users className="w-3.5 h-3.5" />
                  {t.capacity} place{t.capacity > 1 ? "s" : ""}
                </div>
                <Select
                  value={t.status}
                  onValueChange={(v) => updateStatus(t, v as TableStatus)}
                >
                  <SelectTrigger className="h-8 text-xs bg-background/60">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="libre">Libre</SelectItem>
                    <SelectItem value="occupee">Occupée</SelectItem>
                    <SelectItem value="reservee">Réservée</SelectItem>
                  </SelectContent>
                </Select>
              </Card>
            ))}
          </div>
        )}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {editing ? "Modifier la table" : "Nouvelle table"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Numéro</Label>
                <Input
                  type="number"
                  min="1"
                  value={form.number}
                  onChange={(e) => setForm({ ...form, number: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Capacité</Label>
                <Input
                  type="number"
                  min="1"
                  value={form.capacity}
                  onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Statut</Label>
              <Select
                value={form.status}
                onValueChange={(v) => setForm({ ...form, status: v as TableStatus })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="libre">Libre</SelectItem>
                  <SelectItem value="occupee">Occupée</SelectItem>
                  <SelectItem value="reservee">Réservée</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            <Button variant="gold" onClick={save}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!confirmDel} onOpenChange={(o) => !o && setConfirmDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Supprimer la table {confirmDel?.number} ?</AlertDialogTitle>
            <AlertDialogDescription>Cette action est irréversible.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction
              onClick={doDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Supprimer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

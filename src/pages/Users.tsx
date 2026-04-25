import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth, AppRole } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import { Users as UsersIcon, Search, Shield } from "lucide-react";

interface UserRow {
  id: string;
  full_name: string | null;
  roles: AppRole[];
}

const ALL_ROLES: AppRole[] = ["admin", "serveur", "caissier"];

const roleStyle: Record<AppRole, string> = {
  admin: "bg-accent text-accent-foreground",
  serveur: "bg-primary/10 text-primary",
  caissier: "bg-success/15 text-success",
};

export default function Users() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [{ data: profiles, error: pErr }, { data: rolesData, error: rErr }] = await Promise.all([
      supabase.from("profiles").select("id, full_name").order("created_at", { ascending: true }),
      supabase.from("user_roles").select("user_id, role"),
    ]);
    if (pErr || rErr) {
      toast.error("Erreur lors du chargement des utilisateurs");
      setLoading(false);
      return;
    }
    const rolesByUser = new Map<string, AppRole[]>();
    (rolesData ?? []).forEach((r: { user_id: string; role: AppRole }) => {
      const arr = rolesByUser.get(r.user_id) ?? [];
      arr.push(r.role);
      rolesByUser.set(r.user_id, arr);
    });
    setUsers(
      (profiles ?? []).map((p) => ({
        id: p.id,
        full_name: p.full_name,
        roles: rolesByUser.get(p.id) ?? [],
      }))
    );
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const toggleRole = async (userId: string, role: AppRole, currentlyHas: boolean) => {
    if (userId === currentUser?.id && role === "admin" && currentlyHas) {
      toast.error("Vous ne pouvez pas retirer votre propre rôle admin.");
      return;
    }
    setSavingId(userId);
    if (currentlyHas) {
      const { error } = await supabase
        .from("user_roles")
        .delete()
        .eq("user_id", userId)
        .eq("role", role);
      if (error) toast.error(error.message);
      else toast.success(`Rôle ${role} retiré`);
    } else {
      const { error } = await supabase.from("user_roles").insert({ user_id: userId, role });
      if (error) toast.error(error.message);
      else toast.success(`Rôle ${role} attribué`);
    }
    await load();
    setSavingId(null);
  };

  const filtered = users.filter((u) =>
    (u.full_name ?? "").toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Administration</p>
          <h1 className="font-display text-5xl mb-2">Utilisateurs & rôles</h1>
          <p className="text-primary-foreground/70">
            Attribuez les rôles d'accès à chaque membre de votre équipe.
          </p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-6">
        <div className="flex items-center gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Rechercher un utilisateur..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <UsersIcon className="w-4 h-4" />
            {users.length} utilisateur{users.length > 1 ? "s" : ""}
          </div>
        </div>

        <Card className="shadow-card overflow-hidden">
          <div className="grid grid-cols-12 gap-4 px-6 py-3 bg-secondary/50 border-b text-xs uppercase tracking-wider text-muted-foreground font-medium">
            <div className="col-span-5">Utilisateur</div>
            <div className="col-span-2 text-center">Admin</div>
            <div className="col-span-2 text-center">Serveur</div>
            <div className="col-span-2 text-center">Caissier</div>
            <div className="col-span-1 text-right">Rôles</div>
          </div>

          {loading ? (
            <div className="px-6 py-12 text-center text-muted-foreground">Chargement...</div>
          ) : filtered.length === 0 ? (
            <div className="px-6 py-12 text-center text-muted-foreground">
              Aucun utilisateur trouvé.
            </div>
          ) : (
            filtered.map((u) => (
              <div
                key={u.id}
                className={`grid grid-cols-12 gap-4 px-6 py-4 border-b last:border-b-0 items-center transition-smooth hover:bg-secondary/30 ${
                  savingId === u.id ? "opacity-60 pointer-events-none" : ""
                }`}
              >
                <div className="col-span-5 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-emerald flex items-center justify-center text-primary-foreground font-display text-lg shadow-card">
                    {(u.full_name ?? "?").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-medium">
                      {u.full_name ?? "Sans nom"}
                      {u.id === currentUser?.id && (
                        <span className="ml-2 text-xs text-accent">(vous)</span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground font-mono">
                      {u.id.slice(0, 8)}...
                    </div>
                  </div>
                </div>

                {ALL_ROLES.map((role) => {
                  const has = u.roles.includes(role);
                  return (
                    <div key={role} className="col-span-2 flex justify-center">
                      <Checkbox
                        checked={has}
                        onCheckedChange={() => toggleRole(u.id, role, has)}
                        className="h-5 w-5"
                      />
                    </div>
                  );
                })}

                <div className="col-span-1 flex flex-wrap gap-1 justify-end">
                  {u.roles.length === 0 && (
                    <span className="text-xs text-muted-foreground italic">aucun</span>
                  )}
                  {u.roles.map((r) => (
                    <span
                      key={r}
                      className={`px-2 py-0.5 rounded-full text-[10px] uppercase tracking-wider font-medium ${roleStyle[r]}`}
                    >
                      {r}
                    </span>
                  ))}
                </div>
              </div>
            ))
          )}
        </Card>

        <Card className="p-5 shadow-card border-accent/30 bg-accent-soft/40">
          <div className="flex gap-3">
            <Shield className="w-5 h-5 text-accent flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-foreground mb-1">Rappel sécurité</p>
              <p className="text-muted-foreground">
                Un utilisateur peut cumuler plusieurs rôles. Le rôle <strong>admin</strong> donne tous
                les accès. Vous ne pouvez pas vous retirer votre propre rôle admin pour éviter de
                vous bloquer hors de l'application.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </div>
  );
}

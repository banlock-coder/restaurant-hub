import { useEffect, useState, useCallback, useMemo } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { Search, Clock, Calendar as CalIcon, Plane, Wallet, Plus, LogIn, LogOut, Check, X, Trash2 } from "lucide-react";

interface Profile {
  id: string;
  full_name: string | null;
  phone: string | null;
  position: string | null;
  hourly_rate: number;
  hire_date: string | null;
  is_active: boolean;
}

interface TimeEntry {
  id: string;
  user_id: string;
  clock_in: string;
  clock_out: string | null;
  note: string | null;
}

interface Shift {
  id: string;
  user_id: string;
  shift_date: string;
  start_time: string;
  end_time: string;
  role_label: string | null;
  note: string | null;
}

interface LeaveRequest {
  id: string;
  user_id: string;
  leave_type: "conge" | "maladie" | "absence" | "autre";
  start_date: string;
  end_date: string;
  reason: string | null;
  status: "en_attente" | "approuve" | "refuse";
  created_at: string;
}

interface PayrollEntry {
  id: string;
  user_id: string;
  entry_type: "prime" | "avance" | "deduction";
  amount: number;
  entry_date: string;
  note: string | null;
}

const formatDuration = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return `${h}h${m.toString().padStart(2, "0")}`;
};

export default function HR() {
  const { user, hasRole } = useAuth();
  const isAdmin = hasRole("admin");

  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [times, setTimes] = useState<TimeEntry[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [payroll, setPayroll] = useState<PayrollEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const profileMap = useMemo(() => {
    const m = new Map<string, Profile>();
    profiles.forEach((p) => m.set(p.id, p));
    return m;
  }, [profiles]);

  const nameOf = (id: string) => profileMap.get(id)?.full_name ?? id.slice(0, 8);

  const load = useCallback(async () => {
    setLoading(true);
    const [pRes, tRes, sRes, lRes, payRes] = await Promise.all([
      supabase.from("profiles").select("id, full_name, phone, position, hourly_rate, hire_date, is_active").order("full_name"),
      supabase.from("time_entries").select("*").order("clock_in", { ascending: false }).limit(500),
      supabase.from("shifts").select("*").order("shift_date", { ascending: false }).limit(500),
      supabase.from("leave_requests").select("*").order("created_at", { ascending: false }).limit(500),
      supabase.from("payroll_entries").select("*").order("entry_date", { ascending: false }).limit(500),
    ]);
    if (pRes.data) setProfiles(pRes.data as Profile[]);
    if (tRes.data) setTimes(tRes.data as TimeEntry[]);
    if (sRes.data) setShifts(sRes.data as Shift[]);
    if (lRes.data) setLeaves(lRes.data as LeaveRequest[]);
    if (payRes.data) setPayroll(payRes.data as PayrollEntry[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // ===== Pointage =====
  const myOpenEntry = times.find((t) => t.user_id === user?.id && !t.clock_out);

  const clockIn = async () => {
    if (!user) return;
    const { error } = await supabase.from("time_entries").insert({ user_id: user.id });
    if (error) toast.error(error.message);
    else { toast.success("Pointage entrée enregistré"); load(); }
  };
  const clockOut = async () => {
    if (!myOpenEntry) return;
    const { error } = await supabase.from("time_entries")
      .update({ clock_out: new Date().toISOString() }).eq("id", myOpenEntry.id);
    if (error) toast.error(error.message);
    else { toast.success("Pointage sortie enregistré"); load(); }
  };

  // ===== Shift form =====
  const [shiftOpen, setShiftOpen] = useState(false);
  const [shiftForm, setShiftForm] = useState({ user_id: "", shift_date: "", start_time: "09:00", end_time: "17:00", role_label: "", note: "" });

  const submitShift = async () => {
    if (!shiftForm.user_id || !shiftForm.shift_date) { toast.error("Employé et date requis"); return; }
    const { error } = await supabase.from("shifts").insert({ ...shiftForm, created_by: user?.id });
    if (error) toast.error(error.message);
    else { toast.success("Shift créé"); setShiftOpen(false); load(); }
  };
  const deleteShift = async (id: string) => {
    const { error } = await supabase.from("shifts").delete().eq("id", id);
    if (error) toast.error(error.message); else { toast.success("Supprimé"); load(); }
  };

  // ===== Leave form =====
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveForm, setLeaveForm] = useState({ leave_type: "conge", start_date: "", end_date: "", reason: "" });

  const submitLeave = async () => {
    if (!user || !leaveForm.start_date || !leaveForm.end_date) { toast.error("Dates requises"); return; }
    const { error } = await supabase.from("leave_requests").insert({
      user_id: user.id,
      leave_type: leaveForm.leave_type as LeaveRequest["leave_type"],
      start_date: leaveForm.start_date,
      end_date: leaveForm.end_date,
      reason: leaveForm.reason || null,
    });
    if (error) toast.error(error.message);
    else { toast.success("Demande envoyée"); setLeaveOpen(false); load(); }
  };
  const reviewLeave = async (id: string, status: "approuve" | "refuse") => {
    const { error } = await supabase.from("leave_requests").update({
      status, reviewed_by: user?.id, reviewed_at: new Date().toISOString(),
    }).eq("id", id);
    if (error) toast.error(error.message); else { toast.success(`Demande ${status}e`); load(); }
  };

  // ===== Payroll form =====
  const [payOpen, setPayOpen] = useState(false);
  const [payForm, setPayForm] = useState({ user_id: "", entry_type: "prime", amount: "", entry_date: new Date().toISOString().slice(0, 10), note: "" });

  const submitPay = async () => {
    if (!payForm.user_id || !payForm.amount) { toast.error("Employé et montant requis"); return; }
    const { error } = await supabase.from("payroll_entries").insert({
      user_id: payForm.user_id,
      entry_type: payForm.entry_type as PayrollEntry["entry_type"],
      amount: Number(payForm.amount),
      entry_date: payForm.entry_date,
      note: payForm.note || null,
      created_by: user?.id,
    });
    if (error) toast.error(error.message);
    else { toast.success("Entrée enregistrée"); setPayOpen(false); load(); }
  };

  // ===== Profile (HR) update =====
  const [editProfile, setEditProfile] = useState<Profile | null>(null);
  const saveProfile = async () => {
    if (!editProfile) return;
    const { error } = await supabase.from("profiles").update({
      phone: editProfile.phone, position: editProfile.position,
      hourly_rate: editProfile.hourly_rate, hire_date: editProfile.hire_date,
      is_active: editProfile.is_active,
    }).eq("id", editProfile.id);
    if (error) toast.error(error.message);
    else { toast.success("Fiche mise à jour"); setEditProfile(null); load(); }
  };

  // ===== Salary calculation (current month) =====
  const monthStart = new Date(); monthStart.setDate(1); monthStart.setHours(0, 0, 0, 0);
  const monthStartIso = monthStart.toISOString();

  const salaryByUser = useMemo(() => {
    const map = new Map<string, { hours: number; base: number; prime: number; avance: number; deduction: number; net: number }>();
    profiles.forEach((p) => map.set(p.id, { hours: 0, base: 0, prime: 0, avance: 0, deduction: 0, net: 0 }));
    times.forEach((t) => {
      if (!t.clock_out || t.clock_in < monthStartIso) return;
      const mins = (new Date(t.clock_out).getTime() - new Date(t.clock_in).getTime()) / 60000;
      const row = map.get(t.user_id); if (row) row.hours += mins / 60;
    });
    payroll.forEach((p) => {
      if (p.entry_date < monthStart.toISOString().slice(0, 10)) return;
      const row = map.get(p.user_id); if (!row) return;
      row[p.entry_type] += Number(p.amount);
    });
    map.forEach((row, uid) => {
      const rate = profileMap.get(uid)?.hourly_rate ?? 0;
      row.base = row.hours * Number(rate);
      row.net = row.base + row.prime - row.avance - row.deduction;
    });
    return map;
  }, [profiles, times, payroll, profileMap, monthStartIso]);

  const filteredProfiles = profiles.filter((p) =>
    (p.full_name ?? "").toLowerCase().includes(search.toLowerCase()) ||
    (p.position ?? "").toLowerCase().includes(search.toLowerCase())
  );

  if (loading) return <div className="p-8 text-muted-foreground">Chargement...</div>;

  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">Ressources Humaines</p>
          <h1 className="font-display text-5xl mb-2">RH & Opérations</h1>
          <p className="text-primary-foreground/70">
            Pointage, planning, congés et paie de votre équipe.
          </p>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-8 py-8 space-y-6">
        {/* Pointage rapide */}
        <Card className="p-6 shadow-card flex items-center justify-between gap-4 flex-wrap">
          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground">Mon pointage</div>
            <div className="font-display text-2xl mt-1">
              {myOpenEntry
                ? `En service depuis ${new Date(myOpenEntry.clock_in).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`
                : "Pas de session ouverte"}
            </div>
          </div>
          {myOpenEntry ? (
            <Button onClick={clockOut} variant="destructive" size="lg"><LogOut className="w-4 h-4 mr-2" />Pointer la sortie</Button>
          ) : (
            <Button onClick={clockIn} size="lg"><LogIn className="w-4 h-4 mr-2" />Pointer l'entrée</Button>
          )}
        </Card>

        <Tabs defaultValue="employees">
          <TabsList className="grid grid-cols-5 w-full max-w-3xl">
            <TabsTrigger value="employees">Employés</TabsTrigger>
            <TabsTrigger value="time">Pointages</TabsTrigger>
            <TabsTrigger value="shifts">Planning</TabsTrigger>
            <TabsTrigger value="leaves">Congés</TabsTrigger>
            <TabsTrigger value="payroll">Paie</TabsTrigger>
          </TabsList>

          {/* Employés */}
          <TabsContent value="employees" className="space-y-4 mt-4">
            <div className="relative max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Rechercher..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
            </div>
            <Card className="shadow-card overflow-hidden">
              <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                <div className="col-span-3">Nom</div>
                <div className="col-span-2">Poste</div>
                <div className="col-span-2">Téléphone</div>
                <div className="col-span-2">Tx horaire</div>
                <div className="col-span-2">Embauche</div>
                <div className="col-span-1">Actif</div>
              </div>
              {filteredProfiles.map((p) => (
                <button key={p.id} onClick={() => isAdmin && setEditProfile(p)}
                  className="w-full grid grid-cols-12 gap-3 px-4 py-3 border-t text-sm items-center text-left hover:bg-secondary/30 transition-smooth">
                  <div className="col-span-3 font-medium">{p.full_name ?? "—"}</div>
                  <div className="col-span-2 text-muted-foreground">{p.position ?? "—"}</div>
                  <div className="col-span-2 text-muted-foreground">{p.phone ?? "—"}</div>
                  <div className="col-span-2">{Number(p.hourly_rate).toFixed(2)}</div>
                  <div className="col-span-2 text-muted-foreground">{p.hire_date ?? "—"}</div>
                  <div className="col-span-1">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase ${p.is_active ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>
                      {p.is_active ? "oui" : "non"}
                    </span>
                  </div>
                </button>
              ))}
            </Card>
          </TabsContent>

          {/* Pointages */}
          <TabsContent value="time" className="space-y-4 mt-4">
            <Card className="shadow-card overflow-hidden">
              <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                <div className="col-span-3">Employé</div>
                <div className="col-span-3">Entrée</div>
                <div className="col-span-3">Sortie</div>
                <div className="col-span-2">Durée</div>
                <div className="col-span-1">État</div>
              </div>
              {times.map((t) => {
                const dur = t.clock_out ? (new Date(t.clock_out).getTime() - new Date(t.clock_in).getTime()) / 60000 : 0;
                return (
                  <div key={t.id} className="grid grid-cols-12 gap-3 px-4 py-3 border-t text-sm items-center">
                    <div className="col-span-3 font-medium">{nameOf(t.user_id)}</div>
                    <div className="col-span-3 text-muted-foreground">{new Date(t.clock_in).toLocaleString("fr-FR")}</div>
                    <div className="col-span-3 text-muted-foreground">{t.clock_out ? new Date(t.clock_out).toLocaleString("fr-FR") : "—"}</div>
                    <div className="col-span-2">{t.clock_out ? formatDuration(dur) : "—"}</div>
                    <div className="col-span-1">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase ${t.clock_out ? "bg-muted text-muted-foreground" : "bg-success/15 text-success"}`}>
                        {t.clock_out ? "fini" : "en cours"}
                      </span>
                    </div>
                  </div>
                );
              })}
              {times.length === 0 && <div className="p-6 text-center text-muted-foreground">Aucun pointage.</div>}
            </Card>
          </TabsContent>

          {/* Shifts */}
          <TabsContent value="shifts" className="space-y-4 mt-4">
            {isAdmin && (
              <Dialog open={shiftOpen} onOpenChange={setShiftOpen}>
                <DialogTrigger asChild>
                  <Button><Plus className="w-4 h-4 mr-2" />Nouveau shift</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Créer un shift</DialogTitle></DialogHeader>
                  <div className="space-y-3">
                    <div>
                      <Label>Employé</Label>
                      <Select value={shiftForm.user_id} onValueChange={(v) => setShiftForm({ ...shiftForm, user_id: v })}>
                        <SelectTrigger><SelectValue placeholder="Choisir..." /></SelectTrigger>
                        <SelectContent>
                          {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div><Label>Date</Label><Input type="date" value={shiftForm.shift_date} onChange={(e) => setShiftForm({ ...shiftForm, shift_date: e.target.value })} /></div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>Début</Label><Input type="time" value={shiftForm.start_time} onChange={(e) => setShiftForm({ ...shiftForm, start_time: e.target.value })} /></div>
                      <div><Label>Fin</Label><Input type="time" value={shiftForm.end_time} onChange={(e) => setShiftForm({ ...shiftForm, end_time: e.target.value })} /></div>
                    </div>
                    <div><Label>Rôle / poste</Label><Input value={shiftForm.role_label} onChange={(e) => setShiftForm({ ...shiftForm, role_label: e.target.value })} placeholder="Ex: Service salle" /></div>
                    <div><Label>Note</Label><Textarea value={shiftForm.note} onChange={(e) => setShiftForm({ ...shiftForm, note: e.target.value })} /></div>
                  </div>
                  <DialogFooter><Button onClick={submitShift}>Créer</Button></DialogFooter>
                </DialogContent>
              </Dialog>
            )}
            <Card className="shadow-card overflow-hidden">
              <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                <div className="col-span-3">Date</div>
                <div className="col-span-3">Employé</div>
                <div className="col-span-2">Horaires</div>
                <div className="col-span-3">Rôle / note</div>
                <div className="col-span-1"></div>
              </div>
              {shifts.map((s) => (
                <div key={s.id} className="grid grid-cols-12 gap-3 px-4 py-3 border-t text-sm items-center">
                  <div className="col-span-3 font-medium">{new Date(s.shift_date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}</div>
                  <div className="col-span-3">{nameOf(s.user_id)}</div>
                  <div className="col-span-2">{s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}</div>
                  <div className="col-span-3 text-muted-foreground text-xs">{s.role_label}{s.note ? ` · ${s.note}` : ""}</div>
                  <div className="col-span-1 flex justify-end">
                    {isAdmin && <Button size="icon" variant="ghost" onClick={() => deleteShift(s.id)}><Trash2 className="w-4 h-4" /></Button>}
                  </div>
                </div>
              ))}
              {shifts.length === 0 && <div className="p-6 text-center text-muted-foreground">Aucun shift planifié.</div>}
            </Card>
          </TabsContent>

          {/* Congés */}
          <TabsContent value="leaves" className="space-y-4 mt-4">
            <Dialog open={leaveOpen} onOpenChange={setLeaveOpen}>
              <DialogTrigger asChild>
                <Button><Plus className="w-4 h-4 mr-2" />Demander un congé</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Nouvelle demande</DialogTitle></DialogHeader>
                <div className="space-y-3">
                  <div>
                    <Label>Type</Label>
                    <Select value={leaveForm.leave_type} onValueChange={(v) => setLeaveForm({ ...leaveForm, leave_type: v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="conge">Congé</SelectItem>
                        <SelectItem value="maladie">Maladie</SelectItem>
                        <SelectItem value="absence">Absence</SelectItem>
                        <SelectItem value="autre">Autre</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div><Label>Du</Label><Input type="date" value={leaveForm.start_date} onChange={(e) => setLeaveForm({ ...leaveForm, start_date: e.target.value })} /></div>
                    <div><Label>Au</Label><Input type="date" value={leaveForm.end_date} onChange={(e) => setLeaveForm({ ...leaveForm, end_date: e.target.value })} /></div>
                  </div>
                  <div><Label>Motif</Label><Textarea value={leaveForm.reason} onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })} /></div>
                </div>
                <DialogFooter><Button onClick={submitLeave}>Envoyer</Button></DialogFooter>
              </DialogContent>
            </Dialog>

            <Card className="shadow-card overflow-hidden">
              <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                <div className="col-span-3">Employé</div>
                <div className="col-span-2">Type</div>
                <div className="col-span-3">Période</div>
                <div className="col-span-2">État</div>
                <div className="col-span-2 text-right">Actions</div>
              </div>
              {leaves.map((l) => (
                <div key={l.id} className="grid grid-cols-12 gap-3 px-4 py-3 border-t text-sm items-center">
                  <div className="col-span-3 font-medium">{nameOf(l.user_id)}</div>
                  <div className="col-span-2 capitalize">{l.leave_type}</div>
                  <div className="col-span-3 text-muted-foreground">{l.start_date} → {l.end_date}</div>
                  <div className="col-span-2">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase ${
                      l.status === "approuve" ? "bg-success/15 text-success" :
                      l.status === "refuse" ? "bg-destructive/15 text-destructive" :
                      "bg-accent/15 text-accent-foreground"
                    }`}>{l.status}</span>
                  </div>
                  <div className="col-span-2 flex justify-end gap-1">
                    {isAdmin && l.status === "en_attente" && (
                      <>
                        <Button size="icon" variant="ghost" onClick={() => reviewLeave(l.id, "approuve")}><Check className="w-4 h-4 text-success" /></Button>
                        <Button size="icon" variant="ghost" onClick={() => reviewLeave(l.id, "refuse")}><X className="w-4 h-4 text-destructive" /></Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
              {leaves.length === 0 && <div className="p-6 text-center text-muted-foreground">Aucune demande.</div>}
            </Card>
          </TabsContent>

          {/* Paie */}
          <TabsContent value="payroll" className="space-y-4 mt-4">
            {isAdmin && (
              <Dialog open={payOpen} onOpenChange={setPayOpen}>
                <DialogTrigger asChild>
                  <Button><Plus className="w-4 h-4 mr-2" />Nouvelle entrée</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader><DialogTitle>Prime / avance / déduction</DialogTitle></DialogHeader>
                  <div className="space-y-3">
                    <div>
                      <Label>Employé</Label>
                      <Select value={payForm.user_id} onValueChange={(v) => setPayForm({ ...payForm, user_id: v })}>
                        <SelectTrigger><SelectValue placeholder="Choisir..." /></SelectTrigger>
                        <SelectContent>
                          {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>Type</Label>
                      <Select value={payForm.entry_type} onValueChange={(v) => setPayForm({ ...payForm, entry_type: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="prime">Prime (+)</SelectItem>
                          <SelectItem value="avance">Avance (−)</SelectItem>
                          <SelectItem value="deduction">Déduction (−)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div><Label>Montant</Label><Input type="number" step="0.01" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} /></div>
                      <div><Label>Date</Label><Input type="date" value={payForm.entry_date} onChange={(e) => setPayForm({ ...payForm, entry_date: e.target.value })} /></div>
                    </div>
                    <div><Label>Note</Label><Textarea value={payForm.note} onChange={(e) => setPayForm({ ...payForm, note: e.target.value })} /></div>
                  </div>
                  <DialogFooter><Button onClick={submitPay}>Enregistrer</Button></DialogFooter>
                </DialogContent>
              </Dialog>
            )}

            <Card className="p-4 shadow-card">
              <div className="text-xs uppercase tracking-wider text-muted-foreground mb-3">Récap salaires — mois en cours</div>
              <div className="grid grid-cols-12 gap-3 px-2 py-2 text-xs uppercase tracking-wider text-muted-foreground border-b">
                <div className="col-span-3">Employé</div>
                <div className="col-span-1 text-right">Heures</div>
                <div className="col-span-2 text-right">Base</div>
                <div className="col-span-1 text-right">Prime</div>
                <div className="col-span-2 text-right">Avance</div>
                <div className="col-span-1 text-right">Déduc.</div>
                <div className="col-span-2 text-right">Net</div>
              </div>
              {profiles.filter((p) => p.is_active).map((p) => {
                const r = salaryByUser.get(p.id)!;
                return (
                  <div key={p.id} className="grid grid-cols-12 gap-3 px-2 py-2 border-b last:border-0 text-sm items-center">
                    <div className="col-span-3 font-medium">{p.full_name}</div>
                    <div className="col-span-1 text-right">{r.hours.toFixed(1)}</div>
                    <div className="col-span-2 text-right">{r.base.toFixed(2)}</div>
                    <div className="col-span-1 text-right text-success">{r.prime.toFixed(2)}</div>
                    <div className="col-span-2 text-right text-destructive">{r.avance.toFixed(2)}</div>
                    <div className="col-span-1 text-right text-destructive">{r.deduction.toFixed(2)}</div>
                    <div className="col-span-2 text-right font-display text-lg">{r.net.toFixed(2)}</div>
                  </div>
                );
              })}
            </Card>

            <Card className="shadow-card overflow-hidden">
              <div className="grid grid-cols-12 gap-3 px-4 py-3 bg-secondary/50 text-xs uppercase tracking-wider text-muted-foreground">
                <div className="col-span-3">Employé</div>
                <div className="col-span-2">Type</div>
                <div className="col-span-2">Date</div>
                <div className="col-span-2 text-right">Montant</div>
                <div className="col-span-3">Note</div>
              </div>
              {payroll.map((p) => (
                <div key={p.id} className="grid grid-cols-12 gap-3 px-4 py-3 border-t text-sm items-center">
                  <div className="col-span-3 font-medium">{nameOf(p.user_id)}</div>
                  <div className="col-span-2 capitalize">{p.entry_type}</div>
                  <div className="col-span-2 text-muted-foreground">{p.entry_date}</div>
                  <div className={`col-span-2 text-right ${p.entry_type === "prime" ? "text-success" : "text-destructive"}`}>
                    {p.entry_type === "prime" ? "+" : "−"}{Number(p.amount).toFixed(2)}
                  </div>
                  <div className="col-span-3 text-muted-foreground text-xs">{p.note}</div>
                </div>
              ))}
              {payroll.length === 0 && <div className="p-6 text-center text-muted-foreground">Aucune entrée.</div>}
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit profile dialog */}
      <Dialog open={!!editProfile} onOpenChange={(o) => !o && setEditProfile(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Fiche employé — {editProfile?.full_name}</DialogTitle></DialogHeader>
          {editProfile && (
            <div className="space-y-3">
              <div><Label>Téléphone</Label><Input value={editProfile.phone ?? ""} onChange={(e) => setEditProfile({ ...editProfile, phone: e.target.value })} /></div>
              <div><Label>Poste</Label><Input value={editProfile.position ?? ""} onChange={(e) => setEditProfile({ ...editProfile, position: e.target.value })} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Taux horaire</Label><Input type="number" step="0.01" value={editProfile.hourly_rate} onChange={(e) => setEditProfile({ ...editProfile, hourly_rate: Number(e.target.value) })} /></div>
                <div><Label>Date d'embauche</Label><Input type="date" value={editProfile.hire_date ?? ""} onChange={(e) => setEditProfile({ ...editProfile, hire_date: e.target.value })} /></div>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="active" checked={editProfile.is_active} onChange={(e) => setEditProfile({ ...editProfile, is_active: e.target.checked })} />
                <Label htmlFor="active">Actif</Label>
              </div>
            </div>
          )}
          <DialogFooter><Button onClick={saveProfile}>Enregistrer</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

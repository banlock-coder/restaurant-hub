import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import AppLayout from "@/components/AppLayout";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Users from "./pages/Users";
import Products from "./pages/Products";
import Tables from "./pages/Tables";
import Placeholder from "./pages/Placeholder";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/" element={<Dashboard />} />
              <Route
                path="/orders"
                element={
                  <ProtectedRoute roles={["admin", "serveur"]}>
                    <Placeholder title="Commandes" description="Liste, suivi et historique des commandes du restaurant." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sale"
                element={
                  <ProtectedRoute roles={["admin", "serveur"]}>
                    <Placeholder title="Nouvelle vente" description="Prise de commande, sélection de table, panier et validation." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/products"
                element={
                  <ProtectedRoute roles={["admin"]}>
                    <Products />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/tables"
                element={
                  <ProtectedRoute roles={["admin"]}>
                    <Tables />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/stock"
                element={
                  <ProtectedRoute roles={["admin"]}>
                    <Placeholder title="Stock" description="Ingrédients, matériel, entrées/sorties et alertes de seuil." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/cash"
                element={
                  <ProtectedRoute roles={["admin", "caissier"]}>
                    <Placeholder title="Caisse" description="Ouverture, paiements, dépenses, fermeture de caisse." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute roles={["admin", "caissier"]}>
                    <Placeholder title="Rapports" description="Bilan journalier, mensuel, historique et exports Excel." />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/users"
                element={
                  <ProtectedRoute roles={["admin"]}>
                    <Users />
                  </ProtectedRoute>
                }
              />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

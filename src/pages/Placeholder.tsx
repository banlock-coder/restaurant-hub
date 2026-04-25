import { Card } from "@/components/ui/card";
import { Construction } from "lucide-react";

export default function Placeholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="min-h-full bg-gradient-subtle">
      <header className="bg-gradient-hero text-primary-foreground px-8 py-10 shadow-elegant">
        <div className="max-w-7xl mx-auto">
          <p className="text-accent text-sm tracking-[0.2em] uppercase mb-2">H-Restaurant</p>
          <h1 className="font-display text-5xl">{title}</h1>
        </div>
      </header>
      <div className="max-w-3xl mx-auto px-8 py-12">
        <Card className="p-10 text-center shadow-card">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-accent-soft mb-4">
            <Construction className="w-8 h-8 text-accent" />
          </div>
          <h2 className="font-display text-3xl mb-3">Module à venir</h2>
          <p className="text-muted-foreground">{description}</p>
          <p className="text-sm text-muted-foreground mt-6 italic">
            Cette section sera implémentée dans la prochaine itération.
          </p>
        </Card>
      </div>
    </div>
  );
}

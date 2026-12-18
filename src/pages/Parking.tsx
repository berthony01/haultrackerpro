import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SEOHead from '@/components/SEOHead';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, ParkingCircle, Plus, Search, MapPin } from 'lucide-react';
import { AddParkingModal } from '@/components/parking/AddParkingModal';
import { useParkingLocations } from '@/hooks/useParkingLocations';
import { AppShell } from '@/components/layout/AppShell';

const TYPE_LABEL: Record<string, string> = {
  truck_stop: 'Truck stop',
  rest_area: 'Rest area',
  warehouse: 'Warehouse',
  street: 'Street',
  private: 'Private lot',
};

/**
 * My parking spots: private saved spots only. Only spots this driver
 * saved are listed. No shared list and no availability reports.
 */
export default function Parking() {
  const navigate = useNavigate();
  const { data: spots = [], isLoading } = useParkingLocations();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return spots;
    return spots.filter((s) => `${s.name} ${s.address ?? ''}`.toLowerCase().includes(q));
  }, [spots, search]);

  return (
    <AppShell className="pb-24">
      <SEOHead
        title="My Parking Spots | HaulTrackerPro"
        description="Your private saved parking spots. Only you see them."
        path="/parking"
        noindex
      />
      <div className="max-w-3xl mx-auto p-4 space-y-5">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/dashboard')}
          className="h-11 px-2 -ml-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 mr-1" /> Dashboard
        </Button>

        <div className="premium-card p-5">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 ring-1 ring-primary/25 p-2.5 shrink-0 text-primary">
              <ParkingCircle className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-label">Your tools</p>
              <h1 className="text-2xl font-black font-heading leading-tight tracking-tight">My parking spots</h1>
              <p className="text-sm text-muted-foreground mt-0.5">
                Spots you saved, only you see them. Always confirm a spot is legal and safe before you stop.
              </p>
            </div>
          </div>
          <Button className="w-full h-12 mt-4 gap-2 rounded-xl font-bold" onClick={() => setShowAdd(true)}>
            <Plus className="h-5 w-5" /> Save a spot
          </Button>
        </div>

        <div className="relative">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search your saved spots"
            className="pl-9 h-12"
            aria-label="Search your saved spots"
          />
        </div>

        {isLoading ? (
          <div className="space-y-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="premium-card p-4 space-y-2">
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-3 w-2/3" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="premium-card p-8 text-center space-y-3">
            <p className="font-bold">{spots.length === 0 ? 'No saved spots yet' : 'No spot matches your search'}</p>
            <p className="text-sm text-muted-foreground">
              {spots.length === 0
                ? 'Save a place you trust, like a truck stop or lot, and it will be here next time you plan a stop.'
                : 'Try a different name or city.'}
            </p>
            {spots.length === 0 && (
              <Button className="h-12 gap-2 rounded-xl font-bold" onClick={() => setShowAdd(true)}>
                <Plus className="h-5 w-5" /> Save your first spot
              </Button>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((spot) => (
              <div key={spot.id} className="premium-card p-4">
                <p className="font-bold">{spot.name}</p>
                {spot.address && (
                  <p className="text-sm text-muted-foreground mt-0.5 flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" /> {spot.address}
                  </p>
                )}
                <p className="text-xs text-muted-foreground mt-1.5">
                  {TYPE_LABEL[spot.type] ?? spot.type}
                  {spot.is_paid ? ' · Paid' : ' · Free'}
                  {spot.overnight_allowed ? ' · Overnight ok' : ''}
                  {spot.truck_friendly ? ' · Truck-friendly' : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
      <AddParkingModal open={showAdd} onOpenChange={setShowAdd} />
    </AppShell>
  );
}

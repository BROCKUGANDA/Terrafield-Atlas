'use client';
import { useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { AppShell } from '@/components/app-shell';
import { useSession, type ViewKey } from '@/components/state/store';
import { useCapabilities } from '@/components/system/capability-gate';
import { canAccessView } from '@/lib/view-access';
import { useConsoleUrlSync } from '@/hooks/use-console-sync';
import { LandingView } from '@/components/views/landing';
const DashboardView = dynamic(() => import('@/components/views/dashboard').then((m) => m.DashboardView));
const ExplorerView = dynamic(() => import('@/components/views/explorer').then((m) => m.ExplorerView));
const SourcesView = dynamic(() => import('@/components/views/sources').then((m) => m.SourcesView));
const AnalysisView = dynamic(() => import('@/components/views/analysis').then((m) => m.AnalysisView));
const FarmWorkspaceView = dynamic(() => import('@/components/views/farm-workspace').then((m) => m.FarmWorkspaceView));
const RotationPlannerView = dynamic(() => import('@/components/views/rotation-planner').then((m) => m.RotationPlannerView));
const MarketsView = dynamic(() => import('@/components/views/markets').then((m) => m.MarketsView));
const ProvenanceView = dynamic(() => import('@/components/views/provenance').then((m) => m.ProvenanceView));
const FireIntelligenceView = dynamic(() => import('@/components/views/fire-intelligence').then((m) => m.FireIntelligenceView));
const ReportsView = dynamic(() => import('@/components/views/reports').then((m) => m.ReportsView));
const OrganizationsView = dynamic(() => import('@/components/views/organizations').then((m) => m.OrganizationsView));
const BillingView = dynamic(() => import('@/components/views/billing').then((m) => m.BillingView));
const IntelligenceView = dynamic(() => import('@/components/views/intelligence').then((m) => m.IntelligenceView));
const AdminView = dynamic(() => import('@/components/views/admin').then((m) => m.AdminView));
const SettingsView = dynamic(() => import('@/components/views/settings').then((m) => m.SettingsView));
const CommunityView = dynamic(() => import('@/components/views/community').then((m) => m.CommunityView));
const ResponseView = dynamic(() => import('@/components/views/response').then((m) => m.ResponseView));
const OfflineView = dynamic(() => import('@/components/views/offline').then((m) => m.OfflineView));
const FoodWaterView = dynamic(() => import('@/components/views/food-water').then((m) => m.FoodWaterView));
const ImpactView = dynamic(() => import('@/components/views/impact').then((m) => m.ImpactView));
const HazardsView = dynamic(() => import('@/components/views/hazards').then((m) => m.HazardsView));

/**
 * Single-route console. Public exploration works without a local operator or
 * account. Private workspaces require a verified account and the server's
 * domain permission; administration additionally requires its platform-admin
 * capability.
 */
export default function Home() {
  const view = useSession((s) => s.view);
  const capabilities = useCapabilities();
  const canOpenView = useCallback((target: ViewKey) => canAccessView(target, capabilities.data), [capabilities.data]);
  const activeView = canOpenView(view) ? view : 'landing';

  // Mirror console state (view / farm / region) into the URL fragment so an
  // exact public console position is bookmarkable without granting private access.
  useConsoleUrlSync(!capabilities.isPending, canOpenView);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeView]);

  return (
    <AppShell>
      <section key={activeView} className="anim-view-in">
          {activeView === 'landing' && <LandingView />}
          {activeView === 'dashboard' && <DashboardView />}
          {activeView === 'explorer' && <ExplorerView />}
          {activeView === 'sources' && <SourcesView />}
          {activeView === 'analysis' && <AnalysisView />}
          {activeView === 'farm' && <FarmWorkspaceView />}
          {activeView === 'rotation' && <RotationPlannerView />}
          {activeView === 'markets' && <MarketsView />}
          {activeView === 'provenance' && <ProvenanceView />}
          {activeView === 'fire' && <FireIntelligenceView />}
          {activeView === 'reports' && <ReportsView />}
          {activeView === 'organizations' && <OrganizationsView />}
          {activeView === 'billing' && <BillingView />}
          {activeView === 'intelligence' && <IntelligenceView />}
          {activeView === 'admin' && <AdminView />}
          {activeView === 'settings' && <SettingsView />}
          {activeView === 'community' && <CommunityView />}
          {activeView === 'response' && <ResponseView />}
          {activeView === 'offline' && <OfflineView />}
          {activeView === 'food' && <FoodWaterView />}
          {activeView === 'water' && <FoodWaterView />}
          {activeView === 'impact' && <ImpactView />}
          {activeView === 'hazards' && <HazardsView />}
      </section>
    </AppShell>
  );
}

'use client';
import { useCallback, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { AppShell } from '@/components/app-shell';
import { ViewLoading } from '@/components/system/view-loading';
import { useSession, type ViewKey } from '@/components/state/store';
import { useCapabilities } from '@/components/system/capability-gate';
import { canAccessView } from '@/lib/view-access';
import { useConsoleUrlSync } from '@/hooks/use-console-sync';
import { LandingView } from '@/components/views/landing';
const DashboardView = dynamic(() => import('@/components/views/dashboard').then((m) => m.DashboardView), { loading: () => <ViewLoading label="Mission Overview" /> });
const ExplorerView = dynamic(() => import('@/components/views/explorer').then((m) => m.ExplorerView), { loading: () => <ViewLoading label="Geospatial Explorer" /> });
const SourcesView = dynamic(() => import('@/components/views/sources').then((m) => m.SourcesView), { loading: () => <ViewLoading label="Data Catalogue" /> });
const AnalysisView = dynamic(() => import('@/components/views/analysis').then((m) => m.AnalysisView), { loading: () => <ViewLoading label="Environmental Analysis" /> });
const FarmWorkspaceView = dynamic(() => import('@/components/views/farm-workspace').then((m) => m.FarmWorkspaceView), { loading: () => <ViewLoading label="Farm Workspace" /> });
const RotationPlannerView = dynamic(() => import('@/components/views/rotation-planner').then((m) => m.RotationPlannerView), { loading: () => <ViewLoading label="Rotation Planner" /> });
const MarketsView = dynamic(() => import('@/components/views/markets').then((m) => m.MarketsView), { loading: () => <ViewLoading label="Markets" /> });
const ProvenanceView = dynamic(() => import('@/components/views/provenance').then((m) => m.ProvenanceView), { loading: () => <ViewLoading label="Evidence & Provenance" /> });
const FireIntelligenceView = dynamic(() => import('@/components/views/fire-intelligence').then((m) => m.FireIntelligenceView), { loading: () => <ViewLoading label="Fire Intelligence" /> });
const ReportsView = dynamic(() => import('@/components/views/reports').then((m) => m.ReportsView), { loading: () => <ViewLoading label="Field Reports" /> });
const OrganizationsView = dynamic(() => import('@/components/views/organizations').then((m) => m.OrganizationsView), { loading: () => <ViewLoading label="Organization Workspace" /> });
const BillingView = dynamic(() => import('@/components/views/billing').then((m) => m.BillingView), { loading: () => <ViewLoading label="Plans & Usage" /> });
const IntelligenceView = dynamic(() => import('@/components/views/intelligence').then((m) => m.IntelligenceView), { loading: () => <ViewLoading label="Atlas Intelligence" /> });
const AdminView = dynamic(() => import('@/components/views/admin').then((m) => m.AdminView), { loading: () => <ViewLoading label="Administration" /> });
const SettingsView = dynamic(() => import('@/components/views/settings').then((m) => m.SettingsView), { loading: () => <ViewLoading label="Settings" /> });
const CommunityView = dynamic(() => import('@/components/views/community').then((m) => m.CommunityView), { loading: () => <ViewLoading label="Community Feed" /> });
const ResponseView = dynamic(() => import('@/components/views/response').then((m) => m.ResponseView), { loading: () => <ViewLoading label="Incident Response" /> });
const OfflineView = dynamic(() => import('@/components/views/offline').then((m) => m.OfflineView), { loading: () => <ViewLoading label="Offline Workspace" /> });
const FoodWaterView = dynamic(() => import('@/components/views/food-water').then((m) => m.FoodWaterView), { loading: () => <ViewLoading label="Food & Water" /> });
const ImpactView = dynamic(() => import('@/components/views/impact').then((m) => m.ImpactView), { loading: () => <ViewLoading label="Impact Metrics" /> });
const HazardsView = dynamic(() => import('@/components/views/hazards').then((m) => m.HazardsView), { loading: () => <ViewLoading label="Hazard Assessment" /> });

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

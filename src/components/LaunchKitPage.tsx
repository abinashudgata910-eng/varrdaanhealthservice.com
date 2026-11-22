import { useState } from 'react';
import { AccentPalette, PageId, Product, StoreConfig } from '../types/store';
import { DeployGuideTab } from './launch/DeployGuideTab';
import { DiscoveryInterviewTab } from './launch/DiscoveryInterviewTab';
import { StaticExportTab } from './launch/StaticExportTab';
import { StoreEditorTab } from './launch/StoreEditorTab';

interface LaunchKitPageProps {
  store: StoreConfig;
  products: Product[];
  palette: AccentPalette;
  onUpdateStore: (patch: Partial<StoreConfig>) => void;
  onAddProduct: (product: Product) => void;
  onDeleteProduct: (productId: string) => void;
  onResetDefaults: () => void;
  onNavigate: (page: PageId) => void;
}

type KitTab = 'interview' | 'editor' | 'export' | 'deploy';

const TABS: { id: KitTab; label: string }[] = [
  { id: 'interview', label: '01. Discovery Brief' },
  { id: 'editor', label: '02. Store & Products' },
  { id: 'export', label: '03. Export Static HTML' },
  { id: 'deploy', label: '04. GoDaddy & Deploy' },
];

export function LaunchKitPage({
  store,
  products,
  palette,
  onUpdateStore,
  onAddProduct,
  onDeleteProduct,
  onResetDefaults,
  onNavigate,
}: LaunchKitPageProps) {
  const [activeTab, setActiveTab] = useState<KitTab>('interview');

  return (
    <section className="mx-auto max-w-[1160px] px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-7 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-medium text-zinc-500">
            End-to-End Indian Store Launch Workflow
          </p>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-zinc-950 sm:text-4xl">
            Store Customizer &amp; Launch Kit
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-zinc-600">
            Answer the discovery interview, edit your brand &amp; products live, export a
            zero-framework HTML/CSS/JS static website, and connect your GoDaddy domain for
            free.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:border-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
        >
          Preview Live Storefront
        </button>
      </div>

      {/* Interactive Segmented Tab Navigation */}
      <div
        role="tablist"
        aria-label="Store Launch Kit sections"
        className="mt-7 flex flex-wrap gap-1.5 rounded-xl bg-zinc-100 p-1.5"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[44px] flex-1 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer sm:text-sm ${
                active
                  ? `${palette.primary} shadow-xs`
                  : 'text-zinc-600 hover:bg-white/70 hover:text-zinc-950'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <div className="mt-7">
        {activeTab === 'interview' && (
          <DiscoveryInterviewTab
            store={store}
            products={products}
            palette={palette}
            onUpdateStore={onUpdateStore}
            onGoToExport={() => setActiveTab('export')}
          />
        )}

        {activeTab === 'editor' && (
          <StoreEditorTab
            store={store}
            products={products}
            palette={palette}
            onUpdateStore={onUpdateStore}
            onAddProduct={onAddProduct}
            onDeleteProduct={onDeleteProduct}
            onResetDefaults={onResetDefaults}
          />
        )}

        {activeTab === 'export' && (
          <StaticExportTab
            store={store}
            products={products}
            palette={palette}
          />
        )}

        {activeTab === 'deploy' && <DeployGuideTab store={store} />}
      </div>
    </section>
  );
}

import { useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode2 } from 'lucide-react';
import { AccentPalette, Product, StoreConfig } from '../../types/store';
import {
  createStaticSiteZipBytes,
  generateStaticSiteFiles,
} from '../../utils/staticSiteGenerator';

interface StaticExportTabProps {
  store: StoreConfig;
  products: Product[];
  palette: AccentPalette;
}

export function StaticExportTab({
  store,
  products,
  palette,
}: StaticExportTabProps) {
  const files = useMemo(
    () => generateStaticSiteFiles(store, products),
    [store, products]
  );
  const [selectedPath, setSelectedPath] = useState(files[0]?.path || 'index.html');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [downloadedZip, setDownloadedZip] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) || files[0];

  const handleCopyFile = () => {
    if (!activeFile) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(activeFile.content).catch(() => {});
    }
    setCopiedPath(activeFile.path);
    window.setTimeout(() => setCopiedPath(null), 1600);
  };

  const handleDownloadSingle = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = activeFile.path.split('/').pop() || activeFile.path;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadZip = () => {
    const zipBytes = createStaticSiteZipBytes(files);
    const safeBytes = new Uint8Array(zipBytes.byteLength);
    safeBytes.set(zipBytes);
    const blob = new Blob([safeBytes.buffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slug = store.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-store';
    link.href = url;
    link.download = `${slug}-static-site.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setDownloadedZip(true);
    window.setTimeout(() => setDownloadedZip(false), 2000);
  };

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
      <div className="flex flex-col justify-between gap-4 border-b border-zinc-200 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-medium text-zinc-500">
            Zero Frameworks · Plain HTML, CSS &amp; Vanilla JavaScript
          </p>
          <h2 className="mt-1 font-serif text-2xl font-semibold text-zinc-950">
            Ready-to-Deploy Static Site ({files.length} files)
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            Open <code className="font-mono text-xs">index.html</code> directly in any
            browser or push straight to GitHub + Netlify.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
            downloadedZip ? 'bg-emerald-700 text-white' : palette.primary
          }`}
        >
          {downloadedZip ? (
            <>
              <Check className="h-4 w-4" aria-hidden="true" />
              <span>ZIP Downloaded</span>
            </>
          ) : (
            <>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download Static Site (.zip)</span>
            </>
          )}
        </button>
      </div>

      {/* File Browser & Code Preview */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <div className="space-y-1.5 lg:col-span-4">
          {files.map((file) => {
            const active = activeFile?.path === file.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedPath(file.path)}
                aria-current={active ? 'true' : undefined}
                className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs transition-colors cursor-pointer ${
                  active
                    ? `${palette.borderAccent} ${palette.softBg} text-zinc-950`
                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400'
                }`}
              >
                <span className="flex items-center gap-2 font-mono font-medium">
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-zinc-400" aria-hidden="true" />
                  <span>{file.path}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="min-w-0 lg:col-span-8">
          {activeFile && (
            <div className="overflow-hidden rounded-xl border border-zinc-200 bg-zinc-50">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-3">
                <div>
                  <p className="font-mono text-xs font-semibold text-zinc-900">
                    {activeFile.path}
                  </p>
                  <p className="text-xs text-zinc-500">{activeFile.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyFile}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:border-zinc-900 cursor-pointer"
                  >
                    {copiedPath === activeFile.path ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy File</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadSingle}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:border-zinc-900 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save</span>
                  </button>
                </div>
              </div>

              <pre
                className={`max-h-[460px] overflow-auto p-4 font-mono text-xs leading-relaxed text-zinc-800 ${
                  activeFile.language === 'markdown'
                    ? 'whitespace-pre-wrap break-words'
                    : ''
                }`}
              >
                <code>{activeFile.content}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

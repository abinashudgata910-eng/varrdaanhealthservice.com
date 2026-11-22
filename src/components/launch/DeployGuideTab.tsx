import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { StoreConfig } from '../../types/store';

interface DeployGuideTabProps {
  store: StoreConfig;
}

export function DeployGuideTab({ store }: DeployGuideTabProps) {
  const [repoSlug, setRepoSlug] = useState(
    store.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my-indian-store'
  );
  const [githubUser, setGithubUser] = useState('your-username');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const cleanDomain =
    store.domain
      .trim()
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/\/.*$/, '') || 'yourstore.in';

  const netlifyTarget = `${repoSlug || 'my-store'}.netlify.app`;

  const gitCommands = `git init
git add .
git commit -m "Initial commit: ${store.name} static ecommerce site"
git branch -M main
git remote add origin https://github.com/${githubUser || 'your-username'}/${repoSlug || 'my-store'}.git
git push -u origin main`;

  const copyText = (key: string, text: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1600);
  };

  return (
    <div className="space-y-8">
      {/* Step 1: GoDaddy Domain Buying Checklist */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <p className="text-xs font-medium text-zinc-500">Step 1 · Domain Purchase</p>
        <h2 className="mt-1 font-serif text-2xl font-semibold text-zinc-950">
          Buying Your Domain on GoDaddy Without Overpaying
        </h2>

        <div className="mt-5 grid gap-6 md:grid-cols-3">
          <div className="rounded-xl bg-zinc-50 p-4">
            <h3 className="text-sm font-semibold text-zinc-900">.in vs .com for India</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              For Indian stores, <strong className="text-zinc-900">.in</strong> costs less
              in year one and typically renews around ₹699–₹899/yr, whereas{' '}
              <strong className="text-zinc-900">.com</strong> often renews at ₹1,399–₹1,799/yr.
            </p>
          </div>
          <div className="rounded-xl bg-zinc-50 p-4">
            <h3 className="text-sm font-semibold text-zinc-900">Watch the Renewal Price</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              First-year promotional offers look cheap (₹199–₹499), but Year 2 renewal is
              3×–5× higher. Always check the renewal line in the cart before paying.
            </p>
          </div>
          <div className="rounded-xl bg-zinc-50 p-4">
            <h3 className="text-sm font-semibold text-zinc-900">Skip Unneeded Add-Ons</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
              Skip paid SSL (Netlify gives free HTTPS), skip Website Builder, and skip paid
              email add-ons at checkout. Basic WHOIS privacy is optional.
            </p>
          </div>
        </div>
      </section>

      {/* Step 2: GitHub Upload Commands */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <p className="text-xs font-medium text-zinc-500">Step 2 · GitHub Upload</p>
        <h2 className="mt-1 font-serif text-2xl font-semibold text-zinc-950">
          Push Your Static Website Folder to GitHub
        </h2>
        <p className="mt-1.5 text-sm text-zinc-600">
          Create a new <strong>Public</strong> repository on github.com/new (leave “Add a
          README” unchecked because your download already includes one), then run these
          plain git commands inside your unzipped folder:
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="gh-user" className="block text-xs font-semibold text-zinc-800">
              Your GitHub Username
            </label>
            <input
              id="gh-user"
              type="text"
              value={githubUser}
              onChange={(e) => setGithubUser(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-200 px-3 font-mono text-sm"
            />
          </div>
          <div>
            <label htmlFor="gh-repo" className="block text-xs font-semibold text-zinc-800">
              Repository Name
            </label>
            <input
              id="gh-repo"
              type="text"
              value={repoSlug}
              onChange={(e) => setRepoSlug(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-zinc-200 px-3 font-mono text-sm"
            />
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-950 text-zinc-100">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5 text-xs text-zinc-400">
            <span className="font-mono">Terminal / Command Prompt</span>
            <button
              type="button"
              onClick={() => copyText('git', gitCommands)}
              className="inline-flex items-center gap-1.5 rounded-md bg-zinc-800 px-3 py-1.5 font-sans text-xs font-medium text-white hover:bg-zinc-700 cursor-pointer"
            >
              {copiedKey === 'git' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Commands</span>
                </>
              )}
            </button>
          </div>
          <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed">
            <code>{gitCommands}</code>
          </pre>
        </div>
      </section>

      {/* Step 3: Free Hosting Comparison */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <p className="text-xs font-medium text-zinc-500">Step 3 · Free Hosting</p>
        <h2 className="mt-1 font-serif text-2xl font-semibold text-zinc-950">
          GitHub Pages vs Netlify vs Vercel (Recommended: Netlify)
        </h2>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500">
                <th className="py-3 pr-4">Platform</th>
                <th className="py-3 pr-4">Beginner Setup</th>
                <th className="py-3 pr-4">Custom Domain</th>
                <th className="py-3 pr-4">Free SSL / HTTPS</th>
                <th className="py-3">Speed in India</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 text-zinc-700">
              <tr className="bg-zinc-50/70">
                <td className="py-3.5 pr-4 font-semibold text-zinc-950">
                  Netlify (Recommended)
                </td>
                <td className="py-3.5 pr-4">Easiest — 3 clicks from GitHub</td>
                <td className="py-3.5 pr-4">Free, clear DNS wizard</td>
                <td className="py-3.5 pr-4">Automatic Let’s Encrypt</td>
                <td className="py-3.5">Fast global CDN (Mumbai/Singapore PoPs)</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-semibold text-zinc-900">Vercel</td>
                <td className="py-3.5 pr-4">Very easy (auto-detects static)</td>
                <td className="py-3.5 pr-4">Free, fast verification</td>
                <td className="py-3.5 pr-4">Automatic HTTPS</td>
                <td className="py-3.5">Very fast (Mumbai edge node)</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-semibold text-zinc-900">GitHub Pages</td>
                <td className="py-3.5 pr-4">Moderate (requires 4 A records)</td>
                <td className="py-3.5 pr-4">Free (public repo required)</td>
                <td className="py-3.5 pr-4">Free (sometimes slower to issue)</td>
                <td className="py-3.5">Good via Fastly CDN</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-sm text-zinc-600">
          <strong>Why Netlify for beginners:</strong> Log in at app.netlify.com with GitHub
          → click <strong>Add new site</strong> → <strong>Import an existing project</strong>{' '}
          → choose <code className="font-mono text-xs">{repoSlug}</code> → leave Build
          command blank, set Publish directory to <code className="font-mono text-xs">.</code>{' '}
          → click <strong>Deploy</strong>.
        </p>
      </section>

      {/* Step 4: GoDaddy Custom Domain DNS Table */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-6 sm:p-8">
        <p className="text-xs font-medium text-zinc-500">
          Step 4 · Connect GoDaddy Domain ({cleanDomain})
        </p>
        <h2 className="mt-1 font-serif text-2xl font-semibold text-zinc-950">
          Exact DNS Records for {cleanDomain}
        </h2>
        <p className="mt-1.5 text-sm text-zinc-600">
          First add <strong className="font-mono text-zinc-900">{cleanDomain}</strong> in
          Netlify under <strong>Domain management → Add a domain</strong>. Then open{' '}
          <strong>GoDaddy → My Products → DNS</strong> and add these two records:
        </p>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-xs font-semibold text-zinc-500">
                <th className="py-3 pr-4">Type</th>
                <th className="py-3 pr-4">Name / Host</th>
                <th className="py-3 pr-4">Value / Points To</th>
                <th className="py-3">TTL</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-200 font-mono text-xs text-zinc-800">
              <tr>
                <td className="py-3.5 pr-4 font-semibold">A</td>
                <td className="py-3.5 pr-4">@</td>
                <td className="py-3.5 pr-4">75.2.60.5</td>
                <td className="py-3.5">600 seconds (or Default)</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 font-semibold">CNAME</td>
                <td className="py-3.5 pr-4">www</td>
                <td className="py-3.5 pr-4">{netlifyTarget}</td>
                <td className="py-3.5">600 seconds (or Default)</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-5 grid gap-4 text-sm text-zinc-600 md:grid-cols-2">
          <div className="rounded-xl bg-zinc-50 p-4">
            <h3 className="font-semibold text-zinc-900">
              Which Default GoDaddy Records to Delete
            </h3>
            <p className="mt-1.5 leading-relaxed">
              Delete GoDaddy’s default <strong>A record</strong> pointing to{' '}
              <code className="font-mono text-xs">Parked</code> and any existing{' '}
              <strong>CNAME</strong> for <code className="font-mono text-xs">www</code>{' '}
              pointing to <code className="font-mono text-xs">@</code>. Leave all{' '}
              <code className="font-mono text-xs">NS</code>,{' '}
              <code className="font-mono text-xs">SOA</code>, and email{' '}
              <code className="font-mono text-xs">MX</code> records untouched.
            </p>
          </div>
          <div className="rounded-xl bg-zinc-50 p-4">
            <h3 className="font-semibold text-zinc-900">
              DNS Propagation &amp; Free HTTPS Check
            </h3>
            <p className="mt-1.5 leading-relaxed">
              DNS propagation is the time it takes internet directories worldwide to learn
              your domain’s new address — usually <strong>15–60 minutes</strong> (rarely up
              to 24 hours). Once active, return to Netlify →{' '}
              <strong>HTTPS → Verify DNS configuration</strong> so the padlock icon turns on
              automatically.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

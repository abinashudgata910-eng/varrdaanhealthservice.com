import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PRODUCTS, DEFAULT_STORE_CONFIG } from '../data/defaultStore';
import {
  createStaticSiteZipBytes,
  generateProjectBriefMarkdown,
  generateStaticSiteFiles,
} from './staticSiteGenerator';

test('generateStaticSiteFiles produces all required static files with SEO and custom store data', () => {
  const customStore = {
    ...DEFAULT_STORE_CONFIG,
    name: 'Kashi Brass House',
    upiId: 'kashibrass@okicici',
    domain: 'kashibrass.in',
    whatsappNumber: '919988776655',
  };

  const files = generateStaticSiteFiles(customStore, DEFAULT_PRODUCTS);
  const paths = files.map((f) => f.path);

  const expected = [
    'PROJECT_BRIEF.md',
    'index.html',
    'shop.html',
    'product.html',
    'cart.html',
    'about.html',
    'contact.html',
    'css/style.css',
    'js/products.js',
    'js/main.js',
    'README.md',
    '.gitignore',
  ];

  for (const requiredPath of expected) {
    assert.ok(paths.includes(requiredPath), `Missing expected static file: ${requiredPath}`);
  }

  // Every HTML file must have SEO title, meta description, and Open Graph tags
  const htmlFiles = files.filter((f) => f.language === 'html');
  assert.equal(htmlFiles.length, 6);
  for (const page of htmlFiles) {
    assert.match(page.content, /<title>.*Kashi Brass House<\/title>/);
    assert.match(page.content, /<meta name="description"/);
    assert.match(page.content, /<meta property="og:title"/);
    assert.match(page.content, /wa\.me\/919988776655/);
  }

  const productsJs = files.find((f) => f.path === 'js/products.js')!;
  assert.match(productsJs.content, /kashibrass@okicici/);
  assert.match(productsJs.content, /Bagru Indigo Block-Print Runner/);

  const brief = generateProjectBriefMarkdown(customStore, DEFAULT_PRODUCTS);
  assert.match(brief, /# PROJECT BRIEF — Kashi Brass House/);
  assert.match(brief, /kashibrass\.in/);
});

test('createStaticSiteZipBytes outputs a valid PKZIP header and EOCD signature', () => {
  const files = generateStaticSiteFiles(DEFAULT_STORE_CONFIG, DEFAULT_PRODUCTS);
  const zipBytes = createStaticSiteZipBytes(files);

  // Local file header magic PK\x03\x04
  assert.equal(zipBytes[0], 0x50);
  assert.equal(zipBytes[1], 0x4b);
  assert.equal(zipBytes[2], 0x03);
  assert.equal(zipBytes[3], 0x04);

  // End of central directory magic PK\x05\x06 at length - 22
  const eocdOffset = zipBytes.length - 22;
  assert.equal(zipBytes[eocdOffset], 0x50);
  assert.equal(zipBytes[eocdOffset + 1], 0x4b);
  assert.equal(zipBytes[eocdOffset + 2], 0x05);
  assert.equal(zipBytes[eocdOffset + 3], 0x06);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
const sw = fs.readFileSync('sw.js', 'utf8');

test('la page principale contient un script JavaScript embarqué', () => {
  assert.match(html, /<script>[\\s\\S]*?<\\/script>/);
});

test('la base locale conserve les stores et ajoute le journal', () => {
  assert.match(html, /const DB_VERSION = 2;/);
  assert.match(html, /'auditLogs'/);
  assert.match(html, /if\\(!d\\.objectStoreNames\\.contains\\(name\\)\\)/);
});

test('le parcours serveur transmet les commandes sans validation du directeur', () => {
  assert.match(html, /Transmettre à la cuisine/);
  assert.match(html, /Commande transmise à la cuisine/);
  assert.match(html, /currentUser\\.role!=='server'&&currentUser\\.role!=='director'/);
});

test('les commandes ouvertes de la même table sont regroupées', () => {
  assert.match(html, /const openOrders=/);
  assert.match(html, /oldOrder\\.tableAccountId!==tableAccountId/);
  assert.match(html, /reste global/);
});

test('la cuisine et la caisse disposent des actions de suivi', () => {
  assert.match(html, /data-kitchen/);
  assert.match(html, /data-pay/);
  assert.match(html, /Paiement encaissé/);
});

test('le manifeste PWA est configuré pour une installation', () => {
  assert.equal(manifest.name, 'VORAK — BON GOÛT');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
});

test('le service worker met en cache les fichiers essentiels', () => {
  assert.match(sw, /addAll\\(ASSETS\\)/);
  assert.match(sw, /self\\.clients\\.claim/);
});

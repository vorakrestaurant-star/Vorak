const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const manifest = JSON.parse(fs.readFileSync('manifest.webmanifest', 'utf8'));
const sw = fs.readFileSync('sw.js', 'utf8');

test('la page principale contient un script JavaScript embarqué', () => {
  assert.ok(html.includes('<script>') && html.includes('</script>'));
});

test('la base locale conserve les stores et ajoute le journal', () => {
  assert.ok(html.includes('const DB_VERSION = 2;'));
  assert.ok(html.includes("'auditLogs'"));
  assert.ok(html.includes('if(!d.objectStoreNames.contains(name))'));
});

test('le serveur peut transmettre les commandes directement à la cuisine', () => {
  assert.ok(html.includes('Transmettre à la cuisine'));
  assert.ok(html.includes('Commande transmise à la cuisine'));
  assert.ok(html.includes("currentUser.role!=='server'&&currentUser.role!=='director'"));
});

test('les anciennes commandes ouvertes sont rattachées au compte partagé', () => {
  assert.ok(html.includes('const openOrders='));
  assert.ok(html.includes('oldOrder.tableAccountId!==tableAccountId'));
  assert.ok(html.includes('reste global'));
});

test('la cuisine et la caisse disposent des actions de suivi', () => {
  assert.ok(html.includes('data-kitchen'));
  assert.ok(html.includes('data-pay'));
  assert.ok(html.includes('Paiement encaissé'));
});

test('le manifeste PWA est configuré pour une installation', () => {
  assert.equal(manifest.name, 'VORAK — BON GOÛT');
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.some(icon => icon.sizes === '192x192'));
  assert.ok(manifest.icons.some(icon => icon.sizes === '512x512'));
});

test('le service worker met en cache les fichiers essentiels', () => {
  assert.ok(sw.includes('addAll(ASSETS)'));
  assert.ok(sw.includes('self.clients.claim'));
  assert.ok(sw.includes('vorak-shell-v052'));
});

test('les tables sont suivies et ne sont libérées qu’après paiement complet', () => {
  assert.ok(html.includes('id="tablesScreen"'));
  assert.ok(html.includes('Libérer la table'));
  assert.ok(html.includes("record.status='free'"));
});

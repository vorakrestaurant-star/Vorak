const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const files = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/sw.js': ['sw.js', 'text/javascript'],
  '/icon-192.png': ['icon-192.png', 'image/png'],
  '/icon-512.png': ['icon-512.png', 'image/png']
};

(async () => {
  const server = http.createServer((req, res) => {
    const item = files[new URL(req.url, 'http://localhost').pathname];
    if (!item) { res.writeHead(404); res.end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': item[1], 'Cache-Control': 'no-store' });
    res.end(fs.readFileSync(path.join(process.cwd(), item[0])));
  });
  await new Promise(resolve => server.listen(4173, '0.0.0.0', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.goto('http://localhost:4173/');
    await page.locator('#setupScreen').waitFor({ state: 'visible' });

    await page.locator('#adminName').fill('Directeur Test');
    await page.locator('#setupPin').fill('1234');
    await page.locator('#setupPin2').fill('1234');
    await page.locator('#createAdmin').click();
    await page.locator('#loginScreen').waitFor({ state: 'visible' });
    await page.locator('#loginPin').fill('1234');
    await page.locator('#loginButton').click();
    await page.locator('#dashboardScreen').waitFor({ state: 'visible' });

    await page.locator('[data-module="menu"]').click();
    await page.locator('#newCategoryName').fill('Plats');
    await page.locator('#addCategory').click();
    await page.locator('#productName').fill('Riz test');
    await page.locator('#productPrice').fill('1500');
    await page.locator('#productForm button[type="submit"]').click();
    await page.locator('#productList').getByText('Riz test').waitFor();
    await page.locator('#menuBack').click();

    const employees = [
      { name: 'Serveur Test', role: 'server', pin: '2222' },
      { name: 'Cuisinier Test', role: 'cook', pin: '3333' },
      { name: 'Caissier Test', role: 'cashier', pin: '4444' }
    ];
    await page.locator('[data-module="staff"]').click();
    for (const employee of employees) {
      await page.locator('#addStaffButton').click();
      await page.locator('#staffName').fill(employee.name);
      await page.locator('#staffRole').selectOption(employee.role);
      await page.locator('#staffPin').fill(employee.pin);
      await page.locator('#staffPin2').fill(employee.pin);
      await page.locator('#staffForm button[type="submit"]').click();
      await page.locator('#staffModal').waitFor({ state: 'hidden' });
    }
    await page.locator('#backDashboard').click();

    async function login(name, pin) {
      if (await page.locator('#ordersScreen').isVisible()) await page.locator('#ordersBack').click();
      if (await page.locator('#cashScreen').isVisible()) await page.locator('#cashBack').click();
      if (await page.locator('#menuScreen').isVisible()) await page.locator('#menuBack').click();
      if (await page.locator('#staffScreen').isVisible()) await page.locator('#backDashboard').click();
      await page.locator('#logoutButton').waitFor({ state: 'visible' });
      await page.locator('#logoutButton').click();
      await page.waitForFunction(label => [...document.querySelectorAll('#loginUser option')].some(option => option.textContent.trim() === label), name);
      await page.locator('#loginUser').selectOption({ label: name });
      await page.locator('#loginPin').fill(pin);
      await page.locator('#loginButton').click();
      await page.locator('#dashboardScreen').waitFor({ state: 'visible' });
    }

    await login('Serveur Test — Serveur', '2222');
    await page.locator('[data-module="orders"]').click();
    const productId = await page.locator('#orderProduct option').nth(1).getAttribute('value');
    for (let i = 0; i < 2; i++) {
      await page.locator('#orderProduct').selectOption(productId);
      await page.locator('#addOrderItem').click();
      await page.locator('#sendOrder').click();
    }
    await page.locator('#ordersList').getByText('Compte de table : 2 commande(s)').first().waitFor();
    await page.locator('#ordersBack').click();
    await page.locator('[data-module="tables"]').click();
    await page.locator('#tablesGrid').getByText('Table 1').waitFor();
    console.log('TABLES GRID DEBUG:', await page.locator('#tablesGrid').innerText());
    const tableRowsDebug = await page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => { const req = indexedDB.open('VORAK_LOCAL_DB', 2); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      const rows = await new Promise((resolve, reject) => { const req = db.transaction('tables', 'readonly').objectStore('tables').getAll(); req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });
      db.close(); return rows;
    });
    console.log('TABLES DB DEBUG:', JSON.stringify(tableRowsDebug));
    await page.locator('#tablesGrid .ordercard').first().getByText('Occupée').waitFor();
    await page.locator('#tablesBack').click();

    await login('Cuisinier Test — Cuisinier', '3333');
    await page.locator('[data-module="orders"]').click();
    for (let i = 0; i < 2; i++) {
      await page.locator('[data-kitchen="preparing"]').first().click();
      await page.locator('[data-kitchen="ready"]').first().click();
    }

    await login('Caissier Test — Caissier', '4444');
    await page.locator('[data-module="orders"]').click();
    const payments = ['500', 'cash', '1000', 'tmoney', '1500', 'flooz'];
    page.on('dialog', dialog => dialog.accept(payments.shift()));
    await page.locator('[data-pay]').first().click();
    await page.locator('[data-pay]').first().click();
    await page.locator('[data-pay]').first().click();
    await page.locator('#ordersList').getByText('reste global : 0 FCFA').first().waitFor();
    await page.locator('[data-release-table]').first().waitFor();
    await page.locator('[data-release-table]').first().click();
    await page.waitForFunction(() => document.querySelectorAll('[data-release-table]').length === 0);

    await login('Serveur Test — Serveur', '2222');
    await page.locator('[data-module="orders"]').click();
    await page.locator('#orderProduct').selectOption(productId);
    await page.locator('#addOrderItem').click();
    await page.locator('#sendOrder').click();
    await page.locator('#ordersList').getByText('Compte de table : 1 commande(s)').waitFor();

    await login('Caissier Test — Caissier', '4444');
    await page.locator('[data-module="cash"]').click();
    await page.locator('#saleChannel').selectOption('table');
    await page.locator('#saleTable').selectOption('2');
    await page.locator('#saleProduct').selectOption(productId);
    await page.locator('#addSaleItem').click();
    await page.locator('#paymentAmount').fill('0');
    await page.locator('#saveSale').click();
    await page.locator('#cashMessage').getByText('Commande enregistrée.').waitFor();
    await page.locator('#cashBack').click();
    await page.locator('[data-module="tables"]').click();
    await page.locator('#tablesGrid').getByText('Table 2').waitFor();
    await page.locator('#tablesGrid .ordercard').nth(1).getByText('Occupée').waitFor();
    await page.locator('#tablesBack').click();

    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 10000 });
    await context.setOffline(true);
    await page.reload();
    await page.locator('#loginScreen').waitFor();
    await page.waitForFunction(() => document.querySelectorAll('#loginUser option').length >= 4);
    await context.setOffline(false);

    console.log('VORAK E2E OK: configuration, menu, profils, commandes, cuisine, paiements, clôture, réouverture, ventes caisse-table et accès hors ligne.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

// Verificação ponta a ponta da UI: coleta real, modal de detalhe e export CSV.
// Uso: node tests/test-ui.mjs   (exige server.mjs rodando em 127.0.0.1:3789)
import { chromium } from 'playwright-core';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = 'http://127.0.0.1:3789';

const browser = await chromium.launch({ headless: true, executablePath: CHROME });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const erros = [];
page.on('pageerror', (e) => erros.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error') erros.push(`console: ${m.text().slice(0, 200)}`); });

let jobId = null;
page.on('response', async (r) => {
  if (r.url().endsWith('/api/jobs') && r.request().method() === 'POST' && r.status() === 202) {
    try { jobId = (await r.json()).jobId; } catch { /* ignore */ }
  }
});

await page.goto(BASE, { waitUntil: 'networkidle', timeout: 30000 });
await page.fill('#nicho', 'autopeças');
await page.fill('#cidade', 'Pouso Alegre MG');
await page.fill('#limite', '2');
await page.getByRole('button', { name: 'COLETAR' }).click();

const prazo = Date.now() + 240000;
let concluiu = false;
while (Date.now() < prazo) {
  concluiu = await page.evaluate(() => /concluído:/i.test(document.body.innerText));
  if (concluiu) break;
  await page.waitForTimeout(3000);
}

const linhas = await page.evaluate(() =>
  Array.from(document.querySelectorAll('tbody tr')).map((r) => r.innerText.replace(/\s+/g, ' ').trim())
);
const kpis = await page.evaluate(() => {
  const txt = document.body.innerText;
  return {
    vistos: (txt.match(/VISTOS\s+(\d+)/) || [])[1],
    cards: (txt.match(/CARDS\s+(\d+)/) || [])[1],
    aprovados: (txt.match(/APROVADOS\s+(\d+)/) || [])[1],
  };
});

console.log('[ui] jobId =', jobId);
console.log('[ui] KPIs =', JSON.stringify(kpis));
linhas.forEach((l, i) => console.log(`[ui] linha ${i + 1}: ${l}`));

if (!concluiu || linhas.length === 0) {
  console.log('[ui] FALHA: coleta não concluiu ou tabela vazia');
  await browser.close();
  process.exit(1);
}

// Cabeçalho: categoria e presença precisam estar preenchidos (contrato normalizado)
const algumaCategoria = await page.evaluate(() =>
  Array.from(document.querySelectorAll('tbody tr')).some((r) => (r.children[1]?.textContent ?? '').trim().length > 0)
);
const algumaPresenca = await page.evaluate(() =>
  Array.from(document.querySelectorAll('tbody tr')).some((r) => (r.children[6]?.textContent ?? '').trim().length > 0)
);
console.log('[ui] categoria preenchida =', algumaCategoria, '| presença preenchida =', algumaPresenca);

// Modal de detalhe
await page.locator('tbody tr').first().click();
await page.waitForTimeout(600);
const modal = await page.evaluate(() => {
  const el = document.querySelector('.fixed.inset-0');
  return el ? el.innerText.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
});
console.log('[ui] modal =', modal ? 'ABERTO' : 'AUSENTE');
await page.screenshot({ path: 'tests/ui-detalhe.png' });
await page.keyboard.press('Escape');
await page.waitForTimeout(300);

// Export CSV do job concluído
let csvOk = false;
if (jobId) {
  const res = await page.request.get(`${BASE}/api/jobs/${jobId}/export.csv`);
  const corpo = await res.text();
  const primeiraLinha = corpo.split('\n')[0].trim();
  csvOk = res.status() === 200 && primeiraLinha.includes('nome_empresa') && corpo.length > 200;
  console.log('[ui] export.csv =', res.status(), '| cabeçalho =', primeiraLinha.slice(0, 80));
}

console.log('[ui] erros console/rede =', erros.length ? erros.join(' | ') : 'nenhum');
await browser.close();

const ok = concluiu && linhas.length > 0 && algumaCategoria && algumaPresenca && csvOk && erros.length === 0;
console.log(ok ? 'RESULTADO: SUCESSO' : 'RESULTADO: FALHA');
process.exit(ok ? 0 : 1);

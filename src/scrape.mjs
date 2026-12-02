// Loop real do Google Maps, adaptado do motor original para retorno em memoria.
// Nenhum arquivo e gravado e nada e escrito em console: progresso via onProgress.

import { chromium } from 'playwright-core';
import { limpo, norm, processarRegistro } from './core.mjs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

async function launch(progress) {
  const base = {
    headless: true,
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled']
  };
  try {
    return await chromium.launch({ ...base, executablePath: CHROME });
  } catch (e) {
    progress('resumo', `[launch] executablePath falhou (${String(e.message).split('\n')[0]}); tentando channel:chrome`);
    return await chromium.launch({ ...base, channel: 'chrome' });
  }
}

async function obterCards(page) {
  await page.locator('a.hfpxzc').first().waitFor({ state: 'attached', timeout: 20000 });
  return page.locator('a.hfpxzc');
}

async function rolarAteLimite(page, limite) {
  let estabilizou = 0;
  for (let i = 0; i < 10; i++) {
    const qtd = await page.locator('a.hfpxzc').count();
    if (qtd >= limite) return qtd;
    const antes = qtd;
    await page.evaluate(() => {
      const f = document.querySelector('[role="feed"]') || document.scrollingElement;
      if (f) f.scrollTop = f.scrollHeight;
    });
    try {
      await page.waitForFunction((n) => document.querySelectorAll('a.hfpxzc').length > n, antes, { timeout: 2500 });
    } catch {
      estabilizou++;
      if (estabilizou >= 2) break;
    }
  }
  return page.locator('a.hfpxzc').count();
}

async function aceitarConsentimento(page) {
  for (const txt of ['Aceito', 'Aceitar', 'I agree', 'Accept all']) {
    const b = page.getByRole('button', { name: txt, exact: false });
    if (await b.count()) {
      try { await b.first().click({ timeout: 1500 }); return true; } catch { /* segue */ }
    }
  }
  return false;
}

async function extrairPainel(page) {
  return page.evaluate(() => {
    const heads = [...document.querySelectorAll('h1')]
      .map((el) => ({ el, t: (el.innerText || '').trim() }))
      .filter((x) => x.t.length > 1 && !/^(Resultados|Results|Explorar|Explore|Patrocinado|Sponsored|Anúncio|Carregando|Loading)/i.test(x.t));
    const h = heads.length ? heads[heads.length - 1].el : null;
    const markers = [
      'button[aria-label^="Endereço"]', 'a[href^="tel:"]', 'button[aria-label^="Telefone"]',
      'a[aria-label^="Website"]', 'button.DkEaL', 'div[data-review-id]'
    ];
    let root = document.body;
    let p = h;
    for (let i = 0; i < 12 && p; i++) {
      if (markers.filter((s) => p.querySelector(s)).length >= 2) { root = p; break; }
      p = p.parentElement;
    }
    const text = root.innerText || '';
    const q = (sels) => {
      for (const s of sels) { const el = root.querySelector(s); if (el) return el; }
      return null;
    };
    const attr = (el, a) => (el ? el.getAttribute(a) || '' : '');
    const txt = (el) => (el ? (el.innerText || el.textContent || '') : '');

    const cat = q(['button.DkEaL', 'button[aria-label*="categoria" i]', 'button[aria-label*="Categoria" i]']);
    const addrBtn = q(['button[aria-label^="Endereço:" i]', 'button[aria-label*="Endereço" i]']);
    const telBtn = q(['button[aria-label^="Telefone:" i]', 'button[aria-label*="Telefone" i]']);
    const telLink = q(['a[href^="tel:"]']);
    const siteLink = q(['a[aria-label^="Website:" i]', 'a[aria-label*="Website" i]']);
    const waLink = q(['a[href*="whatsapp.com/send" i]', 'a[href*="wa.me" i]', 'a[href*="api.whatsapp.com" i]']);
    const igLink = q(['a[href*="instagram.com" i]']);

    let endereco = attr(addrBtn, 'aria-label').replace(/^Endereço:\s*/i, '').trim();
    if (!endereco) endereco = txt(addrBtn).trim();
    let telefone = attr(telBtn, 'aria-label').replace(/^Telefone:\s*/i, '').trim();
    if (!telefone && telLink) {
      telefone = txt(telLink).trim() || decodeURIComponent(attr(telLink, 'href').replace(/^tel:/, '')).trim();
    }
    let site = attr(siteLink, 'href').trim();
    if (!site) {
      const links = [...root.querySelectorAll('a[href^="http"]')]
        .map((a) => attr(a, 'href'))
        .find((u) => !/google\.|g\.co\/|maps\.app\.goo\.gl|support\.google/i.test(u));
      site = links || '';
    }
    const whatsappRaw = waLink ? attr(waLink, 'href') : '';
    const instagramRaw = igLink ? attr(igLink, 'href') : '';

    const mRating = text.match(/([0-5][.,]\d)\s*\((\d[\d.,]*)\)/);
    const mNota = mRating || text.match(/([0-5][.,]\d)/);
    const mQtd = mRating ? null : text.match(/\((\d[\d.,]*)\)/);

    const reviewEls = [...root.querySelectorAll('div[data-review-id]')];
    let reviews = reviewEls.map((e) => (e.innerText || '').trim()).filter((t) => t.length > 8);
    if (!reviews.length) {
      const ini = text.indexOf('Avaliações');
      const fim = ini >= 0 ? text.indexOf('Mais avaliações', ini) : -1;
      if (ini >= 0) reviews = [text.slice(ini + 'Avaliações'.length, fim >= 0 ? fim : ini + 4000).trim()].filter(Boolean);
    }

    return {
      nome: txt(h).trim(),
      categoria: txt(cat).trim(),
      endereco,
      telefone,
      site,
      whatsappRaw,
      instagramRaw,
      nota: mNota ? mNota[1] : '',
      qtd: mRating ? mRating[2] : mQtd ? mQtd[1] : '',
      reviews: reviews.slice(0, 20),
      responde: /Resposta do proprietário/i.test(text),
      paginaUrl: location.href
    };
  });
}

export async function coletar({ nicho, cidade, limite, onProgress = () => {} }) {
  const query = `${nicho} ${cidade}`;
  const url = `https://www.google.com/maps/search/${encodeURIComponent(query)}?hl=pt-BR`;
  const aprovados = [];
  let totalCards = 0;
  let descartados = 0;

  const progress = (tipo, mensagem, vistos = 0) => {
    onProgress({
      tipo,
      cards: totalCards,
      vistos,
      aprovados: aprovados.length,
      descartados,
      mensagem
    });
  };

  progress('resumo', `[inicio] query="${query}" limite=${limite} url=${url}`);

  let browser;
  let context;
  try {
    browser = await launch(progress);
    context = await browser.newContext({
      locale: 'pt-BR',
      viewport: { width: 1440, height: 1000 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
    });
    const page = await context.newPage();

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await aceitarConsentimento(page);
    await obterCards(page);
    totalCards = await rolarAteLimite(page, limite);
    progress('feed', `[feed] cards=${totalCards}`, 0);

    const vistos = new Set();
    const vistosRegistros = new Set();
    const maxTentativas = Math.min(Math.max(limite * 2, totalCards), 30);
    let i = 0;
    while (aprovados.length < limite && i < maxTentativas) {
      try {
        // O Maps reescreve o historico; goBack() retorna a about:blank.
        // Navegacao explicita a URL de busca e o caminho confiavel para alcancar o proximo card.
        if (i > 0) {
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await obterCards(page);
        }
        if (await page.locator('a.hfpxzc').count() <= i) await rolarAteLimite(page, i + 1);
        if (await page.locator('a.hfpxzc').count() <= i) {
          progress('resumo', `[card ${i + 1}] sem card disponivel; encerrando coleta`, i);
          break;
        }
        const card = page.locator('a.hfpxzc').nth(i);
        const esperado = limpo(await card.getAttribute('aria-label'));
        const href = await card.getAttribute('href');
        const chave = href || esperado;
        if (vistos.has(chave)) {
          progress('card', `[card ${i + 1}] duplicata ignorada pelo href: ${esperado}`, i + 1);
          i++;
          continue;
        }
        vistos.add(chave);
        await card.click({ timeout: 10000 });
        // O feed tem h1 "Resultados" e o painel mostra "Patrocinado" enquanto carrega.
        // Sincronizar com o rotulo do card clicado antes de ler o endereco.
        const sincronizado = await page.waitForFunction((exp) => {
          const n = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
          const a = n(exp);
          return [...document.querySelectorAll('h1')]
            .map((h) => (h.innerText || '').trim())
            .some((t) => { const b = n(t); return b.length > 1 && (b.includes(a) || a.includes(b)); });
        }, esperado, { timeout: 20000 }).then(() => true).catch(() => false);
        if (!sincronizado) progress('card', `[card ${i + 1}] aviso: h1 nao corresponde ao rotulo do card (${esperado})`, i + 1);
        await page.waitForFunction(() => !!document.querySelector('button[aria-label^="Endereço"]'), null, { timeout: 20000 }).catch(() => {});
        const raw = await extrairPainel(page);
        // O painel repete o mesmo bloco de avaliacao em mais de um no; deduplicar antes de contar.
        raw.reviews = [...new Set(raw.reviews.map((t) => limpo(t)).filter((t) => t.length > 8))].slice(0, 20);
        if (!raw.nome) {
          descartados++;
          progress('card', `[card ${i + 1}] sem nome; descartado`, i + 1);
        } else {
          const processado = await processarRegistro(raw);
          const r = processado.registro;
          const temContato = Boolean(r.telefone || r.whatsapp || r.instagram);
          if (!temContato) {
            descartados++;
            progress('card', `[card ${i + 1}] descartado sem telefone/whatsapp/instagram: ${r.nome_empresa || raw.nome || '(sem nome)'}`, i + 1);
          } else {
            const chaveRegistro = `${norm(r.nome_empresa)}|${r.telefone}`;
            if (vistosRegistros.has(chaveRegistro)) {
              progress('card', `[card ${i + 1}] duplicata ignorada pelo registro: ${r.nome_empresa}`, i + 1);
            } else {
              vistosRegistros.add(chaveRegistro);
              aprovados.push({ ...r, evidencias: processado.evidencias });
              progress('card', `[card ${i + 1}] aprovado: ${r.nome_empresa || raw.nome} | telefone=${Boolean(r.telefone)} whatsapp=${Boolean(r.whatsapp)} instagram=${Boolean(r.instagram)}`, i + 1);
            }
          }
        }
      } catch (e) {
        descartados++;
        progress('card', `[card ${i + 1}] falha: ${String(e.message).split('\n')[0]}`, i + 1);
      }
      // Nenhum clique em links externos: o proximo card e alcancado reabrindo a busca.
      i++;
    }
  } finally {
    if (context) {
      try { await context.close(); } catch { /* segue para fechar o browser */ }
    }
    if (browser) await browser.close();
  }

  const timestamp = new Date().toISOString();
  progress('resumo', `[fim] aprovados=${aprovados.length} descartados=${descartados}`, aprovados.length + descartados);

  // `registros`: 16 colunas, sem evidencias (como no CSV). `aprovados`: mesmo
  // conteudo com `evidencias` (como no JSON gerado pelo CLI original).
  return {
    query,
    totalCards,
    descartados,
    registros: aprovados.map(({ evidencias, ...r }) => r),
    aprovados,
    timestamp
  };
}

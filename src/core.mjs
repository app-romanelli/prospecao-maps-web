// Logica extraida do motor original (local-maps-prospector/collector.mjs).
// Sem escrita em disco e sem console: usavel pelo CLI, worker e testes.
// Unico I/O de rede: instagramDoSite(), restrito a URLs publicas.

import { lookup as dnsLookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';

const FIELDS = [
  'nome_empresa', 'endereco_completo', 'bairro', 'nota_google', 'numero_avaliacoes',
  'telefone', 'whatsapp', 'instagram', 'site_oficial', 'tipo_negocio',
  'publico_alvo_aparente', 'pontos_fortes', 'pontos_fracos',
  'nivel_presenca_digital', 'responde_avaliacoes', 'gancho_abordagem'
];

const POSITIVOS = ['atendimento', 'excelente', 'otimo', 'otima', 'qualidade', 'rapidez', 'rapido', 'recomendo', 'preco', 'pontual', 'gostei', 'simpatico', 'educado', 'organizado', 'limpo', 'eficiente', 'melhor', 'bom', 'boa'];
const NEGATIVOS = [
  'demora', 'demorou', 'ruim', 'pessimo', 'caro', 'atraso', 'falta', 'problema', 'dificil',
  'lento', 'fechado', 'erro', 'grosso', 'descuido', 'reclamacao', 'nao resolveram',
  'horrivel', 'terrivel', 'decepcionado', 'insatisfeito', 'insatisfacao', 'ninguem',
  'nunca', 'deixaram', 'espera', 'minutos', 'atrasou', 'atrasado', 'descaso', 'errado',
  'erraram', 'cobraram', 'falha', 'vagaroso', 'nao atenderam'
];
// Um termo negativo intenso invalida o uso da avaliacao como elogio, mesmo que
// a mesma frase contenha palavras positivas soltas (ex.: "pessimo atendimento ... muito melhor").
const NEGATIVOS_INTENSOS = ['pessimo', 'horrivel', 'terrivel', 'ruim', 'decepcionado', 'insatisfeito', 'insatisfacao', 'descaso'];

const norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const limpo = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

function slug(s) {
  return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sem-nome';
}

function bairroDoEndereco(endereco) {
  const a = limpo(endereco).replace(/^Endereço:\s*/i, '');
  let m = a.match(/-\s*([^,]+?),\s*[^,]+?\s-\s*[A-Z]{2}/);
  if (!m) m = a.match(/,\s*([^,]+?),\s*[^,]+?\s-\s*[A-Z]{2}/);
  if (!m) m = a.match(/-\s*([^,]+?),\s*[^,]+$/);
  return m ? limpo(m[1]) : 'Não informado';
}

function wordRe(termo) {
  const esc = norm(termo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`\\b${esc}\\b`, 'g');
}

function contarTermos(reviews, lexico) {
  const texto = norm(reviews.join(' '));
  return lexico
    .map((termo) => ({ termo, n: (texto.match(wordRe(termo)) || []).length }))
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n);
}

function densidade(texto, lexico) {
  return lexico.reduce((total, termo) => total + ((texto.match(wordRe(termo)) || []).length), 0);
}

// Contagem por termo unico: cada palavra do lexico conta no maximo uma vez por avaliacao.
function termosPresentes(texto, lexico) {
  const nt = norm(texto);
  return lexico.filter((termo) => wordRe(termo).test(nt)).length;
}

function polaridade(texto, lexico, oposto) {
  return termosPresentes(texto, lexico) - termosPresentes(texto, oposto);
}

function avaliacoesElegiveis(reviews, lexico, oposto) {
  return reviews.filter((t) => {
    const nt = norm(t);
    if (lexico === POSITIVOS && NEGATIVOS_INTENSOS.some((x) => wordRe(x).test(nt))) return false;
    return polaridade(t, lexico, oposto) > 0;
  });
}

function trechos(reviews, lexico, oposto, max = 2) {
  const candidatos = [];
  reviews.forEach((r, idx) => {
    const t = limpo(r);
    if (!t || t.length < 8) return;
    const nt = norm(t);
    const alvo = densidade(nt, lexico);
    if (!alvo) return;
    // Termo oposto so desempata; nunca elimina um trecho real.
    const contra = densidade(nt, oposto);
    candidatos.push({ texto: t.length > 160 ? `${t.slice(0, 157)}...` : t, alvo, contra, idx });
  });
  candidatos.sort((a, b) => b.alvo - a.alvo || a.contra - b.contra || a.idx - b.idx);
  const found = [];
  for (const c of candidatos) {
    if (found.includes(c.texto)) continue;
    found.push(`"${c.texto}"`);
    if (found.length >= max) break;
  }
  return found;
}

function limparReview(t) {
  const s = limpo(t)
    .replace(/[\uE000-\uF8FF\u2605\u2606\u2B50]/gu, ' ') // glifos de estrela/interface do Maps
    .replace(/\bGostei\b/giu, ' ')
    .replace(/\bCompartilhar\b/giu, ' ')
    .replace(/\bNOVA\b/giu, ' ')
    .replace(/\bEditado\b/giu, ' ')
    .replace(/\bLocal Guide\b/giu, ' ')
    .replace(/\d+\s*avalia(?:ções|oes|ção|cao)\s*(?:·|\|)?\s*(?:\d+\s*fotos?)?/giu, ' ');
  const marcador = /(?:hoje|ontem|\d+\s*(?:minutos?|horas?|dias?|semanas?|m[eê]s|meses|anos?)\s*atr[aá]s|uma\s+(?:semana|hora|dia|noite)\s*atr[aá]s|um\s+(?:m[eê]s|ano)\s*atr[aá]s)/iu.exec(s);
  if (!marcador) return limpo(s);
  return limpo(s.slice(marcador.index + marcador[0].length));
}

function resumoLexico(reviews, lexico, oposto = []) {
  // So avaliacoes com polaridade positiva para este lexico entram na coluna.
  const elegiveis = avaliacoesElegiveis(reviews, lexico, oposto);
  const hits = contarTermos(elegiveis, lexico);
  if (!hits.length || !elegiveis.length) return 'Sem menções suficientes nas avaliações analisadas';
  const contagens = hits.slice(0, 5).map((h) => `${h.termo} (${h.n})`).join('; ');
  const ev = trechos(elegiveis, lexico, oposto);
  return ev.length ? `${contagens} — evidências: ${ev.join(' ')}` : contagens;
}

function nivelPresenca(r) {
  let n = 0;
  if (r.site_oficial) n += 2;
  if (r.instagram) n += 1;
  if (r.whatsapp) n += 1;
  const nota = Number.parseFloat(String(r.nota_google).replace(',', '.'));
  if (Number.isFinite(nota) && nota >= 4.5) n += 1;
  const qtd = Number.parseInt(String(r.numero_avaliacoes).replace(/\./g, ''), 10);
  if (Number.isFinite(qtd) && qtd >= 100) n += 1;
  if (r.responde_avaliacoes === 'Sim') n += 1;
  return n <= 1 ? 'Fraco' : n <= 4 ? 'Médio' : 'Forte';
}

function publicoAlvo(categoria, reviews) {
  const sinais = contarTermos(reviews, [...POSITIVOS, ...NEGATIVOS]).slice(0, 3).map((x) => x.termo);
  const cat = limpo(categoria) || 'Não informado';
  let alvo = 'clientes da região que buscam o serviço oferecido';
  const c = norm(cat);
  if (c.includes('autopeca') || c.includes('peca') || c.includes('mecanica')) alvo = 'motoristas e oficinas mecânicas em busca de peças e serviço rápido';
  else if (c.includes('restaurante') || c.includes('lanchonete') || c.includes('cafe') || c.includes('pizzaria')) alvo = 'moradores e trabalhadores da região em busca de alimentação';
  else if (c.includes('clinica') || c.includes('dentista') || c.includes('medico') || c.includes('saude')) alvo = 'pacientes da região em busca de atendimento de saúde';
  else if (c.includes('loja') || c.includes('supermercado') || c.includes('mercearia')) alvo = 'compradores locais em busca de produtos e atendimento';
  const s = sinais.length ? sinais.join(', ') : 'sem sinais nas avaliações';
  return `Inferido (categoria: ${cat}; sinais: ${s}): ${alvo}`;
}

function gancho(r) {
  const gaps = [];
  if (!r.site_oficial) gaps.push('sem site próprio (landing page e GBP)');
  if (!r.instagram) gaps.push('sem Instagram (gestão de Instagram)');
  if (r.responde_avaliacoes !== 'Sim') gaps.push('sem respostas do proprietário (gestão de reputação)');
  const nota = Number.parseFloat(String(r.nota_google).replace(',', '.'));
  if (Number.isFinite(nota) && nota < 4.5) gaps.push('nota abaixo de 4,5 (recuperação de reputação)');
  if (!gaps.length) return 'Sem gaps detectados nos dados analisados: manter presença digital já verificada.';
  return `Gaps verificados: ${gaps.join('; ')}.`;
}

// MW-05: `site` vem do painel do Maps (terceiro). Nunca buscar alvo interno,
// inclusive depois de redirect ou via DNS rebinding. Nicho/cidade nao entram aqui.
const MAX_HTML_INSTAGRAM = 1024 * 1024;

function ipv4Publico(host) {
  const m = String(host).match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b, c] = m.slice(1).map(Number);
  if (m.slice(1).map(Number).some((n) => n > 255)) return false;
  if (a === 0 || a === 127) return false;                        // 0.0.0.0/8 e loopback
  if (a === 10) return false;                                    // RFC1918
  if (a === 172 && b >= 16 && b <= 31) return false;             // RFC1918
  if (a === 192 && b === 168) return false;                      // RFC1918
  if (a === 169 && b === 254) return false;                      // link-local
  if (a === 100 && b >= 64 && b <= 127) return false;            // CGNAT
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false; // reservado/documentacao
  if (a === 198 && (b === 18 || b === 19)) return false;         // benchmarking
  if (a === 198 && b === 51 && c === 100) return false;          // documentacao
  if (a === 203 && b === 0 && c === 113) return false;           // documentacao
  if (a >= 224) return false;                                    // multicast/reservado
  return true;
}

function ipv6Publico(host) {
  let h = String(host).toLowerCase();
  try {
    h = new URL(`http://[${h}]/`).hostname.replace(/^\[|\]$/g, '').toLowerCase();
  } catch {
    return false;
  }
  if (h === '::' || h === '::1') return false;
  const mapped = h.match(/^::ffff:(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (mapped) return ipv4Publico(mapped[1]);
  // Formas que embutem IPv4 (compat, translated, NAT64, Teredo) sao depreciadas
  // e nao devem ser usadas para furar a barreira: rejeite todas, mesmo com IPv4 publico.
  if (/^::(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/.test(h)) return false; // ::127.0.0.1
  if (/^::[0-9a-f]{1,4}(?::[0-9a-f]{1,4})?$/.test(h)) return false;      // ::7f00:1
  if (h.startsWith('::ffff:0:')) return false;                          // ::ffff:0:0/96
  if (h.startsWith('64:ff9b:')) return false;                            // NAT64
  if (h.startsWith('2001:0:')) return false;                             // Teredo
  const mappedHex = h.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (mappedHex) {
    const hi = Number.parseInt(mappedHex[1], 16);
    const lo = Number.parseInt(mappedHex[2], 16);
    return ipv4Publico(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
  }
  if (/^f[cd][0-9a-f]{2}:/.test(h)) return false; // fc00::/7
  if (/^fe[89ab][0-9a-f]:/.test(h)) return false; // fe80::/10
  if (h.startsWith('2001:db8:')) return false;    // documentacao
  return true;
}

function hostPublico(hostRaw) {
  const h = String(hostRaw).replace(/^\[|\]$/g, '').toLowerCase();
  if (!h || h === 'localhost' || h.endsWith('.localhost')) return false;
  if (h.endsWith('.local') || h.endsWith('.internal') || h.endsWith('.home.arpa')) return false;
  if (/^[0-9]+$/.test(h) || /^0x[0-9a-f]+$/i.test(h)) return false; // IP decimal/hex abreviado
  if (/^(127\.|10\.|0\.|169\.254\.|192\.168\.)/.test(h)) return false;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(h)) return false;
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(h)) return false;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return ipv4Publico(h);
  if (h.includes(':')) return ipv6Publico(h);
  return true; // hostname publico: validado novamente no DNS antes da conexao
}

function urlPublicaSegura(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  if (u.username || u.password) return null; // credenciais embutidas
  return hostPublico(u.hostname) ? u : null;
}

async function ipFixoSeguro(hostRaw) {
  const host = String(hostRaw).replace(/^\[|\]$/g, '').toLowerCase();
  let entradas;
  try {
    entradas = await dnsLookup(host, { all: true, verbatim: true });
  } catch {
    return null;
  }
  if (!Array.isArray(entradas) || !entradas.length) return null;
  // Se qualquer resposta DNS apontar para rede interna, falhe fechado.
  if (!entradas.every((e) => (e.family === 4 ? ipv4Publico(e.address) : ipv6Publico(e.address)))) return null;
  return entradas[0];
}

function buscarHtmlPublico(alvo) {
  return new Promise((resolve) => {
    let ip;
    ipFixoSeguro(alvo.hostname)
      .then((achado) => {
        if (!achado) {
          resolve(null);
          return;
        }
        ip = achado;
        const client = alvo.protocol === 'https:' ? httpsRequest : httpRequest;
        const req = client(alvo, {
          method: 'GET',
          // Conexao usa o IP validado: DNS nao pode mudar entre checagem e connect.
          lookup: (_hostname, _options, cb) => cb(null, ip.address, ip.family),
          headers: {
            'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120 Safari/537.36',
            accept: 'text/html,application/xhtml+xml'
          }
        }, (res) => {
          const status = res.statusCode || 0;
          if (status >= 300 && status < 400) {
            res.resume();
            resolve({ redirect: res.headers.location || null });
            return;
          }
          if (status < 200 || status >= 300) {
            res.resume();
            resolve({ html: null });
            return;
          }
          const partes = [];
          let bytes = 0;
          res.on('data', (parte) => {
            bytes += parte.length;
            if (bytes > MAX_HTML_INSTAGRAM) {
              req.destroy();
              resolve({ html: null });
              return;
            }
            partes.push(parte);
          });
          res.on('end', () => resolve({ html: Buffer.concat(partes).toString('utf8') }));
          res.on('error', () => resolve({ html: null }));
        });
        req.setTimeout(8000, () => req.destroy());
        req.on('error', () => resolve({ html: null }));
        req.end();
      })
      .catch(() => resolve(null));
  });
}

async function instagramDoSite(site) {
  let alvo = urlPublicaSegura(site);
  if (!alvo) return null;
  for (let saltos = 0; saltos <= 2; saltos++) {
    const resposta = await buscarHtmlPublico(alvo);
    if (!resposta) return null;
    if (resposta.redirect) {
      const destino = urlPublicaSegura(new URL(resposta.redirect, alvo).href);
      if (!destino) return null;
      alvo = destino;
      continue;
    }
    if (!resposta.html) return null;
    const re = /https?:\/\/(?:www\.)?instagram\.com\/([A-Za-z0-9._]+)\/?/gi;
    let m;
    while ((m = re.exec(resposta.html))) {
      const perfil = m[1];
      if (/^(p|reel|reels|explore|stories|tv)$/i.test(perfil)) continue;
      return { url: `https://www.instagram.com/${perfil}/`, origem: site };
    }
    return null;
  }
  return null;
}

function digitsDeWhatsapp(raw) {
  if (!raw) return '';
  const m = raw.match(/phone=([+\d\s()-]+)/i) || raw.match(/(?:wa\.me|whatsapp\.com\/send|api\.whatsapp\.com)\/?(?:\?phone=)?([+\d\s()-]+)/i);
  if (!m) return '';
  const digits = m[1].replace(/\D/g, '');
  return digits.length >= 8 ? `https://wa.me/${digits}` : '';
}

async function processarRegistro(raw) {
  const revisoes = raw.reviews.map(limparReview).filter((t) => t.length > 8);
  const evidencias = {
    pagina_maps: raw.paginaUrl,
    contatos: {},
    avaliacoes: revisoes.map((t) => t.slice(0, 300))
  };
  if (raw.telefone) evidencias.contatos.telefone = [raw.paginaUrl];
  if (raw.whatsappRaw) evidencias.contatos.whatsapp = [raw.whatsappRaw];
  if (raw.site) evidencias.contatos.site = [raw.site];

  let instagram = '';
  if (raw.instagramRaw) {
    instagram = `https://www.instagram.com/${(raw.instagramRaw.match(/instagram\.com\/([A-Za-z0-9._]+)/i) || [])[1] || ''}/`.replace(/\/$/, '/');
    evidencias.contatos.instagram = [raw.instagramRaw];
  } else {
    const achado = await instagramDoSite(raw.site);
    if (achado) {
      instagram = achado.url;
      evidencias.contatos.instagram = [achado.origem];
    }
  }

  const r = {
    nome_empresa: limpo(raw.nome),
    endereco_completo: limpo(raw.endereco),
    bairro: bairroDoEndereco(raw.endereco),
    nota_google: limpo(raw.nota) || 'Não informado',
    numero_avaliacoes: limpo(raw.qtd) || 'Não informado',
    telefone: limpo(raw.telefone),
    whatsapp: digitsDeWhatsapp(raw.whatsappRaw),
    instagram,
    site_oficial: limpo(raw.site),
    tipo_negocio: limpo(raw.categoria),
    publico_alvo_aparente: '',
    pontos_fortes: '',
    pontos_fracos: '',
    nivel_presenca_digital: '',
    responde_avaliacoes: raw.responde ? 'Sim' : 'Não',
    gancho_abordagem: ''
  };
  r.publico_alvo_aparente = publicoAlvo(r.tipo_negocio, revisoes);
  r.pontos_fortes = resumoLexico(revisoes, POSITIVOS, NEGATIVOS);
  r.pontos_fracos = resumoLexico(revisoes, NEGATIVOS, POSITIVOS);
  r.nivel_presenca_digital = nivelPresenca(r);
  r.gancho_abordagem = gancho(r);
  return { registro: r, evidencias };
}

function csvField(v) {
  let s = String(v ?? '');
  // MW-01: Excel/Sheets tratam = + - @ no inicio da celula como formula.
  // O prefixo ' neutraliza apenas esses casos; numeros, notas e telefones seguem intactos.
  if (/^[=+\-@]/.test(s.trim())) s = `'${s}`;
  return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function gerarCsv(registros) {
  const linhas = [FIELDS.join(';')];
  for (const r of registros) linhas.push(FIELDS.map((f) => csvField(r[f])).join(';'));
  return `\uFEFF${linhas.join('\r\n')}\r\n`;
}

function md(s) {
  return String(s ?? '').replace(/\r?\n/g, ' ').replace(/\|/g, '\\|');
}

function tabelaMarkdown(registros) {
  const head = `| ${FIELDS.join(' | ')} |`;
  const sep = `| ${FIELDS.map(() => '---').join(' | ')} |`;
  const rows = registros.map((r) => `| ${FIELDS.map((f) => md(r[f])).join(' | ')} |`);
  return [head, sep, ...rows].join('\n');
}

export {
  FIELDS, POSITIVOS, NEGATIVOS, NEGATIVOS_INTENSOS,
  norm, limpo, slug, bairroDoEndereco, wordRe, contarTermos, densidade,
  termosPresentes, polaridade, avaliacoesElegiveis, trechos, limparReview,
  resumoLexico, nivelPresenca, publicoAlvo, gancho, instagramDoSite, urlPublicaSegura,
  digitsDeWhatsapp, processarRegistro, csvField, gerarCsv, md, tabelaMarkdown
};

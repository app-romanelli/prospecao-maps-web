import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bairroDoEndereco, digitsDeWhatsapp, processarRegistro, nivelPresenca, gerarCsv, instagramDoSite, urlPublicaSegura } from '../src/core.mjs';

// Fixture de parsing apenas. Nunca usada como saida do coletor.
const enderecoReal = 'R. Cel. Joaquim Roberto Duarte, 403 - Maria Franco, Pouso Alegre - MG, 37553-533';
assert.equal(bairroDoEndereco(enderecoReal), 'Maria Franco');
assert.equal(bairroDoEndereco('Rua sem referencia'), 'Não informado');
assert.equal(digitsDeWhatsapp('https://api.whatsapp.com/send?phone=553598468848&text=oi'), 'https://wa.me/553598468848');
assert.equal(digitsDeWhatsapp(''), '');

const raw = {
  nome: 'Estabelecimento de teste de parsing',
  categoria: 'Loja de autopeças',
  endereco: enderecoReal,
  telefone: '(35) 3423-8355',
  site: '',
  whatsappRaw: 'https://api.whatsapp.com/send?phone=553598468848',
  instagramRaw: '',
  nota: '4,3',
  qtd: '599',
  reviews: [
    'Ótimo atendimento e rapidez na entrega',
    'Kellerson Silva 1 avaliação       uma semana atrás NOVA Experiência horrível , agendei pra fazer manutenção no meu carro ... 19:00 ... não havia feito nada',
    'Alexandre Souzag · 30 avaliações · 10 fotos       um mês atrás Me deixaram no telefone mais de 10 minutos',
    'Ninguém atendi o telefone, liguei varias vezes e não consegui contato',
    'Ana Souza · 18 avaliações um ano atrás Péssimo atendimento.. para mim não tem avaliação...0 no atendimento 😔..perdi meu tempo em ir lá ..por isso vou comprar no mercado livre... muito melhor..',
    'Resposta do proprietário: obrigado pelo retorno'
  ],
  responde: true,
  paginaUrl: 'https://www.google.com/maps/place/fixture-local'
};
const { registro, evidencias } = await processarRegistro(raw);
assert.equal(registro.bairro, 'Maria Franco');
assert.equal(registro.nota_google, '4,3');
assert.equal(registro.numero_avaliacoes, '599');
assert.equal(registro.whatsapp, 'https://wa.me/553598468848');
assert.equal(registro.responde_avaliacoes, 'Sim');
assert.equal(nivelPresenca(registro), 'Médio');
assert.match(registro.pontos_fortes, /atendimento \(1\)/);

// Negativos reais precisam aparecer, com trechos limpos (sem metadados do avaliador).
assert.doesNotMatch(registro.pontos_fracos, /Sem menções suficientes/);
assert.match(registro.pontos_fracos, /horrivel \(1\)/);
assert.match(registro.pontos_fracos, /deixaram \(1\)/);
assert.match(registro.pontos_fracos, /minutos \(1\)/);
assert.match(registro.pontos_fracos, /ninguem \(1\)/);
assert.doesNotMatch(registro.pontos_fracos, /Kellerson|Alexandre|uma semana atrás|um mês atrás|NOVA/);
assert.match(registro.pontos_fracos, /"Experiência horrível/);
assert.match(registro.pontos_fracos, /"Me deixaram no telefone mais de 10 minutos"/);
assert.ok(evidencias.avaliacoes.some((t) => t.startsWith('Me deixaram no telefone')));

// Polaridade: avaliacao negativa nunca pode virar elogio, nem elogio virar reclamacao.
assert.doesNotMatch(registro.pontos_fortes, /Péssimo atendimento/);
assert.doesNotMatch(registro.pontos_fortes, /Experiência horrível/);
assert.doesNotMatch(registro.pontos_fracos, /ótimo atendimento/i);

assert.ok(registro.publico_alvo_aparente.startsWith('Inferido (categoria: Loja de autopeças;'));
assert.match(registro.gancho_abordagem, /sem site próprio/);
assert.match(registro.gancho_abordagem, /sem Instagram/);
assert.doesNotMatch(registro.gancho_abordagem, /sem respostas/);
assert.equal(evidencias.contatos.whatsapp[0], raw.whatsappRaw);
const csv = gerarCsv([registro]);
assert.ok(csv.startsWith('\uFEFF'));
assert.ok(csv.includes('\r\n'));
assert.equal(csv.split('\r\n')[0].split(';').length, 16);

// MW-01: valor que comeca com '=' nao pode virar formula ativa na planilha.
const csvFormula = gerarCsv([{ nome_empresa: '=HYPERLINK(1+1)' }]);
const celulaFormula = csvFormula.split('\r\n')[1].split(';')[0];
assert.ok(!celulaFormula.startsWith('='));
assert.ok(celulaFormula.startsWith("'=HYPERLINK(1+1)"));

// MW-01: variantes e valores reais continuam legiveis e intactos.
assert.ok(gerarCsv([{ nome_empresa: '+SOMA(1+1)' }]).split('\r\n')[1].startsWith("'+SOMA"));
assert.ok(gerarCsv([{ nome_empresa: '-CMD' }]).split('\r\n')[1].startsWith("'-CMD"));
assert.ok(gerarCsv([{ nome_empresa: '@SUM' }]).split('\r\n')[1].startsWith("'@SUM"));
assert.ok(gerarCsv([{ nome_empresa: '  =HYPERLINK(1)' }]).split('\r\n')[1].startsWith("'  =HYPERLINK(1)"));
assert.equal(gerarCsv([registro]).split('\r\n')[1].split(';')[3], '4,3');
assert.equal(gerarCsv([registro]).split('\r\n')[1].split(';')[5], '(35) 3423-8355');
assert.ok(gerarCsv([registro]).includes('https://wa.me/553598468848'));

// MW-05: alvos internos sao rejeitados antes de DNS/conexao (sem rede real).
assert.equal(await instagramDoSite('http://127.0.0.1/'), null);
assert.equal(await instagramDoSite('http://0.0.0.0/'), null);

// MW-05: vetores de SSRF bloqueados antes de DNS/conexao; URL publica permitida.
const vetoresInternos = [
  'http://0.0.0.0/',
  'http://[::]/',
  'http://[::1]/',
  'http://[::ffff:127.0.0.1]/',
  'http://[0:0:0:0:0:ffff:7f00:1]/',
  'http://[::127.0.0.1]/',
  'http://[::7f00:1]/',
  'http://[::c0a8:101]/',
  'http://[::ffff:0:7f00:1]/',
  'http://[64:ff9b::7f00:1]/',
  'http://100.64.0.1/',
  'http://2130706433/',
  'http://127.1/',
  'http://10.0.0.5/',
  'http://172.16.0.1/',
  'http://192.168.1.1/',
  'http://169.254.169.254/latest/meta-data/',
  'file:///etc/passwd',
  'http://user:pass@exemplo.com/'
];
for (const vetor of vetoresInternos) {
  assert.equal(urlPublicaSegura(vetor), null, `vetor deveria ser rejeitado: ${vetor}`);
}
assert.equal(urlPublicaSegura('https://example.com/')?.host, 'example.com');

// Contrato do worker sem spawn/coleta real: `coletar` preserva evidencias em
// `aprovados`, e o worker publica esse array como `registros` no evento done.
const fonteScrape = readFileSync(new URL('../src/scrape.mjs', import.meta.url), 'utf8');
const fonteWorker = readFileSync(new URL('../src/worker.mjs', import.meta.url), 'utf8');
assert.match(fonteScrape, /aprovados\.push\(\{[^}]*\bevidencias\s*:[^}]*\}\)/);
assert.match(fonteScrape, /\baprovados,\s*\n\s*timestamp/);
assert.match(fonteWorker, /registros:\s*resultado\.aprovados/);

console.log('test-parsing: 65 assertions OK (fixture usada somente no teste)');

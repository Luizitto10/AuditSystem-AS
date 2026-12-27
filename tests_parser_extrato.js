// harness: carrega as funcoes do importar.html e testa o parser de extrato
const fs=require('fs');
const html=fs.readFileSync('importar.html','utf8');
const blocks=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const src=blocks.reduce((a,b)=>a.length>b.length?a:b);

// stubs do ambiente browser
global.log=()=>{}; global.console.warn=()=>{};
global.document={getElementById:()=>({appendChild(){},scrollTop:0,innerHTML:'',textContent:'',classList:{toggle(){},remove(){},add(){}},addEventListener(){},querySelectorAll:()=>[]}),
  createElement:()=>({style:{},classList:{add(){}},innerHTML:'',appendChild(){},querySelectorAll:()=>[]}),addEventListener(){}};
global.window={}; global.XLSX={read:()=>({}),utils:{sheet_to_json:()=>[]}}; global.crypto={subtle:{digest:async()=>new ArrayBuffer(32)}};
global.pdfjsLib=null; global.fetch=async()=>({json:async()=>({}),status:200});

// remove os binds de DOM do final (dependem de elementos reais)
const cut=src.indexOf("// Bind file inputs");
const code=(cut>0?src.slice(0,cut):src);
eval(code + "\n;global._f={parseSheet,extrairLinhasExt,bE,normHdr,isColVal,num,isD,shortHash};");
const F=global._f;

let pass=0, fail=0;
function t(nome, cond, extra){ if(cond){pass++;console.log('  PASS  '+nome);} else {fail++;console.log('  FAIL  '+nome+(extra!==undefined?'  -> '+JSON.stringify(extra):''));} }

// ---------- Layout Itau conforme handoff secao 4 ----------
const itau = [
  ['Extrato Conta Corrente',null,null,null,null,null],
  ['Atualização:','28/08/2026',null,null,null,null],
  ['Nome:','ATACADAO CENTRO',null,null,null,null],
  [null,null,null,null,null,null],
  ['Conta:','0098977-6',null,null,null,null],
  [null,null,null,null,null,null],[null,null,null,null,null,null],
  [null,null,null,null,null,null],[null,null,null,null,null,null],
  ['Data','Lançamento','Razão Social','CPF/CNPJ','Valor (R$)','Saldo (R$)'],
  ['01/07/2026','SALDO ANTERIOR',null,null,null,'1.000,00'],
  ['01/07/2026','RECEBIMENTO REDE','REDECARD S.A.','01.425.787/0001-04','12.345,67','13.345,67'],
  ['01/07/2026','PIX RECEBIDO ALELO S01/07','ALELO SA','04.740.876/0001-25','556,27','13.901,94'],
  ['02/07/2026','PAGTO FORNECEDOR','ACME LTDA','11.111.111/0001-11','-2.000,00','11.901,94'],
];
let r = F.parseSheet(itau,'Extrato');
t('layout Itau padrao extrai 3 lancamentos', r.length===3, r.length);
t('  ignora SALDO ANTERIOR', !r.some(x=>/SALDO/i.test(x.descricao)));
t('  valor positivo correto', r[0] && r[0].valor===12345.67, r[0]&&r[0].valor);
t('  debito fica negativo', r[2] && r[2].valor===-2000, r[2]&&r[2].valor);
t('  data ISO', r[0] && r[0].data==='2026-07-01', r[0]&&r[0].data);
t('  razao social capturada', r[0] && r[0].razao_social==='REDECARD S.A.', r[0]&&r[0].razao_social);

// ---------- Regressao: rotulo de valor com variacoes (o que quebrava antes) ----------
function comHeader(h){ const m=itau.map(x=>x.slice()); m[9]=h; return m; }
const variacoes = {
  'Valor  (R$) (espaco duplo)' : ['Data','Lançamento','Razão Social','CPF/CNPJ','Valor  (R$)','Saldo (R$)'],
  'Valor (NBSP)'               : ['Data','Lançamento','Razão Social','CPF/CNPJ','Valor\u00A0(R$)','Saldo (R$)'],
  'VALOR R$ maiusculo'         : ['Data','Lançamento','Razão Social','CPF/CNPJ','VALOR R$','SALDO R$'],
  'Valor da Transacao'         : ['Data','Lançamento','Razão Social','CPF/CNPJ','Valor da Transação','Saldo'],
  'sem acento (Lancamento)'    : ['Data','Lancamento','Razao Social','CPF/CNPJ','Valor (R$)','Saldo (R$)'],
};
for(const [nome,h] of Object.entries(variacoes)){
  const rr=F.parseSheet(comHeader(h),'Extrato');
  t('variacao de cabecalho: '+nome, rr.length===3, rr.length);
}

// ---------- Layout com colunas Debito/Credito separadas ----------
const debcred=[
  ['Data','Histórico','Débito','Crédito'],
  ['05/07/2026','RECEBIMENTO REDE',null,'500,00'],
  ['05/07/2026','TARIFA','30,00',null],
];
r=F.parseSheet(debcred,'x');
t('layout debito/credito', r.length===2 && r[0].valor===500 && r[1].valor===-30, r.map(x=>x.valor));

// ---------- Sem coluna de valor: deve retornar 0, nao lixo ----------
const semValor=[['Data','Lançamento','Saldo (R$)'],['01/07/2026','ALGO','10,00']];
t('sem coluna de valor -> 0 linhas', F.parseSheet(semValor,'x').length===0);

// ---------- FITID deterministico (bug #5) ----------
const txs=[{data:'2026-07-07',descricao:'PIX RECEBIDO ALELO',valor:556.27,fitid:null},
           {data:'2026-07-07',descricao:'RECEBIMENTOS 0423',valor:36.27,fitid:null}];
global.CONTAS_POR_NUM={'0098977-6':'conta-uuid'}; global.CONTAS={};
const a=F.bE(txs,'X','0098977-6').rows.map(x=>x.fitid);
// mesmo extrato reimportado com uma linha NOVA no topo
const txs2=[{data:'2026-07-06',descricao:'LANCAMENTO NOVO',valor:1,fitid:null}].concat(txs);
const b=F.bE(txs2,'X','0098977-6').rows.map(x=>x.fitid);
t('fitid estavel apos linha extra no topo', a.every(x=>b.includes(x)), {antes:a,depois:b});
// lancamentos genuinamente identicos no mesmo dia continuam distintos
const dup=[{data:'2026-07-07',descricao:'IGUAL',valor:10,fitid:null},{data:'2026-07-07',descricao:'IGUAL',valor:10,fitid:null}];
const d=F.bE(dup,'X','0098977-6').rows.map(x=>x.fitid);
t('lancamentos identicos no mesmo dia nao colapsam', d[0]!==d[1] && d.length===2, d);

// ---------- num() com NBSP ----------
t('num() lida com NBSP', F.num('1.234,56\u00A0')===1234.56, F.num('1.234,56\u00A0'));

console.log('\n'+pass+' passaram, '+fail+' falharam');
process.exit(fail?1:0);

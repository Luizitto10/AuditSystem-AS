// ==== UPCARD: DATA carregado via fetch em fn_dashboard_data ====
const SUPA_URL="https://YOUR_PROJECT.supabase.co";
const SUPA_KEY="YOUR_SUPABASE_ANON_KEY";
// Sanitiza CNPJ_ID: aceita "ALL" ou UUID; qualquer outra coisa cai no default
(function(){
  var raw = localStorage.getItem("cav_cnpj_id");
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (raw !== "ALL" && !UUID_RE.test(raw||'')) {
    console.warn("[boot] cav_cnpj_id invalido:", raw, "resetando p/ Atacadao");
    localStorage.setItem("cav_cnpj_id","aab4bcc3-9fae-4100-952b-cc10589e5941");
  }
})();
const CNPJ_ID = (localStorage.getItem("cav_cnpj_id") || "aab4bcc3-9fae-4100-952b-cc10589e5941");
// Ano do periodo carregado. Definido por seletor.js; fallback = ano corrente.
// Nunca literal: com ano fixo o dashboard zera na virada do ano.
const ANO_ATIVO = (typeof window.CAV_ANO === "number" && window.CAV_ANO > 2000) ? window.CAV_ANO : new Date().getFullYear();
const ANO_AB = String(ANO_ATIVO).slice(2);
const CAV_ALL_IDS_CSV = "aab4bcc3-9fae-4100-952b-cc10589e5941,5bf2f77d-40c7-4515-b0a1-307759fc0729,c890e331-9dc4-415d-94a0-0a1692e706e8,c7f0ff5b-65d1-4abc-8229-3e9f2fad307d";
const CNPJ_FILTER = (CNPJ_ID === "ALL") ? ("cnpj_id=in.("+CAV_ALL_IDS_CSV+")") : ("cnpj_id=eq."+CNPJ_ID);
let DATA = (window.__DATA_DEFAULT__ || {});
;const COLORS = {Rede:"#E8922A",PIX:"#32B68D",Voucher:"#9333EA"};
const BAND_COLORS = {Mastercard:"#EB001B",Visa:"#1A1F71",Elo:"#FFCB05",Amex:"#006FCF",Hipercard:"#B22222",PIX:"#32B68D",Pluxee:"#2563EB",Ticket:"#9333EA",VR:"#0E7A6E",Alelo:"#16A34A",Diners:"#005C9D",Cabal:"#FF6B35",Outros:"#94A3B8"};
const MOD_COLORS = ["#E8922A","#1B3A5C","#32B68D","#9333EA","#16A34A","#DC2626","#F59E0B","#2563EB"];
const MES_LBL = {1:"Janeiro",2:"Fevereiro",3:"MarÃ§o",4:"Abril",5:"Maio",6:"Junho",7:"Julho",8:"Agosto",9:"Setembro",10:"Outubro",11:"Novembro",12:"Dezembro"};
const MES_ABR = {1:"Jan",2:"Fev",3:"Mar",4:"Abr",5:"Mai",6:"Jun",7:"Jul",8:"Ago",9:"Set",10:"Out",11:"Nov",12:"Dez"};
const DOW_LBL = ["Domingo","Segunda","TerÃ§a","Quarta","Quinta","Sexta","SÃ¡bado"];
const DOW_ABR = ["Dom","Seg","Ter","Qua","Qui","Sex","SÃ¡b"];

const brl = v => "R$ " + (v||0).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2});
const brlK = v => { const x=Math.abs(v||0); if(x>=1000000) return "R$ "+(v/1000000).toFixed(2)+"M"; if(x>=1000) return "R$ "+(v/1000).toFixed(1)+"k"; return brl(v);};
const num = v => (v||0).toLocaleString("pt-BR");
const pct = v => (v||0).toFixed(2).replace(".",",")+"%";
const fdate = s => { if(!s)return "â€”"; const d=String(s).slice(0,10); const [y,m,da]=d.split("-"); return da+"/"+m+"/"+y; };
const escAttr = s => String(s).replace(/'/g,"\'");

// === FILTROS INDEPENDENTES POR PÃGINA ===
const pageFilters = {
  dashboard:    {mi:1, mf:12, tipo:"venda"},
  painel:       {mi:1, mf:12, tipo:"venda", mesAtivo:5},
  dre:          {mi:1, mf:12, tipo:"venda"},
  indicadores:  {mi:1, mf:12, tipo:"venda"},
  previsao:     {di:null, df:null},
  antecipacoes: {},
  bancario:     {mi:1, mf:12, status:"todos", categoria:"todas"},
  taxas:        {mi:1, mf:12, bandeira:"todas"},
  maquininhas:  {status:"todas", modelo:"todos"},
  adquirentes:  {mi:1, mf:12, adq:"todas"},
  book:         {mes:5, ano:null},   // ano resolvido em runtime (ANO_ATIVO)
};

let renderedPages = {};
let currentPage = "dashboard";
const charts = {};
function destroyChart(id){if(charts[id]){try{charts[id].destroy();}catch(e){}delete charts[id];}}
function makeChart(id,type,data,options={}){destroyChart(id);const ctx=document.getElementById(id);if(!ctx)return null;charts[id]=new Chart(ctx,{type,data,options});return charts[id];}


function pf(page){ return pageFilters[page] || {}; }
function getMonthRangeP(page){ const f=pf(page); return {mi:Math.min(f.mi,f.mf), mf:Math.max(f.mi,f.mf)};}
function getTipoP(page){ return pf(page).tipo || "caixa";}
function activeViewP(page){ return DATA[getTipoP(page)] || DATA.caixa;}
function filterSerieP(page, serie){ const r=getMonthRangeP(page); return serie.filter(s=>s.mes>=r.mi&&s.mes<=r.mf);}
function tabRangeP(page){ const r=getMonthRangeP(page); return MES_LBL[r.mi]+"/"+ANO_AB+(r.mi!==r.mf?" â†’ "+MES_LBL[r.mf]+"/"+ANO_AB:"");}
function filtroHashP(page){ return page + "|" + JSON.stringify(pf(page));}

function onFilterChange(page){
  delete renderedPages[page];
  render(page);
}




// === Helper: pega filtro de adquirente para filtrar dados ===
function applyAdqFilter(items, adq, keyName){
  if(!adq || adq==="todas") return items;
  const k = keyName || "nome";
  if(adq==="Rede") return items.filter(x=>x[k]==="Rede");
  if(adq==="PIX") return items.filter(x=>x[k]==="PIX" || (x.modalidade_norm||"").includes("PIX"));
  if(adq==="Voucher") return items.filter(x=>x[k]==="Voucher" || (x.modalidade_norm||"").startsWith("Voucher"));
  return items.filter(x=>x[k]===adq);
}

// === aggFiltered renomeado para usar pÃ¡gina ===
function aggFilteredP(page){
  const f = pf(page);
  const v = DATA[f.tipo || "caixa"] || DATA.caixa;
  const range = {mi:Math.min(f.mi,f.mf), mf:Math.max(f.mi,f.mf)};
  const meses = Object.keys(v.mensal).filter(m=>{
    const mn = parseInt(m.split("-")[1]);
    return mn>=range.mi && mn<=range.mf;
  });
  const agg = {
    qtd:0, bruto:0, liquido:0, taxa:0,
    status: {recebido:{qtd:0,bruto:0}, recebido_pix:{qtd:0,bruto:0}, recebido_voucher:{qtd:0,bruto:0}, em_previsao:{qtd:0,bruto:0}, alerta:{qtd:0,bruto:0}},
    modalidades: {}, bandeiras: {}, adquirentes: {}
  };
  meses.forEach(m=>{
    const md = v.mensal[m];
    if(!md) return;
    agg.qtd += md.qtd; agg.bruto += md.bruto; agg.liquido += md.liquido; agg.taxa += md.taxa;
    Object.keys(md.status||{}).forEach(s=>{agg.status[s].qtd += md.status[s].qtd; agg.status[s].bruto += md.status[s].bruto;});
    (md.modalidades||[]).forEach(mm=>{ if(!agg.modalidades[mm.nome])agg.modalidades[mm.nome]={nome:mm.nome,qtd:0,bruto:0,liquido:0,taxa:0}; agg.modalidades[mm.nome].qtd+=mm.qtd; agg.modalidades[mm.nome].bruto+=mm.bruto; agg.modalidades[mm.nome].liquido+=mm.liquido; agg.modalidades[mm.nome].taxa+=mm.taxa; });
    (md.bandeiras||[]).forEach(bb=>{ if(!agg.bandeiras[bb.nome])agg.bandeiras[bb.nome]={nome:bb.nome,qtd:0,bruto:0,liquido:0,taxa:0}; agg.bandeiras[bb.nome].qtd+=bb.qtd; agg.bandeiras[bb.nome].bruto+=bb.bruto; agg.bandeiras[bb.nome].liquido+=bb.liquido; agg.bandeiras[bb.nome].taxa+=bb.taxa; });
    (md.adquirentes||[]).forEach(aa=>{ if(!agg.adquirentes[aa.nome])agg.adquirentes[aa.nome]={nome:aa.nome,qtd:0,bruto:0,liquido:0,taxa:0}; agg.adquirentes[aa.nome].qtd+=aa.qtd; agg.adquirentes[aa.nome].bruto+=aa.bruto; agg.adquirentes[aa.nome].liquido+=aa.liquido; agg.adquirentes[aa.nome].taxa+=aa.taxa; });
  });
  agg.modalidades = Object.values(agg.modalidades).sort((a,b)=>b.bruto-a.bruto).map(m=>({...m, mdr_pct: m.bruto?m.taxa/m.bruto*100:0, ticket_medio: m.qtd?m.bruto/m.qtd:0, share_pct: agg.bruto?m.bruto/agg.bruto*100:0}));
  agg.bandeiras = Object.values(agg.bandeiras).sort((a,b)=>b.bruto-a.bruto).map(b=>({...b, mdr_pct: b.bruto?b.taxa/b.bruto*100:0}));
  agg.adquirentes = Object.values(agg.adquirentes).sort((a,b)=>b.bruto-a.bruto).map(a=>({...a, mdr_pct: a.bruto?a.taxa/a.bruto*100:0}));
  agg.serieFilt = v.serie.filter(s=>s.mes>=range.mi && s.mes<=range.mf);
  agg.mensalArr = meses.map(m=>({mes:m, ...v.mensal[m]}));
  agg.range = range;
  agg.meses = meses;
  return agg;
}

// Compatibilidade â€” funÃ§Ãµes antigas viram wrappers
function activeView(){ return activeViewP(currentPage);}
function getMonthRange(){ return getMonthRangeP(currentPage);}
function filterSerie(s){ return filterSerieP(currentPage, s);}
function filtroHash(){ return filtroHashP(currentPage);}
function aggFiltered(){ return aggFilteredP(currentPage);}

// Helper para gerar barra de filtros de uma pÃ¡gina
function buildFilterBar(page, filters){
  let html = '<div class="fb">';
  filters.forEach(f=>{
    const accentCls = f.accent ? ' fg--accent' : '';
    html += '<div class="fg' + accentCls + '"><label>' + f.label + '</label>';
    html += '<select id="' + f.id + '" data-page="' + page + '" data-key="' + f.key + '" onchange="onFilterChangeFor(this.dataset.page,this.dataset.key,this.value)">';
    f.options.forEach(o=>{
      const sel = String(pf(page)[f.key])===String(o.v) ? ' selected' : '';
      html += '<option value="' + o.v + '"' + sel + '>' + o.l + '</option>';
    });
    html += '</select></div>';
  });
  html += '</div>';
  return html;
}

function onFilterChangeFor(page, key, value){
  const v = isNaN(value) || value === "" || ["true","false","todas","todos","caixa","venda"].includes(value) ? value : Number(value);
  pageFilters[page][key] = v;
  delete renderedPages[page];
  render(page);
}

function getMesesList(){
  const m1 = Object.keys((DATA.caixa||{}).mensal||{}).map(m=>parseInt(m.split('-')[1]));
  const m2 = Object.keys((DATA.venda||{}).mensal||{}).map(m=>parseInt(m.split('-')[1]));
  const m3 = ((DATA.faturamento_v2)||[]).map(f=>parseInt((f.mes||'').split('-')[1]));
  const all = [...new Set([...m1,...m2,...m3])].filter(x=>x && !isNaN(x)).sort((a,b)=>a-b);
  return all.length ? all : [1,2,3,4,5,6,7,8,9,10,11,12];
}

function setupPageFilter(page, forceRebuild = false){
  // Para previsao, popular options de data dinamicamente
  if(page === "previsao"){
    const conc = DATA.conciliacao_dias || {};
    const datas = Object.entries(conc).filter(([_,v])=>v.previsto).map(([d])=>d).sort();
    if(datas.length > 0){
      if(!pf("previsao").di) pageFilters.previsao.di = datas[0];
      if(!pf("previsao").df) pageFilters.previsao.df = datas[datas.length-1];
    }
  }

  const meses = getMesesList();
  const mesesOpts = meses.map(m=>({v:m, l:MES_ABR[m]+"/"+ANO_AB}));
  const tipoOpts = [{v:"venda",l:"Data da Venda"}];
  const adqOpts = [{v:"todas",l:"Todas as Adquirentes"},{v:"Rede",l:"Rede"},{v:"PIX",l:"PIX"},{v:"Voucher",l:"Vouchers"},{v:"Alelo",l:"Alelo"},{v:"Pluxee",l:"Pluxee"},{v:"Ticket",l:"Ticket"}];
  const modOpts = [{v:"todas",l:"Todas"},{v:"CrÃ©dito Ã  Vista",l:"CrÃ©dito Ã  Vista"},{v:"DÃ©bito",l:"DÃ©bito"},{v:"PIX",l:"PIX"},{v:"Voucher RefeiÃ§Ã£o",l:"Voucher RefeiÃ§Ã£o"}];
  const statusOpts = [{v:"todos",l:"Todos"},{v:"ok",l:"Conciliados"},{v:"ajuste",l:"Com ajuste"},{v:"divergente",l:"Divergentes"},{v:"sem_deposito",l:"Sem depÃ³sito"}];
  const yearOpts = [{v:ANO_ATIVO,l:String(ANO_ATIVO)}];
  
  const configs = {
    dashboard: [
      {tipo:"sel",label:"Agrupar por",id:"fDashTipo",key:"tipo",accent:true,options:tipoOpts},
      {tipo:"sel",label:"De",id:"fDashMi",key:"mi",options:mesesOpts},
      {tipo:"sel",label:"AtÃ©",id:"fDashMf",key:"mf",options:mesesOpts}
    ],
    painel: [
      {tipo:"sel",label:"Agrupar por",id:"fPainelTipo",key:"tipo",accent:true,options:tipoOpts},
      {tipo:"sel",label:"De",id:"fPainelMi",key:"mi",options:mesesOpts},
      {tipo:"sel",label:"AtÃ©",id:"fPainelMf",key:"mf",options:mesesOpts}
    ],

    dre: [
      {tipo:"sel",label:"Agrupar por",id:"fDreTipo",key:"tipo",accent:true,options:tipoOpts},
      {tipo:"sel",label:"De",id:"fDreMi",key:"mi",options:mesesOpts},
      {tipo:"sel",label:"AtÃ©",id:"fDreMf",key:"mf",options:mesesOpts}
    ],
    indicadores: [
      {tipo:"sel",label:"Agrupar por",id:"fIndTipo",key:"tipo",accent:true,options:tipoOpts},
      {tipo:"sel",label:"De",id:"fIndMi",key:"mi",options:mesesOpts},
      {tipo:"sel",label:"AtÃ©",id:"fIndMf",key:"mf",options:mesesOpts}
    ],
    bancario: [
      {tipo:"sel",label:"De",id:"fBancMi",key:"mi",accent:true,options:mesesOpts},
      {tipo:"sel",label:"AtÃ©",id:"fBancMf",key:"mf",options:mesesOpts},
      {tipo:"sel",label:"Status",id:"fBancStatus",key:"status",options:statusOpts}
    ],
    taxas: [
      {tipo:"sel",label:"CompetÃªncia Inicial",id:"fTaxMi",key:"mi",accent:true,options:mesesOpts},
      {tipo:"sel",label:"CompetÃªncia Final",id:"fTaxMf",key:"mf",options:mesesOpts}
    ],
    adquirentes: [
      {tipo:"sel",label:"Adquirente",id:"fAdqAdq",key:"adq",accent:true,options:adqOpts},
      {tipo:"sel",label:"De",id:"fAdqMi",key:"mi",options:mesesOpts},
      {tipo:"sel",label:"AtÃ©",id:"fAdqMf",key:"mf",options:mesesOpts}
    ],
    previsao: (function(){const conc=DATA.conciliacao_dias||{};const datas=Object.entries(conc).filter(([_,v])=>v.previsto).map(([d])=>d).sort();const opts=datas.map(d=>({v:d,l:d.split("-").reverse().join("/")}));return [{tipo:"sel",label:"De",id:"fPrevDi",key:"di",accent:true,options:opts},{tipo:"sel",label:"AtÃ©",id:"fPrevDf",key:"df",options:opts}];})(),
    book: [
      {tipo:"sel",label:"MÃªs",id:"fBookMes",key:"mes",accent:true,options:mesesOpts.map(m=>({v:m.v,l:MES_LBL[m.v]}))},
      {tipo:"sel",label:"Ano",id:"fBookAno",key:"ano",options:yearOpts}
    ]
  };
  
  const cfg = configs[page];
  if(!cfg) return;
  const container = document.getElementById("filter-"+page);
  if(!container) return;
  const curSelects = container.querySelectorAll("select");
  const isEmptySelect = curSelects.length > 0 && Array.from(curSelects).some(s => s.options.length === 0);
  if(container.dataset.built === "1" && !forceRebuild && !isEmptySelect) return;
  container.innerHTML = buildFilterBar(page, cfg);
  container.dataset.built = "1";
}


// === MODAL: detalhamento de KPI ===
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal();});

function tabRange(){
  const r = getMonthRange();
  return MES_LBL[r.mi]+"/"+ANO_AB+(r.mi!==r.mf?" â†’ "+MES_LBL[r.mf]+"/"+ANO_AB:"");
}

function openKpiDetail(kpiId){
  const a = aggFiltered();
  const v = activeView();
  let title = "", body = "";
  
  if(kpiId==="total"){
    title = "<span>Total Vendido</span><span class='dow'>"+tabRange()+"</span>";
    body = `<div class="desc">Soma do valor bruto de todas as vendas vÃ¡lidas (status aprovada ou pago) no perÃ­odo selecionado, na visÃ£o <strong>${getTipoP(currentPage)==='caixa'?'Data do Caixa':'Data da Venda'}</strong>.</div>
      <div class="modal-kpis">
        <div class="mkpi ok"><div class="mkpi-lab">Total Bruto</div><div class="mkpi-val">${brl(a.bruto)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">TransaÃ§Ãµes</div><div class="mkpi-val">${num(a.qtd)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">Ticket MÃ©dio</div><div class="mkpi-val">${brl(a.qtd?a.bruto/a.qtd:0)}</div></div>
        <div class="mkpi rd"><div class="mkpi-lab">Taxa</div><div class="mkpi-val">${brl(a.taxa)}</div></div>
      </div>
      <h4>Por MÃªs no PerÃ­odo</h4>
      <table><thead><tr><th>MÃªs</th><th class="tr">Qtd</th><th class="tr">Bruto</th><th class="tr">LÃ­quido</th></tr></thead><tbody>
      ${a.mensalArr.map(m=>`<tr><td><strong>${m.mes}</strong></td><td class="tr">${num(m.qtd)}</td><td class="tr"><strong>${brl(m.bruto)}</strong></td><td class="tr">${brl(m.liquido)}</td></tr>`).join("")}
      <tr class="tot"><td><strong>TOTAL</strong></td><td class="tr">${num(a.qtd)}</td><td class="tr">${brl(a.bruto)}</td><td class="tr">${brl(a.liquido)}</td></tr>
      </tbody></table>
      <h4>Por Modalidade</h4>
      <table><thead><tr><th>Modalidade</th><th class="tr">Qtd</th><th class="tr">Bruto</th><th class="tr">Share</th></tr></thead><tbody>
      ${a.modalidades.map(m=>`<tr><td>${m.nome}</td><td class="tr">${num(m.qtd)}</td><td class="tr"><strong>${brl(m.bruto)}</strong></td><td class="tr">${pct(m.share_pct)}</td></tr>`).join("")}
      </tbody></table>`;
  }
  else if(kpiId==="recebido"){
    const range = getMonthRange();
    const fatFilt = DATA.faturamento_v2.filter(f=>{ const mn = parseInt(f.mes.split("-")[1]); return mn>=range.mi && mn<=range.mf; });
    const totalRec = fatFilt.reduce((s,f)=>s+f.ja_recebido,0);
    const totalQtdRec = fatFilt.reduce((s,f)=>s+f.qtd_recebido,0);
    const totalLiq = fatFilt.reduce((s,f)=>s+f.faturamento_liquido,0);
    // Matriz invertida: para cada mÃªs de recebimento, quanto veio de cada competÃªncia
    const rec = DATA.recebimentos_por_mes;
    const mesesRec = Object.keys(rec).filter(m=>{const mn=parseInt(m.split("-")[1]); return mn>=range.mi && mn<=range.mf;}).sort();
    title = "<span>JÃ¡ Recebido â€” Por MÃªs de Recebimento</span><span class='dow'>"+tabRange()+"</span>";
    let invTbl = '';
    if(mesesRec.length){
      invTbl = '<h4>Recebimentos por MÃªs (com origem de cada CompetÃªncia)</h4><div class="desc">Mostra <strong>quando o dinheiro caiu na conta</strong> e <strong>de qual mÃªs de venda</strong> ele veio. Ex: em Maio caÃ­ram R$ 992k, sendo R$ 659k de Abril e R$ 315k de Maio.</div>';
      mesesRec.forEach(mesRec=>{
        const d = rec[mesRec];
        invTbl += `<h4 style="background:var(--obg);padding:10px 14px;border-radius:8px;margin:18px 0 8px">Em ${mesRec}: R$ ${d.total.toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})} <small style="font-weight:500;color:var(--g500)">(${num(d.total_qtd)} parcelas)</small></h4>`;
        invTbl += '<table><thead><tr><th>CompetÃªncia (mÃªs da venda)</th><th class="tr">Qtd Parcelas</th><th class="tr">Valor Recebido</th><th class="tr">% do mÃªs</th></tr></thead><tbody>';
        const comps = Object.keys(d.competencias).sort();
        comps.forEach(comp=>{
          const c = d.competencias[comp];
          const pct_v = d.total ? c.liquido/d.total*100 : 0;
          invTbl += `<tr><td><strong>${comp}</strong></td><td class="tr">${num(c.qtd)}</td><td class="tr"><strong>${brl(c.liquido)}</strong></td><td class="tr">${pct(pct_v)}</td></tr>`;
        });
        invTbl += `<tr class="tot"><td>TOTAL ${mesRec}</td><td class="tr">${num(d.total_qtd)}</td><td class="tr">${brl(d.total)}</td><td class="tr">100,00%</td></tr></tbody></table>`;
      });
    }
    body = `<div class="desc">Recebimentos efetivos por mÃªs no perÃ­odo selecionado, detalhando de qual <strong>competÃªncia</strong> (mÃªs da venda original) cada parcela veio.</div>
      <div class="modal-kpis">
        <div class="mkpi ok"><div class="mkpi-lab">Recebido (CompetÃªncia)</div><div class="mkpi-val">${brl(totalRec)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">LÃ­quido Total PerÃ­odo</div><div class="mkpi-val">${brl(totalLiq)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">Parcelas</div><div class="mkpi-val">${num(totalQtdRec)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">% Recebido</div><div class="mkpi-val">${totalLiq?pct(totalRec/totalLiq*100):"0%"}</div></div>
      </div>
      <h4>ComposiÃ§Ã£o por CompetÃªncia (mÃªs de venda)</h4>
      <table><thead><tr><th>CompetÃªncia</th><th class="tr">JÃ¡ Recebido</th><th class="tr">% do LÃ­quido</th></tr></thead><tbody>
      ${fatFilt.map(f=>`<tr><td><strong>${f.mes}</strong></td><td class="tr"><strong>${brl(f.ja_recebido)}</strong></td><td class="tr">${pct(f.pct_recebido)}</td></tr>`).join("")}
      <tr class="tot"><td>TOTAL</td><td class="tr">${brl(totalRec)}</td><td class="tr">â€”</td></tr>
      </tbody></table>
      ${invTbl}`;
  }
  else if(kpiId==="pix"){
    title = "<span>PIX</span><span class='dow'>"+tabRange()+"</span>";
    const mods = a.modalidades.find(m=>m.nome==="PIX") || {qtd:0,bruto:0,liquido:0,taxa:0};
    body = `<div class="desc">Recebimentos via PIX â€” entram <strong>instantaneamente</strong> na conta, sem Taxa. Equivalentes a vendas Ã  vista.</div>
      <div class="modal-kpis">
        <div class="mkpi px"><div class="mkpi-lab">Total PIX</div><div class="mkpi-val">${brl(mods.bruto)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">TransaÃ§Ãµes</div><div class="mkpi-val">${num(mods.qtd)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">Ticket MÃ©dio</div><div class="mkpi-val">${brl(mods.qtd?mods.bruto/mods.qtd:0)}</div></div>
        <div class="mkpi ok"><div class="mkpi-lab">Share do Bruto</div><div class="mkpi-val">${pct(a.bruto?mods.bruto/a.bruto*100:0)}</div></div>
      </div>
      <h4>PIX por MÃªs</h4>
      <table><thead><tr><th>MÃªs</th><th class="tr">Qtd</th><th class="tr">Bruto</th></tr></thead><tbody>
      ${a.mensalArr.map(m=>{const pm=m.modalidades.find(x=>x.nome==="PIX")||{qtd:0,bruto:0}; return `<tr><td><strong>${m.mes}</strong></td><td class="tr">${num(pm.qtd)}</td><td class="tr"><strong>${brl(pm.bruto)}</strong></td></tr>`;}).join("")}
      </tbody></table>`;
  }
  else if(kpiId==="em_previsao"){
    title = "<span>Em PrevisÃ£o</span><span class='dow'>"+tabRange()+"</span>";
    body = `<div class="desc">Vendas <strong>jÃ¡ realizadas</strong> mas que ainda <strong>nÃ£o caÃ­ram em conta</strong> â€” estÃ£o programadas pela Rede para serem pagas nos prÃ³ximos dias Ãºteis.</div>
      <div class="modal-kpis">
        <div class="mkpi"><div class="mkpi-lab">Em PrevisÃ£o</div><div class="mkpi-val">${brl(a.status.em_previsao.bruto)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">TransaÃ§Ãµes</div><div class="mkpi-val">${num(a.status.em_previsao.qtd)}</div></div>
      </div>
      <div class="desc" style="background:var(--obg);border-left-color:var(--or);color:var(--od)">Para ver o calendÃ¡rio completo da previsÃ£o, acesse <strong>Caixa Projetado</strong> ou <strong>ConciliaÃ§Ã£o</strong>.</div>`;
  }
  else if(kpiId==="mdr"){
    title = "<span>Taxa Efetiva</span><span class='dow'>"+tabRange()+"</span>";
    body = `<div class="desc">Taxa efetiva de desconto cobrada pela Rede, calculada sobre o bruto total (inclui PIX que Ã© 0%).</div>
      <div class="modal-kpis">
        <div class="mkpi rd"><div class="mkpi-lab">Taxas Totais</div><div class="mkpi-val">${brl(a.taxa)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">Taxa Efetiva</div><div class="mkpi-val">${pct(a.bruto?a.taxa/a.bruto*100:0)}</div></div>
        <div class="mkpi ok"><div class="mkpi-lab">Bruto Total</div><div class="mkpi-val">${brl(a.bruto)}</div></div>
      </div>
      <h4>Taxa por Modalidade</h4>
      <table><thead><tr><th>Modalidade</th><th class="tr">Bruto</th><th class="tr">Taxas</th><th class="tr">Taxa Ef.</th></tr></thead><tbody>
      ${a.modalidades.map(m=>`<tr><td>${m.nome}</td><td class="tr">${brl(m.bruto)}</td><td class="tr">${brl(m.taxa)}</td><td class="tr"><strong>${pct(m.mdr_pct)}</strong></td></tr>`).join("")}
      </tbody></table>`;
  }
  else if(kpiId==="ticket"){
    title = "<span>Ticket MÃ©dio</span><span class='dow'>"+tabRange()+"</span>";
    body = `<div class="desc">Valor mÃ©dio por transaÃ§Ã£o no perÃ­odo selecionado.</div>
      <div class="modal-kpis">
        <div class="mkpi"><div class="mkpi-lab">Ticket MÃ©dio Geral</div><div class="mkpi-val">${brl(a.qtd?a.bruto/a.qtd:0)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">Total Bruto</div><div class="mkpi-val">${brl(a.bruto)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">TransaÃ§Ãµes</div><div class="mkpi-val">${num(a.qtd)}</div></div>
      </div>
      <h4>Ticket MÃ©dio por Modalidade</h4>
      <table><thead><tr><th>Modalidade</th><th class="tr">Qtd</th><th class="tr">Ticket MÃ©dio</th></tr></thead><tbody>
      ${a.modalidades.map(m=>`<tr><td>${m.nome}</td><td class="tr">${num(m.qtd)}</td><td class="tr"><strong>${brl(m.ticket_medio)}</strong></td></tr>`).join("")}
      </tbody></table>`;
  }

  else if(kpiId==="vencido"){
    const range = getMonthRange();
    const fatFilt = DATA.faturamento_v2.filter(f=>{ const mn = parseInt(f.mes.split("-")[1]); return mn>=range.mi && mn<=range.mf; });
    const totalVencido = fatFilt.reduce((s,f)=>s+f.vencido,0);
    const totalQtd = fatFilt.reduce((s,f)=>s+f.qtd_vencido,0);
    // Coletar vendas vencidas dos meses do filtro
    let lista = [];
    fatFilt.forEach(f => {
      const venc = DATA.vencidas_detalhe[f.mes] || [];
      venc.forEach(v => lista.push({...v, competencia: f.mes}));
    });
    lista.sort((a,b)=>b.valor_bruto-a.valor_bruto);
    const totalListado = lista.reduce((s,v)=>s+v.valor_liquido,0);
    title = "<span>Valor Vencido â€” Detalhamento</span><span class='dow'>"+tabRange()+"</span>";
    body = `<div class="desc">Vendas cujo <strong>prazo esperado de pagamento jÃ¡ passou</strong> e que <strong>nÃ£o casaram</strong> com nenhum pagamento da Rede nem com a previsÃ£o futura. CÃ¡lculo: data esperada (D+1 dÃ©bito, D+30 crÃ©dito) anterior a ${fdate(DATA.meta.hoje)}.</div>
      <div class="modal-kpis">
        <div class="mkpi rd"><div class="mkpi-lab">Total Vencido (lÃ­quido)</div><div class="mkpi-val">${brl(totalVencido)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">Qtd Vendas Vencidas</div><div class="mkpi-val">${num(totalQtd)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">Listadas Abaixo</div><div class="mkpi-val">${num(lista.length)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">Valor Listado</div><div class="mkpi-val">${brl(totalListado)}</div></div>
      </div>
      <h4>Vendas Vencidas (top ${Math.min(lista.length, 200)})</h4>
      ${lista.length===0 ? '<div class="desc" style="background:#F0FDF4;border-left-color:var(--ok);color:#166534">Nenhuma venda vencida no perÃ­odo selecionado.</div>' : `
      <table>
        <thead><tr><th>Comp.</th><th>Venda</th><th>Esperado</th><th class="tr">Atraso</th><th>Modalidade</th><th>Bandeira</th><th class="tr">Parc.</th><th>NSU</th><th>AutorizaÃ§Ã£o</th><th class="tr">Bruto</th><th class="tr">LÃ­quido</th></tr></thead>
        <tbody>
        ${lista.map(v => `<tr>
          <td><strong>${v.competencia}</strong></td>
          <td>${fdate(v.venda)}</td>
          <td>${fdate(v.data_esperada)}</td>
          <td class="tr"><span class="ser">${v.dias_atraso}d</span></td>
          <td>${v.modalidade}</td>
          <td><span class="bd-pill" style="background:${BAND_COLORS[v.bandeira]||"#94A3B8"};font-size:10px">${v.bandeira}</span></td>
          <td class="tr">${v.parcelas}x</td>
          <td style="font-family:monospace;font-size:10.5px">${v.nsu}</td>
          <td style="font-family:monospace;font-size:10.5px">${v.autorizacao}</td>
          <td class="tr">${brl(v.valor_bruto)}</td>
          <td class="tr"><strong>${brl(v.valor_liquido)}</strong></td>
        </tr>`).join("")}
        <tr class="tot"><td colspan="9">TOTAL listado</td><td class="tr">â€”</td><td class="tr">${brl(totalListado)}</td></tr>
        </tbody>
      </table>`}`;
  }

  else if(kpiId==="vouchers"){
    title = "<span>Vouchers</span><span class='dow'>"+tabRange()+"</span>";
    body = `<div class="desc">Vendas via cartÃµes de benefÃ­cio (Alelo, Pluxee, Ticket, VR) â€” caem em conta via parceiros (nÃ£o pela Rede).</div>
      <div class="modal-kpis">
        <div class="mkpi"><div class="mkpi-lab">Total Vouchers</div><div class="mkpi-val">${brl(a.status.recebido_voucher.bruto)}</div></div>
        <div class="mkpi"><div class="mkpi-lab">TransaÃ§Ãµes</div><div class="mkpi-val">${num(a.status.recebido_voucher.qtd)}</div></div>
      </div>
      <h4>Por Bandeira</h4>
      <table><thead><tr><th>Bandeira</th><th class="tr">Qtd</th><th class="tr">Bruto</th></tr></thead><tbody>
      ${a.bandeiras.filter(b=>["Alelo","Pluxee","Ticket","VR"].includes(b.nome)).map(b=>`<tr><td><span class="bd-pill" style="background:${BAND_COLORS[b.nome]}">${b.nome}</span></td><td class="tr">${num(b.qtd)}</td><td class="tr"><strong>${brl(b.bruto)}</strong></td></tr>`).join("")}
      </tbody></table>`;
  }
  openModal(title, body);
}

function infoBtn(kpiId){
  const handler = kpiId === "cancelamentos" ? "openCancelamentosDetail()" : "openKpiDetail('"+kpiId+"')";
  return `<button class="cd-info" onclick="event.stopPropagation();${handler}" title="Ver detalhamento">i</button>`;
}

function mkCard(kpi){
  return `<div class="cd">${infoBtn(kpi.id)}<div class="cl">${kpi.l}</div><div class="cv ${kpi.cls||''}">${kpi.v}</div><div class="cs">${kpi.s||''}</div></div>`;
}

// === DASHBOARD ===
function rDashboard(){
  const a = aggFiltered();
  const tipoLbl = (getTipoP(currentPage)==="caixa"?"Data do Caixa":"Data da Venda");
  document.getElementById("bdDash").textContent = tipoLbl + " Â· " + tabRange();
  document.getElementById("ruleCaixa").innerHTML = "<h4>Regra Operacional Â· Caixa do Bar</h4>" +
    "<p>O caixa fecha Ã s <strong>04:00</strong>. Vendas entre 00:00 e 04:00 pertencem ao caixa do dia anterior. <strong>"+num(DATA.meta.madrugada_qtd)+"</strong> vendas (R$ "+DATA.meta.madrugada_bruto.toLocaleString("pt-BR",{minimumFractionDigits:2})+") foram reclassificadas. VisÃ£o atual: <strong>"+tipoLbl+"</strong>.</p>";
  renderFaturamentoEmbutido();
  
  // Recebido Total = tudo que caiu na conta nos meses filtrados (fluxo de caixa real, mesma metrica do modal)
  const _rng = getMonthRangeP("dashboard");
  const _rpm = DATA.recebimentos_por_mes || {};
  let totRec = 0;
  for (let _m = _rng.mi; _m <= _rng.mf; _m++) {
    const _k = ANO_ATIVO + "-" + String(_m).padStart(2, "0");
    if (_rpm[_k]) totRec += _rpm[_k].total || 0;
  }
  const mdr = a.bruto?a.taxa/a.bruto*100:0;
  const ticket = a.qtd?a.bruto/a.qtd:0;
  const pctRec = a.bruto?totRec/a.bruto*100:0;
  
  const c = DATA.cancelamentos ? DATA.cancelamentos.resumo : {canceladas_qtd:0,canceladas_valor:0,chargebacks_qtd:0,chargebacks_valor:0,desfeitas_qtd:0,desfeitas_valor:0,devolvidas_qtd:0,devolvidas_valor:0};
  const cancTotalQtd = c.canceladas_qtd + c.chargebacks_qtd + c.desfeitas_qtd + c.devolvidas_qtd;
  const cancTotalVal = c.canceladas_valor + c.chargebacks_valor + c.desfeitas_valor + c.devolvidas_valor;
  const kpis = [
    {id:"total", l:"Total Vendido", v:brl(a.bruto), s:num(a.qtd)+" transaÃ§Ãµes", cls:"or"},
    {id:"recebido", l:"Recebido Total", v:brl(totRec), s:pct(pctRec)+" do bruto", cls:"gn"},
    {id:"pix", l:"PIX", v:brl(a.status.recebido_pix.bruto), s:num(a.status.recebido_pix.qtd)+" trans Â· instantÃ¢neo", cls:"px"},
    {id:"em_previsao", l:"Em PrevisÃ£o", v:brl(a.status.em_previsao.bruto), s:num(a.status.em_previsao.qtd)+" trans"},
    {id:"mdr", l:"Taxa Efetiva", v:pct(mdr), s:"Total taxas: "+brl(a.taxa), cls:"or"},
    {id:"ticket", l:"Ticket MÃ©dio", v:brl(ticket), s:"por transaÃ§Ã£o"},
    {id:"vouchers", l:"Vouchers", v:brl(a.status.recebido_voucher.bruto), s:num(a.status.recebido_voucher.qtd)+" trans"},
    {id:"cancelamentos", l:"Cancelamentos e Estornos", v:num(cancTotalQtd), s:brl(cancTotalVal), cls:cancTotalQtd>0?"rd":"gn"}
  ];
  document.getElementById("dC").innerHTML = kpis.map(mkCard).join("");
  
  // GrÃ¡ficos
  makeChart("ch1","line",{labels:a.serieFilt.map(s=>s.data),datasets:[{label:"Bruto",data:a.serieFilt.map(s=>s.bruto),borderColor:"#E8922A",backgroundColor:"rgba(232,146,42,0.15)",fill:true,tension:0.3,pointRadius:1},{label:"LÃ­quido",data:a.serieFilt.map(s=>s.liquido),borderColor:"#1B3A5C",borderDash:[4,4],fill:false,tension:0.3,pointRadius:1}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  makeChart("ch2","doughnut",{labels:a.modalidades.map(m=>m.nome),datasets:[{data:a.modalidades.map(m=>m.bruto),backgroundColor:MOD_COLORS.slice(0,a.modalidades.length)}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"right"},tooltip:{callbacks:{label:c=>c.label+": "+brl(c.parsed)}}}});
  makeChart("ch3","bar",{labels:a.bandeiras.map(b=>b.nome),datasets:[{label:"Bruto",data:a.bandeiras.map(b=>b.bruto),backgroundColor:a.bandeiras.map(b=>BAND_COLORS[b.nome]||"#94A3B8")}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  makeChart("ch4","bar",{labels:a.mensalArr.map(m=>m.mes),datasets:[{label:"Bruto",data:a.mensalArr.map(m=>m.bruto),backgroundColor:"#E8922A"},{label:"LÃ­quido",data:a.mensalArr.map(m=>m.liquido),backgroundColor:"#1B3A5C"},{label:"Taxas",data:a.mensalArr.map(m=>m.taxa),backgroundColor:"#DC2626"}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  
  const ins = [
    {t:"info",icon:"i",text:`VisÃ£o por <strong>${tipoLbl}</strong>. PerÃ­odo: ${tabRange()}.`},
    {t:"success",icon:"âœ“",text:`PIX representa <strong>${pct(a.bruto?a.status.recebido_pix.bruto/a.bruto*100:0)}</strong> do volume â€” sem Taxa.`}
  ];
  if(mdr>0) ins.push({t:"warning",icon:"!",text:`Taxa efetiva do perÃ­odo: ${pct(mdr)} (sobre o bruto incluindo PIX).`});
  ins.push({t:"info",icon:"i",text:`Clique no botÃ£o <strong>(i)</strong> em qualquer KPI para abrir o detalhamento completo.`});
  document.getElementById("dI").innerHTML = ins.map(i=>`<div class="ii ${i.t}"><span class="iic">${i.icon}</span><span class="iit">${i.text}</span></div>`).join("");
}

// === PAINEL DE VENDAS ===
function rPainel(){
  const a = aggFiltered();
  const v = activeView();
  const tipoLbl = (getTipoP(currentPage)==="caixa"?"Data do Caixa":"Data da Venda");
  document.getElementById("bdPainel").textContent = tipoLbl + " Â· " + tabRange();
  const meses = a.meses.map(m=>parseInt(m.split("-")[1]));
  if(!pageFilters.painel.mesAtivo || !meses.includes(pageFilters.painel.mesAtivo)) pageFilters.painel.mesAtivo = meses[meses.length-1];
  const painelMesAtivo = pageFilters.painel.mesAtivo;
  const serieMes = v.serie.filter(s=>s.mes===painelMesAtivo);
  const agg = serieMes.reduce((acc,s)=>{acc.qtd+=s.qtd;acc.bruto+=s.bruto;return acc;},{qtd:0,bruto:0});
  const maior = serieMes.length?serieMes.reduce((m,s)=>s.bruto>m.bruto?s:m,serieMes[0]):null;
  const ticket = agg.qtd?agg.bruto/agg.qtd:0;
  
  document.getElementById("painelC").innerHTML = [
    {id:"total", l:`Vendas em ${MES_LBL[painelMesAtivo]}/${ANO_ATIVO}`, v:brl(agg.bruto), s:num(agg.qtd)+" transaÃ§Ãµes", cls:"or"},
    {id:"total", l:"Dias Operados", v:serieMes.length, s:""},
    {id:"total", l:"Maior Dia", v:maior?brl(maior.bruto):"â€”", s:maior?fdate(maior.data)+" ("+maior.dow+")":""},
    {id:"ticket", l:"Ticket MÃ©dio", v:brl(ticket), s:""}
  ].map(mkCard).join("");
  
  document.getElementById("monthTabs").innerHTML = meses.map(m=>{
    const ma = v.serie.filter(s=>s.mes===m).reduce((acc,s)=>{acc.bruto+=s.bruto;return acc;},{bruto:0});
    return `<div class="month-tab ${m===painelMesAtivo?'ac':''}" onclick="selectMonthPainel(${m})">${MES_LBL[m]}/26 <span class="mt-val">${brlK(ma.bruto)}</span></div>`;
  }).join("");
  renderCalendar();
}
function selectMonthPainel(m){ pageFilters.painel.mesAtivo = m; delete renderedPages.painel; rPainel();}

function renderCalendar(){
  const tipo = getTipoP(currentPage);
  const calData = tipo==="caixa" ? DATA.calendar_caixa : DATA.calendar_venda;
  const m = pageFilters.painel.mesAtivo;
  document.getElementById("calTitle").textContent = `${MES_LBL[m]} de ${ANO_ATIVO}`;
  const diasMes = {};
  Object.keys(calData).forEach(d => { if(parseInt(d.split("-")[1])===m) diasMes[d]=calData[d]; });
  const totais = Object.values(diasMes).map(rows=>rows.reduce((s,r)=>s+r.bruto,0));
  const maxBruto = totais.length?Math.max(...totais):1;
  const ultDia = new Date(ANO_ATIVO, m, 0).getDate();
  const offset = (new Date(ANO_ATIVO, m-1, 1).getDay()+6)%7;
  const cells = ["Seg","Ter","Qua","Qui","Sex","SÃ¡b","Dom"].map(d=>`<div class="cal-dow">${d}</div>`);
  for(let i=0;i<offset;i++) cells.push(`<div class="cal-cell empty"></div>`);
  for(let d=1;d<=ultDia;d++){
    const dStr = ANO_ATIVO+"-"+String(m).padStart(2,'0')+"-"+String(d).padStart(2,'0');
    const rows = diasMes[dStr]||[];
    const total = rows.reduce((s,r)=>s+r.bruto,0);
    const qtd = rows.reduce((s,r)=>s+r.qtd,0);
    const dt = new Date(ANO_ATIVO, m-1, d);
    const dow = dt.getDay();
    const isWk = dow===0||dow===6;
    let hClass = "h-0";
    if(total>0){const r=total/maxBruto; hClass = r>=0.8?"h-5":r>=0.6?"h-4":r>=0.4?"h-3":r>=0.2?"h-2":"h-1";}
    const bands = {};
    rows.forEach(r=>{bands[r.bandeira]=(bands[r.bandeira]||0)+r.bruto;});
    const top = Object.entries(bands).sort((a,b)=>b[1]-a[1]).slice(0,3);
    const badges = top.map(([b])=>{const c=BAND_COLORS[b]||"#94A3B8"; return `<span class="cc-bd" style="background:${c}">${b.length>5?b.slice(0,4):b}</span>`;}).join("");
    const has = rows.length>0;
    cells.push(`<div class="cal-cell ${hClass} ${isWk?'weekend':''} ${has?'has-data':''}" ${has?`onclick="openDayDetail('${dStr}')"`:''}><div class="cc-top"><div class="cc-day">${d}</div>${has?`<div class="cc-qtd">${qtd}</div>`:''}</div><div class="cc-val">${has?brlK(total):'â€”'}</div>${has?`<div class="cc-bandeiras">${badges}</div>`:''}</div>`);
  }
  document.getElementById("calGrid").innerHTML = cells.join("");
  
  const v = activeView();
  const top10 = v.serie.filter(s=>s.mes===m).slice().sort((a,b)=>b.bruto-a.bruto).slice(0,10).sort((a,b)=>a.data.localeCompare(b.data));
  makeChart("painelCh1","bar",{labels:top10.map(s=>fdate(s.data).slice(0,5)),datasets:[{data:top10.map(s=>s.bruto),backgroundColor:"#E8922A"}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>brl(c.parsed.y)+" â€” "+num(top10[c.dataIndex].qtd)+" trans"}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  const bandMes = {};
  Object.values(diasMes).forEach(rows=>rows.forEach(r=>{bandMes[r.bandeira]=(bandMes[r.bandeira]||0)+r.bruto;}));
  const bandEnt = Object.entries(bandMes).sort((a,b)=>b[1]-a[1]);
  makeChart("painelCh2","doughnut",{labels:bandEnt.map(b=>b[0]),datasets:[{data:bandEnt.map(b=>b[1]),backgroundColor:bandEnt.map(b=>BAND_COLORS[b[0]]||"#94A3B8")}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"right"},tooltip:{callbacks:{label:c=>c.label+": "+brl(c.parsed)}}}});
}


// === FATURAMENTO V2 ===

// === DRE ===
function rDre(){
  const a = aggFiltered();
  document.getElementById("bdDre").textContent = tabRange();
  const mdrPct = a.bruto?a.taxa/a.bruto*100:0;
  const liqFinal = a.bruto - a.taxa;
  const margem = a.bruto?liqFinal/a.bruto*100:0;
  document.getElementById("dreC").innerHTML = [
    {id:"total", l:"Receita Bruta", v:brl(a.bruto), s:num(a.qtd)+" trans", cls:"or"},
    {id:"mdr", l:"Taxas", v:brl(a.taxa), s:pct(mdrPct)+" efetivo", cls:"rd"},
    {id:"pix", l:"PIX (sem Taxa)", v:brl(a.status.recebido_pix.bruto), s:num(a.status.recebido_pix.qtd)+" trans", cls:"px"},
    {id:"recebido", l:"LÃ­quido", v:brl(liqFinal), s:pct(margem)+" margem", cls:"gn"}
  ].map(mkCard).join("");
  document.getElementById("dreTable").innerHTML = `
    <div class="dre-row header"><div class="dre-label">Linha</div><div class="dre-val">Valor</div><div class="dre-pct">% Bruto</div></div>
    <div class="dre-row sub"><div class="dre-label">(+) Receita Bruta</div><div class="dre-val">${brl(a.bruto)}</div><div class="dre-pct">100,00%</div></div>
    <div class="dre-row" style="padding-left:32px"><div class="dre-label">â†’ PIX (sem Taxa)</div><div class="dre-val">${brl(a.status.recebido_pix.bruto)}</div><div class="dre-pct">${pct(a.bruto?a.status.recebido_pix.bruto/a.bruto*100:0)}</div></div>
    <div class="dre-row" style="padding-left:32px"><div class="dre-label">â†’ CartÃµes + Vouchers</div><div class="dre-val">${brl(a.bruto - a.status.recebido_pix.bruto)}</div><div class="dre-pct">${pct(a.bruto?(a.bruto-a.status.recebido_pix.bruto)/a.bruto*100:0)}</div></div>
    <div class="dre-row deduction"><div class="dre-label">(âˆ’) Taxas</div><div class="dre-val">${brl(a.taxa)}</div><div class="dre-pct">${pct(mdrPct)}</div></div>
    <div class="dre-row total"><div class="dre-label">(=) LÃ­quido Final</div><div class="dre-val">${brl(liqFinal)}</div><div class="dre-pct">${pct(margem)}</div></div>
  `;
  makeChart("ch11","bar",{labels:a.mensalArr.map(m=>m.mes),datasets:[{label:"Bruto",data:a.mensalArr.map(m=>m.bruto),backgroundColor:"#E8922A"},{label:"LÃ­quido",data:a.mensalArr.map(m=>m.liquido),backgroundColor:"#16A34A"},{label:"Taxas",data:a.mensalArr.map(m=>m.taxa),backgroundColor:"#DC2626"}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  makeChart("ch12","pie",{labels:["Taxas","Receita LÃ­quida"],datasets:[{data:[a.taxa, liqFinal],backgroundColor:["#DC2626","#16A34A"]}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"right"},tooltip:{callbacks:{label:c=>c.label+": "+brl(c.parsed)}}}});
  document.getElementById("dreI").innerHTML = [
    {t:"success",icon:"âœ“",text:`PIX = <strong>${pct(a.bruto?a.status.recebido_pix.bruto/a.bruto*100:0)}</strong> da receita sem Taxa â€” economia ~${brl(a.status.recebido_pix.bruto*0.015)} vs crÃ©dito.`},
    {t:"info",icon:"i",text:`Margem lÃ­quida de <strong>${pct(margem)}</strong>.`},
    {t:"warning",icon:"!",text:`Taxa efetiva do perÃ­odo: ${pct(mdrPct)}.`}
  ].map(i=>`<div class="ii ${i.t}"><span class="iic">${i.icon}</span><span class="iit">${i.text}</span></div>`).join("");
}

// === VENDAS ===


// === CAIXA PROJETADO ===
function rPrevisao(){
  const conc = DATA.conciliacao_dias || {};
  const modo = document.getElementById("pvModo")?.value || "previsao";
  const chave = modo === "previsao" ? "previsto" : "recebido";
  const label = modo === "previsao" ? "Previsto" : "Recebido";

  // Popula select de meses
  const selMes = document.getElementById("pvMes");
  if(selMes){
    const meses = [...new Set(Object.keys(conc).filter(d=>conc[d][chave]).map(d=>d.slice(0,7)))].sort();
    if(!meses.length){ document.getElementById("pvHero").innerHTML='<p class="tiny">Sem dados no modo '+modo+'.</p>'; document.getElementById("pvCockpit").innerHTML=''; document.getElementById("pvFlow").innerHTML=''; document.querySelector("#pvT tbody").innerHTML=''; return; }
    const prev = selMes.value;
    selMes.innerHTML = meses.map(m=>`<option value="${m}">${MES_LBL[+m.slice(5,7)]}/${m.slice(2,4)}</option>`).join("");
    selMes.value = meses.includes(prev) ? prev : meses[meses.length-1];
  }
  const mesFiltro = selMes?.value;

  const dados = Object.entries(conc)
    .filter(([d,v])=>v[chave] && d.slice(0,7)===mesFiltro)
    .map(([d,v])=>({data:d, qtd:v[chave].qtd||0, bruto:v[chave].bruto||0, liquido:v[chave].liquido||0, bandeiras:v[chave].bandeiras||[], _extra:v[chave]}))
    .sort((a,b)=>a.data.localeCompare(b.data));

  document.getElementById("pvBadge").textContent = modo==="previsao"?"Cockpit de Recebimento Futuro":"HistÃ³rico de Recebimentos Confirmados";
  const total = dados.reduce((s,f)=>s+f.liquido,0);
  const maior = dados.length ? dados.reduce((m,f)=>f.liquido>m.liquido?f:m, dados[0]) : null;
  const prim = dados[0]; const ult = dados[dados.length-1];

  document.getElementById("pvHero").innerHTML = `<div class="cp-hero-grid">
    <div class="cp-h-main"><div class="cp-h-lab">${label.toUpperCase()} â€” ${mesFiltro||''}</div><div class="cp-h-big"><span class="un">R$</span>${(total/1000).toFixed(1)}<span style="font-size:24px;color:rgba(255,255,255,.6)">k</span></div><div class="cp-h-sub">${dados.length} dias Â· ${dados.reduce((s,f)=>s+f.qtd,0).toLocaleString('pt-BR')} parcelas</div></div>
    <div class="cp-h-side ${modo==='previsao'?'accent':'success'}"><div class="l">Maior dia</div><div class="v">R$ ${(maior?.liquido||0).toLocaleString('pt-BR',{minimumFractionDigits:2})}</div><div class="s">${maior?fdate(maior.data):''}</div></div>
    <div class="cp-h-side"><div class="l">MÃ©dia diÃ¡ria</div><div class="v">R$ ${(total/(dados.length||1)).toLocaleString('pt-BR',{minimumFractionDigits:2})}</div><div class="s">no mÃªs</div></div>
  </div>`;

  // Cockpit KPIs
  document.getElementById("pvCockpit").innerHTML = [
    {l:"Primeiro Dia", v:fdate(prim?.data||"")+" â€” R$ "+(prim?.liquido||0).toLocaleString('pt-BR',{minimumFractionDigits:2}), cls:"info"},
    {l:"Ãšltimo Dia", v:fdate(ult?.data||"")+" â€” R$ "+(ult?.liquido||0).toLocaleString('pt-BR',{minimumFractionDigits:2}), cls:"info"},
    {l:"Total Parcelas", v:dados.reduce((s,f)=>s+f.qtd,0).toLocaleString('pt-BR'), cls:"ok"},
    {l:"Ticket MÃ©dio", v:"R$ "+(total/Math.max(1,dados.reduce((s,f)=>s+f.qtd,0))).toLocaleString('pt-BR',{minimumFractionDigits:2}), cls:""},
  ].map(k=>`<div class="cp-gauge ${k.cls}"><div class="cp-gauge-lab">${k.l}</div><div class="cp-gauge-val">${k.v}</div></div>`).join("");

  // Flow (cp-day)
  const flowHtml = dados.map(d=>{
    const dt = new Date(d.data+"T12:00:00"); const dow = dt.getDay(); const isWk = dow===0||dow===6;
    return `<div class="cp-day ${isWk?'weekend':''}" style="cursor:pointer" onclick="openCaixaProjetadoDia('${d.data}', '${modo}')">
      <div class="cp-d-dow">${DOW_ABR[dow]}</div>
      <div class="cp-d-date">${String(dt.getDate()).padStart(2,'0')}/${String(dt.getMonth()+1).padStart(2,'0')}</div>
      <div class="cp-d-mon">${MES_ABR[dt.getMonth()+1].toUpperCase()}</div>
      <div class="cp-d-val" style="color:${modo==='previsao'?'var(--or)':'var(--ok)'}">R$ ${(d.liquido/1000).toFixed(1)}k</div>
      <div class="cp-d-qtd">${d.qtd} parc.</div>
    </div>`;
  }).join("");
  document.getElementById("pvFlow").innerHTML = `<div class="cp-flow-line"></div><div class="cp-flow-items">${flowHtml}</div>`;

  // Chart
  makeChart("pvCh1","bar",{labels:dados.map(f=>fdate(f.data).slice(0,5)),datasets:[{label:label,data:dados.map(f=>f.liquido),backgroundColor:modo==='previsao'?"#E8922A":"#16A34A"}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});

  // Tabela + acumulado
  let acc = 0;
  document.querySelector("#pvT tbody").innerHTML = dados.map(f=>{const dt=new Date(f.data+"T12:00:00"); acc+=f.liquido; return `<tr onclick="openCaixaProjetadoDia('${f.data}','${modo}')" style="cursor:pointer"><td>${fdate(f.data)}</td><td>${DOW_LBL[dt.getDay()]}</td><td class="tr">${num(f.qtd)}</td><td class="tr">${brl(f.bruto)}</td><td class="tr"><strong>${brl(f.liquido)}</strong></td><td class="tr">${brl(acc)}</td></tr>`;}).join("") + `<tr style="background:var(--nbg);font-weight:800"><td colspan="2">TOTAL</td><td class="tr">${num(dados.reduce((s,f)=>s+f.qtd,0))}</td><td class="tr">${brl(dados.reduce((s,f)=>s+f.bruto,0))}</td><td class="tr">${brl(total)}</td><td></td></tr>`;
}

function rAntecipacoes(){
  const a = DATA.antecipacoes;
  document.getElementById("bdAnt").textContent = a.total_qtd>0?num(a.total_qtd)+" vendas":"NÃ£o opera";
  if(a.total_qtd===0){
    document.getElementById("antC").innerHTML="";
    document.getElementById("antEmpty").style.display="block";
  } else {
    document.getElementById("antEmpty").style.display="none";
    document.getElementById("antC").innerHTML = [
      {id:"total", l:"Total Antecipado", v:brl(a.total_bruto_antecipado), s:num(a.total_qtd)+" vendas"},
      {id:"mdr", l:"Custo AntecipaÃ§Ã£o", v:brl(a.total_custo), s:""}
    ].map(mkCard).join("");
  }
}




document.addEventListener("DOMContentLoaded",()=>{ setupPageFilter("dashboard"); rDashboard(); renderedPages["dashboard"]=filtroHashP("dashboard");});


// === NavegaÃ§Ã£o ===
function nav(p, el){
  document.querySelectorAll(".ni").forEach(n=>n.classList.remove("ac"));
  if(el) el.classList.add("ac");
  document.querySelectorAll(".pg").forEach(pg=>pg.classList.remove("ac"));
  const pgEl = document.getElementById("pg-"+p);
  if(pgEl) pgEl.classList.add("ac");
  currentPage = p;
  window.scrollTo(0, 0);
  render(p);
}

// === Render principal ===
function render(p){
  setupPageFilter(p);
  const hash = filtroHashP(p) + "|" + (p==="painel"?"m"+(pf("painel").mesAtivo||""):"");
  if(renderedPages[p]===hash) return;
  requestAnimationFrame(()=>{
    try {
      switch(p){
        case "dashboard": rDashboard(); break;
        case "painel": rPainel(); break;
        
        case "dre": rDre(); break;
        case "indicadores": rIndicadores(); break;
        case "previsao": rPrevisao(); break;
        case "antecipacoes": rAntecipacoes(); break;
        case "adquirentes": rAdquirentes(); break;
      case "bancario": rBancario(); break;
        case "taxas": rTaxas(); break;
        case "maquininhas": rMaquininhas(); break;
        case "book": rBook(); break;
      }
      renderedPages[p] = hash;
    } catch(e) {
      console.error("Erro ao renderizar " + p + ":", e.message, e.stack);
    }
  });
}

// === Modal helpers ===
function openModal(title, body){
  document.getElementById("mdHead").innerHTML = title;
  document.getElementById("mdBody").innerHTML = body;
  document.getElementById("modal").classList.add("show");
}
function closeModal(){ document.getElementById("modal").classList.remove("show"); }
document.addEventListener("keydown",e=>{if(e.key==="Escape")closeModal();});

// === DOMContentLoaded ===
document.addEventListener("DOMContentLoaded",()=>{
  try {
    setupPageFilter("dashboard");
    rDashboard();
    renderedPages["dashboard"]=filtroHashP("dashboard");
  } catch(e){
    console.error("Erro inicial:", e.message);
  }
});

// === Garantir referÃªncias no window (para onclick inline) ===
if (typeof window !== "undefined") {
  window.nav = nav;
  window.render = render;
  window.openModal = openModal;
  window.closeModal = closeModal;
  window.onFilterChangeFor = onFilterChangeFor;
  window.selectMonthPainel = selectMonthPainel;
  window.selectMesBanc = selectMesBanc;
  window.openKpiDetail = openKpiDetail;
  window.openCancelamentosDetail = openCancelamentosDetail;
  window.openBancarioDia = openBancarioDia;
  window.openDayDetail = openDayDetail;
  window.openConcDayDetail = typeof openConcDayDetail !== "undefined" ? openConcDayDetail : null;
}

// === CONCILIAÃ‡ÃƒO BANCÃRIA ===
let bcMesAtivo = null;


// === PDV / Colibri ===


// === Export Excel do Painel (mes inteiro + dia) ===
function exportPainelExcelMes(){
  const cal = (getTipoP('painel')==='caixa'?DATA.calendar_caixa:DATA.calendar_venda) || {};
  const mesFiltro = pageFilters.painel.mesAtivo || (Object.keys(DATA.caixa.mensal||{}).sort().pop()?.split('-')[1]);
  const mm = String(mesFiltro).padStart(2,'0');
  const linhas = [];
  Object.entries(cal).forEach(([d,arr])=>{
    if(d.split('-')[1]!==mm) return;
    (arr||[]).forEach(it=>linhas.push({Data:d,Bandeira:it.bandeira,Modalidade:it.modalidade,OperaÃ§Ã£o:it.operacao,Qtd:it.qtd,Bruto:it.bruto,Liquido:it.liquido,Taxa:it.taxa}));
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), `Painel_${mm}`);
  XLSX.writeFile(wb, `Painel_Vendas_${mm}_${ANO_ATIVO}.xlsx`);
}
function exportPainelExcelDia(dStr){
  const cal = (getTipoP('painel')==='caixa'?DATA.calendar_caixa:DATA.calendar_venda) || {};
  const arr = cal[dStr] || [];
  const linhas = arr.map(it=>({Data:dStr,Bandeira:it.bandeira,Modalidade:it.modalidade,OperaÃ§Ã£o:it.operacao,Qtd:it.qtd,Bruto:it.bruto,Liquido:it.liquido,Taxa:it.taxa}));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), dStr);
  XLSX.writeFile(wb, `Painel_${dStr}.xlsx`);
}

// === Drilldown dos KPIs PDV x Rede ===

async function exportKpiExcel(tipo, mes){
  const btn = event?.target; if(btn){ btn.disabled=true; btn.textContent='Buscando vendas...'; }
  try {
    const wb = XLSX.utils.book_new();
    const REST = SUPA_URL + '/rest/v1';
    const HDR = { apikey: SUPA_KEY, Authorization: 'Bearer '+SUPA_KEY, 'Accept-Profile':'upcard' };
    let sheetName = 'Vendas', arquivo = '', linhas = [], resumo = [];
    
    if (tipo === 'pdv') {
      // Todas as vendas PDV do mes
      const r = await fetch(`${REST}/pdv_vendas?${CNPJ_FILTER}&mes=eq.${mes}&select=*&order=funcionario,ticket&limit=20000`, {headers:HDR});
      const dados = await r.json();
      linhas = dados.map(x => ({
        'MÃªs': x.mes, 'Ticket/Mesa': x.ticket, 'NÂº Venda': x.num_venda, 'FuncionÃ¡rio': x.funcionario,
        'Bandeira/Forma': x.bandeira, 'AutorizaÃ§Ã£o': x.autorizacao, 'Meio Recebimento': x.meio_recebimento,
        'Credenciadora': x.credenciadora, 'Subtotal Materiais': x.subtotal_materiais,
        'Valor Recebido': x.valor_recebido, 'Valor ServiÃ§o (10%)': x.valor_servico,
        'Subtotal + ServiÃ§o': x.subtotal_com_servico, 'Desconto': x.valor_desconto, 'Origem': x.origem
      }));
      sheetName = 'PDV Colibri'; arquivo = `PDV_Todas_Vendas_${mes}.xlsx`;
    } else if (tipo === 'rede') {
      // Todas as vendas Rede (nÃ£o voucher/dinheiro) do mes â€” vem da tabela vendas
      const ini = mes + '-01';
      const [yy,mm] = mes.split('-').map(Number);
      const fim = new Date(yy,mm,0).toISOString().slice(0,10);
      const r = await fetch(`${REST}/vendas?${CNPJ_FILTER}&data_venda=gte.${ini}&data_venda=lte.${fim}&select=data_venda,hora_venda,nsu_cv,status,valor_bruto,valor_mdr,valor_liquido,num_parcelas,codigo_terminal,tipo_operacao,bandeira:bandeiras(nome),modalidade:modalidades(nome)&order=data_venda,hora_venda&limit=20000`, {headers:HDR});
      const dados = await r.json();
      linhas = dados.map(x => ({
        'Data': x.data_venda, 'Hora': x.hora_venda, 'NSU/CV': x.nsu_cv, 'Status': x.status,
        'Bandeira': x.bandeira?.nome, 'Modalidade': x.modalidade?.nome, 'Parcelas': x.num_parcelas,
        'Terminal': x.codigo_terminal, 'OperaÃ§Ã£o': x.tipo_operacao,
        'Bruto': Number(x.valor_bruto), 'Taxa (MDR)': Number(x.valor_mdr), 'LÃ­quido': Number(x.valor_liquido)
      }));
      sheetName = 'Rede CartÃ£o+PIX'; arquivo = `Rede_Todas_Vendas_${mes}.xlsx`;
    } else if (tipo === 'fora') {
      // PDV filtrando sÃ³ formas Fora da Rede (Dinheiro, TED, iFood, Permuta, PIX direto)
      const foraNames = ['DINHEIRO','TED','IFOOD','PERMUTA','PIX'];
      const or = foraNames.map(n=>`bandeira.ilike.*${n}*`).join(',');
      const r = await fetch(`${REST}/pdv_vendas?${CNPJ_FILTER}&mes=eq.${mes}&or=(${or})&select=*&order=bandeira,funcionario&limit=20000`, {headers:HDR});
      const dados = await r.json();
      linhas = dados.map(x => ({
        'MÃªs': x.mes, 'Ticket/Mesa': x.ticket, 'NÂº Venda': x.num_venda, 'FuncionÃ¡rio': x.funcionario,
        'Bandeira/Forma': x.bandeira, 'Meio Recebimento': x.meio_recebimento,
        'Valor Recebido': x.valor_recebido, 'Subtotal Materiais': x.subtotal_materiais,
        'Valor ServiÃ§o': x.valor_servico, 'Subtotal + ServiÃ§o': x.subtotal_com_servico, 'Desconto': x.valor_desconto
      }));
      sheetName = 'Fora da Rede'; arquivo = `ForaDaRede_Vendas_${mes}.xlsx`;
    }
    
    if (!linhas.length) { alert('Sem vendas neste filtro.'); return; }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), sheetName);
    XLSX.writeFile(wb, arquivo);
  } catch(e) {
    alert('Erro ao exportar: ' + e.message);
  } finally {
    if(btn){ btn.disabled=false; btn.textContent='â†“ Exportar Excel'; }
  }
}
window.exportKpiExcel = exportKpiExcel;


async function exportPainelDiaDetalhado(dStr){
  const btn = event?.target; if(btn){ btn.disabled=true; btn.textContent='Buscando vendas...'; }
  try {
    const REST = SUPA_URL + '/rest/v1';
    const HDR = { apikey: SUPA_KEY, Authorization: 'Bearer '+SUPA_KEY, 'Accept-Profile':'upcard' };
    // Se filtro Ã© caixa, usa data_caixa; se venda, usa data_venda
    const col = getTipoP(currentPage) === 'caixa' ? 'data_caixa' : 'data_venda';
    const r = await fetch(`${REST}/vendas?${CNPJ_FILTER}&${col}=eq.${dStr}&select=data_venda,data_caixa,hora_venda,nsu_cv,status,valor_bruto,valor_mdr,valor_liquido,num_parcelas,codigo_terminal,tipo_operacao,bandeira:bandeiras(nome),modalidade:modalidades(nome)&order=hora_venda&limit=5000`, {headers:HDR});
    const dados = await r.json();
    if (!dados.length) { alert('Sem vendas neste dia.'); return; }
    const linhas = dados.map(x => ({
      'Data Venda': x.data_venda, 'Data Caixa': x.data_caixa, 'Hora': x.hora_venda,
      'NSU/CV': x.nsu_cv, 'Status': x.status,
      'Bandeira': x.bandeira?.nome, 'Modalidade': x.modalidade?.nome, 'Parcelas': x.num_parcelas,
      'Terminal': x.codigo_terminal, 'OperaÃ§Ã£o': x.tipo_operacao,
      'Bruto': Number(x.valor_bruto), 'Taxa': Number(x.valor_mdr), 'LÃ­quido': Number(x.valor_liquido)
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), dStr);
    XLSX.writeFile(wb, `Vendas_${dStr}.xlsx`);
  } catch(e) { alert('Erro: '+e.message); }
  finally { if(btn){ btn.disabled=false; btn.textContent='â†“ Exportar Excel (todas as vendas do dia)'; } }
}
window.exportPainelDiaDetalhado = exportPainelDiaDetalhado;


// === Modal do dia no Caixa Projetado ===
function openCaixaProjetadoDia(dStr, modo){
  event?.stopPropagation?.();
  modo = modo || document.getElementById("pvModo")?.value || "previsao";
  const chave = modo === "previsao" ? "previsto" : "recebido";
  const conc = DATA.conciliacao_dias?.[dStr]?.[chave];
  if(!conc){ alert('Sem '+chave+' para '+dStr); return; }
  const [y,m,d] = dStr.split('-');
  const dt = new Date(+y,+m-1,+d);
  const dow = DOW_LBL[dt.getDay()];
  const bandeiras = conc.bandeiras||[];
  const totalLiq = conc.liquido||0;
  const pctConf = totalLiq>0 ? ((conc.liquido_confirmado||0)/totalLiq*100) : 0;
  const bandRows = bandeiras.map(b => `<tr>
    <td><strong>${b.nome}</strong></td>
    <td class="tr">${(b.qtd||0).toLocaleString('pt-BR')}</td>
    <td class="tr">R$ ${(b.bruto||0).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td>
    <td class="tr"><strong>R$ ${(b.liquido||0).toLocaleString('pt-BR',{minimumFractionDigits:2})}</strong></td>
    <td class="tr">${totalLiq>0?(b.liquido/totalLiq*100).toFixed(1):'0'}%</td>
  </tr>`).join('');
  const body = `
    <div class="desc" style="background:${conc.qtd_confirmado>0?'var(--okbg)':'var(--infbg)'};border-left-color:${conc.qtd_confirmado>0?'var(--ok)':'var(--inf)'};color:${conc.qtd_confirmado>0?'#166534':'#1E40AF'}">
      ${conc.qtd_confirmado>0?`<strong>${conc.qtd_confirmado}/${conc.qtd} parcelas confirmadas</strong> Â· R$ ${(conc.liquido_confirmado||0).toLocaleString('pt-BR',{minimumFractionDigits:2})} (${pctConf.toFixed(1)}%)`:`Previsto: ${conc.qtd} parcelas Â· aguardando confirmaÃ§Ã£o`}
    </div>
    <div class="modal-kpis">
      <div class="mkpi"><div class="mkpi-lab">Parcelas</div><div class="mkpi-val">${(conc.qtd||0).toLocaleString('pt-BR')}</div></div>
      <div class="mkpi"><div class="mkpi-lab">Bruto Previsto</div><div class="mkpi-val">R$ ${(conc.bruto||0).toLocaleString('pt-BR',{minimumFractionDigits:2})}</div></div>
      <div class="mkpi ok"><div class="mkpi-lab">LÃ­quido Previsto</div><div class="mkpi-val">R$ ${totalLiq.toLocaleString('pt-BR',{minimumFractionDigits:2})}</div></div>
      <div class="mkpi ${conc.qtd_confirmado===conc.qtd?'ok':'bl'}"><div class="mkpi-lab">Confirmado</div><div class="mkpi-val">${pctConf.toFixed(0)}%</div></div>
    </div>
    <div style="text-align:right;margin-bottom:10px">
      <button onclick="exportPrevisaoDia('${dStr}')" style="padding:10px 18px;background:var(--ok);color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:600;font-size:13px">â†“ Exportar Excel â€” Parcelas do dia</button>
    </div>
    <h4>Por Bandeira</h4>
    <table><thead><tr><th>Bandeira</th><th class="tr">Parcelas</th><th class="tr">Bruto</th><th class="tr">LÃ­quido</th><th class="tr">Share</th></tr></thead>
    <tbody>${bandRows}
      <tr class="tot"><td>TOTAL</td><td class="tr">${(conc.qtd||0).toLocaleString('pt-BR')}</td><td class="tr">R$ ${(conc.bruto||0).toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td class="tr">R$ ${totalLiq.toLocaleString('pt-BR',{minimumFractionDigits:2})}</td><td class="tr">100%</td></tr>
    </tbody></table>`;
  openModal(`<span>${parseInt(d)}/${m}/${y}</span><span class="dow">${dow} Â· Caixa Projetado</span>`, body);
}

async function exportPrevisaoDia(dStr){
  const btn = event?.target; if(btn){btn.disabled=true; btn.textContent='Buscando parcelas...';}
  try {
    const url = `${SUPA_URL}/rest/v1/previsao?${CNPJ_FILTER}&data_prevista=eq.${dStr}&select=nsu_cv,parcela,num_parcelas,data_venda_original,valor_bruto,valor_liquido,confirmado,bandeira:bandeiras(nome),modalidade:modalidades(nome)&order=valor_liquido.desc&limit=10000`;
    const r = await fetch(url, {headers:{apikey:SUPA_KEY, Authorization:'Bearer '+SUPA_KEY, 'Accept-Profile':'upcard'}});
    const dados = await r.json();
    if(!dados.length){ alert('Sem parcelas nesse dia'); return; }
    const linhas = dados.map(x=>({
      'Data Prevista': dStr, 'NSU/CV': x.nsu_cv,
      'Parcela': x.parcela, 'Total Parcelas': x.num_parcelas,
      'Data Venda': x.data_venda_original,
      'Bandeira': x.bandeira?.nome, 'Modalidade': x.modalidade?.nome,
      'Bruto': Number(x.valor_bruto), 'LÃ­quido': Number(x.valor_liquido),
      'Confirmado': x.confirmado ? 'Sim' : 'NÃ£o'
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), dStr);
    XLSX.writeFile(wb, `Previsao_${dStr}.xlsx`);
  } catch(e){ alert('Erro: '+e.message); }
  finally { if(btn){btn.disabled=false; btn.textContent='â†“ Exportar Excel â€” Parcelas do dia';} }
}
window.openCaixaProjetadoDia = openCaixaProjetadoDia;

async function exportPrevisaoMesExcel(){
  const btn = event?.target; if(btn){btn.disabled=true; btn.textContent='Buscando...';}
  try {
    const mes = document.getElementById("pvMes")?.value;
    const modo = document.getElementById("pvModo")?.value || "previsao";
    if(!mes) return alert('Selecione um mÃªs');
    const tabela = modo==='previsao' ? 'previsao' : 'recebimentos';
    const col = modo==='previsao' ? 'data_prevista' : 'data_recebimento';
    const [y,mm] = mes.split('-');
    const ini = mes+'-01'; const fim = new Date(+y,+mm,0).toISOString().slice(0,10);
    const url = `${SUPA_URL}/rest/v1/${tabela}?${CNPJ_FILTER}&${col}=gte.${ini}&${col}=lte.${fim}&select=*,bandeira:bandeiras(nome),modalidade:modalidades(nome)&order=${col}&limit=20000`;
    const r = await fetch(url, {headers:{apikey:SUPA_KEY,Authorization:'Bearer '+SUPA_KEY,'Accept-Profile':'upcard'}});
    const dados = await r.json();
    if(!dados.length) return alert('Sem dados');
    const linhas = dados.map(x=>({
      'Data': x[col], 'NSU/CV': x.nsu_cv, 'Parcela': x.parcela, 'Total Parcelas': x.num_parcelas,
      'Data Venda': x.data_venda_original,
      'Bandeira': x.bandeira?.nome, 'Modalidade': x.modalidade?.nome,
      'Bruto': Number(x.valor_bruto), 'LÃ­quido': Number(x.valor_liquido),
      ...(modo==='previsao'?{'Confirmado':x.confirmado?'Sim':'NÃ£o'}:{'MDR':Number(x.valor_mdr)})
    }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(linhas), mes);
    XLSX.writeFile(wb, `CaixaProjetado_${modo}_${mes}.xlsx`);
  } catch(e){ alert('Erro: '+e.message); }
  finally { if(btn){btn.disabled=false; btn.textContent='â†“ Exportar Excel do MÃªs';} }
}
window.exportPrevisaoMesExcel = exportPrevisaoMesExcel;

window.exportPrevisaoDia = exportPrevisaoDia;

window.exportPainelExcelMes = exportPainelExcelMes;
window.exportPainelExcelDia = exportPainelExcelDia;

// Filtro global do modo de recebimento (Todos | SÃ³ Conta | SÃ³ Gravame)
window.bcFiltroModo = window.bcFiltroModo || 'todos'; // 'todos' | 'conta' | 'gravame'
// ==================== CONCILIACAO BANCARIA (regra v28) ====================
// previsto (agenda Rede) x depositado (extrato de conferencia da Rede) + ajustes
//
// A Rede desconta cobrancas (aluguel de maquininha, taxa de antecipacao) direto
// do deposito: "cobrado nos recebiveis". Sem somar esses ajustes de volta, o dia
// sempre fecha a menor. A identidade e:
//     depositado = previsto - ajustes   ->   depositado - previsto + ajustes = 0
//
// Compara duas fontes da PROPRIA Rede, nao o extrato do Itau - que entra so como
// referencia de quanto ja passou pela conta. Tolerancia de R$ 5 no dia.
let _cbCache = null;

async function carregarConcilBancaria(){
  if(_cbCache && _cbCache.ano===ANO_ATIVO && _cbCache.cnpj===CNPJ_ID) return _cbCache.dados;
  const ids = (CNPJ_ID === "ALL") ? window.CAV_ALL_IDS : [CNPJ_ID];
  const HDR = {apikey:SUPA_KEY, Authorization:'Bearer '+SUPA_KEY,
               'Content-Type':'application/json', 'Content-Profile':'upcard'};
  const partes = await Promise.all(ids.map(async id=>{
    const r = await fetch(SUPA_URL+'/rest/v1/rpc/fn_concil_rede_dia', {
      method:'POST', headers:HDR, cache:'no-store',
      body: JSON.stringify({p_cnpj_id:id, p_ano:ANO_ATIVO})
    });
    if(!r.ok) throw new Error('HTTP '+r.status+' ao consultar conciliacao');
    return r.json();
  }));
  // consolida por dia somando as empresas
  const map = {};
  partes.flat().forEach(r=>{
    const m = map[r.data] || (map[r.data] = {data:r.data, previsto:0, depositado:0, ajustes:0, qtd_prev:0});
    m.previsto   += +r.previsto   || 0;
    m.depositado += +r.depositado || 0;
    m.ajustes    += +r.ajustes    || 0;
    m.qtd_prev   += +r.qtd_prev   || 0;
  });
  const dados = Object.values(map).map(d=>{
    d.diferenca = d.depositado - d.previsto + d.ajustes;
    d.status = Math.abs(d.diferenca) < 5 ? 'ok'
             : d.ajustes > 0            ? 'ajuste'
             : (d.depositado === 0 && d.previsto > 0) ? 'sem_deposito'
             : 'divergente';
    return d;
  }).sort((a,b)=>a.data.localeCompare(b.data));
  _cbCache = {ano:ANO_ATIVO, cnpj:CNPJ_ID, dados};
  return dados;
}

function selectBcFiltro(modo){ window.bcFiltroModo = modo; rBancario(); }
function selectMesBanc(m){ bcMesAtivo = m; rBancario(); }

function rBancario(){
  const box = document.getElementById("bcC");
  box.innerHTML = '<div class="cc" style="text-align:center;padding:36px"><p style="color:var(--g500)">Conciliando agenda da Rede com os depÃ³sitos...</p></div>';
  carregarConcilBancaria().then(dados=>{
    if(!dados.length){ box.innerHTML = '<div class="cc"><p>Sem dados de conciliaÃ§Ã£o no perÃ­odo.</p></div>'; return; }

    // Filtro De/Ate da barra da pagina define o PERIODO; a aba de mes escolhe o
    // dia-a-dia exibido. Sem isto os KPIs ficavam presos no ultimo mes.
    const f = pf("bancario");
    const rIni = Math.min(f.mi||1, f.mf||12), rFim = Math.max(f.mi||1, f.mf||12);
    const noRange = d => { const m = parseInt(d.data.split("-")[1]); return m>=rIni && m<=rFim; };
    const dadosR = dados.filter(noRange);
    if(!dadosR.length){
      box.innerHTML = '<div class="cc"><p>Sem dados de conciliaÃ§Ã£o no perÃ­odo selecionado.</p></div>';
      ["bcCh1","bcCh2"].forEach(destroyChart);
      document.getElementById("bcMonthTabs").innerHTML = "";
      document.getElementById("bcCalGrid").innerHTML = "";
      document.querySelector("#bcT tbody").innerHTML = "";
      document.getElementById("bcCats").innerHTML = "";
      return;
    }

    const meses = [...new Set(dadosR.map(d=>parseInt(d.data.split("-")[1])))].sort((a,b)=>a-b);
    if(!bcMesAtivo || !meses.includes(bcMesAtivo)) bcMesAtivo = meses[meses.length-1];
    const mm = String(bcMesAtivo).padStart(2,'0');
    const stFiltro = f.status || "todos";
    // Cards e graficos: periodo inteiro do filtro. Tabela e calendario: mes ativo.
    const rcPeriodo = dadosR;
    const rc = dadosR.filter(d=>d.data.split("-")[1]===mm);

    const T = k => rcPeriodo.reduce((s,d)=>s+(d[k]||0),0);
    const prev = T('previsto'), dep = T('depositado'), aj = T('ajustes'), dif = T('diferenca');
    const nOk  = rcPeriodo.filter(d=>d.status==='ok').length;
    const nAj  = rcPeriodo.filter(d=>d.status==='ajuste').length;
    const nDiv = rcPeriodo.filter(d=>d.status==='divergente').length;
    const nSem = rcPeriodo.filter(d=>d.status==='sem_deposito').length;
    const conciliados = nOk + nAj;
    const pctConc = rcPeriodo.length ? conciliados/rcPeriodo.length*100 : 0;

    const dts = rcPeriodo.map(d=>d.data).sort();
    const lblPeriodo = (rIni===rFim) ? (MES_LBL[rIni]+"/"+ANO_AB)
                                     : (MES_ABR[rIni]+"â†’"+MES_ABR[rFim]+"/"+ANO_AB);
    document.getElementById("bdBanc").textContent =
      (dts.length ? fdate(dts[0]) + " â†’ " + fdate(dts[dts.length-1]) : "â€”") + " Â· " + lblPeriodo;

    // Cobertura parcial: no consolidado, um dia em que so parte das empresas tem
    // comprovante nao cai em 'sem_deposito' (o dia tem deposito > 0), mas fecha
    // muito a menor. Sinalizar como falta de dado, nao como divergencia da Rede.
    const faltando = Math.max(0, prev - aj - dep);
    const coberturaParcial = faltando > Math.max(50, prev*0.01);
    const nota = (nSem>0 || coberturaParcial)
      ? `<div style="margin:0 0 14px;padding:9px 14px;background:#FFF7ED;border:1px solid #FED7AA;border-radius:8px;font-size:12.5px;color:#9A3412"><b>Comprovante de depÃ³sito incompleto no perÃ­odo â€” faltam ${brl(faltando)}.</b> ${nSem>0?nSem+' dia(s) sem nenhum comprovante importado. ':''}A agenda da Rede existe, mas o relatÃ³rio de recebimentos nÃ£o cobre tudo. Importe os meses que faltam antes de tratar a diferenÃ§a como divergÃªncia.</div>`
      : `<div style="margin:0 0 14px;padding:9px 14px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;font-size:12.5px;color:#166534"><b>PerÃ­odo totalmente coberto.</b> Agenda e comprovante de depÃ³sito da Rede disponÃ­veis em todos os dias.</div>`;

    box.innerHTML = nota + '<div class="cg">' + [
      {id:"recebido", l:"Previsto pela Rede", v:brl(prev), s:num(T('qtd_prev'))+" parcelas na agenda", cls:"or"},
      {id:"recebido", l:"Depositado pela Rede", v:brl(dep), s:"comprovante de depÃ³sito", cls:"gn"},
      {id:"recebido", l:"Ajustes Descontados", v:brl(aj), s:aj>0?"aluguel / antecipaÃ§Ã£o":"nenhum no mÃªs", cls:"pu"},
      {id:"recebido", l:"DiferenÃ§a", v:brl(dif), s:Math.abs(dif)<5?"conciliado":"requer verificaÃ§Ã£o", cls:Math.abs(dif)<5?"gn":"rd"},
      {id:"recebido", l:"Dias Conciliados", v:conciliados+"/"+rcPeriodo.length, s:pct(pctConc)+" do perÃ­odo", cls:pctConc>=99?"gn":(pctConc>=90?"or":"rd")},
      {id:"recebido", l:"Dias Divergentes", v:nDiv, s:nDiv?"acima de R$ 5,00":"nenhum", cls:nDiv>0?"rd":"gn"}
    ].map(mkCard).join("") + '</div>';

    // abas de mes
    document.getElementById("bcMonthTabs").innerHTML = meses.map(m=>{
      const tot = dadosR.filter(d=>parseInt(d.data.split("-")[1])===m).reduce((s,d)=>s+d.depositado,0);
      return `<div class="month-tab ${m===bcMesAtivo?'ac':''}" onclick="selectMesBanc(${m})">${MES_LBL[m]||MES_ABR[m]}/${ANO_AB} <span class="mt-val">${brlK(tot)}</span></div>`;
    }).join("");

    renderBcCalendar(rc);   // calendario sempre mostra o mes inteiro, sem o filtro de status

    const rcTab = (stFiltro==="todos") ? rc : rc.filter(d=>d.status===stFiltro);
    document.querySelector("#bcT tbody").innerHTML = (rcTab.length ? rcTab : []).map(d=>{
      const sCls = d.status==="ok"?"sok":d.status==="ajuste"?"sdf":d.status==="sem_deposito"?"sna":"ser";
      const sLbl = d.status==="ok"?"Conciliado":d.status==="ajuste"?"Ajuste":d.status==="sem_deposito"?"Sem depÃ³sito":"Divergente";
      return `<tr><td>${fdate(d.data)}</td><td class="tr">${num(d.qtd_prev)}</td>`
        + `<td class="tr">${brl(d.previsto)}</td>`
        + `<td class="tr" style="color:var(--ok)">${brl(d.depositado)}</td>`
        + `<td class="tr" style="color:#9333EA">${d.ajustes>0?brl(d.ajustes):'â€”'}</td>`
        + `<td class="tr" style="color:${Math.abs(d.diferenca)<5?'var(--ok)':'var(--er)'};font-weight:600">${brl(d.diferenca)}</td>`
        + `<td class="txc"><span class="${sCls}">${sLbl}</span></td></tr>`;
    }).join("")
    + (function(){
        const S = k => rcTab.reduce((a,d)=>a+(d[k]||0),0);
        return `<tr style="background:var(--nbg);font-weight:800"><td>TOTAL ${MES_ABR[bcMesAtivo]}</td><td class="tr">${num(S('qtd_prev'))}</td>`
          + `<td class="tr">${brl(S('previsto'))}</td><td class="tr">${brl(S('depositado'))}</td><td class="tr">${brl(S('ajustes'))}</td>`
          + `<td class="tr">${brl(S('diferenca'))}</td><td></td></tr>`;
      })();

    // graficos
    const lbls = rcTab.map(d=>fdate(d.data).slice(0,5));
    makeChart("bcCh1","bar",{labels:lbls,datasets:[
      {label:"Previsto",   data:rcTab.map(d=>d.previsto),   backgroundColor:"#E8922A"},
      {label:"Depositado", data:rcTab.map(d=>d.depositado), backgroundColor:"#16A34A"}
    ]},{responsive:true,maintainAspectRatio:false,plugins:{tooltip:{callbacks:{label:c=>c.dataset.label+": "+brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});

    const comp = [
      {l:"Conciliados",  v:nOk,  c:"#16A34A"},
      {l:"Com ajuste",   v:nAj,  c:"#9333EA"},
      {l:"Divergentes",  v:nDiv, c:"#DC2626"},
      {l:"Sem depÃ³sito", v:nSem, c:"#94A3B8"}
    ].filter(x=>x.v>0);
    makeChart("bcCh2","doughnut",{labels:comp.map(c=>c.l),datasets:[{data:comp.map(c=>c.v),backgroundColor:comp.map(c=>c.c)}]},
      {responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"right"},tooltip:{callbacks:{label:c=>c.label+": "+c.parsed+" dia(s)"}}}});

    // composicao por origem do extrato (referencia)
    const cb = DATA.conciliacao_bancaria || {};
    const det = cb.extrato_dia_detalhe || {};
    const catMap = {};
    Object.keys(det).forEach(dt=>{
      if(dt.split("-")[1]!==mm) return;
      const arr = Array.isArray(det[dt]) ? det[dt] : (det[dt].itens||[]);
      arr.forEach(it=>{ const o=it.origem; if(!catMap[o]) catMap[o]=[0,0]; catMap[o][0]+=1; catMap[o][1]+=it.valor; });
    });
    const cats = Object.keys(catMap).map(o=>({categoria:o,qtd:catMap[o][0],total:catMap[o][1]})).sort((a,b)=>b.total-a.total);
    const totExt = cats.reduce((s,c)=>s+c.total,0);
    document.getElementById("bcCats").innerHTML = cats.length
      ? '<p style="font-size:12.5px;color:var(--g500);margin:0 0 10px">CrÃ©ditos que passaram pela conta do ItaÃº no mÃªs â€” referÃªncia, nÃ£o base da conciliaÃ§Ã£o acima.</p>'
        + '<table><thead><tr><th>Origem</th><th class="tr">Qtd</th><th class="tr">Valor</th><th class="tr">Share</th></tr></thead><tbody>'
        + cats.map(c=>`<tr><td><strong>${c.categoria}</strong></td><td class="tr">${num(c.qtd)}</td><td class="tr"><strong>${brl(c.total)}</strong></td><td class="tr">${pct(totExt?c.total/totExt*100:0)}</td></tr>`).join("")
        + `<tr class="tot" style="background:var(--nbg);font-weight:800"><td>TOTAL</td><td class="tr">â€”</td><td class="tr">${brl(totExt)}</td><td class="tr">100,00%</td></tr></tbody></table>`
      : '<p style="color:var(--g500);font-size:13px">Sem extrato bancÃ¡rio importado neste mÃªs.</p>';

    document.getElementById("bcI") && (document.getElementById("bcI").innerHTML = '');
  }).catch(e=>{
    box.innerHTML = '<div class="cc"><p style="color:var(--er)">Erro ao carregar: '+e.message+'</p></div>';
    console.error('rBancario:', e);
  });
}

function renderBcCalendar(rc){
  const m = bcMesAtivo;
  document.getElementById("bcCalTitle").textContent = `${MES_LBL[m]||MES_ABR[m]} ${ANO_ATIVO}`;
  const ano = ANO_ATIVO;
  const ultDia = new Date(ano, m, 0).getDate();
  const offset = (new Date(ano, m-1, 1).getDay()+6)%7;
  const byDate = {};
  (rc||[]).forEach(d=>{ byDate[d.data]=d; });
  const cells = ["Seg","Ter","Qua","Qui","Sex","SÃ¡b","Dom"].map(d=>`<div class="cal-dow">${d}</div>`);
  for(let i=0;i<offset;i++) cells.push(`<div class="conc-cell empty"></div>`);
  for(let d=1;d<=ultDia;d++){
    const dStr = ano+"-"+String(m).padStart(2,'0')+"-"+String(d).padStart(2,'0');
    const data = byDate[dStr];
    if(!data){ cells.push(`<div class="conc-cell empty"><div class="cc-day">${d}</div></div>`); continue; }
    let bg = "";
    if(data.status==="ok")            bg = "background:linear-gradient(180deg,#FFF,#F0FDF4);border-color:var(--ok);";
    else if(data.status==="ajuste")   bg = "background:linear-gradient(180deg,#FFF,#FAF5FF);border-color:#C4B5FD;";
    else if(data.status==="sem_deposito") bg = "background:linear-gradient(180deg,#FFF,#F8FAFC);border-color:#CBD5E1;";
    else                              bg = "background:linear-gradient(180deg,#FFF,#FEF2F2);border-color:var(--er);";
    const okDia = Math.abs(data.diferenca) < 5;
    cells.push(`<div class="conc-cell has-data" style="${bg}" onclick="openBancarioDia('${dStr}')">
      <div class="cc-day">${d}</div>
      <div class="cc-prev" style="color:var(--g500)">Prev: ${brlK(data.previsto)}</div>
      <div class="cc-rec" style="color:${okDia?'var(--ok)':'var(--wn)'}">${okDia?'âœ“':'âš '} ${brlK(data.depositado)}</div>
      ${data.ajustes>0?`<div class="cc-prev" style="color:#9333EA">Ajuste: ${brlK(data.ajustes)}</div>`:''}
      <div class="cc-dif" style="color:${okDia?'var(--ok)':'var(--er)'}">${okDia?'conciliado':brl(data.diferenca)}</div>
    </div>`);
  }
  document.getElementById("bcCalGrid").innerHTML = cells.join("");
}

// openBancarioDia movida para script_v17_extra.js





// === TAXAS ===

function rTaxas(){
  const T = DATA.taxas_contrato;
  const mensal = DATA.taxas_auditoria_mensal;
  // usa o filtro da propria pagina, nao o de currentPage: renderizar Taxas sem
  // navegar (boot, re-render) pegava o range de outra tela
  const range = getMonthRangeP("taxas");
  // Agregar grupos no perÃ­odo selecionado
  const grupos = {};
  let resQtd=0, resBruto=0, resAplicado=0, resContratado=0;
  Object.keys(mensal).forEach(mes=>{
    const m = parseInt(mes);
    if(m < range.mi || m > range.mf) return;
    const d = mensal[mes];
    resQtd += d.qtd_vendas;
    resBruto += d.bruto;
    resAplicado += d.mdr_aplicado;
    resContratado += d.mdr_contratado;
    d.grupos.forEach(g=>{
      const k = g.bandeira+"|"+g.categoria;
      if(!grupos[k]) grupos[k] = {bandeira:g.bandeira, categoria:g.categoria, contratada:g.contratada, qtd:0, bruto:0, mdr_aplicado:0, mdr_contratado:0};
      grupos[k].qtd += g.qtd; grupos[k].bruto += g.bruto;
      grupos[k].mdr_aplicado += g.mdr_aplicado;
      // fn_dashboard_data_v5 nao devolve mdr_contratado dentro do grupo (so no
      // total do mes) - a coluna "Taxa Contrato" zerava por linha enquanto o
      // TOTAL vinha certo. Calcula aqui a partir de bruto x contratada.
      grupos[k].mdr_contratado += (g.mdr_contratado != null)
        ? g.mdr_contratado
        : (g.bruto||0) * (g.contratada||0) / 100;
      if(grupos[k].contratada == null && g.contratada != null) grupos[k].contratada = g.contratada;
    });
  });
  const aud = Object.values(grupos).map(g=>{
    const aplicada = g.bruto ? g.mdr_aplicado/g.bruto*100 : 0;
    const semC = !g.contratada;
    return {...g, aplicada_media: aplicada,
            diff_pp: semC ? 0 : aplicada - g.contratada,
            diff_mdr: semC ? 0 : g.mdr_aplicado - g.mdr_contratado,
            status: semC ? "sem_contrato" : (Math.abs(aplicada - g.contratada) < 0.01 ? "ok" : "divergente")};
  }).sort((a,b)=>a.bandeira.localeCompare(b.bandeira) || a.categoria.localeCompare(b.categoria));
  const diffTotal = resAplicado - resContratado;
  document.getElementById("bdTax").textContent = num(resQtd)+" vendas Â· "+tabRangeP("taxas");
  const diffCls = diffTotal > 100 ? "rd" : diffTotal < -100 ? "gn" : "or";
  const diffSinal = diffTotal > 0 ? "a maior (custo extra)" : diffTotal < 0 ? "a menor (economia)" : "neutro";
  document.getElementById("taxC").innerHTML = [
    {id:"total", l:"Vendas Auditadas", v:num(resQtd), s:"crÃ©dito + dÃ©bito Rede", cls:"or"},
    {id:"total", l:"Bruto Auditado", v:brl(resBruto), s:""},
    {id:"mdr", l:"Taxa Aplicada", v:brl(resAplicado), s:resBruto?pct(resAplicado/resBruto*100)+" efetivo":"â€”", cls:"rd"},
    {id:"mdr", l:"Taxa Contratada", v:brl(resContratado), s:resBruto?pct(resContratado/resBruto*100)+" teÃ³rico":"â€”"},
    {id:"mdr", l:"DiferenÃ§a", v:brl(Math.abs(diffTotal)), s:diffSinal, cls:diffCls},
    {id:"mdr", l:"Categorias OK", v:aud.filter(a=>a.status==="ok").length+"/"+aud.filter(a=>a.status!=="sem_contrato").length, s:aud.some(a=>a.status==="sem_contrato")?aud.filter(a=>a.status==="sem_contrato").length+" sem taxa cadastrada":"sem divergÃªncia", cls:aud.some(a=>a.status==="sem_contrato")?"or":"gn"}
  ].map(mkCard).join("");
  // Tabela de taxas contratadas
  const bands = Object.keys(T);
  const cats = [["debito","DÃ©bito"],["vista","CrÃ©dito Ã  Vista"],["p2_6","CrÃ©dito 2-6x"],["p7_12","CrÃ©dito 7-12x"]];
  let html = '<table class="tax-tbl"><thead><tr><th>Modalidade</th>';
  bands.forEach(b => html += `<th>${b}</th>`);
  html += '</tr></thead><tbody>';
  cats.forEach(([key, lbl])=>{
    html += `<tr><td>${lbl}</td>`;
    bands.forEach(b=>{
      const v = T[b][key];
      html += v == null ? '<td><span class="nd">â€”</span></td>' : `<td><span class="pct">${pct(v)}</span></td>`;
    });
    html += '</tr>';
  });
  html += '</tbody></table>';
  document.getElementById("taxContratoTbl").innerHTML = html;
  // Auditoria filtrada
  let aud_html = '<table class="tax-tbl"><thead><tr><th>Bandeira</th><th>Categoria</th><th class="tr">Qtd</th><th class="tr">Bruto</th><th class="tr">Contratada</th><th class="tr">Aplicada (mÃ©dia)</th><th class="tr">Diff (pp)</th><th class="tr">Taxa Aplicada</th><th class="tr">Taxa Contrato</th><th class="tr">DiferenÃ§a R$</th></tr></thead><tbody>';
  aud.forEach(a=>{
    const diffCls = Math.abs(a.diff_pp) < 0.01 ? "aud-diff-ok" : a.diff_pp > 0 ? "aud-diff-up" : "aud-diff-down";
    const diffMdrCls = Math.abs(a.diff_mdr) < 1 ? "aud-diff-ok" : a.diff_mdr > 0 ? "aud-diff-up" : "aud-diff-down";
    const semContrato = !a.contratada;
    aud_html += `<tr><td>${a.bandeira}</td><td>${a.categoria}</td><td class="tr">${num(a.qtd)}</td><td class="tr">${brl(a.bruto)}</td><td class="tr">${semContrato?'<span class="nd" title="taxa nÃ£o cadastrada no contrato">â€”</span>':'<strong>'+pct(a.contratada)+'</strong>'}</td><td class="tr">${pct(a.aplicada_media)}</td><td class="tr ${semContrato?'':diffCls}">${semContrato?'<span class="nd">â€”</span>':(a.diff_pp>0?'+':'')+a.diff_pp.toFixed(3).replace('.',',')}</td><td class="tr">${brl(a.mdr_aplicado)}</td><td class="tr">${semContrato?'<span class="nd">â€”</span>':brl(a.mdr_contratado)}</td><td class="tr ${semContrato?'':diffMdrCls}">${semContrato?'<span class="nd">â€”</span>':brl(a.diff_mdr)}</td></tr>`;
  });
  aud_html += `<tr style="background:var(--nbg);font-weight:800"><td colspan="2">TOTAL</td><td class="tr">${num(resQtd)}</td><td class="tr">${brl(resBruto)}</td><td></td><td></td><td></td><td class="tr">${brl(resAplicado)}</td><td class="tr">${brl(resContratado)}</td><td class="tr ${diffTotal>0?'aud-diff-up':'aud-diff-down'}">${brl(diffTotal)}</td></tr>`;
  aud_html += '</tbody></table>';
  document.getElementById("taxAuditTbl").innerHTML = aud_html;
  makeChart("taxCh1","bar",{labels:aud.map(a=>a.bandeira+" Â· "+a.categoria),datasets:[{label:"DiferenÃ§a (R$)",data:aud.map(a=>a.diff_mdr),backgroundColor:aud.map(a=>a.diff_mdr>0?"#DC2626":"#16A34A")}]},{indexAxis:"y",responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>brl(c.parsed.x)}}},scales:{x:{ticks:{callback:v=>brl(v)}}}});
  makeChart("taxCh2","bar",{labels:aud.map(a=>a.bandeira+" Â· "+a.categoria),datasets:[{label:"Contratada",data:aud.map(a=>a.contratada),backgroundColor:"#16A34A"},{label:"Aplicada",data:aud.map(a=>a.aplicada_media),backgroundColor:"#E8922A"}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+pct(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>v.toFixed(2)+"%"}}}});
  const ins = [];
  if(Math.abs(diffTotal) > 100){
    ins.push({t: diffTotal>0?"danger":"success", icon: diffTotal>0?"!":"âœ“", text: `No perÃ­odo ${tabRangeP("taxas")}: diferenÃ§a total de <strong>${brl(Math.abs(diffTotal))}</strong> ${diffSinal}.`});
  } else {
    ins.push({t:"success",icon:"âœ“",text:`Taxas dentro do contrato no perÃ­odo <strong>${tabRangeP("taxas")}</strong> (diferenÃ§a insignificante: ${brl(diffTotal)}).`});
  }
  aud.filter(a=>a.diff_mdr > 50).forEach(a => {
    ins.push({t:"warning",icon:"!",text:`<strong>${a.bandeira} ${a.categoria}</strong>: aplicado ${pct(a.aplicada_media)} vs contratado ${pct(a.contratada)} â€” impacto ${brl(a.diff_mdr)}.`});
  });
  ins.push({t:"info",icon:"i",text:`Esta pÃ¡gina agora responde ao filtro <strong>De/AtÃ©</strong> no topo. Mude para comparar perÃ­odos diferentes.`});
  document.getElementById("taxI").innerHTML = ins.map(i=>`<div class="ii ${i.t}"><span class="iic">${i.icon}</span><span class="iit">${i.text}</span></div>`).join("");
}

// === MAQUININHAS ===
function rMaquininhas(){
  const M = DATA.maquininhas || [];
  const R = DATA.maquininhas_resumo || {qtd:0,qtd_ativa:0,mensalidade_integral:0,desconto_total:0,cobrado:0};

  // Sem frota cadastrada: explica, em vez de exibir um painel zerado sem contexto
  if(!M.length){
    document.getElementById("bdMaq").textContent = "sem frota cadastrada";
    document.getElementById("maqC").innerHTML =
      '<div class="cc" style="text-align:center;padding:48px 24px">'
      + '<h3 style="border:none;padding:0;justify-content:center;margin:0 0 8px">Nenhuma maquininha cadastrada para esta empresa</h3>'
      + '<p style="font-size:13px;color:var(--g500);max-width:600px;margin:0 auto;line-height:1.6">'
      + 'A frota vem do <strong>Portal Rede &rarr; planos e taxas &rarr; meu aluguel</strong>. '
      + 'Cadastre os equipamentos em <code>upcard.maquininhas</code> para acompanhar mensalidade contratada, '
      + 'isen&ccedil;&atilde;o por Adapt e valor efetivamente cobrado.</p></div>';
    ["maqCh1","maqCh2"].forEach(destroyChart);
    const tbv = document.querySelector("#maqT tbody"); if(tbv) tbv.innerHTML = "";
    return;
  }

  const isento = R.cobrado === 0 && R.desconto_total > 0;
  document.getElementById("bdMaq").textContent = R.qtd + " maquininhas Â· "+R.qtd_ativa+" ativas";

  document.getElementById("maqC").innerHTML = '<div class="cg">' + [
    {id:"total", l:"Total Maquininhas", v:R.qtd, s:R.qtd_ativa+" ativas Â· "+(R.qtd-R.qtd_ativa)+" em troca/devoluÃ§Ã£o", cls:"or"},
    {id:"total", l:"Mensalidade Integral", v:brl(R.mensalidade_integral), s:"valor de tabela por mÃªs"},
    {id:"recebido", l:"Economia com IsenÃ§Ã£o", v:brl(R.desconto_total), s:"Adapt Â· "+pct(R.mensalidade_integral?R.desconto_total/R.mensalidade_integral*100:0)+" da mensalidade", cls:"gn"},
    {id:"recebido", l:"Cobrado no MÃªs", v:brl(R.cobrado), s:isento?"isenÃ§Ã£o total":"valor mensal", cls:isento?"gn":"or"},
    {id:"total", l:"Economia Anualizada", v:brl(R.desconto_total*12), s:"se a isenÃ§Ã£o se mantiver", cls:"gn"}
  ].map(mkCard).join("") + '</div>'
  + (isento ? '<div style="margin:14px 0 0;padding:10px 14px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;font-size:12.5px;color:#166534">'
     + '<b>Aluguel 100% isento neste mÃªs</b> â€” a Rede zera a mensalidade das '+R.qtd+' maquininhas por atingimento de faturamento (programa Adapt). '
     + 'A isenÃ§Ã£o Ã© recalculada todo mÃªs: se o faturamento cair, a cobranÃ§a de '+brl(R.mensalidade_integral)+'/mÃªs volta.</div>' : '');
  
  // Por modelo
  const porModelo = {};
  M.forEach(m=>{
    const k = m.modelo;
    if(!porModelo[k]) porModelo[k] = {qtd:0, mensal:0};
    porModelo[k].qtd++;
    porModelo[k].mensal += m.mensalidade;
  });
  const modelosArr = Object.entries(porModelo);
  makeChart("maqCh1","doughnut",{labels:modelosArr.map(m=>m[0]+" ("+m[1].qtd+")"),datasets:[{data:modelosArr.map(m=>m[1].qtd),backgroundColor:["#E8922A","#1B3A5C","#32B68D","#9333EA"]}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"right"},tooltip:{callbacks:{label:c=>c.label}}}});
  
  makeChart("maqCh2","bar",{labels:["Mensalidade Integral","Desconto Aplicado","Cobrado Real"],datasets:[{data:[R.mensalidade_integral, -R.desconto_total, R.cobrado],backgroundColor:["#1B3A5C","#16A34A","#E8922A"]}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>brl(Math.abs(c.parsed.y))}}},scales:{y:{ticks:{callback:v=>brl(v)}}}});
  
  document.querySelector("#maqT tbody").innerHTML = M.map(m=>{
    const sCls = m.situacao==="ativa" ? "maq-ativa" : "maq-troca";
    return `<tr><td><strong>${m.modelo}</strong></td><td>${m.serial}</td><td>${m.instalacao}</td><td class="txc"><span class="maq-badge ${sCls}">${m.situacao}</span></td><td class="tr">${brl(m.mensalidade)}</td><td class="tr" style="color:var(--ok)">âˆ’${brl(m.desconto)}</td><td>${m.tipo}</td><td class="tr"><strong>${brl(m.cobrado)}</strong></td></tr>`;
  }).join("") + `<tr style="background:var(--nbg);font-weight:800"><td colspan="4">TOTAL (${R.qtd})</td><td class="tr">${brl(R.mensalidade_integral)}</td><td class="tr" style="color:var(--ok)">âˆ’${brl(R.desconto_total)}</td><td></td><td class="tr">${brl(R.cobrado)}</td></tr>`;
}

// === CAIXA PROJETADO REDESENHADO ===

// === BOOK EXECUTIVO ===
function rBook(){
  const f = pf("book");
  const mesNum = f.mes;
  const ano = f.ano || ANO_ATIVO;
  const mesStr = ano + "-" + String(mesNum).padStart(2,"0");
  document.getElementById("bdBook").textContent = MES_LBL[mesNum]+"/"+ano;
  
  // Buscar dados do mÃªs
  const fat = (DATA.faturamento_v2||[]).find(x=>x.mes===mesStr) || {faturamento_bruto:0, faturamento_liquido:0, taxas:0, ja_recebido:0, vencido:0, a_receber:0, qtd_vendas:0, qtd_recebido:0};
  const v = DATA.caixa;
  const md = v.mensal[mesStr] || {qtd:0,bruto:0,liquido:0,taxa:0,modalidades:[],bandeiras:[]};
  
  // MÃªs anterior para comparaÃ§Ã£o
  const mesAntNum = mesNum - 1 === 0 ? 12 : mesNum - 1;
  const mesAnt = ano + "-" + String(mesAntNum).padStart(2,"0");
  const fatAnt = (DATA.faturamento_v2||[]).find(x=>x.mes===mesAnt) || {faturamento_bruto:0};
  const variacao = fatAnt.faturamento_bruto ? ((fat.faturamento_bruto/fatAnt.faturamento_bruto-1)*100) : 0;
  
  // Cancelamentos do mÃªs
  const canc = (DATA.cancelamentos?.por_mes||[]).filter(c=>c.mes===mesStr);
  const cancVal = canc.filter(c=>c.status==="cancelada"||c.status==="desfeita"||c.status==="devolvido").reduce((s,c)=>s+c.valor,0);
  const cancQtd = canc.filter(c=>c.status==="cancelada"||c.status==="desfeita"||c.status==="devolvido").reduce((s,c)=>s+c.qtd,0);
  
  // PIX share
  const pixMod = md.modalidades?.find(m=>m.nome==="PIX");
  const pixShare = (pixMod && md.bruto) ? (pixMod.bruto/md.bruto*100) : 0;
  
  // Ticket mÃ©dio
  const ticket = md.qtd ? md.bruto/md.qtd : 0;
  
  // ConciliaÃ§Ã£o
  const concBanc = DATA.conciliacao_bancaria;
  const dias_ok = concBanc?.rede_resumo?.dias_ok || 0;
  const dias_div = concBanc?.rede_resumo?.dias_divergente || 0;
  
  // Taxas
  const tx_mensal = DATA.taxas_auditoria_mensal?.[String(mesNum)] || {bruto:0,mdr_aplicado:0,mdr_contratado:0,diff_total:0};
  
  // === SEÃ‡Ã•ES DO BOOK ===
  let html = '';
  
  // SeÃ§Ã£o 1: Resumo Executivo
  html += `<div class="book-slide">
    <div class="book-num">01</div>
    <h2 class="book-title">Resumo Executivo</h2>
    <h3 class="book-sub">Performance financeira de ${MES_LBL[mesNum]}/${ano}</h3>
    <div class="book-kpis">
      <div class="book-kpi"><div class="bk-l">Faturamento Bruto</div><div class="bk-v">${brl(fat.faturamento_bruto)}</div><div class="bk-s">${num(fat.qtd_vendas)} transaÃ§Ãµes</div></div>
      <div class="book-kpi ok"><div class="bk-l">JÃ¡ Recebido</div><div class="bk-v">${brl(fat.ja_recebido)}</div><div class="bk-s">${pct(fat.pct_recebido||0)} do lÃ­quido</div></div>
      <div class="book-kpi rd"><div class="bk-l">Taxas Pagas</div><div class="bk-v">${brl(fat.taxas)}</div><div class="bk-s">${fat.faturamento_bruto?pct(fat.taxas/fat.faturamento_bruto*100):"â€”"}</div></div>
      <div class="book-kpi"><div class="bk-l">Ticket MÃ©dio</div><div class="bk-v">${brl(ticket)}</div><div class="bk-s">por venda</div></div>
      <div class="book-kpi"><div class="bk-l">PIX</div><div class="bk-v">${pct(pixShare)}</div><div class="bk-s">do faturamento</div></div>
      <div class="book-kpi"><div class="bk-l">Cancelamentos</div><div class="bk-v">${cancQtd}</div><div class="bk-s">${brl(cancVal)}</div></div>
    </div>
  </div>`;
  
  // SeÃ§Ã£o 2: EvoluÃ§Ã£o
  const seta = variacao > 0 ? "â†‘" : variacao < 0 ? "â†“" : "â†’";
  const corVar = variacao > 0 ? "var(--ok)" : "var(--er)";
  html += `<div class="book-slide">
    <div class="book-num">02</div>
    <h2 class="book-title">EvoluÃ§Ã£o</h2>
    <h3 class="book-sub">Comparativo com ${MES_LBL[mesAntNum]}/${ano}</h3>
    <div class="book-kpis">
      <div class="book-kpi"><div class="bk-l">${MES_LBL[mesAntNum]}/${ano}</div><div class="bk-v">${brl(fatAnt.faturamento_bruto)}</div></div>
      <div class="book-kpi ${variacao>=0?'ok':'rd'}"><div class="bk-l">${MES_LBL[mesNum]}/${ano}</div><div class="bk-v">${brl(fat.faturamento_bruto)}</div></div>
      <div class="book-kpi"><div class="bk-l">VariaÃ§Ã£o</div><div class="bk-v" style="color:${corVar}">${seta} ${variacao>=0?'+':''}${variacao.toFixed(1).replace('.',',')}%</div></div>
    </div>
    <div class="cc" style="margin-top:18px"><div class="chart-wrap" style="height:280px"><canvas id="bookCh1"></canvas></div></div>
  </div>`;
  
  // SeÃ§Ã£o 3: Modalidades
  html += `<div class="book-slide">
    <div class="book-num">03</div>
    <h2 class="book-title">Por Modalidade</h2>
    <h3 class="book-sub">DistribuiÃ§Ã£o das vendas em ${MES_LBL[mesNum]}/${ano}</h3>
    <table>
      <thead><tr><th>Modalidade</th><th class="tr">Qtd</th><th class="tr">Bruto</th><th class="tr">Share</th></tr></thead>
      <tbody>
      ${(md.modalidades||[]).map(m=>`<tr><td><strong>${m.nome}</strong></td><td class="tr">${num(m.qtd)}</td><td class="tr">${brl(m.bruto)}</td><td class="tr">${pct(md.bruto?m.bruto/md.bruto*100:0)}</td></tr>`).join("")}
      </tbody>
    </table>
  </div>`;
  
  // SeÃ§Ã£o 4: Bandeiras
  html += `<div class="book-slide">
    <div class="book-num">04</div>
    <h2 class="book-title">Por Bandeira</h2>
    <h3 class="book-sub">Ranking de bandeiras em ${MES_LBL[mesNum]}/${ano}</h3>
    <table>
      <thead><tr><th>Bandeira</th><th class="tr">Qtd</th><th class="tr">Bruto</th><th class="tr">Share</th></tr></thead>
      <tbody>
      ${(md.bandeiras||[]).map(b=>`<tr><td><span class="bd-pill" style="background:${BAND_COLORS[b.nome]||"#94A3B8"}">${b.nome}</span></td><td class="tr">${num(b.qtd)}</td><td class="tr">${brl(b.bruto)}</td><td class="tr">${pct(md.bruto?b.bruto/md.bruto*100:0)}</td></tr>`).join("")}
      </tbody>
    </table>
  </div>`;
  
  // SeÃ§Ã£o 5: Recebimentos
  html += `<div class="book-slide">
    <div class="book-num">05</div>
    <h2 class="book-title">Status de Recebimentos</h2>
    <h3 class="book-sub">ComposiÃ§Ã£o do faturamento previsto</h3>
    <div class="book-kpis">
      <div class="book-kpi ok"><div class="bk-l">JÃ¡ Recebido</div><div class="bk-v">${brl(fat.ja_recebido)}</div><div class="bk-s">${pct(fat.pct_recebido||0)}</div></div>
      <div class="book-kpi rd"><div class="bk-l">Vencido</div><div class="bk-v">${brl(fat.vencido)}</div><div class="bk-s">${pct(fat.pct_vencido||0)}</div></div>
      <div class="book-kpi"><div class="bk-l">A Receber</div><div class="bk-v">${brl(fat.a_receber)}</div><div class="bk-s">${pct(fat.pct_a_receber||0)}</div></div>
    </div>
  </div>`;
  
  // SeÃ§Ã£o 6: ConciliaÃ§Ã£o BancÃ¡ria
  html += `<div class="book-slide">
    <div class="book-num">06</div>
    <h2 class="book-title">ConciliaÃ§Ã£o BancÃ¡ria</h2>
    <h3 class="book-sub">Extrato ItaÃº Ã— DepÃ³sitos Rede</h3>
    <div class="book-kpis">
      <div class="book-kpi ok"><div class="bk-l">Dias Conciliados</div><div class="bk-v">${dias_ok}</div><div class="bk-s">sem divergÃªncia</div></div>
      <div class="book-kpi ${dias_div>0?'rd':'ok'}"><div class="bk-l">Dias Divergentes</div><div class="bk-v">${dias_div}</div><div class="bk-s">requer atenÃ§Ã£o</div></div>
      <div class="book-kpi"><div class="bk-l">DiferenÃ§a Total</div><div class="bk-v">${brl(concBanc?.rede_resumo?.diff_total||0)}</div></div>
    </div>
  </div>`;
  
  // SeÃ§Ã£o 7: Auditoria de Taxas
  html += `<div class="book-slide">
    <div class="book-num">07</div>
    <h2 class="book-title">Auditoria de Taxas</h2>
    <h3 class="book-sub">Contratado Ã— Aplicado em ${MES_LBL[mesNum]}/${ano}</h3>
    <div class="book-kpis">
      <div class="book-kpi"><div class="bk-l">Taxa Aplicada</div><div class="bk-v">${brl(tx_mensal.mdr_aplicado||0)}</div></div>
      <div class="book-kpi"><div class="bk-l">Taxa Contratada</div><div class="bk-v">${brl(tx_mensal.mdr_contratado||0)}</div></div>
      <div class="book-kpi ${(tx_mensal.diff_total||0)>50?'rd':'ok'}"><div class="bk-l">DiferenÃ§a</div><div class="bk-v">${brl(tx_mensal.diff_total||0)}</div><div class="bk-s">${(tx_mensal.diff_total||0)>50?"oportunidade":"OK"}</div></div>
    </div>
  </div>`;
  
  // SeÃ§Ã£o 8: ConclusÃ£o Executiva (insights automÃ¡ticos)
  const positivos = [], riscos = [], recom = [];
  if(variacao > 5) positivos.push(`Faturamento cresceu ${variacao.toFixed(1)}% vs mÃªs anterior`);
  if(pixShare > 12) positivos.push(`PIX representa ${pct(pixShare)} do volume â€” economia de taxas`);
  if(dias_div === 0) positivos.push("ConciliaÃ§Ã£o bancÃ¡ria 100% reconciliada");
  if(fat.pct_vencido > 5) riscos.push(`${pct(fat.pct_vencido)} do faturamento estÃ¡ vencido`);
  if((tx_mensal.diff_total||0) > 100) riscos.push(`Taxas aplicadas acima do contratado: ${brl(tx_mensal.diff_total)}`);
  if(cancVal > 0) riscos.push(`${cancQtd} cancelamentos no valor de ${brl(cancVal)}`);
  if(positivos.length === 0) positivos.push("OperaÃ§Ã£o dentro dos padrÃµes esperados");
  if(riscos.length === 0) riscos.push("Nenhum risco relevante identificado");
  recom.push("Continuar monitoramento mensal pela equipe BPO Financeira UP380");
  if((tx_mensal.diff_total||0) > 100) recom.push("Avaliar renegociaÃ§Ã£o de taxas com a Rede");
  if(fat.pct_vencido > 5) recom.push("Verificar parcelas vencidas com a adquirente");
  
  html += `<div class="book-slide">
    <div class="book-num">08</div>
    <h2 class="book-title">ConclusÃ£o Executiva</h2>
    <h3 class="book-sub">RecomendaÃ§Ãµes para a gestÃ£o</h3>
    <div class="book-section ok"><h4>Pontos Positivos</h4><ul>${positivos.map(p=>`<li>${p}</li>`).join("")}</ul></div>
    <div class="book-section rd"><h4>Pontos de AtenÃ§Ã£o</h4><ul>${riscos.map(r=>`<li>${r}</li>`).join("")}</ul></div>
    <div class="book-section or"><h4>RecomendaÃ§Ãµes</h4><ul>${recom.map(r=>`<li>${r}</li>`).join("")}</ul></div>
  </div>`;
  
  document.getElementById("bookContent").innerHTML = html;
  
  // GrÃ¡fico de evoluÃ§Ã£o
  const meses_chart = (DATA.faturamento_v2||[]).slice().map(f=>f.mes);
  const valores_chart = (DATA.faturamento_v2||[]).slice().map(f=>f.faturamento_bruto);
  makeChart("bookCh1","bar",{labels:meses_chart,datasets:[{label:"Faturamento Bruto",data:valores_chart,backgroundColor:meses_chart.map(m=>m===mesStr?"#E8922A":"#1B3A5C")}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
}

// === DIVERGÃŠNCIA E CONCILIAÃ‡ÃƒO BANCÃRIA MODAL EVOLUÃDO ===
function openBancarioDia(dStr){
  const dados = (_cbCache && _cbCache.dados) || [];
  const d = dados.find(x=>x.data===dStr);
  const [y,m,dd] = dStr.split("-");
  const dt = new Date(parseInt(y),parseInt(m)-1,parseInt(dd));
  const dow = DOW_LBL[dt.getDay()];

  if(!d){
    openModal(`ConciliaÃ§Ã£o â€” ${dd}/${m}/${y}`,
      '<div class="desc">Sem agenda nem depÃ³sito da Rede nesta data.</div>');
    return;
  }

  const ok = Math.abs(d.diferenca) < 5;
  const badge = ok
    ? `<span style="background:var(--okbg);color:var(--ok);padding:4px 12px;border-radius:12px;font-weight:700;font-size:11px">âœ“ CONCILIADO</span>`
    : d.status==='ajuste'
    ? `<span style="background:#FAF5FF;color:#7E22CE;padding:4px 12px;border-radius:12px;font-weight:700;font-size:11px">AJUSTE APLICADO</span>`
    : d.status==='sem_deposito'
    ? `<span style="background:#F1F5F9;color:#64748B;padding:4px 12px;border-radius:12px;font-weight:700;font-size:11px">SEM DEPÃ“SITO</span>`
    : `<span style="background:var(--erbg);color:var(--er);padding:4px 12px;border-radius:12px;font-weight:700;font-size:11px">âš  DIVERGÃŠNCIA</span>`;

  let body = `<div class="desc" style="display:flex;justify-content:space-between;align-items:center;background:var(--g50);border-left:4px solid var(--nv);padding:12px 16px;border-radius:8px">
    <div>ConciliaÃ§Ã£o Rede para <strong>${parseInt(dd)}/${m}/${y} (${dow})</strong></div>
    <div>${badge}</div>
  </div>

  <div class="modal-kpis" style="margin-top:14px">
    <div class="mkpi"><div class="mkpi-lab">Previsto pela Rede</div><div class="mkpi-val">${brl(d.previsto)}</div><div style="font-size:11px;color:var(--g500);margin-top:2px">${num(d.qtd_prev)} parcelas na agenda</div></div>
    <div class="mkpi ok"><div class="mkpi-lab">Depositado</div><div class="mkpi-val">${brl(d.depositado)}</div><div style="font-size:11px;color:var(--g500);margin-top:2px">comprovante da Rede</div></div>
    <div class="mkpi pu"><div class="mkpi-lab">Ajustes</div><div class="mkpi-val">${brl(d.ajustes)}</div><div style="font-size:11px;color:var(--g500);margin-top:2px">descontado do recebÃ­vel</div></div>
    <div class="mkpi ${ok?'ok':'rd'}"><div class="mkpi-lab">DiferenÃ§a</div><div class="mkpi-val">${brl(d.diferenca)}</div><div style="font-size:11px;color:var(--g500);margin-top:2px">${ok?'dentro da tolerÃ¢ncia':'acima de R$ 5,00'}</div></div>
  </div>

  <h4 style="margin-top:18px">Como o dia fecha</h4>
  <table><tbody>
    <tr><td>Previsto pela Rede (agenda)</td><td class="tr"><strong>${brl(d.previsto)}</strong></td></tr>
    <tr><td style="color:#9333EA">(âˆ’) Ajustes descontados do recebÃ­vel</td><td class="tr" style="color:#9333EA">${brl(d.ajustes)}</td></tr>
    <tr style="border-top:2px solid var(--bd)"><td><strong>= Esperado no depÃ³sito</strong></td><td class="tr"><strong>${brl(d.previsto - d.ajustes)}</strong></td></tr>
    <tr><td>Depositado pela Rede</td><td class="tr" style="color:var(--ok)"><strong>${brl(d.depositado)}</strong></td></tr>
    <tr class="tot"><td>DIFERENÃ‡A</td><td class="tr" style="color:${ok?'var(--ok)':'var(--er)'}">${brl(d.diferenca)}</td></tr>
  </tbody></table>`;

  if(d.ajustes > 0){
    body += `<div class="desc" style="background:#FAF5FF;border-left-color:#C4B5FD;color:#6B21A8;margin-top:10px">A Rede descontou <strong>${brl(d.ajustes)}</strong> direto do recebÃ­vel deste dia (aluguel de maquininha ou taxa de antecipaÃ§Ã£o). O depÃ³sito sai menor que a agenda por isso â€” nÃ£o Ã© valor faltando.</div>`;
  }
  if(d.status === 'sem_deposito'){
    body += `<div class="desc" style="background:#FFF7ED;border-left-color:#FED7AA;color:#9A3412;margin-top:10px">A agenda prevÃª <strong>${brl(d.previsto)}</strong>, mas o comprovante de depÃ³sito da Rede nÃ£o foi importado para esta data. Suba o relatÃ³rio de recebimentos do mÃªs para conciliar.</div>`;
  }

  // extrato do Itau como referencia
  const ext = ((DATA.conciliacao_bancaria||{}).extrato_dia_detalhe||{})[dStr];
  if(ext && ext.categorias && Object.keys(ext.categorias).length){
    const cats = Object.entries(ext.categorias).sort((a,b)=>b[1].total-a[1].total);
    const tot = cats.reduce((s,[,x])=>s+x.total,0);
    body += `<h4 style="margin-top:18px">ReferÃªncia â€” o que passou pela conta do ItaÃº</h4>
      <p class="tiny" style="color:var(--g500);margin:0 0 8px">NÃ£o entra no cÃ¡lculo acima: o extrato tem defasagem D+N e nÃ£o registra o que foi cedido ao Tribanco.</p>
      <table><thead><tr><th>Origem</th><th class="tr">LanÃ§.</th><th class="tr">Valor</th><th class="tr">Share</th></tr></thead><tbody>`
      + cats.map(([cat,x])=>{
          const key=(dStr+'|'+cat).replace(/[^a-zA-Z0-9-]/g,'_');
          return `<tr class="dd-row" style="cursor:pointer" onclick="toggleDrillOrigem('${dStr}','${cat}','${key}')"><td><span id="cheOr_${key}" style="display:inline-block;width:16px;color:var(--or);font-weight:700">â–¶</span><strong>${cat}</strong></td><td class="tr">${num(x.qtd)}</td><td class="tr">${brl(x.total)}</td><td class="tr">${pct(tot?x.total/tot*100:0)}</td></tr>
          <tr id="drOr_${key}" style="display:none"><td colspan="4" style="padding:0;background:#F8FAFC"><div id="drOrBody_${key}" style="padding:12px 20px"><div class="tiny" style="color:var(--g500)">Carregando...</div></div></td></tr>`;
        }).join("")
      + `<tr class="tot"><td>TOTAL</td><td class="tr">â€”</td><td class="tr">${brl(tot)}</td><td class="tr">100,00%</td></tr></tbody></table>`;
  }

  openModal(`ConciliaÃ§Ã£o BancÃ¡ria â€” ${dd}/${m}/${y}`, body);
}

// === KPI Cancelamentos modal ===
function openCancelamentosDetail(){
  const c = DATA.cancelamentos.resumo;
  const por_mes = DATA.cancelamentos.por_mes;
  const detail = DATA.cancelamentos.canceladas_detalhe||[];
  
  const total_qtd = c.canceladas_qtd + c.chargebacks_qtd + c.negadas_qtd + c.desfeitas_qtd + c.devolvidas_qtd;
  const total_val = c.canceladas_valor + c.chargebacks_valor + c.desfeitas_valor + c.devolvidas_valor;
  
  const title = "<span>Cancelamentos e OcorrÃªncias</span><span class='dow'>"+tabRangeP(currentPage)+"</span>";
  const body = `<div class="desc">VisÃ£o completa das ocorrÃªncias negativas: vendas canceladas, chargebacks, negadas e outras situaÃ§Ãµes.</div>
    <div class="modal-kpis">
      <div class="mkpi rd"><div class="mkpi-lab">Canceladas</div><div class="mkpi-val">${num(c.canceladas_qtd)}</div><div style="font-size:11px;color:var(--g500)">${brl(c.canceladas_valor)}</div></div>
      <div class="mkpi rd"><div class="mkpi-lab">Chargebacks</div><div class="mkpi-val">${num(c.chargebacks_qtd)}</div><div style="font-size:11px;color:var(--g500)">${brl(c.chargebacks_valor)}</div></div>
      <div class="mkpi"><div class="mkpi-lab">Negadas</div><div class="mkpi-val">${num(c.negadas_qtd)}</div><div style="font-size:11px;color:var(--g500)">${brl(c.negadas_valor)}</div></div>
      <div class="mkpi"><div class="mkpi-lab">Desfeitas</div><div class="mkpi-val">${num(c.desfeitas_qtd)}</div><div style="font-size:11px;color:var(--g500)">${brl(c.desfeitas_valor)}</div></div>
      <div class="mkpi"><div class="mkpi-lab">Devolvidas</div><div class="mkpi-val">${num(c.devolvidas_qtd)}</div><div style="font-size:11px;color:var(--g500)">${brl(c.devolvidas_valor)}</div></div>
      <div class="mkpi"><div class="mkpi-lab">Expiradas</div><div class="mkpi-val">${num(c.expiradas_qtd)}</div><div style="font-size:11px;color:var(--g500)">prÃ©-autorizaÃ§Ãµes</div></div>
    </div>
    <h4>EvoluÃ§Ã£o por MÃªs Ã— Status</h4>
    <table><thead><tr><th>MÃªs</th><th>Status</th><th class="tr">Qtd</th><th class="tr">Valor</th></tr></thead><tbody>
    ${por_mes.filter(p=>["negada","desfeita","devolvido"].includes(p.status)).map(p=>`<tr><td><strong>${p.mes}</strong></td><td>${p.status}</td><td class="tr">${num(p.qtd)}</td><td class="tr">${brl(p.valor)}</td></tr>`).join("") || '<tr><td colspan="4" style="text-align:center;color:var(--g500);padding:20px">Sem ocorrÃªncias relevantes no perÃ­odo</td></tr>'}
    </tbody></table>`;
  openModal(title, body);
}

// === Render Adquirentes com filtro ===
function rAdquirentes(){
  const a = aggFilteredP("adquirentes");
  const adqFilter = pf("adquirentes").adq || "todas";
  let adqs = a.adquirentes, bds = a.bandeiras;
  if(adqFilter !== "todas"){
    adqs = adqs.filter(x=>x.nome===adqFilter);
    if(adqFilter==="Rede") bds = bds.filter(b=>!["PIX","Alelo","Pluxee","Ticket","VR"].includes(b.nome));
    else if(adqFilter==="PIX") bds = bds.filter(b=>b.nome==="PIX");
    else if(adqFilter==="Voucher") bds = bds.filter(b=>["Alelo","Pluxee","Ticket","VR"].includes(b.nome));
    else bds = bds.filter(b=>b.nome===adqFilter);
  }
  document.getElementById("adqC").innerHTML = adqs.map(adq=>{
    const c = COLORS[adq.nome]||"#94A3B8";
    return `<div class="cd" style="border-top:3px solid ${c}">${infoBtn("recebido")}<div class="cl">${adq.nome}</div><div class="cv" style="color:${c}">${brl(adq.bruto)}</div><div class="cs">${num(adq.qtd)} Â· Taxa ${pct(adq.mdr_pct)}</div></div>`;
  }).join("");
  const tot = adqs.reduce((s,x)=>s+x.bruto,0) || 1;
  document.querySelector("#adqT tbody").innerHTML = adqs.map(x=>`<tr><td><strong>${x.nome}</strong></td><td class="tr">${num(x.qtd)}</td><td class="tr"><strong>${brl(x.bruto)}</strong></td><td class="tr">${brl(x.liquido)}</td><td class="tr">${pct(x.mdr_pct)}</td><td class="tr">${brl(x.taxa)}</td><td class="tr">${pct(x.bruto/tot*100)}</td></tr>`).join("");
  const totBd = bds.reduce((s,x)=>s+x.bruto,0) || 1;
  document.querySelector("#bdT tbody").innerHTML = bds.map(b=>`<tr><td><span class="bd-pill" style="background:${BAND_COLORS[b.nome]||"#94A3B8"}">${b.nome}</span></td><td class="tr">${num(b.qtd)}</td><td class="tr"><strong>${brl(b.bruto)}</strong></td><td class="tr">${brl(b.liquido)}</td><td class="tr">${pct(b.mdr_pct)}</td><td class="tr">${pct(b.bruto/totBd*100)}</td></tr>`).join("");
  makeChart("adqCh1","bar",{labels:adqs.map(x=>x.nome),datasets:[{data:adqs.map(x=>x.mdr_pct),backgroundColor:adqs.map(x=>COLORS[x.nome]||"#94A3B8")}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>pct(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>v.toFixed(1)+"%"}}}});
  makeChart("adqCh2","doughnut",{labels:bds.map(b=>b.nome),datasets:[{data:bds.map(b=>b.bruto),backgroundColor:bds.map(b=>BAND_COLORS[b.nome]||"#94A3B8")}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"right"},tooltip:{callbacks:{label:c=>c.label+": "+brl(c.parsed)}}}});
}

// === FATURAMENTO EMBUTIDO no Dashboard (SeÃ§Ã£o 1) ===
function renderFaturamentoEmbutido(){
  const range = getMonthRangeP("dashboard");
  const fat = (DATA.faturamento_v2||[]).filter(f=>{const mn=parseInt(f.mes.split("-")[1]); return mn>=range.mi && mn<=range.mf;});
  const tot_bruto = fat.reduce((s,f)=>s+f.faturamento_bruto,0);
  const tot_liq = fat.reduce((s,f)=>s+f.faturamento_liquido,0);
  const tot_taxas = fat.reduce((s,f)=>s+f.taxas,0);
  const tot_recebido = fat.reduce((s,f)=>s+f.ja_recebido,0);
  const tot_vencido = fat.reduce((s,f)=>s+f.vencido,0);
  const tot_a_receber = fat.reduce((s,f)=>s+f.a_receber,0);
  const tot_qtd = fat.reduce((s,f)=>s+f.qtd_vendas,0);
  const target = document.getElementById("dFatC");
  if(!target) return;
  target.innerHTML = [
    {id:"total", l:"Faturamento da CompetÃªncia", v:brl(tot_bruto), s:num(tot_qtd)+" transaÃ§Ãµes", cls:"or"},
    {id:"recebido", l:"Valor JÃ¡ Recebido", v:brl(tot_recebido), s:tot_liq?pct(tot_recebido/tot_liq*100)+" do lÃ­quido":"", cls:"gn"},
    {id:"mdr", l:"Valor de Taxas", v:brl(tot_taxas), s:tot_bruto?pct(tot_taxas/tot_bruto*100)+" do bruto":"", cls:"rd"},
    {id:"vencido", l:"Valor Vencido (NÃ£o Pago)", v:brl(tot_vencido), s:tot_liq?pct(tot_vencido/tot_liq*100)+" do lÃ­quido":"", cls:tot_vencido>1000?"rd":"or"},
    {id:"em_previsao", l:"Valor A Receber", v:brl(tot_a_receber), s:tot_liq?pct(tot_a_receber/tot_liq*100)+" do lÃ­quido":"", cls:"or"}
  ].map(mkCard).join("");
  makeChart("dFatCh1","bar",{labels:fat.map(f=>f.mes),datasets:[
    {label:"JÃ¡ Recebido",data:fat.map(f=>f.ja_recebido),backgroundColor:"#16A34A"},
    {label:"A Receber",data:fat.map(f=>f.a_receber),backgroundColor:"#E8922A"},
    {label:"Vencido",data:fat.map(f=>f.vencido),backgroundColor:"#DC2626"}
  ]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+brl(c.parsed.y)}}},scales:{x:{stacked:true},y:{stacked:true,ticks:{callback:v=>brlK(v)}}}});
}

// === MODAL DO DIA (Painel) â€” adicionar bloco Bar/Delivery ===
// Sobrescrever openDayDetail original
function openDayDetail(dStr){
  const tipo = pf("painel").tipo || "caixa";
  const tipoLbl = tipo==="caixa"?"Data do Caixa":"Data da Venda";
  const calData = tipo==="caixa" ? DATA.calendar_caixa : DATA.calendar_venda;
  const rows = calData[dStr]||[];
  if(!rows.length) return;
  const [y,m,d] = dStr.split("-");
  const dt = new Date(parseInt(y),parseInt(m)-1,parseInt(d));
  const dow = DOW_LBL[dt.getDay()];
  const tBruto = rows.reduce((s,r)=>s+r.bruto,0);
  const tLiq = rows.reduce((s,r)=>s+r.liquido,0);
  const tQtd = rows.reduce((s,r)=>s+r.qtd,0);
  const tTaxa = rows.reduce((s,r)=>s+r.taxa,0);
  
  // === Separar por operaÃ§Ã£o ===
  const opAgg = {bar:{qtd:0,bruto:0,liquido:0}, delivery:{qtd:0,bruto:0,liquido:0}, outros:{qtd:0,bruto:0,liquido:0}};
  rows.forEach(r=>{
    const o = r.operacao || "outros";
    if(!opAgg[o]) opAgg[o] = {qtd:0,bruto:0,liquido:0};
    opAgg[o].qtd += r.qtd; opAgg[o].bruto += r.bruto; opAgg[o].liquido += r.liquido;
  });
  
  const bandAgg = {}, modAgg = {};
  rows.forEach(r=>{
    if(!bandAgg[r.bandeira])bandAgg[r.bandeira]={qtd:0,bruto:0,liquido:0,taxa:0};
    bandAgg[r.bandeira].qtd+=r.qtd;bandAgg[r.bandeira].bruto+=r.bruto;bandAgg[r.bandeira].liquido+=r.liquido;bandAgg[r.bandeira].taxa+=r.taxa;
    if(!modAgg[r.modalidade])modAgg[r.modalidade]={qtd:0,bruto:0};
    modAgg[r.modalidade].qtd+=r.qtd;modAgg[r.modalidade].bruto+=r.bruto;
  });
  const bandList = Object.entries(bandAgg).sort((a,b)=>b[1].bruto-a[1].bruto);
  const modList = Object.entries(modAgg).sort((a,b)=>b[1].bruto-a[1].bruto);
  
  // OperaÃ§Ã£o cards (sempre mostra Bar e Delivery, mesmo se R$ 0)
  const opCards = `<h4>SeparaÃ§Ã£o por OperaÃ§Ã£o</h4>
    <div class="modal-kpis">
      <div class="mkpi" style="border-left-color:#E8922A"><div class="mkpi-lab">Delivery (POS)</div><div class="mkpi-val">${brl(opAgg.delivery.bruto)}</div><div style="font-size:11px;color:var(--g500);margin-top:4px">${num(opAgg.delivery.qtd)} transaÃ§Ãµes Â· ${tBruto?pct(opAgg.delivery.bruto/tBruto*100):"0%"}</div></div>
      <div class="mkpi" style="border-left-color:#1B3A5C"><div class="mkpi-lab">Bar (SMART + TEF)</div><div class="mkpi-val">${brl(opAgg.bar.bruto)}</div><div style="font-size:11px;color:var(--g500);margin-top:4px">${num(opAgg.bar.qtd)} transaÃ§Ãµes Â· ${tBruto?pct(opAgg.bar.bruto/tBruto*100):"0%"}</div></div>
      ${opAgg.outros.bruto>0?`<div class="mkpi" style="border-left-color:#94A3B8"><div class="mkpi-lab">Outros</div><div class="mkpi-val">${brl(opAgg.outros.bruto)}</div><div style="font-size:11px;color:var(--g500);margin-top:4px">${num(opAgg.outros.qtd)} transaÃ§Ãµes Â· ${tBruto?pct(opAgg.outros.bruto/tBruto*100):"0%"}</div></div>`:''}
    </div>`;
  
  openModal(`<span>${parseInt(d)}/${m}/${y}</span><span class="dow">${dow} Â· ${tipoLbl}</span>`, `<div style="text-align:right;margin-bottom:10px"><button onclick="exportPainelDiaDetalhado('${dStr}')" style="padding:10px 18px;background:#16A34A;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:600;font-size:13px">â†“ Exportar Excel â€” Todas as vendas do dia</button></div>` + `
    <div class="modal-kpis">
      <div class="mkpi ok"><div class="mkpi-lab">Total Vendido</div><div class="mkpi-val">${brl(tBruto)}</div></div>
      <div class="mkpi"><div class="mkpi-lab">LÃ­quido</div><div class="mkpi-val">${brl(tLiq)}</div></div>
      <div class="mkpi"><div class="mkpi-lab">TransaÃ§Ãµes</div><div class="mkpi-val">${num(tQtd)}</div></div>
      <div class="mkpi"><div class="mkpi-lab">Ticket MÃ©dio</div><div class="mkpi-val">${brl(tBruto/tQtd)}</div></div>
      <div class="mkpi rd"><div class="mkpi-lab">Taxa Paga</div><div class="mkpi-val">${brl(tTaxa)}</div></div>
      <div class="mkpi"><div class="mkpi-lab">Taxa Efetiva</div><div class="mkpi-val">${pct((tTaxa/tBruto)*100)}</div></div>
    </div>
    ${opCards}
    <h4>Por Bandeira</h4>
    <table><thead><tr><th>Bandeira</th><th class="tr">Qtd</th><th class="tr">Bruto</th><th class="tr">LÃ­quido</th><th class="tr">Taxa</th><th class="tr">Share</th></tr></thead><tbody>
    ${bandList.map(([b,d])=>`<tr><td><span class="bd-pill" style="background:${BAND_COLORS[b]||"#94A3B8"}">${b}</span></td><td class="tr">${num(d.qtd)}</td><td class="tr"><strong>${brl(d.bruto)}</strong></td><td class="tr">${brl(d.liquido)}</td><td class="tr">${pct((d.taxa/d.bruto)*100)}</td><td class="tr">${pct((d.bruto/tBruto)*100)}</td></tr>`).join("")}
    <tr class="tot"><td>TOTAL</td><td class="tr">${num(tQtd)}</td><td class="tr">${brl(tBruto)}</td><td class="tr">${brl(tLiq)}</td><td class="tr">${pct((tTaxa/tBruto)*100)}</td><td class="tr">100,00%</td></tr>
    </tbody></table>
    <h4>Por Modalidade</h4>
    <table><thead><tr><th>Modalidade</th><th class="tr">Qtd</th><th class="tr">Bruto</th><th class="tr">Share</th></tr></thead><tbody>
    ${modList.map(([mod,d])=>`<tr><td>${mod}</td><td class="tr">${num(d.qtd)}</td><td class="tr"><strong>${brl(d.bruto)}</strong></td><td class="tr">${pct((d.bruto/tBruto)*100)}</td></tr>`).join("")}
    </tbody></table>
  `);
}

// === PAINEL â€” completar com EvoluÃ§Ã£o DiÃ¡ria + DoW + Tabela Modalidade ===
function rPainelExtras(){
  const a = aggFilteredP("painel");
  if(!document.getElementById("painelCh3")) return;
  
  makeChart("painelCh3","bar",{labels:a.serieFilt.map(s=>s.data.slice(5)),datasets:[{label:"Vendas",data:a.serieFilt.map(s=>s.bruto),backgroundColor:"#E8922A"}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  
  const dows = ["Seg","Ter","Qua","Qui","Sex","SÃ¡b","Dom"];
  const dowAgg = dows.map(d=>a.serieFilt.filter(s=>s.dow===d).reduce((acc,s)=>{acc.bruto+=s.bruto;return acc;},{bruto:0}));
  makeChart("painelCh4","bar",{labels:dows,datasets:[{data:dowAgg.map(d=>d.bruto),backgroundColor:["#1B3A5C","#2A5A8C","#345B8A","#1B3A5C","#E8922A","#F5A94D","#C97A1E"]}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  
  const tbody = document.querySelector("#painelTm tbody");
  if(tbody){
    tbody.innerHTML = a.modalidades.map(m=>`<tr><td><strong>${m.nome}</strong></td><td class="tr">${num(m.qtd)}</td><td class="tr"><strong>${brl(m.bruto)}</strong></td><td class="tr">${brl(m.taxa)}</td><td class="tr">${brl(m.liquido)}</td><td class="tr">${brl(m.ticket_medio)}</td><td class="tr">${pct(m.share_pct)}</td></tr>`).join("");
  }
}

// Monkey-patch: chamar rPainelExtras apÃ³s rPainel original
const _origPainel = (typeof rPainel === "function") ? rPainel : null;
if(_origPainel){
  rPainel = function(){
    _origPainel.apply(this, arguments);
    rPainelExtras();
  };
  window.rPainel = rPainel;
}

// === INDICADORES DE VENDAS (pÃ¡gina nova, substitui Vendas) ===
function rIndicadores(){
  const ind = DATA.indicadores || {};
  const range = getMonthRangeP("indicadores");
  const momFilt = (ind.mom||[]).filter(m=>{const mn=parseInt(m.mes.split("-")[1]); return mn>=range.mi && mn<=range.mf;});
  
  document.getElementById("bdInd").textContent = "Comparativo Â· " + tabRangeP("indicadores");
  
  // KPIs MoM â€” mostrar o Ãºltimo mÃªs do range com variaÃ§Ã£o
  const ultimo = momFilt[momFilt.length-1];
  if(!ultimo) { document.getElementById("indMomC").innerHTML = '<div class="cd"><div class="cl">Sem dados</div></div>'; return; }
  
  function setaVar(v){
    if(v>0) return `<span style="color:var(--ok);font-weight:700">â†‘ +${v.toFixed(1).replace(".",",")}%</span>`;
    if(v<0) return `<span style="color:var(--er);font-weight:700">â†“ ${v.toFixed(1).replace(".",",")}%</span>`;
    return `<span style="color:var(--g500)">â†’ 0%</span>`;
  }
  
  document.getElementById("indMomC").innerHTML = [
    {l:"Faturamento", v:brl(ultimo.faturamento), s:`vs mÃªs anterior: ${setaVar(ultimo.var_fat)}`, cls:"or"},
    {l:"TransaÃ§Ãµes", v:num(ultimo.qtd), s:`vs mÃªs anterior: ${setaVar(ultimo.var_qtd)}`},
    {l:"Ticket MÃ©dio", v:brl(ultimo.ticket), s:`vs mÃªs anterior: ${setaVar(ultimo.var_ticket)}`},
    {l:"PIX %", v:pct(ultimo.pix_pct), s:"do faturamento", cls:"px"}
  ].map(k=>`<div class="cd"><div class="cl">${k.l} Â· ${ultimo.mes}</div><div class="cv ${k.cls||''}">${k.v}</div><div class="cs">${k.s}</div></div>`).join("");
  
  // YTD
  const y = ind.ytd || {faturamento:0,liquido:0,taxa:0,qtd:0,ticket:0,taxa_pct:0};
  document.getElementById("indYtdC").innerHTML = [
    {l:"Faturamento YTD", v:brl(y.faturamento), cls:"or"},
    {l:"LÃ­quido YTD", v:brl(y.liquido), cls:"gn"},
    {l:"Taxa Total YTD", v:brl(y.taxa), s:pct(y.taxa_pct)+" efetivo", cls:"rd"},
    {l:"TransaÃ§Ãµes YTD", v:num(y.qtd)},
    {l:"Ticket MÃ©dio YTD", v:brl(y.ticket)}
  ].map(k=>`<div class="cd"><div class="cl">${k.l}</div><div class="cv ${k.cls||''}">${k.v}</div><div class="cs">${k.s||''}</div></div>`).join("");
  
  // GrÃ¡fico evoluÃ§Ã£o
  makeChart("indCh1","line",{labels:momFilt.map(m=>m.mes),datasets:[
    {label:"Faturamento",data:momFilt.map(m=>m.faturamento),borderColor:"#E8922A",backgroundColor:"rgba(232,146,42,0.15)",fill:true,tension:0.3}
  ]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  
  // VariaÃ§Ã£o %
  makeChart("indCh2","bar",{labels:momFilt.map(m=>m.mes),datasets:[
    {label:"VariaÃ§Ã£o Faturamento (%)",data:momFilt.map(m=>m.var_fat),backgroundColor:momFilt.map(m=>m.var_fat>=0?"#16A34A":"#DC2626")}
  ]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>c.parsed.y.toFixed(1).replace(".",",")+"%"}}},scales:{y:{ticks:{callback:v=>v.toFixed(0)+"%"}}}});
  
  // Sazonalidade
  const saz = ind.sazonalidade || [];
  makeChart("indCh3","bar",{labels:saz.map(s=>s.dow),datasets:[{data:saz.map(s=>s.bruto_medio),backgroundColor:["#1B3A5C","#2A5A8C","#345B8A","#1B3A5C","#E8922A","#F5A94D","#C97A1E"]}]},{responsive:true,maintainAspectRatio:false,plugins:{legend:{display:false},tooltip:{callbacks:{label:c=>"MÃ©dio/dia: "+brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  
  // Top 5 dias
  const top = ind.top_dias || [];
  document.getElementById("indTopDias").innerHTML = `<table style="width:100%"><thead><tr><th>Data</th><th class="tr">Bruto</th><th class="tr">Qtd</th></tr></thead><tbody>
    ${top.map(t=>`<tr><td><strong>${fdate(t.data)}</strong></td><td class="tr"><strong>${brl(t.bruto)}</strong></td><td class="tr">${num(t.qtd)}</td></tr>`).join("")}
  </tbody></table>`;
  
  // Por modalidade x mÃªs
  const modXMes = ind.modalidade_x_mes || {};
  const modNomes = Object.keys(modXMes);
  const datasets = modNomes.slice(0,5).map((mn, i)=>({
    label: mn,
    data: momFilt.map(m=>modXMes[mn]?.[m.mes] || 0),
    borderColor: ["#E8922A","#1B3A5C","#32B68D","#9333EA","#DC2626"][i],
    backgroundColor: "transparent", tension: 0.3
  }));
  makeChart("indCh4","line",{labels:momFilt.map(m=>m.mes),datasets:datasets},{responsive:true,maintainAspectRatio:false,plugins:{legend:{position:"bottom"},tooltip:{callbacks:{label:c=>c.dataset.label+": "+brl(c.parsed.y)}}},scales:{y:{ticks:{callback:v=>brlK(v)}}}});
  
  // Tabela
  document.querySelector("#indT tbody").innerHTML = momFilt.map(m=>`
    <tr><td><strong>${m.mes}</strong></td>
    <td class="tr">${brl(m.faturamento)}</td>
    <td class="tr">${setaVar(m.var_fat)}</td>
    <td class="tr">${num(m.qtd)}</td>
    <td class="tr">${setaVar(m.var_qtd)}</td>
    <td class="tr">${brl(m.ticket)}</td>
    <td class="tr">${setaVar(m.var_ticket)}</td>
    <td class="tr">${pct(m.pix_pct)}</td>
    </tr>`).join("");
}

// Garantir bindings window
if (typeof window !== "undefined") {
  window.rIndicadores = rIndicadores;
  window.renderFaturamentoEmbutido = renderFaturamentoEmbutido;
  window.openDayDetail = openDayDetail;
  window.rPainelExtras = rPainelExtras;
}

// ====================================================================
// === v20: IMPORTAÃ‡ÃƒO DE ARQUIVOS + GERADOR DE HTML + CAIXA CHECKS ===
// ====================================================================

// Garantir que confirmaÃ§Ãµes exista

// === Helpers ===
const toNumJS = (v) => {
  if(v === null || v === undefined) return 0;
  if(typeof v === "number") return v;
  let s = String(v).trim().replace("R$","").replace(/\s/g,"");
  if(s === "-" || s === "") return 0;
  if(s.includes(",") && (!s.includes(".") || s.lastIndexOf(".") < s.lastIndexOf(","))){
    s = s.replace(/\./g,"").replace(",",".");
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
};

const dateXLSX = (v) => {
  if(v === null || v === undefined) return null;
  if(typeof v === "number"){
    // Excel serial date
    const epoch = new Date(1899, 11, 30).getTime();
    return new Date(epoch + v * 86400000);
  }
  if(typeof v === "string"){
    // Tenta YYYY-MM-DD ou DD/MM/YYYY
    if(/^\d{4}-\d{2}-\d{2}/.test(v)) return new Date(v);
    const m = v.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
    if(m) return new Date(parseInt(m[3]), parseInt(m[2])-1, parseInt(m[1]));
  }
  if(v instanceof Date) return v;
  return null;
};

const dStr = (d) => {
  if(!d || !(d instanceof Date) || isNaN(d.getTime())) return null;
  return d.toISOString().slice(0,10);
};

const horaMin = (v) => {
  if(v === null || v === undefined) return null;
  if(typeof v === "number"){
    // serial date â€” fraÃ§Ã£o do dia
    const hours = Math.floor(v * 24);
    const mins = Math.floor((v * 24 - hours) * 60);
    return hours*60 + mins;
  }
  if(typeof v === "string"){
    const m = v.match(/(\d{1,2}):(\d{2})/);
    if(m) return parseInt(m[1])*60 + parseInt(m[2]);
  }
  if(v instanceof Date){
    return v.getUTCHours()*60 + v.getUTCMinutes();
  }
  return null;
};

const opPorCodigo = (cod) => {
  if(!cod) return "outros";
  const s = String(cod).toUpperCase().trim();
  if(s.startsWith("SD") || s.startsWith("KN")) return "bar";
  if(s.startsWith("SV") || s.startsWith("SN")) return "delivery";
  if(s.startsWith("PV")) return "bar";
  return "outros";
};

const normMod = (mod, tipo, parc) => {
  const m = String(mod || "").toLowerCase();
  const t = String(tipo || "").toLowerCase();
  let p = 1;
  try{ p = parseInt(parseFloat(parc)) || 1; } catch(e){}
  if(m.includes("pix")) return "PIX";
  if(m === "crÃ©dito") return p>1 ? `CrÃ©dito Parcelado (${p}x)` : "CrÃ©dito Ã  Vista";
  if(m === "dÃ©bito") return "DÃ©bito";
  if(m === "voucher"){
    if(t.includes("refeiÃ§Ã£o")) return "Voucher RefeiÃ§Ã£o";
    if(t.includes("alimentaÃ§Ã£o")) return "Voucher AlimentaÃ§Ã£o";
    if(t.includes("multi")) return "Voucher Multi-BenefÃ­cio";
    return "Voucher";
  }
  return "Outros";
};

const normBand = (b, mod) => {
  if(mod && String(mod).toLowerCase().includes("pix")) return "PIX";
  const s = String(b || "").trim();
  if(s === "" || s === "-" || s === "nan") return "Outros";
  return s;
};

const prazoDias = (mod) => {
  const m = String(mod || "").toLowerCase();
  if(m.includes("pix")) return 0;
  if(m.includes("voucher") || m.includes("benefÃ­cio")) return 30;
  if(m === "dÃ©bito") return 1;
  if(m === "crÃ©dito") return 30;
  return 30;
};

// === Parser Excel: VENDAS REDE ===

// === Parser Excel: RECEBIMENTOS REDE (multi-aba) ===

// === Parser OFX ===



// === Recalcular DATA inteiro a partir das bases brutas ===

// === Estado da importaÃ§Ã£o ===









// === Render pÃ¡gina Importar ===

// === Caixa Projetado com CHECKS ===



// Bindings
if(typeof window !== "undefined"){
  window.rPrevisao = rPrevisao;
}
// ==================== DRILL-DOWN CONCILIAÃ‡ÃƒO BANCÃRIA (Origem â†’ Empresa â†’ TransaÃ§Ãµes + Gravame) ====================
window.CAV_EMPRESAS_MAP = {
  "aab4bcc3-9fae-4100-952b-cc10589e5941":"AtacadÃ£o Centro",
  "5bf2f77d-40c7-4515-b0a1-307759fc0729":"HD Produtos",
  "c890e331-9dc4-415d-94a0-0a1692e706e8":"Cavalcante (Matriz)",
  "c7f0ff5b-65d1-4abc-8229-3e9f2fad307d":"Genilda Oliveira"
};
window._drillCache = window._drillCache || {};

async function toggleDrillOrigem(dStr, origem, key){
  var tr = document.getElementById('drOr_'+key);
  var che = document.getElementById('cheOr_'+key);
  if(!tr) return;
  if(tr.style.display==='none'){
    tr.style.display='';
    che.textContent='â–¼';
    var body = document.getElementById('drOrBody_'+key);
    if(body.dataset.loaded==='1') return;
    body.innerHTML = '<div class="tiny" style="color:var(--g500)">Carregando breakdown por empresa...</div>';
    try{
      var HDR={apikey:SUPA_KEY,Authorization:"Bearer "+SUPA_KEY,'Accept-Profile':'upcard'};
      // Mapeamento fixo conta_id -> cnpj_id (evita fetch extra)
      var accMap = {
        "29210c8b-f58b-4079-b153-68c2d34e5857":"aab4bcc3-9fae-4100-952b-cc10589e5941",
        "be883783-85ee-49b2-b7eb-f3d6c08144f6":"5bf2f77d-40c7-4515-b0a1-307759fc0729",
        "1fa4360f-ae66-4459-b03e-41a078228cf1":"c890e331-9dc4-415d-94a0-0a1692e706e8",
        "0a1aa12f-06b2-418d-afb5-c86f8ecdf9b6":"c7f0ff5b-65d1-4abc-8229-3e9f2fad307d"
      };
      var accIds = Object.keys(accMap).join(',');
      // Buscar crÃ©ditos do dia+origem nas 4 contas
      var url = SUPA_URL+"/rest/v1/extrato_bancario?conta_id=in.("+accIds+")&data=eq."+dStr+"&valor=gt.0&origem_classificada=eq."+encodeURIComponent(origem)+"&select=id,conta_id,valor,descricao,razao_social&order=valor.desc";
      var r = await fetch(url,{headers:HDR});
      var rows = await r.json();
      // Agrupar por cnpj
      var byCnpj={};
      rows.forEach(function(row){
        var cid=accMap[row.conta_id]||"?";
        if(!byCnpj[cid]) byCnpj[cid]={qtd:0,total:0,rows:[]};
        byCnpj[cid].qtd++;
        byCnpj[cid].total += parseFloat(row.valor)||0;
        byCnpj[cid].rows.push(row);
      });
      var totOrig = Object.values(byCnpj).reduce(function(s,e){return s+e.total;},0);
      var html = '<table style="width:100%;margin-top:4px;background:#fff;border:1px solid var(--bd);border-radius:6px"><thead><tr style="background:var(--nv);color:#fff"><th style="padding:8px 12px;text-align:left;font-size:11px">Empresa</th><th style="padding:8px 12px;text-align:right;font-size:11px">LanÃ§amentos</th><th style="padding:8px 12px;text-align:right;font-size:11px">Valor</th><th style="padding:8px 12px;text-align:right;font-size:11px">Share</th></tr></thead><tbody>';
      var CIDS = ["aab4bcc3-9fae-4100-952b-cc10589e5941","5bf2f77d-40c7-4515-b0a1-307759fc0729","c890e331-9dc4-415d-94a0-0a1692e706e8","c7f0ff5b-65d1-4abc-8229-3e9f2fad307d"];
      CIDS.forEach(function(cid){
        var e = byCnpj[cid];
        var ekey = key+'_'+cid.substring(0,8);
        var nome = window.CAV_EMPRESAS_MAP[cid]||cid;
        if(!e){ html += '<tr><td style="padding:8px 12px;color:var(--g500)">â€” '+nome+'</td><td class="tr" style="padding:8px 12px;color:var(--g500)">0</td><td class="tr" style="padding:8px 12px;color:var(--g500)">â€”</td><td class="tr" style="padding:8px 12px;color:var(--g500)">â€”</td></tr>'; return; }
        html += '<tr class="dd-row" style="cursor:pointer;border-top:1px solid var(--bd)" onclick="toggleDrillEmpresa(\''+ekey+'\')"><td style="padding:8px 12px"><span id="cheEm_'+ekey+'" style="display:inline-block;width:14px;color:var(--or)">â–¶</span><strong>'+nome+'</strong></td><td class="tr" style="padding:8px 12px">'+e.qtd+'</td><td class="tr" style="padding:8px 12px"><strong>'+brl(e.total)+'</strong></td><td class="tr" style="padding:8px 12px">'+pct(totOrig?e.total/totOrig*100:0)+'</td></tr>';
        // Linha filha oculta com transaÃ§Ãµes
        var isGravameOrigem = /Rede|Adquir/i.test(origem);
        html += '<tr id="drEm_'+ekey+'" style="display:none"><td colspan="4" style="padding:0;background:#F1F5F9"><div style="padding:10px 16px 14px"><table style="width:100%;font-size:11.5px"><thead><tr style="border-bottom:1px solid var(--bd)"><th style="text-align:left;padding:6px 8px">#</th><th style="text-align:left;padding:6px 8px">DescriÃ§Ã£o</th><th style="text-align:left;padding:6px 8px">RazÃ£o Social</th><th style="text-align:right;padding:6px 8px">Valor</th></tr></thead><tbody>';
        e.rows.forEach(function(r,i){
          var descU=(r.descricao||"").toUpperCase();
          var isGrav = /CREDVALE|OMEGA FOMENT|DCASH|PJBANK|SOROCRED|TRIBANCO|FIDC|ANTECIP|FOMENT/i.test(descU);
          html += '<tr'+(isGrav?' style="background:#FEF3C7"':'')+'><td style="padding:6px 8px;color:var(--g500)">'+(i+1)+'</td><td style="padding:6px 8px">'+(r.descricao||"â€”").substring(0,80)+(isGrav?' <span style="background:#9333EA;color:#fff;padding:1px 6px;border-radius:8px;font-size:10px;margin-left:6px">GRAVAME</span>':'')+'</td><td style="padding:6px 8px;color:var(--txm)">'+(r.razao_social||"â€”")+'</td><td class="tr" style="padding:6px 8px;font-weight:600">'+brl(parseFloat(r.valor))+'</td></tr>';
        });
        // Se for Rede, mostrar linha com "Gravame Estimado" (esperado - conta) para essa empresa nesse dia
        if(isGravameOrigem){
          var rc = (DATA.conciliacao_bancaria.rede_conciliacao||[]).find(function(x){return x.data===dStr;});
          // AproximaÃ§Ã£o: dividir gravame do dia proporcional ao esperado da empresa. Sem dado por empresa aqui - mostrar aviso.
          html += '<tr style="border-top:2px solid var(--nv);background:#F3E8FF"><td colspan="4" style="padding:8px 12px;font-size:11.5px;color:#6B21A8"><strong>Nota:</strong> se o esperado desta empresa hoje for maior que o total creditado acima, a diferenÃ§a foi para <strong>gravame/antecipaÃ§Ã£o</strong> (FIDC ou fomento). NÃ£o caiu na conta ItaÃº diretamente.</td></tr>';
        }
        html += '</tbody></table></div></td></tr>';
      });
      html += '</tbody></table>';
      body.innerHTML = html;
      body.dataset.loaded='1';
    }catch(e){
      body.innerHTML = '<div class="tiny" style="color:var(--er)">Erro ao carregar: '+e.message+'</div>';
    }
  } else {
    tr.style.display='none';
    che.textContent='â–¶';
  }
}

function toggleDrillEmpresa(ekey){
  var tr = document.getElementById('drEm_'+ekey);
  var che = document.getElementById('cheEm_'+ekey);
  if(!tr) return;
  if(tr.style.display==='none'){ tr.style.display=''; che.textContent='â–¼'; }
  else { tr.style.display='none'; che.textContent='â–¶'; }
}

window.toggleDrillOrigem = toggleDrillOrigem;
window.toggleDrillEmpresa = toggleDrillEmpresa;


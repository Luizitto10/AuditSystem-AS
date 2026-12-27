(async function auditSystemBoot(){
  const yr = (typeof window.CAV_ANO === "number" && window.CAV_ANO > 2000)
    ? window.CAV_ANO
    : new Date().getFullYear();
  const sub = document.getElementById("uc-loader-sub");
  const NON_SUM_KEYS = {mes:1, ano:1, mi:1, mf:1, dia:1, month:1, year:1, cnpj_id:1, id:1, parcela:1, num_parcelas:1};

  function deepMerge(t, s){
    if (s == null) return t;
    Object.keys(s).forEach(function(k){
      var v = s[k];
      if (Array.isArray(v)) {
        t[k] = (Array.isArray(t[k]) ? t[k] : []).concat(v);
      } else if (v && typeof v === 'object') {
        t[k] = deepMerge((t[k] && typeof t[k]==='object' && !Array.isArray(t[k])) ? t[k] : {}, v);
      } else if (typeof v === 'number' && !NON_SUM_KEYS[k]) {
        t[k] = (typeof t[k]==='number' ? t[k] : 0) + v;
      } else if (t[k] === undefined) {
        t[k] = v;
      }
    });
    return t;
  }

  function collapseDaily(arr, dateKey){
    if (!Array.isArray(arr)) return arr;
    var SUM_FIELDS = ['qtd','bruto','liquido','taxa','mdr','valor','valor_bruto','valor_liquido','valor_mdr','esperado_valor','recebido_valor','esperado_qtd','recebido_qtd','diff','parc','faturamento','pix','deb','cred'];
    var map = {};
    arr.forEach(function(r){
      var d = r[dateKey]; if (!d) return;
      if (!map[d]) { map[d] = Object.assign({}, r); return; }
      SUM_FIELDS.forEach(function(k){
        if (typeof r[k] === 'number') map[d][k] = (map[d][k]||0) + r[k];
      });
    });
    return Object.values(map).sort(function(a,b){ return String(a[dateKey]).localeCompare(String(b[dateKey])); });
  }

  function buildFictitiousDataset(empId, ano){
    var scale = empId === 'demo-emp-1' ? 1.0 : (empId === 'demo-emp-2' ? 0.65 : 0.82);
    var empNome = empId === 'demo-emp-1' ? 'Matriz Centro (Demo)' : (empId === 'demo-emp-2' ? 'Filial Norte (Demo)' : 'Atacado Sul (Demo)');
    var pad = function(n){ return n < 10 ? '0'+n : ''+n; };
    var round2 = function(n){ return Math.round(n * 100) / 100; };

    var vendaMensal = {}, caixaMensal = {}, vendaSerie = [], caixaSerie = [];
    var calVenda = {}, calCaixa = {}, concDias = {}, extratoDia = [], extratoDet = {}, redeConc = [];
    var destinos = {};
    var faturamentoV2 = [], faturamentoMatrix = {}, recebimentosPorMes = {};
    var taxasAuditoriaMensal = {}, modXMes = {}, bandXMes = {}, mom = [];
    var ytdFat = 0, ytdLiq = 0, ytdTaxa = 0, ytdQtd = 0;

    var mods = [
      {nome:'Débito', pct:0.38, mdr:0.0115},
      {nome:'Crédito à Vista', pct:0.31, mdr:0.0215},
      {nome:'Crédito Parcelado', pct:0.15, mdr:0.0325},
      {nome:'PIX', pct:0.11, mdr:0.0000},
      {nome:'Voucher', pct:0.05, mdr:0.0299}
    ];
    var bands = [
      {nome:'Visa', pct:0.34, mdr:0.0165},
      {nome:'Mastercard', pct:0.37, mdr:0.0170},
      {nome:'Elo', pct:0.14, mdr:0.0210},
      {nome:'PIX', pct:0.10, mdr:0.0000},
      {nome:'Voucher', pct:0.05, mdr:0.0299}
    ];

    for (var m = 1; m <= 7; m++) {
      var daysInMonth = new Date(ano, m, 0).getDate();
      var mBruto = 0, mLiq = 0, mTaxa = 0, mQtd = 0, mPix = 0, mDeb = 0, mCred = 0;
      var cBruto = 0, cLiq = 0, cTaxa = 0, cQtd = 0;

      for (var d = 1; d <= daysInMonth; d++) {
        var ds = ano + '-' + pad(m) + '-' + pad(d);
        var dow = new Date(ano, m - 1, d).getDay();
        var wave = 1 + 0.14 * Math.sin((d + m * 3) * 0.6) + (dow === 6 ? 0.28 : dow === 0 ? -0.35 : 0);
        var bruto = round2(18500 * scale * wave);
        var qtd = Math.round(240 * scale * wave);
        var taxa = round2(bruto * 0.0168);
        var liq = round2(bruto - taxa);

        mBruto += bruto; mLiq += liq; mTaxa += taxa; mQtd += qtd;
        mPix += round2(bruto * 0.11); mDeb += round2(bruto * 0.38); mCred += round2(bruto * 0.46);

        cBruto += bruto; cLiq += liq; cTaxa += taxa; cQtd += qtd;

        vendaSerie.push({data:ds, mes:m, bruto:bruto, liquido:liq, taxa:taxa, qtd:qtd, ticket:round2(bruto/qtd)});
        caixaSerie.push({data:ds, mes:m, bruto:bruto, liquido:liq, taxa:taxa, qtd:qtd, ticket:round2(bruto/qtd)});

        calVenda[ds] = {bruto:bruto, liquido:liq, taxa:taxa, qtd:qtd, ticket:round2(bruto/qtd)};
        calCaixa[ds] = {bruto:bruto, liquido:liq, taxa:taxa, qtd:qtd, ticket:round2(bruto/qtd)};
        concDias[ds] = {esperado:liq, recebido:liq, diff:0, status:'ok'};

        var gravame = (empId === 'demo-emp-1') ? 0 : round2(liq * 0.55);
        var pConta = round2(liq - gravame);
        var recConta = (dow === 0 || dow === 6) ? 0 : pConta;
        if (d === 15 && empId === 'demo-emp-2') recConta = round2(pConta - 120.50);

        destinos[ds] = {conta:pConta, gravame:gravame, indefinido:0, qtd_conta:Math.round(qtd*0.45), qtd_gravame:Math.round(qtd*0.55)};
        redeConc.push({
          data:ds, mes:m, esperado_valor:liq, esperado_qtd:qtd,
          recebido_valor:recConta, recebido_qtd:recConta>0?qtd:0,
          diff:0, status:'ok'
        });
        extratoDia.push({data:ds, mes:m, valor:recConta, qtd:recConta>0?3:0});
        extratoDet[ds] = [
          {origem:'Adquirente Demo', valor:round2(recConta*0.72), qtd:2},
          {origem:'Voucher Demo', valor:round2(recConta*0.28), qtd:1}
        ];
      }

      mBruto = round2(mBruto); mLiq = round2(mLiq); mTaxa = round2(mTaxa);
      vendaMensal[m] = {bruto:mBruto, liquido:mLiq, taxa:mTaxa, qtd:mQtd, ticket:round2(mBruto/mQtd), pix:round2(mPix), deb:round2(mDeb), cred:round2(mCred),
        modalidades: mods.map(function(x){ var b=round2(mBruto*x.pct), t=round2(b*x.mdr); return {nome:x.nome, bruto:b, mdr:t, liquido:round2(b-t), qtd:Math.round(mQtd*x.pct)}; }),
        bandeiras: bands.map(function(x){ var b=round2(mBruto*x.pct), t=round2(b*x.mdr); return {nome:x.nome, bruto:b, mdr:t, liquido:round2(b-t), qtd:Math.round(mQtd*x.pct)}; })
      };
      caixaMensal[m] = Object.assign({}, vendaMensal[m]);

      faturamentoV2.push({mes:m, bruto:mBruto, liquido:mLiq, taxa:mTaxa, qtd:mQtd, pix:round2(mPix)});
      faturamentoMatrix[m] = vendaMensal[m].modalidades;
      recebimentosPorMes[m] = {previsto:mLiq, recebido:round2(mLiq*0.995), gravame:round2(empId==='demo-emp-1'?0:mLiq*0.55)};

      taxasAuditoriaMensal[m] = {
        total_bruto:mBruto,
        total_mdr_cobrado:mTaxa,
        total_mdr_contratado:round2(mTaxa - 45.20*scale),
        diferenca:round2(45.20*scale),
        grupos:[
          {bandeira:'Visa', modalidade:'Débito', qtd:Math.round(mQtd*0.18), bruto:round2(mBruto*0.18), contratada:1.10, aplicada:1.12, mdr_cobrado:round2(mBruto*0.18*0.0112), mdr_contratado:round2(mBruto*0.18*0.0110), diff_pp:0.02, diff_rs:round2(mBruto*0.18*0.0002), status:'divergente'},
          {bandeira:'Mastercard', modalidade:'Crédito à Vista', qtd:Math.round(mQtd*0.20), bruto:round2(mBruto*0.20), contratada:2.10, aplicada:2.10, mdr_cobrado:round2(mBruto*0.20*0.0210), mdr_contratado:round2(mBruto*0.20*0.0210), diff_pp:0.00, diff_rs:0, status:'ok'},
          {bandeira:'Elo', modalidade:'Crédito Parcelado', qtd:Math.round(mQtd*0.10), bruto:round2(mBruto*0.10), contratada:3.20, aplicada:3.25, mdr_cobrado:round2(mBruto*0.10*0.0325), mdr_contratado:round2(mBruto*0.10*0.0320), diff_pp:0.05, diff_rs:round2(mBruto*0.10*0.0005), status:'divergente'},
          {bandeira:'Voucher', modalidade:'Voucher', qtd:Math.round(mQtd*0.05), bruto:round2(mBruto*0.05), contratada:2.99, aplicada:2.99, mdr_cobrado:round2(mBruto*0.05*0.0299), mdr_contratado:round2(mBruto*0.05*0.0299), diff_pp:0.00, diff_rs:0, status:'ok'},
          {bandeira:'PIX', modalidade:'PIX', qtd:Math.round(mQtd*0.11), bruto:round2(mBruto*0.11), contratada:null, aplicada:0, mdr_cobrado:0, mdr_contratado:0, diff_pp:null, diff_rs:0, status:'sem_contrato'}
        ]
      };

      var prevFat = mom.length ? mom[mom.length-1].faturamento : mBruto;
      mom.push({
        mes:m, faturamento:mBruto, liquido:mLiq, taxa:mTaxa, qtd:mQtd,
        ticket:round2(mBruto/mQtd), pix:round2(mPix), pix_pct:11.0,
        var_fat: mom.length ? round2(((mBruto-prevFat)/prevFat)*100) : 0,
        var_qtd: 0, var_ticket: 0
      });

      modXMes[m] = vendaMensal[m].modalidades;
      bandXMes[m] = vendaMensal[m].bandeiras;
      ytdFat += mBruto; ytdLiq += mLiq; ytdTaxa += mTaxa; ytdQtd += mQtd;
    }

    var cb = {
      periodo:{de:ano+'-01-01', ate:ano+'-07-31'},
      total:round2(ytdLiq), qtd:ytdQtd,
      categorias:[{nome:'Adquirente Demo', valor:round2(ytdLiq*0.75)}, {nome:'Voucher Demo', valor:round2(ytdLiq*0.25)}],
      extrato_dia:extratoDia,
      extrato_dia_detalhe:extratoDet,
      rede_conciliacao:redeConc,
      rede_resumo:{}
    };

    return {
      _destinos: destinos,
      venda:{mensal:vendaMensal, serie:vendaSerie},
      caixa:{mensal:caixaMensal, serie:caixaSerie},
      calendar_venda:calVenda,
      calendar_caixa:calCaixa,
      conciliacao_dias:concDias,
      conciliacao_bancaria:cb,
      diagnostico_divergencias:{},
      conciliacao_resumo_global:{vendas_bruto:round2(ytdFat), vendas_liquido:round2(ytdLiq), vendas_qtd:ytdQtd, recebido_total:round2(ytdLiq), recebido_qtd:ytdQtd, previsao_total:round2(ytdFat*0.08), previsao_qtd:Math.round(ytdQtd*0.08)},
      faturamento_v2:faturamentoV2,
      faturamento_matrix:faturamentoMatrix,
      recebimentos_por_mes:recebimentosPorMes,
      vencidas_detalhe:{},
      antecipacoes:{total_qtd:empId==='demo-emp-1'?0:12, total_custo:empId==='demo-emp-1'?0:round2(ytdLiq*0.012), total_bruto_antecipado:empId==='demo-emp-1'?0:round2(ytdLiq*0.4)},
      taxas_contrato:{
        'Visa|Débito':1.10, 'Mastercard|Crédito à Vista':2.10, 'Elo|Crédito Parcelado':3.20, 'Voucher|Voucher':2.99
      },
      taxas_auditoria_mensal:taxasAuditoriaMensal,
      maquininhas:[
        {modelo:'SmartPOS Demo X1', serial:'DEMO-001-'+empId, instalacao:ano+'-01-10', situacao:'Ativa', mensalidade:49.90, desconto:49.90, tipo:'isencao por volume', cobrado:0.00},
        {modelo:'SmartPOS Demo X1', serial:'DEMO-002-'+empId, instalacao:ano+'-01-10', situacao:'Ativa', mensalidade:49.90, desconto:0.00, tipo:'sem isencao', cobrado:49.90}
      ],
      maquininhas_resumo:{qtd:2, qtd_ativa:2, mensalidade_integral:99.80, desconto_total:49.90, cobrado:49.90},
      cancelamentos:{resumo:{canceladas_qtd:0,canceladas_valor:0,chargebacks_qtd:0,chargebacks_valor:0,negadas_qtd:0,negadas_valor:0,desfeitas_qtd:0,desfeitas_valor:0}, por_mes:[], canceladas_detalhe:[]},
      indicadores:{
        mom:mom,
        ytd:{faturamento:round2(ytdFat), liquido:round2(ytdLiq), taxa:round2(ytdTaxa), qtd:ytdQtd, ticket:round2(ytdFat/ytdQtd), taxa_pct:round2((ytdTaxa/ytdFat)*100)},
        top_dias:vendaSerie.slice().sort(function(a,b){return b.bruto-a.bruto;}).slice(0,10).map(function(x){return {data:x.data, faturamento:x.bruto, qtd:x.qtd};}),
        sazonalidade:[
          {dow:0, dia_semana:'Dom', faturamento:round2(ytdFat*0.09), qtd:Math.round(ytdQtd*0.09)},
          {dow:1, dia_semana:'Seg', faturamento:round2(ytdFat*0.13), qtd:Math.round(ytdQtd*0.13)},
          {dow:2, dia_semana:'Ter', faturamento:round2(ytdFat*0.14), qtd:Math.round(ytdQtd*0.14)},
          {dow:3, dia_semana:'Qua', faturamento:round2(ytdFat*0.14), qtd:Math.round(ytdQtd*0.14)},
          {dow:4, dia_semana:'Qui', faturamento:round2(ytdFat*0.15), qtd:Math.round(ytdQtd*0.15)},
          {dow:5, dia_semana:'Sex', faturamento:round2(ytdFat*0.17), qtd:Math.round(ytdQtd*0.17)},
          {dow:6, dia_semana:'Sáb', faturamento:round2(ytdFat*0.18), qtd:Math.round(ytdQtd*0.18)}
        ],
        modalidade_x_mes:modXMes,
        bandeira_x_mes:bandXMes
      },
      pdv:{},
      meta:{empresa:empNome, fonte:'Base Fictícia (Demo)', hoje:ano+'-07-31', madrugada_qtd:0, madrugada_bruto:0}
    };
  }

  function ajustarConciliacaoRede(cb, destinos){
    if (!cb || !Array.isArray(cb.rede_conciliacao)) return;
    cb.rede_conciliacao = collapseDaily(cb.rede_conciliacao, 'data').sort(function(a,b){ return String(a.data).localeCompare(String(b.data)); });
    if (Array.isArray(cb.extrato_dia)) cb.extrato_dia = collapseDaily(cb.extrato_dia, 'data');

    var extDatas = (cb.extrato_dia || []).map(function(e){ return e && e.data; }).filter(Boolean).sort();
    var extIni = extDatas[0] || null, extFim = extDatas[extDatas.length - 1] || null;

    cb.rede_conciliacao.forEach(function(r){
      var esperado = r.esperado_valor || 0;
      r.rec_conta = r.recebido_valor || 0;
      if (extIni && (r.data < extIni || r.data > extFim)) {
        r.rec_gravame = 0; r.rec_efetivo = 0; r.recebido_valor = 0; r.diff = 0; r.status = 'sem_extrato';
        return;
      }
      var d = destinos && destinos[r.data];
      if (d && (d.gravame > 0 || d.conta > 0)) {
        r.rec_gravame = d.gravame; r.rede_p_conta = d.conta; r.qtd_gravame = d.qtd_gravame || 0;
        r.origem_gravame = 'rede'; r.diff_conta = r.rec_conta - d.conta;
      } else {
        r.rec_gravame = Math.max(0, esperado - r.rec_conta);
        r.rede_p_conta = esperado - r.rec_gravame;
        r.origem_gravame = 'inferido'; r.diff_conta = 0;
      }
      r.rec_efetivo = r.rec_conta + r.rec_gravame;
      r.recebido_valor = r.rec_efetivo;
      r.diff = r.recebido_valor - esperado;
    });

    var pendente = 0;
    cb.rede_conciliacao.forEach(function(r){
      if (r.status === 'sem_extrato') return;
      var aCreditar = pendente + (r.rede_p_conta || 0);
      r.a_creditar = aCreditar; r.pendente_ant = pendente;
      var esperado = r.esperado_valor || 0;
      r.total_localizado = r.rec_conta + r.rec_gravame;
      r.cobertura = esperado ? (r.total_localizado / esperado) * 100 : 100;
      var tolDia = Math.max(0.02, Math.abs(esperado) * 0.01);
      if (esperado === 0 && r.total_localizado > 0) {
        r.diff_conta = r.rec_conta; r.status = 'anomalia'; pendente = aCreditar;
      } else if (r.total_localizado >= esperado - tolDia) {
        r.diff_conta = r.rec_conta - aCreditar; r.status = 'ok'; pendente = 0;
      } else if (r.rec_conta === 0 && aCreditar > 0) {
        r.diff_conta = 0; r.status = 'defasado'; pendente = aCreditar;
      } else {
        r.diff_conta = r.rec_conta - aCreditar; r.status = 'divergente'; pendente = Math.max(0, aCreditar - r.rec_conta);
      }
    });

    var esp = 0, rc = 0, rg = 0, rpc = 0, ok = 0, dv = 0, df = 0, reais = 0;
    cb.rede_conciliacao.forEach(function(r){
      if (r.status === 'sem_extrato') return;
      esp += (r.esperado_valor || 0); rc += r.rec_conta; rg += r.rec_gravame; rpc += (r.rede_p_conta || 0);
      if (r.origem_gravame === 'rede') reais++;
      if (r.status === 'ok') ok++; else if (r.status === 'defasado') df++; else dv++;
    });
    cb.rede_resumo = {
      esperado_total: esp, recebido_total: rc + rg, rec_conta_total: rc, rec_gravame_total: rg,
      rede_p_conta_total: rpc, diff_conta_total: rc - rpc, diff_total: (rc + rg) - esp,
      dias_ok: ok, dias_divergente: dv, dias_defasados: df, dias_gravame_real: reais
    };
  }

  try {
    sub.textContent = "carregando dados fictícios (" + yr + ")...";
    let j, destinos = {};
    if (CNPJ_ID === "ALL") {
      const parts = window.CAV_ALL_IDS.map(function(id){ return buildFictitiousDataset(id, yr); });
      j = {};
      parts.forEach(function(p){
        if (p._destinos) {
          Object.keys(p._destinos).forEach(function(d){
            var m = destinos[d] || (destinos[d] = {conta:0, gravame:0, indefinido:0, qtd_conta:0, qtd_gravame:0});
            m.conta += p._destinos[d].conta; m.gravame += p._destinos[d].gravame;
            m.qtd_conta += p._destinos[d].qtd_conta; m.qtd_gravame += p._destinos[d].qtd_gravame;
          });
          delete p._destinos;
        }
        deepMerge(j, p);
      });
      if (j.venda && Array.isArray(j.venda.serie)) j.venda.serie = collapseDaily(j.venda.serie, 'data');
      if (j.caixa && Array.isArray(j.caixa.serie)) j.caixa.serie = collapseDaily(j.caixa.serie, 'data');
    } else {
      j = buildFictitiousDataset(CNPJ_ID, yr);
      destinos = j._destinos || {};
      delete j._destinos;
    }

    if (j && j.conciliacao_bancaria) ajustarConciliacaoRede(j.conciliacao_bancaria, destinos);

    sub.textContent = "renderizando telas...";
    Object.assign(DATA, j);

    if (typeof renderedPages !== "undefined") { Object.keys(renderedPages).forEach(k=>delete renderedPages[k]); }
    if (typeof setupPageFilter === "function") {
      ["dashboard","painel","dre","indicadores","previsao","bancario","taxas","adquirentes","maquininhas"].forEach(p=>{
        try { setupPageFilter(p, true); } catch(e){}
      });
    }
    if (typeof rDashboard === "function") rDashboard();
    if (typeof renderedPages !== "undefined") renderedPages.dashboard = true;
    document.getElementById("uc-loader").style.display = "none";
  } catch (e) {
    sub.innerHTML = '<span style="color:#EF4444">ERRO: ' + e.message.slice(0,300) + '</span>';
  }
})();

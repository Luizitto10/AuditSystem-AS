(async function upcardBoot(){
  // Ano vem do seletor (seletor.js). Fallback: ano corrente — nunca fixo,
  // senao o dashboard zera sozinho na virada do ano.
  const yr = (typeof window.CAV_ANO === "number" && window.CAV_ANO > 2000)
    ? window.CAV_ANO
    : new Date().getFullYear();
  const mi = 1, mf = 12;
  const sub = document.getElementById("uc-loader-sub");

  // Campos que NÃO devem ser somados (identificadores, meses, anos, etc.)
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

  // Colapsa múltiplos rows do mesmo dia (1 por empresa) em 1 row/dia somado.
  // Idempotente: com 1 row/dia apenas reordena.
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

  // ========================================================================
  // Destino real do recebimento, direto da agenda da Rede.
  //
  // A Rede cede parte da agenda ao Tribanco (gravame): esse dinheiro NUNCA
  // passa pelo extrato do Itaú. Sem essa informação, o dia parecia incompleto.
  // A view upcard.v_receb_destino_dia agrega recebimentos.negociacao_tipo /
  // banco_destino por dia, então sabemos exatamente quanto foi para cada lado.
  //
  // Retorna { 'YYYY-MM-DD': {conta, gravame, indefinido, qtd_conta, qtd_gravame} }
  // ========================================================================
  async function carregarDestinos(ids, ano){
    try {
      const filtro = (ids.length === 1) ? ("cnpj_id=eq." + ids[0]) : ("cnpj_id=in.(" + ids.join(",") + ")");
      const u = `${SUPA_URL}/rest/v1/v_receb_destino_dia?${filtro}`
              + `&data=gte.${ano}-01-01&data=lte.${ano}-12-31`
              + `&select=data,destino,qtd,liquido&limit=20000`;
      const rr = await fetch(u, { cache:"no-store", headers: { apikey: SUPA_KEY, Authorization: "Bearer " + SUPA_KEY, "Accept-Profile": "upcard" }});
      if (!rr.ok) throw new Error("HTTP " + rr.status);
      const arr = await rr.json();
      const map = {};
      arr.forEach(function(r){
        if (!r || !r.data) return;
        const m = map[r.data] || (map[r.data] = {conta:0, gravame:0, indefinido:0, qtd_conta:0, qtd_gravame:0});
        const v = +r.liquido || 0, q = +r.qtd || 0;
        if (r.destino === 'gravame')       { m.gravame += v; m.qtd_gravame += q; }
        else if (r.destino === 'conta')    { m.conta   += v; m.qtd_conta   += q; }
        else                               { m.indefinido += v; }
      });
      console.log('[CAV] destinos Rede carregados:', Object.keys(map).length, 'dias');
      return map;
    } catch(e) {
      console.warn('[CAV] não foi possível carregar v_receb_destino_dia — gravame será inferido.', e.message);
      return null;
    }
  }

  // ========================================================================
  // Conciliação Rede × Itaú — normalização aplicada nos DOIS modos
  // (consolidado e empresa individual). Antes isto rodava só no modo "ALL",
  // e no modo individual rec_conta/rec_gravame/rec_efetivo ficavam undefined,
  // fazendo os totais de rBancario virarem NaN.
  //
  // Regra (handoff §5.4 e §5.5):
  //  - Dias fora da janela coberta pelo extrato  -> status 'sem_extrato'
  //  - rec_conta   = o que efetivamente caiu no extrato do Itaú
  //  - rec_gravame = o que a Rede pagou ao Tribanco (REAL, quando disponível;
  //                  inferido como esperado − rec_conta apenas no fallback)
  // ========================================================================
  function ajustarConciliacaoRede(cb, destinos){
    if (!cb || !Array.isArray(cb.rede_conciliacao)) return;

    cb.rede_conciliacao = collapseDaily(cb.rede_conciliacao, 'data')
      .sort(function(a,b){ return String(a.data).localeCompare(String(b.data)); });

    if (Array.isArray(cb.extrato_dia)) cb.extrato_dia = collapseDaily(cb.extrato_dia, 'data');

    // Janela real do extrato = dias em que existe lançamento importado
    var extDatas = (cb.extrato_dia || [])
      .map(function(e){ return e && e.data; })
      .filter(Boolean)
      .sort();
    var extIni = extDatas[0] || null;
    var extFim = extDatas[extDatas.length - 1] || null;
    console.log('[CAV] extrato disponível de', extIni, 'até', extFim);

    cb.rede_conciliacao.forEach(function(r){
      var esperado = r.esperado_valor || 0;
      r.rec_conta = r.recebido_valor || 0;

      var foraDaJanela = extIni && (r.data < extIni || r.data > extFim);
      if (foraDaJanela) {
        // Sem extrato para comparar — não classifica como gravame nem divergência
        r.rec_gravame = 0;
        r.rec_efetivo = 0;
        r.recebido_valor = 0;
        r.diff = 0;
        r.status = 'sem_extrato';
        return;
      }

      var d = destinos && destinos[r.data];
      if (d && (d.gravame > 0 || d.conta > 0)) {
        // Dado REAL da agenda da Rede
        r.rec_gravame     = d.gravame;              // pago ao Tribanco (nunca passa pelo Itaú)
        r.rede_p_conta    = d.conta;                // o que a Rede diz que mandou ao Itaú
        r.qtd_gravame     = d.qtd_gravame || 0;
        r.origem_gravame  = 'rede';
        // Divergência real = o que a Rede mandou ao Itaú menos o que caiu lá
        r.diff_conta      = r.rec_conta - d.conta;
      } else {
        // Fallback: sem destino conhecido, assume que o que não caiu virou gravame
        r.rec_gravame     = Math.max(0, esperado - r.rec_conta);
        r.rede_p_conta    = esperado - r.rec_gravame;
        r.origem_gravame  = 'inferido';
        r.diff_conta      = 0;
      }
      r.rec_efetivo  = r.rec_conta + r.rec_gravame;
      r.recebido_valor = r.rec_efetivo;
      r.diff = r.recebido_valor - esperado;
    });

    // Conciliação da conta com JANELA DESLIZANTE.
    // A Rede acumula fim de semana/feriado e credita tudo no próximo dia útil.
    // Sem carregar o pendente, o dia que recebe o acumulado aparecia com um
    // excedente enorme (ex.: +R$ 185 mil em 07/07) e os dias anteriores como
    // buraco — os dois lados falsos. O gravame fica fora: não passa pelo extrato.
    var pendente = 0;
    cb.rede_conciliacao.forEach(function(r){
      if (r.status === 'sem_extrato') return;
      var aCreditar = pendente + (r.rede_p_conta || 0);
      r.a_creditar  = aCreditar;
      r.pendente_ant = pendente;

      var esperado  = r.esperado_valor || 0;
      // Todo o dinheiro localizado no dia: o que caiu no Itaú + o que foi cedido
      // ao Tribanco. Se isso fecha o previsto, o dia está conciliado — não importa
      // por qual dos dois caminhos o dinheiro veio.
      r.total_localizado = r.rec_conta + r.rec_gravame;
      r.cobertura = esperado ? (r.total_localizado / esperado) * 100 : 100;
      var tolDia = Math.max(0.02, Math.abs(esperado) * 0.01);   // 1% do dia

      if (esperado === 0 && r.total_localizado > 0) {
        r.diff_conta = r.rec_conta;
        r.status = 'anomalia';
        pendente = aCreditar;
      } else if (r.total_localizado >= esperado - tolDia) {
        // Fecha (ou sobra, quando o dia absorveu crédito represado de dias anteriores)
        r.diff_conta = r.rec_conta - aCreditar;
        r.status = 'ok';
        pendente = 0;
      } else if (r.rec_conta === 0 && aCreditar > 0) {
        r.diff_conta = 0;                 // ainda não é divergência: vai cair adiante
        r.status = 'defasado';
        pendente = aCreditar;             // carrega para o próximo dia útil
      } else {
        r.diff_conta = r.rec_conta - aCreditar;
        r.status = 'divergente';
        pendente = Math.max(0, aCreditar - r.rec_conta);
      }
    });

    var esp = 0, rc = 0, rg = 0, rpc = 0, ok = 0, dv = 0, df = 0, reais = 0;
    cb.rede_conciliacao.forEach(function(r){
      if (r.status === 'sem_extrato') return;   // não entra no resumo
      esp += (r.esperado_valor || 0);
      rc  += r.rec_conta;
      rg  += r.rec_gravame;
      rpc += (r.rede_p_conta || 0);
      if (r.origem_gravame === 'rede') reais++;
      if (r.status === 'ok') ok++;
      else if (r.status === 'defasado') df++;
      else dv++;
    });
    cb.rede_resumo = {
      esperado_total: esp,
      recebido_total: rc + rg,
      rec_conta_total: rc,
      rec_gravame_total: rg,
      rede_p_conta_total: rpc,
      diff_conta_total: rc - rpc,
      diff_total: (rc + rg) - esp,
      dias_ok: ok,
      dias_divergente: dv,
      dias_defasados: df,
      dias_gravame_real: reais
    };
    console.log('[CAV] rede_conciliacao ajustado:', cb.rede_conciliacao.length,
      'dias · esp=', esp.toFixed(2), 'conta=', rc.toFixed(2), 'gravame=', rg.toFixed(2));
  }

  try {
    const HDR = { apikey: SUPA_KEY, Authorization: "Bearer " + SUPA_KEY };
    async function fetchOne(id){
      const u = `${SUPA_URL}/functions/v1/dashboard_data?cnpj_id=${id}&mi=${mi}&mf=${mf}&ano=${yr}&_t=${Date.now()}`;
      const rr = await fetch(u, { cache: "no-store", headers: HDR });
      if (!rr.ok) throw new Error("HTTP " + rr.status + " - " + (await rr.text()).slice(0,200));
      const jj = await rr.json();
      if (jj && jj.error) throw new Error(jj.error);
      return jj;
    }

    let j;
    if (CNPJ_ID === "ALL") {
      sub.textContent = "consolidando " + window.CAV_ALL_IDS.length + " empresas (" + yr + ")...";
      const parts = await Promise.all(window.CAV_ALL_IDS.map(fetchOne));
      j = {};
      parts.forEach(function(p){ deepMerge(j, p||{}); });

      // Re-agregar séries diárias: colapsa N rows/dia (1 por empresa) em 1 row/dia somado.
      // Só as séries totalizadas — vendas_diario/depositos_diario discriminam por bandeira/empresa.
      if (j.venda && Array.isArray(j.venda.serie)) j.venda.serie = collapseDaily(j.venda.serie, 'data');
      if (j.caixa && Array.isArray(j.caixa.serie)) j.caixa.serie = collapseDaily(j.caixa.serie, 'data');

      // indicadores.mom: 1 row/mês/empresa -> 1 row/mês somado (ticket/pix_pct recalculados)
      if (j.indicadores && Array.isArray(j.indicadores.mom)) {
        var byMes = {};
        j.indicadores.mom.forEach(function(r){
          var m = r && r.mes; if (!m) return;
          if (!byMes[m]) byMes[m] = {mes:m, faturamento:0, qtd:0, liquido:0, taxa:0, pix:0};
          byMes[m].faturamento += (+r.faturamento||0);
          byMes[m].qtd         += (+r.qtd||0);
          byMes[m].liquido     += (+r.liquido||0);
          byMes[m].taxa        += (+r.taxa||0);
          byMes[m].pix         += (+r.pix||0);
        });
        var arr = Object.keys(byMes).sort().map(function(k){ return byMes[k]; });
        arr.forEach(function(r,i){
          r.ticket = r.qtd ? r.faturamento/r.qtd : 0;
          r.pix_pct = r.faturamento ? (r.pix/r.faturamento)*100 : 0;
          if (i>0) {
            var p = arr[i-1];
            r.var_fat    = p.faturamento ? ((r.faturamento-p.faturamento)/p.faturamento)*100 : 0;
            r.var_qtd    = p.qtd         ? ((r.qtd-p.qtd)/p.qtd)*100                          : 0;
            r.var_ticket = p.ticket      ? ((r.ticket-p.ticket)/p.ticket)*100                 : 0;
          } else { r.var_fat=r.var_qtd=r.var_ticket=0; }
        });
        j.indicadores.mom = arr;
      }

      // top_dias: soma faturamento das empresas no mesmo dia
      if (j.indicadores && Array.isArray(j.indicadores.top_dias)) {
        var byDia = {};
        j.indicadores.top_dias.forEach(function(r){
          var d = r && (r.data || r.data_str); if (!d) return;
          if (!byDia[d]) byDia[d] = Object.assign({}, r, {faturamento:0, qtd:0});
          byDia[d].faturamento += (+r.faturamento||0);
          byDia[d].qtd         += (+r.qtd||0);
        });
        j.indicadores.top_dias = Object.values(byDia).sort(function(a,b){ return b.faturamento-a.faturamento; }).slice(0,10);
      }

      // sazonalidade por dia da semana
      if (j.indicadores && Array.isArray(j.indicadores.sazonalidade)) {
        var byDow = {};
        j.indicadores.sazonalidade.forEach(function(r){
          var k = r && (r.dow!=null ? r.dow : r.dia_semana); if (k==null) return;
          if (!byDow[k]) byDow[k] = Object.assign({}, r, {faturamento:0, qtd:0});
          byDow[k].faturamento += (+r.faturamento||0);
          byDow[k].qtd         += (+r.qtd||0);
        });
        j.indicadores.sazonalidade = Object.values(byDow);
      }
    } else {
      sub.textContent = "carregando empresa (" + yr + ")...";
      j = await fetchOne(CNPJ_ID);
    }

    // Normalização da conciliação — vale para consolidado E empresa individual
    if (j && j.conciliacao_bancaria) {
      sub.textContent = "carregando destinos da agenda Rede (Itaú × Tribanco)...";
      const idsDest = (CNPJ_ID === "ALL") ? window.CAV_ALL_IDS : [CNPJ_ID];
      const destinos = await carregarDestinos(idsDest, yr);
      ajustarConciliacaoRede(j.conciliacao_bancaria, destinos);
    }

    sub.textContent = "renderizando telas...";
    Object.assign(DATA, j);

    // limpa flags de "renderedPages" pra forcar re-render
    if (typeof renderedPages !== "undefined") { Object.keys(renderedPages).forEach(k=>delete renderedPages[k]); }
    // re-popula os filtros (que rodaram com DATA vazio no boot inicial)
    if (typeof setupPageFilter === "function") {
      ["dashboard","painel","dre","indicadores","previsao","bancario","taxas","adquirentes","maquininhas"].forEach(p=>{
        try { setupPageFilter(p, true); } catch(e){}
      });
    }
    // re-renderiza pagina ativa
    if (typeof rDashboard === "function") rDashboard();
    if (typeof renderedPages !== "undefined") renderedPages.dashboard = true;
    document.getElementById("uc-loader").style.display = "none";
  } catch (e) {
    sub.innerHTML = '<span style="color:#F87171">ERRO: ' + e.message.slice(0,300) + '</span>';
  }
})();

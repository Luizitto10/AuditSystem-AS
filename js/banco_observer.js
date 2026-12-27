// Observa bdBanc pra manter o CC certo quando o dashboard sobrescrever
(function() {
  function fixBanc() {
    var cur = CAV_EMPRESAS.find(function(e){return e.id === (localStorage.getItem('cav_cnpj_id') || CAV_EMPRESAS[0].id)}) || CAV_EMPRESAS[0];
    var bd = document.getElementById('bdBanc');
    if (cur.id === 'ALL') {
      if (bd && bd.textContent.indexOf('Consolidado') < 0) bd.textContent = 'Itaú · Consolidado (4 contas)';
      return;
    }
    if (bd && bd.textContent.indexOf(cur.cc) < 0) {
      var newTxt = bd.textContent.replace(/Ag \d+/, 'Ag '+cur.ag);
      if (newTxt.indexOf(cur.cc) < 0 && newTxt.indexOf('CC') < 0) newTxt += ' · CC ' + cur.cc;
      else newTxt = newTxt.replace(/CC [\d-]+/, 'CC ' + cur.cc);
      bd.textContent = newTxt;
    }
  }
  setInterval(fixBanc, 1000);
})();
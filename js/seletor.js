// ==================== SELETOR MULTI-CNPJ CAVALCANTE ====================
window.CAV_EMPRESAS = [
  {id:"ALL",nome:"CONSOLIDADO (todas)",ag:"—",cc:"4 empresas"},
  {id:"aab4bcc3-9fae-4100-952b-cc10589e5941",nome:"Atacadão Centro",ag:"4313",cc:"0098977-6"},  {id:"5bf2f77d-40c7-4515-b0a1-307759fc0729",nome:"HD Produtos",ag:"4313",cc:"0099341-4"},  {id:"c890e331-9dc4-415d-94a0-0a1692e706e8",nome:"Com. Cavalcante (Matriz)",ag:"4313",cc:"0073542-7"},  {id:"c7f0ff5b-65d1-4abc-8229-3e9f2fad307d",nome:"Genilda Oliveira",ag:"4313",cc:"0099467-7"}
];
window.CAV_ALL_IDS = ["aab4bcc3-9fae-4100-952b-cc10589e5941","5bf2f77d-40c7-4515-b0a1-307759fc0729","c890e331-9dc4-415d-94a0-0a1692e706e8","c7f0ff5b-65d1-4abc-8229-3e9f2fad307d"];

// ==================== SELETOR DE ANO ====================
// Roda SÍNCRONO (antes de app.js e boot.js) porque boot.js lê window.CAV_ANO
// na primeira linha. fn_dashboard_data recebe um único ano por chamada, então
// o ano é escolha do usuário — nunca um literal no código.
(function(){
  var atual = new Date().getFullYear();
  window.CAV_ANOS = [atual, atual - 1];
  var salvo = parseInt(localStorage.getItem('cav_ano'), 10);
  window.CAV_ANO = (window.CAV_ANOS.indexOf(salvo) >= 0) ? salvo : atual;
})();

document.addEventListener('DOMContentLoaded', function() {
  var currentId = localStorage.getItem('cav_cnpj_id') || CAV_EMPRESAS[0].id;
  var current = CAV_EMPRESAS.find(function(e){return e.id===currentId}) || CAV_EMPRESAS[0];

  var optAnos = CAV_ANOS.map(function(a){
    return '<option value="'+a+'"'+(a===CAV_ANO?' selected':'')+'>'+a+'</option>';
  }).join('');

  // Cria barra fixa no topo com seletor
  var bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#0F2447;color:#fff;padding:10px 20px;display:flex;justify-content:space-between;align-items:center;box-shadow:0 2px 10px rgba(0,0,0,.2);font-family:Poppins,system-ui,sans-serif;font-size:13px';
  bar.innerHTML = '<div><b style="color:#F08020">CAVALCANTE</b> · Grupo Supermercado · Empresa ativa: <b id="cavAtiva">'+current.nome+'</b></div>'+
    '<div style="display:flex;align-items:center;gap:12px"><a href="importar.html" style="color:#F08020;background:#fff;padding:6px 12px;border-radius:6px;text-decoration:none;font-weight:600;font-size:12px">📤 Importar dados</a>'+
    '<label style="font-size:12px">Ano:</label>'+
    '<select id="cavAno" style="padding:6px 10px;border-radius:6px;background:#fff;color:#0F2447;font-family:inherit;font-weight:600;font-size:12.5px;border:0">'+optAnos+'</select>'+
    '<label style="margin-right:8px;font-size:12px">Trocar empresa:</label>'+
    '<select id="cavSel" style="padding:6px 12px;border-radius:6px;background:#fff;color:#0F2447;font-family:inherit;font-weight:600;font-size:12.5px;border:0"><option value="ALL" data-nome="CONSOLIDADO (todas)" data-ag="—" data-cc="4 empresas">🔗 CONSOLIDADO (todas)</option><option value="aab4bcc3-9fae-4100-952b-cc10589e5941" data-nome="Atacadão Centro" data-ag="4313" data-cc="0098977-6">Atacadão Centro</option><option value="5bf2f77d-40c7-4515-b0a1-307759fc0729" data-nome="HD Produtos" data-ag="4313" data-cc="0099341-4">HD Produtos</option><option value="c890e331-9dc4-415d-94a0-0a1692e706e8" data-nome="Com. Cavalcante (Matriz)" data-ag="4313" data-cc="0073542-7">Com. Cavalcante (Matriz)</option><option value="c7f0ff5b-65d1-4abc-8229-3e9f2fad307d" data-nome="Genilda Oliveira" data-ag="4313" data-cc="0099467-7">Genilda Oliveira</option></select></div>';
  document.body.insertBefore(bar, document.body.firstChild);
  document.body.style.paddingTop = '52px';

  var sel = document.getElementById('cavSel');
  sel.value = current.id;
  sel.addEventListener('change', function(e) {
    localStorage.setItem('cav_cnpj_id', e.target.value);
    location.reload();
  });

  var selAno = document.getElementById('cavAno');
  selAno.addEventListener('change', function(e) {
    localStorage.setItem('cav_ano', e.target.value);
    location.reload();
  });

  // Atualiza sidebar (nome) e badge bancário
  setTimeout(function() {
    var cn = document.getElementById('cavClienteNome');
    if (cn) cn.textContent = current.nome;
    var bd = document.getElementById('bdBanc');
    if (bd) bd.textContent = (current.id === 'ALL') ? 'Itaú · Consolidado (4 contas)' : ('Itaú · Ag ' + current.ag + ' · CC ' + current.cc);
  }, 500);
});

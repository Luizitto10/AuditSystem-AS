// ==================== SELETOR MULTI-CNPJ (DADOS FICTÍCIOS) ====================
window.CAV_EMPRESAS = [
  {id:"ALL",nome:"CONSOLIDADO (todas)",ag:"—",cc:"3 empresas (Demo)"},
  {id:"demo-emp-1",nome:"Matriz Centro (Demo)",ag:"0001",cc:"10001-1"},
  {id:"demo-emp-2",nome:"Filial Norte (Demo)",ag:"0001",cc:"10002-2"},
  {id:"demo-emp-3",nome:"Atacado Sul (Demo)",ag:"0001",cc:"10003-3"}
];
window.CAV_ALL_IDS = ["demo-emp-1","demo-emp-2","demo-emp-3"];

(function(){
  var atual = new Date().getFullYear();
  window.CAV_ANOS = [atual, atual - 1];
  var salvo = parseInt(localStorage.getItem('audit_ano'), 10);
  window.CAV_ANO = (window.CAV_ANOS.indexOf(salvo) >= 0) ? salvo : atual;
})();

document.addEventListener('DOMContentLoaded', function() {
  var currentId = localStorage.getItem('audit_cnpj_id') || CAV_EMPRESAS[0].id;
  var current = CAV_EMPRESAS.find(function(e){return e.id===currentId}) || CAV_EMPRESAS[0];

  var optAnos = CAV_ANOS.map(function(a){
    return '<option value="'+a+'"'+(a===CAV_ANO?' selected':'')+'>'+a+'</option>';
  }).join('');

  var optEmp = CAV_EMPRESAS.map(function(e){
    return '<option value="'+e.id+'">'+(e.id==='ALL'?'🔗 ':'')+e.nome+'</option>';
  }).join('');

  var bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:9999;background:#000000;color:#ffffff;padding:10px 20px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #262626;box-shadow:0 2px 10px rgba(0,0,0,.25);font-family:Poppins,system-ui,sans-serif;font-size:13px';
  bar.innerHTML = '<div><b style="color:#ffffff;letter-spacing:.5px">AUDITSYSTEM</b> · Ambiente Demonstrativo (Dados Fictícios) · Empresa ativa: <b id="cavAtiva" style="color:#D4D4D4">'+current.nome+'</b></div>'+
    '<div style="display:flex;align-items:center;gap:12px"><a href="importar.html" style="color:#000000;background:#ffffff;padding:6px 12px;border-radius:6px;text-decoration:none;font-weight:600;font-size:12px">Importar dados</a>'+
    '<label style="font-size:12px">Ano:</label>'+
    '<select id="cavAno" style="padding:6px 10px;border-radius:6px;background:#ffffff;color:#000000;font-family:inherit;font-weight:600;font-size:12.5px;border:0">'+optAnos+'</select>'+
    '<label style="margin-right:4px;font-size:12px">Empresa:</label>'+
    '<select id="cavSel" style="padding:6px 12px;border-radius:6px;background:#ffffff;color:#000000;font-family:inherit;font-weight:600;font-size:12.5px;border:0">'+optEmp+'</select></div>';
  document.body.insertBefore(bar, document.body.firstChild);
  document.body.style.paddingTop = '52px';

  var sel = document.getElementById('cavSel');
  sel.value = current.id;
  sel.addEventListener('change', function(e) {
    localStorage.setItem('audit_cnpj_id', e.target.value);
    location.reload();
  });

  var selAno = document.getElementById('cavAno');
  selAno.addEventListener('change', function(e) {
    localStorage.setItem('audit_ano', e.target.value);
    location.reload();
  });

  setTimeout(function() {
    var cn = document.getElementById('cavClienteNome');
    if (cn) cn.textContent = current.nome;
    var bd = document.getElementById('bdBanc');
    if (bd) bd.textContent = (current.id === 'ALL') ? 'Banco Demo · Consolidado (3 contas)' : ('Banco Demo · Ag ' + current.ag + ' · CC ' + current.cc);
  }, 500);
});

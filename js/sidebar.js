function toggleSidebar(){
  const sb = document.querySelector('.sb');
  const isCol = sb.classList.toggle('collapsed');
  try{ localStorage.setItem('auditsystem_sb_col', isCol?'1':'0'); }catch(e){}
  // Reajusta charts que dependem do container width
  setTimeout(()=>{ window.dispatchEvent(new Event('resize')); },260);
}
(function(){
  try{
    if(localStorage.getItem('auditsystem_sb_col')==='1'){
      document.addEventListener('DOMContentLoaded',()=>{ document.querySelector('.sb')?.classList.add('collapsed'); });
    }
  }catch(e){}
})();

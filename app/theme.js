const root=document.documentElement, button=document.getElementById('theme')
function choose(blue){
 root.classList.toggle('blue',blue)
 button.setAttribute('aria-label',blue?'切换红金主题':'切换蓝色主题')
 button.title=button.getAttribute('aria-label')
}
try{choose(localStorage.getItem('rank500.color')==='blue')}catch{choose(false)}
button.onclick=()=>{choose(!root.classList.contains('blue'));try{localStorage.setItem('rank500.color',root.classList.contains('blue')?'blue':'red')}catch{}}

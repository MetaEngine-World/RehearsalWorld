for (const rail of document.querySelectorAll('.scene-exhibit .choices')) {
 const box=rail.closest('.case-picker'),items=[...rail.querySelectorAll('.choice')],nav=[...box.querySelectorAll('[data-dir]')];
 const behavior=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth';
 const reveal=el=>{const r=rail.getBoundingClientRect(),b=el.getBoundingClientRect();if(b.left<r.left)rail.scrollBy({left:b.left-r.left-2,behavior:behavior()});else if(b.right>r.right)rail.scrollBy({left:b.right-r.right+2,behavior:behavior()})};
 const state=()=>{for(const btn of nav)btn.disabled=+btn.dataset.dir<0?rail.scrollLeft<2:rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2};
 for(const btn of nav)btn.addEventListener('click',()=>rail.scrollBy({left:Number(btn.dataset.dir)*rail.clientWidth*.88,behavior:behavior()}));
 rail.addEventListener('scroll',state,{passive:true});new ResizeObserver(state).observe(rail);
 rail.addEventListener('keydown',e=>{const i=items.indexOf(e.target);if(i<0||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const next=items[Math.max(0,Math.min(items.length-1,i+(e.key==='ArrowRight'?1:-1)))];next.focus({preventScroll:true});next.click();reveal(next)});
 new MutationObserver(()=>{const active=rail.querySelector('[aria-pressed=true]');if(active)reveal(active)}).observe(rail,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});
 state();
}

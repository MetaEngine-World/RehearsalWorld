'use strict';
for(const picker of document.querySelectorAll('.case-picker')){
 const list=picker.querySelector('.choices'), items=[...list.querySelectorAll('button')], count=picker.querySelector('.case-index');
 const reflect=()=>{const i=items.findIndex(x=>x.getAttribute('aria-pressed')==='true');if(i<0)return; count.textContent=`${String(i+1).padStart(2,'0')} / ${String(items.length).padStart(2,'0')}`; const row=items[i].getBoundingClientRect(),frame=list.getBoundingClientRect();if(row.top<frame.top)list.scrollTop+=row.top-frame.top;else if(row.bottom>frame.bottom)list.scrollTop+=row.bottom-frame.bottom;};
 new MutationObserver(reflect).observe(list,{subtree:true,attributes:true,attributeFilter:['aria-pressed']});reflect();
 list.addEventListener('keydown',e=>{const i=items.indexOf(e.target);if(i<0)return;const dest={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key];if(dest===undefined)return;e.preventDefault();const btn=items[Math.max(0,Math.min(items.length-1,dest))];btn.focus({preventScroll:true});btn.click();});
}

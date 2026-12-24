/* Ascension 4.1: three-way merge; no timestamps used to discard user changes. */
(function(root){
 const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
 function stable(v){if(v===undefined)return 'undefined';if(Array.isArray(v))return '['+v.map(stable).join(',')+']';if(plain(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}';return JSON.stringify(v)}
 const equal=(a,b)=>stable(a)===stable(b);
 const journal=new Set(['tests','rankHistory','aiHistory']);
 const unsafe=new Set(['__proto__','prototype','constructor']);
 const id=v=>plain(v)&&typeof v.id==='string'?'id:'+v.id:'value:'+stable(v);
 function merge(base,local,remote,choices={}){
  const conflicts=[];
  function rec(b,l,r,path){
   if(equal(l,r))return clone(l);if(equal(l,b))return clone(r);if(equal(r,b))return clone(l);
   if(plain(l)&&plain(r)&&(plain(b)||b===undefined)){
    const result={};for(const k of new Set([...Object.keys(b||{}),...Object.keys(l),...Object.keys(r)])){if(unsafe.has(k))continue;const x=rec(b?.[k],l[k],r[k],[...path,k]);if(x!==undefined)result[k]=x}return result;
   }
   if(journal.has(path.at(-1))&&Array.isArray(l)&&Array.isArray(r)&&(Array.isArray(b)||b===undefined)){
    const bm=new Map((b||[]).map(x=>[id(x),x])),lm=new Map(l.map(x=>[id(x),x])),rm=new Map(r.map(x=>[id(x),x])),out=[];
    for(const k of new Set([...bm.keys(),...lm.keys(),...rm.keys()])){const x=rec(bm.get(k),lm.get(k),rm.get(k),[...path,k]);if(x!==undefined)out.push(x)}return out;
   }
   const key=JSON.stringify(path);
   if(choices[key]==='local')return clone(l);
   if(choices[key]==='remote')return clone(r);
   conflicts.push({key,path,base:clone(b),local:clone(l),remote:clone(r)});
   return clone(l); // preview only; callers must not commit with conflicts
  }
  return {value:rec(base,local,remote,[]),conflicts};
 }
 root.AscensionMerge={merge,equal,clone};
 if(typeof module!=='undefined')module.exports=root.AscensionMerge;
})(typeof globalThis!=='undefined'?globalThis:this);

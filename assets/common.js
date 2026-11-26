/* Shared helpers for VQ PDF Tools — 100% client-side. */
function el(id){return document.getElementById(id);}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function fmtBytes(n){if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';return (n/1048576).toFixed(2)+' MB';}
function setStatus(msg,isErr,isOk){const s=el('status');if(!s)return;s.textContent=msg;s.className=isErr?'err':(isOk?'ok':'');}
function download(bytes,filename,mime){
  const blob=bytes instanceof Blob?bytes:new Blob([bytes],{type:mime||'application/octet-stream'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=filename;
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},800);
}
function readBuf(file){return file.arrayBuffer();}
function parseRanges(spec,pageCount){
  if(!spec||!String(spec).trim())return Array.from({length:pageCount},(_,i)=>i);
  const out=new Set();
  for(const part of String(spec).split(',')){
    const p=part.trim();if(!p)continue;
    if(p.includes('-')){
      const[a,b]=p.split('-',2);
      const s=parseInt(a,10),e=b.trim()==='' ? pageCount : parseInt(b,10);
      if(isNaN(s)||isNaN(e)||s<1||e>pageCount||s>e)throw new Error('Bad range "'+p+'" — pages are 1..'+pageCount);
      for(let i=s;i<=e;i++)out.add(i-1);
    }else{
      const n=parseInt(p,10);
      if(isNaN(n)||n<1||n>pageCount)throw new Error('Bad page "'+p+'" — pages are 1..'+pageCount);
      out.add(n-1);
    }
  }
  return [...out].sort((x,y)=>x-y);
}
async function loadPdfDoc(bytes){
  if(!window.PDFLib)throw new Error('PDF engine failed to load. Please reload the page.');
  return await PDFLib.PDFDocument.load(bytes,{ignoreEncryption:false});
}

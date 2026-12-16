(function(){
  const $ = id => document.getElementById(id);
  if (qrcode.stringToBytesFuncs && qrcode.stringToBytesFuncs['UTF-8']) qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];

  const state = { style:'rounded', ecl:'M', logo:null, logoImg:null };
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let lastSvg = '', lastText = '';

  // ---------- helpers ----------
  function normalize(raw){
    let t = raw.trim();
    if (!t) return {text:'', note:'Paste a link to generate a code.', bad:true};
    if (/^[a-z][a-z0-9+.-]*:/i.test(t)) {
      const ok = /^https?:\/\/[^\s.]+\.[^\s]{2,}/i.test(t) || !/^https?:/i.test(t);
      return {text:t, note: ok ? 'Looks good.' : 'This link looks incomplete. Check the domain.', bad:!ok};
    }
    if (/^[^\s]+\.[a-z]{2,}([\/?#].*)?$/i.test(t)) return {text:'https://'+t, note:'Added https:// so phones open it as a website.', bad:false};
    return {text:t, note:'This isn’t a link, so it will be encoded as plain text.', bad:true};
  }
  function lum(hex){
    const c=[1,3,5].map(i=>parseInt(hex.substr(i,2),16)/255).map(v=>v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4));
    return .2126*c[0]+.7152*c[1]+.0722*c[2];
  }
  function inFinder(r,c,n){ return (r<7&&c<7)||(r<7&&c>=n-7)||(r>=n-7&&c<7); }
  function rr(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x,y,w,h,r) : ctx.rect(x,y,w,h); ctx.fill(); }
  function svgRR(x,y,w,h,r,fill){ return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`; }

  // ---------- render ----------
  function render(){
    const {text, note, bad} = normalize($('url').value);
    $('hint').textContent = note; $('hint').className = 'hint' + (bad ? ' bad' : '');
    if (!text){ $('out').style.opacity = .25; return; }
    $('out').style.opacity = 1;

    const ecl = state.logo && state.ecl !== 'H' ? 'H' : state.ecl;
    let qr;
    try { qr = qrcode(0, ecl); qr.addData(text, 'Byte'); qr.make(); }
    catch(e){ showWarn('That link is too long to fit in a QR code. Shorten it with a link shortener first.'); return; }

    const n = qr.getModuleCount(), m = +$('margin').value, total = n + 2*m;
    const target = +$('size').value, cell = Math.max(1, Math.floor(target/total)), S = cell*total;
    const fg = $('fg').value, bg = $('bgc').value;
    canvas.width = canvas.height = S;
    ctx.fillStyle = bg; ctx.fillRect(0,0,S,S);
    ctx.fillStyle = fg;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${S}" height="${S}" shape-rendering="${state.style==='square'?'crispEdges':'geometricPrecision'}"><rect width="${total}" height="${total}" fill="${bg}"/>`;

    // logo hole
    let hole = null;
    if (state.logoImg){
      const hs = Math.round(n*0.22) | 1; // odd module count keeps it centered
      const start = Math.floor((n-hs)/2);
      hole = {a:start-1, b:start+hs};
    }
    const inHole = (r,c) => hole && r>hole.a && r<hole.b && c>hole.a && c<hole.b;

    for (let r=0;r<n;r++) for (let c=0;c<n;c++){
      if (!qr.isDark(r,c) || inFinder(r,c,n) || inHole(r,c)) continue;
      const x=(c+m)*cell, y=(r+m)*cell, sx=c+m, sy=r+m;
      if (state.style==='square'){ ctx.fillRect(x,y,cell,cell); svg+=`<rect x="${sx}" y="${sy}" width="1" height="1" fill="${fg}"/>`; }
      else if (state.style==='rounded'){ rr(x+cell*.04,y+cell*.04,cell*.92,cell*.92,cell*.32); svg+=svgRR(sx+.04,sy+.04,.92,.92,.32,fg); }
      else { ctx.beginPath(); ctx.arc(x+cell/2,y+cell/2,cell*.43,0,Math.PI*2); ctx.fill(); svg+=`<circle cx="${sx+.5}" cy="${sy+.5}" r=".43" fill="${fg}"/>`; }
    }
    // finder patterns
    const rad = state.style==='square' ? 0 : (state.style==='rounded' ? 1.6 : 2.4);
    [[0,0],[0,n-7],[n-7,0]].forEach(([r,c])=>{
      const X=(c+m), Y=(r+m);
      ctx.fillStyle=fg; rr(X*cell,Y*cell,7*cell,7*cell,rad*cell);
      ctx.fillStyle=bg; rr((X+1)*cell,(Y+1)*cell,5*cell,5*cell,Math.max(0,rad-.8)*cell);
      ctx.fillStyle=fg; rr((X+2)*cell,(Y+2)*cell,3*cell,3*cell,Math.max(0,rad-1.2)*cell);
      svg+=svgRR(X,Y,7,7,rad,fg)+svgRR(X+1,Y+1,5,5,Math.max(0,rad-.8),bg)+svgRR(X+2,Y+2,3,3,Math.max(0,rad-1.2),fg);
    });
    // logo
    if (hole){
      const x0=(hole.a+1+m)*cell, w=(hole.b-hole.a-1)*cell, pad=cell*.5;
      ctx.fillStyle=bg; rr(x0,x0,w,w,cell);
      const img=state.logoImg, box=w-pad*2, k=Math.min(box/img.width, box/img.height);
      const iw=img.width*k, ih=img.height*k;
      ctx.drawImage(img, x0+pad+(box-iw)/2, x0+pad+(box-ih)/2, iw, ih);
      const sx0=hole.a+1+m, sw=hole.b-hole.a-1, sp=.5, sbox=sw-1, sk=Math.min(sbox/img.width,sbox/img.height);
      svg+=svgRR(sx0,sx0,sw,sw,1,bg)+`<image href="${state.logo}" x="${sx0+sp+(sbox-img.width*sk)/2}" y="${sx0+sp+(sbox-img.height*sk)/2}" width="${img.width*sk}" height="${img.height*sk}"/>`;
    }
    svg += '</svg>';
    lastSvg = svg; lastText = text;

    $('out').src = canvas.toDataURL('image/png');
    $('out').style.imageRendering = state.style==='square' ? 'pixelated' : 'auto';
    $('mVer').textContent = qr.typeNumber || Math.round((n-17)/4);
    $('mMod').textContent = n + '×' + n;
    $('mPx').textContent = S;
    $('encoded').textContent = 'Encodes: ' + text;

    // warnings
    const L1=lum(fg), L2=lum(bg), ratio=(Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
    const msgs=[];
    if (L1 > L2) msgs.push('Light code on a dark background: some scanner apps can’t read inverted codes.');
    if (ratio < 3) msgs.push('Low contrast between code and background. Phones may fail to scan it.');
    if (state.logo && state.ecl !== 'H') msgs.push('Using error correction H automatically because a logo covers part of the code.');
    if (m < 2) msgs.push('A quiet zone under 2 modules can make scanning unreliable.');
    showWarn(msgs.join(' '));
  }
  function showWarn(t){ $('warn').textContent=t; $('warn').hidden=!t; }

  // ---------- recent links ----------
  function getRecent(){ try { return JSON.parse(localStorage.getItem('qr-recent')||'[]'); } catch(e){ return []; } }
  function saveRecent(t){
    if (!t || t==='https://example.com/menu') return;
    const list=[t,...getRecent().filter(x=>x!==t)].slice(0,5);
    try { localStorage.setItem('qr-recent', JSON.stringify(list)); } catch(e){}
    drawRecent();
  }
  function drawRecent(){
    const box=$('recent'); box.innerHTML='';
    getRecent().forEach(t=>{ const b=document.createElement('button'); b.type='button'; b.className='chip'; b.textContent=t.replace(/^https?:\/\//,''); b.title=t;
      b.onclick=()=>{ $('url').value=t; render(); }; box.appendChild(b); });
  }

  // ---------- wiring ----------
  let timer;
  $('url').addEventListener('input',()=>{ clearTimeout(timer); timer=setTimeout(render,120); });
  $('url').addEventListener('change',()=>saveRecent(normalize($('url').value).text));
  $('paste').onclick=()=>{ $('url').value=''; $('url').focus(); render(); };
  ['fg','bgc'].forEach(id=>$(id).addEventListener('input',()=>{ $(id==='fg'?'fgv':'bgv').textContent=$(id).value.toUpperCase(); render(); }));
  $('size').addEventListener('input',()=>{ $('sizev').textContent=$('size').value+' px'; render(); });
  $('margin').addEventListener('input',()=>{ $('marginv').textContent=$('margin').value+' module'+($('margin').value==='1'?'':'s'); render(); });
  function seg(id,key){ $(id).querySelectorAll('button').forEach(b=>b.onclick=()=>{
    $(id).querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed', x===b)); state[key]=b.dataset.v; render(); }); }
  seg('style','style'); seg('ecl','ecl');

  $('logo').addEventListener('change',e=>{
    const f=e.target.files[0]; if(!f) return;
    const rd=new FileReader();
    rd.onload=()=>{ const img=new Image(); img.onload=()=>{ state.logo=rd.result; state.logoImg=img; $('logoName').textContent=f.name; $('logoClear').hidden=false; render(); }; img.src=rd.result; };
    rd.readAsDataURL(f);
  });
  $('logoClear').onclick=()=>{ state.logo=state.logoImg=null; $('logo').value=''; $('logoName').textContent='No logo'; $('logoClear').hidden=true; render(); };

  function toast(t,bad){ $('toast').textContent=t; $('toast').className='toast'+(bad?' bad':' good'); }
  $('copyPng').onclick=()=>{
    saveRecent(lastText);
    try{
      const item=new ClipboardItem({'image/png': new Promise(res=>canvas.toBlob(res,'image/png'))});
      navigator.clipboard.write([item]).then(()=>toast('Image copied. Paste it anywhere.'),()=>toast('Your browser blocked copying images. Right-click the code → Save image instead.',true));
    }catch(e){ toast('Your browser blocked copying images. Right-click the code → Save image instead.',true); }
  };
  $('copySvg').onclick=()=>{
    saveRecent(lastText);
    const fail=()=>{ $('encoded').textContent=lastSvg; const r=document.createRange(); r.selectNodeContents($('encoded')); const s=getSelection(); s.removeAllRanges(); s.addRange(r); toast('Copy blocked, so the SVG code is selected below. Press Ctrl/Cmd + C.',true); };
    try{ navigator.clipboard.writeText(lastSvg).then(()=>toast('SVG code copied. Save it as a .svg file for print-sharp output.'),fail); }catch(e){ fail(); }
  };

  drawRecent();
  render();
})();

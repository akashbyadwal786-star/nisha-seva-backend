/* AK-SAC Module — Nisha Seva Foundation. Loaded lazily by the admin panel (Secretary Panel). */
(function(){
'use strict';
var C128=["212222","222122","222221","121223","121322","131222","122213","122312","132212","221213","221312","231212","112232","122132","122231","113222","123122","123221","223211","221132","221231","213212","223112","312131","311222","321122","321221","312212","322112","322211","212123","212321","232121","111323","131123","131321","112313","132113","132311","211313","231113","231311","112133","112331","132131","113123","113321","133121","313121","211331","231131","213113","213311","213131","311123","311321","331121","312113","312311","332111","314111","221411","431111","111224","111422","121124","121421","141122","141221","112214","112412","122114","122411","142112","142211","241211","221114","413111","241112","134111","111242","121142","121241","114212","124112","124211","411212","421112","421211","212141","214121","412121","111143","111341","131141","114113","114311","411113","411311","113141","114131","311141","411131","211412","211214","211232","2331112"];
var THEMES=[
 {id:1,name:'Royal Navy & Gold',p:'#0b2a4a',s:'#fbf8ef',a:'#d4a537',t:'#10263d'},
 {id:2,name:'Emerald Heritage',p:'#0f5c45',s:'#f4faf6',a:'#c9a24b',t:'#123226'},
 {id:3,name:'Saffron Seva',p:'#b8420f',s:'#fff8ec',a:'#f2a900',t:'#3a1a08'},
 {id:4,name:'Midnight Luxe',p:'#14172a',s:'#f6f3ea',a:'#e0b865',t:'#14172a'},
 {id:5,name:'Ruby Crown',p:'#7a1630',s:'#fdf6f4',a:'#e2b24a',t:'#3a0d18'},
 {id:6,name:'Ocean Trust',p:'#0a5d7a',s:'#f2fafc',a:'#38b6c9',t:'#0b2f3b'},
 {id:7,name:'Violet Regal',p:'#43277a',s:'#f8f5fd',a:'#d9b45a',t:'#24123f'},
 {id:8,name:'Forest Charity',p:'#1f4d2b',s:'#f5faf0',a:'#8fbf4a',t:'#14301a'},
 {id:9,name:'Classic Foundation',p:'#0d2942',s:'#fff9ea',a:'#f5a400',t:'#10263d'},
 {id:10,name:'Graphite Mono',p:'#2b2f36',s:'#f6f7f8',a:'#9aa3ad',t:'#1b1e23'}
];
var TYPES=[
 {k:'id_card',label:'ID Card',icon:'🪪'},
 {k:'appointment',label:'Appointment Letter',icon:'📜'},
 {k:'certificate',label:'Membership Certificate',icon:'🏅'},
 {k:'receipt',label:'Receipt',icon:'🧾'}
];
var ORG_FALLBACK={name:'Nisha Seva Foundation',cin:'',regNo:'',phone:'',email:'',address:''};
var SERIF='Georgia, "Times New Roman", serif', SANS='"Segoe UI", Roboto, Arial, sans-serif';

var CSS='.sac{--sp:#0d2942;--sa:#f5a400;--sbg:#fff;--sline:#dfe6ee;--sink:#12263a;--smut:#5d7087;font-family:'+SANS+';color:var(--sink);max-width:1180px;margin:0 auto;background:#f4f7fa;border-radius:16px;padding:14px}'+
'.sac b,.sac strong,.sac h2,.sac dt,.sac dd,.sac small,.sac span,.sac div{color:inherit}.sac .sac-sub,.sac small{color:var(--smut)}.sac label{color:var(--smut)}'+
'.sac *{box-sizing:border-box}.sac button,.sac input,.sac select,.sac textarea{font:inherit}'+
'#content .sac input,#content .sac select,#content .sac textarea{background:#fff !important;color:#12263a !important;border:1px solid #cdd7e2 !important;border-radius:10px !important;padding:9px 11px !important}#content .sac b{display:inline !important;color:inherit !important;font-size:inherit !important;letter-spacing:normal !important}#content .sac .sac-sub b{color:#12263a !important}'+
'.sac-top{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px}'+
'.sac-top h2{margin:0;font-size:1.25rem}.sac-sub{color:var(--smut);font-size:.82rem}'+
'.sac-tabs{display:flex;gap:6px;overflow-x:auto;padding:2px 0 8px;margin-bottom:10px;-webkit-overflow-scrolling:touch}'+
'.sac-tab{flex:0 0 auto;border:1px solid var(--sline);background:#fff;color:var(--sink);padding:10px 14px;border-radius:999px;cursor:pointer;font-weight:600;min-height:42px}'+
'.sac-tab[aria-selected=true]{background:var(--sp);color:#fff;border-color:var(--sp)}'+
'.sac-card{background:#fff;border:1px solid var(--sline);border-radius:14px;padding:14px;margin-bottom:12px}'+
'.sac-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.sac-grow{flex:1 1 180px;min-width:0}'+
'.sac input,.sac select,.sac textarea{width:100%;min-height:42px;padding:9px 11px;border:1px solid #cdd7e2;border-radius:10px;background:#fff !important;color:#12263a !important;box-shadow:none}'+
'.sac label{display:block;font-size:.76rem;font-weight:700;color:var(--smut);margin:0 0 4px;text-transform:uppercase;letter-spacing:.04em}'+
'.sac-btn{border:0;border-radius:10px;padding:10px 14px;min-height:42px;cursor:pointer;font-weight:700;background:var(--sp);color:#fff}'+
'.sac-btn.alt{background:#edf1f5;color:var(--sink)}.sac-btn.gold{background:var(--sa);color:#111}.sac-btn.red{background:#b3372b}'+
'.sac-btn[disabled]{opacity:.45;cursor:not-allowed}'+
'.sac-grid{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(250px,1fr))}'+
'.sac-form{display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}'+
'.sac-m{border:1px solid var(--sline);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;background:#fff;min-width:0}'+
'.sac-m b{overflow-wrap:anywhere}.sac-m small{color:var(--smut);overflow-wrap:anywhere}'+
'.sac-badge{display:inline-block;padding:2px 9px;border-radius:999px;font-size:.72rem;font-weight:700;background:#eef2f6;color:#334}'+
'.sac-badge.ok{background:#dcf5e8;color:#0b6a3d}.sac-badge.warn{background:#fff0cf;color:#8a5a00}.sac-badge.bad{background:#fde1de;color:#9b2318}'+
'.sac-chips{display:flex;gap:6px;flex-wrap:wrap}'+
'.sac-chip{border:1px solid var(--sline);background:#fff;border-radius:12px;padding:10px 12px;cursor:pointer;font-weight:700;min-height:44px}'+
'.sac-chip[aria-pressed=true]{background:var(--sp);color:#fff;border-color:var(--sp)}'+
'.sac-msg{padding:10px 12px;border-radius:10px;margin:8px 0;font-size:.9rem}.sac-msg.err{background:#fde8e5;color:#8d2118}.sac-msg.ok{background:#e1f6ea;color:#0b5c35}.sac-msg.info{background:#eaf2fb;color:#17446e}'+
'.sac-prev{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;padding:10px;background:#e9eef4;border-radius:12px}'+
'.sac-prev canvas{max-width:100%;height:auto;box-shadow:0 6px 22px rgba(10,30,60,.22);background:#fff;border-radius:3px}'+
'.sac-th{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}'+
'.sac-t{border:2px solid var(--sline);border-radius:12px;padding:8px;cursor:pointer;background:#fff;text-align:left}.sac-t[aria-pressed=true]{border-color:var(--sa);box-shadow:0 0 0 2px var(--sa)}'+
'.sac-sw{display:flex;height:34px;border-radius:8px;overflow:hidden;margin-bottom:6px}.sac-sw i{flex:1}'+
'.sac-dl{display:grid;grid-template-columns:minmax(110px,170px) 1fr;gap:4px 10px;font-size:.88rem}.sac-dl dt{color:var(--smut)}.sac-dl dd{margin:0;overflow-wrap:anywhere}'+
'.sac-pager{display:flex;gap:8px;align-items:center;justify-content:center;margin-top:10px;flex-wrap:wrap}'+
'.sac-overlay{position:fixed;inset:0;background:rgba(8,20,35,.55);z-index:9999;display:flex;align-items:flex-end;justify-content:center}'+
'.sac-sheet{background:#fff;width:100%;max-width:760px;max-height:92vh;overflow:auto;border-radius:18px 18px 0 0;padding:16px}'+
'@media(min-width:720px){.sac-overlay{align-items:center}.sac-sheet{border-radius:18px}}'+
'@media(max-width:560px){.sac-btn{flex:1 1 140px}.sac-dl{grid-template-columns:1fr}.sac-dl dt{margin-top:6px}.sac-card{padding:12px}}';

function mount(root, ctx){
  var esc=ctx.esc||function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
  var S={tab:'members',org:ORG_FALLBACK,role:ctx.role||'',themeId:9,custom:null,paymentModes:['UPI','Cash','Bank Transfer','Cheque','Card','Online'],
    mem:{q:'',approval:'',plan:'',pay:'',active:'',page:1,data:null,loading:false},
    sel:null,selPhoto:'',type:'id_card',fields:{},pay:{},issued:null,busy:false,msg:null,hist:{type:'',page:1,data:null},
    assets:{},photoImg:null,pickQ:'',pickRes:[]};
  var isAdmin=function(){return S.role==='admin'};

  function injectCss(){if(document.getElementById('sac-css'))return;var st=document.createElement('style');st.id='sac-css';st.textContent=CSS;document.head.appendChild(st)}
  function theme(){
    var t=THEMES.filter(function(x){return x.id===S.themeId})[0]||THEMES[8];
    if(S.custom&&S.custom.p)return {id:t.id,name:'Custom',p:S.custom.p,s:S.custom.s,a:S.custom.a,t:S.custom.t};
    return t;
  }
  function fmtDate(iso){if(!iso)return '';var m=String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);return m?m[3]+'-'+m[2]+'-'+m[1]:String(iso)}
  function todayISO(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
  function money(n){return 'Rs. '+Number(n||0).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}
  function words(n){
    n=Math.floor(Number(n)||0);if(n===0)return 'Zero';
    var a=['','One','Two','Three','Four','Five','Six','Seven','Eight','Nine','Ten','Eleven','Twelve','Thirteen','Fourteen','Fifteen','Sixteen','Seventeen','Eighteen','Nineteen'];
    var b=['','','Twenty','Thirty','Forty','Fifty','Sixty','Seventy','Eighty','Ninety'];
    function two(x){return x<20?a[x]:b[Math.floor(x/10)]+(x%10?' '+a[x%10]:'')}
    function three(x){return (x>99?a[Math.floor(x/100)]+' Hundred'+(x%100?' ':''):'')+(x%100?two(x%100):'')}
    var out=[],cr=Math.floor(n/1e7);n%=1e7;var lk=Math.floor(n/1e5);n%=1e5;var th=Math.floor(n/1e3);n%=1e3;
    if(cr)out.push(three(cr)+' Crore');if(lk)out.push(two(lk)+' Lakh');if(th)out.push(two(th)+' Thousand');if(n)out.push(three(n));
    return out.join(' ');
  }

  /* ---------------- assets ---------------- */
  function fetchBlobUrl(path){
    return fetch(ctx.API+path,{headers:{Authorization:'Bearer '+ctx.token()}}).then(function(r){
      if(!r.ok)throw new Error('asset '+r.status);return r.blob();
    }).then(function(b){return URL.createObjectURL(b)});
  }
  function loadImg(src){return new Promise(function(res,rej){var i=new Image();i.onload=function(){res(i)};i.onerror=function(){rej(new Error('img'))};i.src=src})}
  function asset(name){
    if(!S.assets[name])S.assets[name]=fetchBlobUrl('/api/sac/assets/'+name).then(loadImg).catch(function(){return null});
    return S.assets[name];
  }
  function loadPhoto(src){
    S.photoImg=null;if(!src)return Promise.resolve();
    var p=/^data:image\//i.test(src)?loadImg(src):fetch(src,{mode:'cors'}).then(function(r){if(!r.ok)throw 0;return r.blob()}).then(function(b){return loadImg(URL.createObjectURL(b))});
    return p.then(function(i){S.photoImg=i}).catch(function(){S.photoImg=null});
  }
  function qrCanvas(text){
    return new Promise(function(res){
      function make(){
        try{
          var d=document.createElement('div');d.style.cssText='position:fixed;left:-9999px;top:0';document.body.appendChild(d);
          new window.QRCode(d,{text:text,width:512,height:512,correctLevel:window.QRCode.CorrectLevel.M});
          setTimeout(function(){var c=d.querySelector('canvas');var img=d.querySelector('img');
            if(c){var o=document.createElement('canvas');o.width=o.height=c.width;o.getContext('2d').drawImage(c,0,0);d.remove();res(o)}
            else if(img&&img.src){loadImg(img.src).then(function(i){d.remove();res(i)},function(){d.remove();res(null)})}
            else{d.remove();res(null)}},30);
        }catch(e){res(null)}
      }
      if(window.QRCode){make();return}
      var s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';s.onload=make;s.onerror=function(){res(null)};document.head.appendChild(s);
    });
  }

  /* ---------------- canvas drawing ---------------- */
  function wrap(c,text,maxW){
    var out=[];String(text).split('\n').forEach(function(par){
      var line='';par.split(/\s+/).forEach(function(w){var t=line?line+' '+w:w;if(c.measureText(t).width>maxW&&line){out.push(line);line=w}else line=t});out.push(line)});
    return out;
  }
  function para(c,text,x,y,maxW,lh,align){
    var ls=wrap(c,text,maxW);c.textAlign=align||'left';
    ls.forEach(function(l,i){c.fillText(l,align==='center'?x+maxW/2:x,y+i*lh)});
    return y+ls.length*lh;
  }
  function rr(c,x,y,w,h,r){c.beginPath();c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath()}
  function code128(c,text,x,y,w,h){
    var codes=[104],sum=104;
    for(var i=0;i<text.length;i++){var v=text.charCodeAt(i)-32;if(v<0||v>95)v=0;codes.push(v);sum+=v*(i+1)}
    codes.push(sum%103);codes.push(106);
    var bars=codes.map(function(k){return C128[k]}).join(''),mods=0;
    for(var j=0;j<bars.length;j++)mods+=+bars[j];
    var mw=w/mods,cx=x;
    for(var k2=0;k2<bars.length;k2++){var wd=+bars[k2]*mw;if(k2%2===0)c.fillRect(cx,y,wd,h);cx+=wd}
  }
  function drawImgFit(c,img,x,y,w,h){
    if(!img)return;var r=Math.min(w/img.width,h/img.height),dw=img.width*r,dh=img.height*r;c.drawImage(img,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
  }
  function drawCover(c,img,x,y,w,h){
    var r=Math.max(w/img.width,h/img.height),dw=img.width*r,dh=img.height*r;c.save();c.beginPath();c.rect(x,y,w,h);c.clip();c.drawImage(img,x+(w-dw)/2,y+(h-dh)/2,dw,dh);c.restore();
  }
  function initials(n){return String(n||'?').split(/\s+/).slice(0,2).map(function(w){return w.charAt(0).toUpperCase()}).join('')}

  /* page specs: each page -> {w,h (mm), draw(c,k,R)} where k=px per mm, R=resources */
  function pagesFor(type){
    if(type==='id_card')return [{w:85.6,h:54,draw:idFront,name:'front'},{w:85.6,h:54,draw:idBack,name:'back'}];
    if(type==='certificate')return [{w:297,h:210,draw:certificate,name:'certificate'}];
    if(type==='appointment')return [{w:210,h:297,draw:appointment,name:'letter'}];
    return [{w:210,h:297,draw:receipt,name:'receipt'}];
  }
  function R_(){ // current resource bundle
    var d=S.issued,snap=d?d.snapshot:draftSnap();
    return {t:theme(),org:S.org,snap:snap,doc:d,draft:!d,A:S.A||{},photo:S.photoImg,qr:S.qrImg||null};
  }
  function draftSnap(){
    var m=S.sel;if(!m)return {};var f=S.fields;
    return {name:m.name,regNo:m.regNo,plan:m.plan,mobile:m.mobile,designation:f.designation||m.designation||(S.type==='id_card'?m.plan:''),
      bloodGroup:f.bloodGroup||m.blood,dob:f.dob||m.dob,workingArea:f.workingArea||m.area,validity:f.validity||m.validity,
      appointmentDate:f.appointmentDate||todayISO(),amount:m.payment.paid?m.payment.amount:Number(S.pay.amount)||0,
      paymentMode:m.payment.paid?(m.payment.mode||'Online'):S.pay.mode,reference:m.payment.paid?m.payment.txn:S.pay.reference,paidOn:m.payment.paid?m.payment.paidOn:S.pay.paidOn};
  }
  function watermark(c,k,w,h,R){
    if(!R.draft)return;c.save();c.translate(w*k/2,h*k/2);c.rotate(-0.5);c.fillStyle='rgba(120,130,145,.18)';c.font='bold '+(Math.min(w,h)*0.16*k)+'px '+SANS;c.textAlign='center';c.fillText('PREVIEW',0,0);c.restore();
  }
  function qrBlock(c,R,x,y,size,k){
    c.fillStyle='#fff';c.fillRect(x-1*k,y-1*k,size+2*k,size+2*k);
    if(R.qr)c.drawImage(R.qr,x,y,size,size);
    else{c.strokeStyle='#999';c.strokeRect(x,y,size,size);c.fillStyle='#999';c.font=(2.6*k)+'px '+SANS;c.textAlign='center';c.fillText(R.draft?'QR after issue':'QR',x+size/2,y+size/2)}
  }
  function sigBlock(c,R,k,xRight,y,w){
    var A=R.A;
    if(A.seal)c.drawImage(A.seal,xRight-w-2*k,y-4*k,22*k,22*k*A.seal.height/A.seal.width);
    if(A.sign){var sw=34*k;c.drawImage(A.sign,xRight-sw,y+4*k,sw,sw*A.sign.height/A.sign.width)}
    c.fillStyle=R.t.t;c.textAlign='right';c.font='bold '+(3.6*k)+'px '+SANS;c.fillText('Authorised Signatory',xRight,y+30*k);
    c.font=(3.2*k)+'px '+SANS;c.fillText(R.org.name,xRight,y+35*k);
  }
  function idFront(c,k,R){
    var w=85.6*k,h=54*k,t=R.t,s=R.snap;
    c.fillStyle=t.s;c.fillRect(0,0,w,h);
    c.fillStyle=t.p;c.fillRect(0,0,w,15*k);c.fillStyle=t.a;c.fillRect(0,15*k,w,1.2*k);
    if(R.A.logo){c.fillStyle='#fff';c.beginPath();c.arc(8.5*k,7.5*k,6*k,0,7);c.fill();drawImgFit(c,R.A.logo,3.2*k,2.2*k,10.6*k,10.6*k)}
    c.fillStyle='#fff';c.textAlign='left';c.font='bold '+(4.1*k)+'px '+SERIF;c.fillText(R.org.name.toUpperCase(),16*k,7*k);
    c.font=(2.4*k)+'px '+SANS;c.fillStyle=t.a;c.fillText('MEMBER IDENTITY CARD',16*k,11.5*k);
    // photo
    var px=4*k,py=19.5*k,pw=21*k,ph=26*k;
    c.fillStyle='#e4e9ef';rr(c,px,py,pw,ph,1.5*k);c.fill();
    if(R.photo){c.save();rr(c,px,py,pw,ph,1.5*k);c.clip();drawCover(c,R.photo,px,py,pw,ph);c.restore()}
    else{c.fillStyle=t.p;c.font='bold '+(9*k)+'px '+SANS;c.textAlign='center';c.fillText(initials(s.name),px+pw/2,py+ph/2+3*k)}
    c.strokeStyle=t.a;c.lineWidth=.5*k;rr(c,px,py,pw,ph,1.5*k);c.stroke();
    var x=28*k,y=21.5*k;c.textAlign='left';
    c.fillStyle=t.t;c.font='bold '+(4.2*k)+'px '+SANS;
    wrap(c,s.name||'',w-x-3*k).slice(0,2).forEach(function(l){c.fillText(l,x,y);y+=4.8*k});
    c.fillStyle=t.p;c.font='bold '+(2.9*k)+'px '+SANS;c.fillText(s.designation||s.plan||'',x,y);y+=4.4*k;
    c.font=(2.7*k)+'px '+SANS;c.fillStyle=t.t;
    [['ID',s.regNo],['Blood',s.bloodGroup],['Mobile',s.mobile],['Valid',s.validity]].forEach(function(r){
      if(!r[1])return;c.fillStyle='#6a7a8c';c.fillText(r[0],x,y);c.fillStyle=t.t;c.fillText(String(r[1]),x+11*k,y);y+=3.7*k});
    c.fillStyle=t.p;c.fillRect(0,h-4.2*k,w,4.2*k);c.fillStyle='#fff';c.textAlign='center';c.font=(2.1*k)+'px '+SANS;
    c.fillText('If found, please return to '+R.org.name,w/2,h-1.5*k);
    watermark(c,k,85.6,54,R);
  }
  function idBack(c,k,R){
    var w=85.6*k,h=54*k,t=R.t,s=R.snap;
    c.fillStyle=t.s;c.fillRect(0,0,w,h);c.fillStyle=t.p;c.fillRect(0,0,w,3*k);c.fillRect(0,h-3*k,w,3*k);c.fillStyle=t.a;c.fillRect(0,3*k,w,.8*k);
    qrBlock(c,R,5*k,8*k,24*k,k);
    c.fillStyle=t.t;c.textAlign='center';c.font=(2.2*k)+'px '+SANS;c.fillText('Scan to verify',17*k,35.5*k);
    c.textAlign='left';c.font='bold '+(2.9*k)+'px '+SANS;c.fillStyle=t.p;c.fillText(R.org.name,33*k,11*k);
    c.font=(2.25*k)+'px '+SANS;c.fillStyle=t.t;var y=14.5*k;
    [R.org.address,R.org.phone?'Phone: '+R.org.phone:'',R.org.email,R.org.regNo?'Reg. No: '+R.org.regNo:'',R.org.cin?'CIN: '+R.org.cin:''].forEach(function(l){if(l)y=para(c,l,33*k,y,49*k,2.9*k)});
    c.font='italic '+(2*k)+'px '+SANS;c.fillStyle='#53657a';
    para(c,'This card is the property of the Foundation, is non-transferable and must be produced on request. Validate using the QR code.',33*k,y+1.2*k,49*k,2.6*k);
    if(R.A.sign)c.drawImage(R.A.sign,w-26*k,h-17.5*k,18*k,18*k*R.A.sign.height/R.A.sign.width);
    c.fillStyle=t.t;c.font=(1.9*k)+'px '+SANS;c.textAlign='right';c.fillText('Authorised Signatory',w-6*k,h-6.2*k);
    c.fillStyle='#000';if(R.doc)code128(c,R.doc.docNo.replace(/[^\x20-\x7e]/g,''),5*k,h-13*k,30*k,6*k);
    c.fillStyle=t.t;c.textAlign='left';c.font=(1.9*k)+'px '+SANS;c.fillText(R.doc?R.doc.docNo:'Document no. after issue',5*k,h-5.2*k);
    watermark(c,k,85.6,54,R);
  }
  function letterBg(c,k,R,w,h){
    c.fillStyle='#fff';c.fillRect(0,0,w*k,h*k);
    if(R.A.letterpad)c.drawImage(R.A.letterpad,0,0,w*k,h*k);
  }
  function appointment(c,k,R){
    var s=R.snap,t=R.t;letterBg(c,k,R,210,297);
    c.fillStyle=t.t;c.textAlign='left';c.font=(3.7*k)+'px '+SANS;
    c.fillText('Ref. No.: '+(R.doc?R.doc.docNo:'(after issue)'),22*k,82*k);
    c.textAlign='right';c.fillText('Date: '+fmtDate(s.appointmentDate),188*k,82*k);c.textAlign='left';
    c.font='bold '+(4.1*k)+'px '+SANS;c.fillText('To,',22*k,92*k);c.fillText(s.name||'',22*k,98*k);
    c.font=(3.7*k)+'px '+SANS;c.fillText('Membership ID: '+(s.regNo||'')+(s.mobile?'   |   Mobile: '+s.mobile:''),22*k,104*k);
    c.fillStyle=t.p;c.font='bold '+(4.6*k)+'px '+SERIF;c.textAlign='center';c.fillText('APPOINTMENT LETTER',105*k,118*k);
    c.fillStyle=t.a;c.fillRect(70*k,120*k,70*k,.7*k);
    c.fillStyle=t.t;c.textAlign='left';c.font='bold '+(3.9*k)+'px '+SANS;c.fillText('Subject: Appointment as '+(s.designation||''),22*k,130*k);
    c.font=(3.8*k)+'px '+SANS;
    var y=139*k,lh=6.1*k;
    var body='Dear '+(s.name||'Member')+',\n\nWe are pleased to inform you that '+R.org.name+' has appointed you as '+(s.designation||'')+(s.workingArea?' for '+s.workingArea:'')+', with effect from '+fmtDate(s.appointmentDate)+'.\n\nYou are requested to carry out your responsibilities with honesty, discipline and dedication, and to follow the rules and objectives of the Foundation. This appointment is honorary and is subject to the Foundation\'s policies.\n\nWe wish you success in your service to society.';
    y=para(c,body,22*k,y,166*k,lh);
    c.textAlign='left';c.font='bold '+(3.6*k)+'px '+SANS;c.fillStyle=t.t;c.fillText('With regards,',22*k,Math.max(y+6*k,186*k));
    sigBlock(c,R,k,188*k,Math.max(y+8*k,184*k),60*k);
    qrBlock(c,R,22*k,198*k,24*k,k);c.fillStyle=t.t;c.textAlign='left';c.font=(2.7*k)+'px '+SANS;c.fillText('Scan to verify this letter',22*k,226*k);
    watermark(c,k,210,297,R);
  }
  function receipt(c,k,R){
    var s=R.snap,t=R.t;letterBg(c,k,R,210,297);
    c.fillStyle=t.p;c.font='bold '+(5*k)+'px '+SERIF;c.textAlign='center';c.fillText('MEMBERSHIP RECEIPT',105*k,92*k);
    c.fillStyle=t.a;c.fillRect(75*k,94.5*k,60*k,.7*k);
    c.fillStyle=t.t;c.font=(3.7*k)+'px '+SANS;c.textAlign='left';
    c.fillText('Receipt No.: '+(R.doc?R.doc.docNo:'(after issue)'),22*k,106*k);c.textAlign='right';c.fillText('Date: '+fmtDate(s.paidOn),188*k,106*k);
    var rows=[['Received from',s.name],['Membership ID',s.regNo],['Membership',s.plan],['Payment mode',s.paymentMode],['Reference / Txn',s.reference],['Payment date',fmtDate(s.paidOn)],['Amount',money(s.amount)],['In words','Rupees '+words(s.amount)+' Only']];
    var y=116*k;c.textAlign='left';
    rows.forEach(function(r,i){
      c.fillStyle=i%2?'rgba(0,0,0,.025)':'rgba(0,0,0,.055)';c.fillRect(22*k,y-5*k,166*k,8*k);
      c.fillStyle='#5a6b7e';c.font='bold '+(3.3*k)+'px '+SANS;c.fillText(r[0],25*k,y);
      c.fillStyle=t.t;c.font=(i===6?'bold ':'')+(3.7*k)+'px '+SANS;wrap(c,String(r[1]||'-'),115*k).slice(0,1).forEach(function(l){c.fillText(l,68*k,y)});y+=8*k});
    c.save();c.translate(105*k,y+22*k);c.rotate(-.18);c.strokeStyle='#14966d';c.fillStyle='#14966d';c.lineWidth=.8*k;rr(c,-18*k,-8*k,36*k,16*k,2*k);c.stroke();c.font='bold '+(8*k)+'px '+SANS;c.textAlign='center';c.fillText('PAID',0,3*k);c.restore();
    c.fillStyle=t.t;c.font='italic '+(3.2*k)+'px '+SANS;c.textAlign='left';c.fillText('Thank you for supporting '+R.org.name+'. Membership fees are non-refundable.',22*k,y+8*k);
    sigBlock(c,R,k,188*k,y+16*k,60*k);
    qrBlock(c,R,22*k,y+22*k,24*k,k);c.font=(2.7*k)+'px '+SANS;c.textAlign='left';c.fillStyle=t.t;c.fillText('Scan to verify this receipt',22*k,y+50*k);
    watermark(c,k,210,297,R);
  }
  function certificate(c,k,R){
    var s=R.snap,t=R.t,w=297*k,h=210*k;
    c.fillStyle=t.s;c.fillRect(0,0,w,h);
    c.strokeStyle=t.p;c.lineWidth=3*k;c.strokeRect(8*k,8*k,w-16*k,h-16*k);
    c.strokeStyle=t.a;c.lineWidth=1.2*k;c.strokeRect(12*k,12*k,w-24*k,h-24*k);
    c.lineWidth=.4*k;c.strokeRect(15*k,15*k,w-30*k,h-30*k);
    if(R.A.logo)drawImgFit(c,R.A.logo,w/2-14*k,20*k,28*k,28*k);
    c.fillStyle=t.p;c.textAlign='center';c.font='bold '+(9*k)+'px '+SERIF;c.fillText(R.org.name.toUpperCase(),w/2,62*k);
    c.fillStyle=t.t;c.font=(3.5*k)+'px '+SANS;c.fillText([R.org.regNo?'Reg. No. '+R.org.regNo:'',R.org.cin?'CIN '+R.org.cin:''].filter(Boolean).join('   |   '),w/2,69*k);
    c.fillStyle=t.a;c.fillRect(w/2-45*k,73*k,90*k,.9*k);
    c.fillStyle=t.p;c.font='bold '+(13*k)+'px '+SERIF;c.fillText('Certificate of Membership',w/2,92*k);
    c.fillStyle=t.t;c.font='italic '+(4.6*k)+'px '+SERIF;c.fillText('This is to certify that',w/2,105*k);
    c.fillStyle=t.p;c.font='bold '+(11*k)+'px '+SERIF;
    var nm=s.name||'';while(c.measureText(nm).width>w-80*k&&c.font.indexOf('px')>0){var f=parseFloat(c.font.match(/([\d.]+)px/)[1])-k;c.font='bold '+f+'px '+SERIF;if(f<4*k)break}
    c.fillText(nm,w/2,119*k);c.fillStyle=t.a;c.fillRect(w/2-60*k,122*k,120*k,.5*k);
    c.fillStyle=t.t;c.font=(4.4*k)+'px '+SERIF;
    para(c,'(Membership ID: '+(s.regNo||'')+') is a duly registered '+(s.plan||'Member')+' of '+R.org.name+(s.designation&&s.designation!==s.plan?' and serves as '+s.designation:'')+', valid '+(/life/i.test(s.validity||'')?'for lifetime.':'until '+fmtDate(s.validity)+'.'),30*k,131*k,w-60*k,6.4*k,'center');
    c.textAlign='left';c.font=(3.3*k)+'px '+SANS;c.fillStyle=t.t;c.fillText('Certificate No.: '+(R.doc?R.doc.docNo:'(after issue)'),28*k,170*k);c.fillText('Date of issue: '+fmtDate(R.doc?R.doc.issuedAt:todayISO()),28*k,176*k);
    qrBlock(c,R,28*k,180*k,16*k,k);
    var sx=w-30*k;if(R.A.seal)c.drawImage(R.A.seal,w/2-13*k,158*k,26*k,26*k*R.A.seal.height/R.A.seal.width);
    if(R.A.sign){var sw=36*k;c.drawImage(R.A.sign,sx-sw,152*k,sw,sw*R.A.sign.height/R.A.sign.width)}
    c.textAlign='right';c.fillStyle=t.t;c.font='bold '+(3.6*k)+'px '+SANS;c.fillText('Authorised Signatory',sx,176*k);c.font=(3.2*k)+'px '+SANS;c.fillText(R.org.name,sx,181*k);
    watermark(c,k,297,210,R);
  }

  function renderPage(pg,k){
    var cv=document.createElement('canvas');cv.width=Math.round(pg.w*k);cv.height=Math.round(pg.h*k);
    var c=cv.getContext('2d');c.textBaseline='alphabetic';pg.draw(c,cv.width/pg.w,R_());return cv;
  }

  /* ---------------- data loading ---------------- */
  function setMsg(kind,text){S.msg=text?{kind:kind,text:text}:null}
  function loadSettings(){
    return ctx.api('/api/sac/settings').then(function(r){
      S.org=Object.assign({},ORG_FALLBACK,r.org||{});S.role=r.role||S.role;if(r.theme){S.themeId=r.theme.id||9;S.custom=r.theme.custom||null}
      if(r.paymentModes)S.paymentModes=r.paymentModes;
    });
  }
  function loadMembers(){
    S.mem.loading=true;draw();
    var m=S.mem,q='?page='+m.page+'&limit=10&q='+encodeURIComponent(m.q)+'&approval='+encodeURIComponent(m.approval)+'&plan='+encodeURIComponent(m.plan)+'&pay='+m.pay+'&active='+m.active;
    return ctx.api('/api/sac/members'+q).then(function(r){m.data=r;m.loading=false;setMsg()}).catch(function(e){m.loading=false;setMsg('err',e.message)}).then(draw);
  }
  function loadHistory(){
    var h=S.hist;return ctx.api('/api/sac/documents?page='+h.page+'&limit=10'+(h.type?'&type='+h.type:'')).then(function(r){h.data=r}).catch(function(e){setMsg('err',e.message)}).then(draw);
  }
  function selectMember(id,type){
    setMsg('info','Loading member…');draw();
    return ctx.api('/api/sac/members/'+id).then(function(r){
      S.sel=r.member;S.selPhoto=r.photo||'';S.detail=r;S.issued=null;S.qrImg=null;
      S.fields={designation:r.member.designation||'',bloodGroup:r.member.blood||'',dob:r.member.dob||'',workingArea:r.member.area||'',validity:r.member.validity||'',appointmentDate:todayISO()};
      S.pay={amount:'',mode:S.paymentModes[0],reference:'',note:'',paidOn:todayISO()};
      if(type)S.type=type;S.tab='studio';setMsg();
      return Promise.all([loadPhoto(S.selPhoto),prepAssets()]);
    }).catch(function(e){setMsg('err',e.message)}).then(function(){draw();paintPreview()});
  }
  function prepAssets(){
    return Promise.all([asset('letterpad.jpg'),asset('logo-mark.png'),asset('seal.png'),asset('sign.png')]).then(function(a){S.A={letterpad:a[0],logo:a[1],seal:a[2],sign:a[3]}});
  }
  function issue(reissue){
    var m=S.sel;if(!m||S.busy)return;S.busy=true;setMsg('info','Issuing…');draw();
    var body={type:S.type,memberId:m.id,theme:theme().name,fields:S.fields,reissue:!!reissue};
    if(S.type==='receipt'&&!m.payment.paid)body.payment={amount:Number(S.pay.amount),mode:S.pay.mode,reference:S.pay.reference,note:S.pay.note,paidOn:S.pay.paidOn};
    return ctx.api('/api/sac/documents',{method:'POST',body:JSON.stringify(body)}).then(function(r){
      S.issued=r.document;return qrCanvas(r.document.verifyUrl).then(function(q){S.qrImg=q;
        setMsg('ok',r.existing?'This document was already issued — showing the existing one ('+r.document.docNo+').':'Issued: '+r.document.docNo)});
    }).catch(function(e){setMsg('err',e.message)}).then(function(){S.busy=false;draw();paintPreview()});
  }
  function openDoc(d){
    S.busy=true;setMsg('info','Opening document…');S.tab='studio';draw();
    return ctx.api('/api/sac/members/'+d.memberId).then(function(r){
      S.sel=r.member;S.selPhoto=r.photo||'';S.detail=r;S.type=d.type;S.issued=d;S.fields={};S.pay={};
      return Promise.all([loadPhoto(S.selPhoto),prepAssets(),qrCanvas(d.verifyUrl).then(function(q){S.qrImg=q})]);
    }).then(function(){setMsg(d.status==='revoked'?'err':'', d.status==='revoked'?'This document has been revoked.':'')}).catch(function(e){setMsg('err',e.message)}).then(function(){S.busy=false;draw();paintPreview()});
  }

  /* ---------------- exports (only on click) ---------------- */
  var K_EXPORT=300/25.4;
  function fname(pg){return (S.issued?S.issued.docNo.replace(/[^A-Za-z0-9]+/g,'-'):'draft')+'-'+pg.name}
  function saveBlob(blob,name){var a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(function(){a.remove();URL.revokeObjectURL(a.href)},1500)}
  function exportPNG(){
    if(!S.issued||S.issued.status!=='issued')return;
    pagesFor(S.type).forEach(function(pg){renderPage(pg,K_EXPORT).toBlob(function(b){saveBlob(b,fname(pg)+'.png')},'image/png')});
  }
  function exportPDF(){
    if(!S.issued||S.issued.status!=='issued')return;
    var J=window.jspdf&&window.jspdf.jsPDF;if(!J){setMsg('err','PDF library is not loaded. Use PNG instead.');draw();return}
    var pgs=pagesFor(S.type),doc=null;
    pgs.forEach(function(pg,i){
      var o=pg.w>pg.h?'landscape':'portrait';
      if(i===0)doc=new J({orientation:o,unit:'mm',format:[pg.w,pg.h],compress:true});else doc.addPage([pg.w,pg.h],o);
      doc.addImage(renderPage(pg,K_EXPORT).toDataURL('image/jpeg',.92),'JPEG',0,0,pg.w,pg.h);
    });
    doc.save(fname({name:S.type})+'.pdf');
  }
  function printDoc(){
    if(!S.issued||S.issued.status!=='issued')return;
    var pgs=pagesFor(S.type),imgs=pgs.map(function(pg){return {pg:pg,u:renderPage(pg,K_EXPORT).toDataURL('image/png')}});
    var f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(f);
    var d=f.contentDocument;d.open();
    d.write('<!doctype html><title>Print</title><style>@page{size:'+pgs[0].pg.w+'mm '+pgs[0].pg.h+'mm;margin:0}html,body{margin:0}img{display:block;width:'+pgs[0].pg.w+'mm;height:'+pgs[0].pg.h+'mm;page-break-after:always}</style>'+imgs.map(function(i){return '<img src="'+i.u+'">'}).join(''));
    d.close();var imgsEl=d.images,n=imgsEl.length,done=0;
    function go(){try{f.contentWindow.focus();f.contentWindow.print()}catch(e){}setTimeout(function(){f.remove()},60000)}
    if(!n)return go();[].forEach.call(imgsEl,function(im){if(im.complete){if(++done===n)go()}else im.onload=function(){if(++done===n)go()}});
  }

  function photoToDataUrl(file){
    return new Promise(function(res,rej){
      if(!file||!/^image\//.test(file.type)){rej(new Error('Please choose an image file (JPG, PNG or WebP).'));return}
      var url=URL.createObjectURL(file),img=new Image();
      img.onload=function(){var max=600,r=Math.min(1,max/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.width*r));c.height=Math.max(1,Math.round(img.height*r));
        var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);URL.revokeObjectURL(url);res(c.toDataURL('image/jpeg',.85))};
      img.onerror=function(){URL.revokeObjectURL(url);rej(new Error('This image could not be read.'))};img.src=url;
    });
  }

  /* ---------------- views ---------------- */
  function badge(a){var cls=a==='approved'||a==='registered'?'ok':a==='pending'?'warn':'bad';return '<span class="sac-badge '+cls+'">'+esc(a)+'</span>'}
  function msgHtml(){return S.msg?'<div class="sac-msg '+S.msg.kind+'" role="status">'+esc(S.msg.text)+'</div>':''}
  function opt(list,val,all){return '<option value="">'+all+'</option>'+list.map(function(x){return '<option'+(x===val?' selected':'')+'>'+esc(x)+'</option>'}).join('')}

  function viewMembers(){
    var m=S.mem,d=m.data,h='<div class="sac-card"><div class="sac-form">'+
     '<div><label for="sq">Search</label><input id="sq" data-f="q" placeholder="Name, ID, mobile or email" value="'+esc(m.q)+'"></div>'+
     '<div><label>Status</label><select data-f="approval">'+['','approved','registered','pending','rejected'].map(function(v){return '<option value="'+v+'"'+(v===m.approval?' selected':'')+'>'+(v?v:'All')+'</option>'}).join('')+'</select></div>'+
     '<div><label>Plan</label><select data-f="plan">'+opt(d?d.facets.plans:[],m.plan,'All plans')+'</select></div>'+
     '<div><label>Payment</label><select data-f="pay"><option value="">All</option><option value="paid"'+(m.pay==='paid'?' selected':'')+'>Paid</option><option value="unpaid"'+(m.pay==='unpaid'?' selected':'')+'>Not paid</option></select></div>'+
     '<div><label>Active</label><select data-f="active"><option value="">All</option><option value="active"'+(m.active==='active'?' selected':'')+'>Active</option><option value="inactive"'+(m.active==='inactive'?' selected':'')+'>Inactive</option></select></div></div></div>';
    if(m.loading&&!d)return h+'<div class="sac-card">Loading members…</div>';
    if(!d)return h;
    h+='<div class="sac-sub" style="margin:0 2px 8px">'+d.total+' member(s) · Approved '+(d.counts.approved||0)+' · Registered '+(d.counts.registered||0)+' · Pending '+(d.counts.pending||0)+'</div>';
    if(!d.members.length)return h+'<div class="sac-card">No members match.</div>';
    h+='<div class="sac-grid">'+d.members.map(function(x){
      return '<div class="sac-m"><div><b>'+esc(x.name)+'</b><br><small>'+esc(x.regNo)+' · '+esc(x.plan)+'</small></div>'+
       '<div class="sac-chips">'+badge(x.approval)+(x.active?'':'<span class="sac-badge bad">inactive</span>')+'<span class="sac-badge '+(x.payment.paid?'ok':'warn')+'">'+esc(x.payment.status)+'</span></div>'+
       '<small>'+esc(x.mobile?('📱 '+x.mobile):'')+(x.email?' · '+esc(x.email):'')+'</small>'+
       '<div class="sac-row"><button class="sac-btn alt" data-act="view" data-id="'+x.id+'">Details</button><button class="sac-btn" data-act="doc" data-id="'+x.id+'">Create document</button></div></div>'}).join('')+'</div>';
    h+='<div class="sac-pager"><button class="sac-btn alt" data-act="mprev"'+(d.page<=1?' disabled':'')+'>← Prev</button><span>Page '+d.page+' / '+d.pages+'</span><button class="sac-btn alt" data-act="mnext"'+(d.page>=d.pages?' disabled':'')+'>Next →</button></div>';
    return h;
  }
  function viewStudio(){
    var m=S.sel,h='<div class="sac-card"><label>Document type</label><div class="sac-chips">'+TYPES.map(function(t){return '<button class="sac-chip" data-act="type" data-t="'+t.k+'" aria-pressed="'+(S.type===t.k)+'">'+t.icon+' '+t.label+'</button>'}).join('')+'</div></div>';
    h+='<div class="sac-card"><label for="pk">Member</label><input id="pk" data-f="pick" placeholder="Search member by name / ID / mobile" value="'+esc(S.pickQ)+'" autocomplete="off">';
    if(S.pickRes.length)h+='<div class="sac-grid" style="margin-top:8px">'+S.pickRes.map(function(x){return '<button class="sac-chip" style="text-align:left" data-act="pickm" data-id="'+x.id+'">'+esc(x.name)+'<br><small>'+esc(x.regNo)+' · '+esc(x.approval)+'</small></button>'}).join('')+'</div>';
    if(m)h+='<div class="sac-msg info" style="margin-top:8px"><b>'+esc(m.name)+'</b> · '+esc(m.regNo)+' · '+esc(m.plan)+' '+badge(m.approval)+'</div>';
    h+='</div>';
    if(!m)return h+msgHtml()+'<div class="sac-card">Choose a member to start.</div>';
    var lock=!!S.issued,dis=lock?' disabled':'';
    h+='<div class="sac-card"><div class="sac-form">';
    if(S.type==='appointment')h+=fld('Designation *','designation')+fld('Appointment date','appointmentDate','date')+fld('Working area','workingArea');
    else if(S.type==='id_card')h+=fld('Designation','designation')+fld('Blood group','bloodGroup')+fld('Validity','validity');
    else if(S.type==='certificate')h+=fld('Designation','designation')+fld('Validity','validity');
    h+='</div>';
    if(S.type==='receipt'){
      if(m.payment.paid)h+='<div class="sac-msg ok">Paid record found: '+esc(money(m.payment.amount))+' · '+esc(m.payment.mode||'Online')+' · '+esc(m.payment.txn||'')+'</div>';
      else h+='<div class="sac-msg info">No paid record is stored for this member. Enter the <b>verified</b> payment — it is saved with the receipt.</div><div class="sac-form">'+
        pf('Amount (Rs.) *','amount','number')+'<div><label>Mode *</label><select data-p="mode"'+dis+'>'+S.paymentModes.map(function(x){return '<option'+(x===S.pay.mode?' selected':'')+'>'+esc(x)+'</option>'}).join('')+'</select></div>'+
        pf('Reference / UTR *','reference')+pf('Paid on *','paidOn','date')+pf('Verified by / note *','note')+'</div>';
    }
    h+='</div>'+msgHtml();
    h+='<div class="sac-card"><div class="sac-row">'+
      (S.issued?'':'<button class="sac-btn gold" data-act="issue"'+(S.busy?' disabled':'')+'>Issue document</button>')+
      '<button class="sac-btn" data-act="png"'+(S.issued&&S.issued.status==='issued'?'':' disabled')+'>Download PNG</button>'+
      '<button class="sac-btn" data-act="pdf"'+(S.issued&&S.issued.status==='issued'?'':' disabled')+'>Download PDF</button>'+
      '<button class="sac-btn alt" data-act="print"'+(S.issued&&S.issued.status==='issued'?'':' disabled')+'>Print</button>'+
      (S.issued&&isAdmin()&&S.issued.status==='issued'?'<button class="sac-btn alt" data-act="reissue">Re-issue</button>':'')+
      (S.issued?'<button class="sac-btn alt" data-act="newdoc">New</button>':'')+'</div>'+
      (S.issued?'<div class="sac-sub" style="margin-top:8px">No: <b>'+esc(S.issued.docNo)+'</b> · Verify: <span style="overflow-wrap:anywhere">'+esc(S.issued.verifyUrl)+'</span> <button class="sac-btn alt" style="min-height:32px;padding:4px 10px" data-act="copy">Copy</button></div>':'<div class="sac-sub" style="margin-top:8px">Downloads and print are enabled after the document is issued (it then gets its number and verification QR).</div>')+'</div>';
    h+='<div class="sac-prev" id="sac-prev" aria-label="Document preview"></div>';
    return h;
    function fld(l,k,t){return '<div><label>'+l+'</label><input data-fd="'+k+'" type="'+(t||'text')+'" value="'+esc(S.fields[k]||'')+'"'+dis+'></div>'}
    function pf(l,k,t){return '<div><label>'+l+'</label><input data-p="'+k+'" type="'+(t||'text')+'" value="'+esc(S.pay[k]||'')+'"'+dis+'></div>'}
  }
  function viewHistory(){
    var h=S.hist,d=h.data,o='<div class="sac-card"><label>Type</label><select data-f="htype"><option value="">All</option>'+TYPES.map(function(t){return '<option value="'+t.k+'"'+(h.type===t.k?' selected':'')+'>'+t.label+'</option>'}).join('')+'</select></div>';
    if(!d)return o+'<div class="sac-card">Loading…</div>';
    if(!d.documents.length)return o+'<div class="sac-card">No documents issued yet.</div>';
    o+='<div class="sac-grid">'+d.documents.map(function(x){return '<div class="sac-m"><div><b>'+esc(x.docNo)+'</b><br><small>'+esc(x.typeLabel)+' · '+esc((x.snapshot||{}).name||'')+'</small></div>'+
      '<div class="sac-chips"><span class="sac-badge '+(x.status==='issued'?'ok':'bad')+'">'+esc(x.status)+'</span><span class="sac-badge">'+esc(fmtDate(x.issuedAt))+'</span></div>'+
      '<div class="sac-row"><button class="sac-btn alt" data-act="open" data-id="'+x.id+'">Open</button>'+(isAdmin()&&x.status==='issued'?'<button class="sac-btn red" data-act="revoke" data-id="'+x.id+'">Revoke</button>':'')+'</div></div>'}).join('')+'</div>';
    o+='<div class="sac-pager"><button class="sac-btn alt" data-act="hprev"'+(d.page<=1?' disabled':'')+'>← Prev</button><span>Page '+d.page+' / '+d.pages+'</span><button class="sac-btn alt" data-act="hnext"'+(d.page>=d.pages?' disabled':'')+'>Next →</button></div>';
    return o;
  }
  function viewThemes(){
    var cur=theme();
    return '<div class="sac-card"><b>Document themes</b> <span class="sac-badge ok">Current: '+esc(cur.name)+'</span>'+(isAdmin()?'':'<div class="sac-msg info">You are signed in as '+esc(S.role||'secretary')+'. Themes can be changed only after logging in as <b>Admin / President</b> (Admin button on top → Secretary Panel → AK-SAC Module → Themes).</div>')+'<div class="sac-sub" style="margin:4px 0 10px">'+(isAdmin()?'Pick a theme. It is saved for all documents.':'Only Admin/President can change the theme.')+'</div><div class="sac-th">'+
     THEMES.map(function(t){return '<button class="sac-t" data-act="theme" data-id="'+t.id+'" aria-pressed="'+(S.themeId===t.id&&!S.custom)+'"><div class="sac-sw"><i style="background:'+t.p+'"></i><i style="background:'+t.a+'"></i><i style="background:'+t.s+'"></i></div><b style="font-size:.82rem">'+esc(t.name)+'</b></button>'}).join('')+'</div></div>'+msgHtml();
  }
  function modalMember(id){
    ctx.api('/api/sac/members/'+id).then(function(r){
      var m=r.member,ov=document.createElement('div');ov.className='sac-overlay sac';ov.setAttribute('role','dialog');ov.setAttribute('aria-modal','true');
      var raw=(r.fields||[]).map(function(f){return '<dt>'+esc(f[0])+'</dt><dd>'+esc(f[1])+'</dd>'}).join('');
      ov.innerHTML='<div class="sac-sheet"><div class="sac-row" style="justify-content:space-between"><b style="font-size:1.1rem">'+esc(m.name)+'</b><button class="sac-btn alt" data-x="close">Close</button></div>'+
       '<div class="sac-row" style="margin:10px 0">'+(r.photo?'<img alt="Member photo" src="'+esc(r.photo)+'" style="width:84px;height:104px;object-fit:cover;border-radius:10px;border:1px solid #cdd7e2">':'<div style="width:84px;height:104px;border-radius:10px;background:#e4e9ef;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.4rem">'+esc(String(m.name||'?').split(/\s+/).slice(0,2).map(function(w){return w.charAt(0).toUpperCase()}).join(''))+'</div>')+(isAdmin()?'<label class="sac-btn alt" style="cursor:pointer;display:inline-flex;align-items:center">📷 '+(r.photo?'Change photo':'Add photo')+'<input type="file" accept="image/*" data-x="photo" hidden></label>':'<span class="sac-sub">Photo can be added while creating the member, or by Admin.</span>')+'</div>'+'<div class="sac-chips" style="margin:8px 0">'+badge(m.approval)+(m.active?'<span class="sac-badge ok">active</span>':'<span class="sac-badge bad">inactive</span>')+'</div>'+
       '<dl class="sac-dl"><dt>Member ID</dt><dd>'+esc(m.regNo)+'</dd><dt>Plan</dt><dd>'+esc(m.plan)+'</dd><dt>Mobile</dt><dd>'+esc(m.mobile)+'</dd><dt>Email</dt><dd>'+esc(m.email)+'</dd><dt>Payment</dt><dd>'+esc(m.payment.status)+(m.payment.amount?' · '+esc(money(m.payment.amount)):'')+'</dd><dt>Joined</dt><dd>'+esc(fmtDate(m.joined))+'</dd><dt>Validity</dt><dd>'+esc(m.validity)+'</dd><dt>Referred by</dt><dd>'+esc(r.referrer?r.referrer.name:m.referredBy||'-')+'</dd><dt>Downline</dt><dd>'+esc(r.downline.length)+' member(s)</dd></dl>'+
       (isAdmin()?'<div class="sac-row" style="margin-top:12px"><button class="sac-btn gold" data-x="approve">Mark approved</button><button class="sac-btn alt" data-x="pending">Mark pending</button><button class="sac-btn alt" data-x="toggle">'+(m.active?'Deactivate':'Activate')+'</button></div>':'')+
       '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">All stored fields</summary><dl class="sac-dl" style="margin-top:8px">'+raw+'</dl></details>'+
       '<div class="sac-row" style="margin-top:12px"><button class="sac-btn" data-x="mk">Create document</button></div></div>';
      document.body.appendChild(ov);
      function flag(body){ctx.api('/api/sac/members/'+id+'/flags',{method:'PUT',body:JSON.stringify(body)}).then(function(){ov.remove();loadMembers()}).catch(function(e){setMsg('err',e.message);ov.remove();draw()})}
      ov.addEventListener('change',function(ev){
        if(!ev.target.getAttribute||ev.target.getAttribute('data-x')!=='photo')return;
        photoToDataUrl(ev.target.files[0]).then(function(u){
          return ctx.api('/api/sac/members/'+id,{method:'PATCH',body:JSON.stringify({photo:u})});
        }).then(function(){ov.remove();setMsg('ok','Photo saved.');loadMembers().then(function(){modalMember(id)})}).catch(function(e){setMsg('err',e.message);ov.remove();draw()});
      });
      ov.addEventListener('click',function(ev){var x=ev.target.getAttribute&&ev.target.getAttribute('data-x');
        if(ev.target===ov||x==='close')ov.remove();else if(x==='mk'){ov.remove();selectMember(id)}
        else if(x==='approve')flag({approval:'approved'});else if(x==='pending')flag({approval:'pending'});else if(x==='toggle')flag({active:!m.active})});
    }).catch(function(e){setMsg('err',e.message);draw()});
  }

  function draw(){
    var tabs=[['members','Members'],['studio','Document Studio'],['history','History'],['themes','Themes']];
    var body=S.tab==='members'?viewMembers():S.tab==='studio'?viewStudio():S.tab==='history'?viewHistory():viewThemes();
    var keepFocus=document.activeElement&&document.activeElement.getAttribute&&(document.activeElement.getAttribute('data-f')||document.activeElement.getAttribute('data-fd')||document.activeElement.getAttribute('data-p'));
    var sel=document.activeElement&&document.activeElement.selectionStart;
    root.innerHTML='<div class="sac"><div class="sac-top"><div><h2>AK-SAC · Members &amp; Documents</h2><div class="sac-sub">'+esc(S.org.name)+' · '+esc(S.role||'')+'</div></div>'+(ctx.onBack?'<button class="sac-btn alt" data-act="back">← All Functions</button>':'')+'</div>'+
      '<div class="sac-tabs" role="tablist">'+tabs.map(function(t){return '<button class="sac-tab" role="tab" data-act="tab" data-t="'+t[0]+'" aria-selected="'+(S.tab===t[0])+'">'+t[1]+'</button>'}).join('')+'</div>'+(S.tab==='members'||S.tab==='history'?msgHtml():'')+body+'</div>';
    if(keepFocus){var el=root.querySelector('[data-f="'+keepFocus+'"],[data-fd="'+keepFocus+'"],[data-p="'+keepFocus+'"]');if(el&&el.tagName==='INPUT'){el.focus();try{el.setSelectionRange(sel,sel)}catch(e){}}}
    if(S.tab==='studio')paintPreview();
  }
  function paintPreview(){
    var box=root.querySelector('#sac-prev');if(!box||!S.sel)return;box.innerHTML='';
    pagesFor(S.type).forEach(function(pg){var cv=renderPage(pg,pg.w>150?4:7);cv.style.width=Math.min(pg.w*3.2,100)+'%';cv.style.maxWidth=(pg.w>150?pg.w*3.4:pg.w*5)+'px';cv.style.width='100%';box.appendChild(cv)});
  }

  /* ---------------- events ---------------- */
  var deb=null;
  root.addEventListener('click',function(ev){
    var b=ev.target.closest&&ev.target.closest('[data-act]');if(!b||!root.contains(b))return;var a=b.getAttribute('data-act'),id=Number(b.getAttribute('data-id'));
    if(a==='tab'){S.tab=b.getAttribute('data-t');setMsg();if(S.tab==='history')loadHistory();if(S.tab==='members'&&!S.mem.data)loadMembers();draw()}
    else if(a==='back'){ctx.onBack()}
    else if(a==='view')modalMember(id);
    else if(a==='doc')selectMember(id);
    else if(a==='mprev'){S.mem.page--;loadMembers()}else if(a==='mnext'){S.mem.page++;loadMembers()}
    else if(a==='hprev'){S.hist.page--;loadHistory()}else if(a==='hnext'){S.hist.page++;loadHistory()}
    else if(a==='type'){S.type=b.getAttribute('data-t');S.issued=null;S.qrImg=null;setMsg();draw()}
    else if(a==='pickm')selectMember(id);
    else if(a==='issue')issue(false);
    else if(a==='reissue'){if(confirmInline(b,'Re-issue? The current document will be revoked.'))issue(true)}
    else if(a==='newdoc'){S.issued=null;S.qrImg=null;setMsg();draw()}
    else if(a==='png')exportPNG();else if(a==='pdf')exportPDF();else if(a==='print')printDoc();
    else if(a==='copy'){try{navigator.clipboard.writeText(S.issued.verifyUrl)}catch(e){}}
    else if(a==='open'){var d=S.hist.data.documents.filter(function(x){return x.id===id})[0];if(d)openDoc(d)}
    else if(a==='revoke'){if(confirmInline(b,'Revoke this document permanently?'))ctx.api('/api/sac/documents/'+id+'/revoke',{method:'POST'}).then(function(){setMsg('ok','Document revoked.');loadHistory()}).catch(function(e){setMsg('err',e.message);draw()})}
    else if(a==='theme'){if(!isAdmin()){setMsg('err','Only Admin/President can change the theme.');draw();return}
      ctx.api('/api/sac/settings',{method:'PUT',body:JSON.stringify({themeId:id})}).then(function(){S.themeId=id;S.custom=null;setMsg('ok','Theme saved.');draw()}).catch(function(e){setMsg('err',e.message);draw()})}
  });
  function confirmInline(btn,text){
    if(btn.getAttribute('data-armed')==='1')return true;
    btn.setAttribute('data-armed','1');btn.textContent='Tap again: '+text.split('?')[0]+'?';setTimeout(function(){if(btn.isConnected){btn.removeAttribute('data-armed');draw()}},4000);return false;
  }
  root.addEventListener('input',function(ev){
    var t=ev.target,f=t.getAttribute('data-f');
    if(t.getAttribute('data-fd')){S.fields[t.getAttribute('data-fd')]=t.value;paintPreview();return}
    if(t.getAttribute('data-p')){S.pay[t.getAttribute('data-p')]=t.value;paintPreview();return}
    if(f==='q'){S.mem.q=t.value;S.mem.page=1;clearTimeout(deb);deb=setTimeout(loadMembers,300)}
    else if(f==='pick'){S.pickQ=t.value;clearTimeout(deb);deb=setTimeout(function(){
      if(S.pickQ.trim().length<2){S.pickRes=[];draw();return}
      ctx.api('/api/sac/members?limit=5&q='+encodeURIComponent(S.pickQ)).then(function(r){S.pickRes=r.members;draw()}).catch(function(){})},300)}
  });
  root.addEventListener('change',function(ev){
    var t=ev.target,f=t.getAttribute('data-f');if(!f)return;
    if(['approval','plan','pay','active'].indexOf(f)>=0){S.mem[f]=t.value;S.mem.page=1;loadMembers()}
    else if(f==='htype'){S.hist.type=t.value;S.hist.page=1;loadHistory()}
    else if(t.getAttribute('data-p')){S.pay[t.getAttribute('data-p')]=t.value;paintPreview()}
  });
  root.addEventListener('change',function(ev){var t=ev.target;if(t.getAttribute('data-p')==='mode'){S.pay.mode=t.value;paintPreview()}});

  injectCss();
  root.innerHTML='<div class="sac"><div class="sac-card">Loading AK-SAC module…</div></div>';
  loadSettings().catch(function(e){setMsg('err',e.message)}).then(function(){
    if(ctx.initialType){S.type=ctx.initialType;S.tab='studio'}if(ctx.initialTab)S.tab=ctx.initialTab;
    draw();return loadMembers();
  });
  return {state:S,draw:draw};
}
window.NSF_SAC={mount:mount,THEMES:THEMES,_t:{words:null}};
})();

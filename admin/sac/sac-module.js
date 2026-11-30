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
var DSG_CSS='.sac-ta{min-height:150px;line-height:1.5}.sac select{cursor:pointer}'+'.sac-dsg{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(168px,1fr))}.sac-ds{border:2px solid var(--sline);border-radius:12px;padding:6px;background:#fff;cursor:pointer;text-align:left;min-width:0}.sac-ds[aria-pressed=true]{border-color:var(--sa);box-shadow:0 0 0 2px var(--sa)}.sac-ds canvas{display:block;width:100%;height:auto;border-radius:6px;border:1px solid #e3e8ee;margin-bottom:6px;background:#fff}.sac-ds b{font-size:.78rem;display:block;overflow-wrap:anywhere}@media(max-width:560px){.sac-dsg{grid-template-columns:repeat(2,minmax(0,1fr))}}';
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
    design:loadDesign(),sel:null,selPhoto:'',type:'id_card',fields:{},pay:{},issued:null,busy:false,msg:null,hist:{type:'',page:1,data:null},
    assets:{},photoImg:null,pickQ:'',pickRes:[]};
  var isAdmin=function(){return S.role==='admin'};
  function loadDesign(){var d={certificate:1,appointment:1,receipt:1};try{var j=JSON.parse(localStorage.getItem('nsf_sac_designs')||'{}');['certificate','appointment','receipt'].forEach(function(t){var n=Number(j[t]);if(n>=1&&n<=10)d[t]=n})}catch(e){}return d}
  function saveDesign(){try{localStorage.setItem('nsf_sac_designs',JSON.stringify(S.design))}catch(e){}}
  function designFor(type){var l=DESIGNS[type];return l?(l[(S.design[type]||1)-1]||l[0]):null}

  function injectCss(){if(document.getElementById('sac-css'))return;var st=document.createElement('style');st.id='sac-css';st.textContent=CSS+DSG_CSS;document.head.appendChild(st)}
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
    if(S.free)return S.free.R();
    var d=S.issued,snap=d?d.snapshot:draftSnap();
    return {t:theme(),D:designFor(S.type),org:S.org,snap:snap,doc:d,draft:!d,A:S.A||{},photo:S.photoImg,qr:S.qrImg||null};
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
  /* ===================== DESIGN FORMATS: certificate / appointment letter / receipt (10 each) ===================== */
  var FF={serif:'Georgia,"Times New Roman",serif',pal:'"Palatino Linotype","Book Antiqua",Palatino,Georgia,serif',times:'"Times New Roman",Times,serif',gara:'Garamond,"EB Garamond","Palatino Linotype",Georgia,serif',treb:'"Trebuchet MS","Segoe UI",Tahoma,sans-serif',verd:'Verdana,"Segoe UI",sans-serif',script:'"Brush Script MT","Segoe Script","Lucida Handwriting","Apple Chancery",cursive',gothic:'"Century Gothic","Avant Garde","Segoe UI",Arial,sans-serif',sans:SANS,deva:'"Nirmala UI","Mangal","Noto Sans Devanagari","Kohinoor Devanagari",sans-serif'};
  function ft(c,fam,mm,k,b,i){c.font=(i?'italic ':'')+(b?'bold ':'')+(mm*k).toFixed(1)+'px '+fam}
  function track(c,t,x,y,sp,al){var w=0,i;for(i=0;i<t.length;i++)w+=c.measureText(t.charAt(i)).width+sp;w-=sp;var sx=al==='center'?x-w/2:al==='right'?x-w:x;c.textAlign='left';for(i=0;i<t.length;i++){c.fillText(t.charAt(i),sx,y);sx+=c.measureText(t.charAt(i)).width+sp}}
  function diamond(c,x,y,r,col){c.fillStyle=col;c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();c.fill()}
  function leafP(c,x,y,L,rot,col){c.save();c.translate(x,y);c.rotate(rot);c.fillStyle=col;c.beginPath();c.moveTo(0,0);c.bezierCurveTo(L*.35,-L*.32,L*.8,-L*.2,L,0);c.bezierCurveTo(L*.8,L*.2,L*.35,L*.32,0,0);c.fill();c.restore()}
  function flourish(c,cx,y,wd,col,k){c.fillStyle=col;c.fillRect(cx-wd/2,y,wd*.42,.5*k);c.fillRect(cx+wd*.08,y,wd*.42,.5*k);diamond(c,cx,y+.25*k,1.7*k,col);diamond(c,cx-wd*.5-2.2*k,y+.25*k,1*k,col);diamond(c,cx+wd*.5+2.2*k,y+.25*k,1*k,col)}
  function cornerO(c,x,y,sz,rx,ry,col,lw){c.save();c.translate(x,y);c.scale(rx,ry);c.strokeStyle=col;c.lineWidth=lw;c.beginPath();c.moveTo(0,sz);c.lineTo(0,0);c.lineTo(sz,0);c.stroke();c.beginPath();c.moveTo(sz*.25,sz*.62);c.lineTo(sz*.25,sz*.25);c.lineTo(sz*.62,sz*.25);c.stroke();c.fillStyle=col;c.beginPath();c.arc(sz*.25,sz*.25,lw*1.8,0,7);c.fill();c.restore()}
  function stepC(c,x,y,sz,rx,ry,col,lw){c.save();c.translate(x,y);c.scale(rx,ry);c.strokeStyle=col;c.lineWidth=lw;[1,.62].forEach(function(f){var s=sz*f;c.beginPath();c.moveTo(0,s*1.05);c.lineTo(0,s*.35);c.lineTo(s*.35,s*.35);c.lineTo(s*.35,0);c.lineTo(s*1.05,0);c.stroke()});c.restore()}
  function seeded(seed){var s=seed;return function(){s=(s*9301+49297)%233280;return s/233280}}
  function fitFont(c,txt,fam,mm,k,b,i,maxW,minMM){var s=mm;do{ft(c,fam,s,k,b,i);if(c.measureText(txt).width<=maxW)break;s-=.4}while(s>(minMM||3));return s}
  function pill(c,x,y,w,h,col){rr(c,x,y,w,h,h/2);c.fillStyle=col;c.fill()}

  var CERTS=[
   {n:'Royal Heritage',lay:'c',frame:'double',pal:{p:'#0b2a4a',s:'#fbf8ef',a:'#c9a24b',t:'#1d2d44',n:'#0b2a4a',m:'#5b6b80'},f:{h:FF.serif,b:FF.serif,n:FF.serif},nb:1,ts:13,ns:11,tl:'flourish',nl:'line',
    tx:{title:'Certificate of Membership',pre:'This is to certify that',body:function(s,o){return '(Membership ID: '+(s.regNo||'')+') is a duly registered '+(s.plan||'Member')+' of '+o.name+(s.designation&&s.designation!==s.plan?' and serves as '+s.designation:'')+', valid '+(/life/i.test(s.validity||'')?'for lifetime.':'until '+fmtDate(s.validity)+'.')}}},
   {n:'Emerald Noir',lay:'c',frame:'deco',dark:1,g:['#04231b','#0a3d2e'],pal:{p:'#e9c46a',s:'#06281f',a:'#d4a537',t:'#e8f3ee',n:'#ffe08a',m:'#9cc2b3',hd:'#f4e3a8'},f:{h:FF.pal,b:FF.pal,n:FF.pal},nb:1,ni:1,ts:12.5,ns:11.5,tl:'line',nl:'double',trk:1.2,
    tx:{title:'MEMBERSHIP OF HONOUR',pre:'The Board proudly recognises',sub:'सदस्यता सम्मान पत्र',subf:FF.deva,body:function(s,o){return 'for joining '+o.name+' as '+(s.plan||'Member')+' (ID '+(s.regNo||'')+') and for standing with our mission of service'+(s.designation&&s.designation!==s.plan?' in the role of '+s.designation:'')+'. Membership remains '+(/life/i.test(s.validity||'')?'valid for life.':'valid until '+fmtDate(s.validity)+'.')}}},
   {n:'Saffron Sunrise',lay:'side',frame:'ribbonL',pal:{p:'#9a3412',s:'#fff8ec',a:'#f59e0b',t:'#3b1d0a',n:'#b4400f',m:'#8a5a2b',side:'#b8420f'},f:{h:FF.treb,b:FF.treb,n:FF.serif},nb:1,ni:1,ts:11.5,ns:10,tl:'dots',nl:'line',
    tx:{title:'Membership Certificate',pre:'Presented with pride to',body:function(s,o){return 'who has been enrolled as '+(s.plan||'Member')+' with Membership ID '+(s.regNo||'')+(s.designation&&s.designation!==s.plan?', serving as '+s.designation:'')+'. This certificate is '+(/life/i.test(s.validity||'')?'valid for a lifetime.':'valid until '+fmtDate(s.validity)+'.')}}},
   {n:'Midnight Luxe',lay:'c',frame:'thin',dark:1,g:['#0b0d1a','#1a1f3a'],pal:{p:'#e8c76a',s:'#0f1224',a:'#e0b865',t:'#e9e6dc',n:'#ffffff',m:'#a8a58f',hd:'#f4e1a1'},f:{h:FF.gara,b:FF.gara,n:FF.gara},nb:0,ni:1,ts:14,ns:13,tl:'flourish',nl:'line',trk:2.4,
    tx:{title:'CERTIFICATE OF ASSOCIATION',pre:'This distinguished certificate is awarded to',body:function(s,o){return 'in acknowledgement of being enrolled with '+o.name+' as '+(s.plan||'Member')+', Membership No. '+(s.regNo||'')+(s.designation&&s.designation!==s.plan?', holding the office of '+s.designation:'')+', '+(/life/i.test(s.validity||'')?'for life.':'valid until '+fmtDate(s.validity)+'.')}}},
   {n:'Ruby Crown',lay:'top',frame:'topband',pal:{p:'#7a1630',s:'#fdf7f4',a:'#e2b24a',t:'#3a0d18',n:'#7a1630',m:'#8b5a66',band:'#7a1630'},f:{h:FF.serif,b:FF.serif,n:FF.serif},nb:1,ni:1,ts:12,ns:11,tl:'flourish',nl:'double',
    tx:{title:'Certificate of Enrolment',pre:'This is to affirm that',body:function(s,o){return 'has been enrolled as '+(s.plan||'Member')+' of '+o.name+' under Membership ID '+(s.regNo||'')+(s.designation&&s.designation!==s.plan?' with the designation of '+s.designation:'')+'. Validity: '+(/life/i.test(s.validity||'')?'Lifetime.':fmtDate(s.validity)+'.')}}},
   {n:'Ocean Wave',lay:'c',frame:'waves',pal:{p:'#0a5d7a',s:'#f3fafc',a:'#1fa3b8',t:'#0b2f3b',n:'#0a5d7a',m:'#4d7b88'},f:{h:FF.verd,b:FF.verd,n:FF.verd},nb:1,ts:11,ns:10,tl:'line',nl:'line',trk:.8,
    tx:{title:'MEMBERSHIP CERTIFICATE',pre:'Proudly presented to',body:function(s,o){return 'for becoming a valued '+(s.plan||'Member')+' of '+o.name+' (Membership ID: '+(s.regNo||'')+')'+(s.designation&&s.designation!==s.plan?' and for serving as '+s.designation:'')+'. Valid '+(/life/i.test(s.validity||'')?'for lifetime.':'until '+fmtDate(s.validity)+'.')}}},
   {n:'Violet Regal',lay:'top',frame:'arcs',pal:{p:'#43277a',s:'#faf7ff',a:'#d9b45a',t:'#2a1650',n:'#5b2fa8',m:'#7a6a9a',band:'#43277a'},f:{h:FF.pal,b:FF.pal,n:FF.script},nb:0,ts:11.5,ns:15,tl:'flourish',nl:'dots',
    tx:{title:'Certificate of Membership',pre:'with great honour, we certify that',body:function(s,o){return 'is a cherished '+(s.plan||'Member')+' of '+o.name+', ID '+(s.regNo||'')+(s.designation&&s.designation!==s.plan?', serving as '+s.designation:'')+', enrolled '+(/life/i.test(s.validity||'')?'for a lifetime of service.':'until '+fmtDate(s.validity)+'.')}}},
   {n:'Forest Leaf',lay:'c',frame:'leaves',pal:{p:'#1f4d2b',s:'#f6fbf1',a:'#6fa13a',t:'#17301d',n:'#1f4d2b',m:'#5d7a58'},f:{h:FF.gara,b:FF.gara,n:FF.gara},nb:1,ni:1,ts:14,ns:12.5,tl:'dots',nl:'line',
    tx:{title:'Certificate of Service Membership',pre:'We gladly recognise',sub:'सेवा सदस्यता प्रमाण पत्र',subf:FF.deva,body:function(s,o){return 'as a '+(s.plan||'Member')+' of '+o.name+' (Membership ID '+(s.regNo||'')+')'+(s.designation&&s.designation!==s.plan?' and '+s.designation:'')+', growing a better tomorrow together. Valid '+(/life/i.test(s.validity||'')?'for life.':'until '+fmtDate(s.validity)+'.')}}},
   {n:'Classic Parchment',lay:'c',frame:'parch',pal:{p:'#4a2e12',s:'#f3e6c8',a:'#8c5a2b',t:'#3b2a16',n:'#2e1a08',m:'#7a6240'},f:{h:FF.times,b:FF.times,n:FF.times},nb:1,ni:1,ts:14,ns:12,tl:'flourish',nl:'line',
    tx:{title:'Membership Charter',pre:'Be it known to all that',body:function(s,o){return 'is hereby admitted as '+(s.plan||'Member')+' of '+o.name+' under Membership Register No. '+(s.regNo||'')+(s.designation&&s.designation!==s.plan?', holding the post of '+s.designation:'')+'. This charter stands '+(/life/i.test(s.validity||'')?'valid for life.':'valid until '+fmtDate(s.validity)+'.')}}},
   {n:'Graphite Modern',lay:'c',frame:'geo',pal:{p:'#1f242b',s:'#f5f6f7',a:'#e07a1f',t:'#2b3139',n:'#1f242b',m:'#7b848f'},f:{h:FF.gothic,b:FF.gothic,n:FF.gothic},nb:1,ts:10.5,ns:10,tl:'none',nl:'line',trk:3.2,
    tx:{title:'MEMBERSHIP',pre:'CERTIFICATE AWARDED TO',body:function(s,o){return (s.plan||'Member')+' · ID '+(s.regNo||'')+' · '+o.name+(s.designation&&s.designation!==s.plan?' · '+s.designation:'')+'. Valid '+(/life/i.test(s.validity||'')?'for lifetime.':'until '+fmtDate(s.validity)+'.')}}}
  ];

  function certFrame(c,k,w,h,D){
    var P=D.pal,W=w/k,H=h/k,m=k,r;
    switch(D.frame){
    case 'double':
      c.strokeStyle=P.p;c.lineWidth=3*m;c.strokeRect(8*m,8*m,w-16*m,h-16*m);c.strokeStyle=P.a;c.lineWidth=1.2*m;c.strokeRect(12*m,12*m,w-24*m,h-24*m);c.lineWidth=.4*m;c.strokeRect(15*m,15*m,w-30*m,h-30*m);
      [[16,16,1,1],[W-16,16,-1,1],[16,H-16,1,-1],[W-16,H-16,-1,-1]].forEach(function(q){cornerO(c,q[0]*m,q[1]*m,16*m,q[2],q[3],P.a,.8*m)});break;
    case 'deco':
      c.strokeStyle=P.a;c.lineWidth=1.4*m;c.strokeRect(9*m,9*m,w-18*m,h-18*m);c.lineWidth=.5*m;c.strokeRect(12.5*m,12.5*m,w-25*m,h-25*m);
      [[9,9,1,1],[W-9,9,-1,1],[9,H-9,1,-1],[W-9,H-9,-1,-1]].forEach(function(q){stepC(c,q[0]*m,q[1]*m,26*m,q[2],q[3],P.a,1.1*m)});
      diamond(c,w/2,9*m,2.4*m,P.a);diamond(c,w/2,h-9*m,2.4*m,P.a);break;
    case 'ribbonL':
      c.fillStyle=P.side||P.p;c.fillRect(0,0,58*m,h);c.strokeStyle='rgba(255,255,255,.10)';c.lineWidth=3*m;
      for(r=-h;r<h+60*m;r+=14*m){c.beginPath();c.moveTo(0,r+h);c.lineTo(58*m,r+h-58*m);c.stroke()}
      c.fillStyle=P.a;c.fillRect(58*m,0,2.2*m,h);c.strokeStyle=P.a;c.lineWidth=.6*m;c.strokeRect(66*m,10*m,w-76*m,h-20*m);c.strokeStyle=P.p;c.lineWidth=.3*m;c.strokeRect(68.5*m,12.5*m,w-81*m,h-25*m);break;
    case 'thin':
      c.strokeStyle=P.a;c.lineWidth=.8*m;c.strokeRect(10*m,10*m,w-20*m,h-20*m);c.lineWidth=.3*m;c.strokeRect(13*m,13*m,w-26*m,h-26*m);
      [[10,10],[W-10,10],[10,H-10],[W-10,H-10],[W/2,10],[W/2,H-10],[10,H/2],[W-10,H/2]].forEach(function(q){diamond(c,q[0]*m,q[1]*m,2.2*m,P.a)});break;
    case 'topband':
      c.fillStyle=P.band||P.p;c.beginPath();c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,38*m);c.quadraticCurveTo(w/2,58*m,0,38*m);c.closePath();c.fill();
      c.strokeStyle=P.a;c.lineWidth=1.4*m;c.beginPath();c.moveTo(0,42*m);c.quadraticCurveTo(w/2,62*m,w,42*m);c.stroke();
      c.strokeStyle=P.a;c.lineWidth=.6*m;c.strokeRect(7*m,7*m,w-14*m,h-14*m);break;
    case 'waves':
      [[P.a,.22,185,4,70],[P.p,.30,190,3.5,54],[P.p,.85,197,2.5,46]].forEach(function(L){c.fillStyle=L[0];c.globalAlpha=L[1];c.beginPath();c.moveTo(0,h);c.lineTo(0,L[2]*m);for(var x=0;x<=w;x+=3*m)c.lineTo(x,(L[2]+Math.sin(x/(L[4]*m)*6.28)*L[3])*m);c.lineTo(w,h);c.closePath();c.fill();c.globalAlpha=1});
      c.fillStyle=P.p;c.globalAlpha=.12;c.beginPath();c.moveTo(0,0);c.lineTo(110*m,0);for(var y=0;y<=34;y+=2)c.lineTo((86+Math.sin(y/9)*8)*m,y*m);c.lineTo(0,34*m);c.closePath();c.fill();c.globalAlpha=1;break;
    case 'arcs':
      var g=c.createLinearGradient(0,0,w,0);g.addColorStop(0,P.band||P.p);g.addColorStop(1,'#6a3fc4');c.fillStyle=g;c.fillRect(0,0,w,50*m);
      c.strokeStyle='rgba(255,255,255,.16)';c.lineWidth=.6*m;for(r=14;r<=70;r+=14){c.beginPath();c.arc(0,0,r*m,0,1.58);c.stroke();c.beginPath();c.arc(w,50*m,r*m,3.14,4.72);c.stroke()}
      c.fillStyle=P.a;c.fillRect(0,50*m,w,1.6*m);c.fillStyle=P.p;c.fillRect(0,h-6*m,w,6*m);c.fillStyle=P.a;c.fillRect(0,h-7.4*m,w,1.4*m);break;
    case 'leaves':
      c.strokeStyle=P.p;c.lineWidth=2*m;c.strokeRect(9*m,9*m,w-18*m,h-18*m);c.strokeStyle=P.a;c.lineWidth=.6*m;c.strokeRect(12.5*m,12.5*m,w-25*m,h-25*m);
      [[9,9,0.1],[W-9,9,Math.PI-.1],[9,H-9,-0.1],[W-9,H-9,Math.PI+.1]].forEach(function(q,i){var sx=i%2?-1:1,sy=i>1?-1:1;[[.9,P.p,20],[.45,P.a,16],[1.35,P.a,13]].forEach(function(l){leafP(c,q[0]*m,q[1]*m,l[2]*m,Math.atan2(sy*Math.sin(l[0]),sx*Math.cos(l[0])),l[1])})});break;
    case 'parch':
      var rnd=seeded(7),i2;for(i2=0;i2<1400;i2++){c.fillStyle='rgba(120,80,30,'+(rnd()*.07).toFixed(3)+')';c.fillRect(rnd()*w,rnd()*h,rnd()*2.2*m,rnd()*2.2*m)}
      var vg=c.createRadialGradient(w/2,h/2,h*.35,w/2,h/2,w*.62);vg.addColorStop(0,'rgba(0,0,0,0)');vg.addColorStop(1,'rgba(90,55,15,.28)');c.fillStyle=vg;c.fillRect(0,0,w,h);
      c.strokeStyle=P.a;c.lineWidth=2.2*m;c.strokeRect(9*m,9*m,w-18*m,h-18*m);c.lineWidth=.6*m;c.strokeRect(13*m,13*m,w-26*m,h-26*m);
      [[13,13],[W-13,13],[13,H-13],[W-13,H-13]].forEach(function(q){c.fillStyle=P.s;c.fillRect(q[0]*m-4*m,q[1]*m-4*m,8*m,8*m);c.strokeRect(q[0]*m-4*m,q[1]*m-4*m,8*m,8*m);diamond(c,q[0]*m,q[1]*m,2*m,P.a)});break;
    case 'geo':
      c.fillStyle=P.a;c.beginPath();c.moveTo(w,0);c.lineTo(w-120*m,0);c.lineTo(w,84*m);c.closePath();c.fill();
      c.fillStyle=P.p;c.beginPath();c.moveTo(w,0);c.lineTo(w-70*m,0);c.lineTo(w,49*m);c.closePath();c.fill();
      c.fillStyle=P.p;c.beginPath();c.moveTo(0,h);c.lineTo(80*m,h);c.lineTo(0,h-56*m);c.closePath();c.fill();
      c.fillStyle=P.a;c.beginPath();c.moveTo(0,h);c.lineTo(42*m,h);c.lineTo(0,h-29*m);c.closePath();c.fill();
      c.strokeStyle='rgba(31,36,43,.18)';c.lineWidth=.4*m;c.strokeRect(14*m,14*m,w-28*m,h-28*m);break;
    }
  }
  function certificate(c,k,R){
    var D=R.D,P=D.pal,s=R.snap,w=297*k,h=210*k,W=297,A=R.A,lay=D.lay,tx=D.tx,nm=s.name||'',cx,i;
    if(D.g){var g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,D.g[0]);g.addColorStop(1,D.g[1]);c.fillStyle=g}else c.fillStyle=P.s;
    c.fillRect(0,0,w,h);certFrame(c,k,w,h,D);
    var X0=24,X1=W-24,pos={orgY:62,regY:69,lineY:73,titleY:90,preY:110,nameY:125,nameLY:128.5,bodyY:138};
    if(lay==='side'){X0=72;X1=W-22;pos={titleY:50,preY:72,nameY:93,nameLY:96.5,bodyY:110}}
    if(lay==='top'){pos={orgY:26,regY:35,titleY:77,preY:95,nameY:111,nameLY:114.5,bodyY:127}}
    cx=(X0+X1)/2*k;
    /* header */
    function logoAt(x,y,r,ring){if(!A.logo)return;c.fillStyle='#fff';c.beginPath();c.arc(x,y,r,0,7);c.fill();if(ring){c.strokeStyle=P.a;c.lineWidth=.9*k;c.stroke()}drawImgFit(c,A.logo,x-r*.82,y-r*.82,r*1.64,r*1.64)}
    var org=String(R.org.name||'').toUpperCase(),reg=[R.org.regNo?'Reg. No. '+R.org.regNo:'',R.org.cin?'CIN '+R.org.cin:''].filter(Boolean).join('   |   ');
    if(lay==='c'){
      logoAt(w/2,34*k,14.5*k,D.dark);
      c.fillStyle=P.hd||P.p;fitFont(c,org,D.f.h,8.6,k,1,0,(W-60)*k,5);c.textAlign='center';c.fillText(org,w/2,pos.orgY*k);
      c.fillStyle=P.m;ft(c,D.f.b,3.4,k);c.fillText(reg,w/2,pos.regY*k);
      c.fillStyle=P.a;c.fillRect(w/2-45*k,pos.lineY*k,90*k,.8*k);
    }else if(lay==='top'){
      logoAt(34*k,25*k,15*k,1);
      c.fillStyle='#fff';fitFont(c,org,D.f.h,8,k,1,0,(W-110)*k,5);c.textAlign='center';c.fillText(org,w/2+8*k,pos.orgY*k);
      c.fillStyle='rgba(255,255,255,.82)';ft(c,D.f.b,3.3,k);c.fillText(reg,w/2+8*k,pos.regY*k);
    }else{
      logoAt(29*k,34*k,19*k,1);
      c.fillStyle='#fff';c.textAlign='center';var wd=String(R.org.name||'').toUpperCase().split(/\s+/),yy=68;
      wd.forEach(function(x){fitFont(c,x,D.f.h,6.6,k,1,0,50*k,3.5);c.fillText(x,29*k,yy*k);yy+=8});
      c.fillStyle=P.a;c.fillRect(14*k,(yy)*k,30*k,.8*k);c.fillStyle='rgba(255,255,255,.85)';ft(c,D.f.b,2.8,k);
      [R.org.regNo?'Reg. '+R.org.regNo:'',R.org.cin?'CIN '+R.org.cin:''].filter(Boolean).forEach(function(l,n){c.fillText(l,29*k,(yy+7+n*5)*k)});
      if(A.seal){c.globalAlpha=.9;c.drawImage(A.seal,10*k,150*k,38*k,38*k*A.seal.height/A.seal.width);c.globalAlpha=1}
    }
    /* title */
    c.fillStyle=P.hd||P.p;var ts=fitFont(c,tx.title,D.f.h,D.ts||12,k,1,0,(X1-X0-16)*k-(D.trk?tx.title.length*D.trk*k*.6:0),4);
    if(D.trk){track(c,tx.title,cx,pos.titleY*k,D.trk*k*.6,'center')}else{c.textAlign='center';c.fillText(tx.title,cx,pos.titleY*k)}
    var after=pos.titleY+4;
    if(tx.sub){c.fillStyle=P.a;ft(c,tx.subf||D.f.b,4.6,k,0,1);c.textAlign='center';c.fillText(tx.sub,cx,(pos.titleY+8)*k);after=pos.titleY+11}
    if(D.tl==='flourish')flourish(c,cx,after*k,70*k,P.a,k);
    else if(D.tl==='line'){c.fillStyle=P.a;c.fillRect(cx-35*k,after*k,70*k,.9*k)}
    else if(D.tl==='dots'){c.fillStyle=P.a;for(i=-4;i<=4;i++){c.beginPath();c.arc(cx+i*7*k,(after+.3)*k,(i===0?1.5:.9)*k,0,7);c.fill()}}
    /* pre + name */
    c.fillStyle=P.t;ft(c,D.f.b,4.9,k,0,1);c.textAlign='center';c.fillText(tx.pre,cx,pos.preY*k);
    c.fillStyle=P.n;fitFont(c,nm,D.f.n,D.ns||11,k,D.nb,D.ni,(X1-X0-24)*k,5);c.textAlign='center';c.fillText(nm,cx,pos.nameY*k);
    var nw=Math.min(c.measureText(nm).width+16*k,(X1-X0-20)*k),ny=pos.nameLY*k;c.strokeStyle=P.a;c.fillStyle=P.a;
    if(D.nl==='double'){c.lineWidth=.5*k;c.beginPath();c.moveTo(cx-nw/2,ny);c.lineTo(cx+nw/2,ny);c.moveTo(cx-nw/2,ny+1.4*k);c.lineTo(cx+nw/2,ny+1.4*k);c.stroke()}
    else if(D.nl==='dots'){for(i=-nw/2;i<=nw/2;i+=3*k){c.beginPath();c.arc(cx+i,ny,.45*k,0,7);c.fill()}}
    else{c.fillRect(cx-nw/2,ny,nw,.6*k)}
    /* body */
    c.fillStyle=P.t;ft(c,D.f.b,D.bfs||4.8,k);para(c,tx.body(s,R.org),(X0+6)*k,pos.bodyY*k,(X1-X0-12)*k,(D.blh||7)*k,'center');
    /* footer */
    var fx=(lay==='side'?X0+4:X0+4)*k;
    c.textAlign='left';c.fillStyle=P.t;ft(c,D.f.b,3.2,k);c.fillText('Certificate No.: '+(R.doc?R.doc.docNo:'(after issue)'),fx,167*k);c.fillText('Date of issue: '+fmtDate(R.doc?R.doc.issuedAt:todayISO()),fx,172.5*k);
    qrBlock(c,R,fx,175.5*k,15*k,k);
    var sx=(X1-6)*k;
    if(lay!=='side'&&A.seal){if(D.dark){c.fillStyle='rgba(255,255,255,.93)';c.beginPath();c.arc(cx,171*k,14.2*k,0,7);c.fill()}c.drawImage(A.seal,cx-13*k,158*k,26*k,26*k*A.seal.height/A.seal.width)}
    if(lay==='side'&&A.seal){/* seal sits in the sidebar */}
    if(A.sign){var sw=34*k;if(D.dark){c.fillStyle='rgba(255,255,255,.93)';rr(c,sx-sw-2*k,148*k,sw+4*k,sw*A.sign.height/A.sign.width+4*k,2*k);c.fill()}c.drawImage(A.sign,sx-sw,150*k,sw,sw*A.sign.height/A.sign.width)}
    c.strokeStyle=P.a;c.lineWidth=.4*k;c.beginPath();c.moveTo(sx-48*k,173*k);c.lineTo(sx,173*k);c.stroke();
    c.textAlign='right';c.fillStyle=P.t;ft(c,D.f.b,3.5,k,1);c.fillText('Authorised Signatory',sx,177.5*k);ft(c,D.f.b,3.1,k);c.fillText(R.org.name,sx,182.5*k);
    watermark(c,k,297,210,R);
  }

  /* ---- own letterheads (used when a format does not use the printed letterpad) ---- */
  function ownHeader(c,k,R,D){
    var P=D.pal,A=R.A,o=R.org,W=210,w=W*k,org=String(o.name||'').toUpperCase(),i,wrapped;
    function logo(x,y,r,ring){if(!A.logo)return;c.fillStyle='#fff';c.beginPath();c.arc(x,y,r,0,7);c.fill();if(ring){c.strokeStyle=ring;c.lineWidth=.9*k;c.stroke()}drawImgFit(c,A.logo,x-r*.82,y-r*.82,r*1.64,r*1.64)}
    function contact(x,y,col,al,wmax){c.fillStyle=col;ft(c,D.f.b,2.7,k);c.textAlign=al;var yy=y;
      [o.address,[o.phone?'Phone: '+o.phone:'',o.email].filter(Boolean).join('   |   '),[o.regNo?'Reg. No: '+o.regNo:'',o.cin?'CIN: '+o.cin:''].filter(Boolean).join('   |   ')].forEach(function(l){if(!l)return;wrapped=wrap(c,l,wmax*k);wrapped.forEach(function(t){c.fillText(t,x,yy);yy+=3.7*k})});return yy}
    switch(D.hdr){
    case 'band':
      c.fillStyle=P.p;c.fillRect(0,0,w,50*k);c.fillStyle=P.a;c.fillRect(0,50*k,w,1.4*k);logo(25*k,25*k,14*k,P.a);
      c.fillStyle='#fff';fitFont(c,org,D.f.h,7.2,k,1,0,(W-52)*k,4);c.textAlign='left';c.fillText(org,44*k,20*k);contact(44*k,27*k,'rgba(255,255,255,.88)','left',W-52);break;
    case 'wave':
      c.fillStyle=P.p;c.beginPath();c.moveTo(0,0);c.lineTo(w,0);c.lineTo(w,28*k);c.bezierCurveTo(w*.7,48*k,w*.3,10*k,0,34*k);c.closePath();c.fill();
      c.strokeStyle=P.a;c.lineWidth=1.6*k;c.beginPath();c.moveTo(w,33*k);c.bezierCurveTo(w*.7,53*k,w*.3,15*k,0,39*k);c.stroke();
      logo(30*k,36*k,15*k,P.a);c.fillStyle=P.p;fitFont(c,org,D.f.h,6.8,k,1,0,(W-62)*k,4);c.textAlign='left';c.fillText(org,52*k,52*k);contact(52*k,58*k,P.m,'left',W-62);break;
    case 'center':
      logo(w/2,18*k,11*k,P.a);c.fillStyle=P.p;fitFont(c,org,D.f.h,7.4,k,1,0,(W-40)*k,4);c.textAlign='center';c.fillText(org,w/2,41*k);
      var yy=contact(w/2,47*k,P.m,'center',W-50);c.fillStyle=P.a;c.fillRect(22*k,yy+1*k,(W-44)*k,.8*k);c.fillStyle=P.p;c.fillRect(22*k,yy+2.8*k,(W-44)*k,.3*k);break;
    case 'side':
      c.fillStyle=P.p;c.fillRect(0,0,11*k,297*k);c.fillStyle=P.a;c.fillRect(11*k,0,1.2*k,297*k);logo(32*k,24*k,13*k,P.a);
      c.fillStyle=P.p;fitFont(c,org,D.f.h,6.6,k,1,0,(W-62)*k,4);c.textAlign='left';c.fillText(org,50*k,21*k);contact(50*k,27*k,P.m,'left',W-62);break;
    case 'memo':
      c.fillStyle=P.p;fitFont(c,org,D.f.h,9,k,1,0,(W-44)*k,5);c.textAlign='left';c.fillText(org,22*k,30*k);
      c.fillStyle=P.p;c.fillRect(22*k,34*k,(W-44)*k,1.2*k);c.fillRect(22*k,36.4*k,(W-44)*k,.3*k);contact(w-22*k,42*k,P.m,'right',W-44);break;
    case 'min':
      logo(30*k,22*k,9*k,null);c.fillStyle=P.p;ft(c,D.f.h,5.4,k,1);c.textAlign='left';track(c,org,44*k,21*k,.9*k,'left');
      c.fillStyle=P.m;ft(c,D.f.b,2.7,k);c.fillText([o.phone,o.email].filter(Boolean).join('   ·   '),44*k,27.5*k);
      c.fillStyle=P.p;c.fillRect(22*k,38*k,(W-44)*k,.4*k);break;
    case 'split':
      c.fillStyle=P.p;c.fillRect(0,0,78*k,52*k);c.fillStyle=P.a;c.fillRect(78*k,0,1.6*k,52*k);logo(26*k,26*k,12*k,P.a);
      c.fillStyle='#fff';c.textAlign='left';var ws=org.split(/\s+/),y3=20;ws.forEach(function(x){fitFont(c,x,D.f.h,5.6,k,1,0,34*k,3.2);c.fillText(x,43*k,y3*k);y3+=7});
      contact(w-18*k,16*k,P.t,'right',108);c.fillStyle=P.a;c.fillRect(78*k,52*k,(W-78)*k,.8*k);break;
    }
  }
  function ownFooter(c,k,R,D){
    var P=D.pal,o=R.org,W=210;c.strokeStyle=P.a;c.lineWidth=.5*k;
    var x0=D.hdr==='side'?24:20;c.beginPath();c.moveTo(x0*k,286*k);c.lineTo((W-20)*k,286*k);c.stroke();
    c.fillStyle=P.m;ft(c,D.f.b,2.5,k);c.textAlign='center';c.fillText([o.name,o.email,o.phone].filter(Boolean).join('  ·  '),((x0+W-20)/2)*k,291*k);
  }
  function docTitle(c,k,D,text,cy,W){
    var P=D.pal,w=W*k,cx=w/2,sz,tw;c.textAlign='center';
    switch(D.hd){
    case 'ribbon':
      sz=fitFont(c,text,D.f.h,4.6,k,1,0,120*k,3.2);tw=c.measureText(text).width+26*k;
      c.fillStyle=P.p;c.beginPath();c.moveTo(cx-tw/2-8*k,cy-6.5*k);c.lineTo(cx+tw/2+8*k,cy-6.5*k);c.lineTo(cx+tw/2+3*k,cy-1.5*k);c.lineTo(cx+tw/2+8*k,cy+3.5*k);c.lineTo(cx-tw/2-8*k,cy+3.5*k);c.lineTo(cx-tw/2-3*k,cy-1.5*k);c.closePath();c.fill();
      c.fillStyle=P.a;c.fillRect(cx-tw/2-8*k,cy+3.5*k,tw+16*k,.9*k);c.fillStyle='#fff';c.fillText(text,cx,cy);break;
    case 'box':
      sz=fitFont(c,text,D.f.h,4.6,k,1,0,120*k,3.2);tw=c.measureText(text).width+20*k;
      c.strokeStyle=P.p;c.lineWidth=.7*k;c.strokeRect(cx-tw/2,cy-7*k,tw,11*k);c.strokeStyle=P.a;c.lineWidth=.3*k;c.strokeRect(cx-tw/2+1.2*k,cy-5.8*k,tw-2.4*k,8.6*k);c.fillStyle=P.p;c.fillText(text,cx,cy);break;
    case 'left':
      c.textAlign='left';c.fillStyle=P.a;c.fillRect(22*k,cy-6.4*k,1.8*k,9.6*k);c.fillStyle=P.p;fitFont(c,text,D.f.h,5.2,k,1,0,150*k,3.4);c.fillText(text,27*k,cy);break;
    case 'caps':
      c.fillStyle=P.p;ft(c,D.f.h,3.9,k,1);var tt=text.toUpperCase();track(c,tt,cx,cy,1.6*k,'center');var tw2=0,i;for(i=0;i<tt.length;i++)tw2+=c.measureText(tt.charAt(i)).width+1.6*k;
      c.fillStyle=P.a;c.fillRect(cx-tw2/2-34*k,cy-1.6*k,28*k,.6*k);c.fillRect(cx+tw2/2+6*k,cy-1.6*k,28*k,.6*k);break;
    case 'underline':
      c.fillStyle=P.p;sz=fitFont(c,text,D.f.h,5.2,k,1,0,150*k,3.4);c.fillText(text,cx,cy);tw=c.measureText(text).width;c.fillStyle=P.a;c.fillRect(cx-tw/2,cy+2.4*k,tw,1.3*k);break;
    default:
      c.fillStyle=P.p;sz=fitFont(c,text,D.f.h,4.8,k,1,0,150*k,3.4);c.fillText(text,cx,cy);c.fillStyle=P.a;c.fillRect(cx-35*k,cy+2*k,70*k,.7*k);
    }
  }

  var APPTS=[
   {n:'Official Letterhead',lp:1,hd:'plain',pal:{p:'#0d2942',a:'#f5a400',t:'#10263d',m:'#5d7087'},f:{h:FF.serif,b:FF.sans},tx:{title:'APPOINTMENT LETTER',close:'With regards,',subj:'Subject: Appointment as ',body:function(s,o){return 'Dear '+(s.name||'Member')+',\n\nWe are pleased to inform you that '+o.name+' has appointed you as '+(s.designation||'')+(s.workingArea?' for '+s.workingArea:'')+', with effect from '+fmtDate(s.appointmentDate)+'.\n\nYou are requested to carry out your responsibilities with honesty, discipline and dedication, and to uphold the values and objectives of the Foundation at all times. This appointment is subject to the rules and policies of the Foundation.\n\nWe wish you a successful tenure and look forward to your valuable contribution.'}}},
   {n:'Gold Ribbon',lp:1,hd:'ribbon',pal:{p:'#7a1630',a:'#d4a537',t:'#2e1018',m:'#7a5560'},f:{h:FF.pal,b:FF.pal},tx:{title:'LETTER OF APPOINTMENT',close:'Yours sincerely,',subj:'Re: Appointment to the post of ',body:function(s,o){return 'Dear '+(s.name||'Member')+',\n\nIt gives us great pleasure to appoint you to the post of '+(s.designation||'')+(s.workingArea?' ('+s.workingArea+')':'')+' at '+o.name+', effective '+fmtDate(s.appointmentDate)+'.\n\nIn this role you are expected to serve the community sincerely, maintain the dignity of the organisation and work in coordination with the leadership team. The terms of this appointment are governed by the Foundation’s constitution.\n\nCongratulations, and welcome to the team.'}}},
   {n:'Boxed Notice',lp:1,hd:'box',pal:{p:'#14532d',a:'#b8860b',t:'#173b24',m:'#5a7a64'},f:{h:FF.gara,b:FF.gara},tx:{title:'Notice of Appointment',close:'Warm regards,',subj:'Designation: ',body:function(s,o){return 'To '+(s.name||'Member')+',\n\nThe Executive Committee of '+o.name+' is pleased to confirm your appointment as '+(s.designation||'')+(s.workingArea?', working area: '+s.workingArea:'')+', from '+fmtDate(s.appointmentDate)+'.\n\nPlease discharge your duties with integrity and transparency, and keep the Foundation informed of your activities. Kindly treat this letter as your formal authority within the Foundation.\n\nWith best wishes for your service.'}}},
   {n:'Emerald Corporate',hdr:'band',hd:'left',pal:{p:'#0f5c45',a:'#c9a24b',t:'#143026',m:'#5a7a6c'},f:{h:FF.treb,b:FF.treb},tx:{title:'Appointment Order',close:'Sincerely,',subj:'Position: ',body:function(s,o){return 'Dear '+(s.name||'Member')+',\n\nWe are happy to appoint you as '+(s.designation||'')+(s.workingArea?' in '+s.workingArea:'')+' with '+o.name+', effective from '+fmtDate(s.appointmentDate)+'.\n\nYour role includes representing the Foundation with honesty, supporting its programmes and contributing to community welfare. Please follow the Foundation’s code of conduct and reporting procedure.\n\nWe look forward to a rewarding association.'}}},
   {n:'Saffron Banner',hdr:'wave',hd:'underline',pal:{p:'#b8420f',a:'#f59e0b',t:'#3a1a08',m:'#8a5a2b'},f:{h:FF.treb,b:FF.treb},tx:{title:'Appointment Confirmation',close:'With gratitude,',subj:'Role: ',body:function(s,o){return 'Dear '+(s.name||'Member')+',\n\nWith gratitude for your commitment, '+o.name+' confirms your appointment as '+(s.designation||'')+(s.workingArea?' for '+s.workingArea:'')+' from '+fmtDate(s.appointmentDate)+'.\n\nAs a face of the Foundation, please serve with kindness, discipline and dedication. May your work bring light to many lives.\n\nWelcome aboard!'}}},
   {n:'Midnight Executive',hdr:'split',hd:'caps',pal:{p:'#14172a',a:'#c9a24b',t:'#1d2033',m:'#6b6f88'},f:{h:FF.serif,b:FF.serif},tx:{title:'Appointment Letter',close:'Respectfully,',subj:'Subject: Appointment — ',body:function(s,o){return 'Respected '+(s.name||'Member')+',\n\nBy order of the governing body, you are hereby appointed as '+(s.designation||'')+(s.workingArea?' of '+s.workingArea:'')+' of '+o.name+', with effect from '+fmtDate(s.appointmentDate)+'.\n\nYou shall act in the best interest of the Foundation, maintain confidentiality of its records and promote its mission with dignity.\n\nThis letter is issued for official purposes.'}}},
   {n:'Ocean Clean',hdr:'side',hd:'left',pal:{p:'#0a5d7a',a:'#1fa3b8',t:'#0b2f3b',m:'#4d7b88'},f:{h:FF.verd,b:FF.verd},tx:{title:'Appointment Notification',close:'Best regards,',subj:'Assigned role: ',body:function(s,o){return 'Hello '+(s.name||'Member')+',\n\nWe are delighted to let you know that you have been appointed as '+(s.designation||'')+(s.workingArea?' for '+s.workingArea:'')+' at '+o.name+', starting '+fmtDate(s.appointmentDate)+'.\n\nPlease support our programmes, collaborate with fellow members and uphold the Foundation’s values in everything you do.\n\nWe’re glad to have you with us.'}}},
   {n:'Violet Elegance',hdr:'center',hd:'plain',pal:{p:'#43277a',a:'#d9b45a',t:'#26143f',m:'#7a6a9a'},f:{h:FF.pal,b:FF.pal},tx:{title:'Letter of Appointment',close:'Yours faithfully,',subj:'Appointed as ',body:function(s,o){return 'Dear '+(s.name||'Member')+',\n\nIt is our privilege to appoint you as '+(s.designation||'')+(s.workingArea?' ('+s.workingArea+')':'')+' of '+o.name+' effective '+fmtDate(s.appointmentDate)+'.\n\nWe trust that your talents and compassion will strengthen our work. Kindly carry out your duties with grace, honesty and commitment to the Foundation’s aims.\n\nWith heartfelt best wishes.'}}},
   {n:'Classic Memo',hdr:'memo',hd:'underline',pal:{p:'#1a1a1a',a:'#8c5a2b',t:'#222',m:'#666'},f:{h:FF.times,b:FF.times},tx:{title:'OFFICE ORDER',close:'Yours truly,',subj:'Sub: Appointment of '+'',body:function(s,o){return 'Sir/Madam '+(s.name||'')+',\n\nThis is to notify that '+(s.name||'the member')+' has been appointed as '+(s.designation||'')+(s.workingArea?' for '+s.workingArea:'')+' in '+o.name+' with effect from '+fmtDate(s.appointmentDate)+'.\n\nThe appointee shall abide by the rules, regulations and directions of the Foundation and shall perform all duties assigned from time to time.\n\nThis order is issued with the approval of the competent authority.'}}},
   {n:'Graphite Minimal',hdr:'min',hd:'caps',pal:{p:'#2b2f36',a:'#e07a1f',t:'#2b2f36',m:'#8a929c'},f:{h:FF.gothic,b:FF.gothic},tx:{title:'Appointment',close:'Regards,',subj:'Role: ',body:function(s,o){return (s.name||'Member')+',\n\nyou are appointed as '+(s.designation||'')+(s.workingArea?' — '+s.workingArea:'')+' at '+o.name+' from '+fmtDate(s.appointmentDate)+'.\n\nPlease serve with honesty, discipline and dedication, and follow the Foundation’s policies.\n\nThank you for stepping forward.'}}}
  ];
  function appointment(c,k,R){
    var s=R.snap,D=R.D,P=D.pal,tx=D.tx;
    c.fillStyle='#fff';c.fillRect(0,0,210*k,297*k);
    if(D.lp){if(R.A.letterpad)c.drawImage(R.A.letterpad,0,0,210*k,297*k)}else{ownHeader(c,k,R,D);ownFooter(c,k,R,D)}
    var L=D.hdr==='side'?24:22,RT=188,y0=82;
    c.fillStyle=P.t;ft(c,D.f.b,3.7,k);c.textAlign='left';c.fillText('Ref. No.: '+(R.doc?R.doc.docNo:'(after issue)'),L*k,y0*k);
    c.textAlign='right';c.fillText('Date: '+fmtDate(s.appointmentDate),RT*k,y0*k);c.textAlign='left';
    ft(c,D.f.b,4.1,k,1);c.fillText('To,',L*k,(y0+10)*k);c.fillText(s.name||'',L*k,(y0+16)*k);
    ft(c,D.f.b,3.7,k);c.fillText('Membership ID: '+(s.regNo||'')+(s.mobile?'   |   Mobile: '+s.mobile:''),L*k,(y0+22)*k);
    docTitle(c,k,D,tx.title,(y0+38)*k,210);
    c.fillStyle=P.t;c.textAlign='left';ft(c,D.f.b,3.9,k,1);c.fillText(tx.subj+(s.designation||''),L*k,(y0+50)*k);
    ft(c,D.f.b,3.8,k);var y=para(c,tx.body(s,R.org),L*k,(y0+59)*k,(RT-L)*k,6.1*k);
    c.textAlign='left';ft(c,D.f.b,3.6,k,1);c.fillStyle=P.t;c.fillText(tx.close,L*k,Math.max(y+6*k,186*k));
    sigBlockD(c,R,k,RT*k,Math.max(y+8*k,184*k),D);
    qrBlock(c,R,L*k,198*k,24*k,k);c.fillStyle=P.t;c.textAlign='left';ft(c,D.f.b,2.7,k);c.fillText('Scan to verify this letter',L*k,226*k);
    watermark(c,k,210,297,R);
  }
  function sigBlockD(c,R,k,xRight,y,D){
    var A=R.A,P=D.pal;
    if(A.seal)c.drawImage(A.seal,xRight-60*k-2*k,y-4*k,22*k,22*k*A.seal.height/A.seal.width);
    if(A.sign){var sw=34*k;c.drawImage(A.sign,xRight-sw,y+4*k,sw,sw*A.sign.height/A.sign.width)}
    c.fillStyle=P.t;c.textAlign='right';ft(c,D.f.b,3.6,k,1);c.fillText('Authorised Signatory',xRight,y+30*k);ft(c,D.f.b,3.2,k);c.fillText(R.org.name,xRight,y+35*k);
  }

  var RECS=[
   {n:'Official Letterhead',lp:1,hd:'plain',tbl:'stripe',stamp:'rect',pal:{p:'#0d2942',a:'#f5a400',t:'#10263d',m:'#5d7087',z:'#14966d'},f:{h:FF.serif,b:FF.sans},tx:{title:'MEMBERSHIP RECEIPT',rcv:'Received from',thanks:'Thank you for supporting '},},
   {n:'Gold Ribbon',lp:1,hd:'ribbon',tbl:'lines',stamp:'round',pal:{p:'#7a1630',a:'#d4a537',t:'#2e1018',m:'#7a5560',z:'#7a1630'},f:{h:FF.pal,b:FF.pal},tx:{title:'OFFICIAL RECEIPT',rcv:'Received with thanks from',thanks:'With gratitude from '}},
   {n:'Boxed Ledger',lp:1,hd:'box',tbl:'grid',stamp:'tick',pal:{p:'#14532d',a:'#b8860b',t:'#173b24',m:'#5a7a64',z:'#14802f'},f:{h:FF.gara,b:FF.gara},tx:{title:'Payment Receipt',rcv:'Received from',thanks:'Your contribution strengthens '}},
   {n:'Emerald Corporate',hdr:'band',hd:'left',tbl:'card',stamp:'round',pal:{p:'#0f5c45',a:'#c9a24b',t:'#143026',m:'#5a7a6c',z:'#0f8a62'},f:{h:FF.treb,b:FF.treb},tx:{title:'Membership Fee Receipt',rcv:'Paid by',thanks:'Thank you for being part of '}},
   {n:'Saffron Banner',hdr:'wave',hd:'underline',tbl:'stripe',stamp:'ribbon',pal:{p:'#b8420f',a:'#f59e0b',t:'#3a1a08',m:'#8a5a2b',z:'#c2410c'},f:{h:FF.treb,b:FF.treb},tx:{title:'Donation / Fee Receipt',rcv:'Received from',thanks:'Heartfelt thanks from '}},
   {n:'Midnight Executive',hdr:'split',hd:'caps',tbl:'lines',stamp:'rect',pal:{p:'#14172a',a:'#c9a24b',t:'#1d2033',m:'#6b6f88',z:'#14172a'},f:{h:FF.serif,b:FF.serif},tx:{title:'Receipt of Payment',rcv:'Received from',thanks:'We acknowledge your support of '}},
   {n:'Ocean Ticket',hdr:'side',hd:'left',tbl:'ticket',stamp:'tick',pal:{p:'#0a5d7a',a:'#1fa3b8',t:'#0b2f3b',m:'#4d7b88',z:'#0a8f7a'},f:{h:FF.verd,b:FF.verd},tx:{title:'Payment Ticket',rcv:'Payer',thanks:'Thanks for supporting '}},
   {n:'Violet Elegance',hdr:'center',hd:'plain',tbl:'card',stamp:'round',pal:{p:'#43277a',a:'#d9b45a',t:'#26143f',m:'#7a6a9a',z:'#5b2fa8'},f:{h:FF.pal,b:FF.pal},tx:{title:'Receipt',rcv:'Received gratefully from',thanks:'With sincere thanks, '}},
   {n:'Classic Voucher',hdr:'memo',hd:'underline',tbl:'grid',stamp:'rect',pal:{p:'#1a1a1a',a:'#8c5a2b',t:'#222',m:'#666',z:'#8c1f1f'},f:{h:FF.times,b:FF.times},tx:{title:'CASH / ONLINE VOUCHER',rcv:'Received from Shri/Smt.',thanks:'Received for the account of '}},
   {n:'Graphite Minimal',hdr:'min',hd:'caps',tbl:'lines',stamp:'tick',pal:{p:'#2b2f36',a:'#e07a1f',t:'#2b2f36',m:'#8a929c',z:'#2b2f36'},f:{h:FF.gothic,b:FF.gothic},tx:{title:'Receipt',rcv:'From',thanks:'Thank you — '}}
  ];
  function receipt(c,k,R){
    var s=R.snap,D=R.D,P=D.pal,tx=D.tx,L=D.hdr==='side'?24:22,RT=188,y0=90,i;
    c.fillStyle='#fff';c.fillRect(0,0,210*k,297*k);
    if(D.lp){if(R.A.letterpad)c.drawImage(R.A.letterpad,0,0,210*k,297*k)}else{ownHeader(c,k,R,D);ownFooter(c,k,R,D)}
    docTitle(c,k,D,tx.title,(y0+2)*k,210);
    c.fillStyle=P.t;ft(c,D.f.b,3.7,k);c.textAlign='left';c.fillText('Receipt No.: '+(R.doc?R.doc.docNo:'(after issue)'),L*k,(y0+14)*k);c.textAlign='right';c.fillText('Date: '+fmtDate(s.paidOn),RT*k,(y0+14)*k);
    var rows=[[tx.rcv,s.name],['Membership ID',s.regNo],['Membership',s.plan],['Payment mode',s.paymentMode],['Reference / Txn',s.reference],['Payment date',fmtDate(s.paidOn)],['Amount',money(s.amount)],['In words','Rupees '+words(s.amount)+' Only']];
    var y=(y0+25)*k,rh=8*k,tw=(RT-L)*k,x0=L*k,tb=D.tbl;
    if(tb==='ticket'){c.strokeStyle=P.p;c.lineWidth=.5*k;c.setLineDash([2*k,1.4*k]);c.strokeRect(x0-3*k,y-9*k,tw+6*k,rows.length*rh+12*k);c.setLineDash([]);c.fillStyle='#fff';[[x0-3*k,y+14*k],[x0+tw+3*k,y+14*k]].forEach(function(q){c.beginPath();c.arc(q[0],q[1],2.6*k,0,7);c.fill();c.strokeStyle=P.p;c.stroke()})}
    rows.forEach(function(r,i){
      var amt=i===6,ry=y+i*rh;
      if(tb==='stripe'){c.fillStyle=amt?P.a:(i%2?'rgba(0,0,0,.025)':'rgba(0,0,0,.06)');if(amt)c.globalAlpha=.28;c.fillRect(x0,ry-5.2*k,tw,rh);c.globalAlpha=1}
      else if(tb==='lines'){c.strokeStyle=P.a;c.lineWidth=.25*k;c.setLineDash([1*k,1*k]);c.beginPath();c.moveTo(x0,ry+2.4*k);c.lineTo(x0+tw,ry+2.4*k);c.stroke();c.setLineDash([]);if(amt){c.fillStyle=P.a;c.globalAlpha=.18;c.fillRect(x0,ry-5.2*k,tw,rh);c.globalAlpha=1}}
      else if(tb==='grid'){c.strokeStyle=P.p;c.lineWidth=.3*k;c.strokeRect(x0,ry-5.2*k,tw,rh);c.beginPath();c.moveTo(x0+42*k,ry-5.2*k);c.lineTo(x0+42*k,ry+2.8*k);c.stroke();if(amt){c.fillStyle=P.a;c.globalAlpha=.22;c.fillRect(x0,ry-5.2*k,tw,rh);c.globalAlpha=1}}
      else if(tb==='card'){c.fillStyle=amt?P.a:'rgba(0,0,0,.04)';if(amt)c.globalAlpha=.3;rr(c,x0,ry-5*k,tw,rh-1*k,1.6*k);c.fill();c.globalAlpha=1;c.fillStyle=amt?P.p:P.a;c.fillRect(x0,ry-5*k,1.6*k,rh-1*k)}
      else if(tb==='ticket'){if(i>0){c.strokeStyle='rgba(0,0,0,.12)';c.lineWidth=.2*k;c.beginPath();c.moveTo(x0,ry-4.8*k);c.lineTo(x0+tw,ry-4.8*k);c.stroke()}if(amt){c.fillStyle=P.a;c.globalAlpha=.18;c.fillRect(x0,ry-4.8*k,tw,rh);c.globalAlpha=1}}
      c.fillStyle=P.m;ft(c,D.f.b,3.2,k,1);c.textAlign='left';c.fillText(r[0],x0+3*k,ry);
      c.fillStyle=P.t;ft(c,D.f.b,amt?4.6:3.7,k,amt);var tt=String(r[1]||'-');fitFont(c,tt,D.f.b,amt?4.6:3.7,k,amt,0,(tw-48*k),2.6);c.fillText(tt,x0+(tb==='grid'?45:46)*k,ry)});
    var ey=y+rows.length*rh;
    /* PAID stamp */
    var sx=150*k,sy=ey+16*k;c.save();c.translate(sx,sy);c.rotate(-.18);c.strokeStyle=P.z;c.fillStyle=P.z;c.lineWidth=.9*k;
    if(D.stamp==='round'){c.beginPath();c.arc(0,0,15*k,0,7);c.stroke();c.lineWidth=.35*k;c.beginPath();c.arc(0,0,12.8*k,0,7);c.stroke();c.textAlign='center';ft(c,FF.sans,7,k,1);c.fillText('PAID',0,2.4*k);ft(c,FF.sans,2.2,k,1);c.fillText('★ VERIFIED ★',0,7.6*k);c.fillText(fmtDate(s.paidOn),0,-6.4*k)}
    else if(D.stamp==='tick'){c.beginPath();c.arc(0,0,13*k,0,7);c.stroke();c.lineWidth=1.8*k;c.beginPath();c.moveTo(-6*k,0);c.lineTo(-1.8*k,4.8*k);c.lineTo(6.5*k,-5*k);c.stroke();c.textAlign='left';ft(c,FF.sans,3,k,1);c.fillText('PAYMENT',17*k,-1*k);c.fillText('RECEIVED',17*k,3*k)}
    else if(D.stamp==='ribbon'){c.fillStyle=P.z;c.beginPath();c.moveTo(-22*k,-5*k);c.lineTo(22*k,-5*k);c.lineTo(17*k,2*k);c.lineTo(22*k,9*k);c.lineTo(-22*k,9*k);c.lineTo(-17*k,2*k);c.closePath();c.fill();c.fillStyle='#fff';c.textAlign='center';ft(c,FF.sans,6.4,k,1);c.fillText('PAID',0,5.4*k)}
    else{ft(c,FF.sans,8,k,1);var pw=c.measureText('PAID').width+12*k;rr(c,-pw/2,-8*k,pw,16*k,2*k);c.stroke();c.textAlign='center';c.fillText('PAID',0,3*k)}
    c.restore();
    c.fillStyle=P.t;ft(c,D.f.b,3.2,k,0,1);c.textAlign='left';c.fillText(tx.thanks+R.org.name+'. Membership fees are non-refundable.',L*k,(ey/k+34)*k);
    sigBlockD(c,R,k,RT*k,ey+36*k-0*k,D);
    qrBlock(c,R,L*k,ey+40*k,24*k,k);ft(c,D.f.b,2.7,k);c.textAlign='left';c.fillStyle=P.t;c.fillText('Scan to verify this receipt',L*k,ey+68*k);
    watermark(c,k,210,297,R);
  }

  var DESIGNS={certificate:CERTS,appointment:APPTS,receipt:RECS};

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
    var body={type:S.type,memberId:m.id,theme:(DESIGNS[S.type]?designFor(S.type).n+' \u00b7 F'+S.design[S.type]:theme().name),fields:S.fields,reissue:!!reissue};
    if(S.type==='receipt'&&!m.payment.paid)body.payment={amount:Number(S.pay.amount),mode:S.pay.mode,reference:S.pay.reference,note:S.pay.note,paidOn:S.pay.paidOn};
    return ctx.api('/api/sac/documents',{method:'POST',body:JSON.stringify(body)}).then(function(r){
      S.issued=r.document;return qrCanvas(r.document.verifyUrl).then(function(q){S.qrImg=q;
        setMsg('ok',r.existing?'This document was already issued — showing the existing one ('+r.document.docNo+').':'Issued: '+r.document.docNo)});
    }).catch(function(e){setMsg('err',e.message)}).then(function(){S.busy=false;draw();paintPreview()});
  }
  function openDoc(d){
    S.busy=true;setMsg('info','Opening document…');S.tab='studio';draw();
    return ctx.api('/api/sac/members/'+d.memberId).then(function(r){
      S.sel=r.member;S.selPhoto=r.photo||'';S.detail=r;S.type=d.type;S.issued=d;var fm=/\bF(\d+)\s*$/.exec(d.theme||'');if(fm&&DESIGNS[d.type]&&+fm[1]>=1&&+fm[1]<=10)S.design[d.type]=+fm[1];S.fields={};S.pay={};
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
    if(DESIGNS[S.type]){var cur=designFor(S.type);
      h+='<div class="sac-card"><b>Design format</b> <span class="sac-badge ok">'+S.design[S.type]+'. '+esc(cur.n)+'</span><div class="sac-sub" style="margin:4px 0 10px">Choose any of the 10 formats \u2014 each has its own layout, fonts, colours and wording.</div><div class="sac-dsg">'+
        DESIGNS[S.type].map(function(x,i){return '<button class="sac-ds" data-act="design" data-i="'+(i+1)+'" aria-pressed="'+(S.design[S.type]===i+1)+'"><canvas data-dsg="'+i+'"></canvas><b>'+(i+1)+'. '+esc(x.n)+'</b></button>'}).join('')+'</div></div>'}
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
    if(S.tab==='studio'){paintPreview();paintDesigns()}
  }
  function paintDesigns(){
    var type=S.type,list=DESIGNS[type];if(!list)return;var cvs=root.querySelectorAll('canvas[data-dsg]');if(!cvs.length)return;
    var pg=pagesFor(type)[0],sample={name:'Rahul Sharma',regNo:'NSF-M-0001',plan:'Life Member',mobile:'98XXXXXX10',designation:'District Coordinator',workingArea:'Jaipur',validity:'Lifetime',appointmentDate:todayISO(),amount:1100,paymentMode:'UPI',reference:'UPI2026XXXX',paidOn:todayISO()};
    [].forEach.call(cvs,function(cv){var i=+cv.getAttribute('data-dsg'),k=pg.w>150?1.25:.85;cv.width=Math.round(pg.w*k);cv.height=Math.round(pg.h*k);
      var c=cv.getContext('2d');c.textBaseline='alphabetic';try{pg.draw(c,k,{t:theme(),D:list[i],org:S.org,snap:sample,doc:{docNo:'NSF/'+type.slice(0,3).toUpperCase()+'/2026/0001',issuedAt:todayISO()},draft:false,A:S.A||{},photo:null,qr:null})}catch(e){}});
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
    else if(a==='design'){S.design[S.type]=Number(b.getAttribute('data-i'));saveDesign();draw()}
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
    btn.setAttribute('data-armed','1');btn.textContent='Tap again: '+text.split('?')[0]+'?';setTimeout(function(){if(btn.isConnected){btn.removeAttribute('data-armed');(S.free&&S.free.draw?S.free.draw():draw())}},4000);return false;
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

  /* ===================== FREE DOCUMENTS: official NGO letters (10 types x 10 designs) + internship certificates (10 designs) ===================== */
  function fv(f,k,d){var v=f[k];return (v!==undefined&&v!==null&&String(v).trim()!=='')?String(v).trim():(d===undefined?'':d)}
  function fd8(v){return v?fmtDate(v):''}
  var LT=[
   {k:'experience',n:'Experience Letter',title:'EXPERIENCE LETTER',F:[['person','Person name *'],['role','Role / position *'],['from','From','date'],['to','To','date'],['work','Work done','textarea']],
    subj:function(f){return 'Experience certificate — '+fv(f,'person','Name')},
    body:function(f,o){return 'To whom it may concern,\n\nThis is to certify that '+fv(f,'person','the person')+' has worked with '+o+' as '+fv(f,'role','Volunteer')+(f.from?' from '+fd8(f.from):'')+(f.to?' to '+fd8(f.to):' till date')+'.'+(f.work?' During this period they were engaged in '+fv(f,'work')+'.':'')+'\n\nTheir conduct, sincerity and dedication towards our mission were found to be commendable. We wish them every success in future endeavours.'}},
   {k:'noc',n:'No Objection Certificate (NOC)',title:'NO OBJECTION CERTIFICATE',F:[['person','Person name *'],['role','Role / membership'],['purpose','Purpose (what the Foundation has no objection to) *','textarea']],
    subj:function(f){return 'No Objection Certificate — '+fv(f,'person','Name')},
    body:function(f,o){return 'To whom it may concern,\n\nThis is to certify that '+fv(f,'person','the person')+(f.role?' ('+fv(f,'role')+')':'')+' is associated with '+o+'. The Foundation has no objection to '+fv(f,'purpose','the stated purpose')+'.\n\nThis certificate is issued on the request of the concerned person for the above purpose only and carries no financial or legal liability for the Foundation.'}},
   {k:'recommend',n:'Recommendation Letter',title:'LETTER OF RECOMMENDATION',F:[['person','Person name *'],['role','Role / position'],['from','Associated since','date'],['strengths','Strengths / achievements','textarea']],
    subj:function(f){return 'Letter of recommendation — '+fv(f,'person','Name')},
    body:function(f,o){return 'To whom it may concern,\n\nIt is my pleasure to recommend '+fv(f,'person','the person')+', who has been associated with '+o+(f.role?' as '+fv(f,'role'):'')+(f.from?' since '+fd8(f.from):'')+'.\n\n'+(f.strengths?'They have demonstrated '+fv(f,'strengths')+'. ':'')+'They are hardworking, reliable and committed to community service. I am confident they will contribute positively to any institution that engages them.\n\nI wholeheartedly recommend them.'}},
   {k:'invite',n:'Event Invitation Letter',title:'INVITATION',F:[['eventName','Event name *'],['eventDate','Event date','date'],['eventTime','Time (e.g. 10:00 AM)'],['venue','Venue *'],['note','Special note (optional)','textarea']],
    subj:function(f){return 'Invitation to '+fv(f,'eventName','our event')},
    body:function(f,o){return 'Dear '+fv(f,'toName','Sir/Madam')+',\n\nOn behalf of '+o+', we cordially invite you to '+fv(f,'eventName','our event')+(f.eventDate?' on '+fd8(f.eventDate):'')+(f.eventTime?' at '+fv(f,'eventTime'):'')+(f.venue?' at '+fv(f,'venue'):'')+'.\n\n'+(f.note?fv(f,'note')+' ':'')+'Your gracious presence will encourage our volunteers and add great value to the occasion.\n\nWe look forward to welcoming you.'}},
   {k:'thanks',n:'Thank-You / Appreciation Letter',title:'LETTER OF APPRECIATION',F:[['reason','What are you thanking for? *','textarea'],['eventName','Event / project (optional)']],
    subj:function(f){return 'Thank you for your support'+(f.eventName?' — '+fv(f,'eventName'):'')},
    body:function(f,o){return 'Dear '+fv(f,'toName','Sir/Madam')+',\n\nOn behalf of '+o+', we express our heartfelt gratitude for '+fv(f,'reason','your generous support')+(f.eventName?' during '+fv(f,'eventName'):'')+'.\n\nYour contribution has helped us serve the community better and inspires our volunteers to do more. We sincerely appreciate your kindness and hope to continue our association in the future.'}},
   {k:'appeal',n:'Donation Appeal Letter',title:'APPEAL FOR SUPPORT',F:[['purpose','Purpose of the appeal *','textarea'],['target','Target amount (optional)'],['howto','How to donate (UPI / bank details)','textarea']],
    subj:function(f){return 'Appeal for support — '+fv(f,'purpose','community welfare').slice(0,70)},
    body:function(f,o){return 'Dear '+fv(f,'toName','Sir/Madam')+',\n\n'+o+' is a registered non-profit organisation working for community welfare. We are raising support for '+fv(f,'purpose','our community programmes')+(f.target?', with a target of '+fv(f,'target'):'')+'.\n\nEvery contribution, big or small, makes a real difference.'+(f.howto?' '+fv(f,'howto'):'')+'\n\nWe humbly request your kind support and thank you in advance.'}},
   {k:'permission',n:'Permission Request Letter',title:'REQUEST FOR PERMISSION',F:[['request','Permission required for *','textarea'],['place','Place / location'],['dateFrom','From date','date'],['dateTo','To date','date']],
    subj:function(f){return 'Request for permission — '+fv(f,'request','programme').slice(0,70)},
    body:function(f,o){return 'Respected '+fv(f,'toName','Sir/Madam')+',\n\nWe, the members of '+o+', respectfully request permission to '+fv(f,'request','conduct our programme')+(f.place?' at '+fv(f,'place'):'')+(f.dateFrom?' on '+fd8(f.dateFrom)+(f.dateTo&&f.dateTo!==f.dateFrom?' to '+fd8(f.dateTo):''):'')+'.\n\nThe programme will be conducted peacefully and in accordance with all applicable rules. We shall be grateful for your kind permission and cooperation.'}},
   {k:'sponsor',n:'Sponsorship Request Letter',title:'SPONSORSHIP REQUEST',F:[['eventName','Event / project name *'],['support','Support needed (amount / items) *','textarea'],['benefits','Benefits offered to sponsor','textarea']],
    subj:function(f){return 'Request for sponsorship — '+fv(f,'eventName','our programme')},
    body:function(f,o){return 'Dear '+fv(f,'toName','Sir/Madam')+',\n\n'+o+' is organising '+fv(f,'eventName','a community programme')+' for the welfare of the community. We humbly request your support in the form of '+fv(f,'support','sponsorship')+'.\n\n'+(f.benefits?'In return, '+fv(f,'benefits')+'. ':'')+'Your association will help us reach more beneficiaries and make the programme a success.\n\nThank you for considering our request.'}},
   {k:'notice',n:'Meeting Notice Letter',title:'NOTICE OF MEETING',F:[['meetingDate','Meeting date','date'],['meetingTime','Time'],['venue','Venue *'],['agenda','Agenda (one point per line)','textarea']],
    subj:function(f){return 'Notice of meeting'+(f.meetingDate?' on '+fd8(f.meetingDate):'')},
    body:function(f,o){return 'Dear '+fv(f,'toName','Members')+',\n\nNotice is hereby given that a meeting of '+o+' will be held'+(f.meetingDate?' on '+fd8(f.meetingDate):'')+(f.meetingTime?' at '+fv(f,'meetingTime'):'')+(f.venue?' at '+fv(f,'venue'):'')+'.\n\n'+(f.agenda?'Agenda:\n'+fv(f,'agenda').split('\n').filter(Boolean).map(function(x,i){return (i+1)+'. '+x.replace(/^\s*\d+[.)]\s*/,'')}).join('\n')+'\n\n':'')+'All members are requested to attend on time.'}},
   {k:'welcome',n:'Volunteer Joining / Welcome Letter',title:'WELCOME LETTER',F:[['person','Person name *'],['role','Role / position *'],['joinDate','Joining date','date'],['reportTo','Reporting to (optional)']],
    subj:function(f){return 'Welcome to the Foundation — '+fv(f,'role','Volunteer')},
    body:function(f,o){return 'Dear '+fv(f,'person','Volunteer')+',\n\nWelcome to '+o+'! We are glad to have you join us as '+fv(f,'role','Volunteer')+(f.joinDate?' with effect from '+fd8(f.joinDate):'')+'.\n\n'+(f.reportTo?'You will report to '+fv(f,'reportTo')+'. ':'')+'We expect you to serve with honesty, discipline and compassion, and to uphold the values of the Foundation at all times.\n\nWe look forward to a meaningful association.'}}
  ];
  var LCOMMON=[['toName','Addressed to (name)'],['toOrg','Designation / organisation'],['toAddr','Address'],['date','Letter date','date'],['signName','Signatory name (optional)'],['signDesig','Signatory designation (optional)']];
  var LETD=APPTS.map(function(d){return {n:d.n,lp:d.lp,hdr:d.hdr,hd:d.hd,pal:d.pal,f:d.f}});
  var GRADES=['','Outstanding','Excellent','Very Good','Good','Satisfactory'];
  function ib(s,o,tail){return (s.college?'a student of '+s.college+(s.course?' ('+s.course+')':'')+', ':'')+'has successfully completed an internship in '+(s.domain||'')+' at '+o.name+((s.from||s.to)?' from '+fd8(s.from)+' to '+fd8(s.to):'')+(s.project?', working on the project “'+s.project+'”':'')+'. '+(s.grade?'Performance: '+s.grade+'. ':'')+tail}
  var ITX=[
   {title:'Certificate of Internship',pre:'This is to certify that',tail:'We wish them a bright future.'},
   {title:'INTERNSHIP EXCELLENCE',pre:'The Board proudly recognises',sub:'इंटर्नशिप प्रमाण पत्र',tail:'Their initiative deserves recognition.'},
   {title:'Internship Certificate',pre:'Presented with pride to',tail:'We wish them continued success.'},
   {title:'CERTIFICATE OF INTERNSHIP',pre:'This distinguished certificate is awarded to',tail:'Their conduct was exemplary.'},
   {title:'Certificate of Completion',pre:'This is to affirm that',tail:'They contributed meaningfully to our work.'},
   {title:'INTERNSHIP COMPLETION',pre:'Proudly presented to',tail:'We are proud of their effort.'},
   {title:'Certificate of Internship',pre:'with great honour, we certify that',tail:'May this open doors to a bright career.'},
   {title:'Internship Completion Certificate',pre:'This certificate is gladly given to',tail:'We wish them all the best.'},
   {title:'Certificate of Internship Training',pre:'It is hereby certified that',tail:'Attendance and performance were satisfactory.'},
   {title:'INTERNSHIP · CERTIFICATE',pre:'Awarded to',tail:'We value their contribution.'}
  ];
  var INTC=CERTS.map(function(d,i){var x=ITX[i];return Object.assign({},d,{bfs:4.2,blh:6,tx:{title:x.title,pre:x.pre,sub:x.sub,subf:x.sub?FF.deva:undefined,body:function(s,o){return ib(s,o,x.tail)}}})});
  var FREE_LISTS={letter:LETD,internship:INTC};
  function loadFDesign(){var d={letter:1,internship:1};try{var j=JSON.parse(localStorage.getItem('nsf_free_designs')||'{}');['letter','internship'].forEach(function(t){var n=Number(j[t]);if(n>=1&&n<=10)d[t]=n})}catch(e){}return d}

  var ovf=false;
  function sigCompact(c,R,k,xr,y,D,s){
    var A=R.A,P=D.pal;
    if(A.seal)c.drawImage(A.seal,xr-58*k,y-2*k,20*k,20*k*A.seal.height/A.seal.width);
    if(A.sign){var sw=30*k;c.drawImage(A.sign,xr-sw,y+2*k,sw,sw*A.sign.height/A.sign.width)}
    c.fillStyle=P.t;c.textAlign='right';ft(c,D.f.b,3.6,k,1);c.fillText(s.signName||'Authorised Signatory',xr,y+23*k);ft(c,D.f.b,3.2,k);c.fillText(s.signDesig||R.org.name,xr,y+28*k);
  }
  function letter(c,k,R){
    var s=R.snap,D=R.D,P=D.pal,lp=!!D.lp,L=D.hdr==='side'?24:22,RT=188,y0=lp?85:(D.hdr==='wave'||D.hdr==='center'?76:70),cap=lp?236:272;
    c.fillStyle='#fff';c.fillRect(0,0,210*k,297*k);
    if(lp){if(R.A.letterpad)c.drawImage(R.A.letterpad,0,0,210*k,297*k)}else{ownHeader(c,k,R,D);ownFooter(c,k,R,D)}
    c.fillStyle=P.t;ft(c,D.f.b,3.7,k);c.textAlign='left';c.fillText('Ref. No.: '+(R.doc?R.doc.docNo:'(after issue)'),L*k,y0*k);
    c.textAlign='right';c.fillText('Date: '+fmtDate(s.date||todayISO()),RT*k,y0*k);c.textAlign='left';
    var y=y0+8;
    if(s.toName||s.toOrg||s.toAddr){
      ft(c,D.f.b,4,k,1);c.fillText('To,',L*k,y*k);y+=5.2;
      if(s.toName){c.fillText(s.toName,L*k,y*k);y+=5}
      ft(c,D.f.b,3.7,k);[s.toOrg,s.toAddr].forEach(function(t){if(!t)return;wrap(c,t,(RT-L-30)*k).forEach(function(l){c.fillText(l,L*k,y*k);y+=4.6})});y+=1;
    }
    y+=9;docTitle(c,k,D,s.letterTitle||'LETTER',y*k,210);y+=11;
    if(s.subject){c.fillStyle=P.t;ft(c,D.f.b,3.9,k,1);c.textAlign='left';wrap(c,'Subject: '+s.subject,(RT-L)*k).forEach(function(l){c.fillText(l,L*k,y*k);y+=5.2});y+=2}
    var avail=cap-y-32,fs=4.4,lh=6.8,lines,txt=s.body||'';
    for(;;){ft(c,D.f.b,fs,k);lines=wrap(c,txt,(RT-L)*k);if(lines.length*lh<=avail||fs<=3.0)break;fs-=.1;lh=fs*1.55}
    ovf=lines.length*lh>avail;
    c.fillStyle=P.t;c.textAlign='left';lines.forEach(function(l,i){c.fillText(l,L*k,(y+i*lh)*k)});
    var ys=Math.max(y+lines.length*lh+6,cap-34);
    sigCompact(c,R,k,RT*k,ys*k,D,s);
    qrBlock(c,R,L*k,(ys+1)*k,22*k,k);c.fillStyle=P.t;c.textAlign='left';ft(c,D.f.b,2.6,k);c.fillText('Scan to verify this letter',L*k,(ys+27)*k);
    watermark(c,k,210,297,R);
  }

  function freeInit(){
    var kind=ctx.free,F={kind:kind,tab:'new',design:loadFDesign(),lt:0,f:{},bodyEdited:false,subjEdited:false,issued:null,qr:null,busy:false,msg:null,hist:{page:1,data:null}};
    S.free=F;F.draw=function(){fdraw()};F.R=function(){var d=F.issued;return {t:theme(),D:FREE_LISTS[kind][(F.design[kind]||1)-1],org:S.org,snap:d?d.snapshot:fsnap(),doc:d,draft:!d,A:S.A||{},photo:null,qr:F.qr}};
    var pre=ctx.prefill||{};
    if(kind==='letter'){F.f=Object.assign({date:todayISO()},pre);autoText(true)}
    else{F.f=Object.assign({from:'',to:todayISO(),grade:'Excellent'},pre)}
    if(ctx.design>=1&&ctx.design<=10){F.design[kind]=ctx.design}
    function cur(){return LT[F.lt]}
    function autoText(force){if(kind!=='letter')return;var t=cur();if(force||!F.subjEdited)F.f.subject=t.subj(F.f);if(force||!F.bodyEdited)F.f.body=t.body(F.f,S.org.name)}
    function fsnap(){
      var f=F.f,o={};Object.keys(f).forEach(function(k){o[k]=f[k]});
      if(kind==='letter'){var t=cur();o.letterType=t.k;o.letterTitle=t.title;o.name=f.person||f.toName||''}
      else{o.name=f.name||''}
      return o;
    }
    function fmsg(kind2,text){F.msg=text?{kind:kind2,text:text}:null}
    function fmsgHtml(){return F.msg?'<div class="sac-msg '+F.msg.kind+'" role="status">'+esc(F.msg.text)+'</div>':''}
    function inp(def,dis){
      var key=def[0],type=def[2]||'text',v=F.f[key]==null?'':F.f[key];
      if(type==='textarea')return '<div style="grid-column:1/-1"><label>'+esc(def[1])+'</label><textarea data-ff="'+key+'" rows="3"'+dis+'>'+esc(v)+'</textarea></div>';
      if(type==='grade')return '<div><label>'+esc(def[1])+'</label><select data-ff="'+key+'"'+dis+'>'+GRADES.map(function(g){return '<option'+(g===v?' selected':'')+'>'+esc(g)+'</option>'}).join('')+'</select></div>';
      return '<div><label>'+esc(def[1])+'</label><input data-ff="'+key+'" type="'+type+'" value="'+esc(v)+'"'+dis+'></div>';
    }
    var IFIELDS=[['name','Student name *'],['college','College / institute *'],['course','Course / branch'],['internId','Intern ID (optional)'],['domain','Internship field / domain *'],['from','From date','date'],['to','To date','date'],['project','Project title (optional)'],['grade','Performance','grade']];
    function fview(){
      var dis=F.issued?' disabled':'',ok=F.issued&&F.issued.status==='issued',h='';
      if(kind==='letter'){
        h+='<div class="sac-card"><label>Letter type</label><select data-ff-type="1"'+dis+'>'+LT.map(function(t,i){return '<option value="'+i+'"'+(i===F.lt?' selected':'')+'>'+(i+1)+'. '+esc(t.n)+'</option>'}).join('')+'</select></div>';
        h+='<div class="sac-card"><b>'+esc(cur().n)+' — details</b><div class="sac-form" style="margin-top:8px">'+cur().F.map(function(d){return inp(d,dis)}).join('')+'</div>'+
           '<div class="sac-sub" style="margin:12px 0 6px"><b>Addressee &amp; signatory</b></div><div class="sac-form">'+LCOMMON.map(function(d){return inp(d,dis)}).join('')+'</div></div>';
        h+='<div class="sac-card"><div class="sac-form"><div style="grid-column:1/-1"><label>Subject</label><input data-ff="subject" value="'+esc(F.f.subject||'')+'"'+dis+'></div>'+
           '<div style="grid-column:1/-1"><label>Letter text (you can edit freely)</label><textarea class="sac-ta" data-ff="body" rows="10"'+dis+'>'+esc(F.f.body||'')+'</textarea></div></div>'+
           '<div class="sac-row" style="margin-top:8px"><button class="sac-btn alt" data-fa="resettext"'+(F.issued?' disabled':'')+'>↺ Reset text from details</button><span id="f-ovf" class="sac-badge bad" style="display:none">Text is too long for one page — shorten it</span></div></div>';
      }else{
        h+='<div class="sac-card"><b>Internship certificate — student details</b><div class="sac-form" style="margin-top:8px">'+IFIELDS.map(function(d){return inp(d,dis)}).join('')+'</div></div>';
      }
      h+=fmsgHtml();
      h+='<div class="sac-card"><div class="sac-row">'+
        (F.issued?'':'<button class="sac-btn gold" data-fa="issue"'+(F.busy?' disabled':'')+'>Issue document</button>')+
        '<select data-fa-design="1" style="max-width:260px" aria-label="Design format">'+FREE_LISTS[kind].map(function(d,i){return '<option value="'+(i+1)+'"'+(F.design[kind]===i+1?' selected':'')+'>Design '+(i+1)+' — '+esc(d.n)+'</option>'}).join('')+'</select>'+
        '<button class="sac-btn" data-fa="png"'+(ok?'':' disabled')+'>Download PNG</button>'+
        '<button class="sac-btn" data-fa="pdf"'+(ok?'':' disabled')+'>Download PDF</button>'+
        '<button class="sac-btn alt" data-fa="print"'+(ok?'':' disabled')+'>Print</button>'+
        (F.issued?'<button class="sac-btn alt" data-fa="edit">Edit / New</button>':'')+'</div>'+
        (F.issued?'<div class="sac-sub" style="margin-top:8px">No: <b>'+esc(F.issued.docNo)+'</b> · Verify: <span style="overflow-wrap:anywhere">'+esc(F.issued.verifyUrl)+'</span></div>':'<div class="sac-sub" style="margin-top:8px">Fill the details, pick a design, then <b>Issue document</b> — it gets a number and a verification QR, and downloads / print are enabled.</div>')+'</div>';
      h+='<div class="sac-card"><b>Design format</b> <span class="sac-badge ok">'+F.design[kind]+'. '+esc(FREE_LISTS[kind][F.design[kind]-1].n)+'</span><div class="sac-sub" style="margin:4px 0 10px">10 formats — each has its own layout, fonts and colours. You can change the design even after issuing.</div><div class="sac-dsg">'+
        FREE_LISTS[kind].map(function(x,i){return '<button class="sac-ds" data-fa="design" data-i="'+(i+1)+'" aria-pressed="'+(F.design[kind]===i+1)+'"><canvas data-fdsg="'+i+'"></canvas><b>'+(i+1)+'. '+esc(x.n)+'</b></button>'}).join('')+'</div></div>';
      h+='<div class="sac-prev" id="f-prev"></div>';
      return h;
    }
    function fhist(){
      var d=F.hist.data;if(!d)return '<div class="sac-card">Loading…</div>';
      if(!d.documents.length)return '<div class="sac-card">No documents issued yet.</div>';
      var o='<div class="sac-grid">'+d.documents.map(function(x){var sn=x.snapshot||{};return '<div class="sac-m"><div><b>'+esc(x.docNo)+'</b><br><small>'+esc(x.typeLabel)+' · '+esc(sn.name||sn.letterTitle||'')+'</small></div>'+
        '<div class="sac-chips"><span class="sac-badge '+(x.status==='issued'?'ok':'bad')+'">'+esc(x.status)+'</span><span class="sac-badge">'+esc(fmtDate(x.issuedAt))+'</span></div>'+
        '<div class="sac-row"><button class="sac-btn alt" data-fa="open" data-id="'+x.id+'">Open</button>'+(isAdmin()&&x.status==='issued'?'<button class="sac-btn red" data-fa="revoke" data-id="'+x.id+'">Revoke</button>':'')+'</div></div>'}).join('')+'</div>';
      return o+'<div class="sac-pager"><button class="sac-btn alt" data-fa="hprev"'+(d.page<=1?' disabled':'')+'>← Prev</button><span>Page '+d.page+' / '+d.pages+'</span><button class="sac-btn alt" data-fa="hnext"'+(d.page>=d.pages?' disabled':'')+'>Next →</button></div>';
    }
    function fdraw(){
      var name=kind==='letter'?'Official Letters':'Internship Certificates';
      var focus=document.activeElement&&document.activeElement.getAttribute&&document.activeElement.getAttribute('data-ff');
      var pos=document.activeElement&&document.activeElement.selectionStart;
      root.innerHTML='<div class="sac"><div class="sac-top"><div><h2>'+(kind==='letter'?'✉️ ':'🎓 ')+name+'</h2><div class="sac-sub">'+esc(S.org.name)+' · 10 designs · PDF / PNG / Print</div></div>'+(ctx.onBack?'<button class="sac-btn alt" data-fa="back">'+(ctx.backLabel||'← Back')+'</button>':'')+'</div>'+
       '<div class="sac-tabs"><button class="sac-tab" data-fa="tab" data-t="new" aria-selected="'+(F.tab==='new')+'">Create</button><button class="sac-tab" data-fa="tab" data-t="hist" aria-selected="'+(F.tab==='hist')+'">History</button></div>'+
       (F.tab==='new'?fview():(fmsgHtml()+fhist()))+'</div>';
      if(focus){var el=root.querySelector('[data-ff="'+focus+'"]');if(el&&el.focus){el.focus();try{el.setSelectionRange(pos,pos)}catch(e){}}}
      if(F.tab==='new'){fprev();fthumbs()}
    }
    function fpage(){return kind==='letter'?{w:210,h:297,draw:letter,name:'letter'}:{w:297,h:210,draw:certificate,name:'certificate'}}
    function fprev(){
      var box=root.querySelector('#f-prev');if(!box)return;box.innerHTML='';var pg=fpage();
      var cv=renderPage(pg,pg.w>150?4:7);cv.style.width='100%';cv.style.maxWidth=(pg.w>150?pg.w*3.4:pg.w*3.2)+'px';box.appendChild(cv);
      var b=root.querySelector('#f-ovf');if(b)b.style.display=(kind==='letter'&&ovf)?'inline-block':'none';
    }
    function fthumbs(){
      var cvs=root.querySelectorAll('canvas[data-fdsg]');if(!cvs.length)return;var pg=fpage(),list=FREE_LISTS[kind];
      var sample=kind==='letter'?{letterTitle:cur().title,subject:cur().subj(F.f),body:cur().body(F.f,S.org.name),toName:F.f.toName||'Mr. Rahul Sharma',toOrg:F.f.toOrg||'',date:todayISO()}:
        {name:F.f.name||'Rahul Sharma',college:F.f.college||'Government College, Jaipur',course:F.f.course||'B.Com',domain:F.f.domain||'Social Media & Content',from:F.f.from||'2026-06-01',to:F.f.to||todayISO(),grade:F.f.grade||'Excellent'};
      [].forEach.call(cvs,function(cv){var i=+cv.getAttribute('data-fdsg'),kk=pg.w>150?1.25:.85;cv.width=Math.round(pg.w*kk);cv.height=Math.round(pg.h*kk);var c=cv.getContext('2d');c.textBaseline='alphabetic';
        try{pg.draw(c,kk,{t:theme(),D:list[i],org:S.org,snap:sample,doc:{docNo:'NSF/'+(kind==='letter'?'LTR':'INT')+'/2026/0001',issuedAt:todayISO()},draft:false,A:S.A||{},photo:null,qr:null})}catch(e){}});
    }
    function validate(){
      var f=F.f;
      if(kind==='letter'){if(!fv(f,'body'))return 'Letter text is empty.';if(ovf)return 'The letter text is too long for one page — please shorten it.';return ''}
      if(!fv(f,'name'))return 'Student name is required.';if(!fv(f,'college'))return 'College / institute is required.';if(!fv(f,'domain'))return 'Internship field is required.';if(!f.from||!f.to)return 'Choose the internship start and end dates.';return '';
    }
    function fissue(){
      if(F.busy)return;if(kind==='letter')renderPage(fpage(),1);var bad=validate();if(bad){fmsg('err',bad);fdraw();return}
      F.busy=true;fmsg('info','Issuing…');fdraw();
      var d=FREE_LISTS[kind][F.design[kind]-1];
      ctx.api('/api/sac/free-documents',{method:'POST',body:JSON.stringify({type:kind,theme:d.n+' · F'+F.design[kind],fields:fsnap()})}).then(function(r){
        F.issued=r.document;return qrCanvas(r.document.verifyUrl).then(function(q){F.qr=q;fmsg('ok','Issued: '+r.document.docNo)});
      }).catch(function(e){fmsg('err',e.message)}).then(function(){F.busy=false;fdraw()});
    }
    function fname2(){return F.issued.docNo.replace(/[^A-Za-z0-9]+/g,'-')}
    function fpng(){if(!F.issued)return;var pg=fpage();renderPage(pg,K_EXPORT).toBlob(function(b){saveBlob(b,fname2()+'.png')},'image/png')}
    function fpdf(){
      if(!F.issued)return;var J=window.jspdf&&window.jspdf.jsPDF;if(!J){fmsg('err','PDF library is not loaded. Use PNG instead.');fdraw();return}
      var pg=fpage(),doc=new J({orientation:pg.w>pg.h?'landscape':'portrait',unit:'mm',format:[pg.w,pg.h],compress:true});
      doc.addImage(renderPage(pg,K_EXPORT).toDataURL('image/jpeg',.92),'JPEG',0,0,pg.w,pg.h);doc.save(fname2()+'.pdf');
    }
    function fprint(){
      if(!F.issued)return;var pg=fpage(),u=renderPage(pg,K_EXPORT).toDataURL('image/png');
      var f=document.createElement('iframe');f.style.cssText='position:fixed;right:0;bottom:0;width:0;height:0;border:0';document.body.appendChild(f);
      var d=f.contentDocument;d.open();d.write('<!doctype html><title>Print</title><style>@page{size:'+pg.w+'mm '+pg.h+'mm;margin:0}html,body{margin:0}img{display:block;width:'+pg.w+'mm;height:'+pg.h+'mm}</style><img src="'+u+'">');d.close();
      var im=d.images[0];function go(){try{f.contentWindow.focus();f.contentWindow.print()}catch(e){}setTimeout(function(){f.remove()},60000)}
      if(im.complete)go();else im.onload=go;
    }
    function fload(){return ctx.api('/api/sac/free-documents?type='+kind+'&page='+F.hist.page+'&limit=10').then(function(r){F.hist.data=r}).catch(function(e){fmsg('err',e.message)}).then(fdraw)}
    function fopen(x){
      F.issued=x;F.tab='new';var sn=x.snapshot||{};F.f=Object.assign({},sn);
      if(kind==='letter'){var i=LT.map(function(t){return t.k}).indexOf(sn.letterType);F.lt=i>=0?i:0;F.bodyEdited=true;F.subjEdited=true}
      var fm=/\bF(\d+)\s*$/.exec(x.theme||'');if(fm&&+fm[1]>=1&&+fm[1]<=10)F.design[kind]=+fm[1];
      fmsg(x.status==='revoked'?'err':'',x.status==='revoked'?'This document has been revoked.':'');
      return qrCanvas(x.verifyUrl).then(function(q){F.qr=q}).then(function(){fdraw()});
    }
    function saveFD(){try{localStorage.setItem('nsf_free_designs',JSON.stringify(F.design))}catch(e){}}
    root.addEventListener('click',function(ev){
      var b=ev.target.closest&&ev.target.closest('[data-fa]');if(!b||!root.contains(b))return;var a=b.getAttribute('data-fa'),id=Number(b.getAttribute('data-id'));
      if(a==='back')ctx.onBack();
      else if(a==='tab'){F.tab=b.getAttribute('data-t');fmsg();if(F.tab==='hist'){fdraw();fload()}else fdraw()}
      else if(a==='issue')fissue();
      else if(a==='png')fpng();else if(a==='pdf')fpdf();else if(a==='print')fprint();
      else if(a==='edit'){F.issued=null;F.qr=null;fmsg();fdraw()}
      else if(a==='design'){F.design[kind]=Number(b.getAttribute('data-i'));saveFD();fdraw()}
      else if(a==='resettext'){F.bodyEdited=false;F.subjEdited=false;autoText(true);fdraw()}
      else if(a==='hprev'){F.hist.page--;fload()}else if(a==='hnext'){F.hist.page++;fload()}
      else if(a==='open'){var d=F.hist.data.documents.filter(function(x){return x.id===id})[0];if(d)fopen(d)}
      else if(a==='revoke'){if(confirmInline(b,'Revoke this document permanently?'))ctx.api('/api/sac/free-documents/'+id+'/revoke',{method:'POST'}).then(function(){fmsg('ok','Document revoked.');fload()}).catch(function(e){fmsg('err',e.message);fdraw()})}
    });
    root.addEventListener('input',function(ev){
      var t=ev.target,k2=t.getAttribute&&t.getAttribute('data-ff');if(!k2||F.issued)return;
      F.f[k2]=t.value;
      if(kind==='letter'){
        if(k2==='body')F.bodyEdited=true;else if(k2==='subject')F.subjEdited=true;
        else{autoText(false);var bt=root.querySelector('[data-ff="body"]'),st=root.querySelector('[data-ff="subject"]');if(bt&&!F.bodyEdited)bt.value=F.f.body;if(st&&!F.subjEdited)st.value=F.f.subject}
      }
      fprev();
    });
    root.addEventListener('change',function(ev){
      var t=ev.target;
      if(t.getAttribute('data-ff-type')){F.lt=Number(t.value);F.bodyEdited=false;F.subjEdited=false;F.f=Object.assign({date:F.f.date,toName:F.f.toName,toOrg:F.f.toOrg,toAddr:F.f.toAddr,signName:F.f.signName,signDesig:F.f.signDesig});autoText(true);fdraw()}
      else if(t.getAttribute('data-fa-design')){F.design[kind]=Number(t.value);saveFD();fdraw()}
      else if(t.getAttribute('data-ff')&&t.tagName==='SELECT'){F.f[t.getAttribute('data-ff')]=t.value;fprev()}
    });
    S.org=Object.assign({},ORG_FALLBACK,ctx.org||{});
    root.innerHTML='<div class="sac"><div class="sac-card">Loading…</div></div>';
    var settle=ctx.api('/api/sac/free-meta').then(function(r){S.org=Object.assign({},ORG_FALLBACK,r.org||{});S.role=r.role||S.role}).catch(function(){});
    settle.then(prepAssets).then(function(){if(kind==='letter')autoText(true);fdraw()});
    return {state:F,draw:fdraw};
  }

  if(ctx.free)return freeInit();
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

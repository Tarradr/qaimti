(function(){
'use strict';
var $=function(id){return document.getElementById(id)};
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
var DAYS=['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
var DS=['حد','اثن','ثلا','أرب','خمي','جمع','سبت'];
var KEY='lists.v1';
var S=null;
var ui={view:'today',scope:'work',edit:null,tmp:null,pending:null,install:null};

function pad(n){return String(n).padStart(2,'0');}
function dayKey(ts){var d=new Date(ts);return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function parseKey(k){var p=String(k).split('-');return new Date(+p[0],+p[1]-1,+p[2]);}
function shift(k,n){var d=parseKey(k);d.setDate(d.getDate()+n);return dayKey(d.getTime());}
function uid(p){return (p||'x')+Date.now().toString(36).slice(-4)+Math.random().toString(36).slice(2,6);}
function hm(ts){var d=new Date(ts);var h=d.getHours();return pad(h%12||12)+':'+pad(d.getMinutes())+(h<12?' ص':' م');}
function dayLabel(k){
  var t=dayKey(Date.now());
  if(k===t)return 'النهاردة';
  if(k===shift(t,-1))return 'امبارح';
  var d=parseKey(k);return DAYS[d.getDay()]+' '+pad(d.getDate())+'/'+pad(d.getMonth()+1);
}
function toast(m){var t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(t._h);t._h=setTimeout(function(){t.classList.remove('on');},2100);}

/* ---------- data ---------- */
function mkItem(scope,text,repeat,dow){
  var t=dayKey(Date.now());
  return {id:uid('i'),scope:scope,text:text,repeat:repeat||'daily',dow:dow==null?null:dow,
    done:false,doneOn:null,createdAt:t,lastSeen:t,missed:0};
}
function seed(){
  var w=function(x,r,d){return mkItem('work',x,r,d);};
  var h=function(x,r,d){return mkItem('home',x,r,d);};
  return {v:1,scope:'work',items:[
    w('تسليم طلبيات النهاردة وتحصيل الفواتير','daily'),
    w('متابعة ٣ محلات لكريميزا (مكالمة أو زيارة)','daily'),
    w('تسجيل مصاريف اليوم (بنزين ومواصلات)','daily'),
    w('مراجعة أسعار الموردين وتحديث قائمة كريميزا','weekly',0),
    w('تجهيز عرض سعر لعميل جديد','once'),
    h('مراجعة مصاريف البيت','daily'),
    h('رياضة ٢٠ دقيقة','daily'),
    h('تجهيزات الجواز: كلم القاعة','once'),
    h('زيارة الأهل','weekly',5),
    h('دفع فاتورة الكهرباء','once')
  ],history:[]};
}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}}
function load(){
  var raw=null;
  try{raw=localStorage.getItem(KEY);}catch(e){}
  if(!raw){S=seed();save();return;}
  try{S=JSON.parse(raw);}catch(e){S=seed();save();return;}
  if(!S||typeof S!=='object'||!Array.isArray(S.items)){S=seed();save();return;}
  if(!Array.isArray(S.history))S.history=[];
  S.items.forEach(function(it){
    if(it.repeat!=='daily'&&it.repeat!=='once'&&it.repeat!=='weekly')it.repeat='daily';
    if(it.missed==null)it.missed=0;
    if(!it.createdAt)it.createdAt=dayKey(Date.now());
    if(!it.lastSeen)it.lastSeen=it.createdAt;
  });
  if(S.scope!=='work'&&S.scope!=='home')S.scope='work';
}

function histHas(itemId,d){for(var i=0;i<S.history.length;i++){if(S.history[i].itemId===itemId&&S.history[i].date===d)return true;}return false;}
function completedBefore(itemId,d){for(var i=0;i<S.history.length;i++){var h=S.history[i];if(h.itemId===itemId&&h.date<d)return true;}return false;}
function isDue(it,d){
  if(d<it.createdAt)return false;
  if(it.repeat==='daily')return true;
  if(it.repeat==='weekly')return parseKey(d).getDay()===it.dow;
  return !completedBefore(it.id,d);
}
function doneOn(it,d){
  if(it.repeat==='once')return completedBefore(it.id,d)||histHas(it.id,d);
  return histHas(it.id,d);
}

function rollover(){
  var today=dayKey(Date.now()),changed=false;
  S.items.forEach(function(it){
    if(it.lastSeen!==today){
      if(it.repeat!=='once'){
        var d=it.lastSeen,guard=0;
        while(d<today&&guard++<90){
          if(isDue(it,d)&&!histHas(it.id,d))it.missed=(it.missed||0)+1;
          d=shift(d,1);
        }
        if(it.done){it.done=false;it.doneOn=null;}
      }
      it.lastSeen=today;changed=true;
    }
  });
  if(changed)save();
}

function pctFor(d){
  var r={dueW:0,doneW:0,dueH:0,doneH:0};
  S.items.forEach(function(it){
    if(!isDue(it,d))return;
    var done=histHas(it.id,d);
    if(it.scope==='work'){r.dueW++;if(done)r.doneW++;}else{r.dueH++;if(done)r.doneH++;}
  });
  r.work=r.dueW?Math.round(r.doneW*100/r.dueW):0;
  r.home=r.dueH?Math.round(r.doneH*100/r.dueH):0;
  var du=r.dueW+r.dueH,dn=r.doneW+r.doneH;
  r.all=du?Math.round(dn*100/du):0;
  return r;
}
function streakInfo(){
  var set={},dates=[];
  S.history.forEach(function(h){if(!set[h.date]){set[h.date]=1;dates.push(h.date);}});
  dates.sort();
  var longest=0,run=0,prev=null;
  dates.forEach(function(d){
    run=(prev&&shift(prev,1)===d)?run+1:1;
    if(run>longest)longest=run;
    prev=d;
  });
  var today=dayKey(Date.now()),cur=0,d=set[today]?today:shift(today,-1);
  while(set[d]){cur++;d=shift(d,-1);}
  return {current:cur,longest:longest,days:dates.length};
}
function mostPostponed(){
  var best=null;
  S.items.forEach(function(it){
    if(it.repeat==='once')return;
    if((it.missed||0)>0&&(!best||it.missed>best.missed))best=it;
  });
  return best;
}
function scopeItems(scope){return S.items.filter(function(it){return it.scope===scope;});}

/* ---------- views ---------- */
function render(){
  $('todayLabel').textContent=DAYS[new Date().getDay()]+' '+pad(new Date().getDate())+'/'+pad(new Date().getMonth()+1)+'/'+new Date().getFullYear();
  var st=streakInfo();
  $('streakChip').innerHTML='🔥 <b>'+st.current+'</b> يوم';
  var navs=document.querySelectorAll('.nav button');
  for(var i=0;i<navs.length;i++)navs[i].classList.toggle('on',navs[i].dataset.view===ui.view);
  $('fab').classList.toggle('hide',ui.view!=='today');
  if(ui.view==='today')$('main').innerHTML=viewToday();
  else if(ui.view==='dash')$('main').innerHTML=viewDash();
  else if(ui.view==='log')$('main').innerHTML=viewLog();
  else $('main').innerHTML=viewSettings();
}

function viewToday(){
  var scope=ui.scope,p=pctFor(dayKey(Date.now()));
  var pct=scope==='work'?p.work:p.home,due=scope==='work'?p.dueW:p.dueH,done=scope==='work'?p.doneW:p.doneH;
  var list=scopeItems(scope);
  var today=dayKey(Date.now());
  var dueNow=list.filter(function(it){return isDue(it,today)&&!doneOn(it,today);});
  var doneNow=list.filter(function(it){return isDue(it,today)&&doneOn(it,today);});
  var later=list.filter(function(it){
    if(it.repeat!=='weekly')return false;
    return parseKey(today).getDay()!==it.dow;
  });
  var onceDone=list.filter(function(it){return it.repeat==='once'&&completedBefore(it.id,today);});

  var html='<div class="seg">'+
    '<button data-act="scope" data-v="work" class="'+(scope==='work'?'on':'')+'"><span class="dot work"></span>شغل</button>'+
    '<button data-act="scope" data-v="home" class="'+(scope==='home'?'on':'')+'"><span class="dot home"></span>بيت</button>'+
    '</div>';

  html+='<div class="card"><h2>'+(scope==='work'?'إنجاز الشغل':'إنجاز البيت')+
    '<span class="muted" style="margin-inline-start:auto">خلص <bdi>'+done+'</bdi> من <bdi>'+due+'</bdi> · <bdi>'+pct+'%</bdi></span></h2>'+
    '<div class="bar '+(scope==='home'?'home':'')+'"><i style="width:'+pct+'%"></i></div>'+
    '<div class="small muted" style="margin-top:8px">'+(due===0?'مفيش بنود النهاردة':(dueNow.length?('فاضل '+dueNow.length+' بند'):'خلصت كل حاجة 👏'))+'</div></div>';

  if(dueNow.length){
    html+='<div class="rows">'+dueNow.map(function(it){return rowHtml(it,today);}).join('')+'</div>';
  }else if(!due.length){
    html+='<div class="empty"><span class="big">📝</span>مفيش بنود في '+(scope==='work'?'الشغل':'البيت')+' لسه.<br>اضغط ＋ وضيف أول بند.</div>';
  }else{
    html+='<div class="empty"><span class="big">✅</span>خلصت كل بنود النهاردة في '+(scope==='work'?'الشغل':'البيت')+'.</div>';
  }

  if(doneNow.length){
    html+='<h2 style="font-size:13px;color:var(--muted);margin:18px 4px 8px">خلصوا النهاردة ('+doneNow.length+')</h2>'+
      '<div class="rows">'+doneNow.map(function(it){return rowHtml(it,today);}).join('')+'</div>';
  }
  if(onceDone.length){
    html+='<h2 style="font-size:13px;color:var(--muted);margin:18px 4px 8px">بنود خلصت خلاص ('+onceDone.length+')</h2>'+
      '<div class="rows">'+onceDone.map(function(it){return rowHtml(it,today);}).join('')+'</div>';
  }
  if(later.length){
    html+='<h2 style="font-size:13px;color:var(--muted);margin:18px 4px 8px">مش النهاردة</h2>'+
      '<div class="rows">'+later.map(function(it){
        return '<div class="row past"><span class="chk" style="border-style:dashed"></span><div class="txt">'+
          '<div class="t">'+esc(it.text)+'</div><div class="meta"><span class="tag">كل '+DAYS[it.dow]+'</span></div></div></div>';
      }).join('')+'</div>';
  }
  html+='<div style="height:14px"></div>';
  return html;
}

function rowHtml(it,today){
  var done=doneOn(it,today);
  var isOnceDone=it.repeat==='once'&&completedBefore(it.id,today)&&!histHas(it.id,today);
  var meta=[];
  if(it.repeat==='daily')meta.push('<span class="tag">كل يوم</span>');
  else if(it.repeat==='weekly')meta.push('<span class="tag">كل '+DAYS[it.dow]+'</span>');
  else meta.push('<span class="tag">مرة واحدة</span>');
  if(it.missed>0&&it.repeat!=='once')meta.push('<span class="tag late">اتأجل '+it.missed+' مرة</span>');
  if(isOnceDone){
    var last=S.history.filter(function(h){return h.itemId===it.id;})[0];
    if(last)meta.push('<span class="tag">خلصت '+dayLabel(last.date)+'</span>');
  }
  return '<div class="row '+(done?'done':'')+' '+(isOnceDone?'past':'')+'" data-id="'+it.id+'">'+
    '<button class="chk" data-act="toggle" data-id="'+it.id+'" role="checkbox" aria-checked="'+(done?'true':'false')+'" aria-label="'+esc(it.text)+'"><svg viewBox="0 0 24 24"><path d="M4 12.5 9 17.5 20 6.5"/></svg></button>'+
    '<div class="txt" data-act="edit" data-id="'+it.id+'"><div class="t">'+esc(it.text)+'</div>'+
    '<div class="meta">'+meta.join('')+'</div></div>'+
    '<button class="more" data-act="edit" data-id="'+it.id+'">⋯</button></div>';
}

function viewDash(){
  var today=dayKey(Date.now()),p=pctFor(today),st=streakInfo(),mp=mostPostponed();
  var bars='';
  for(var i=6;i>=0;i--){
    var d=shift(today,-i),q=pctFor(d),dd=parseKey(d);
    bars+='<div class="b '+(i===0?'today':'')+'"><span class="pc">'+q.all+'%</span>'+
      '<div class="col" style="height:'+Math.max(6,q.all)+'%"><i style="height:100%"></i></div>'+
      '<span class="d">'+(i===0?'النهاردة':DS[dd.getDay()])+'</span></div>';
  }
  return ''+
  '<div class="ringWrap">'+
    '<div class="ringCard"><div class="ring" style="--p:'+p.work+'"><div class="in">'+p.work+'%</div></div>'+
      '<div class="lbl">الشغل</div><div class="rem"><bdi>'+(p.dueW-p.doneW)+'</bdi> فاضل من <bdi>'+p.dueW+'</bdi></div></div>'+
    '<div class="ringCard"><div class="ring home" style="--p:'+p.home+'"><div class="in">'+p.home+'%</div></div>'+
      '<div class="lbl">البيت</div><div class="rem"><bdi>'+(p.dueH-p.doneH)+'</bdi> فاضل من <bdi>'+p.dueH+'</bdi></div></div>'+
  '</div>'+
  '<div class="stats" style="margin-top:12px">'+
    '<div class="stat"><div class="n">'+((p.dueW-p.doneW)+(p.dueH-p.doneH))+'</div><div class="k">بند فاضل النهاردة</div></div>'+
    '<div class="stat"><div class="n">'+st.current+'</div><div class="k">سلسلة الالتزام الحالية</div></div>'+
    '<div class="stat"><div class="n">'+st.longest+'</div><div class="k">أطول سلسلة</div></div>'+
  '</div>'+
  '<div class="card"><h2>آخر ٧ أيام<span class="muted" style="margin-inline-start:auto">نسبة الإنجاز</span></h2>'+
    '<div class="bars">'+bars+'</div></div>'+
  '<div class="card"><h2>أكتر بند بيتأجل</h2>'+
    (mp?('<div style="font-size:15px;font-weight:600">'+esc(mp.text)+'</div><div class="small muted" style="margin-top:4px">اتأجل '+mp.missed+' مرة — خليه أول حاجة بكرة</div>')
       :'<div class="small muted">مفيش بند متأخر. تمام كده.</div>')+
  '</div>'+
  '<div class="small muted" style="text-align:center;margin:4px 0 16px">السلسلة بتزيد كل يوم فيه بند واحد خلص على الأقل</div>';
}

function viewLog(){
  var by={},order=[];
  S.history.forEach(function(h){
    if(!by[h.date]){by[h.date]=[];order.push(h.date);}
    by[h.date].push(h);
  });
  order.sort().reverse();
  if(!order.length)return '<div class="empty"><span class="big">🗂️</span>السجل فاضي. أول ما تعلّم بند منجز هيظهر هنا.</div>';
  return order.slice(0,30).map(function(d){
    var rows=by[d].slice().sort(function(a,b){return b.ts-a.ts;});
    return '<div class="card"><h2>'+dayLabel(d)+'<span class="muted" style="margin-inline-start:auto">'+rows.length+' بند</span></h2>'+
      '<div class="rows">'+rows.map(function(h){
        return '<div class="row done" style="padding:9px 11px"><span class="chk" style="width:22px;height:22px"><svg viewBox="0 0 24 24" style="width:13px;height:13px"><path d="M4 12.5 9 17.5 20 6.5"/></svg></span>'+
        '<div class="txt"><div class="t" style="font-size:14px">'+esc(h.text)+'</div>'+
        '<div class="meta"><span class="tag '+h.scope+'">'+(h.scope==='work'?'شغل':'بيت')+'</span><span>'+hm(h.ts)+'</span></div></div></div>';
      }).join('')+'</div></div>';
  }).join('')+'<div style="height:14px"></div>';
}

function viewSettings(){
  var st=streakInfo();
  return '<div class="card"><h2>نسخة احتياطية</h2>'+
    '<div class="small muted" style="margin-bottom:10px">البيانات محفوظة على الجهاز نفسه. لو مسحت بيانات المتصفح أو غيّرت الموبايل، النسخة دي هي اللي ترجّع كل حاجة.</div>'+
    '<button class="btn block" data-act="export">تنزيل نسخة احتياطية</button>'+
    '<button class="btn ghost block" style="margin-top:8px" data-act="importBtn">استرجاع من نسخة</button></div>'+
  '<div class="card"><h2>تثبيت على الشاشة الرئيسية</h2>'+
    '<ol class="steps"><li>افتح اللينك في Chrome على الأندرويد (أو Safari على الآيفون).</li>'+
    '<li>من قائمة المتصفح اختار «إضافة إلى الشاشة الرئيسية» أو «تثبيت التطبيق».</li>'+
    '<li>افتحه من الأيقونة مرة واحدة والنت شغال — بعدها يشتغل أوفلاين.</li></ol>'+
    (ui.install?'<button class="btn block" style="margin-top:10px" data-act="install">تثبيت التطبيق الآن</button>':'')+'</div>'+
  '<div class="card"><h2>بيانات التطبيق</h2>'+
    '<div class="kv"><span>بنود الشغل</span><b>'+scopeItems('work').length+'</b></div>'+
    '<div class="kv"><span>بنود البيت</span><b>'+scopeItems('home').length+'</b></div>'+
    '<div class="kv"><span>بنود في السجل</span><b>'+S.history.length+'</b></div>'+
    '<div class="kv"><span>أيام فيها إنجاز</span><b>'+st.days+'</b></div></div>'+
  '<div class="card"><h2>مسح البيانات</h2>'+
    '<div class="small muted" style="margin-bottom:10px">يمسح كل البنود والسجل ويرجّع البنود الجاهزة. نزّل نسخة احتياطية الأول.</div>'+
    '<button class="btn danger block" data-act="reset">مسح كل حاجة</button></div>'+
  '<div class="small muted" style="text-align:center;margin-bottom:16px">قايمتي · نسخة ١</div>';
}

/* ---------- modal ---------- */
function openModal(html){$('modal').innerHTML=html;$('modalWrap').classList.add('on');}
function closeModal(){$('modalWrap').classList.remove('on');ui.pending=null;ui.edit=null;}
function confirmBox(title,msg,label,fn){
  ui.pending=fn;
  openModal('<h3>'+esc(title)+'</h3><div class="small">'+esc(msg)+'</div>'+
    '<div class="acts"><button class="btn ghost" data-act="cancel">إلغاء</button><button class="btn danger" data-act="confirmYes">'+esc(label)+'</button></div>');
}
function findItem(id){for(var i=0;i<S.items.length;i++)if(S.items[i].id===id)return S.items[i];return null;}

function openEditor(id){
  var it=id?findItem(id):null;
  ui.edit=it?it.id:null;
  ui.tmp={scope:it?it.scope:ui.scope,repeat:it?it.repeat:'daily',dow:it?it.dow:null,text:it?it.text:''};
  drawEditor();
  setTimeout(function(){var el=$('fText');if(el){el.focus();try{el.select();}catch(e){}}},80);
}
function drawEditor(){
  var t=ui.tmp;
  var h='<h3>'+(ui.edit?'تعديل البند':'بند جديد')+'</h3>'+
  '<div class="field"><label>البند</label><input type="text" id="fText" placeholder="اكتب البند" value="'+esc(t.text)+'" maxlength="120"></div>'+
  '<div class="field"><label>فين</label><div class="segsm">'+
    '<button data-act="eset" data-k="scope" data-v="work" class="'+(t.scope==='work'?'on':'')+'">شغل</button>'+
    '<button data-act="eset" data-k="scope" data-v="home" class="'+(t.scope==='home'?'on':'')+'">بيت</button></div></div>'+
  '<div class="field"><label>التكرار</label><div class="segsm">'+
    '<button data-act="eset" data-k="repeat" data-v="daily" class="'+(t.repeat==='daily'?'on':'')+'">كل يوم</button>'+
    '<button data-act="eset" data-k="repeat" data-v="weekly" class="'+(t.repeat==='weekly'?'on':'')+'">يوم في الأسبوع</button>'+
    '<button data-act="eset" data-k="repeat" data-v="once" class="'+(t.repeat==='once'?'on':'')+'">مرة واحدة</button></div></div>';
  if(t.repeat==='weekly'){
    h+='<div class="field"><label>أنهي يوم</label><div class="segsm">'+
      DAYS.map(function(n,i){return '<button data-act="eset" data-k="dow" data-v="'+i+'" class="'+(t.dow===i?'on':'')+'">'+n+'</button>';}).join('')+
      '</div></div>';
  }
  h+='<div class="acts"><button class="btn ghost" data-act="cancel">إلغاء</button><button class="btn" data-act="saveItem">حفظ</button></div>';
  if(ui.edit)h+='<div class="acts"><button class="btn danger" data-act="delItem">حذف البند</button></div>';
  openModal(h);
}

/* ---------- actions ---------- */
function toggleItem(id){
  var it=findItem(id);if(!it)return;
  var today=dayKey(Date.now());
  if(doneOn(it,today)){
    S.history=S.history.filter(function(h){return !(h.itemId===it.id&&h.date===today);});
    it.done=false;it.doneOn=null;
    toast('شلنا العلامة');
  }else{
    S.history.unshift({id:uid('h'),itemId:it.id,scope:it.scope,text:it.text,date:today,ts:Date.now()});
    it.done=true;it.doneOn=today;
    toast('تمام ✅');
  }
  save();render();
}
function saveEditor(){
  var el=$('fText'),text=el?String(el.value||'').trim():'';
  if(!text){toast('اكتب اسم البند الأول');if(el)el.focus();return;}
  var t=ui.tmp;
  if(t.repeat==='weekly'&&t.dow==null){toast('اختار اليوم');return;}
  if(ui.edit){
    var it=findItem(ui.edit);
    if(it){it.text=text;it.scope=t.scope;it.repeat=t.repeat;it.dow=t.repeat==='weekly'?t.dow:null;}
  }else{
    var nit=mkItem(t.scope,text,t.repeat,t.repeat==='weekly'?t.dow:null);
    S.items.push(nit);
  }
  ui.scope=t.scope;
  save();closeModal();render();toast('اتحفظ');
}
function exportData(){
  var data=JSON.stringify(S,null,2);
  var blob=new Blob([data],{type:'application/json'});
  var a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  a.download='qaimti-backup-'+dayKey(Date.now())+'.json';
  document.body.appendChild(a);a.click();
  setTimeout(function(){URL.revokeObjectURL(a.href);a.remove();},1500);
  toast('اتنزلت النسخة الاحتياطية');
}

document.addEventListener('click',function(e){
  var el=e.target.closest('[data-act]');
  if(el){
    var act=el.dataset.act;
    if(act==='scope'){ui.scope=el.dataset.v;S.scope=ui.scope;save();render();return;}
    if(act==='toggle'){toggleItem(el.dataset.id);return;}
    if(act==='edit'){openEditor(el.dataset.id);return;}
    if(act==='cancel'){closeModal();return;}
    if(act==='confirmYes'){var f=ui.pending;ui.pending=null;if(f)f();return;}
    if(act==='eset'){
      var fld=$('fText');if(fld)ui.tmp.text=fld.value;
      var k=el.dataset.k,v=el.dataset.v;
      if(k==='dow')ui.tmp.dow=+v;
      else if(k==='repeat'){ui.tmp.repeat=v;if(v==='weekly'&&ui.tmp.dow==null)ui.tmp.dow=new Date().getDay();}
      else ui.tmp[k]=v;
      drawEditor();return;
    }
    if(act==='saveItem'){saveEditor();return;}
    if(act==='delItem'){
      var id=ui.edit;
      confirmBox('حذف البند','هيتشال من القايمة ومن السجل. مش هيرجع.','احذف',function(){
        S.items=S.items.filter(function(x){return x.id!==id;});
        S.history=S.history.filter(function(h){return h.itemId!==id;});
        save();closeModal();render();toast('اتحذف');
      });return;
    }
    if(act==='export'){exportData();return;}
    if(act==='importBtn'){$('importFile').click();return;}
    if(act==='install'){
      if(ui.install){ui.install.prompt();ui.install=null;}
      return;
    }
    if(act==='reset'){
      confirmBox('مسح كل البيانات','هتمسح البنود والسجل وترجع البنود الجاهزة. مفيش رجوع.','امسح كل حاجة',function(){
        S=seed();save();closeModal();ui.scope='work';render();toast('اتمسح');
      });return;
    }
  }
  var nb=e.target.closest('.nav button');
  if(nb){ui.view=nb.dataset.view;render();return;}
  if(e.target.id==='modalWrap')closeModal();
});

$('fab').addEventListener('click',function(){openEditor(null);});

$('importFile').addEventListener('change',function(e){
  var f=e.target.files&&e.target.files[0];if(!f)return;
  var fr=new FileReader();
  fr.onload=function(){
    try{
      var d=JSON.parse(String(fr.result));
      if(!d||!Array.isArray(d.items))throw new Error('bad');
      if(!Array.isArray(d.history))d.history=[];
      S=d;save();load();render();toast('اتسترجع البيانات');
    }catch(err){toast('الملف مش نسخة صحيحة');}
    e.target.value='';
  };
  fr.readAsText(f);
});

window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();ui.install=e;if(ui.view==='settings')render();});
document.addEventListener('visibilitychange',function(){if(!document.hidden){rollover();render();}});

/* ---------- boot ---------- */
load();
rollover();
ui.scope=S.scope||'work';
var h=(location.hash||'').replace('#','');
if(h==='dash'||h==='log'||h==='settings'||h==='today')ui.view=h;
render();
if('serviceWorker' in navigator&&location.protocol.indexOf('http')===0){
  navigator.serviceWorker.register('sw.js').catch(function(){});
}
})();

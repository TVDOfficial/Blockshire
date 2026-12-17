'use strict';
(function(root){
  const $=id=>root.document.getElementById(id);
  const codec=()=>root.BlockshireSaveCode;
  const active=el=>el.isConnected&&$('modal').classList.contains('show')&&$('dialog').dataset.window==='save-transfer';
  const plural=(n,label)=>n+' '+label+(n===1?'':'s');
  const summary=s=>'Day '+s.day+' · Chapter '+s.chapter+' · '+plural(s.villagers,'villager')+' · '+plural(s.plots,'plot');
  const button=(id,name,style='')=>'<button type="button" id="'+id+'"'+(style?' class="'+style+'"':'')+'>'+name+'</button>';
  const status='<p id="transferStatus" class="transfer-status" role="status" aria-live="polite" aria-atomic="true"></p>';
  function announce(message,problem=false){
    const el=$('transferStatus');
    if(el){el.textContent=message;el.dataset.problem=String(problem)}
  }
  function draw(a,title,body,footer,focus){
    a.modal('<div class="eyebrow">Saved worlds</div><h1>'+title+'</h1>'+body+'<footer class="window-actions">'+footer+'</footer>',{kind:'save-transfer',focus});
    visibleViewport();
  }
  function visibleViewport(){
    const d=$('dialog'),v=root.visualViewport;
    if(!d||d.dataset.window!=='save-transfer'||!$('modal').classList.contains('show'))return;
    d.style.setProperty('--transfer-height',Math.floor(v?.height||root.innerHeight)+'px');
    const dy=v?v.offsetTop+(v.height-root.innerHeight)/2:0;
    d.style.setProperty('--transfer-shift',Math.round(dy)+'px');
  }
  root.visualViewport?.addEventListener('resize',visibleViewport,{passive:true});
  root.visualViewport?.addEventListener('scroll',visibleViewport,{passive:true});
  root.addEventListener('resize',visibleViewport,{passive:true});

  function localBackup(a){
    try{return Boolean(codec()?.snapshot(a.storage(),a.key).backup)}catch{return false}
  }
  function home(a){
    const available=codec()?.available();
    draw(a,'Move your village',
      '<p>Copy a code on one device and paste it in Blockshire on the other. There is no account or upload. Codes contain your village, so only share them with people you trust.</p>'+
      '<div class="transfer-mode">'+button('transferSend','Send: create a code','gold')+button('transferReceive','Receive: paste a code')+
      '</div><p class="muted">For larger villages or browsers without save codes, use the JSON export and import in Saved worlds.</p>'+status,
      button('transferBack','‹ Saved worlds'),available?'#transferSend':'#transferBack');
    $('transferBack').onclick=a.back;
    $('transferSend').disabled=$('transferReceive').disabled=!available;
    $('transferSend').onclick=()=>send(a);
    $('transferReceive').onclick=()=>receive(a);
    if(!available)announce('Save codes are not available in this browser.',true);
  }
  async function send(a){
    draw(a,'Copy a save code',
      '<p>On your other device, open Saved worlds → Move to another device → Receive. The code is a snapshot of this village.</p>'+
      '<label for="saveSendCode">Your village code</label><textarea class="transfer-code" id="saveSendCode" rows="4" dir="ltr" readonly spellcheck="false" aria-describedby="transferStatus"></textarea>'+status,
      button('transferBack','‹ Back')+button('copySaveCode','Copy code','gold'),'#transferBack');
    const field=$('saveSendCode'),copy=$('copySaveCode');
    $('transferBack').onclick=()=>home(a);
    copy.disabled=true;
    announce('Creating a code…');
    let code;
    try{code=await codec().encode(a.current(),a.rules)}catch(e){
      if(active(field))announce(e.message,true);
      return;
    }
    if(!active(field))return;
    field.value=code;copy.disabled=false;announce('Code ready. Paste it on the other device.');
    copy.onclick=async()=>{
      if(!active(field))return;
      try{
        if(!root.navigator.clipboard?.writeText)throw Error('Clipboard not available');
        await root.navigator.clipboard.writeText(code);
        if(active(field))announce('Code copied.');
      }catch{
        if(active(field)){field.focus();field.select();announce('Code selected. Use your device’s Copy command.');}
      }
    };
  }
  function renderMap(a,raw){
    const figure=$('transferMap'),canvas=$('transferMapCanvas'),label=$('transferMapCaption'),engine=root.BlockshireSavePreview;
    if(!figure||!engine)return;
    try{
      const save=JSON.parse(raw),view=engine.plan(save,a.mapOptions);
      if(!view||!engine.paint(canvas,view,save,a.mapOptions))return;
      const totals=plural(view.housesTotal,'house')+' · '+plural(view.buildingsTotal,'structure');
      canvas.setAttribute('aria-label','Isometric preview of the incoming Overworld layout. '+totals+'. The gold marker is the town centre.');
      label.textContent='Overworld · '+totals+(view.clipped?' · Central area shown':view.simplified?' · Roads simplified':'');
      figure.hidden=false;
    }catch{figure.hidden=true}
  }
  function receive(a,paste=''){
    draw(a,'Paste a save code',
      '<p>Paste a Blockshire code from your other device. Checking it doesn’t change your current village.</p>'+
      '<section id="transferPreview" class="transfer-preview" hidden><b>Incoming village</b><p id="transferIncomingSummary"></p><figure class=\"transfer-map\" id=\"transferMap\" hidden><canvas id=\"transferMapCanvas\" role=\"img\"></canvas><figcaption id=\"transferMapCaption\"></figcaption></figure></section>' +
      '<label for="savePasteCode">Code to receive</label><textarea class="transfer-code" id="savePasteCode" rows="4" dir="ltr" maxlength="'+(codec().limits.input+1)+'" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="transferStatus"></textarea>'+
      status,
      button('transferBack','‹ Back')+button('checkSaveCode','Check code','gold')+button('reviewSaveCode','Review replacement','gold'),
      paste?'#checkSaveCode':'#savePasteCode');
    const field=$('savePasteCode'),check=$('checkSaveCode'),review=$('reviewSaveCode'),preview=$('transferPreview');
    field.value=paste;
    let pending=null,busy=false;
    function update(){
      check.hidden=Boolean(pending);check.disabled=busy||!field.value.trim();
      preview.hidden=!pending;review.hidden=!pending;
    }
    function invalidate(){
      pending=null;$('transferMap').hidden=true;field.removeAttribute('aria-invalid');announce('');update();
    }
    field.addEventListener('input',invalidate);
    field.addEventListener('paste',e=>{
      const text=e.clipboardData?.getData('text');
      if(typeof text!=='string'||field.value.length-(field.selectionEnd-field.selectionStart)+text.length<=codec().limits.input)return;
      e.preventDefault();invalidate();field.setAttribute('aria-invalid','true');
      announce(codec().messages.tooLarge,true);
    });
    $('transferBack').onclick=()=>home(a);
    check.onclick=async()=>{
      if(busy||!active(field)||!field.value.trim())return;
      invalidate();
      const text=field.value;
      busy=true;field.readOnly=true;announce('Checking the code…');update();
      try{
        const decoded=await codec().decode(text,a.rules);
        if(!active(field)||field.value!==text)return;
        pending={...decoded,text};
        $('transferIncomingSummary').textContent=summary(decoded.summary);renderMap(a,decoded.raw);announce('Code checked. Review the replacement before continuing.');
      }catch(e){
        if(active(field)&&field.value===text){field.setAttribute('aria-invalid','true');announce(e.message,true);}
      }finally{
        busy=false;field.readOnly=false;update();
        if(active(field)&&pending)review.focus({preventScroll:true});
      }
    };
    review.onclick=()=>{
      if(!pending||!active(field)||field.value!==pending.text)return;
      let expected;
      try{expected=codec().snapshot(a.storage(),a.key)}catch(e){announce(e.message,true);return}
      const ready=pending;
      confirm(a,ready.raw,ready.summary,expected,{restore:false,cancel:()=>receive(a,ready.text)});
    };
    update();
  }
  function confirm(a,next,incoming,expected,{restore,cancel}){
    draw(a,restore?'Restore the backup?':'Replace your village?',
      '<div class="transfer-compare"><section class="transfer-preview"><b>Current village</b><p id="transferCurrentSummary"></p></section>'+
      '<section class="transfer-preview"><b>'+(restore?'Local backup':'Incoming village')+'</b><p id="transferIncomingSummary"></p></section></div>'+
      '<p>This replaces the active village. A separate local backup is kept. Close any other Blockshire tabs first.</p>'+status,
      button('cancelSaveTransfer','Cancel')+button('confirmSaveTransfer',restore?'Restore backup':'Replace village','danger'),'#cancelSaveTransfer');
    $('transferCurrentSummary').textContent=summary(codec().summary(a.current()));
    $('transferIncomingSummary').textContent=summary(incoming);
    $('cancelSaveTransfer').onclick=cancel;
    const apply=$('confirmSaveTransfer');
    apply.onclick=()=>{
      if(apply.disabled||!active(apply))return;
      apply.disabled=true;
      let previous;
      try{previous=JSON.stringify(a.current())}catch{
        announce('The current village could not be backed up. Nothing was replaced.',true);apply.disabled=false;return;
      }
      try{
        codec().replace(a.storage(),a.key,next,previous,expected,a.rules);
      }catch(e){
        announce(e.message,true);apply.disabled=false;return;
      }
      announce('Saved locally. Reopening the village…');
      a.reopen();
    };
  }
  function restore(a){
    try{
      const expected=codec().snapshot(a.storage(),a.key);
      if(!expected.backup)throw Error('There is no local transfer backup in this browser.');
      const incoming=codec().summary(codec().readLocalUndo(expected.backup,a.rules));
      confirm(a,expected.backup,incoming,expected,{restore:true,cancel:a.back});
    }catch(e){
      draw(a,'Transfer backup',status,button('transferBack','‹ Saved worlds'),'#transferBack');
      announce(e.message,true);$('transferBack').onclick=a.back;
    }
  }
  root.BlockshireSaveTransfer={open:home,restore,hasBackup:localBackup};
})(window);

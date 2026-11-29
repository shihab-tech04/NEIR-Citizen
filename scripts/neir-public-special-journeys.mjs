import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

const BASE=process.env.NEIR_BASE_URL || 'http://127.0.0.1:4567';
mkdirSync('acceptance-shots',{recursive:true});
const browser=await chromium.launch({headless:true});
const mobileNumber='01711223344';
const row={id:'9d45a4ca-11fd-4ff1-9c55-914d9cda1190',imei:'23456789012345',reason:'airmail',
  status:'Pending',arrivalDate:'2026-10-09',appliedAt:'2026-11-01T08:00:00Z',updatedAt:'2026-11-01T08:00:00Z',remarks:''};
const records=[];
const registerApi=async page=>{
  await page.route('**/functions/v1/neir-demo-login', async route=>{
    const data=route.request().postDataJSON();
    const valid=data.mobile===mobileNumber&&data.password==='test-password';
    await route.fulfill({status:valid?200:401,contentType:'application/json',
      body:JSON.stringify(valid?{mobile:mobileNumber,name:'Md. Zahid Hasan'}:{error:'Wrong credentials'})});
  });
  await page.route('**/functions/v1/neir-prototype-special', async route=>{
    const req=route.request().postDataJSON();
    let code=200,body={};
    if(req.action==='citizen_list'){
      assert.equal(req.mobile,mobileNumber,'citizen history requested by existing mobile');
      body={items:records.filter(r=>r.citizenMobile===req.mobile)};
    }else if(req.action==='lookup_imei_eligibility'){
      body={eligible:['990001234567899','990001234567907','990001234567915'].includes(req.imei)};
    }else if(req.action==='submit'){
      assert.equal(req.mobile,mobileNumber,'submit links IMEI to the logged-in citizen');
      assert(Array.isArray(req.files)&&req.files.length===1,'citizen sends the uploaded document, not merely checklist titles');
      assert.equal(req.files[0].type,req.reason==='gift'?'donorPassport':'commercialInvoice');
      assert.equal(req.files[0].name,req.reason==='gift'?'donor-passport.png':'invoice.png');
      assert.equal(req.files[0].mime,'image/png');
      assert.equal(Buffer.from(req.files[0].data,'base64').length,req.files[0].size,'exact submitted file bytes are preserved');
      const active=records.filter(r=>r.status!=='Accepted'&&r.citizenMobile===req.mobile);
      if(active.length>=20){code=409;body={error:'The limit is 20 active applications.'};}
      else{
        records.push({...row,id:String(records.length+1),citizenMobile:req.mobile,
          imei:req.imei,reason:req.reason,arrivalDate:req.arrivalDate});
        code=201;body={record:{id:String(records.length),imei:req.imei,status:'Pending'},
          message:'Special Registration submitted successfully.'};
      }
    } else body={error:'Unexpected operation'};
    await route.fulfill({status:code,contentType:'application/json',body:JSON.stringify(body)});
  });
};
const visible=async(loc,label)=>loc.waitFor({state:'visible',timeout:10000})
  .catch(e=>{throw Error(label+': '+e.message)});
const screenshot=(page,name)=>page.screenshot({path:'acceptance-shots/'+name+'.png',
  fullPage:true,animations:'disabled'});
const login=async page=>{
  const dialog=page.getByRole('dialog',{name:'Login',exact:true});
  await visible(dialog,'login dialog');
  await dialog.locator('#login-mobile').fill(mobileNumber);
  await dialog.locator('#login-password').fill('test-password');
  await dialog.getByRole('button',{name:'LOGIN'}).click();
};

try{
  const desktop=await browser.newPage({viewport:{width:1440,height:900}});
  await registerApi(desktop);
  await desktop.goto(BASE,{waitUntil:'networkidle'});
  await visible(desktop.getByRole('heading',{name:'National Equipment Identity Register (NEIR)'}),'home');
  await visible(desktop.locator('.neir-auth-login'),'signed-out Login');
  assert.equal(await desktop.getByRole('button',{name:'Citizen profile menu'}).count(),0);
  await screenshot(desktop,'01-signed-out-home');
  await desktop.locator('.neir-special-registration-section')
    .getByRole('button',{name:'Apply for Special Registration'}).click();
  const intro=desktop.getByRole('dialog',{name:'About Special Registration'});
  await visible(intro,'approved eligibility explanation before login');
  await visible(intro.getByText('What is Special Registration?'),'special registration explanation');
  await visible(intro.getByText('Who may need to apply?'),'eligibility information');
  assert.equal(await desktop.getByRole('dialog',{name:'Login',exact:true}).count(),0,
    'guest must not land directly on login');
  await intro.getByRole('button',{name:'Proceed to login'}).click();
  assert.equal(await desktop.getByText('Log in to apply for Special Registration').count(),0,
    'obsolete login notice must stay removed');
  await login(desktop);
  const success=desktop.getByRole('dialog',{name:'Special Registration login successful'});
  await visible(success,'explicit successful-login confirmation');
  await visible(success.getByText('You are ready to apply!'),'approved confirmation headline');
  await visible(success.locator('.neir-registration-success-mark'),'approved confirmation icon');
  assert.equal(await success.locator('.neir-registration-success-next').count(),0,
    'removed Next-step panel must not return to the approved success modal');
  await screenshot(desktop,'02-login-success-approved');
  assert.equal(await desktop.getByRole('dialog',{name:'Special Registration',exact:true}).count(),0,
    'form must wait for Proceed to special registration');
  await success.getByRole('button',{name:'Proceed to special registration'}).click();
  const wizard=desktop.getByRole('dialog',{name:'Special Registration',exact:true});
  await visible(wizard,'special registration after explicit success handoff');
  assert(await wizard.locator('#neir-v7-imei').isEditable(),
    'A new registration with no searched IMEI must keep the manual IMEI field editable');
  assert.equal(await wizard.locator('.neir-v7-reason-card').count(),3);
  assert.equal((await wizard.locator('.neir-v7-reason-fieldset legend').innerText()).trim().replace(/\s*\*$/,''),'How did you get this device?');
  assert.deepEqual(await wizard.locator('input[name="application-reason"]').evaluateAll(nodes=>nodes.map(n=>[n.value,n.getAttribute('aria-label')])),[
    ['airmail','Received by Post or Courier'],['gift','Received as a Gift from Family or Friends'],['foreign-tour','Purchased During Overseas Travel']]);
  await desktop.evaluate(() => document.fonts.ready);
  const labelLines = await wizard.locator('.neir-v7-reason-copy strong').evaluateAll(nodes => nodes.map(node => Math.round(node.getBoundingClientRect().height / parseFloat(getComputedStyle(node).lineHeight))));
  assert.deepEqual(labelLines,[2,2,2],'desktop acquisition labels occupy two lines each');
  const segmentedImei = wizard.locator('#neir-v7-imei');
  const digitSlots = wizard.locator('.neir-ui-digit-slot');
  assert.equal(await digitSlots.count(),15,'IMEI exposes fifteen visual digit boxes');
  assert.equal(await wizard.locator('.neir-ui-digit-native').count(),1,'single accessible input, not fifteen tab stops');
  assert.equal(await segmentedImei.getAttribute('inputmode'),'numeric');
  await segmentedImei.pressSequentially('1234567890123');
  assert.equal(await segmentedImei.inputValue(),'1234567890123');
  assert.equal(await digitSlots.nth(12).innerText(),'3');
  assert(await wizard.getByRole('radio',{name:'Received as a Gift from Family or Friends'}).isDisabled(),'13 digits still invalid');
  await segmentedImei.press('4');
  assert(await wizard.getByRole('radio',{name:'Received as a Gift from Family or Friends'}).isEnabled(),'14 digits still valid');
  await segmentedImei.press('5');
  assert.equal(await digitSlots.nth(14).innerText(),'5');
  await segmentedImei.press('Backspace');
  assert.equal(await segmentedImei.inputValue(),'12345678901234');
  await segmentedImei.press('ControlOrMeta+A');
  await segmentedImei.evaluate(el => {
    const data = new DataTransfer(); data.setData('text/plain','23456-78901 2345');
    el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));
  });
  assert.equal(await segmentedImei.inputValue(),'23456789012345','formatted paste preserves all digits');
  await segmentedImei.press('Home');
  await segmentedImei.press('Shift+ArrowRight');
  await segmentedImei.press('9');
  assert.equal(await segmentedImei.inputValue(),'93456789012345','keyboard can edit an individual digit');
  const thirdBox = await digitSlots.nth(2).boundingBox();
  assert(thirdBox);
  await desktop.mouse.click(thirdBox.x+thirdBox.width/2,thirdBox.y+thirdBox.height/2);
  await segmentedImei.press('8');
  assert.equal(await segmentedImei.inputValue(),'93856789012345','clicking a digit selects it for replacement');
  await screenshot(desktop,'02-segmented-imei');
  await wizard.locator('#neir-v7-imei').fill('23456789012345');
  await wizard.getByRole('radio',{name:'Received by Post or Courier'}).check();
  await wizard.locator('#neir-v7-arrival').fill('2026-10-09');
  assert.deepEqual(await wizard.locator('input[type=file]').evaluateAll(nodes=>nodes.map(n=>[n.id,n.getAttribute('aria-required')])),[
    ['neir-v7-file-commercialInvoice','true'],['neir-v7-file-courierBill','false']]);
  await visible(wizard.getByText('Online Purchase Document',{exact:false}).first(),'mandatory online purchase label');
  assert(await wizard.getByRole('button',{name:'Submit'}).isDisabled(),'online purchase document remains mandatory');
  const png=Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000b49444154789c636000020000050001a5f645400000000049454e44ae426082','hex');
  await wizard.locator('#neir-v7-file-commercialInvoice').setInputFiles({
    name:'invoice.png',mimeType:'image/png',buffer:png});
  await wizard.getByRole('button',{name:'Submit'}).click();
  await visible(desktop.getByRole('status').filter({hasText:'Special Registration submitted'}),'success');
  assert.equal(records.length,1);
  await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
  await desktop.getByRole('button',{name:'My Profile'}).click();
  await visible(desktop.getByRole('heading',{name:/Special Registration applications/}),'profile list');
  await visible(desktop.locator('.neir-special-table').getByText('23456789012345'),'IMEI row');
  await visible(desktop.getByText('1/20 applications in use · 19 available'),'quota count');
  assert.equal(await desktop.locator('.neir-profile-search-outcome').count(),0,
    'Profile must not display an IMEI result or placeholder before search');
  await visible(desktop.getByRole('button',{name:'Apply for Special Registration'}),'profile application entry');
  const profileOverview=desktop.locator('.neir-profile-overview');
  const identityCard=profileOverview.locator('.neir-profile-identity');
  const registrationCard=profileOverview.locator('.neir-profile-registration-card');
  await visible(identityCard,'desktop profile card');
  await visible(registrationCard,'desktop Special Registration card');
  assert.equal(await identityCard.getByRole('button',{name:'Apply for Special Registration'}).count(),0,
    'The Apply action belongs only in the registration card');
  await visible(identityCard.getByRole('button',{name:'Edit Profile Informations'}),'profile Edit action');
  await visible(registrationCard.getByRole('button',{name:'Apply for Special Registration'}),'registration Apply action');
  await visible(registrationCard.getByText('19 of 20 application slots available'),'live card quota');
  const leftCard=await identityCard.boundingBox(),rightCard=await registrationCard.boundingBox();
  assert(leftCard&&rightCard&&Math.abs(leftCard.y-rightCard.y)<3&&rightCard.x>leftCard.x+leftCard.width,
    'Desktop profile and registration cards must appear side-by-side');
  assert(Math.abs(leftCard.height-rightCard.height)<3,
    'Desktop profile and registration cards must share the same row height');
  assert(Math.abs(leftCard.width-rightCard.width)<3,
    'Profile and registration cards must each occupy half the top row');
  const editBox=await identityCard.getByRole('button',{name:'Edit Profile Informations'}).boundingBox();
  const applyBox=await registrationCard.getByRole('button',{name:'Apply for Special Registration'}).boundingBox();
  assert(editBox&&applyBox&&Math.abs(editBox.width-applyBox.width)<3 &&
    Math.abs(editBox.height-applyBox.height)<3,
    'Both overview buttons must match in height and width');
  assert.equal(await desktop.getByRole('button',{name:'Mark as Stolen'}).count(),0,
    'Removed Mark as Stolen action must not appear on the profile');
  await desktop.locator('#neir-profile-imei-search').fill('12345678901234');
  assert.equal(await desktop.locator('.neir-profile-search-outcome').count(),0,
    'Typing alone must not show a device result');
  await desktop.getByRole('button',{name:'Search device'}).click();
  await visible(desktop.locator('.neir-profile-device-result'),'searched device details');
  await desktop.getByRole('button',{name:'View details'}).click();
  const deviceDialog=desktop.getByRole('dialog',{name:'IMEI details'});
  await visible(deviceDialog,'shared IMEI details dialog');
  await visible(deviceDialog.getByText('Registration status'),'IMEI status detail');
  assert.equal(await deviceDialog.locator('.neir-profile-detail-grid').count(),1,
    'IMEI details use a structured information grid');
  await deviceDialog.getByRole('button',{name:'Close dialog'}).click();
  // Reuse the approved Device Information card and Special Registration modal.
  await desktop.locator('#neir-profile-imei-search').fill('990001234567899');
  await desktop.getByRole('button',{name:'Search device'}).click();
  const eligibleResult=desktop.locator('.neir-profile-device-result');
  await visible(eligibleResult.getByText('Eligible for Special Registration',{exact:true}),'eligible device status');
  await visible(eligibleResult.getByText('This device is eligible for Special Registration. Apply to proceed with verification.'),'eligible guidance');
  await eligibleResult.getByRole('button',{name:'Apply for Special Registration'}).click();
  const eligibleWizard=desktop.getByRole('dialog',{name:'Special Registration',exact:true});
  await visible(eligibleWizard,'approved prefilled Special Registration form');
  assert.equal(await eligibleWizard.locator('#neir-v7-imei').inputValue(),'990001234567899',
    'Search-to-Apply must preserve the exact 15-digit IMEI');
  assert(!(await eligibleWizard.locator('#neir-v7-imei').isEditable()),
    'IMEI coming from a successful device search must be read only');
  assert(await eligibleWizard.locator('#neir-v7-imei').evaluate(input => input.hasAttribute('readonly')),
    'The readonly HTML attribute must reach the native input');
  await eligibleWizard.locator('#neir-v7-imei').focus();
  await eligibleWizard.locator('#neir-v7-imei').press('ControlOrMeta+A');
  await eligibleWizard.locator('#neir-v7-imei').press('Backspace');
  assert.equal(await eligibleWizard.locator('#neir-v7-imei').inputValue(),'990001234567899',
    'Keyboard editing must not change the prefilled IMEI');
  await screenshot(desktop,'02-eligible-imei-prefilled');
  await eligibleWizard.getByRole('button',{name:'Close special registration'}).click();
  await desktop.locator('#neir-profile-imei-search').fill('990001234567923');
  await desktop.getByRole('button',{name:'Search device'}).click();
  await visible(desktop.locator('.neir-profile-no-match'),'unknown IMEI does not become eligible');
  assert.equal(await desktop.getByText('Eligible for Special Registration',{exact:true}).count(),0,
    'Unlisted IMEIs must not be classified as eligible');
  await desktop.locator('#neir-profile-imei-search').fill('12345678901234');
  await desktop.getByRole('button',{name:'Search device'}).click();
  await visible(desktop.locator('.neir-profile-device-result').getByText('Registered',{exact:true}),
    'existing registered handset status preserved');
  await desktop.locator('.neir-special-table').getByRole('button',{name:'Details'}).first().click();
  const appDialog=desktop.getByRole('dialog',{name:'Special Registration details'});
  await visible(appDialog,'Special Registration details');
  await visible(appDialog.getByText('Application reference'),'registration reference');
  assert.equal(await appDialog.locator('.neir-profile-detail-grid').count(),1);
  await appDialog.getByRole('button',{name:'Close dialog'}).click();
  await screenshot(desktop,'02-profile-one-application');

  await desktop.locator('.neir-language-select select').selectOption('bn');
  await registrationCard.getByRole('button',{name:'বিশেষ নিবন্ধনের আবেদন',exact:true}).click();
  const bnWizard=desktop.getByRole('dialog',{name:'বিশেষ নিবন্ধন',exact:true});
  await visible(bnWizard,'Bengali acquisition modal');
  assert.equal((await bnWizard.locator('.neir-v7-reason-fieldset legend').innerText()).trim().replace(/\s*\*$/,''),'ডিভাইসটি কীভাবে পেয়েছেন?');
  assert.deepEqual(await bnWizard.locator('input[name="application-reason"]').evaluateAll(nodes=>nodes.map(n=>[n.value,n.getAttribute('aria-label')])),[
    ['airmail','ডাক বা কুরিয়ারের মাধ্যমে পেয়েছি'],['gift','পরিবার বা বন্ধুদের কাছ থেকে উপহার পেয়েছি'],['foreign-tour','বিদেশ ভ্রমণের সময় কিনেছি']]);
  await bnWizard.locator('#neir-v7-imei').fill('23456789012345');
  await bnWizard.getByRole('radio',{name:'ডাক বা কুরিয়ারের মাধ্যমে পেয়েছি'}).check();
  assert(await bnWizard.locator('input[value="airmail"]').isChecked());
  await visible(bnWizard.getByRole('heading',{name:'ক্রয়ের তথ্য'}),'Bengali declaration fields');
  assert.equal(await bnWizard.locator('input[type=file]').count(),0);
  await screenshot(desktop,'02-bengali-acquisition');
  await bnWizard.getByRole('button',{name:'Close special registration'}).click();
  await desktop.locator('.neir-language-select select').selectOption('en');

  // Direct profile Apply is a declaration preview, not a registry write.
  for (const [method, fields] of [
    ['Received by Post or Courier',{country:'IN',seller:'amazon',reference:'TEST-ORDER-123',date:'2026-10-09'}],
    ['Received as a Gift from Family or Friends',{relationship:'friend',country:'BD',reference:'TEST-PASSPORT-123',date:'2026-10-09',purpose:'personal'}],
    ['Purchased During Overseas Travel',{reference:'TEST-PASSPORT-456',country:'MY',date:'2026-10-09',port:'dhaka'}]
  ]) {
    await registrationCard.getByRole('button',{name:'Apply for Special Registration'}).click();
    await visible(wizard,'parallel declaration preview');
    assert(await wizard.evaluate(el=>el.classList.contains('neir-declaration-dialog')));
    assert.equal(await wizard.locator('input[type=file]').count(),0);
    await wizard.locator('#neir-v7-imei').fill('23456789012346');
    await wizard.getByRole('radio',{name:method}).check();
    assert.equal(await wizard.locator('[id^="neir-declaration-"]:is(input,select)').count(),Object.keys(fields).length);
    assert.equal(await wizard.locator('#neir-declaration-customs').count(),0,'customs field is absent for every acquisition method');
    for(const [key,value] of Object.entries(fields)){
      const control=wizard.locator('#neir-declaration-'+key);
      if(await control.evaluate(e=>e.tagName==='SELECT'))await control.selectOption(value);else await control.fill(value);
    }
    assert(await wizard.getByRole('button',{name:'Review',exact:true}).isDisabled(),'declaration is mandatory');
    await wizard.getByRole('checkbox').check();
    await wizard.getByRole('button',{name:'Review',exact:true}).click();
    await visible(wizard.getByRole('heading',{name:'Review your declaration'}),'review step');
    assert.equal(await wizard.getByText('Customs clearance status',{exact:true}).count(),0,'customs field is absent from review');
    await wizard.getByRole('button',{name:'Edit',exact:true}).click();
    assert.equal(await wizard.locator('#neir-declaration-reference').inputValue(),fields.reference);
    await screenshot(desktop,'declaration-'+method.split(' ')[0]+'-'+fields.reference);
    await wizard.getByRole('button',{name:'Review',exact:true}).click();
    await wizard.getByRole('button',{name:'Complete preview',exact:true}).click();
    await visible(wizard.getByText('Declaration preview completed'),'preview completion');
    assert.equal(records.length,1,'no synthetic preview submission in shared history');
    await wizard.getByRole('button',{name:'Done',exact:true}).click();
  }
  // Verify the new Gift rules and actual mock request payload without adding any production record.
  await desktop.locator('.neir-main-navigation').getByRole('button',{name:'Home',exact:true}).click();
  await desktop.locator('.neir-special-registration-section').getByRole('button',{name:'Apply for Special Registration'}).click();
  await visible(wizard,'gift registration');
  await wizard.locator('#neir-v7-imei').fill('23456789012346');
  await wizard.getByRole('radio',{name:'Received as a Gift from Family or Friends'}).check();
  await wizard.locator('#neir-v7-arrival').fill('2026-10-09');
  assert.deepEqual(await wizard.locator('input[type=file]').evaluateAll(nodes=>nodes.map(n=>[n.id,n.getAttribute('aria-required')])),[
    ['neir-v7-file-donorPassport','true'],['neir-v7-file-donorArrivalSeal','false']]);
  await wizard.locator('#neir-v7-file-donorArrivalSeal').setInputFiles({name:'arrival.png',mimeType:'image/png',buffer:png});
  assert(await wizard.getByRole('button',{name:'Submit'}).isDisabled(),'optional seal cannot replace donor passport');
  await wizard.locator('#neir-v7-file-donorPassport').setInputFiles({name:'donor-passport.png',mimeType:'image/png',buffer:png});
  assert(await wizard.getByRole('button',{name:'Submit'}).isEnabled(),'both attachments accepted');
  await wizard.getByRole('button',{name:'Remove Passport Arrival Date Seal (Donor)'}).click();
  assert(await wizard.getByRole('button',{name:'Submit'}).isEnabled(),'optional seal may be removed');
  await screenshot(desktop,'02-gift-passport-only');
  await wizard.getByRole('button',{name:'Submit'}).click();
  await visible(desktop.getByRole('status').filter({hasText:'Special Registration submitted'}),'gift submitted without optional seal');
  assert.equal(records.length,2);
  assert.equal(records[1].reason,'gift');
  records.pop(); // Only remove the isolated mock record; preserve existing quota fixtures.
  await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
  await desktop.getByRole('button',{name:'My Profile'}).click();
  records[0].status='Accepted';
  await desktop.getByRole('button',{name:'Refresh status'}).click();
  await visible(desktop.getByText('0/20 applications in use · 20 available'),'accepted frees slot');
  assert.equal(await desktop.locator('.neir-special-table').getByText('23456789012345').count(),1,
    'accepted applications remain in history');
  for(let n=0;n<20;n++)records.push({...row,id:String(n+100),imei:String(78000000000000+n),
    citizenMobile:mobileNumber,status:'Rejected'});
  await desktop.getByRole('button',{name:'Refresh status'}).click();
  await visible(desktop.getByText('20/20 applications in use · 0 available'),'limit reached');
  await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
  await desktop.getByRole('button',{name:'Logout'}).click();
  await visible(desktop.locator('.neir-auth-login'),'Logout returns to guest');
  assert.equal(await desktop.getByRole('heading',{name:'Search your device info'}).count(),0);

  const mobile=await browser.newPage({viewport:{width:320,height:740},isMobile:true});
  await registerApi(mobile);
  await mobile.goto(BASE,{waitUntil:'networkidle'});
  await visible(mobile.locator('.neir-source-mobile-login').filter({hasText:'Login'}),'mobile guest login');
  await mobile.locator('.neir-source-mobile-login').filter({hasText:'Login'}).click();
  await login(mobile);
  await visible(mobile.getByRole('heading',{name:'Search your device info'}),'mobile profile');
  const mobileOverview=mobile.locator('.neir-profile-overview');
  const mobileLeft=await mobileOverview.locator('.neir-profile-identity').boundingBox();
  const mobileRight=await mobileOverview.locator('.neir-profile-registration-card').boundingBox();
  assert(mobileLeft&&mobileRight&&mobileRight.y>=mobileLeft.y+mobileLeft.height,
    '320px mobile overview must stack profile above registration without overlap');
  await visible(mobileOverview.getByRole('button',{name:'Apply for Special Registration'}),'mobile Apply action');
  await visible(mobileOverview.getByRole('button',{name:'Edit Profile Informations'}),'mobile Edit action');
  const mobileCards=mobile.locator('.neir-special-applications .neir-special-mobile-card');
  assert(await mobileCards.count()>0,'Small display must use Special Registration cards');
  assert(await mobile.locator('.neir-special-applications .neir-ui-table-scroll--desktop').isHidden(),
    'Desktop table must not clip or appear within the mobile viewport');
  await visible(mobileCards.first().getByText('Device IMEI'),'mobile record heading');
  await visible(mobileCards.first().getByText('Applied on'),'mobile record date');
  await mobileCards.first().getByRole('button',{name:'Details'}).click();
  await visible(mobile.getByRole('dialog',{name:'Special Registration details'}),'mobile card details');
  await mobile.getByRole('dialog',{name:'Special Registration details'}).getByRole('button',{name:'Close dialog'}).click();
  const geometry=await mobile.evaluate(()=>({w:innerWidth,scroll:document.documentElement.scrollWidth}));
  assert(geometry.scroll<=geometry.w+4,'mobile overflow: '+JSON.stringify(geometry));
  await screenshot(mobile,'03-mobile-profile-and-quota');
  // Reopen the mock registration quota only after the limit regression was verified.
  records[1].status='Accepted';
  await mobile.getByRole('button',{name:'Refresh status'}).click();
  await visible(mobile.getByText('19/20 applications in use · 1 available'),'mock slot released');
  await mobileOverview.getByRole('button',{name:'Apply for Special Registration'}).click();
  const mobileWizard=mobile.getByRole('dialog',{name:'Special Registration',exact:true});
  await visible(mobileWizard,'segmented mobile IMEI modal');
  const mobileDigits=mobileWizard.locator('.neir-ui-digit-slot');
  assert.equal(await mobileDigits.count(),15);
  // Measure the settled dialog, not fractional intermediate coordinates during its entrance animation.
  await mobileWizard.evaluate(async el => {
    await Promise.all(el.getAnimations({subtree:true}).filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime)).map(animation => animation.finished.catch(() => {})));
  });
  const digitGeometry=await mobileDigits.evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,height:r.height}}));
  assert(digitGeometry.every(r=>r.left>=0 && r.right<=321 && r.height>=44),'all digits fit the narrow mobile viewport: '+JSON.stringify(digitGeometry));
  assert.equal(new Set(digitGeometry.map(r=>Math.round(r.top))).size,2,'mobile digits use two rows');
  await mobileWizard.locator('#neir-v7-imei').fill('23456789012345');
  assert.equal(await mobileDigits.nth(13).innerText(),'5');
  await screenshot(mobile,'04-mobile-segmented-imei');
  await mobileWizard.getByRole('button',{name:'Close special registration'}).click();
  console.log('PASS approved guest intro → login → success → registration, signed-out desktop/mobile, SQL-synced citizen submissions/list, 20 slot cap, accepted release, logout');
}finally{
  await browser.close();
}

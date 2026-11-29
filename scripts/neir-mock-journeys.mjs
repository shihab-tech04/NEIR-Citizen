import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const BASE=process.env.NEIR_BASE_URL || 'http://127.0.0.1:4567';
mkdirSync('acceptance-shots',{recursive:true});
const browser=await chromium.launch({headless:true});
const record=[];
const check=async (name,fn)=>{
  try{await fn();record.push({name,status:'PASS'});console.log('PASS',name)}
  catch(err){record.push({name,status:'FAIL',error:String(err)});console.error('FAIL',name,err);throw err}
};
async function snap(page,name){await page.screenshot({path:'acceptance-shots/'+name+'.png',fullPage:true,animations:'disabled'})}
async function expectVisible(locator,what){try{await locator.waitFor({state:'visible',timeout:6000})}catch(e){throw new Error(what+' should be visible: '+String(e))}}
async function noOverflow(page,width){
  const m=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,inner:window.innerWidth}));
  assert(m.scroll<=width+3,JSON.stringify(m));
}
const desktopContext=await browser.newContext({viewport:{width:1918,height:924}});
let desktop=await desktopContext.newPage();
try{
  await check('Home source structure and imagery',async()=>{
    await desktop.goto(BASE,{waitUntil:'networkidle'});
    await expectVisible(desktop.getByRole('heading',{name:'National Equipment Identity Register (NEIR)'}),'homepage heading');
    assert.equal(await desktop.locator('.neir-source-step-card').count(),6);
    await expectVisible(desktop.locator('.neir-special-registration-section'),'public Special Registration guide');
    await desktop.locator('.neir-special-registration-section button').click();
    const introduction=desktop.getByRole('dialog',{name:'About Special Registration'});
    await expectVisible(introduction,'guest sees eligibility explanation before login');
    await expectVisible(introduction.getByText('Who may need to apply?'),'eligibility explained');
    await expectVisible(introduction.getByText('You must log in to your account',{exact:false}),'login required');
    await introduction.getByRole('button',{name:'Close dialog'}).click();
    const failed=await desktop.locator('.neir-logo-wrap img, .neir-source-hero-media img, .neir-source-step-card img').evaluateAll(images=>images.filter(x=>!x.complete||x.naturalWidth===0).map(x=>x.src));
    assert.deepEqual(failed,[]);
    await snap(desktop,'01-home-desktop');
  });
  await check('Source FAQ category layouts and recovered About NEIR answers',async()=>{
    const tabs=desktop.getByRole('tab');
    await tabs.filter({hasText:'Registration'}).click();
    await expectVisible(desktop.getByRole('heading',{name:'Understanding Special Registration'}),'registration FAQ group');
    await desktop.getByRole('button',{name:'What is special registration?'}).click();
    await expectVisible(desktop.getByText('This applies to devices that do not fall under the standard registration process',{exact:false}),'source Registration answer');
    await snap(desktop,'01b-faq-registration');
    await tabs.filter({hasText:'Account & Help'}).click();
    await expectVisible(desktop.getByRole('heading',{name:'OTP & Login Issues'}),'account FAQ group');
    await desktop.getByRole('button',{name:'How do I create a NEIR account?'}).click();
    await expectVisible(desktop.getByText('To create a NEIR account:',{exact:false}),'source Account answer');
    await snap(desktop,'01c-faq-account-help');
    await tabs.filter({hasText:'About NEIR'}).click();
    await expectVisible(desktop.getByRole('heading',{name:'Privacy & Security'}),'About NEIR groups');
    await desktop.getByRole('button',{name:'What is NEIR?'}).click();
    await expectVisible(desktop.getByText('NEIR (National Equipment Identity Register) is a centralized system managed by BTRC',{exact:false}),'source-backed About answer');
    await snap(desktop,'01d-faq-about-neir');
    await tabs.filter({hasText:'IMEI Check'}).click();
  });
  await check('User Guides registration, reset, images and platform states',async()=>{
    await desktop.locator('.neir-main-navigation button').nth(1).click();
    assert.equal(new URL(desktop.url()).pathname,'/user-guides');
    await expectVisible(desktop.getByRole('heading',{name:'User Guide of NEIR'}),'guide heading');
    assert.equal(await desktop.locator('article').count(),4);
    await snap(desktop,'02-guides-registration');
    await desktop.getByRole('button',{name:'Password Reset',exact:true}).click();
    assert.equal(await desktop.locator('article').count(),5);
    await desktop.locator('img[src$="pwd-guide-web-full-process.png"]').evaluate(e=>e.decode());
    await snap(desktop,'03-guides-password-reset');
    await desktop.getByRole('tab',{name:'Mobile'}).click();
    assert.equal(await desktop.locator('article').count(),5);
    await desktop.getByRole('button',{name:'Account Registration',exact:true}).click();
    await desktop.getByRole('tab',{name:'Mobile'}).click();
    assert.equal(await desktop.locator('article').count(),5);
    await desktop.locator('img[src$="acc-guide-mobile-full-process.png"]').evaluate(e=>e.decode());
    await snap(desktop,'04-guides-mobile-tab');
    await desktop.reload({waitUntil:'networkidle'});
    await expectVisible(desktop.getByRole('heading',{name:'User Guide of NEIR'}),'guide deep link on refresh');
    await desktop.goBack({waitUntil:'networkidle'});
  });
  await check('Contact Us demo submit, retrieve and history navigation',async()=>{
    await desktop.locator('.neir-original-footer button').click();
    assert.equal(new URL(desktop.url()).pathname,'/contact-us');
    await expectVisible(desktop.getByRole('heading',{name:"We're here to help!"}),'contact heading');
    await snap(desktop,'05-contact-submit');
    await desktop.getByPlaceholder('Enter your full name').fill('Demo Citizen');
    await desktop.getByPlaceholder('Mobile Number (01XXXXXXXXX)').fill('01712345678');
    await desktop.getByPlaceholder('Enter your email').fill('demo@example.invalid');
    await desktop.getByRole('combobox',{name:'Choose Purpose Type'}).selectOption('Demo inquiry');
    await desktop.getByPlaceholder('Tell us more about the issue you are facing').fill('Mock query for presentation');
    await desktop.getByRole('button',{name:'Submit',exact:true}).click();
    await expectVisible(desktop.getByRole('status').filter({hasText:'Demo query created'}),'demo status');
    await desktop.getByRole('button',{name:/Check Query Status/,exact:true}).first().click();
    await desktop.locator('form').getByRole('button',{name:'Check Query Status',exact:true}).click();
    await expectVisible(desktop.getByRole('status').filter({hasText:'Demo query found:'}),'demo ticket lookup');
    await snap(desktop,'06-contact-query-status');
  });
  await check('Login modal enforces two Supabase-backed demo accounts',async()=>{
    await desktop.locator('.neir-main-navigation button').first().click();
    await desktop.locator('.neir-special-registration-button').click();
    const eligibility=desktop.getByRole('dialog',{name:'About Special Registration'});
    await expectVisible(eligibility.getByText('What is Special Registration?'),'guest explainer');
    assert(await eligibility.getByRole('button',{name:'Proceed to login'}).evaluate(el=>Math.abs(el.getBoundingClientRect().width-el.parentElement.getBoundingClientRect().width)<2),'guest login CTA fills modal footer');
    await eligibility.getByRole('button',{name:'Proceed to login'}).click();
    const dialog=desktop.getByRole('dialog',{name:'Login'});
    await expectVisible(dialog,'login modal');
    assert.equal(await dialog.getByText('Log in to apply for Special Registration').count(),0,'duplicate login banner removed');
    await snap(desktop,'07-login');
    await dialog.getByRole('button',{name:/^login$/i}).click();
    await expectVisible(dialog.getByText('Mobile number is required'),'empty mobile validation');
    await expectVisible(dialog.getByText('Password is required'),'empty password validation');
    await dialog.locator('#login-mobile').fill('01712345678');
    await dialog.locator('#login-password').fill('123456');
    await dialog.getByRole('button',{name:/^login$/i}).click();
    await expectVisible(dialog.getByRole('alert').filter({hasText:'Incorrect mobile number or password.'}),'unknown mobile rejection');
    assert.equal(new URL(desktop.url()).pathname,'/');
    await dialog.locator('#login-mobile').fill('01613961501');
    await dialog.locator('#login-password').fill('wrong-password');
    await dialog.getByRole('button',{name:/^login$/i}).click();
    await expectVisible(dialog.getByRole('alert').filter({hasText:'Incorrect mobile number or password.'}),'wrong password rejection');
    await dialog.locator('#login-password').fill('123456');
    await dialog.getByRole('button',{name:/^login$/i}).click();
    const success=desktop.getByRole('dialog',{name:'Special Registration login successful'});
    await expectVisible(success,'successful login offers explicit registration handoff');
    await expectVisible(success.getByRole('heading',{name:'You are ready to apply!'}),'distinct successful login heading');
    assert.equal(await success.locator('.neir-registration-success-mark').count(),1,'successful login has confirmation icon');
    assert.equal(await success.locator('.neir-registration-success-next').count(),0,'obsolete next-step information panel is removed');
    assert.equal(await success.getByText('Next: Enter your device IMEI and how you received it').count(),0,'obsolete next-step copy is absent');
    assert(await success.getByRole('button',{name:'Proceed to special registration'}).evaluate(el=>Math.abs(el.getBoundingClientRect().width-el.parentElement.getBoundingClientRect().width)<2),'next CTA fills modal footer');
    assert.equal(await desktop.getByRole('dialog',{name:'Special Registration',exact:true}).count(),0,'form waits for explicit action');
    await success.getByRole('button',{name:'Proceed to special registration'}).click();
    const resumedWizard=desktop.getByRole('dialog',{name:'Special Registration'});
    await expectVisible(resumedWizard,'user explicitly starts Special Registration');
    assert.equal(new URL(desktop.url()).pathname,'/');
    assert.equal(await resumedWizard.locator('#neir-v7-imei').inputValue(),'');
    assert.equal(await resumedWizard.locator('#neir-v7-arrival').count(),0,'arrival must wait for Continue');
    await resumedWizard.getByRole('button',{name:'Close special registration'}).click();
    await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
    await desktop.getByRole('button',{name:'My Profile'}).click();
    await expectVisible(desktop.locator('.neir-profile-identity'),'profile identity card');
    await expectVisible(desktop.getByRole('heading',{name:'Your device information will appear here'}),'empty state before IMEI search');
    assert.equal(await desktop.locator('.neir-profile-device-result').count(),0,'no prefilled device results');
    assert.equal(new URL(desktop.url()).pathname,'/dashboard');
    await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
    await expectVisible(desktop.locator('.neir-profile-name').filter({hasText:'Test Citizen 1'}),'first test identity');
    const saved=await desktop.evaluate(()=>localStorage.getItem('neir-citizen-demo-session-v1'));
    assert(saved,'successful demo login must be remembered');
    assert.equal(JSON.parse(saved).mobile,'01613961501');
    assert(!saved.includes('123456')&&!saved.includes('password')&&!saved.includes('nid'),'saved state must not contain credentials or NID');
    await desktop.reload({waitUntil:'networkidle'});
    await expectVisible(desktop.locator('.neir-profile-identity'),'session survives refresh on profile');
    assert.equal(new URL(desktop.url()).pathname,'/dashboard','dashboard deep link survives refresh');
    const browserRestartState=await desktop.context().storageState();
    const restarted=await browser.newContext({viewport:{width:1300,height:850},storageState:browserRestartState});
    const restartedPage=await restarted.newPage();
    await restartedPage.goto(BASE,{waitUntil:'networkidle'});
    await expectVisible(restartedPage.locator('.neir-special-registration-section'),'session survives browser restart with retained storage');
    assert.equal(await restartedPage.locator('.neir-auth-login').count(),0,'restored session should not display login button');
    await restarted.close();
    const secondTab=await desktop.context().newPage();
    await secondTab.goto(BASE,{waitUntil:'networkidle'});
    await expectVisible(secondTab.locator('.neir-special-registration-section'),'signed in across tabs');
    await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
    await desktop.getByRole('button',{name:'Logout'}).click();
    assert.equal(await desktop.evaluate(()=>localStorage.getItem('neir-citizen-demo-session-v1')),null,'logout must clear saved identity');
    await expectVisible(secondTab.locator('.neir-special-registration-section'),'guide remains public after logout');
    await expectVisible(secondTab.locator('.neir-auth-login'),'logout propagates to other tabs');
    await secondTab.close();
    await desktop.reload({waitUntil:'networkidle'});
    await expectVisible(desktop.locator('.neir-auth-login'),'logout persists through refresh');
    await desktop.locator('.neir-auth-login').click();
    const secondDialog=desktop.getByRole('dialog',{name:'Login'});
    await secondDialog.locator('#login-mobile').fill('01673961501');
    await secondDialog.locator('#login-password').fill('123456');
    await secondDialog.getByRole('button',{name:/^login$/i}).click();
    await desktop.waitForURL('**/dashboard',{timeout:12000});
    assert.equal(new URL(desktop.url()).pathname,'/dashboard');
    await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
    await expectVisible(desktop.locator('.neir-profile-name').filter({hasText:'Test Citizen 2'}),'second test identity');
    await desktop.reload({waitUntil:'networkidle'});
    await expectVisible(desktop.locator('.neir-profile-identity'),'second test citizen survives refresh');
    const restoredName=await desktop.evaluate(()=>JSON.parse(localStorage.getItem('neir-citizen-demo-session-v1')||'{}').name);
    assert.equal(restoredName,'Test Citizen 2');
    await snap(desktop,'08-dashboard');
  });
  await check('My Profile: search-first details and existing local actions',async()=>{
    await expectVisible(desktop.getByRole('img',{name:'Profile photo placeholder'}),'profile image placeholder');
    await expectVisible(desktop.locator('.neir-profile-identity h1'),'profile account name');
    await expectVisible(desktop.getByRole('heading',{name:'Search your device info'}),'search title');
    await expectVisible(desktop.getByRole('heading',{name:'Your device information will appear here'}),'empty by default');
    const form=desktop.getByRole('search');
    await snap(desktop,'09-my-profile-empty');
    await form.getByLabel('Device IMEI number').fill('49115420325851');
    await form.getByRole('button',{name:'Search device'}).click();
    await expectVisible(desktop.locator('.neir-profile-status').getByText('Registered'),'matching reference status');
    assert.equal(await desktop.locator('.neir-profile-device-result').getByRole('button',{name:'Apply for Special Registration'}).count(),0,'registered records do not register again');
    await desktop.locator('.neir-profile-device-result').getByRole('button',{name:'View details'}).click();
    await expectVisible(desktop.getByRole('dialog',{name:'IMEI details'}),'device detail modal retained');
    await desktop.getByRole('button',{name:'Close details'}).click();
    await desktop.locator('.neir-profile-device-result').getByRole('button',{name:'Mark as Stolen'}).click();
    await expectVisible(desktop.getByRole('alertdialog',{name:'Mark IMEI as stolen'}),'local confirmation retained');
    await desktop.getByRole('button',{name:'Confirm demo action'}).click();
    await expectVisible(desktop.locator('.neir-profile-status').getByText('Restricted (demo)'),'local status changes after confirmation');
    await snap(desktop,'10-my-profile-restricted-local');
  });
  await check('Signed-in homepage Special Registration guidance reuses the citizen wizard',async()=>{
    await desktop.locator('.neir-main-navigation button').first().click();
    assert.equal(new URL(desktop.url()).pathname,'/');
    const guide=desktop.locator('.neir-special-registration-section');
    await expectVisible(guide,'Special Registration section between hero and 3 Steps');
    const positions=await desktop.evaluate(()=>({
      guide:document.querySelector('.neir-special-registration-section')?.getBoundingClientRect().top,
      hero:document.querySelector('.neir-source-hero')?.getBoundingClientRect().top,
      steps:document.querySelector('.neir-source-steps-wrap')?.getBoundingClientRect().top
    }));
    assert(positions.hero < positions.guide && positions.guide < positions.steps,'guide must be between hero and steps');
    const visual=await desktop.evaluate(()=>{
      const section=document.querySelector('.neir-special-registration-section');
      const panel=section?.querySelector('.neir-special-registration-instructions');
      const sourceStep=document.querySelector('.neir-source-step-card');
      const button=section?.querySelector('.neir-special-registration-button');
      const sourceButton=document.querySelector('.neir-source-verify-button');
      const copy=section?.querySelector('.neir-special-registration-content');
      const rect=(node)=>node?.getBoundingClientRect();
      return {
        sectionWidth:section?.getBoundingClientRect().width || 0,
        viewportWidth:window.innerWidth,
        panelRadius:panel && getComputedStyle(panel).borderRadius,
        sourceStepRadius:sourceStep && getComputedStyle(sourceStep).borderRadius,
        actionColor:button && getComputedStyle(button).backgroundColor,
        sourceActionColor:sourceButton && getComputedStyle(sourceButton).backgroundColor,
        content:rect(copy) && {left:rect(copy).left,right:rect(copy).right,top:rect(copy).top,bottom:rect(copy).bottom},
        action:rect(button) && {left:rect(button).left,right:rect(button).right,top:rect(button).top,bottom:rect(button).bottom},
        panel:rect(panel) && {left:rect(panel).left,right:rect(panel).right,top:rect(panel).top,bottom:rect(panel).bottom}
      };
    });
    assert(visual.sectionWidth>=visual.viewportWidth-40,'registration section should match full-width NEIR panels');
    assert.equal(visual.panelRadius,visual.sourceStepRadius,'steps panel must reuse the NEIR card radius');
    assert.equal(visual.actionColor,visual.sourceActionColor,'registration CTA must use the existing NEIR primary color');
    assert(visual.action.left>=visual.content.left && visual.action.right<=visual.content.right,'CTA must be within its description column');
    assert(visual.content.right<visual.panel.left,'description and instructions should form two adjacent columns');
    assert.equal(await guide.locator('.neir-special-registration-step').count(),3);
    assert.equal(await guide.locator('.neir-special-registration-disclaimer').count(),0,'do not show prototype disclaimer');
    assert.equal(await guide.locator('.neir-special-registration-kicker').count(),0,'redundant Device registration eyebrow must be removed');
    await expectVisible(guide.getByRole('heading',{name:'How to apply'}),'instruction panel heading');
    await snap(desktop,'10b-signed-in-registration-guide');
    await guide.getByRole('button',{name:'Apply for Special Registration'}).click();
    const wizard=desktop.getByRole('dialog',{name:'Special Registration'});
    await expectVisible(wizard,'same Special Registration wizard');
    assert.equal(await wizard.locator('#neir-v7-imei').inputValue(),'','home entry must start with blank IMEI');
    assert.equal(await wizard.locator('#neir-v7-imei').getAttribute('placeholder'),'Enter 14 or 15 IMEI digits.','IMEI instructions appear inside input');
    assert.equal(await wizard.locator('.neir-v7-imei-section .neir-v7-hint,.neir-v7-imei-section .neir-v7-error').count(),0,'no IMEI message outside input');
    assert.equal(await wizard.locator('.neir-v7-progress,.neir-sr-stepper').count(),0,'home entry uses one stepper-free modal');
    assert.equal(await wizard.locator('.neir-v7-reason-card').count(),3,'home displays IMEI and three acquisition choices on initial modal');
    const reasonInputs = wizard.locator('input[name="application-reason"]');
    assert.equal(await reasonInputs.count(),3,'exactly three acquisition choices');
    assert.deepEqual(await reasonInputs.evaluateAll(nodes=>nodes.map(input=>input.disabled)),[true,true,true],
      'all acquisition choices are initially disabled until a full IMEI is entered');
    await expectVisible(wizard.getByRole('heading',{name:'Enter the IMEI number of the device you want to register'}),'IMEI heading');
    assert.equal((await wizard.locator('.neir-v7-reason-fieldset legend').innerText()).trim().replace(/\s*\*$/,''),'How did you get this device?');
    await wizard.locator('#neir-v7-imei').fill('9900010000000');
    assert.deepEqual(await reasonInputs.evaluateAll(nodes=>nodes.map(input=>input.disabled)),[true,true,true],
      '13 IMEI digits keep all acquisition choices disabled');
    await wizard.locator('#neir-v7-imei').fill('99000100000001');
    assert.deepEqual(await reasonInputs.evaluateAll(nodes=>nodes.map(input=>input.disabled)),[false,false,false],
      '14 digits immediately enable acquisition cards before choice');
    await wizard.locator('#neir-v7-imei').fill('990001000000011');
    assert.deepEqual(await reasonInputs.evaluateAll(nodes=>nodes.map(input=>input.disabled)),[false,false,false],
      '15 digits also immediately enable acquisition cards');
    await wizard.locator('#neir-v7-imei').fill('99000100000001');
    assert.equal(await wizard.locator('.neir-v7-reason-card').count(),3,'homepage retains the same three choices after IMEI entry');
    await wizard.getByRole('radio',{name:'Received by Post or Courier'}).check();
    await expectVisible(wizard.locator('#neir-v7-arrival'),'selecting an acquisition option immediately reveals details');
    assert.equal(await wizard.getByRole('button',{name:'Continue'}).count(),0,'obsolete Continue action removed');
    await wizard.locator('#neir-v7-imei').fill('9900010000000');
    assert.deepEqual(await reasonInputs.evaluateAll(nodes=>nodes.map(input=>input.disabled)),[true,true,true],
      'shortening selected IMEI disables every acquisition choice again');
    assert.equal(await reasonInputs.locator(':checked').count(),0,'invalid IMEI clears old acquisition selection');
    assert.equal(await wizard.locator('#neir-v7-arrival').count(),0,'invalid IMEI hides selected details');
    await wizard.locator('#neir-v7-imei').fill('99000100000001');
    await wizard.getByRole('radio',{name:'Received by Post or Courier'}).check();
    await expectVisible(wizard.locator('#neir-v7-arrival'),'choosing purchase method directly reveals arrival');
    assert.equal(await wizard.locator('#neir-v7-imei').inputValue(),'99000100000001','selection retains IMEI');
    assert(await wizard.getByRole('radio',{name:'Received by Post or Courier'}).isChecked(),'choice persists when details appear');
    assert.equal(await wizard.locator('.neir-v7-imei-section').count(),1,'IMEI remains mounted');
    await expectVisible(wizard.getByRole('button',{name:'Upload Documents'}),'document accordion from homepage');
    assert.equal(await wizard.locator('.neir-v7-upload-group').count(),3,'homepage Air Mail shows three documents');
    await expectVisible(wizard.getByRole('button',{name:'View sample of Online Purchase Document'}),'homepage View sample action');
    await wizard.evaluate(el=>el.setAttribute('data-swap-anchor','homepage'));
    await wizard.getByRole('button',{name:'View sample of Online Purchase Document'}).click();
    const homeSample=desktop.getByRole('dialog',{name:'Sample · Online Purchase Document'});
    await expectVisible(homeSample,'sample replaces the existing registration modal content');
    assert.equal(await homeSample.getAttribute('data-swap-anchor'),'homepage','the exact same dialog stays mounted');
    assert.equal(await desktop.getByRole('dialog').count(),1,'no nested popup or second modal');
    assert.equal(await homeSample.locator('.neir-v7-demo-overlay').count(),0,'no nested backdrop');
    assert(await homeSample.locator('.neir-v7-form').isHidden(),'registration form temporarily hidden in sample mode');
    await expectVisible(homeSample.getByText('SAMPLE ONLY · NOT VALID FOR IDENTIFICATION OR SUBMISSION'),'non-official disclaimer');
    assert.equal(await homeSample.locator('.neir-demo-paper-table tbody tr').count(),1,'illustrative invoice has a sample item');
    const [download] = await Promise.all([
      desktop.waitForEvent('download'),
      homeSample.getByRole('button',{name:'Download sample'}).click(),
    ]);
    assert.match(download.suggestedFilename(),/^neir-sample-commercial-invoice\.html$/,'sample downloaded');
    await homeSample.getByRole('button',{name:'Back to registration'}).click();
    await expectVisible(wizard.getByRole('button',{name:'View sample of Online Purchase Document'}),'Back restores original form');
    assert.equal(await wizard.locator('#neir-v7-imei').inputValue(),'99000100000001','IMEI preserved after sample swap');
    await wizard.getByRole('button',{name:'Close special registration'}).click();
    await guide.getByRole('button',{name:'Apply for Special Registration'}).click();
    await expectVisible(wizard,'wizard can reopen after closing');
    await wizard.getByRole('button',{name:'Close special registration'}).click();
    await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
    await desktop.getByRole('button',{name:'My Profile'}).click();
    await desktop.waitForURL('**/dashboard');
    await desktop.locator('.neir-main-navigation button').first().click();
    assert.equal(await desktop.getByRole('dialog',{name:'Special Registration'}).count(),0,'returning home should not reopen a stale registration');
    await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
    await desktop.getByRole('button',{name:'My Profile'}).click();
    await desktop.waitForURL('**/dashboard');
  });
  await check('Shared Special Registration: no tax or BMET inputs, PDF documents and accessible upload rows',async()=>{
    const profileSearch=desktop.getByRole('search');
    await expectVisible(desktop.getByRole('heading',{name:'Your device information will appear here'}),'empty until IMEI search');
    await profileSearch.getByLabel('Device IMEI number').fill('12004089900331');
    await profileSearch.getByRole('button',{name:'Search device'}).click();
    await expectVisible(desktop.locator('.neir-profile-device-result'),'matching IMEI appears');
    await desktop.locator('.neir-profile-device-result').getByRole('button',{name:'Apply for Special Registration'}).click();
    const dlg=desktop.getByRole('dialog',{name:'Special Registration'});
    await expectVisible(dlg,'Special Registration from My Profile');
    assert.equal(await dlg.locator('#neir-v7-imei').inputValue(),'12004089900331','profile pending IMEI is prefilled');
    assert.equal(await dlg.locator('#neir-v7-imei').getAttribute('placeholder'),'Enter 14 or 15 IMEI digits.');
    assert.equal(await dlg.locator('.neir-v7-reason-card').count(),3,'keep all three reasons');
    assert.deepEqual(await dlg.locator('input[name="application-reason"]').evaluateAll(nodes=>nodes.map(input=>input.disabled)),
      [false,false,false],'prefilled 14-digit IMEI immediately enables all acquisition choices');
    assert.equal(await dlg.locator('.neir-v7-progress,.neir-sr-stepper').count(),0,'no stepper');
    const layout=await dlg.locator('.neir-v7-reason-list').evaluate(el=>({
      columns:getComputedStyle(el).gridTemplateColumns.split(' ').length,
      rows:new Set([...el.querySelectorAll('.neir-v7-reason-card')].map(x=>Math.round(x.getBoundingClientRect().top))).size
    }));
    assert.equal(layout.columns,3,'desktop acquisition reasons in three columns');
    assert.equal(layout.rows,1,'desktop cards on one row');
    assert(await dlg.getByRole('button',{name:'Submit'}).isDisabled(),'acquisition method required before submit');
    assert.equal(await dlg.locator('#neir-v7-arrival').count(),0,'details hidden before purchase method');
    await dlg.getByRole('radio',{name:'Received by Post or Courier'}).check();
    await expectVisible(dlg.locator('#neir-v7-arrival'),'purchase selection reveals arrival immediately');
    assert.equal(await dlg.locator('#neir-v7-imei').inputValue(),'12004089900331','profile IMEI retained');
    assert.equal(await dlg.locator('.neir-v7-reason-fieldset').count(),1,'acquisition cards remain mounted');
    const continuousOrder=await dlg.evaluate(el=>['.neir-v7-imei-section','.neir-v7-reason-fieldset','#neir-v7-arrival'].map(sel=>el.querySelector(sel)?.getBoundingClientRect().top));
    assert(continuousOrder.every((v,i)=>i===0||v>continuousOrder[i-1]),'IMEI, acquisition and arrival stay in one vertical scroll');
    assert.equal(await dlg.getByRole('radio',{name:'With Tax'}).count(),0,'remove With Tax radio');
    assert.equal(await dlg.getByRole('radio',{name:'Without Tax'}).count(),0,'remove Without Tax radio');
    assert.equal(await dlg.locator('#neir-v7-tax,#neir-v7-bmet,.neir-v7-bmet-section,.neir-v7-bmet-conditional').count(),0,'remove tax/BMET inputs and sections');
    assert.equal(await dlg.getByText('BMET card information').count(),0,'no BMET heading');
    assert.equal(await dlg.getByText(/tax details/i).count(),0,'no tax details heading');
    const panel=dlg.getByRole('button',{name:'Upload Documents'});
    await expectVisible(panel,'document section follows screenshot accordion layout');
    assert.equal(await panel.getAttribute('aria-expanded'),'true','document panel open by default');
    const docRows=dlg.locator('.neir-v7-upload-group');
    assert.equal(await docRows.count(),3,'Air Mail has no Applicant Tax Document row');
    const actual=(await dlg.locator('.neir-v7-upload-title').allTextContents()).map(x=>x.trim().replace(/\s+/g,' '));
    assert.deepEqual(actual, ['Online Purchase Document *','Courier Bill'],'Air Mail invoice is the only required attachment');
    assert.equal(await dlg.getByText('Applicant Tax Document').count(),0,'Applicant Tax Document is removed');
    assert.equal(await dlg.locator('.neir-v7-required').count(),1,'one document required star');
    assert.equal(await dlg.locator('.neir-v7-optional').count(),0,'no optional labels beside names');
    assert.deepEqual(await dlg.locator('input[type=file]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-required'))),
      ['true','false'],'only purchase document is required by upload validation');
    assert.equal(await dlg.locator('.neir-v7-upload-desc').count(),3,'each document has a short description');
    assert((await dlg.locator('.neir-v7-upload-desc').allTextContents()).every(v=>v.length<=78),'document descriptions are brief');
    assert.equal(await dlg.locator('.neir-v7-doc-panel-hint').count(),1,'file limits are shown only once');
    assert.equal(await dlg.locator('.neir-v7-upload-pick').count(),3,'one Choose file action per document');
    assert.equal(await dlg.locator('.neir-v7-document-icon').count(),3,'one paperclip icon per row');
    await panel.click();
    assert.equal(await dlg.locator('.neir-v7-upload-group').count(),0,'panel collapse hides rows');
    await panel.click();
    assert.equal(await dlg.locator('.neir-v7-upload-group').count(),3,'panel expands without losing content');
    const viewSample=dlg.getByRole('button',{name:'View sample of Courier Bill'});
    await viewSample.click();
    const courierSample=desktop.getByRole('dialog',{name:'Sample · Courier Bill'});
    await expectVisible(courierSample.getByText('Example courier receipt'),'courier sample replaces modal body');
    await expectVisible(courierSample.getByText('SAMPLE-000001'),'fictitious tracking reference');
    assert.equal(await courierSample.getByText('DEMO ONLY').count(),1,'sample watermark');
    assert.equal(await desktop.getByRole('dialog').count(),1,'only one registration dialog exists');
    await snap(desktop,'11a-view-sample-courier-single-modal');
    await desktop.keyboard.press('Escape');
    assert.equal(await desktop.getByRole('dialog',{name:'Sample · Courier Bill'}).count(),0,'Escape returns to form');
    await expectVisible(dlg.getByRole('button',{name:'Submit'}),'registration remains open on the same form');
    assert(await viewSample.evaluate(el=>document.activeElement===el),'focus returns to sample trigger');
    await snap(desktop,'11-neir-document-rows-airmail');
    await dlg.locator('#neir-v7-arrival').fill('2026-10-20');
    const inputs=dlg.locator('input[type=file]');
    assert(await dlg.getByRole('button',{name:'Submit'}).isDisabled(),'invoice is still needed');
    await dlg.locator('#neir-v7-file-courierBill').setInputFiles({name:'oversized.png',mimeType:'image/png',buffer:Buffer.alloc(1048577)});
    await expectVisible(dlg.getByRole('alert').filter({hasText:'at most 1 MB'}),'optional uploads still enforce file-size limits');
    await dlg.locator('#neir-v7-file-courierBill').setInputFiles([]); // Clear the rejected optional upload.
    const file={name:'sample.png',mimeType:'image/png',buffer:Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000b49444154789c636000020000050001a5f645400000000049454e44ae426082','hex')};
    await dlg.locator('#neir-v7-file-commercialInvoice').setInputFiles(file);
    const invoiceRow=dlg.getByRole('group',{name:'Attached Online Purchase Document'});
    await expectVisible(invoiceRow,'uploaded invoice appears as a separate document file row');
    assert.equal((await invoiceRow.locator('.neir-v7-uploaded-file-name').innerText()),'sample.png','file name remains visible');
    assert.equal(await dlg.locator('.neir-v7-upload-group.is-complete').count(),1,'uploaded document receives completion state');
    assert.equal(await dlg.locator('.neir-v7-upload-pick').count(),2,'uploaded invoice hides redundant Choose/Replace button');
    assert(await dlg.getByRole('button',{name:'Submit'}).isEnabled(),'arrival and invoice alone allow submission');
    await dlg.getByRole('button',{name:'Remove Online Purchase Document'}).click();
    assert(await dlg.getByRole('button',{name:'Submit'}).isDisabled(),'removing required invoice blocks submission');
    assert.equal(await dlg.locator('.neir-v7-upload-pick').count(),3,'removing a file restores Choose file');
    await dlg.locator('#neir-v7-file-commercialInvoice').setInputFiles(file);
    assert(await dlg.getByRole('button',{name:'Submit'}).isEnabled(),'re-uploading the required invoice restores submission');
    await dlg.locator('#neir-v7-file-courierBill').setInputFiles(file);
    assert.equal(await dlg.locator('.neir-v7-upload-group.is-complete').count(),2,'optional and required attachments each show completion');
    await dlg.getByRole('button',{name:'Remove Courier Bill'}).click();
    assert(await dlg.getByRole('button',{name:'Submit'}).isEnabled(),'removing optional courier receipt does not disable Submit');
    const gap=await dlg.locator('.neir-v7-body').evaluate(el=>{
      el.scrollTop=el.scrollHeight;
      const last=el.querySelector('.neir-v7-doc-panel');
      return Math.round(el.getBoundingClientRect().bottom-last.getBoundingClientRect().bottom);
    });
    assert(gap>=0 && gap<=20,'no phantom whitespace after documents: '+gap+'px');
    // Live SQL submissions must not be triggered by a frontend-only screenshot regression.
    assert(await dlg.getByRole('button',{name:'Submit'}).isEnabled(),'form ready for server-verified submission');
    assert.equal(await dlg.getByRole('status').filter({hasText:'submitted for review'}).count(),0,'no success is shown before server response');
    await dlg.getByRole('button',{name:'Close special registration'}).click();

    await desktop.locator('.neir-profile-device-result').getByRole('button',{name:'Apply for Special Registration'}).click();
    await dlg.getByRole('radio',{name:'Received as a Gift from Family or Friends'}).check();
    await expectVisible(dlg.locator('#neir-v7-arrival'),'Gift details immediately appear');
    assert.deepEqual((await dlg.locator('.neir-v7-upload-title').allTextContents()).map(x=>x.trim().replace(/\s+/g,' ')),
      ['Passport Info Page (Donor) *','Passport Arrival Date Seal (Donor)'],
      'Gift checklist follows historical reference PDF');
    assert.equal(await dlg.locator('#neir-v7-passport').count(),0,'donor passport uploaded, no applicant passport field');
    await snap(desktop,'12-neir-document-rows-gift');
    await dlg.getByRole('button',{name:'View sample of Gift Deed (Donor)'}).click();
    const giftSample=desktop.getByRole('dialog',{name:'Sample · Gift Deed (Donor)'});
    await expectVisible(giftSample.getByText('Example gift declaration'),'gift declaration sample');
    await expectVisible(giftSample.getByText('Donor signature:',{exact:false}),'sample signatures');
    await giftSample.getByRole('button',{name:'Back to registration'}).click();
    await dlg.getByRole('radio',{name:'Purchased During Overseas Travel'}).check();
    await expectVisible(dlg.getByLabel('Passport number'),'passport input for foreign tour');
    assert.deepEqual((await dlg.locator('.neir-v7-upload-title').allTextContents()).map(x=>x.trim().replace(/\s+/g,' ')),
      ['Passport Info Page *','Passport Arrival Date Seal *','Device Box IMEI Number *','Ticket / Boarding Pass / Travel Document'],
      'Foreign Tour checklist follows reference PDF with optional travel evidence');
    await dlg.getByRole('button',{name:'View sample of Passport Arrival Date Seal'}).click();
    const arrivalSample=desktop.getByRole('dialog',{name:'Sample · Passport Arrival Date Seal'});
    await expectVisible(arrivalSample.getByText('NOT AN OFFICIAL STAMP'),'sample arrival seal is fictional');
    await arrivalSample.getByRole('button',{name:'Back to registration'}).click();
    await dlg.getByRole('button',{name:'Close special registration'}).click();
  });
  await check('My Profile search: known whitelist, greylist, unknown and validation',async()=>{
    const form=desktop.getByRole('search');
    await expectVisible(desktop.getByRole('heading',{name:'Search your device info'}),'search section below profile card');
    await form.getByLabel('Device IMEI number').fill('abc');
    await form.getByRole('button',{name:'Search device'}).click();
    await expectVisible(desktop.getByRole('alert').filter({hasText:'14- or 15-digit'}),'reject invalid format');
    await form.getByLabel('Device IMEI number').fill('352093081234567');
    await form.getByRole('button',{name:'Search device'}).click();
    await expectVisible(desktop.locator('.neir-profile-status').getByText('Whitelisted'),'approved sample status');
    assert.equal(await desktop.locator('.neir-profile-device-result').getByRole('button',{name:'Apply for Special Registration'}).count(),0,'whitelisted needs no registration');
    await desktop.locator('.neir-profile-device-result').getByRole('button',{name:'View details'}).click();
    await expectVisible(desktop.getByRole('dialog',{name:'IMEI details'}),'details preserved');
    await desktop.getByRole('button',{name:'Close details'}).click();
    await form.getByLabel('Device IMEI number').fill('359203112345678');
    await form.getByRole('button',{name:'Search device'}).click();
    await expectVisible(desktop.locator('.neir-profile-status').getByText('Greylisted'),'greylisted sample');
    await expectVisible(desktop.locator('.neir-profile-device-result').getByRole('button',{name:'Apply for Special Registration'}),'greylisted requires registration');
    await snap(desktop,'13-profile-greylisted-result');
    await form.getByLabel('Device IMEI number').fill('111111111111111');
    await form.getByRole('button',{name:'Search device'}).click();
    await expectVisible(desktop.getByRole('heading',{name:'No matching device in reference records'}),'unknown not classified');
    assert.equal(await desktop.locator('.neir-profile-device-result').count(),0);
  });
  await check('Profile editing, logout and mock registration screens',async()=>{
    await desktop.getByRole('button',{name:'Edit Profile Informations'}).click();
    await expectVisible(desktop.getByRole('dialog',{name:'Edit profile information'}),'profile mock');
    await desktop.getByRole('dialog',{name:'Edit profile information'}).locator('input').fill('Updated Demo Citizen');
    await desktop.getByRole('button',{name:'Save demo changes'}).click();
    await desktop.getByRole('button',{name:'Citizen profile menu'}).click();
    await desktop.getByRole('button',{name:'Logout'}).click();
    await desktop.locator('.neir-auth-register').click();
    await expectVisible(desktop.getByRole('dialog',{name:'User Registration'}),'registration mock');
    await snap(desktop,'15-register-step1');
    await desktop.getByRole('button',{name:'Close'}).click();
  });
  const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});
  await check('Mobile homepage source geometry and no horizontal overflow',async()=>{
    await mobile.goto(BASE,{waitUntil:'networkidle'});
    await noOverflow(mobile,390);
    await expectVisible(mobile.locator('.neir-source-mobile-login'),'source mobile login');
    assert.equal(await mobile.locator('.neir-source-step-card').count(),6);
    await snap(mobile,'16-mobile-home');
  });
  await check('Mobile login, language switch and modal constraints',async()=>{
    await mobile.locator('.neir-source-mobile-language select').selectOption('bn');
    await expectVisible(mobile.locator('.neir-source-hero-copy h1'),'Bengali hero');
    await mobile.locator('.neir-source-mobile-login').click();
    const dialog=mobile.getByRole('dialog',{name:'Login'});
    await expectVisible(dialog,'mobile login');
    const box=await dialog.boundingBox();
    assert(box && box.width<=390 && box.height<=844,'modal must fit viewport');
    await snap(mobile,'17-mobile-login');
    await mobile.getByRole('button',{name:'Close'}).click();
    await noOverflow(mobile,390);
  });
  await check('Mobile authenticated homepage guide opens responsive wizard',async()=>{
    await mobile.locator('.neir-source-mobile-login').click();
    const login=mobile.getByRole('dialog',{name:'Login'});
    await login.locator('#login-mobile').fill('01613961501');
    await login.locator('#login-password').fill('123456');
    await login.getByRole('button',{name:/^login$/i}).click();
    await mobile.waitForURL('**/dashboard');
    await mobile.getByRole('button',{name:'NEIR Citizen home'}).click();
    await mobile.waitForURL('**/');
    const guide=mobile.locator('.neir-special-registration-section');
    await expectVisible(guide,'mobile signed-in guide');
    await noOverflow(mobile,390);
    await snap(mobile,'18-mobile-signed-in-registration-guide');
    await expectVisible(guide.getByRole('heading',{name:'বিশেষ নিবন্ধন'}),'Bengali Special Registration heading');
    assert.equal(await guide.locator('.neir-special-registration-step').count(),3,'mobile should show all three instructions');
    const mobileCards=await guide.locator('.neir-special-registration-step').evaluateAll(cards=>cards.map(card=>card.getBoundingClientRect().width));
    assert(mobileCards.every(width=>width<=390),'mobile instruction cards should fit the viewport');
    const mobileBounds=await guide.evaluate(section=>{
      const action=section.querySelector('.neir-special-registration-button').getBoundingClientRect();
      const panel=section.querySelector('.neir-special-registration-instructions').getBoundingClientRect();
      return {actionBottom:action.bottom,panelTop:panel.top};
    });
    assert(mobileBounds.actionBottom<mobileBounds.panelTop,'mobile CTA must precede instruction panel');
    await guide.getByRole('button',{name:'বিশেষ নিবন্ধনের আবেদন করুন'}).click();
    const dialog=mobile.getByRole('dialog',{name:'Special Registration'});
    await expectVisible(dialog,'mobile modal from homepage');
    const size=await dialog.boundingBox();
    assert(size && size.width<=390 && size.height<=844,'registration dialog fits mobile viewport');
    await mobile.setViewportSize({width:320,height:640});
    const narrow=await dialog.boundingBox();
    assert(narrow && narrow.width<=320 && narrow.height<=640,'registration dialog fits 320px viewport');
    assert.equal(await dialog.locator('.neir-v7-reason-card').count(),3,'320px initial modal shows IMEI and three cards');
    const mobileReasonInputs=dialog.locator('input[name="application-reason"]');
    assert.deepEqual(await mobileReasonInputs.evaluateAll(nodes=>nodes.map(input=>input.disabled)),
      [true,true,true],'320px initial state keeps all acquisition cards disabled');
    assert.equal(await dialog.locator('#neir-v7-imei').getAttribute('placeholder'),'Enter 14 or 15 IMEI digits.','mobile hint is inside input');
    assert.equal(await dialog.locator('.neir-v7-imei-section .neir-v7-hint,.neir-v7-imei-section .neir-v7-error').count(),0,'no mobile external IMEI hint');
    await dialog.locator('#neir-v7-imei').fill('9900010000000');
    assert.deepEqual(await mobileReasonInputs.evaluateAll(nodes=>nodes.map(input=>input.disabled)),
      [true,true,true],'320px 13-digit IMEI still disables acquisition cards');
    await dialog.locator('#neir-v7-imei').fill('99000100000001');
    assert.deepEqual(await mobileReasonInputs.evaluateAll(nodes=>nodes.map(input=>input.disabled)),
      [false,false,false],'320px 14-digit IMEI enables acquisition cards immediately');
    assert.equal(await dialog.locator('.neir-v7-reason-card').count(),3,'same reason cards on mobile home');
    const columns=await dialog.locator('.neir-v7-reason-list').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns,1,'320px uses stacked cards');
    await dialog.getByRole('radio',{name:'Received as a Gift from Family or Friends'}).check();
    await expectVisible(dialog.locator('#neir-v7-arrival'),'mobile choice immediately reveals details');
    assert.equal(await dialog.getByRole('button',{name:'Continue'}).count(),0,'mobile has no intermediate Continue button');
    assert.equal(await dialog.locator('#neir-v7-imei').inputValue(),'99000100000001','selection retains IMEI on narrow mobile');
    assert.equal(await dialog.locator('.neir-v7-reason-card').count(),3,'acquisition cards remain on mobile');
    await mobile.waitForFunction(()=>document.querySelector('.neir-v7-body')?.scrollTop>0);
    assert(await dialog.locator('.neir-v7-body').evaluate(el=>el.scrollTop>0),'selection scrolls only modal body');
    assert.equal(await dialog.locator('.neir-v7-upload-title').count(),4,'PDF Gift checklist on homepage mobile');
    await snap(mobile,'19-registration-320px-responsive');
    await mobile.setViewportSize({width:390,height:844});
    await dialog.getByRole('button',{name:'Close special registration'}).click();
    await noOverflow(mobile,390);
    // My Profile must use the HTML v7 device list and its own progressive modal.
    await mobile.getByRole('button',{name:'Citizen mobile profile menu'}).click();
    await mobile.locator('.neir-mobile-profile-dropdown').getByRole('button',{name:/My Profile|আমার প্রোফাইল/}).click();
    await mobile.waitForURL('**/dashboard');
    await expectVisible(mobile.locator('.neir-profile-empty-state'),'mobile starts with an empty device search state');
    await mobile.setViewportSize({width:320,height:640});
    await noOverflow(mobile,320);
    const mobileSearch=mobile.getByRole('search');
    await mobileSearch.locator('#neir-profile-imei-search').fill('12004089900331');
    await mobileSearch.locator('button[type=submit]').click();
    await expectVisible(mobile.locator('.neir-profile-device-result'),'mobile searched device result');
    await noOverflow(mobile,320);
    await expectVisible(mobile.locator('.neir-profile-status').filter({hasText:'নিবন্ধন অপেক্ষমাণ'}),'mobile Bengali registration-pending status');
    await mobile.locator('.neir-profile-device-result .neir-profile-primary-action').click();
    const profileModal=mobile.getByRole('dialog',{name:'Special Registration'});
    const bounds=await profileModal.boundingBox();
    assert(bounds&&bounds.width<=320&&bounds.height<=640,'320px v7 mobile bottom sheet fits');
    assert.equal(await profileModal.locator('.neir-v7-progress').count(),0,'no mobile stepper');
    assert.equal(await profileModal.locator('#neir-v7-imei').inputValue(),'12004089900331','prefilled IMEI is first');
    assert.equal(await profileModal.locator('.neir-v7-reason-card').count(),3,'same three acquisition cards');
    const cards=await profileModal.locator('.neir-v7-reason-card').evaluateAll(nodes=>nodes.map(n=>({left:n.getBoundingClientRect().left,right:n.getBoundingClientRect().right})));
    assert(cards.every(x=>x.left>=-1 && x.right<=321),'cards fit 320px');
    await profileModal.getByRole('radio',{name:'Received by Post or Courier'}).check();
    await expectVisible(profileModal.locator('#neir-v7-arrival'),'profile 320px choice reveals details');
    assert.equal(await profileModal.locator('#neir-v7-imei').inputValue(),'12004089900331','profile retains IMEI after selection');
    assert.equal(await profileModal.locator('.neir-v7-reason-card').count(),3,'profile 320px retains acquisition cards');
    await expectVisible(profileModal.getByRole('button',{name:'View sample of Online Purchase Document'}),'mobile View sample action');
    assert.equal(await profileModal.locator('.neir-v7-upload-line').count(),3,'three responsive Air Mail rows');
    assert.equal(await profileModal.locator('.neir-v7-upload-pick').count(),3,'three mobile file pickers');
    const mobileActions=await profileModal.locator('.neir-v7-upload-actions').first().boundingBox();
    assert(mobileActions && mobileActions.x>=0 && mobileActions.x+mobileActions.width<=320.5,'document actions fit 320px');
    await profileModal.getByRole('button',{name:'View sample of Online Purchase Document'}).click();
    const mobileSample=mobile.getByRole('dialog',{name:'Sample · Online Purchase Document'});
    await expectVisible(mobileSample.getByText('Example online purchase document'),'mobile sample replaces form inside one modal');
    assert.equal(await mobile.getByRole('dialog').count(),1,'no second mobile overlay');
    assert(await mobileSample.locator('.neir-v7-form').isHidden(),'form hidden while sample shown');
    const previewBounds=await mobileSample.boundingBox();
    assert(previewBounds&&previewBounds.width<=320&&previewBounds.height<=640,'sample fits 320x640');
    const overflow=await mobileSample.evaluate(el=>({client:el.clientWidth,scroll:el.scrollWidth}));
    assert(overflow.scroll<=overflow.client+2,'sample fits 320px without horizontal overflow');
    await snap(mobile,'20a-view-sample-320');
    await mobileSample.getByRole('button',{name:'Back to registration'}).click();
    await expectVisible(profileModal.getByRole('button',{name:'View sample of Online Purchase Document'}),'returns to original form');
    assert.equal(await profileModal.locator('#neir-v7-imei').inputValue(),'12004089900331','mobile IMEI remains intact');
    await snap(mobile,'20-v7-profile-modal-320');
    await profileModal.getByRole('button',{name:'Close special registration'}).click();
    await mobile.setViewportSize({width:390,height:844});
    await mobile.getByRole('button',{name:'NEIR Citizen home'}).click();
    await mobile.waitForURL('**/');
    await mobile.reload({waitUntil:'networkidle'});
    await expectVisible(mobile.locator('.neir-special-registration-section'),'mobile session survives refresh');
    await mobile.getByRole('button',{name:'Citizen mobile profile menu'}).click();
    const dropdown=mobile.locator('.neir-mobile-profile-dropdown');
    await expectVisible(dropdown.getByRole('button',{name:/^(Logout|লগআউট)$/}),'mobile explicit logout action');
    await dropdown.getByRole('button',{name:/^(Logout|লগআউট)$/}).click();
    assert.equal(await mobile.evaluate(()=>localStorage.getItem('neir-citizen-demo-session-v1')),null,'mobile logout clears saved identity');
    await mobile.reload({waitUntil:'networkidle'});
    await expectVisible(mobile.locator('.neir-special-registration-section'),'guest guide remains public on mobile');
    await expectVisible(mobile.getByRole('button',{name:/^(Login|লগইন)$/}),'mobile login restored after logout');
    await mobile.locator('.neir-special-registration-button').click();
    const guestIntro=mobile.getByRole('dialog',{name:'About Special Registration'});
    await expectVisible(guestIntro,'guest eligibility explanation on mobile');
    const introBounds=await guestIntro.boundingBox();
    assert(introBounds && introBounds.width<=390 && introBounds.height<=844,'mobile explanation fits');
    await guestIntro.getByRole('button',{name:'Proceed to login'}).click();
    await expectVisible(mobile.getByRole('dialog',{name:'Login'}),'mobile guest proceeds to login');
    assert.equal(await mobile.locator('.neir-login-registration-message').count(),0,'redundant login explanation removed on mobile');
    await mobile.getByRole('dialog',{name:'Login'}).getByRole('button',{name:'Close'}).click();
    await noOverflow(mobile,390);
  });
  await mobile.close();
} finally{
  writeFileSync('acceptance-shots/results.json',JSON.stringify({commit:process.env.GITHUB_SHA||'local',tests:record},null,2));
  await browser.close();
}
import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, CheckCircle2, Gift, Package, Plane, X } from 'lucide-react';
import type { Language } from '../types.ts';
import { UiButton, UiDigitInput, UiInput, UiSelect } from '../ui/index.ts';
import { useNeirDialogFocus } from '../ui/useNeirDialogFocus.ts';
import './ProfileSpecialRegistrationModal.css';
import './ProfileDeclarationRegistrationModal.css';

type Reason = 'airmail' | 'gift' | 'foreign-tour';
type Copy = readonly [string, string];
type Option = { value: string; label: Copy };
type Field = { id: string; label: Copy; kind: 'select' | 'date' | 'reference'; options?: Option[]; country?: boolean };
const option = (value: string, en: string, bn: string): Option => ({value,label:[en,bn]});
const fields: Record<Reason, Field[]> = {
  airmail: [
    {id:'country',label:['Country of purchase','ক্রয়ের দেশ'],kind:'select',country:true},
    {id:'seller',label:['Purchase platform or seller','ক্রয়ের প্ল্যাটফর্ম বা বিক্রেতা'],kind:'select',options:[
      option('amazon','Amazon','অ্যামাজন'),option('aliexpress','AliExpress','আলিএক্সপ্রেস'),option('ebay','eBay','ইবে'),
      option('brand','Brand’s official website','ব্র্যান্ডের নিজস্ব ওয়েবসাইট'),option('other','Other online seller','অন্যান্য অনলাইন বিক্রেতা')]},
    {id:'reference',label:['Order or invoice number','অর্ডার বা ইনভয়েস নম্বর'],kind:'reference'},
    {id:'date',label:['Date received in Bangladesh','বাংলাদেশে প্রাপ্তির তারিখ'],kind:'date'},
    {id:'customs',label:['Customs clearance status','শুল্ক ছাড়ের অবস্থা'],kind:'select',options:[
      option('paid','Duty paid','শুল্ক পরিশোধিত'),option('exempt','Duty exempt','শুল্কমুক্ত'),option('unknown','Not sure','নিশ্চিত নই')]},
  ],
  gift: [
    {id:'relationship',label:['Relationship with the donor','উপহারদাতার সঙ্গে সম্পর্ক'],kind:'select',options:[
      option('parent','Parent','বাবা বা মা'),option('spouse','Spouse','স্বামী বা স্ত্রী'),option('sibling','Sibling','ভাই বা বোন'),option('child','Son or daughter','ছেলে বা মেয়ে'),option('relative','Other relative','অন্যান্য আত্মীয়'),option('friend','Friend','বন্ধু')]},
    {id:'country',label:['Donor’s passport issuing country','উপহারদাতার পাসপোর্ট প্রদানকারী দেশ'],kind:'select',country:true},
    {id:'reference',label:['Donor’s passport number','উপহারদাতার পাসপোর্ট নম্বর'],kind:'reference'},
    {id:'date',label:['Donor’s arrival date','উপহারদাতার আগমনের তারিখ'],kind:'date'},
    {id:'purpose',label:['Purpose of receiving the device','ডিভাইস গ্রহণের উদ্দেশ্য'],kind:'select',options:[
      option('personal','Personal use','নিজের ব্যবহার'),option('family','Gift for a family member','পরিবারের সদস্যের জন্য উপহার'),option('other','Other personal use','অন্যান্য ব্যক্তিগত ব্যবহার')]},
  ],
  'foreign-tour': [
    {id:'reference',label:['Passport number','পাসপোর্ট নম্বর'],kind:'reference'},
    {id:'country',label:['Country of purchase','ক্রয়ের দেশ'],kind:'select',country:true},
    {id:'date',label:['Arrival date in Bangladesh','বাংলাদেশে আগমনের তারিখ'],kind:'date'},
    {id:'port',label:['Port of entry','প্রবেশের বন্দর'],kind:'select',options:[
      option('dhaka','Hazrat Shahjalal International Airport','হযরত শাহজালাল আন্তর্জাতিক বিমানবন্দর'),
      option('chattogram','Shah Amanat International Airport','শাহ আমানত আন্তর্জাতিক বিমানবন্দর'),
      option('sylhet','Osmani International Airport','ওসমানী আন্তর্জাতিক বিমানবন্দর'),
      option('land','Land port','স্থলবন্দর'),option('other','Other port','অন্যান্য বন্দর')]},
    {id:'customs',label:['Customs clearance status','শুল্ক ছাড়ের অবস্থা'],kind:'select',options:[
      option('paid','Duty paid','শুল্ক পরিশোধিত'),option('exempt','Duty exempt','শুল্কমুক্ত'),option('unknown','Not sure','নিশ্চিত নই')]},
  ],
};
const countries = 'AF AL DZ AS AD AO AI AQ AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BQ BA BW BV BR IO BN BG BF BI CV KH CM CA KY CF TD CL CN CX CC CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF TF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HM VA HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR QA RE RO RU RW BL SH KN LC MF PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA GS SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TK TO TT TN TR TM TC TV UG UA AE GB US UM UY UZ VU VE VN VG VI WF EH YE ZM ZW'.split(' ');
const choices = [
  {value:'airmail' as const,label:['Received by Post or Courier','ডাক বা কুরিয়ারের মাধ্যমে পেয়েছি'] as Copy,Icon:Package},
  {value:'gift' as const,label:['Received as a Gift from Family or Friends','পরিবার বা বন্ধুদের কাছ থেকে উপহার পেয়েছি'] as Copy,Icon:Gift},
  {value:'foreign-tour' as const,label:['Purchased During Overseas Travel','বিদেশ ভ্রমণের সময় কিনেছি'] as Copy,Icon:Plane},
];
const today = () => {const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
const validReference = (v: string) => /^[A-Za-z0-9][A-Za-z0-9 ./_-]{2,79}$/.test(v.trim());
const declaration: Copy = [
  'I declare that the information provided is true, accurate and complete, and that the device was lawfully acquired and brought into Bangladesh. I understand that BTRC may verify this information and may reject my application or revoke the device registration if any information is found to be false, misleading or fraudulent, in accordance with applicable laws and regulations.',
  'আমি ঘোষণা করছি যে প্রদত্ত সকল তথ্য সত্য, নির্ভুল ও সম্পূর্ণ এবং ডিভাইসটি বৈধভাবে অর্জন ও বাংলাদেশে আনা হয়েছে। আমি বুঝতে পারছি যে বিটিআরসি এই তথ্য যাচাই করতে পারে এবং কোনো তথ্য মিথ্যা, বিভ্রান্তিকর বা প্রতারণামূলক প্রমাণিত হলে প্রযোজ্য আইন ও বিধি অনুযায়ী আমার আবেদন প্রত্যাখ্যান বা ডিভাইসের নিবন্ধন বাতিল করতে পারে।'
];
export function ProfileDeclarationRegistrationModal({language,onClose}:{language:Language;onClose:()=>void}) {
  const bn=language==='bn', tr=(copy:Copy)=>copy[bn?1:0];
  const [imei,setImei]=useState('');
  const [reason,setReason]=useState<Reason|null>(null);
  const [values,setValues]=useState<Record<string,string>>({});
  const [agreed,setAgreed]=useState(false);
  const [review,setReview]=useState(false);
  const [complete,setComplete]=useState(false);
  const reviewRef=useRef<HTMLHeadingElement>(null);
  const root=useNeirDialogFocus<HTMLElement>({onClose,initialFocusSelector:'#neir-v7-imei'});
  useEffect(()=>{if(review||complete)reviewRef.current?.focus();},[review,complete]);
  const validImei=/^\d{14,15}$/.test(imei);
  const current=reason?fields[reason]:[];
  const validField=(f:Field)=>{const value=values[f.id]||'';return f.kind==='date'?/^\d{4}-\d{2}-\d{2}$/.test(value)&&value>='2000-01-01'&&value<=today():f.kind==='reference'?validReference(value):f.country?countries.includes(value):!!f.options?.some(o=>o.value===value);};
  const valid=validImei&&!!reason&&current.every(validField)&&agreed;
  const update=(id:string,value:string)=>{setValues(v=>({...v,[id]:value}));setAgreed(false);};
  const countryNames=new Intl.DisplayNames([bn?'bn':'en'],{type:'region'});
  const countryOptions=countries.map(value=>({value,label:countryNames.of(value)||value})).sort((a,b)=>a.label.localeCompare(b.label,bn?'bn':'en'));
  const display=(f:Field)=>f.country?countryNames.of(values[f.id])||values[f.id]:f.options?tr(f.options.find(o=>o.value===values[f.id])?.label||['—','—']):values[f.id];
  const resetMethod=(value:Reason)=>{if(value!==reason){setReason(value);setValues({});setAgreed(false);}};
  return <div className="neir-v7-backdrop neir-modal-backdrop" onMouseDown={e=>{if(e.currentTarget===e.target)onClose();}}>
    <section className="neir-v7-dialog neir-modal-surface neir-declaration-dialog" role="dialog" aria-modal="true" aria-labelledby="neir-declaration-title" ref={root} tabIndex={-1}>
      <header className="neir-v7-header"><div className="neir-v7-title-group">
        {review&&!complete&&<button type="button" className="neir-v7-back neir-modal-back" aria-label={tr(['Back','ফিরে যান'])} onClick={()=>setReview(false)}><ArrowLeft size={22}/></button>}
        <h2 id="neir-declaration-title">{tr(['Special Registration','বিশেষ নিবন্ধন'])}</h2></div>
        <button type="button" className="neir-v7-close" aria-label="Close special registration" onClick={onClose}><X size={24}/></button>
      </header>
      <form noValidate className="neir-v7-form" onSubmit={e=>{e.preventDefault();if(!valid||complete)return;if(review)setComplete(true);else setReview(true);}}>
        <div className="neir-v7-body">
          <p className="neir-declaration-note">{tr(['Declaration preview • Use sample information only. Nothing is sent or saved to BTRC.','ঘোষণাভিত্তিক ফর্মের নমুনা • শুধু নমুনা তথ্য ব্যবহার করুন। বিটিআরসিতে কোনো তথ্য পাঠানো বা সংরক্ষণ করা হবে না।'])}</p>
          {complete?<div className="neir-declaration-complete" role="status"><CheckCircle2 size={48} aria-hidden="true"/>
            <h3 ref={reviewRef} tabIndex={-1}>{tr(['Declaration preview completed','ঘোষণার নমুনা সম্পন্ন হয়েছে'])}</h3>
            <p>{tr(['No registration application was submitted. Your application history and available slots are unchanged.','কোনো নিবন্ধন আবেদন জমা হয়নি। আবেদনের ইতিহাস ও খালি স্লট অপরিবর্তিত আছে।'])}</p>
          </div>:review?<section className="neir-v7-section"><h3 className="neir-v7-section-heading" ref={reviewRef} tabIndex={-1}>{tr(['Review your declaration','আপনার ঘোষণা পর্যালোচনা করুন'])}</h3>
            <dl className="neir-declaration-summary"><div><dt>IMEI</dt><dd>{imei}</dd></div><div><dt>{tr(['Acquisition method','প্রাপ্তির পদ্ধতি'])}</dt><dd>{tr(choices.find(c=>c.value===reason)!.label)}</dd></div>
              {current.map(f=><div key={f.id}><dt>{tr(f.label)}</dt><dd>{display(f)}</dd></div>)}</dl>
            <p className="neir-v7-hint">{tr(['Declaration accepted for this preview only.','শুধু এই নমুনার জন্য ঘোষণা গ্রহণ করা হয়েছে।'])}</p></section>:<>
            <section className="neir-v7-section neir-v7-imei-section">
              <h3 className="neir-v7-section-heading">{tr(['Enter the IMEI number of the device you want to register','নিবন্ধন করতে চান এমন ডিভাইসের IMEI নম্বর লিখুন'])}</h3>
              <label className="neir-v7-field" htmlFor="neir-v7-imei"><span>{tr(['IMEI Number','IMEI নম্বর'])} <b aria-hidden="true">*</b></span>
                <UiDigitInput id="neir-v7-imei" value={imei} length={15} required invalid={!!imei&&!validImei} onValueChange={v=>{setImei(v);setAgreed(false);if(!/^\d{14,15}$/.test(v)){setReason(null);setValues({});}}}/>
                <span className="neir-v7-hint">{tr(['Enter 14 or 15 sample IMEI digits.','নমুনা IMEI-এর ১৪ বা ১৫টি সংখ্যা লিখুন।'])}</span>
              </label>
            </section>
            <div className="neir-v7-divider"/>
            <fieldset className="neir-v7-reason-fieldset" disabled={!validImei}><legend>{tr(['How did you get this device?','ডিভাইসটি কীভাবে পেয়েছেন?'])} <b aria-hidden="true">*</b></legend>
              <div className="neir-v7-reason-list">{choices.map(({value,label,Icon})=><label key={value} className={'neir-v7-reason-card'+(!validImei?' is-disabled':'')+(reason===value?' is-selected':'')}>
                <input type="radio" name="application-reason" aria-label={tr(label)} value={value} checked={reason===value} onChange={()=>resetMethod(value)}/>
                <span className="neir-v7-reason-icon" aria-hidden="true"><Icon size={23} strokeWidth={1.8}/></span>
                <span className="neir-v7-reason-copy"><strong>{tr(label)}</strong></span><span className="neir-v7-choice-circle" aria-hidden="true">{reason===value&&<Check size={13}/>}</span>
              </label>)}</div>
            </fieldset>
            {validImei&&reason&&<div className="neir-v7-stage"><div className="neir-v7-divider"/>
              <section className="neir-v7-section"><h3 className="neir-v7-section-heading">{tr(reason==='airmail'?['Purchase information','ক্রয়ের তথ্য']:reason==='gift'?['Donor information','উপহারদাতার তথ্য']:['Travel information','ভ্রমণের তথ্য'])}</h3>
                <div className="neir-v7-grid">{current.map((f,i)=><label key={f.id} className={'neir-v7-field'+(i===4?' neir-v7-span':'')} htmlFor={'neir-declaration-'+f.id}>
                  <span>{tr(f.label)} <b aria-hidden="true">*</b></span>
                  {f.kind==='select'?<UiSelect id={'neir-declaration-'+f.id} value={values[f.id]||''} required onChange={e=>update(f.id,e.target.value)}>
                    <option value="">{tr(['Select an option','একটি বিকল্প নির্বাচন করুন'])}</option>
                    {(f.country?countryOptions:f.options!.map(o=>({value:o.value,label:tr(o.label)}))).map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
                  </UiSelect>:<UiInput id={'neir-declaration-'+f.id} type={f.kind==='date'?'date':'text'} value={values[f.id]||''} required
                    min={f.kind==='date'?'2000-01-01':undefined} max={f.kind==='date'?today():undefined} maxLength={f.kind==='reference'?80:undefined} autoComplete="off"
                    placeholder={f.kind==='reference'?tr(['Enter a sample reference','নমুনা নম্বর লিখুন']):undefined}
                    aria-invalid={!!values[f.id]&&!validField(f)} onChange={e=>update(f.id,e.target.value)}/>}
                  {!!values[f.id]&&!validField(f)&&<small role="alert" className="neir-v7-error">{tr(['Check this value.','তথ্যটি যাচাই করুন।'])}</small>}
                </label>)}</div>
              </section><div className="neir-v7-divider"/>
              <section className="neir-v7-section"><h3 className="neir-v7-section-heading">{tr(['Applicant declaration','আবেদনকারীর ঘোষণা'])}</h3>
                <label className="neir-declaration-check"><input type="checkbox" checked={agreed} required onChange={e=>setAgreed(e.target.checked)}/><span>{tr(declaration)}</span></label>
              </section></div>}
          </>}
        </div>
        <footer className="neir-v7-footer">
          {complete?<UiButton variant="primary" onClick={onClose}>{tr(['Done','সম্পন্ন'])}</UiButton>:<>
            <UiButton variant="link" className="neir-v7-cancel" onClick={review?()=>setReview(false):onClose}>{tr(review?['Edit','সম্পাদনা']:['Cancel','বাতিল'])}</UiButton>
            <UiButton variant="primary" className="neir-v7-next" type="submit" disabled={!valid}>{tr(review?['Complete preview','নমুনা সম্পন্ন করুন']:['Review','পর্যালোচনা'])}</UiButton>
          </>}
        </footer>
      </form>
    </section>
  </div>;
}

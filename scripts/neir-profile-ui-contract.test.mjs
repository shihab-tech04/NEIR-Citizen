import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = file => readFileSync(file,'utf8');
const profile = read('src/components/CitizenImeiListView.tsx');
const style = read('src/components/CitizenImeiListView.css');
const wizard = read('src/components/ProfileSpecialRegistrationModal.tsx');
const wizardStyle = read('src/components/ProfileSpecialRegistrationModal.css');
const edge = read('supabase/functions/neir-prototype-special/index.ts');
assert(profile.includes("searchedImei !== null && !eligibilityLoading && !eligibilityError && <div className=\"neir-profile-search-outcome\""),
  'Search results must not render before the user submits an IMEI');
assert(!profile.includes('Your device information will appear here'),
  'Old always-visible empty state must stay removed');
assert(!profile.includes('stolenTarget') && !profile.includes('Mark as Stolen'),
  'Remove obsolete stolen flow completely without replacing device status');
assert(wizard.includes("const imeiFromSearch = initialImei.trim().length > 0;") &&
  wizard.includes("readOnly={imeiFromSearch}"),
  'Only search-prefilled IMEIs are locked; new blank registrations remain editable');
assert(wizardStyle.includes('.neir-v7-imei-section input[readonly]'),
  'A read-only IMEI must have a visible state within the approved modal design');
assert(profile.includes("onClick={() => setDeclarationOpen(true)}") && profile.includes("!registrationOnly && declarationOpen && <ProfileDeclarationRegistrationModal"),
  'Profile direct Apply opens the separate declaration preview; homepage and searched IMEI remain legacy');
assert(profile.includes("disabled={reachedLimit}"),'Quota-aware profile action remains guarded');
assert(profile.includes('className="neir-profile-overview"') &&
  profile.includes('className="neir-profile-registration-card"'),
  'Profile and Special Registration must render as two separate overview cards');
assert(profile.includes('neir-profile-registration-capacity') &&
  profile.includes("availableSlots.toLocaleString('bn-BD')"),
  'Registration capacity must use live slot count with EN/BN parity');
assert(style.includes('grid-template-columns:repeat(2,minmax(0,1fr))') &&
  style.includes('@media(max-width:850px)'),
  'Two cards must share a desktop row and stack responsively on mobile');
assert(profile.indexOf('className="neir-profile-registration-card"') <
  profile.indexOf("className={'neir-profile-search-panel'"),
  'New cards must remain above the untouched device search and application history');
assert((profile.match(/neir-profile-detail-grid/g)||[]).length === 2,
  'IMEI and Special Registration dialogs must use the same details layout');
assert(style.includes('.neir-profile-search-input input.neir-ui-control:focus-visible'),
  'Inner IMEI input must not draw a second focus border');
assert(wizardStyle.includes('.neir-v7-reason-card.is-selected') &&
       wizardStyle.includes('box-shadow:none'),
  'Selected acquisition reason must use one selection border');
const sets = wizard.split('const documentSets:')[1].split('const maxFileSize')[0];
const section = (start,end) => sets.split(start)[1].split(end)[0];
const tour = section("'foreign-tour': [",'  gift: [');
const gift = section('  gift: [','  airmail: [');
const airmail = section('  airmail: [','];');
const ids = text => [...text.matchAll(/id: '([^']+)'/g)].map(m=>m[1]);
assert.deepEqual(ids(tour),['passportInfo','arrivalSeal'],
  'Foreign Tour must request only passport information and arrival-seal documents');
assert.deepEqual(ids(gift),['donorPassport','donorArrivalSeal'],
  'Gift must offer donor passport information and arrival-seal documents');
assert.deepEqual(ids(airmail),['commercialInvoice','courierBill'],
  'Air Mail document checklist is approved and must not change');
assert(gift.includes("label: 'Passport Info Page (Donor)', required: true") && gift.includes("label: 'Passport Arrival Date Seal (Donor)', required: false"), 'Only donor passport is mandatory for Gift');
assert(edge.includes("(reason==='gift'&&!selected.includes('donorPassport'))"), 'Edge requires donor passport only');
const newSql=read('supabase/migrations/20261129104700_neir_optional_donor_arrival_seal.sql');
assert(newSql.includes("p_reason='gift' AND NOT p_documents ? 'donorPassport'"), 'SQL requires donor passport only');
assert(newSql.includes("ARRAY['passportInfo','arrivalSeal']"), 'Foreign Tour SQL validation preserved');
assert(edge.includes("['passportInfo','arrivalSeal'].some(type=>!selected.includes(type))"),
  'Edge function must accept the two-document Foreign Tour submission');
assert(edge.includes("gift:['donorPassport','donorArrivalSeal','imeiBox','giftDeed']"),
  'Do not invalidate historic submissions with four legacy Gift document types');
const sharedTable=read('src/ui/NeirUI.tsx');
const sharedTableCss=read('src/ui/neir-ui.css');
assert(profile.includes('renderMobileCard={row => <article className="neir-special-mobile-card"'),
  'Citizen Special Registration uses Admin-parity record cards on small devices');
assert(sharedTable.includes('renderMobileCard?:') && sharedTable.includes('visibleRows.map((row, index)'),
  'Shared table mobile cards must preserve desktop search/sort filtering');
assert(sharedTableCss.includes('max-width:1023px') && sharedTableCss.includes('.neir-ui-table-scroll--desktop{display:none}'),
  'Small screens must show cards without the truncated desktop table');
assert(style.includes('.neir-profile-identity .neir-profile-edit,') &&
  style.includes('.neir-profile-registration-card .neir-profile-apply'),
  'Edit and Apply must use identical width and minimum height');
console.log('PASS: NEIR Citizen profile UI, dialogs, borders and acquisition-specific document rules');

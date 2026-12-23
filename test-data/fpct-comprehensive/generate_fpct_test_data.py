import csv, json, re
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
ROOT=Path(__file__).resolve().parent; PROJECT=ROOT.parents[1]; TEMPLATES=PROJECT/'public'/'templates'; TODAY=date(2026,12,23); N=120
first=['Amani','Neema','Baraka','Rehema','Tumaini','Upendo','Daniel','Grace','Ester','Daudi','Joyce','Musa','Sarah','Yohana','Pendo','Elia','Debora','Paulo','Anna','Emmanuel']
last=['Mwakalinga','Mushi','Mashauri','Mhando','Mwakipesile','Mrema','Msuya','Mwakasege','Lema','Mfinanga','Mwakibete','Magesa','Mollel','Mwamoto','Mlay','Mwakajinga','Mwaipaja','Mwakalukwa','Mwakibolwa','Mwakalinga']
wards=['Mungumaji','Unyamikumbi','Majengo','Kindai','Utemini','Minga','Mitunduruni','Ipembe','Mtipa','Mkalama']; districts=['Singida Urban','Singida Rural','Ikungi','Manyoni','Iramba','Mkalama']; regions=['Singida','Dodoma','Manyara','Tabora','Morogoro']
ministry_types=['worship','discipleship','outreach','care','operations','youth','children','general']; event_types=['service','conference','fellowship','training','outreach','youth','children','general']; content_types=['sermon','teaching','article','devotional']; methods=['cash','bank_transfer','mobile_money','cheque','other']; funds=['GENERAL','TITHES','OFFERINGS','MISSIONS','BUILDING','BENEVOLENCE']; cats=['UTILITIES','MINISTRY','FACILITIES','TRANSPORT','ADMIN','BENEVOLENCE','EQUIPMENT','EVENTS','OTHER']; times=['09:00','10:00','14:00','16:00','18:00']; ends=['10:00','11:30','15:30','17:00','19:00']
def write(rel,rows,headers=None):
 p=ROOT/rel;p.parent.mkdir(parents=True,exist_ok=True);headers=headers or list(rows[0]);
 with p.open('w',encoding='utf-8-sig',newline='') as f:w=csv.DictWriter(f,fieldnames=headers,extrasaction='ignore',lineterminator='\n');w.writeheader();w.writerows(rows)
 return p
def th(name):
 with (TEMPLATES/name).open(encoding='utf-8-sig',newline='') as f:return next(csv.reader(f))
def ago(n):return (TODAY-timedelta(days=n)).isoformat()
def person(i):return first[(i*7)%len(first)],last[(i*11+3)%len(last)]
def money(i,base):return f'{base+((i*7919)%490000):.2f}'
# 120 active member fixtures, reserved test email domain and deliberately non-routable synthetic phone values.
members=[]
for i in range(1,N+1):
 fn,ln=person(i);d=date(1960+i%42,1+i%12,1+i%27);b=i%4!=0
 members.append({'first_name':fn,'middle_name':['Juma','Asha','Peter','Mariam','Joseph','Hawa'][i%6],'last_name':ln,'email':f'member{i:03d}@example.test','phone_number':f'+255 000 10{i:03d}','alternate_phone':f'+255 000 20{i:03d}','date_of_birth':d.isoformat(),'gender':['female','male'][i%2],'marital_status':['single','married','widowed','divorced'][i%4],'address_line':f'Plot {i} Test Street, Singida','ward':wards[i%len(wards)],'district':districts[i%len(districts)],'region':regions[i%len(regions)],'preferred_locale':['sw','en'][i%2],'membership_status':'active','membership_date':ago(30+(i*13)%300),'baptism_status':'baptized' if b else 'not_baptized','baptism_date':ago(365+(i*7)%1800) if b else '', 'ministry_interests':f'QA Ministry {(i%100)+1:03d};QA Ministry {((i+3)%100)+1:03d}'})
write('members/members.csv',members,th('members-import-template.csv'))
# 100 distinct QA ministries to exercise the importer's volume, type and status handling.
mins=[{'name':f'QA Test Ministry {i:03d}','description':f'Synthetic ministry fixture {i:03d} for import and permission testing.','ministry_type':ministry_types[(i-1)%8],'meeting_schedule':['Monday 17:00','Tuesday 16:00','Wednesday 18:00','Friday 17:30','Saturday 10:00'][i%5],'status':'inactive' if i%10==0 else 'active'} for i in range(1,101)]
write('ministries/ministries.csv',mins,th('ministries-import-template.csv'))
# Import this file into ONE selected ministry. The API is ministry-ID scoped.
roles=['leader','assistant_leader','secretary','treasurer']+['member']*(N-4)
assign=[{'member_number':'','email':f'member{i:03d}@example.test','role':roles[i-1],'start_date':ago(20+(i*3)%250),'notes':f'Synthetic QA assignment {i:03d}; one target ministry only.'} for i in range(1,N+1)]
write('ministries/assignments-one-ministry.csv',assign,th('ministry-assignments-import-template.csv'))
# Visitors
sources=['sunday_service','event','website','invitation','community_outreach','other'];vis=[]
for i in range(1,N+1):
 fn,ln=person(i+300);vis.append({'first_name':fn,'last_name':ln,'phone_number':f'+255 000 30{i:03d}','email':f'visitor{i:03d}@example.test','visit_date':ago((i*5)%300),'first_visit':'true' if i%3 else 'false','source':sources[(i-1)%6],'preferred_locale':['sw','en'][i%2],'consent_to_contact':'true' if i%2 else 'false','notes':f'Synthetic visitor fixture {i:03d}.'})
write('visitors/visitors.csv',vis,th('visitors-import-template.csv'))
# Valid finance imports
giving=[]
for i in range(1,N+1):
 fn,ln=person(i);giving.append({'fund_code':funds[(i-1)%6],'donor_name':f'{fn} {ln}','amount':money(i,15000),'payment_method':methods[(i-1)%5],'received_on':ago((i*2)%330),'external_reference':f'QA-GIVING-{i:04d}','notes':f'Synthetic giving fixture {i:03d}; not a real contribution.'})
write('finance/import/giving-valid.csv',giving,th('giving-import-template.csv'))
expenses=[]
for i in range(1,N+1):expenses.append({'category_code':cats[(i-1)%9],'title':f'QA expense fixture {i:03d} - church operations','vendor_name':f'Synthetic Vendor {i:03d}','amount':money(i+500,8000),'incurred_on':ago((i*3)%330),'payment_method':methods[(i-1)%5],'external_reference':f'QA-EXPENSE-{i:04d}','description':f'Synthetic expense fixture {i:03d}; no actual purchase or payment.'})
write('finance/import/expenses-valid.csv',expenses,th('expenses-import-template.csv'))
# Deliberately invalid and duplicate cases stay separate from valid import files.
gi=[dict(giving[i]) for i in range(8)];gi[0]['fund_code']='NOT_A_REAL_FUND';gi[1]['amount']='0';gi[2]['payment_method']='crypto';gi[3]['received_on']='2026-02-30';gi[4]['external_reference']='';gi[5]['amount']='12.999';gi[6]['external_reference']='X'*121;gi[7]['fund_code']='bad code'
write('finance/validation/giving-invalid.csv',gi,th('giving-import-template.csv'))
ei=[dict(expenses[i]) for i in range(8)];ei[0]['category_code']='NO_SUCH_CATEGORY';ei[1]['title']='';ei[2]['amount']='-1';ei[3]['payment_method']='crypto';ei[4]['incurred_on']='2026-13-01';ei[5]['external_reference']='';ei[6]['external_reference']='R'*121;ei[7]['amount']='1.234'
write('finance/validation/expenses-invalid.csv',ei,th('expenses-import-template.csv'))
gd=[dict(giving[0]),dict(giving[1])];gd[1]['external_reference']=gd[0]['external_reference'];write('finance/validation/giving-duplicate-reference.csv',gd,th('giving-import-template.csv'))
ed=[dict(expenses[0]),dict(expenses[1])];ed[1]['external_reference']=ed[0]['external_reference'];write('finance/validation/expenses-duplicate-reference.csv',ed,th('expenses-import-template.csv'))
# 120 events + 120 publications. Draft-only; no automatic publication or media claims.
content=[]
for i in range(1,N+1):
 d=date(2027,1,1)+timedelta(days=i*2);t=i%5
 content.append({'record_type':'event','title':f'QA Church Event {i:03d}','status':'draft','event_type':event_types[(i-1)%8],'starts_at':f'{d.isoformat()} {times[t]}','ends_at':f'{d.isoformat()} {ends[t]}','location':'FPCT Ararat City Church, Singida','description':f'Synthetic event fixture {i:03d}. Review before publication.','registration_required':'false','capacity':str(50+i%151)})
for i in range(1,N+1):
 d=date(2026,1,1)+timedelta(days=i*2);fn,ln=person(i+50)
 base={'record_type':'publication','status':'draft','content_type':content_types[(i-1)%4],'sermon_date':d.isoformat(),'preacher':f'{fn} {ln} (Synthetic QA)','scripture':['Yohana 3:16','Zaburi 23:1-6','Warumi 12:1-2','Mathayo 5:1-12'][i%4],'summary':f'Synthetic content summary {i:03d}; editorial review required.','content':f'REFERENCE TEST CONTENT ONLY. Not an approved church teaching. Fixture {i:03d}.'}
 language=['sw','en','both'][i%3]
 if language=='both':
  content.append({**base,'title':f'Mafundisho ya majaribio {i:03d}','language':'sw','title_sw':''})
  content.append({**base,'title':f'QA Teaching Resource {i:03d}','language':'en','title_sw':''})
 else:
  content.append({**base,'title':f'QA Teaching Resource {i:03d}' if language=='en' else f'Mafundisho ya majaribio {i:03d}','language':language,'title_sw':''})
write('content/published-content.csv',content,th('published-content-import-template.csv'))
# Session-scoped attendance import accepts attendee_name; no real member or visitor IDs invented.
att=[]
for i in range(1,N+1):fn,ln=person(i+700);att.append({'member_number':'','visitor_number':'','attendee_name':f'QA Guest {i:03d} {fn} {ln}'})
write('attendance/attendance-one-session.csv',att,th('attendance-import-template.csv'))
# Schema-derived reference fixtures, explicitly NOT direct-import files.
ann=[{'title':f'QA Announcement {i:03d}','title_sw':f'Tangazo la majaribio {i:03d}','body':f'Synthetic announcement fixture {i:03d}. Do not publish without review.','body_sw':f'Tangazo la majaribio pekee {i:03d}. Lisichapishwe bila ukaguzi.','status':'draft','publish_at':'','expires_at':''} for i in range(1,N+1)]
write('reference-only/announcements-fixture.csv',ann)
pr=[]
for i in range(1,N+1):fn,ln=person(i+900);pr.append({'requester_name':f'{fn} {ln}','subject':f'QA prayer request {i:03d}','request_text':f'Synthetic prayer request for testing only, fixture {i:03d}. No real personal or health information.','confidentiality':['pastoral','leadership'][i%2],'status':['open','praying','answered'][i%3],'member_email':f'member{i:03d}@example.test'})
write('reference-only/prayer-requests-fixture.csv',pr)
stypes=['baptism','child_dedication','wedding','membership_certificate','membership_letter','counselling','pastoral_visit','benevolence','ministry_join','other'];sr=[]
for i in range(1,N+1):sr.append({'member_email':f'member{i:03d}@example.test','request_type':stypes[(i-1)%10],'subject':f'QA service request {i:03d}','details':f'Synthetic member service request for testing only. Fixture {i:03d}; no real personal circumstances.','preferred_date':ago((i*4)%180),'confidentiality':['standard','pastoral'][i%2],'status':['submitted','under_review','approved','declined'][i%4]})
write('reference-only/service-requests-fixture.csv',sr)
acts=[]
for i in range(1,N+1):acts.append({'ministry_name':f'QA Test Ministry {((i-1)%100)+1:03d}','activity_type':['meeting','service','outreach','training','rehearsal','other'][i%6],'activity_date':ago((i*3)%330),'location':'FPCT Ararat City Church, Singida','description':f'Synthetic ministry activity fixture {i:03d}.','attendance_count':str(5+i%80),'outcome':f'QA outcome fixture {i:03d}.','status':['planned','completed','cancelled'][i%3]})
write('reference-only/ministry-activities-fixture.csv',acts)
# Reference values copied from migration seed definitions.
write('reference/funds.csv',[{'fund_code':c,'name':n,'active':'true'} for c,n in [('GENERAL','General Giving'),('TITHES','Tithes'),('OFFERINGS','Offerings'),('MISSIONS','Missions'),('BUILDING','Building Fund'),('BENEVOLENCE','Benevolence')]])
write('reference/expense-categories.csv',[{'category_code':c,'name':n,'active':'true'} for c,n in [('UTILITIES','Utilities'),('MINISTRY','Ministry Activities'),('FACILITIES','Facilities and Maintenance'),('TRANSPORT','Transport'),('ADMIN','Administration'),('BENEVOLENCE','Benevolence and Care'),('EQUIPMENT','Equipment'),('EVENTS','Events'),('OTHER','Other')]])
write('reference/payment-methods.csv',[{'payment_method':m} for m in methods])
write('reference/church-settings-fixture.csv',[{'church_name':'FPCT Ararat City Church','abbreviation':'ACC','location':'Singida, Tanzania','primary_contact_name':'Synthetic Test Contact','primary_contact_phone':'+255 000 900 001','secondary_contact_name':'Synthetic Test Secretary','secondary_contact_phone':'+255 000 900 002','contact_email':'acc-test@example.test','website_url':'https://example.test/acc','motto_en':'Reach \u00b7 Transform \u00b7 Empower','motto_sw':'Fikia \u00b7 Badilisha \u00b7 Wezesha','default_locale':'sw'}])
# Expected export arithmetic, calculated from valid finance import source rows.
def agg(rows,key):
 d=defaultdict(lambda:[0,0])
 for r in rows:d[r[key]][0]+=1;d[r[key]][1]+=int(round(float(r['amount'])*100))
 return [{'code':k,'transaction_count':v[0],'total_tzs':f'{v[1]/100:.2f}'} for k,v in sorted(d.items())]
write('finance/expected-exports/expected-giving-by-fund.csv',agg(giving,'fund_code'))
write('finance/expected-exports/expected-expenses-by-category.csv',agg(expenses,'category_code'))
write('finance/expected-exports/expected-finance-totals.csv',[{'dataset':'giving','row_count':len(giving),'total_tzs':f'{sum(int(round(float(x["amount"])*100)) for x in giving)/100:.2f}','currency':'TZS','from_date':min(x['received_on'] for x in giving),'to_date':max(x['received_on'] for x in giving)},{'dataset':'expenses','row_count':len(expenses),'total_tzs':f'{sum(int(round(float(x["amount"])*100)) for x in expenses)/100:.2f}','currency':'TZS','from_date':min(x['incurred_on'] for x in expenses),'to_date':max(x['incurred_on'] for x in expenses)}])
# Validate BOM, template headers, row widths, minimum rows, unique references and fixture joins.
report=[];errors=[];manifest=[]
importable={'members/members.csv':'members-import-template.csv','ministries/ministries.csv':'ministries-import-template.csv','ministries/assignments-one-ministry.csv':'ministry-assignments-import-template.csv','visitors/visitors.csv':'visitors-import-template.csv','attendance/attendance-one-session.csv':'attendance-import-template.csv','content/published-content.csv':'published-content-import-template.csv','finance/import/giving-valid.csv':'giving-import-template.csv','finance/import/expenses-valid.csv':'expenses-import-template.csv'}
for p in sorted(x for x in ROOT.rglob('*.csv') if x.name not in {'manifest.csv','validation-report.csv'}):
 rel=p.relative_to(ROOT).as_posix();raw=p.read_bytes()
 if not raw.startswith(b'\xef\xbb\xbf'):errors.append(f'{rel}: missing UTF-8 BOM')
 with p.open(encoding='utf-8-sig',newline='') as f:rd=csv.DictReader(f);rows=list(rd);headers=rd.fieldnames or []
 if any(None in r or any(v is None for v in r.values()) for r in rows):errors.append(f'{rel}: malformed row width')
 if rel in importable and headers!=th(importable[rel]):errors.append(f'{rel}: header differs from project template')
 if rel in importable and len(rows)<100:errors.append(f'{rel}: fewer than 100 rows')
 if rel=='content/published-content.csv' and any(r.get('language') not in {'sw','en'} for r in rows if r.get('record_type')=='publication'):errors.append('content: publications must use one supported language (sw or en) per row')
 if rel=='members/members.csv' and len({r['email'] for r in rows})!=len(rows):errors.append('members: duplicate email')
 if rel=='ministries/assignments-one-ministry.csv':
  emails=[r['email'] for r in rows]
  if len(set(emails))!=len(emails) or any(e not in {f'member{i:03d}@example.test' for i in range(1,N+1)} for e in emails):errors.append('assignments: duplicate or unresolved member email')
  if sum(r['role']=='leader' for r in rows)!=1:errors.append('assignments: expected exactly one leader')
 if rel=='finance/import/giving-valid.csv':
  refs=[r['external_reference'] for r in rows]
  if len(set(refs))!=len(refs):errors.append('giving: duplicate external references')
  for n,r in enumerate(rows,2):
   if r['fund_code'] not in funds or r['payment_method'] not in methods or not re.fullmatch(r'\d{1,12}(\.\d{1,2})?',r['amount']) or float(r['amount'])<=0 or not re.fullmatch(r'\d{4}-\d{2}-\d{2}',r['received_on']) or not r['external_reference'] or len(r['external_reference'])>120:errors.append(f'giving: invalid row {n}')
 if rel=='finance/import/expenses-valid.csv':
  refs=[r['external_reference'] for r in rows]
  if len(set(refs))!=len(refs):errors.append('expenses: duplicate external references')
  for n,r in enumerate(rows,2):
   if r['category_code'] not in cats or r['payment_method'] not in methods or not re.fullmatch(r'\d{1,12}(\.\d{1,2})?',r['amount']) or float(r['amount'])<=0 or len(r['title'])<3 or not r['external_reference'] or len(r['external_reference'])>120:errors.append(f'expenses: invalid row {n}')
 status='FAIL' if any(e.startswith(rel+':') for e in errors) else 'PASS';report.append({'file':rel,'rows':len(rows),'columns':len(headers),'encoding':'UTF-8 BOM','status':status})
 purpose='import' if rel in importable else ('export comparison' if rel.startswith('finance/expected-exports/') else 'reference only')
 manifest.append({'filename':rel,'dataset':rel.split('/')[0],'row_count':len(rows),'encoding':'UTF-8 with BOM','headers':'|'.join(headers),'purpose':purpose})
manifest.extend([{'filename':'manifest.csv','dataset':'metadata','row_count':str(len(report)+2),'encoding':'UTF-8 with BOM','headers':'filename|dataset|row_count|encoding|headers|purpose','purpose':'package metadata'},{'filename':'validation-report.csv','dataset':'metadata','row_count':str(len(report)),'encoding':'UTF-8 with BOM','headers':'file|rows|columns|encoding|status','purpose':'validation report'}])
write('manifest.csv',manifest);write('validation-report.csv',report)
(ROOT/'validation-report.json').write_text(json.dumps({'status':'PASS' if not errors else 'FAIL','file_count':len(report),'total_data_rows':sum(x['rows'] for x in report),'errors':errors,'files':report},indent=2,ensure_ascii=False),encoding='utf-8')
if errors:print('VALIDATION FAIL');print('\n'.join(errors));raise SystemExit(1)
print(f'VALIDATION PASS | {len(report)} CSV files | {sum(x["rows"] for x in report)} total data rows')
for x in report:print(f'{x["status"]} | {x["rows"]:>4} rows | {x["file"]}')

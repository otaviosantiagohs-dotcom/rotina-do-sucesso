'use strict';
const {verifySession}=require('./commercial-status');
const {serverKey}=require('../lib/rotina-server.cjs');
const {rpc}=require('../lib/commercial-access.cjs');
const {managerRole}=require('../lib/homologation.cjs');
const levels=new Set(['performance','capitao','tenente','aspirante','captador']);
const permitted=(config,level)=>!config?.permissions?.view||(Array.isArray(config.permissions.view)&&config.permissions.view.includes(level));
const permissionFields=new Set(['rank','person','unit','count','own_count','own_rank','points_to_next','over_plus_total','over_agency_total','score','rate','premiation','sales_pts','rep_pts','meta_pts','crm_pts','plan_pts','plan_score','plan_source','gru_sales','companies','crm_companies']);
const defaultVisibleFields=['rank','person','unit','count'];
const defaultLegacyFields=['count','score','rate','premiation','sales_pts','rep_pts','meta_pts','crm_pts','plan_pts','plan_score','plan_source','gru_sales','companies','crm_companies'];
function fieldsFor(config,level,isAdmin){
 if(isAdmin)return [...permissionFields];
 const configured=config?.permissions?.fields?.[level];
 return Array.isArray(configured)?configured.filter(x=>permissionFields.has(x)):(config?.metric?.type==='count'&&config?.metric?.source==='emissions'?defaultVisibleFields:defaultLegacyFields);
}
function redactCampaignRow(row,fields){
 const map={count:'sales_count',score:'total',rate:'rate',premiation:'prem_total',sales_pts:'sales_pts',rep_pts:'rep_pts',meta_pts:'meta_pts',crm_pts:'crm_pts',plan_pts:'plan_pts',plan_score:'plan_score',plan_source:'plan_source',gru_sales:'gru_sales',companies:'companies',crm_companies:'crm_companies'};
 const keep=new Set(['month','wintour_user']);if(fields.includes('unit'))keep.add('primary_store');for(const field of fields){const key=map[field];if(key)keep.add(key);if(field==='premiation')keep.add('prem_avg');}
 return Object.fromEntries(Object.entries(row||{}).filter(([key])=>keep.has(key)));
}
const nativeCntAcordo={schema:'rotina-sucesso.campaign.v1',config_version:7,code:'CNTACORDO',name:'CNTACORDO · Arena de Emissões',cycle:'2026-12',start_month:'2026-12-01',end_month:'2026-12-31',active:true,description:'Campanha nativa de contagem de emissões CNTACORDO por emissor.',metric:{type:'count',source:'emissions',supplier_field:'supplier',supplier_value:'CNTACORDO',group_by:'issuer',exclude_statuses:['CA','RC','CANCELADO'],label:'Arena de Emissões',unit:'pontos',group_label:'Emissor'},ranking:{limit:10,podium:5,show_avatars:true,columns:['rank','person','unit','count']},presentation:{template:'campaign-arena-v1',personal_card:{enabled:true,fields:['own_count','own_rank','points_to_next']},positions_six_to_ten:'columns'},financials:{participant:{enabled:false},ranking_total:{component:'over_emissor',label:'Over Plus total do Top 10'},campaign_total:{component:'over_ag',label:'Over Agência total · CNTACORDO'}},rules_title:'CNTACORDO · regras da Arena',rules_note:'Cada emissão CNTACORDO vale um ponto para o emissor.',rules:[{title:'Pontuação',text:'Cada emissão válida CNTACORDO vale 1 ponto.'},{title:'Atribuição',text:'O ponto é contado para o emissor, mesmo quando há captador.'},{title:'Ranking',text:'O Top 10 mostra emissor, unidade e pontos; cada participante vê o próprio resultado e saldo.'},{title:'Privacidade',text:'Participantes não veem valores financeiros; Over fica disponível somente ao Performance/Admin.'}],permissions:{view:['performance','capitao','tenente','aspirante','captador'],fields:{capitao:['rank','person','unit','count','own_count','own_rank','points_to_next'],tenente:['rank','person','unit','count','own_count','own_rank','points_to_next'],aspirante:['rank','person','unit','count','own_count','own_rank','points_to_next'],captador:['rank','person','unit','count','own_count','own_rank','points_to_next']}},arena:{enabled:true}};
const arenaEnabled=config=>config?.metric?.type==='count'&&config.metric.source==='emissions'&&config.arena?.enabled!==false;

const json=(res,status,payload)=>res.status(status).json(payload);
const validCode=value=>typeof value==='string'&&/^[-a-z0-9_]{3,80}$/i.test(value);
const validMonth=value=>typeof value==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(value);
const monthBounds=month=>({start:month+'-01',end:month+'-'+String(new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()).padStart(2,'0')});

module.exports=async function campaignsAdmin(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0, must-revalidate');
 res.setHeader('Pragma','no-cache');
 res.setHeader('Vary','Authorization');
 if(!['GET','POST'].includes(req.method))return json(res,405,{status:'method_not_allowed'});
 const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization||'')?.[1];
 if(!token)return json(res,401,{status:'unauthorized'});
 try{
  const profile=await verifySession(token);
  if(!profile)return json(res,401,{status:'unauthorized'});
  const isAdmin=profile.role==='performance';
  if(req.method==='POST'&&!isAdmin)return json(res,403,{status:'forbidden'});
  const base=new URL(process.env.ROTINA_SUPABASE_URL).origin,key=serverKey(process.env);
  const call=async(path,method='GET',body,prefer)=>{
   const headers={apikey:key,Authorization:'Bearer '+key,Accept:'application/json'};
   if(body!==undefined)headers['Content-Type']='application/json';
   if(prefer)headers.Prefer=prefer;
   const response=await fetch(base+'/rest/v1/'+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(12000),redirect:'error'});
   const text=await response.text();let data=null;try{data=text?JSON.parse(text):null}catch{}
   if(!response.ok)throw Error('database');
   return data;
  };
  const readAll=async(path,pageSize=1000)=>{const rows=[];for(let offset=0;offset<=50000;offset+=pageSize){const glue=path.includes('?')?'&':'?';const page=await call(path+glue+'limit='+pageSize+'&offset='+offset);const batch=Array.isArray(page)?page:[];rows.push(...batch);if(batch.length<pageSize)break;}return rows;};
  const ensureNativeCampaign=async()=>{
   const existing=await call('campaigns?select=id,code&code=eq.CNTACORDO&limit=1').catch(()=>[]);
   if(!Array.isArray(existing)||!existing.length)await call('campaigns?on_conflict=code','POST',{code:'CNTACORDO',name:nativeCntAcordo.name,cycle:nativeCntAcordo.cycle,start_month:nativeCntAcordo.start_month,end_month:nativeCntAcordo.end_month,active:true},'resolution=merge-duplicates,return=minimal');
   const configs=await call('campaign_json_configs?select=code,config,visible&code=eq.CNTACORDO&limit=1').catch(()=>[]);
   if(!Array.isArray(configs)||!configs.length)await call('campaign_json_configs?on_conflict=code','POST',{code:'CNTACORDO',config:nativeCntAcordo,visible:true,updated_by:profile.user_id,updated_at:new Date().toISOString()},'resolution=merge-duplicates,return=minimal');
   else if(Number(configs[0]?.config?.config_version||0)<nativeCntAcordo.config_version)await call('campaign_json_configs?code=eq.CNTACORDO','PATCH',{config:nativeCntAcordo,updated_by:profile.user_id,updated_at:new Date().toISOString()},'return=minimal');
  };
  let level=profile.role==='performance'?'performance':profile.role==='gerente'?'capitao':null;
  if(profile.role==='colaborador'){
   const ps=await call('profiles?select=career_rank&user_id=eq.'+encodeURIComponent(profile.user_id)+'&limit=1');
   const rank=String(ps?.[0]?.career_rank||'').toLowerCase();level=levels.has(rank)?rank:null;
  }
  const arenaRequest=req.method==='GET'&&req.query?.arena==='1';
  if(arenaRequest&&await rpc(process.env,token,'rds_arena_can_access')!==true)return json(res,403,{status:'forbidden'});
  if(req.method==='GET'){
   // Result reads go through the server key. The campaign screen is authenticated,
   // while the campaigns/results tables intentionally do not need public SELECT grants.
   if(req.query?.view==='results'){
    const code=String(req.query.code||'');
    if(!validCode(code))return json(res,400,{status:'invalid_request'});
    let matches=await call('campaigns?select=id,code,name,cycle,start_month,end_month,active,updated_at&code=eq.'+encodeURIComponent(code)+'&limit=1');
    if((!Array.isArray(matches)||!matches.length)&&code==='CNTACORDO'&&isAdmin){await ensureNativeCampaign();matches=await call('campaigns?select=id,code,name,cycle,start_month,end_month,active,updated_at&code=eq.CNTACORDO&limit=1');}
    const campaign=Array.isArray(matches)?matches[0]:null;
    if(!campaign)return json(res,404,{status:'campaign_not_found'});
    const isAdmin=profile.role==='performance';
    let ownLink=null,participants=[];
    // JSON campaigns with an emissions count are calculated from the read-only
    // Commercial source. This avoids requiring manual campaign_results inserts.
    let configRows=[],configAvailable=true;try{configRows=await call('campaign_json_configs?select=config,visible&code=eq.'+encodeURIComponent(code)+'&limit=1')}catch{configAvailable=false;}
    const campaignConfig=Array.isArray(configRows)?(configRows[0]?.config||(code==='CNTACORDO'?nativeCntAcordo:null)):(code==='CNTACORDO'?nativeCntAcordo:null);
    if(!isAdmin&&(!configAvailable&&code!=='CNTACORDO'&&code!=='SOS_PREMIA_2025_2026'||(!campaign.active&&code!=='SOS_PREMIA_2025_2026')||configRows[0]?.visible===false||!permitted(campaignConfig,level)))return json(res,403,{status:'forbidden'});
    if(arenaRequest&&(!campaign.active||(!configAvailable&&code!=='CNTACORDO')||!arenaEnabled(campaignConfig)||!permitted(campaignConfig,level)||configRows[0]?.visible===false||!fieldsFor(campaignConfig,level,isAdmin).includes('person')||!fieldsFor(campaignConfig,level,isAdmin).includes('count')))return json(res,403,{status:'forbidden'});
    if(campaignConfig?.metric?.type==='count'&&campaignConfig?.metric?.source==='emissions'){
     const metric=campaignConfig.metric,ranking=campaignConfig.ranking||{},financials=campaignConfig.financials||{};
     const supplierField=metric.supplier_field,groupBy=metric.group_by;
     const supplier=String(metric.supplier_value||'').trim().toUpperCase();
     const excludedStatuses=new Set((Array.isArray(metric.exclude_statuses)?metric.exclude_statuses:[]).map(x=>String(x).trim().toUpperCase()).filter(Boolean));
     const allowedComponents=new Set(['over_emissor','over_ag','tarifa','taxa_du','taxa_cartao_du','comissao_ag','comissao_mp']);
     const participantEnabled=financials.participant?.enabled!==false;
     const participantField=participantEnabled?String(financials.participant?.component||''):'';
     const rankingField=String(financials.ranking_total?.component||'');
     const campaignField=String(financials.campaign_total?.component||'');
     const configuredCodes=[participantField,rankingField,campaignField].filter(Boolean);
     if(supplierField!=='supplier'||!['issuer','promoter'].includes(groupBy)||!supplier||!Array.isArray(metric.exclude_statuses)||!configuredCodes.length||(participantEnabled&&!allowedComponents.has(participantField))||configuredCodes.some(c=>!allowedComponents.has(c)))return json(res,503,{status:'campaign_config_invalid'});
     const campaignFrom=String(campaign.start_month||'').slice(0,10),campaignTo=String(campaign.end_month||'').slice(0,10);
     if(!/^20\d\d-\d\d-\d\d$/.test(campaignFrom)||!/^20\d\d-\d\d-\d\d$/.test(campaignTo)||campaignFrom>campaignTo)return json(res,503,{status:'campaign_config_invalid'});
     const requestedMonth=String(req.query.month||campaign.cycle||campaignFrom.slice(0,7));
     if(!validMonth(requestedMonth)||requestedMonth<campaignFrom.slice(0,7)||requestedMonth>campaignTo.slice(0,7))return json(res,400,{status:'campaign_month_invalid'});
     const month=monthBounds(requestedMonth),from=month.start>campaignFrom?month.start:campaignFrom,to=month.end<campaignTo?month.end:campaignTo;
     const dsn=process.env.COMERCIAL_DATABASE_URL;
     if(!dsn)return json(res,503,{status:'campaign_source_unavailable'});
     let sql;
     try{
      const u=new URL(dsn);
      if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com')||u.pathname!=='/postgres'||!u.password||u.search||u.hash)throw Error('commercial config');
      const postgres=require('postgres');
      const {scanTickets}=require('../lib/commercial-pages.cjs');
      sql=postgres(dsn,{ssl:{rejectUnauthorized:true,servername:u.hostname,...(process.env.SUPABASE_CA_PEM?{ca:process.env.SUPABASE_CA_PEM}:{})},max:1,prepare:false,connect_timeout:10,idle_timeout:5});
      const report=await sql.begin('isolation level repeatable read read only',async tx=>{
       await tx`set local statement_timeout='30s'`;
       const [role]=await tx`select current_user as name,current_setting('transaction_read_only') as readonly`;
       if(role.name!=='portal_comercial'||role.readonly!=='on')throw Error('commercial role');
       const grouped=new Map(),matchedTickets=new Map();
       await scanTickets(tx,{from,to},async batch=>{
        for(const ticket of batch){
         if(String(ticket[supplierField]||'').trim().toUpperCase()!==supplier||excludedStatuses.has(String(ticket.status_code||'').trim().toUpperCase()))continue;
         const name=String(ticket[groupBy]||'').trim();if(!name)continue;
         const key=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
         const entry=grouped.get(key)||{wintourUser:name,salesCount:0,financialCents:{}};entry.salesCount++;grouped.set(key,entry);matchedTickets.set(ticket.id,{key});
        }
       });
       let componentsAvailable=true;const campaignFinancialCents={};
       const {readProjectedComponents}=require('../scripts/audit-live.cjs');
       const ids=[...matchedTickets.keys()],wanted=new Set(configuredCodes);
       if(wanted.size)for(let i=0;i<ids.length;i+=500){
        const result=await readProjectedComponents(tx,ids.slice(i,i+500));
        if(!result.available){componentsAvailable=false;break;}
        for(const component of result.rows){
         const code=String(component.codigo||'');if(!wanted.has(code))continue;
         const amount=Math.round(Number(component.valor||0)*100);if(!Number.isFinite(amount))continue;
         const ticket=matchedTickets.get(component.id);if(!ticket)continue;
         const entry=grouped.get(ticket.key);entry.financialCents[code]=(entry.financialCents[code]||0)+amount;
         campaignFinancialCents[code]=(campaignFinancialCents[code]||0)+amount;
        }
       }
       return {counts:[...grouped.values()].sort((a,b)=>b.salesCount-a.salesCount||a.wintourUser.localeCompare(b.wintourUser,'pt-BR')),componentsAvailable,campaignFinancialCents};
      });
      if(arenaRequest)return json(res,200,{status:'ok',campaign:{code:campaign.code,name:campaign.name},selectedMonth:requestedMonth,limit:Math.min(50,Math.max(1,Number(ranking.limit)||10)),standings:report.counts.map(p=>({id:p.wintourUser.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase(),name:p.wintourUser,value:p.salesCount}))});
      const links=await call('campaign_user_links?select=wintour_user,link_method&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&user_id=eq.'+encodeURIComponent(profile.user_id)+'&limit=1');
      ownLink=Array.isArray(links)?links[0]||null:null;
      const counts=report.counts;
      const normalizeName=value=>String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9]/g,'');
      const allLinks=await readAll('campaign_user_links?select=wintour_user,user_id&campaign_id=eq.'+encodeURIComponent(campaign.id)).catch(()=>[]);
      // Resolve account identity and unit from saved links first, then exact profile username/name.
      // Never use fuzzy matching: a guessed identity could show another employee's points/avatar.
      const profileColumns='user_id,username,first_name,last_name,unit_id,company_id';
      const profileRows=await readAll('profiles?select='+profileColumns).catch(()=>[]);
      // PostgREST may cap broad reads below the requested limit. Always fetch the authenticated
      // account directly by ID so a later profile row cannot appear unlinked in its own card.
      const ownProfileRows=await call('profiles?select='+profileColumns+'&user_id=eq.'+encodeURIComponent(profile.user_id)+'&limit=1').catch(()=>[]);
      const profileById=new Map((Array.isArray(profileRows)?profileRows:[]).filter(x=>x.user_id).map(x=>[String(x.user_id),x]));
      for(const item of (Array.isArray(ownProfileRows)?ownProfileRows:[]))if(item?.user_id)profileById.set(String(item.user_id),item);
      const allProfiles=[...profileById.values()];
      const candidates=new Map();
      const firstNameCandidates=new Map();
      for(const item of (Array.isArray(allProfiles)?allProfiles:[])){
       const keys=[item.username,[item.first_name,item.last_name].filter(Boolean).join(' ')].map(normalizeName).filter(Boolean);
       for(const key of keys){const bucket=candidates.get(key)||[];if(!bucket.some(x=>String(x.user_id)===String(item.user_id)))bucket.push(item);candidates.set(key,bucket)}
       const first=normalizeName(item.first_name);if(first){const bucket=firstNameCandidates.get(first)||[];if(!bucket.some(x=>String(x.user_id)===String(item.user_id)))bucket.push(item);firstNameCandidates.set(first,bucket)}
      }
      const profileUnits=new Map(),profileUserIds=new Map();
      const linkCandidates=new Map();
      for(const link of (Array.isArray(allLinks)?allLinks:[])){const key=normalizeName(link.wintour_user),person=profileById.get(String(link.user_id));if(!key||!person)continue;const users=linkCandidates.get(key)||new Map();users.set(String(person.user_id),person);linkCandidates.set(key,users)}
      const ambiguousLinkedIssuers=new Set();
      for(const [key,users] of linkCandidates){if(users.size!==1){ambiguousLinkedIssuers.add(key);continue;}const [userId,person]=[...users.entries()][0];profileUserIds.set(key,userId);if(person.unit_id)profileUnits.set(key,String(person.unit_id))}
      if(ownLink?.wintour_user&&ambiguousLinkedIssuers.has(normalizeName(ownLink.wintour_user)))ownLink=null;
      for(const person of (Array.isArray(allProfiles)?allProfiles:[])){
       const aliases=[person.username,[person.first_name,person.last_name].filter(Boolean).join(' ')].map(normalizeName).filter(Boolean);
       const first=normalizeName(person.first_name);if(first&&firstNameCandidates.get(first)?.length===1)aliases.push(first);
       for(const alias of aliases){const match=counts.filter(p=>normalizeName(p.wintourUser)===alias);if(match.length===1&&candidates.get(alias)?.length===1&&!profileUserIds.has(alias)&&!ambiguousLinkedIssuers.has(alias)){const key=normalizeName(match[0].wintourUser);if(!profileUserIds.has(key)&&!ambiguousLinkedIssuers.has(key)){profileUserIds.set(key,String(person.user_id));if(person.unit_id)profileUnits.set(key,String(person.unit_id))}}}
      }
      // Wintour may append the brand/unit or truncate a final character in an
      // issuer label. Match only a unique long normalized prefix in either
      // direction. Short first names are accepted only when unique in profiles.
      const profileIssuer=new Map();
      for(const person of (Array.isArray(allProfiles)?allProfiles:[])){
       const fullName=normalizeName([person.first_name,person.last_name].filter(Boolean).join(' '));
       const first=normalizeName(person.first_name);
       const exactKeys=[person.username,fullName].map(normalizeName).filter(Boolean);
       if(first&&firstNameCandidates.get(first)?.length===1)exactKeys.push(first);
       let matches=counts.filter(p=>exactKeys.includes(normalizeName(p.wintourUser)));
       if(!matches.length){const prefixes=exactKeys.filter(key=>key.length>=7);matches=counts.filter(p=>prefixes.some(key=>{const issuer=normalizeName(p.wintourUser);return issuer.startsWith(key)||key.startsWith(issuer)||issuer.includes(key)||key.includes(issuer)}));}
       if(matches.length===1)profileIssuer.set(String(person.user_id),matches[0].wintourUser);
      }
      for(const [userId,wintourUser] of profileIssuer){
       const key=normalizeName(wintourUser),sameIssuer=[...profileIssuer.values()].filter(value=>normalizeName(value)===key);
       if(sameIssuer.length===1&&!profileUserIds.has(key)&&!ambiguousLinkedIssuers.has(key)){const person=profileById.get(userId);profileUserIds.set(key,userId);if(person?.unit_id)profileUnits.set(key,String(person.unit_id))}
      }
      const unitIds=[...new Set([...profileById.values()].map(x=>x.unit_id).filter(Boolean).map(String))];
      const units=unitIds.length?await call('units?select=id,name,short_code,company_id&id=in.('+unitIds.map(encodeURIComponent).join(',')+')&limit=5000').catch(()=>[]):[];const companyIds=[...new Set((Array.isArray(units)?units:[]).map(x=>x.company_id).filter(Boolean).map(String))];const companies=companyIds.length?await call('companies?select=id,name&id=in.('+companyIds.map(encodeURIComponent).join(',')+')&limit=5000').catch(()=>[]):[];
      const companyNames=new Map((Array.isArray(companies)?companies:[]).map(x=>{const full=String(x.name||'').trim(),n=normalizeName(full);let short=full;if(n.includes('SOS'))short='SOS';else if(n.includes('UNIVERSO'))short='UNI';else if(n.includes('CONNECT'))short='CONNECT';else if(n.includes('AZUL'))short='AZUL';return [String(x.id),short]}));
      const unitNames=new Map((Array.isArray(units)?units:[]).map(x=>[String(x.id),`${companyNames.get(String(x.company_id||''))||''} ${String(x.short_code||x.name||'').trim()}`.trim()]));
      for(const [key,userId] of profileUserIds){const person=profileById.get(userId);const unit=unitNames.get(String(person?.unit_id))||'';if(unit)profileUnits.set(key,unit)}
      if(!ownLink?.wintour_user){
       const resolved=profileIssuer.get(String(profile.user_id));
       if(resolved){
        const key=normalizeName(resolved),sameIssuer=[...profileIssuer.values()].filter(value=>normalizeName(value)===key);
        if(sameIssuer.length===1){
         try{await call('campaign_user_links?on_conflict=campaign_id,user_id','POST',{campaign_id:campaign.id,user_id:profile.user_id,wintour_user:resolved,link_method:'unique_profile_name_match'},'resolution=merge-duplicates,return=minimal');ownLink={wintour_user:resolved,link_method:'unique_profile_name_match'};}
         catch(_){const retry=await call('campaign_user_links?select=wintour_user,link_method&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&user_id=eq.'+encodeURIComponent(profile.user_id)+'&limit=1').catch(()=>[]);ownLink=Array.isArray(retry)?retry[0]||null:null;}
        }
       }
      }
      const userIds=[...new Set([...profileUserIds.values(),String(profile.user_id)])];
      const requested=String(req.query.wintour_user||'').trim();
      const selected=isAdmin&&counts.some(p=>p.wintourUser===requested)?requested:(isAdmin?(counts[0]?.wintourUser||''):(ownLink?.wintour_user||''));
      const selectedRow=counts.find(p=>normalizeName(p.wintourUser)===normalizeName(selected));
      const ownProfile=profileById.get(String(profile.user_id));
      const ownDisplayName=String([ownProfile?.first_name,ownProfile?.last_name].filter(Boolean).join(' ')||ownProfile?.username||'').trim()||null;
      const limit=Math.min(50,Math.max(1,Number(ranking.limit)||10));
      const podium=Math.min(10,Math.max(1,Number(ranking.podium)||5));
      const visibleFields=fieldsFor(campaignConfig,level,isAdmin);
      const avatarByName=new Map();let ownAvatarUrl=null;
      if(ranking.show_avatars===true&&userIds.length){
       try{
        const equipped=await call('rds_game_equipped?select=user_id,avatar_id&user_id=in.('+userIds.map(encodeURIComponent).join(',')+')&limit=5000');
        const defaultAvatarId='00000000-0000-4000-8000-000000000001';
        const avatarIds=[...new Set([defaultAvatarId,...(Array.isArray(equipped)?equipped:[]).map(x=>x.avatar_id).filter(Boolean)])];
        const catalog=avatarIds.length?await call('rds_game_avatars?select=id,asset_path&id=in.('+avatarIds.map(encodeURIComponent).join(',')+')&enabled=eq.true&limit=5000'):[];
        const catalogById=new Map((Array.isArray(catalog)?catalog:[]).map(x=>[String(x.id),String(x.asset_path||'')]));
        const avatarByUser=new Map(userIds.map(userId=>{const picked=(Array.isArray(equipped)?equipped:[]).find(x=>String(x.user_id)===String(userId))?.avatar_id;return[String(userId),catalogById.get(String(picked||defaultAvatarId))||'assets/avatars/sombra.svg']}));
        const avatarUrlForPath=path=>{if(/^assets\/avatars\/[a-z0-9_-]+\.(svg|png|jpg|jpeg|webp)$/i.test(path))return '/'+path;if(/^avatars\/[a-zA-Z0-9_/-]+\.(png|jpg|jpeg|webp)$/.test(path))return base+'/storage/v1/object/public/rds-game-assets/'+path.split('/').map(encodeURIComponent).join('/');return null};
        for(const [name,userId] of profileUserIds){const url=avatarUrlForPath(avatarByUser.get(userId)||'');if(url)avatarByName.set(name,url)}
        ownAvatarUrl=avatarUrlForPath(avatarByUser.get(String(profile.user_id))||'');
       }catch(_){/* Avatar lookup is optional; names and ranking remain available. */}
      }
      const leaderboard=counts.slice(0,limit).map((p,index)=>({... (visibleFields.includes('rank')?{rank:index+1}:{}),...(visibleFields.includes('person')?{wintourUser:p.wintourUser}:{}),...(visibleFields.includes('count')?{count:p.salesCount}:{}),...(visibleFields.includes('unit')&&profileUnits.has(normalizeName(p.wintourUser))?{unit:profileUnits.get(normalizeName(p.wintourUser))}:{}),...(ranking.show_avatars===true?{avatarUrl:avatarByName.get(normalizeName(p.wintourUser))||null}:{}),}));
      const topTotal=visibleFields.includes('over_plus_total')&&report.componentsAvailable&&rankingField?counts.slice(0,limit).reduce((sum,p)=>sum+(p.financialCents[rankingField]||0),0)/100:null;
      const campaignTotal=visibleFields.includes('over_agency_total')&&report.componentsAvailable&&campaignField?(report.campaignFinancialCents[campaignField]||0)/100:null;
      const safeColumns=['rank','person','unit','count'].filter(x=>visibleFields.includes(x));
      const selectedIndex=selectedRow?counts.findIndex(p=>normalizeName(p.wintourUser)===normalizeName(selected)):-1,selectedRank=selectedIndex>=0?selectedIndex+1:null,selectedCount=selectedRow?.salesCount??(!isAdmin&&ownLink?.wintour_user?0:null);
      const nextTargetCount=selectedIndex===0?null:selectedIndex>=limit?counts[limit-1]?.salesCount:selectedIndex>0?counts[selectedIndex-1]?.salesCount:selectedIndex<0&&selectedCount!==null?counts[Math.min(limit,counts.length)-1]?.salesCount:null;
      const ownStats={...(visibleFields.includes('own_count')?{count:selectedCount}:{}),...(visibleFields.includes('own_rank')?{rank:selectedRank}:{}),...(visibleFields.includes('points_to_next')?{pointsToNext:selectedIndex===0?0:Number.isFinite(nextTargetCount)&&Number.isFinite(selectedCount)?Math.max(0,nextTargetCount-selectedCount+1):null}:{}),insideTopTen:selectedIndex>=0&&selectedIndex<limit};
      return json(res,200,{status:'ok',metricType:'configured_emissions',campaign,selectedMonth:requestedMonth,visibleFields,participants:isAdmin?counts.map(p=>({wintourUser:p.wintourUser,primaryStore:profileUnits.get(normalizeName(p.wintourUser))||''})):[],adminProfiles:isAdmin?(Array.isArray(allProfiles)?allProfiles:[]).map(p=>({userId:String(p.user_id),username:p.username||'',name:[p.first_name,p.last_name].filter(Boolean).join(' ')})):[],selectedWintourUser:isAdmin?selected||null:null,ownWintourUser:ownLink?.wintour_user||null,linkMethod:ownLink?.link_method||null,totalCount:visibleFields.includes('count')?(selectedRow?.salesCount||0):null,ownStats,ownAvatarUrl:isAdmin?(avatarByName.get(normalizeName(selected))||null):(ownAvatarUrl||avatarByName.get(normalizeName(selected))||null),ownDisplayName,selectedFinancialValue:null,leaderboard,podium,componentsAvailable:report.componentsAvailable,rankingTotalValue:topTotal,campaignTotalValue:campaignTotal,config:{metric:{label:String(metric.label||'Resultado'),unit:String(metric.unit||'unidade'),supplierValue:supplier,groupLabel:String(metric.group_label||'Emissor')},ranking:{limit,podium,showAvatars:ranking.show_avatars===true,columns:safeColumns},financials:{participant:{enabled:false,label:String(financials.participant?.label||'Valor individual')},rankingTotal:{enabled:visibleFields.includes('over_plus_total'),label:String(financials.ranking_total?.label||'Total do ranking')},campaignTotal:{enabled:visibleFields.includes('over_agency_total'),label:String(financials.campaign_total?.label||'Total da campanha')}},rules:Array.isArray(campaignConfig.rules)?campaignConfig.rules:[],rulesTitle:String(campaignConfig.rules_title||campaign.name||'Regras da campanha'),rulesNote:String(campaignConfig.rules_note||'Regras definidas no JSON desta campanha.')}});
     }finally{if(sql)try{await sql.end({timeout:2})}catch{}}
    }
    if(isAdmin){
     let all=[],start=0;const size=1000;
     while(true){
      const page=await call('campaign_results?select=wintour_user,primary_store&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&order=wintour_user.asc&offset='+start+'&limit='+size);
      const batch=Array.isArray(page)?page:[];all.push(...batch);if(batch.length<size)break;start+=size;if(start>20000)break;
     }
     const byUser=new Map();for(const row of all){const user=String(row.wintour_user||'').trim();if(user&&!byUser.has(user))byUser.set(user,{wintourUser:user,primaryStore:row.primary_store||''});}
     participants=[...byUser.values()].sort((a,b)=>a.wintourUser.localeCompare(b.wintourUser,'pt-BR'));
     if(!participants.length)return json(res,200,{status:'no_results',campaign,participants:[]});
     const requested=String(req.query.wintour_user||'').trim();
     const selected=participants.some(p=>p.wintourUser===requested)?requested:participants[0].wintourUser;
     const rows=await call('campaign_results?select=month,wintour_user,sales_count,prem_total,prem_avg,rate,sales_pts,rep_pts,meta_pts,crm_pts,plan_pts,plan_score,plan_source,total,gru_sales,companies,crm_companies,primary_store&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&wintour_user=eq.'+encodeURIComponent(selected)+'&order=month.asc');
     const ownLinks=await call('campaign_user_links?select=wintour_user,link_method&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&user_id=eq.'+encodeURIComponent(profile.user_id)+'&limit=1');
     ownLink=Array.isArray(ownLinks)?ownLinks[0]||null:null;
     return json(res,200,{status:Array.isArray(rows)&&rows.length?'ok':'no_results',campaign,participants,selectedWintourUser:selected,ownWintourUser:ownLink?.wintour_user||null,rows:Array.isArray(rows)?rows:[]});
    }
    const links=await call('campaign_user_links?select=wintour_user,link_method&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&user_id=eq.'+encodeURIComponent(profile.user_id)+'&limit=1');
    ownLink=Array.isArray(links)?links[0]||null:null;
    if(!ownLink?.wintour_user)return json(res,200,{status:'unlinked',campaign});
    const rows=await call('campaign_results?select=month,wintour_user,sales_count,prem_total,prem_avg,rate,sales_pts,rep_pts,meta_pts,crm_pts,plan_pts,plan_score,plan_source,total,gru_sales,companies,crm_companies,primary_store&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&wintour_user=eq.'+encodeURIComponent(ownLink.wintour_user)+'&order=month.asc');
    const visibleFields=fieldsFor(campaignConfig,level,false);return json(res,200,{status:Array.isArray(rows)&&rows.length?'ok':'no_results',campaign,ownWintourUser:ownLink.wintour_user,linkMethod:ownLink.link_method,visibleFields,rows:Array.isArray(rows)?rows.map(row=>redactCampaignRow(row,visibleFields)):[]});
   }
   if(isAdmin)await ensureNativeCampaign().catch(err=>console.warn('CNTACORDO nativa · não foi possível preparar registro:',err));
   const rows=await call('campaigns?select=code,name,cycle,start_month,end_month,active,updated_at&order=start_month.desc.nullslast');
   let configs=[],jsonConfigStatus='ok';
   try{configs=await call('campaign_json_configs?select=code,config,visible,updated_at&order=updated_at.desc')}catch(_){jsonConfigStatus='unavailable'}
   const cfg=new Map((Array.isArray(configs)?configs:[]).map(x=>[x.code,x]));
   const campaigns=(Array.isArray(rows)?rows:[]).filter(c=>{
    const item=cfg.get(c.code)||(c.code==='CNTACORDO'?{config:nativeCntAcordo,visible:true}:null),allowed=permitted(item?.config,level);
    if(arenaRequest)return c.active===true&&item?.visible===true&&arenaEnabled(item.config)&&allowed;
    return isAdmin||((c.code==='SOS_PREMIA_2025_2026'||(c.active===true&&(jsonConfigStatus==='ok'||c.code==='CNTACORDO')))&&item?.visible!==false&&allowed);
   }).map(c=>({...c,arena:arenaEnabled(cfg.get(c.code)?.config||(c.code==='CNTACORDO'?nativeCntAcordo:null))}));
   return json(res,200,{status:'ok',campaigns,jsonConfigStatus:isAdmin?jsonConfigStatus:'not_admin',jsonConfigs:isAdmin?(Array.isArray(configs)?configs:[]).map(c=>({code:c.code,name:c.config?.name||c.code,cycle:c.config?.cycle||'',visible:c.visible===true,config:c.config||{},updatedAt:c.updated_at||null})):[]});
  }
  const body=req.body||{};
  if(body.action==='link_user'){
   if(!validCode(body.code)||typeof body.wintourUser!=='string'||!body.wintourUser.trim()||typeof body.userId!=='string'||!body.userId.trim())return json(res,400,{status:'invalid_request',message:'Selecione o emissor e o usuário do portal.'});
   const found=await call('campaigns?select=id,code&code=eq.'+encodeURIComponent(body.code)+'&limit=1');const campaign=Array.isArray(found)?found[0]:null;if(!campaign)return json(res,404,{status:'not_found',message:'Campanha não encontrada.'});
   const user=await call('profiles?select=user_id&user_id=eq.'+encodeURIComponent(body.userId)+'&limit=1');if(!Array.isArray(user)||!user.length)return json(res,404,{status:'user_not_found',message:'Usuário do portal não encontrado.'});
   const existing=await call('campaign_user_links?select=campaign_id,user_id&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&user_id=eq.'+encodeURIComponent(body.userId)+'&limit=1');
   if(Array.isArray(existing)&&existing.length)await call('campaign_user_links?campaign_id=eq.'+encodeURIComponent(campaign.id)+'&user_id=eq.'+encodeURIComponent(body.userId),'PATCH',{wintour_user:body.wintourUser.trim(),link_method:'admin_campaign_link'},'return=minimal');
   else await call('campaign_user_links','POST',{campaign_id:campaign.id,user_id:body.userId,wintour_user:body.wintourUser.trim(),link_method:'admin_campaign_link'},'return=minimal');
   return json(res,200,{status:'linked',code:body.code,wintourUser:body.wintourUser.trim()});
  }
  if(body.action==='import_package'){
   const c=body.config;
   if(!c||typeof c!=='object'||Array.isArray(c)||c.schema!=='rotina-sucesso.campaign.v1'||!validCode(c.code)||typeof c.name!=='string'||!c.name.trim()||c.name.length>160||typeof c.cycle!=='string'||!validMonth(c.cycle)||!c.metric||typeof c.metric!=='object'||Buffer.byteLength(JSON.stringify(c))>262144)return json(res,400,{status:'invalid_config',message:'campaign.json do pacote ZIP é inválido ou está fora do padrão.'});
   if(c.permissions!==undefined&&(!Array.isArray(c.permissions?.view)||c.permissions.view.some(x=>!levels.has(x))))return json(res,400,{status:'invalid_config',message:'Níveis de acesso à campanha inválidos.'});
   if(c.permissions?.fields!==undefined&&(!c.permissions.fields||typeof c.permissions.fields!=='object'||Object.values(c.permissions.fields).some(v=>!Array.isArray(v)||v.some(x=>!permissionFields.has(x)))))return json(res,400,{status:'invalid_config',message:'Os campos permitidos por perfil são inválidos.'});
   c.permissions={...(c.permissions||{}),view:Array.isArray(c.permissions?.view)?[...new Set(['performance',...c.permissions.view])]:['performance','capitao','tenente','aspirante','captador'],fields:Object.fromEntries(['capitao','tenente','aspirante','captador'].map(role=>[role,Array.isArray(c.permissions?.fields?.[role])?c.permissions.fields[role].filter(x=>permissionFields.has(x)):[...defaultVisibleFields]]))};
   if(c.arena!==undefined&&typeof c.arena?.enabled!=='boolean')return json(res,400,{status:'invalid_config',message:'Configuração da Arena inválida.'});
   if(c.metric.type==='count'&&c.metric.source==='emissions'){
    const f=c.financials||{};const codes=['over_emissor','over_ag','tarifa','taxa_du','taxa_cartao_du','comissao_ag','comissao_mp'];
    const participantEnabled=f.participant?.enabled!==false;
    const financialComponents=[participantEnabled?f.participant?.component:null,f.ranking_total?.component,f.campaign_total?.component].filter(Boolean);
    if(c.metric.supplier_field!=='supplier'||typeof c.metric.supplier_value!=='string'||!c.metric.supplier_value.trim()||!['issuer','promoter'].includes(c.metric.group_by)||!Array.isArray(c.metric.exclude_statuses)||!c.metric.exclude_statuses.length||(participantEnabled&&!codes.includes(f.participant?.component))||!financialComponents.every(x=>codes.includes(x))||!codes.includes(f.ranking_total?.component)||!codes.includes(f.campaign_total?.component)||!Number.isInteger(c.ranking?.limit)||!Number.isInteger(c.ranking?.podium)||!Array.isArray(c.ranking?.columns)||c.ranking.columns.some(x=>!['rank','person','unit','count'].includes(x)))return json(res,400,{status:'invalid_config',message:'A campanha de emissões precisa definir fornecedor, atribuição, status excluídos, valores financeiros, colunas e limites do ranking no JSON.'});
   }
   const bounds=monthBounds(c.cycle),start=c.start_month||c.startMonth||bounds.start,end=c.end_month||c.endMonth||bounds.end;
   if(!/^20\d\d-\d\d-\d\d$/.test(start)||!/^20\d\d-\d\d-\d\d$/.test(end)||start>end)return json(res,400,{status:'invalid_config',message:'Período da campanha inválido.'});
   const visible=c.active!==false;
   await call('campaign_json_configs?on_conflict=code','POST',{code:c.code,config:c,visible,updated_by:profile.user_id,updated_at:new Date().toISOString()},'resolution=merge-duplicates,return=minimal');
   await call('campaigns?on_conflict=code','POST',{code:c.code,name:c.name.trim(),cycle:c.cycle,start_month:start,end_month:end,active:visible},'resolution=merge-duplicates,return=minimal');
   return json(res,200,{status:'saved',code:c.code});
  }
  if(body.action==='permissions'){
   if(!validCode(body.code)||!body.permissions||typeof body.permissions!=='object'||Array.isArray(body.permissions))return json(res,400,{status:'invalid_request',message:'Configuração de permissões inválida.'});
   const permissions=body.permissions;
   if(!Array.isArray(permissions.view)||permissions.view.some(x=>!levels.has(x))||!permissions.fields||typeof permissions.fields!=='object')return json(res,400,{status:'invalid_request',message:'Selecione os perfis e campos permitidos.'});
   for(const role of levels){const values=permissions.fields[role]||[];if(!Array.isArray(values)||values.some(x=>!permissionFields.has(x)))return json(res,400,{status:'invalid_request',message:'Há um campo inválido na configuração.'});}
   const filter='code=eq.'+encodeURIComponent(body.code),found=await call('campaign_json_configs?select=config,visible&'+filter+'&limit=1');
   let current=Array.isArray(found)?found[0]:null;
   if(!current){const campaigns=await call('campaigns?select=code,name,cycle,active&'+filter+'&limit=1');const campaign=Array.isArray(campaigns)?campaigns[0]:null;if(!campaign)return json(res,404,{status:'not_found',message:'Campanha não encontrada.'});current={config:{schema:'rotina-sucesso.campaign.permissions.v1',code:campaign.code,name:campaign.name,cycle:campaign.cycle},visible:campaign.active===true};}
   const nextConfig={...(current.config||{}),permissions:{view:[...new Set(['performance',...permissions.view])],fields:Object.fromEntries([...levels].map(role=>[role,[...new Set(permissions.fields[role]||[])]]))}};
   const saved=await call('campaign_json_configs?on_conflict=code','POST',{code:body.code,config:nextConfig,visible:current.visible===true,updated_by:profile.user_id,updated_at:new Date().toISOString()},'resolution=merge-duplicates,return=representation');
   if(!Array.isArray(saved)||!saved.length)return json(res,409,{status:'permissions_not_saved',message:'A configuração não foi salva.'});
   return json(res,200,{status:'saved',code:body.code,config:nextConfig});
  }
  if(body.action==='visibility'){
   if(!validCode(body.code)||typeof body.visible!=='boolean')return json(res,400,{status:'invalid_request'});
   const filter='code=eq.'+encodeURIComponent(body.code);
   const configRows=await call('campaign_json_configs?select=visible&'+filter+'&limit=1');
   if(!Array.isArray(configRows)||!configRows.length)return json(res,404,{status:'not_found',message:'A configuração JSON desta campanha não foi encontrada.'});
   const previous=configRows[0].visible===true;
   const savedConfig=await call('campaign_json_configs?'+filter,'PATCH',{visible:body.visible,updated_by:profile.user_id,updated_at:new Date().toISOString()},'return=representation');
   if(!Array.isArray(savedConfig)||!savedConfig.length)return json(res,409,{status:'visibility_not_saved',message:'Não foi possível salvar a visibilidade da campanha.'});
   let rows;try{rows=await call('campaigns?'+filter,'PATCH',{active:body.visible},'return=representation')}catch(error){await call('campaign_json_configs?'+filter,'PATCH',{visible:previous,updated_by:profile.user_id,updated_at:new Date().toISOString()},'return=minimal').catch(()=>{});throw error}
   if(!Array.isArray(rows)||!rows.length){await call('campaign_json_configs?'+filter,'PATCH',{visible:previous,updated_by:profile.user_id,updated_at:new Date().toISOString()},'return=minimal').catch(()=>{});return json(res,404,{status:'not_found',message:'Campanha não encontrada; a visibilidade foi revertida.'});}
   return json(res,200,{status:'saved',code:body.code,visible:body.visible});
  }
  if(body.action==='delete'){
   if(await managerRole(process.env,token)!=='Administrador')return json(res,403,{status:'forbidden',message:'A exclusão é reservada ao Administrador.'});
   if(!validCode(body.code)||body.confirm!==true)return json(res,400,{status:'invalid_request',message:'Confirme a exclusão da campanha.'});
   const filter='code=eq.'+encodeURIComponent(body.code);
   const found=await call('campaigns?select=id,code&'+filter+'&limit=1');
   const campaign=Array.isArray(found)?found[0]:null;
   if(!campaign)return json(res,404,{status:'not_found',message:'Campanha não encontrada.'});
   const id='campaign_id=eq.'+encodeURIComponent(campaign.id);
   for(const table of ['campaign_result_validations','campaign_user_links','campaign_results'])await call(table+'?'+id,'DELETE',undefined,'return=minimal');
   await call('campaign_json_configs?'+filter,'DELETE',undefined,'return=minimal');
   const deleted=await call('campaigns?'+filter,'DELETE',undefined,'return=representation');
   if(!Array.isArray(deleted)||!deleted.length)return json(res,409,{status:'delete_incomplete',message:'A campanha não foi removida. Atualize a lista e tente novamente.'});
   return json(res,200,{status:'deleted',code:body.code});
  }
  return json(res,400,{status:'invalid_action'});
 }catch(e){
  console.error('Campanhas · gestão:',e?.message||e);
  return json(res,503,{status:'campaign_management_unavailable',message:'Não foi possível concluir a operação. Confira se a migração de campanhas JSON foi executada no Supabase Rotina de Sucesso.'});
 }
};

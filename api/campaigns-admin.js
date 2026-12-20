'use strict';
const {verifySession}=require('./commercial-status');
const {serverKey}=require('../lib/rotina-server.cjs');

const json=(res,status,payload)=>res.status(status).json(payload);
const validCode=value=>typeof value==='string'&&/^[-a-z0-9_]{3,80}$/i.test(value);
const validMonth=value=>typeof value==='string'&&/^20\d\d-(0[1-9]|1[0-2])$/.test(value);
const monthBounds=month=>({start:month+'-01',end:month+'-'+String(new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate()).padStart(2,'0')});

module.exports=async function campaignsAdmin(req,res){
 res.setHeader('Cache-Control','private, no-store');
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
  if(req.method==='GET'){
   // Result reads go through the server key. The campaign screen is authenticated,
   // while the campaigns/results tables intentionally do not need public SELECT grants.
   if(req.query?.view==='results'){
    const code=String(req.query.code||'');
    if(!validCode(code))return json(res,400,{status:'invalid_request'});
    const matches=await call('campaigns?select=id,code,name,cycle,start_month,end_month,updated_at&code=eq.'+encodeURIComponent(code)+'&limit=1');
    const campaign=Array.isArray(matches)?matches[0]:null;
    if(!campaign)return json(res,404,{status:'campaign_not_found'});
    const isAdmin=profile.role==='performance';
    let ownLink=null,participants=[];
    // JSON campaigns with an emissions count are calculated from the read-only
    // Commercial source. This avoids requiring manual campaign_results inserts.
    let configRows=[];try{configRows=await call('campaign_json_configs?select=config&code=eq.'+encodeURIComponent(code)+'&limit=1')}catch{}
    const campaignConfig=Array.isArray(configRows)?configRows[0]?.config:null;
    if(campaignConfig?.metric?.type==='count'&&campaignConfig?.metric?.source==='emissions'){
     const metric=campaignConfig.metric;
     const supplier=String(metric.supplier_code||campaignConfig.code||'').trim().toUpperCase();
     const groupBy=metric.group_by==='promoter'?'promoter':'issuer';
     const from=String(campaign.start_month||'').slice(0,10),to=String(campaign.end_month||'').slice(0,10);
     if(!supplier||!/^20\d\d-\d\d-\d\d$/.test(from)||!/^20\d\d-\d\d-\d\d$/.test(to)||from>to)return json(res,503,{status:'campaign_config_invalid'});
     const dsn=process.env.COMERCIAL_DATABASE_URL;
     if(!dsn)return json(res,503,{status:'campaign_source_unavailable'});
     let sql;
     try{
      const u=new URL(dsn);
      if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com')||u.pathname!=='/postgres'||!u.password||u.search||u.hash)throw Error('commercial config');
      const postgres=require('postgres');
      const {scanTickets}=require('../lib/commercial-pages.cjs');
      const {isCancelled}=require('../lib/sale-eligibility.cjs');
      sql=postgres(dsn,{ssl:{rejectUnauthorized:true,servername:u.hostname,...(process.env.SUPABASE_CA_PEM?{ca:process.env.SUPABASE_CA_PEM}:{})},max:1,prepare:false,connect_timeout:10,idle_timeout:5});
      const counts=await sql.begin('isolation level repeatable read read only',async tx=>{
       await tx`set local statement_timeout='30s'`;
       const [role]=await tx`select current_user as name,current_setting('transaction_read_only') as readonly`;
       if(role.name!=='portal_comercial'||role.readonly!=='on')throw Error('commercial role');
       const grouped=new Map();
       await scanTickets(tx,{from,to},async batch=>{
        for(const ticket of batch){
         if(String(ticket.supplier||'').trim().toUpperCase()!==supplier||isCancelled(ticket.status_code))continue;
         const name=String(ticket[groupBy]||'').trim();if(!name)continue;
         const key=name.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase();
         const entry=grouped.get(key)||{wintourUser:name,salesCount:0};entry.salesCount++;grouped.set(key,entry);
        }
       });
       return [...grouped.values()].sort((a,b)=>b.salesCount-a.salesCount||a.wintourUser.localeCompare(b.wintourUser,'pt-BR'));
      });
      const links=await call('campaign_user_links?select=wintour_user,link_method&campaign_id=eq.'+encodeURIComponent(campaign.id)+'&user_id=eq.'+encodeURIComponent(profile.user_id)+'&limit=1');
      ownLink=Array.isArray(links)?links[0]||null:null;
      const requested=String(req.query.wintour_user||'').trim();
      const selected=isAdmin&&counts.some(p=>p.wintourUser===requested)?requested:(isAdmin?(counts[0]?.wintourUser||''):(ownLink?.wintour_user||''));
      const selectedRow=counts.find(p=>p.wintourUser.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase()===selected.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase());
      const limit=Math.min(50,Math.max(1,Number(campaignConfig.ranking?.limit)||10));
      return json(res,200,{status:'ok',metricType:'count_emissions',campaign,participants:counts.map(p=>({wintourUser:p.wintourUser,primaryStore:''})),selectedWintourUser:selected||null,ownWintourUser:ownLink?.wintour_user||null,linkMethod:ownLink?.link_method||null,totalCount:selectedRow?.salesCount||0,leaderboard:counts.slice(0,limit).map((p,index)=>({rank:index+1,wintourUser:p.wintourUser,count:p.salesCount}))});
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
    return json(res,200,{status:Array.isArray(rows)&&rows.length?'ok':'no_results',campaign,ownWintourUser:ownLink.wintour_user,linkMethod:ownLink.link_method,rows:Array.isArray(rows)?rows:[]});
   }
   const rows=await call('campaigns?select=code,name,cycle,start_month,end_month,active,updated_at&order=start_month.desc.nullslast');
   let configs=[],jsonConfigStatus=isAdmin?'ok':'not_admin';
   if(isAdmin){try{configs=await call('campaign_json_configs?select=code,config,visible,updated_at&order=updated_at.desc')}catch(_){jsonConfigStatus='unavailable'}}
   const campaigns=(Array.isArray(rows)?rows:[]).filter(c=>isAdmin||c.active===true||c.code==='SOS_PREMIA_2025_2026');
   return json(res,200,{status:'ok',campaigns,jsonConfigStatus,jsonConfigs:(Array.isArray(configs)?configs:[]).map(c=>({code:c.code,name:c.config?.name||c.code,cycle:c.config?.cycle||'',visible:c.visible===true,updatedAt:c.updated_at||null}))});
  }
  const body=req.body||{};
  if(body.action==='save'){
   const c=body.config;
   if(!c||typeof c!=='object'||Array.isArray(c)||c.schema!=='rotina-sucesso.campaign.v1'||!validCode(c.code)||typeof c.name!=='string'||!c.name.trim()||c.name.length>160||typeof c.cycle!=='string'||!validMonth(c.cycle)||!c.metric||typeof c.metric!=='object'||Buffer.byteLength(JSON.stringify(c))>262144)return json(res,400,{status:'invalid_config',message:'Arquivo de campanha inválido ou fora do padrão.'});
   const bounds=monthBounds(c.cycle),start=c.start_month||c.startMonth||bounds.start,end=c.end_month||c.endMonth||bounds.end;
   if(!/^20\d\d-\d\d-\d\d$/.test(start)||!/^20\d\d-\d\d-\d\d$/.test(end)||start>end)return json(res,400,{status:'invalid_config',message:'Período da campanha inválido.'});
   const visible=c.active!==false;
   await call('campaign_json_configs?on_conflict=code','POST',{code:c.code,config:c,visible,updated_by:profile.user_id,updated_at:new Date().toISOString()},'resolution=merge-duplicates,return=minimal');
   await call('campaigns?on_conflict=code','POST',{code:c.code,name:c.name.trim(),cycle:c.cycle,start_month:start,end_month:end,active:visible},'resolution=merge-duplicates,return=minimal');
   return json(res,200,{status:'saved',code:c.code});
  }
  if(body.action==='visibility'){
   if(!validCode(body.code)||typeof body.visible!=='boolean')return json(res,400,{status:'invalid_request'});
   const filter='code=eq.'+encodeURIComponent(body.code);
   const rows=await call('campaigns?'+filter,'PATCH',{active:body.visible},'return=representation');
   if(!Array.isArray(rows)||!rows.length)return json(res,404,{status:'not_found',message:'Campanha não encontrada.'});
   await call('campaign_json_configs?'+filter,'PATCH',{visible:body.visible,updated_by:profile.user_id,updated_at:new Date().toISOString()},'return=minimal');
   return json(res,200,{status:'saved',code:body.code,visible:body.visible});
  }
  return json(res,400,{status:'invalid_action'});
 }catch(e){
  console.error('Campanhas · gestão:',e?.message||e);
  return json(res,503,{status:'campaign_management_unavailable',message:'Não foi possível concluir a operação. Confira se a migração de campanhas JSON foi executada no Supabase Rotina de Sucesso.'});
 }
};

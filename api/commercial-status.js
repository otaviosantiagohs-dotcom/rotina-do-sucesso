// Diagnostic only. Never return sales, identifiers, credentials or database errors.
const postgres = (...args)=>require('postgres')(...args);
const tables = {tickets:'id',branches:'id',companies:'id',profiles:'id',seller_targets:'id',targets:'id',branch_members:'id',apuracao_cartucho_agentes:'id',wintour_services:'id'};
async function verifySession(token, env=process.env, request=fetch) {
  const base = new URL(env.ROTINA_SUPABASE_URL);
  if(base.protocol!=='https:' || !/^[a-z0-9-]+\.supabase\.co$/.test(base.hostname) || base.username || base.password || base.port || base.pathname!=='/' || base.search || base.hash) throw Error('config');
  const headers={apikey:env.ROTINA_SUPABASE_PUBLISHABLE_KEY,Authorization:'Bearer '+token};
  const get=async path=>{const r=await request(base.origin+path,{headers,signal:AbortSignal.timeout(8000),redirect:'error'});if(!r.ok)return null;return r.json()};
  const user=await get('/auth/v1/user'); if(!user?.id || !/^[0-9a-f-]{36}$/i.test(user.id))return null;
  const rows=await get('/rest/v1/profiles?select=user_id,role,active&user_id=eq.'+encodeURIComponent(user.id));
  const p=Array.isArray(rows)&&rows.length===1?rows[0]:null;
  return p?.active===true&&p.user_id===user.id?p:null;
}
async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  if(req.method!=='GET')return res.status(405).json({status:'method_not_allowed'});
  const token=/^Bearer ([A-Za-z0-9_.-]+)$/.exec(req.headers.authorization||'')?.[1];
  if(!token)return res.status(401).json({status:'unauthorized'});
  let sql;
  try {
    const p=await verifySession(token);if(!p)return res.status(401).json({status:'unauthorized'});
    if(!['performance','gerente','colaborador'].includes(p.role))return res.status(403).json({status:'forbidden'});
    // Only existing performance role may run the infrastructure diagnostic. No records returned.
    if(p.role!=='performance')return res.status(200).json({status:'awaiting_mapping'});
    const dsn=process.env.COMERCIAL_DATABASE_URL;if(!dsn)return res.status(503).json({status:'not_configured'});
    const u=new URL(dsn);if(u.protocol!=='postgresql:'||!u.username.startsWith('portal_comercial.')||!u.hostname.endsWith('.pooler.supabase.com'))throw Error('config');
    sql=postgres(dsn,{ssl:{rejectUnauthorized:true,servername:u.hostname,...(process.env.SUPABASE_CA_PEM?{ca:process.env.SUPABASE_CA_PEM}:{})},max:1,connect_timeout:8,idle_timeout:5,prepare:false});
    const result=await sql.begin('read only',async tx=>{
      await tx`set local statement_timeout = '5s'`;
      const [role]=await tx`select current_user as name, current_setting('transaction_read_only') as readonly`;
      if(role.name!=='portal_comercial'||role.readonly!=='on')throw Error('role');
      const checks={};
      for(const [table,col] of Object.entries(tables)){
        try { // savepoint prevents one denied query invalidating the entire transaction
          checks[table]=await tx.savepoint(async sp=>{const [r]=await sp`select exists(select ${sp(col)} from ${sp('public')}.${sp(table)} limit 1) as visible`;return r.visible?'visible':'empty_or_rls'});
        }catch{checks[table]='denied';}
      }
      for (const view of ['componentes_venda_v13','classificacao_venda_v13','contatos_venda_v13']) {
        try { checks[view]=await tx.savepoint(async sp=>{const [r]=await sp`select exists(select ticket_id from ${sp('portal_integracao')}.${sp(view)} limit 1) as visible`;return r.visible?'visible':'empty';}); } catch { checks[view]='denied_or_missing'; }
      }
      return checks;
    });
    return res.status(200).json({status:'connected_mapping_pending',checks:result});
  }catch{return res.status(503).json({status:'connection_or_permission_error'});}
  finally{if(sql)try{await sql.end({timeout:2})}catch{}}
}
module.exports=handler;
module.exports.verifySession=verifySession;

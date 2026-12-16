'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const base='https://vhlqutmtrsjjhjnfcgke.supabase.co',key='sb_publishable_qOjlqv9mOGAylLvGAmR6Ew_pyYZVHZA',month='2026-11-01';
const approved=['otaviosantiago','andersonperformer','giselleperformer','performance','resgate.performance'];
async function main(){
 const username=(process.env.RDS_USER||'otaviosantiago').trim().toLowerCase(),password=process.env.RDS_PASSWORD;
 if(!approved.includes(username)||!password)throw Error('Informe um login gestor autorizado e sua senha do Portal.');
 const directory=path.join(os.homedir(),'Desktop'),input=path.join(directory,'conferencia_4_4.json'),output=path.join(directory,'conferencia_4_4_completa.json');
 const out=JSON.parse(fs.readFileSync(input,'utf8'));if(out.competencia!=='2026-11'||!Array.isArray(out.comercial?.vendas)||out.comercial.vendas.length!==2049)throw Error('Arquivo comercial anterior não encontrado ou incompatível.');
 const request=async(route,token,body)=>fetch(base+route,{method:body===undefined?'GET':'POST',headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000),redirect:'error'});
 const login=p=>request('/auth/v1/token?grant_type=password',null,{email:username+'@rotina.internal',password:p});
 let auth=await login(/^\d{4}$/.test(password)?'Rds!Pin#'+password:password);
 if(!auth.ok&&/^\d{4}$/.test(password)&&[400,401].includes(auth.status))auth=await login(password);
 if(!auth.ok){const e=await auth.json().catch(()=>({}));const code=String(e.error_code||e.code||'').match(/^[a-zA-Z0-9_]{1,60}$/)?.[0]||'sem_codigo';throw Error('Login Rotina: HTTP '+auth.status+' / '+code);}
 const session=await auth.json(),token=session.access_token;if(!token)throw Error('Sessão inválida');
 const r={},pending={};
 async function rpc(name,args={}){const resp=await request('/rest/v1/rpc/'+name,token,args);if(!resp.ok){pending[name]=resp.status;return null}return resp.json()}
 r.perfil=await rpc('v13_cartucho_v2_perfil');if(!['Administrador','Performer'].includes(r.perfil))throw Error('Perfil gestor não autorizado: '+(pending.v13_cartucho_v2_perfil||'sem permissão'));
 const safeCart=x=>x?{competencia:x.competencia,revisao:x.revisao,agentes:x.agentes,lojas:x.lojas}:null;
 r.confirmacao=await rpc('v13_cartucho_v2_confirmacao',{p_competencia:month});r.cartucho_atual=safeCart(await rpc('v13_cartucho_v2_ler',{p_competencia:month,p_revisao:null}));r.cartucho_confirmado=r.confirmacao?.revisao?safeCart(await rpc('v13_cartucho_v2_ler',{p_competencia:month,p_revisao:r.confirmacao.revisao})):null;
 if(!r.cartucho_confirmado)pending.cartucho_confirmado='AUSENTE_OU_INACESSIVEL';
 for(const [t,fields,order] of [['companies','id,name,active','id'],['units','id,company_id,name,short_code,active','id'],['profiles','user_id,username,role,career_rank,company_id,unit_id,active','user_id'],['campaign_user_links','campaign_id,user_id,wintour_user,link_method','campaign_id,user_id']]){
 r[t]=[];for(let offset=0;offset<100000;offset+=500){const resp=await request('/rest/v1/'+t+'?'+new URLSearchParams({select:fields,order,limit:'500',offset:String(offset)}),token);if(!resp.ok){pending[t]=resp.status;break}const rows=await resp.json();if(!Array.isArray(rows)){pending[t]='INVALID_RESPONSE';break}r[t].push(...rows);if(rows.length<500)break;if(offset===99500)pending[t]='LIMITE_COLETA';}}
 delete out.pendencias.rotina;out.rotina=r;Object.assign(out.pendencias,pending);fs.writeFileSync(output,JSON.stringify(out,null,2),{mode:0o600});console.log('Arquivo gerado: '+output);console.log('Perfil: '+r.perfil+'; revisão confirmada: '+(r.cartucho_confirmado?.revisao??'ausente'));console.log('Pendências: '+JSON.stringify(pending));
}
main().catch(e=>{console.error(e.message.startsWith('Login Rotina:')||e.message.startsWith('Perfil gestor')||e.message.startsWith('Informe um')||e.message.startsWith('Arquivo comercial')?e.message:'Falha de leitura, rede ou arquivo. Nenhum banco alterado.');process.exitCode=1});

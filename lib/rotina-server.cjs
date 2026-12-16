'use strict';
function serverKey(env){
 const key=env.ROTINA_SUPABASE_SECRET_KEY||env.SUPABASE_SECRET_KEY||env.SUPABASE_SERVICE_ROLE_KEY||'';
 if(!key)throw Object.assign(Error('Credencial administrativa ausente no ambiente Vercel. Configure ROTINA_SUPABASE_SECRET_KEY ou SUPABASE_SECRET_KEY, somente no servidor.'),{code:'ROTINA_SECRET_MISSING'});
 let claims;try{claims=JSON.parse(Buffer.from(key.split('.')[1],'base64url'));}catch{}
 if(!key.startsWith('sb_secret_')&&claims?.role!=='service_role')throw Object.assign(Error('A credencial administrativa deve ser secret ou service_role do Banco Rotina.'),{code:'ROTINA_SECRET_INVALID'});
 const url=new URL(env.ROTINA_SUPABASE_URL);if(url.protocol!=='https:'||! /^[a-z0-9-]+\.supabase\.co$/.test(url.hostname)||url.pathname!=='/'||url.search||url.hash||url.username||url.password||url.port)throw Error('Rotina URL inválida');
 if(claims?.ref&&claims.ref!==url.hostname.split('.')[0])throw Object.assign(Error('A chave service_role pertence a outro projeto.'),{code:'ROTINA_PROJECT_MISMATCH'});
 if(!env.ROTINA_SUPABASE_SECRET_KEY&&env.SUPABASE_URL&&new URL(env.SUPABASE_URL).origin!==url.origin)throw Object.assign(Error('SUPABASE_URL aponta para outro projeto. Use ROTINA_SUPABASE_SECRET_KEY do Banco Rotina.'),{code:'ROTINA_PROJECT_MISMATCH'});
 return key;
}
module.exports={serverKey};

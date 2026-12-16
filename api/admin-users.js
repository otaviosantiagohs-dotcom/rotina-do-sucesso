// Bloqueado até revisão da API administrativa original e políticas.
module.exports=(req,res)=>{res.setHeader('Cache-Control','no-store');return res.status(503).json({message:'Gestão administrativa aguardando homologação.'});};

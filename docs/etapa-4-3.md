# Etapa 4.3 — continuação
A interface e o motor V13 não foram alterados. Nenhuma função de cálculo do Comercial foi adotada. A projeção SQL fornece exclusivamente os quatro componentes brutos identificados no inventário; não calcula lucro ou premiação. A view é executada com privilégios do proprietário (necessário para não conceder raw_payload); acesso explícito apenas ao usuário técnico, não ao navegador. Revisar proprietário e privilégios efetivos antes da homologação.

1. Comercial: executar etapa_4_3_componentes.sql uma vez, como proprietário de tickets. Se houver erro, não continuar nem substituir objetos existentes.
2. Comercial: executar etapa_4_3_mapa_comercial.sql e exportar CSV completo.
3. Rotina: executar etapa_4_3_mapa_rotina.sql e exportar CSV completo.
4. Validar correspondências explícitas de empresas, unidades e agentes; não igualar UUIDs nem presumir nomes iguais. Ainda faltam fonte de Over Plus, identificação de modalidade e ajustes persistentes, status, metas oficiais e validação de formatos monetários contra os fechamentos aprovados. Não preencher ausências com zeros. A tela financeira continua bloqueada. O diagnóstico autenticado foi ampliado para verificar a existência de registros na projeção; não retorna valores.

Não publicar este pacote como produção. Nenhum SQL foi executado nos bancos, e a conexão externa ainda não foi testada.

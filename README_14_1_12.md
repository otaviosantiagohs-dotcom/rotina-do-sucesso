# Portal Unificado do Agente — versão 14.1.12

## Correções do modo campanha

- Corrigido o canal entre o painel e a tela de campanhas. A tela usa um iframe `data:` com origem isolada; o envio agora usa o destino compatível e cada lado valida a janela remetente.
- A campanha histórica **SOS Premia · Resultado 2025/2026** continua disponível mesmo encerrada, desde que seu registro existente permaneça na tabela `campaigns`.
- A falha na tabela de configurações JSON não impede a listagem de campanhas existentes. A gestão informa quando a migração JSON ainda não está disponível.
- A leitura do arquivo JSON tenta `FileReader` primeiro, com alternativa via `file.text()`. O nome do arquivo selecionado continua visível e a inclusão só libera após validar o conteúdo.
- A gestão autenticada mantém inclusão JSON e controle de visibilidade.
- Mantidas as correções anteriores do modo reunião, da projeção em reais e da próxima faixa individual.

## Publicação

1. Envie ao GitHub o conteúdo de `Portal_14_1_12_GitHub.zip` e publique em **Preview** no Vercel.
2. O ZIP não contém SQL, APK, `dist`, `.env` ou `node_modules`.
3. **SQL opcional para a gestão JSON:** se `public.campaign_json_configs` já existe no Supabase **Rotina de Sucesso**, não execute nada. Se ainda não existe, execute `V14_1_12_CAMPANHAS_ROTINA.sql` no projeto Supabase Rotina de Sucesso. Não execute no projeto Comercial e não coloque o SQL dentro do ZIP do GitHub.
4. A lista das campanhas existentes, incluindo o histórico SOS Premia, não depende dessa migração JSON.

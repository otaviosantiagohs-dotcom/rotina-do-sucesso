# Portal Unificado do Agente — versão 14.0.9

Pacote de atualização para a raiz do repositório GitHub conectado ao Vercel.

## Correção do login

- O perfil é localizado primeiro com os campos essenciais de identidade e acesso. Campos opcionais de carreira e cadastro são carregados separadamente e não bloqueiam a entrada se ainda não existirem no Supabase da Rotina.
- O formulário identifica falhas de configuração e encerra tentativas que ultrapassem 15 segundos, sem deixar a tela presa em “Validando acesso”.
- O build foi ajustado para nunca publicar uma tela de login sem as credenciais públicas do projeto da Rotina.
- O pacote não leva `dist` pré-gerado. O Vercel compila o código-fonte e cria o `dist` já com as variáveis do Preview, evitando publicar arquivos estáticos antigos sem configuração.
- Preserva o Modo Reunião final e as demais funções da versão 14.0.8.

## Como atualizar no Preview

1. Descompacte o ZIP e envie o conteúdo para a raiz do repositório GitHub conectado ao projeto Vercel.
2. Faça o commit e acompanhe o deploy **Preview**.
3. No Vercel, confirme as variáveis no ambiente **Preview**: `ROTINA_SUPABASE_URL` e `ROTINA_SUPABASE_PUBLISHABLE_KEY` precisam apontar para o projeto Supabase da Rotina.
4. Para compilar as demais integrações já presentes no portal, também devem permanecer no Preview `COMERCIAL_DATABASE_URL`, `SUPABASE_CA_PEM` e uma chave administrativa de servidor (`ROTINA_SUPABASE_SECRET_KEY` ou a variável equivalente já configurada). Essas credenciais ficam somente no Vercel, nunca no GitHub.

Se as variáveis da Rotina estiverem ausentes, o build para com uma mensagem clara em vez de publicar um login que não autentica. Não execute SQL para esta correção. O banco Comercial continua separado do banco da Rotina.

## O que há no ZIP

Código-fonte, API, arquivos públicos, configuração Vercel, scripts, testes e este README. O Vercel gera `dist` durante o build. Não inclui APK nem arquivos SQL.

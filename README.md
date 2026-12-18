# Portal Unificado do Agente — Grupo SOS

**Versão 14.0.1**

## Correções desta versão

- Corrige a comunicação entre a página principal e os painéis Ao Vivo e Campanhas, que são carregados em iframes com origem isolada.
- Restaura o recebimento de dados, filtros e atualização do painel Ao Vivo.
- Calcula o lead time usando a data de início do serviço ou, quando ela não existe, a primeira data válida de partida do roteiro. Datas `DD/MM/AAAA` são convertidas antes do cálculo. O painel informa quando a fonte realmente não tem datas de viagem.
- Deixa de descartar vendas elegíveis apenas porque o promotor está vazio, quando o emissor identifica o responsável comercial.
- Vincula automaticamente nomes com correspondência única na lista de usuários. Nomes ambíguos ou usuários ativos em outra unidade continuam aguardando conferência; o vínculo de origem não é substituído.
- No cadastro rápido, exige a seleção da patente (Tenente, Aspirante ou Captador).
- Reativa a importação de campanhas por JSON e a opção de ocultar/exibir campanhas para Administrador/Performer.
- Remove o botão independente “Captadores” da gestão de usuários; as configurações de captação continuam disponíveis no fluxo próprio.

## Banco de dados

O cadastro e a visibilidade de campanhas JSON usam funções no **Supabase da Rotina de Sucesso**. A migração correspondente está em `database/V14_0_1_Campanhas_JSON_Rotina.sql` e também é fornecida separadamente. Aplicar uma única vez no banco da Rotina. **Não executar no banco Comercial.**

A importação JSON permanece um arquivo selecionado pelo administrador; nenhum arquivo de campanha de exemplo é incluído neste pacote.

## Build e validação local

Requer Node.js 22 ou superior.

```sh
npm run build
npm test
```

O build local sem credenciais valida o pacote, mas não consulta os bancos conectados nem publica a aplicação. A publicação requer as variáveis de ambiente já usadas no projeto Vercel/Supabase.

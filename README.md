# AuditSystem (AS)

Sistema completo de **conciliação de recebíveis de adquirentes, auditoria de taxas (MDR) e análise financeira multi-CNPJ**, com interface monocromática (Preto e Branco) e base de dados demonstrativa (fictícia) integrada para visualização imediata.

## Principais Funcionalidades

- **Visão Multi-CNPJ & Consolidado:** Alternância dinâmica entre empresas demonstrativas ou visão consolidada do grupo (com *deep merge* no cliente, colapso de séries diárias e recálculo de indicadores).
- **Conciliação Rede × Extrato Bancário (Janela Deslizante D+N):**
  - Carregamento automático de saldo pendente de fins de semana e feriados para o próximo dia útil.
  - Separação entre liquidação em **conta corrente** e cessão/recebíveis via **Gravame (FIDC)**.
  - Classificação diária automática (`ok`, `defasado`, `divergente`, `anomalia`, `sem_extrato`).
- **Auditoria de Taxas (MDR):** Comparação automática entre a taxa contratada e a taxa efetivamente cobrada por bandeira e modalidade (Crédito, Débito, PIX e Voucher), destacando divergências em pontos percentuais (pp) e reais (R$).
- **Importador Inteligente (`importar.html`):** Parsers client-side para relatórios `.xlsx`, `.ofx` e `.pdf`, com validação e deduplicação local.
- **Análises e Relatórios:** Dashboard executivo, Painel Diário com calendário e exportação Excel, DRE, Indicadores (MoM, Top Dias, Sazonalidade), Previsão de Recebíveis, Controle de Frota de Maquininhas e Book Executivo.

## Stack Tecnológica

- **Frontend:** HTML5, CSS3 (Tema Monocromático Preto & Branco), JavaScript (ES6+), Chart.js, SheetJS (`xlsx`), `pdf.js`
- **Servidor Local:** Python (`serve.py`)
- **Testes:** Node.js (`tests_parser_extrato.js`)

## Como Executar Localmente

1. Inicie o servidor local:
   ```bash
   python serve.py
   ```
   *(Ou abra `dashboard.html` via servidor estático de sua preferência.)*
2. Acesse `http://localhost:8081/dashboard.html`.
3. Todos os dados exibidos são **fictícios e gerados localmente** para demonstração segura (sem exposição de credenciais ou dados reais).

---
Desenvolvido por **Luiz Marcelo Alencar Garcia** · [LinkedIn](https://www.linkedin.com/in/luiz-marcelo-alencar-garcia-462872253/)

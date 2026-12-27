# AuditSystem (AS)

Sistema completo de **conciliação de recebíveis de adquirentes, auditoria de taxas (MDR) e análise financeira multi-CNPJ**, desenvolvido para consolidar vendas, recebimentos, extratos bancários e indicadores executivos em um único painel.

## Principais Funcionalidades

- **Visão Multi-CNPJ & Consolidado:** Alternância dinâmica entre empresas individuais ou visão consolidada do grupo (com *deep merge* no cliente, colapso de séries diárias e recálculo de indicadores).
- **Conciliação Rede × Extrato Bancário (Janela Deslizante D+N):**
  - Carregamento automático de saldo pendente de fins de semana e feriados para o próximo dia útil.
  - Separação entre liquidação em **conta corrente** e cessão/recebíveis via **Gravame (Tribanco)**.
  - Classificação diária automática (`ok`, `defasado`, `divergente`, `anomalia`, `sem_extrato`).
- **Conciliação de Depósitos e Ajustes:** Cruzamento entre agenda prevista, aba de depósitos realizados e ajustes/descontos (aluguel de POS, antecipações) com tolerância configurável.
- **Auditoria de Taxas (MDR):** Comparação automática entre a taxa contratada e a taxa efetivamente cobrada por bandeira e modalidade (Crédito, Débito, PIX e Voucher), destacando divergências em pontos percentuais (pp) e reais (R$).
- **Importador Inteligente (`importar.html`):**
  - Parsers para relatórios de Vendas, Recebimentos e Previsão da adquirente (`.xlsx`), além de Extratos Bancários (`.xlsx`, `.ofx`, `.pdf`).
  - Camadas anti-duplicação no cliente, por hash SHA-256 e chaves determinísticas.
- **Análises e Relatórios:** Dashboard executivo, Painel Diário com calendário e exportação Excel, DRE, Indicadores (MoM, Top Dias, Sazonalidade), Previsão de Recebíveis, Controle de Frota de Maquininhas e Book Executivo.

## Stack Tecnológica

- **Frontend:** HTML5, CSS3, JavaScript (ES6+), Chart.js, SheetJS (`xlsx`), `pdf.js`
- **Backend / Banco de Dados:** Supabase (PostgreSQL, Edge Functions e RPCs PL/pgSQL)
- **Servidor Local:** Python (`serve.py`)
- **Testes:** Node.js (`tests_parser_extrato.js` — testes de regressão para o parser de extratos)

## Como Executar Localmente

1. Configure `SUPA_URL` e `SUPA_KEY` em `js/app.js` (e `U`/`A` em `importar.html`) com as credenciais do seu projeto Supabase (veja `.env.example`).
2. Inicie o servidor local:
   ```bash
   python serve.py
   ```
   *(No Windows, também é possível usar `Iniciar.bat`.)*
3. Acesse `http://localhost:8081/dashboard.html`.
4. Para rodar os testes do parser de extrato:
   ```bash
   node tests_parser_extrato.js
   ```

---
Desenvolvido por **Luiz Marcelo Alencar Garcia** · [LinkedIn](https://www.linkedin.com/in/luiz-marcelo-alencar-garcia-462872253/)

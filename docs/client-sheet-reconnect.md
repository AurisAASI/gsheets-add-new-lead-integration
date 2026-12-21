# Religação — planilha meta-leads-ph

Sheet ID: `1r6aA8ADSxLhoRKgwGPQzqwue2CdWkgECwrQnnAqFcxU`  
Nome: `meta-leads-ph`  
Abas: `meta-leads` (fonte, ~520 linhas) · `Lead Control - Histórico`

## Status (2026-11-09)

| Etapa | Estado |
|-------|--------|
| Código robusto no repo | Feito |
| Merge `develop` → `main` + deploy Marketplace PROD | Feito (pelo time) |
| Histórico na planilha | Ainda **1** linha (origem **Teste**, HTTP 201) — backlog Meta ainda não reprocessado |
| Abrir add-on / Salvar e ativar / Reprocessar 50 | **Pendente** — precisa de **editor logado** na planilha |

O agente não consegue abrir o painel do add-on sem a sua sessão de editor.

## Mapeamento obrigatório nesta planilha

Cabeçalhos Meta (não são `nome`/`telefone`/`fonte`):

| Campo Lead Control | Coluna |
|--------------------|--------|
| Nome completo | `full name` |
| Telefone | `phone` |
| Cidade | `cidade` |
| Fonte | `campaign_name` (ou `form_name` / `ad_name`) |
| E-mail | `email` (opcional) |
| Status | **não mapear** (`lead_status` da Meta não é canônico) |

Aba para sincronizar: **`meta-leads`**.

## Depois que o painel abrir (conta com a versão nova)

1. Conferir URL/API key/company ID (já devem estar; **não** colar a key em chat).
2. Aplicar o mapeamento acima → **Salvar e ativar** (recria `onChangeHandler` + `onHourlySweep`).
3. Em Apps Script → Triggers: devem existir `onChangeHandler` e `onHourlySweep`.
4. **Reprocessar não enviados (50)** → Sucesso/Duplicado no histórico; telefone já no LC não cria segundo lead.
5. Critério: nova linha completa via API entra em &lt; ~30s; nas Execuções deve aparecer `changeType=OTHER`.

**Não** copiar nem colar a API key em issues, chats ou commits.

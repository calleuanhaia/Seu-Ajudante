# Projeto Serviços (Seu Ajudante)

Plataforma web e assistente conversacional estilo WhatsApp para contratação e agendamento de serviços locais, conectando **Clientes** e **Prestadores de Serviço (Trabalhadores)** com geolocalização, filtros por proximidade, horários disponíveis e inteligência artificial integrada ao banco de dados.

---

## Links do Sistema (com o servidor rodando)

| Recurso | Link Local |
| :--- | :--- |
| **Login e Cadastro (Página inicial)** | `http://localhost:3000/` |
| **Chat estilo WhatsApp (Bot com IA)** | `http://localhost:3000/whatsapp` |
| **Alias do Simulador WhatsApp** | `http://localhost:3000/whatsapp-simulador` |
| **Painel Principal / Feed de Serviços** | `http://localhost:3000/home.html` |
| **Meus Serviços (Pedidos e Status)** | `http://localhost:3000/meus-servicos.html` |
| **Calendário de Agendamentos** | `http://localhost:3000/calendario.html` |
| **Cadastrar Serviço (Trabalhador)** | `http://localhost:3000/cadastrar-servico.html` |
| **Meus Horários (Trabalhador)** | `http://localhost:3000/meu-horario.html` |
| **Status da Integração WhatsApp / IA** | `http://localhost:3000/whatsapp-status` |
| **Webhook Oficial Meta Cloud API** | `/webhook/whatsapp` (`GET` e `POST`) |

---

## Funcionalidades

- **Cadastro e Login (`JWT` + `bcryptjs`):** perfis separados para `cliente` e `trabalhador`.
- **Chat estilo WhatsApp com IA (`@google/genai`):** converse naturalmente em `/whatsapp` para se cadastrar, buscar prestadores, contratar e agendar serviços, alterar status, avaliar atendimentos, gerenciar serviços oferecidos, definir horários de trabalho e ver notificações — tudo gravando direto no banco de dados.
- **Localização no Cadastro e Feed:** busca automática de endereço por CEP (ViaCEP) ou GPS (Nominatim/OpenStreetMap), cálculo de distância (Haversine) e filtros por cidade, estado, raio (km), preço e avaliação.
- **Horários e Agendamento Integrado:** trabalhadores configuram dias e períodos de atendimento e clientes agendam apenas em horários compatíveis.
- **Verificação e Notificações:** códigos de 6 dígitos (e-mail via Gmail SMTP / telefone no chat `/whatsapp` e Meta Cloud API) e alertas de novos pedidos, confirmações e cancelamentos.
- **Modo Fallback Automático:** caso o MySQL não esteja disponível, o sistema usa automaticamente `.data/mock-db.json` com dados persistidos em disco para testes imediatos.

---

## Pré-requisitos

- [Node.js](https://nodejs.org/) (v18+ recomendado)
- [MySQL Server](https://dev.mysql.com/downloads/mysql/) *(opcional para testes rápidos, pois há fallback local em `.data/mock-db.json`)*
- Chave da API do Gemini (`GEMINI_API_KEY`) gerada no [Google AI Studio](https://aistudio.google.com/apikey) para o bot com IA funcionar

---

## Como Instalar e Ativar

### 1. Clonar o repositório e instalar dependências
```bash
git clone https://github.com/calleuanhaia/Seu-Ajudante.git
cd Seu-Ajudante
npm install
```

### 2. Criar e configurar o arquivo `.env`
Copie o modelo de variáveis de ambiente:
```bash
cp .env.example .env
```
*(No Windows PowerShell/CMD: `copy .env.example .env`)*

Preencha no `.env`:
```env
GEMINI_API_KEY=sua_chave_gemini
JWT_SECRET=uma_chave_secreta_forte

# MySQL (deixe porta 3306 padrão, ou 3307 se rodar uma instância separada)
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=sua_senha_mysql
MYSQL_DATABASE=projetoservicos

# Opcional: envio de código de 6 dígitos por e-mail (Gmail App Password)
GMAIL_USER=
GMAIL_APP_PASSWORD=

# Opcional: API Oficial da Meta (WhatsApp Cloud API em produção)
WHATSAPP_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
WHATSAPP_VERIFY_TOKEN=
```

### 3. Importar o banco de dados MySQL
O arquivo [`database.sql`](./database.sql) contém todas as 9 tabelas atualizadas (`clientes`, `trabalhadores`, `servicos_oferecidos`, `horarios_trabalhador`, `servicos`, `agendamentos`, `avaliacoes_servicos`, `notificacoes`, `verificacoes_cadastro`).

```bash
mysql -u root -p < database.sql
```

> **Dica no Mac com duas instalações de MySQL:** se a porta `3306` estiver ocupada por outro serviço do sistema, você pode subir o MySQL do Homebrew na porta `3307`:
> ```bash
> /opt/homebrew/opt/mysql/bin/mysqld --datadir=/opt/homebrew/var/mysql --port=3307 --socket=/tmp/mysql3307.sock --mysqlx=0 &
> mysql -h 127.0.0.1 -P 3307 -u root -p < database.sql
> ```
> E ajustar `MYSQL_PORT=3307` no `.env`.

### 4. Iniciar o servidor
Modo normal:
```bash
npm start
```

Modo desenvolvimento (reinicia automaticamente ao editar arquivos `.js` — ao editar o `.env`, digite `rs` + Enter):
```bash
npm run dev
```

### 5. Abrir o Site e o Chat estilo WhatsApp
1. Acesse **`http://localhost:3000/`** para usar o site normalmente.
2. Acesse **`http://localhost:3000/whatsapp`** para conversar com o bot no chat estilo WhatsApp.
3. Contas de demonstração (no fallback local, senha padrão `123456`):
   - Cliente Demo: `11999990001` (`cliente@exemplo.com`)
   - Carlos Eletricista: `11999990002` (`carlos@exemplo.com`)
   - Ana Encanadora: `11999990003` (`ana@exemplo.com`)
   - Ou informe qualquer outro DDD + número na barra lateral de `/whatsapp` para testar um cadastro novo do zero.

---

## Como Ativar com WhatsApp Oficial da Meta (Opcional — Produção)

Se você tiver uma conta empresarial verificada na Meta e um número comercial dedicado:
1. Preencha `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` e `WHATSAPP_VERIFY_TOKEN` no `.env`.
2. Exponha o servidor com HTTPS (ex.: `ngrok http 3000` ou domínio publicado).
3. No painel **Meta for Developers > WhatsApp > Configuração**, configure:
   - **URL de callback:** `https://SEU-DOMINIO/webhook/whatsapp`
   - **Verificar token:** o mesmo valor de `WHATSAPP_VERIFY_TOKEN`
   - Assine o campo **`messages`**.
4. Confira o status das credenciais em `http://localhost:3000/whatsapp-status`.

---

## Estrutura Principal

- `server.js` — Servidor Express, autenticação JWT, rotas da plataforma, simulador e webhook oficial da Meta
- `bot.js` — Assistente de IA com *Function Calling* (`@google/genai`), ações no banco e suporte ao chat `/whatsapp` e Meta Cloud API
- `mockDb.js` — Banco local persistente em `.data/mock-db.json` (fallback automático quando o MySQL estiver offline)
- `database.sql` — Script SQL completo para criação do banco `projetoservicos`
- `public/whatsapp.html` — Interface de chat estilo WhatsApp integrada ao bot e às notificações
- `public/index.html` — Login e cadastro (com localização e horários do trabalhador)
- `public/home.html` — Painel inicial, feed com filtros por proximidade e contratação
- `public/meus-servicos.html` — Lista de serviços contratados/recebidos
- `public/calendario.html` — Calendário mensal de agendamentos
- `public/cadastrar-servico.html` — Cadastro de novos serviços oferecidos (trabalhador)
- `public/meu-horario.html` — Configuração de dias e períodos de trabalho (trabalhador)

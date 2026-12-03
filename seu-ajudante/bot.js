const bcrypt = require('bcryptjs');
const { GoogleGenAI, Type } = require('@google/genai');

const DIAS_SEMANA_NOMES = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function extrairTextoMensagem(msg) {
  const m = msg?.message;
  if (!m) return '';
  if (m.conversation) return m.conversation.trim();
  if (m.extendedTextMessage?.text) return m.extendedTextMessage.text.trim();
  if (m.imageMessage?.caption) return m.imageMessage.caption.trim();
  if (m.videoMessage?.caption) return m.videoMessage.caption.trim();
  if (m.buttonsResponseMessage?.selectedDisplayText) return m.buttonsResponseMessage.selectedDisplayText.trim();
  if (m.listResponseMessage?.title) return m.listResponseMessage.title.trim();
  return '';
}

async function extrairTelefoneDeMensagem(sock, msg, normalizarTelefone) {
  let jid = msg?.key?.remoteJidAlt || msg?.key?.remoteJid || '';
  if (!jid || jid.endsWith('@g.us') || jid === 'status@broadcast') return null;

  if (jid.endsWith('@lid') && sock?.signalRepository?.lidMapping?.getPNForLID) {
    try {
      const pnJid = await sock.signalRepository.lidMapping.getPNForLID(jid);
      if (pnJid) jid = pnJid;
    } catch (e) {
      // ignora erro de mapeamento LID
    }
  }

  const raw = jid.split('@')[0].split(':')[0];
  return normalizarTelefone(raw);
}

function variantesTelefoneBr(tel) {
  const d = String(tel || '').replace(/\D/g, '');
  const set = new Set();
  if (!d) return [];
  set.add(d);
  if (d.length === 11 && d[2] === '9') {
    set.add(d.slice(0, 2) + d.slice(3));
  } else if (d.length === 10) {
    set.add(d.slice(0, 2) + '9' + d.slice(2));
  }
  return Array.from(set);
}

function formatarDataBr(valor) {
  if (!valor) return '—';
  const iso = valor instanceof Date
    ? valor.toISOString().split('T')[0]
    : String(valor).split('T')[0];
  const partes = iso.split('-');
  return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : iso;
}

function buildToolDeclarations() {
  return [
    {
      name: 'identificar_minha_conta',
      description: 'Verifica no banco de dados se o telefone WhatsApp atual já está cadastrado como cliente e/ou trabalhador.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          motivo: { type: Type.STRING, description: 'Motivo da verificação (opcional).' }
        }
      }
    },
    {
      name: 'entrar_conta_existente',
      description: 'Autentica o usuário em uma conta já existente usando usuário ou e-mail e senha, podendo vincular o telefone WhatsApp atual.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          tipo: { type: Type.STRING, description: 'Tipo de conta: "cliente" ou "trabalhador".' },
          usuario_ou_email: { type: Type.STRING, description: 'Nome de usuário ou e-mail cadastrado.' },
          senha: { type: Type.STRING, description: 'Senha da conta.' },
          vincular_whatsapp: { type: Type.BOOLEAN, description: 'Se true, atualiza o telefone da conta para o número do WhatsApp atual.' }
        },
        required: ['tipo', 'usuario_ou_email', 'senha']
      }
    },
    {
      name: 'selecionar_perfil_ativo',
      description: 'Alterna o perfil ativo na conversa quando o mesmo telefone tem conta como cliente e trabalhador.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          tipo: { type: Type.STRING, description: '"cliente" ou "trabalhador".' }
        },
        required: ['tipo']
      }
    },
    {
      name: 'cadastrar_usuario',
      description: 'Cria uma nova conta de cliente ou trabalhador no banco de dados. Para trabalhador, também salva os horários de atendimento.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          tipo: { type: Type.STRING, description: 'Obrigatório: "cliente" ou "trabalhador".' },
          usuario: { type: Type.STRING, description: 'Nome de usuário.' },
          email: { type: Type.STRING, description: 'E-mail válido.' },
          senha: { type: Type.STRING, description: 'Senha escolhida pelo usuário.' },
          cidade: { type: Type.STRING, description: 'Cidade do usuário.' },
          estado: { type: Type.STRING, description: 'UF com 2 letras (ex: SP, RJ, PR).' },
          cpf: { type: Type.STRING, description: 'CPF com 11 dígitos (opcional se o usuário não informar).' },
          endereco: { type: Type.STRING, description: 'Rua, número e complemento (opcional).' },
          cep: { type: Type.STRING, description: 'CEP (opcional).' },
          horarios: {
            type: Type.ARRAY,
            description: 'Apenas para trabalhador: lista de horários de trabalho. Se omitido para trabalhador, usa Seg-Sex 08:00-12:00 e 13:00-18:00.',
            items: {
              type: Type.OBJECT,
              properties: {
                dia_semana: { type: Type.INTEGER, description: '0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sab' },
                periodo: { type: Type.STRING, description: '"manha", "tarde", "noite" ou "personalizado"' },
                hora_inicio: { type: Type.STRING, description: 'Formato HH:MM' },
                hora_fim: { type: Type.STRING, description: 'Formato HH:MM' }
              },
              required: ['dia_semana', 'periodo', 'hora_inicio', 'hora_fim']
            }
          }
        },
        required: ['tipo', 'usuario', 'email', 'senha', 'cidade', 'estado']
      }
    },
    {
      name: 'buscar_servicos',
      description: 'Busca serviços oferecidos no banco de dados com filtros opcionais de texto, cidade, estado, preço máximo e nota mínima.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          busca: { type: Type.STRING, description: 'Termo de busca (título, descrição ou nome do profissional).' },
          cidade: { type: Type.STRING, description: 'Filtrar por cidade.' },
          estado: { type: Type.STRING, description: 'Filtrar por UF (2 letras).' },
          preco_max: { type: Type.NUMBER, description: 'Preço máximo em reais.' },
          nota_min: { type: Type.NUMBER, description: 'Nota mínima (1 a 5).' },
          ordenar: { type: Type.STRING, description: 'menor_preco, maior_preco ou melhor_avaliacao.' }
        }
      }
    },
    {
      name: 'ver_detalhes_servico',
      description: 'Retorna detalhes completos de um serviço oferecido, incluindo avaliações/comentários e os dias/horários em que o trabalhador atende.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          id_servico_oferecido: { type: Type.INTEGER, description: 'ID do serviço oferecido.' }
        },
        required: ['id_servico_oferecido']
      }
    },
    {
      name: 'contratar_e_agendar_servico',
      description: 'Contrata um serviço como cliente logado e opcionalmente já agenda data e hora validando o expediente do trabalhador.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          id_trabalhador: { type: Type.INTEGER, description: 'ID do trabalhador.' },
          descricao: { type: Type.STRING, description: 'Título/descrição do serviço contratado.' },
          valor: { type: Type.NUMBER, description: 'Valor em reais.' },
          especificacoes: { type: Type.STRING, description: 'Detalhes ou observações do cliente (opcional).' },
          data_agendamento: { type: Type.STRING, description: 'Data no formato YYYY-MM-DD (opcional).' },
          hora_agendamento: { type: Type.STRING, description: 'Hora no formato HH:MM (opcional).' }
        },
        required: ['id_trabalhador', 'descricao', 'valor']
      }
    },
    {
      name: 'listar_meus_pedidos',
      description: 'Lista os serviços contratados (se cliente) ou solicitações recebidas (se trabalhador) do usuário logado.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          filtro_status: { type: Type.STRING, description: 'Filtro opcional de status (ex: AGUARDANDO, ANDAMENTO, CONCLU, CANCEL).' }
        }
      }
    },
    {
      name: 'atualizar_status_servico',
      description: 'Atualiza o status de um pedido/serviço (ex: EM ANDAMENTO, CONCLUÍDO, CANCELADO). Cancelamento exige motivo_cancelamento.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          id_servico: { type: Type.INTEGER, description: 'ID do pedido em servicos.' },
          status: { type: Type.STRING, description: 'Novo status: EM ANDAMENTO, CONCLUÍDO ou CANCELADO.' },
          motivo_cancelamento: { type: Type.STRING, description: 'Motivo obrigatório quando status for CANCELADO.' }
        },
        required: ['id_servico', 'status']
      }
    },
    {
      name: 'avaliar_servico',
      description: 'Permite que um cliente avalie um serviço oferecido com nota de 1 a 5 e comentário.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          id_servico_oferecido: { type: Type.INTEGER, description: 'ID do serviço oferecido.' },
          nota: { type: Type.INTEGER, description: 'Nota inteira de 1 a 5.' },
          comentario: { type: Type.STRING, description: 'Comentário opcional sobre o serviço.' }
        },
        required: ['id_servico_oferecido', 'nota']
      }
    },
    {
      name: 'listar_agendamentos',
      description: 'Lista os próximos agendamentos ou agendamentos de um mês/ano específico do usuário logado.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          apenas_proximos: { type: Type.BOOLEAN, description: 'Se true, lista apenas próximos agendamentos ativos.' },
          ano: { type: Type.INTEGER, description: 'Ano (quando apenas_proximos for false).' },
          mes: { type: Type.INTEGER, description: 'Mês 1..12 (quando apenas_proximos for false).' }
        }
      }
    },
    {
      name: 'criar_agendamento',
      description: 'Cria um novo agendamento para um serviço já contratado pelo cliente, validando o horário do trabalhador.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          id_servico: { type: Type.INTEGER, description: 'ID do pedido contratado.' },
          data_agendamento: { type: Type.STRING, description: 'Data YYYY-MM-DD.' },
          hora_agendamento: { type: Type.STRING, description: 'Hora HH:MM.' },
          observacao: { type: Type.STRING, description: 'Observação opcional.' }
        },
        required: ['id_servico', 'data_agendamento', 'hora_agendamento']
      }
    },
    {
      name: 'cancelar_agendamento',
      description: 'Cancela um agendamento pelo ID.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          id_agendamento: { type: Type.INTEGER, description: 'ID do agendamento.' }
        },
        required: ['id_agendamento']
      }
    },
    {
      name: 'listar_meus_servicos_oferecidos',
      description: 'Lista os serviços oferecidos cadastrados pelo trabalhador logado.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          filtro: { type: Type.STRING, description: 'Filtro opcional.' }
        }
      }
    },
    {
      name: 'cadastrar_servico_oferecido',
      description: 'Cadastra um novo serviço oferecido (apenas trabalhador).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          titulo: { type: Type.STRING, description: 'Título do serviço.' },
          descricao: { type: Type.STRING, description: 'Descrição do serviço.' },
          preco: { type: Type.NUMBER, description: 'Preço do serviço em reais.' }
        },
        required: ['titulo', 'preco']
      }
    },
    {
      name: 'atualizar_servico_oferecido',
      description: 'Atualiza título, descrição ou preço de um serviço oferecido do trabalhador logado.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          id_servico_oferecido: { type: Type.INTEGER, description: 'ID do serviço oferecido.' },
          titulo: { type: Type.STRING, description: 'Novo título.' },
          descricao: { type: Type.STRING, description: 'Nova descrição.' },
          preco: { type: Type.NUMBER, description: 'Novo preço.' }
        },
        required: ['id_servico_oferecido', 'titulo', 'preco']
      }
    },
    {
      name: 'ver_e_salvar_horarios_trabalho',
      description: 'Consulta ou substitui os horários de atendimento do trabalhador logado.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          acao: { type: Type.STRING, description: '"ver" para listar ou "salvar" para substituir.' },
          horarios: {
            type: Type.ARRAY,
            description: 'Lista completa de horários (obrigatória quando acao="salvar").',
            items: {
              type: Type.OBJECT,
              properties: {
                dia_semana: { type: Type.INTEGER, description: '0=Dom, 1=Seg, 2=Ter, 3=Qua, 4=Qui, 5=Sex, 6=Sab' },
                periodo: { type: Type.STRING, description: '"manha", "tarde", "noite" ou "personalizado"' },
                hora_inicio: { type: Type.STRING, description: 'HH:MM' },
                hora_fim: { type: Type.STRING, description: 'HH:MM' }
              },
              required: ['dia_semana', 'periodo', 'hora_inicio', 'hora_fim']
            }
          }
        },
        required: ['acao']
      }
    },
    {
      name: 'gerenciar_notificacoes',
      description: 'Lista as notificações recentes ou marca todas como lidas.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          acao: { type: Type.STRING, description: '"listar" ou "marcar_todas_lidas".' }
        },
        required: ['acao']
      }
    }
  ];
}

function createWhatsAppBot({ db, normalizarTelefone, validarHorarioTrabalhador, criarNotificacao }) {
  const sessoes = new Map();

  let aiClient = null;
  let aiClientKey = '';
  function getAiClient() {
    const key = String(process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim().replace(/^["']|["']$/g, '');
    if (!key) return null;
    if (!aiClient || aiClientKey !== key) {
      aiClientKey = key;
      aiClient = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build'
          }
        }
      });
    }
    return aiClient;
  }

  const dbQuery = (sql, params = []) =>
    new Promise((resolve, reject) => {
      db.query(sql, params, (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      });
    });

  const validarHorarioAsync = (idTrabalhador, dataIso, hora) =>
    new Promise((resolve, reject) => {
      validarHorarioTrabalhador(idTrabalhador, dataIso, hora, (err, res) => {
        if (err) reject(err);
        else resolve(res);
      });
    });

  // Limpa sessões inativas após 45 minutos
  setInterval(() => {
    const limite = Date.now() - 45 * 60 * 1000;
    for (const [k, s] of sessoes.entries()) {
      if (s.atualizadoEm < limite) sessoes.delete(k);
    }
  }, 5 * 60 * 1000);

  async function buscarContasPorTelefone(telefone) {
    const vars = variantesTelefoneBr(telefone);
    if (vars.length === 0) return { cliente: null, trabalhador: null };
    const [clientes, trabalhadores] = await Promise.all([
      dbQuery('SELECT id, usuario, email, telefone, cidade, estado, latitude, longitude FROM clientes WHERE telefone IN (?)', [vars]),
      dbQuery('SELECT id, usuario, email, telefone, cidade, estado, latitude, longitude FROM trabalhadores WHERE telefone IN (?)', [vars])
    ]);
    return {
      cliente: clientes[0] || null,
      trabalhador: trabalhadores[0] || null
    };
  }

  async function getSessao(telefone) {
    let s = sessoes.get(telefone);
    if (!s) {
      const contas = await buscarContasPorTelefone(telefone);
      let perfil = null;
      let usuario = null;
      if (contas.cliente && !contas.trabalhador) {
        perfil = 'cliente';
        usuario = contas.cliente;
      } else if (contas.trabalhador && !contas.cliente) {
        perfil = 'trabalhador';
        usuario = contas.trabalhador;
      }
      s = {
        telefone,
        perfil,
        usuario,
        contas,
        history: [],
        atualizadoEm: Date.now()
      };
      sessoes.set(telefone, s);
    } else {
      s.atualizadoEm = Date.now();
    }
    return s;
  }

  async function executarTool(sessao, name, args = {}) {
    try {
      if (name === 'identificar_minha_conta') {
        const contas = await buscarContasPorTelefone(sessao.telefone);
        sessao.contas = contas;
        if (!sessao.usuario) {
          if (contas.cliente && !contas.trabalhador) {
            sessao.perfil = 'cliente';
            sessao.usuario = contas.cliente;
          } else if (contas.trabalhador && !contas.cliente) {
            sessao.perfil = 'trabalhador';
            sessao.usuario = contas.trabalhador;
          }
        }
        return {
          encontrou_cliente: Boolean(contas.cliente),
          cliente: contas.cliente ? { id: contas.cliente.id, usuario: contas.cliente.usuario, cidade: contas.cliente.cidade, estado: contas.cliente.estado } : null,
          encontrou_trabalhador: Boolean(contas.trabalhador),
          trabalhador: contas.trabalhador ? { id: contas.trabalhador.id, usuario: contas.trabalhador.usuario, cidade: contas.trabalhador.cidade, estado: contas.trabalhador.estado } : null,
          perfil_ativo: sessao.perfil
        };
      }

      if (name === 'selecionar_perfil_ativo') {
        const tipo = args.tipo === 'trabalhador' ? 'trabalhador' : 'cliente';
        const contas = await buscarContasPorTelefone(sessao.telefone);
        sessao.contas = contas;
        if (!contas[tipo]) {
          return { sucesso: false, erro: `Este telefone não possui conta de ${tipo}.` };
        }
        sessao.perfil = tipo;
        sessao.usuario = contas[tipo];
        return { sucesso: true, perfil_ativo: tipo, usuario: contas[tipo].usuario };
      }

      if (name === 'entrar_conta_existente') {
        const tipo = args.tipo === 'trabalhador' ? 'trabalhador' : 'cliente';
        const tabela = tipo === 'cliente' ? 'clientes' : 'trabalhadores';
        const rows = await dbQuery(`SELECT * FROM ${tabela} WHERE usuario = ? OR email = ?`, [args.usuario_ou_email, args.usuario_ou_email]);
        if (!rows.length) return { sucesso: false, erro: 'Usuário ou e-mail não encontrado.' };
        const user = rows[0];
        const ok = await bcrypt.compare(String(args.senha || ''), user.senha);
        if (!ok) return { sucesso: false, erro: 'Senha incorreta.' };

        if (args.vincular_whatsapp && sessao.telefone) {
          await dbQuery(`UPDATE ${tabela} SET telefone = ? WHERE id = ?`, [sessao.telefone, user.id]);
          user.telefone = sessao.telefone;
        }
        sessao.perfil = tipo;
        sessao.usuario = user;
        sessao.contas = await buscarContasPorTelefone(sessao.telefone);
        return {
          sucesso: true,
          perfil_ativo: tipo,
          usuario: { id: user.id, usuario: user.usuario, email: user.email, cidade: user.cidade, estado: user.estado }
        };
      }

      if (name === 'cadastrar_usuario') {
        const tipo = args.tipo === 'trabalhador' ? 'trabalhador' : args.tipo === 'cliente' ? 'cliente' : null;
        if (!tipo) return { sucesso: false, erro: 'Informe se o tipo é "cliente" ou "trabalhador".' };
        if (!args.usuario || !args.email || !args.senha || !args.cidade || !args.estado) {
          return { sucesso: false, erro: 'Campos obrigatórios: tipo, usuario, email, senha, cidade e estado.' };
        }
        const emailNorm = String(args.email).trim().toLowerCase();
        const hash = await bcrypt.hash(String(args.senha), 10);
        const tabela = tipo === 'cliente' ? 'clientes' : 'trabalhadores';
        const cpfLimpo = args.cpf ? String(args.cpf).replace(/\D/g, '').slice(0, 11) : null;

        try {
          const resIns = await dbQuery(
            `INSERT INTO ${tabela} (usuario, email, telefone, senha, cpf, endereco, cidade, estado, cep, latitude, longitude)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              String(args.usuario).trim(),
              emailNorm,
              sessao.telefone,
              hash,
              cpfLimpo || null,
              args.endereco || null,
              String(args.cidade).trim(),
              String(args.estado).trim().slice(0, 2).toUpperCase(),
              args.cep || null,
              null,
              null
            ]
          );

          const novoId = resIns.insertId;
          if (tipo === 'trabalhador') {
            const listaHor = Array.isArray(args.horarios) && args.horarios.length > 0
              ? args.horarios.map((h) => [novoId, Number(h.dia_semana), h.periodo || 'personalizado', h.hora_inicio, h.hora_fim])
              : [1, 2, 3, 4, 5].flatMap((dia) => [
                  [novoId, dia, 'manha', '08:00', '12:00'],
                  [novoId, dia, 'tarde', '13:00', '18:00']
                ]);
            await dbQuery(
              'INSERT INTO horarios_trabalhador (id_trabalhador, dia_semana, periodo, hora_inicio, hora_fim) VALUES ?',
              [listaHor]
            );
          }

          sessao.perfil = tipo;
          sessao.usuario = {
            id: novoId,
            usuario: String(args.usuario).trim(),
            email: emailNorm,
            telefone: sessao.telefone,
            cidade: String(args.cidade).trim(),
            estado: String(args.estado).trim().slice(0, 2).toUpperCase()
          };
          sessao.contas = await buscarContasPorTelefone(sessao.telefone);

          return {
            sucesso: true,
            mensagem: `${tipo === 'cliente' ? 'Cliente' : 'Trabalhador'} cadastrado e salvo no banco de dados!`,
            id: novoId,
            perfil: tipo
          };
        } catch (err) {
          if (err.code === 'ER_DUP_ENTRY') {
            return { sucesso: false, erro: 'Já existe uma conta cadastrada com este e-mail, telefone ou CPF.' };
          }
          throw err;
        }
      }

      if (name === 'buscar_servicos') {
        const condicoes = [];
        const params = [];
        if (args.busca && String(args.busca).trim()) {
          const termo = `%${String(args.busca).trim().toLowerCase()}%`;
          condicoes.push('(LOWER(so.titulo) LIKE ? OR LOWER(so.descricao) LIKE ? OR LOWER(t.usuario) LIKE ?)');
          params.push(termo, termo, termo);
        }
        if (args.cidade && String(args.cidade).trim()) {
          condicoes.push('LOWER(t.cidade) LIKE ?');
          params.push(`%${String(args.cidade).trim().toLowerCase()}%`);
        }
        if (args.estado && String(args.estado).trim()) {
          condicoes.push('UPPER(t.estado) = ?');
          params.push(String(args.estado).trim().toUpperCase());
        }
        if (args.preco_max !== undefined && !isNaN(Number(args.preco_max))) {
          condicoes.push('so.preco <= ?');
          params.push(Number(args.preco_max));
        }

        const whereClause = condicoes.length ? `WHERE ${condicoes.join(' AND ')}` : '';
        const sql = `
          SELECT
            so.id, so.id_trabalhador, so.titulo, so.descricao, so.preco, so.data_criacao,
            t.usuario AS nome_trabalhador, t.email AS email_trabalhador, t.telefone AS telefone_trabalhador,
            t.cidade AS cidade_trabalhador, t.estado AS estado_trabalhador,
            t.latitude AS lat_trabalhador, t.longitude AS lon_trabalhador,
            AVG(a.nota) AS media_nota
          FROM servicos_oferecidos so
          INNER JOIN trabalhadores t ON so.id_trabalhador = t.id
          LEFT JOIN avaliacoes_servicos a ON a.id_servico = so.id
          ${whereClause}
          GROUP BY so.id
          ORDER BY so.id DESC
        `;
        let lista = await dbQuery(sql, params);
        if (args.nota_min !== undefined && !isNaN(Number(args.nota_min))) {
          const minNota = Number(args.nota_min);
          lista = lista.filter((s) => (s.media_nota !== null ? parseFloat(s.media_nota) : 5) >= minNota);
        }
        if (args.ordenar === 'menor_preco') lista.sort((a, b) => Number(a.preco) - Number(b.preco));
        if (args.ordenar === 'maior_preco') lista.sort((a, b) => Number(b.preco) - Number(a.preco));
        if (args.ordenar === 'melhor_avaliacao') {
          lista.sort((a, b) => (b.media_nota !== null ? Number(b.media_nota) : 5) - (a.media_nota !== null ? Number(a.media_nota) : 5));
        }
        return {
          total: lista.length,
          servicos: lista.slice(0, 12).map((s) => ({
            id_servico_oferecido: s.id,
            id_trabalhador: s.id_trabalhador,
            titulo: s.titulo,
            descricao: s.descricao,
            preco: Number(s.preco),
            profissional: s.nome_trabalhador,
            cidade: s.cidade_trabalhador,
            estado: s.estado_trabalhador,
            media_nota: s.media_nota !== null ? Number(Number(s.media_nota).toFixed(1)) : null
          }))
        };
      }

      if (name === 'ver_detalhes_servico') {
        const rows = await dbQuery(
          `SELECT so.id, so.id_trabalhador, so.titulo, so.descricao, so.preco, t.usuario AS nome_trabalhador, t.telefone AS telefone_trabalhador
           FROM servicos_oferecidos so
           INNER JOIN trabalhadores t ON so.id_trabalhador = t.id
           WHERE so.id = ?`,
          [args.id_servico_oferecido]
        );
        if (!rows.length) return { erro: 'Serviço não encontrado.' };
        const serv = rows[0];
        const [comentarios, horarios] = await Promise.all([
          dbQuery(
            `SELECT a.id_cliente, a.nota, a.comentario, a.data_avaliacao, c.usuario AS nome_cliente
             FROM avaliacoes_servicos a
             INNER JOIN clientes c ON a.id_cliente = c.id
             WHERE a.id_servico = ?
             ORDER BY a.id DESC`,
            [args.id_servico_oferecido]
          ),
          dbQuery(
            'SELECT * FROM horarios_trabalhador WHERE id_trabalhador = ? ORDER BY dia_semana, hora_inicio',
            [serv.id_trabalhador]
          )
        ]);
        return {
          servico: serv,
          avaliacoes: comentarios,
          horarios_atendimento: horarios.map((h) => ({
            dia_semana: DIAS_SEMANA_NOMES[h.dia_semana],
            periodo: h.periodo,
            hora_inicio: String(h.hora_inicio).slice(0, 5),
            hora_fim: String(h.hora_fim).slice(0, 5)
          }))
        };
      }

      // Ações que exigem usuário autenticado
      if (!sessao.usuario || !sessao.perfil) {
        return { sucesso: false, erro: 'Usuário ainda não está autenticado. Peça para se cadastrar ou entrar em uma conta existente.' };
      }

      if (name === 'contratar_e_agendar_servico') {
        if (sessao.perfil !== 'cliente') return { sucesso: false, erro: 'Apenas perfis de cliente podem contratar serviços.' };
        if (args.data_agendamento && args.hora_agendamento) {
          const val = await validarHorarioAsync(args.id_trabalhador, args.data_agendamento, args.hora_agendamento);
          if (!val.valido) return { sucesso: false, erro: val.erro };
        }
        const descFinal = args.especificacoes
          ? `${args.descricao}\n\n[Especificações do Cliente]: ${args.especificacoes}`
          : args.descricao;
        const resIns = await dbQuery(
          `INSERT INTO servicos (id_cliente, id_trabalhador, descricao, valor, data_pedido, status)
           VALUES (?, ?, ?, ?, CURDATE(), 'AGUARDANDO APROVAÇÃO')`,
          [sessao.usuario.id, args.id_trabalhador, descFinal, args.valor]
        );
        const idContratacao = resIns.insertId;
        if (args.data_agendamento && args.hora_agendamento) {
          await dbQuery(
            `INSERT INTO agendamentos (id_servico, id_cliente, id_trabalhador, data_agendamento, hora_agendamento, observacao, status_agendamento)
             VALUES (?, ?, ?, ?, ?, ?, 'pendente')`,
            [idContratacao, sessao.usuario.id, args.id_trabalhador, args.data_agendamento, args.hora_agendamento, args.especificacoes || null]
          );
          criarNotificacao(
            args.id_trabalhador,
            'trabalhador',
            'Novo Serviço Contratado',
            `O cliente ${sessao.usuario.usuario} contratou seu serviço (R$ ${Number(args.valor).toFixed(2)}) agendado para ${formatarDataBr(args.data_agendamento)} às ${args.hora_agendamento}.`
          );
        } else {
          criarNotificacao(
            args.id_trabalhador,
            'trabalhador',
            'Novo Serviço Contratado',
            `O cliente ${sessao.usuario.usuario} solicitou seu serviço (R$ ${Number(args.valor).toFixed(2)}).`
          );
        }
        return {
          sucesso: true,
          id_pedido: idContratacao,
          status: 'AGUARDANDO APROVAÇÃO',
          agendado_para: args.data_agendamento && args.hora_agendamento ? `${formatarDataBr(args.data_agendamento)} às ${args.hora_agendamento}` : null
        };
      }

      if (name === 'listar_meus_pedidos') {
        const col = sessao.perfil === 'cliente' ? 's.id_cliente' : 's.id_trabalhador';
        let rows = await dbQuery(
          `SELECT s.id, s.descricao AS titulo, s.descricao, s.valor, s.data_pedido, s.data_finalizado, s.status,
            s.motivo_cancelamento, s.cancelado_por, c.usuario AS nome_cliente, t.usuario AS nome_trabalhador,
            (SELECT ag.data_agendamento FROM agendamentos ag WHERE ag.id_servico = s.id AND ag.status_agendamento != 'cancelado' ORDER BY ag.id DESC LIMIT 1) AS data_agendamento,
            (SELECT ag.hora_agendamento FROM agendamentos ag WHERE ag.id_servico = s.id AND ag.status_agendamento != 'cancelado' ORDER BY ag.id DESC LIMIT 1) AS hora_agendamento,
            (SELECT ag.status_agendamento FROM agendamentos ag WHERE ag.id_servico = s.id AND ag.status_agendamento != 'cancelado' ORDER BY ag.id DESC LIMIT 1) AS status_agendamento
           FROM servicos s
           INNER JOIN clientes c ON s.id_cliente = c.id
           INNER JOIN trabalhadores t ON s.id_trabalhador = t.id
           WHERE ${col} = ?
           ORDER BY s.id DESC`,
          [sessao.usuario.id]
        );
        if (args.filtro_status) {
          const f = String(args.filtro_status).toUpperCase();
          rows = rows.filter((r) => String(r.status || '').toUpperCase().includes(f));
        }
        return { total: rows.length, pedidos: rows.slice(0, 12) };
      }

      if (name === 'atualizar_status_servico') {
        const statusUpper = String(args.status || '').toUpperCase();
        const ehConcluido = statusUpper.includes('CONCLU');
        const ehCancelado = statusUpper.includes('CANCEL');
        if (ehCancelado && (!args.motivo_cancelamento || !String(args.motivo_cancelamento).trim())) {
          return { sucesso: false, erro: 'É obrigatório informar o motivo do cancelamento.' };
        }
        const col = sessao.perfil === 'cliente' ? 'id_cliente' : 'id_trabalhador';
        const motivo = ehCancelado ? String(args.motivo_cancelamento).trim() : null;
        const cancelador = ehCancelado ? sessao.perfil : null;
        const resUpd = await dbQuery(
          `UPDATE servicos SET status = ?, data_finalizado = ${(ehConcluido || ehCancelado) ? 'NOW()' : 'NULL'}, motivo_cancelamento = ?, cancelado_por = ?
           WHERE id = ? AND ${col} = ?`,
          [args.status, motivo, cancelador, args.id_servico, sessao.usuario.id]
        );
        if (resUpd.affectedRows === 0) return { sucesso: false, erro: 'Pedido não encontrado ou sem permissão.' };

        if (ehCancelado) {
          await dbQuery("UPDATE agendamentos SET status_agendamento = 'cancelado' WHERE id_servico = ?", [args.id_servico]);
        } else if (statusUpper.includes('ANDAMENTO') || ehConcluido) {
          await dbQuery("UPDATE agendamentos SET status_agendamento = 'confirmado' WHERE id_servico = ? AND status_agendamento = 'pendente'", [args.id_servico]);
        }

        const rowsS = await dbQuery('SELECT id_cliente, id_trabalhador FROM servicos WHERE id = ?', [args.id_servico]);
        if (rowsS.length > 0) {
          const destTipo = sessao.perfil === 'cliente' ? 'trabalhador' : 'cliente';
          const destId = sessao.perfil === 'cliente' ? rowsS[0].id_trabalhador : rowsS[0].id_cliente;
          const msg = ehCancelado
            ? `O serviço #${args.id_servico} foi cancelado. Motivo: ${motivo}`
            : `O status do serviço #${args.id_servico} foi atualizado para "${args.status}".`;
          criarNotificacao(destId, destTipo, 'Atualização de Serviço', msg);
        }
        return { sucesso: true, id_servico: args.id_servico, novo_status: args.status };
      }

      if (name === 'avaliar_servico') {
        if (sessao.perfil !== 'cliente') return { sucesso: false, erro: 'Apenas clientes podem avaliar serviços.' };
        const nota = Number(args.nota);
        if (isNaN(nota) || nota < 1 || nota > 5) return { sucesso: false, erro: 'A nota deve ser de 1 a 5.' };
        const ja = await dbQuery('SELECT id FROM avaliacoes_servicos WHERE id_servico = ? AND id_cliente = ?', [args.id_servico_oferecido, sessao.usuario.id]);
        if (ja.length > 0) return { sucesso: false, erro: 'Você já avaliou este serviço anteriormente.' };
        await dbQuery(
          'INSERT INTO avaliacoes_servicos (id_servico, id_cliente, nota, comentario) VALUES (?, ?, ?, ?)',
          [args.id_servico_oferecido, sessao.usuario.id, nota, args.comentario || '']
        );
        const rowsS = await dbQuery('SELECT id_trabalhador, titulo FROM servicos_oferecidos WHERE id = ?', [args.id_servico_oferecido]);
        if (rowsS.length > 0) {
          criarNotificacao(
            rowsS[0].id_trabalhador,
            'trabalhador',
            'Nova Avaliação Recebida',
            `Um cliente avaliou "${rowsS[0].titulo}" com ${nota} estrela(s).`
          );
        }
        return { sucesso: true, mensagem: 'Avaliação registrada com sucesso!' };
      }

      if (name === 'listar_agendamentos') {
        const col = sessao.perfil === 'cliente' ? 'ag.id_cliente' : 'ag.id_trabalhador';
        if (args.apenas_proximos !== false) {
          const rows = await dbQuery(
            `SELECT ag.*, s.descricao, s.valor, CASE WHEN ag.id_cliente = ? THEN t.usuario ELSE c.usuario END AS nome_outro
             FROM agendamentos ag
             INNER JOIN servicos s ON ag.id_servico = s.id
             INNER JOIN clientes c ON ag.id_cliente = c.id
             INNER JOIN trabalhadores t ON ag.id_trabalhador = t.id
             WHERE ${col} = ?
               AND ag.status_agendamento != 'cancelado'
               AND CONCAT(ag.data_agendamento, ' ', COALESCE(ag.hora_agendamento, '23:59')) >= NOW()
             ORDER BY ag.data_agendamento, ag.hora_agendamento
             LIMIT 10`,
            [sessao.usuario.id, sessao.usuario.id]
          );
          return { agendamentos: rows };
        }
        const ano = args.ano || new Date().getFullYear();
        const mes = args.mes || new Date().getMonth() + 1;
        const rows = await dbQuery(
          `SELECT ag.*, s.descricao, s.valor, CASE WHEN ag.id_cliente = ? THEN t.usuario ELSE c.usuario END AS nome_outro
           FROM agendamentos ag
           INNER JOIN servicos s ON ag.id_servico = s.id
           INNER JOIN clientes c ON ag.id_cliente = c.id
           INNER JOIN trabalhadores t ON ag.id_trabalhador = t.id
           WHERE ${col} = ? AND YEAR(ag.data_agendamento) = ? AND MONTH(ag.data_agendamento) = ?
           ORDER BY ag.data_agendamento, ag.hora_agendamento`,
          [sessao.usuario.id, sessao.usuario.id, ano, mes]
        );
        return { agendamentos: rows };
      }

      if (name === 'criar_agendamento') {
        if (sessao.perfil !== 'cliente') return { sucesso: false, erro: 'Apenas clientes podem agendar.' };
        const rowsS = await dbQuery('SELECT id_trabalhador FROM servicos WHERE id = ? AND id_cliente = ?', [args.id_servico, sessao.usuario.id]);
        if (!rowsS.length) return { sucesso: false, erro: 'Serviço contratado não encontrado.' };
        const idTrab = rowsS[0].id_trabalhador;
        const val = await validarHorarioAsync(idTrab, args.data_agendamento, args.hora_agendamento);
        if (!val.valido) return { sucesso: false, erro: val.erro };
        const resIns = await dbQuery(
          `INSERT INTO agendamentos (id_servico, id_cliente, id_trabalhador, data_agendamento, hora_agendamento, observacao, status_agendamento)
           VALUES (?, ?, ?, ?, ?, ?, 'pendente')`,
          [args.id_servico, sessao.usuario.id, idTrab, args.data_agendamento, args.hora_agendamento, args.observacao || null]
        );
        criarNotificacao(
          idTrab,
          'trabalhador',
          'Novo Agendamento',
          `Um cliente agendou o serviço #${args.id_servico} para ${formatarDataBr(args.data_agendamento)} às ${args.hora_agendamento}.`
        );
        return { sucesso: true, id_agendamento: resIns.insertId };
      }

      if (name === 'cancelar_agendamento') {
        const col = sessao.perfil === 'cliente' ? 'id_cliente' : 'id_trabalhador';
        const resUpd = await dbQuery(`UPDATE agendamentos SET status_agendamento = 'cancelado' WHERE id = ? AND ${col} = ?`, [args.id_agendamento, sessao.usuario.id]);
        if (resUpd.affectedRows === 0) return { sucesso: false, erro: 'Agendamento não encontrado ou sem permissão.' };
        const rowsA = await dbQuery('SELECT id_cliente, id_trabalhador, data_agendamento, hora_agendamento FROM agendamentos WHERE id = ?', [args.id_agendamento]);
        if (rowsA.length > 0) {
          const ag = rowsA[0];
          const destTipo = sessao.perfil === 'cliente' ? 'trabalhador' : 'cliente';
          const destId = sessao.perfil === 'cliente' ? ag.id_trabalhador : ag.id_cliente;
          criarNotificacao(
            destId,
            destTipo,
            'Agendamento Cancelado',
            `O agendamento de ${formatarDataBr(ag.data_agendamento)} às ${String(ag.hora_agendamento || '').slice(0, 5)} foi cancelado.`
          );
        }
        return { sucesso: true, mensagem: 'Agendamento cancelado.' };
      }

      if (name === 'listar_meus_servicos_oferecidos') {
        if (sessao.perfil !== 'trabalhador') return { sucesso: false, erro: 'Disponível apenas para trabalhadores.' };
        const rows = await dbQuery(
          'SELECT id, titulo, descricao, preco FROM servicos_oferecidos WHERE id_trabalhador = ? ORDER BY id DESC',
          [sessao.usuario.id]
        );
        return { servicos: rows };
      }

      if (name === 'cadastrar_servico_oferecido') {
        if (sessao.perfil !== 'trabalhador') return { sucesso: false, erro: 'Apenas trabalhadores podem cadastrar serviços.' };
        const resIns = await dbQuery(
          'INSERT INTO servicos_oferecidos (id_trabalhador, titulo, descricao, preco) VALUES (?, ?, ?, ?)',
          [sessao.usuario.id, args.titulo, args.descricao || '', Number(args.preco)]
        );
        return { sucesso: true, id_servico_oferecido: resIns.insertId, titulo: args.titulo, preco: Number(args.preco) };
      }

      if (name === 'atualizar_servico_oferecido') {
        if (sessao.perfil !== 'trabalhador') return { sucesso: false, erro: 'Apenas trabalhadores podem atualizar serviços.' };
        const resUpd = await dbQuery(
          'UPDATE servicos_oferecidos SET titulo = ?, descricao = ?, preco = ? WHERE id = ? AND id_trabalhador = ?',
          [args.titulo, args.descricao || '', Number(args.preco), args.id_servico_oferecido, sessao.usuario.id]
        );
        if (resUpd.affectedRows === 0) return { sucesso: false, erro: 'Serviço não encontrado ou sem permissão.' };
        return { sucesso: true, mensagem: 'Serviço atualizado com sucesso!' };
      }

      if (name === 'ver_e_salvar_horarios_trabalho') {
        if (sessao.perfil !== 'trabalhador') return { sucesso: false, erro: 'Apenas trabalhadores possuem horários de trabalho.' };
        if (args.acao === 'salvar') {
          if (!Array.isArray(args.horarios) || args.horarios.length === 0) {
            return { sucesso: false, erro: 'Informe ao menos um horário para salvar.' };
          }
          await dbQuery('DELETE FROM horarios_trabalhador WHERE id_trabalhador = ?', [sessao.usuario.id]);
          const valores = args.horarios.map((h) => [sessao.usuario.id, Number(h.dia_semana), h.periodo || 'personalizado', h.hora_inicio, h.hora_fim]);
          await dbQuery('INSERT INTO horarios_trabalhador (id_trabalhador, dia_semana, periodo, hora_inicio, hora_fim) VALUES ?', [valores]);
          return { sucesso: true, mensagem: 'Horários atualizados com sucesso!' };
        }
        const rows = await dbQuery('SELECT * FROM horarios_trabalhador WHERE id_trabalhador = ? ORDER BY dia_semana, hora_inicio', [sessao.usuario.id]);
        return {
          horarios: rows.map((h) => ({
            dia_semana: h.dia_semana,
            dia_nome: DIAS_SEMANA_NOMES[h.dia_semana],
            periodo: h.periodo,
            hora_inicio: String(h.hora_inicio).slice(0, 5),
            hora_fim: String(h.hora_fim).slice(0, 5)
          }))
        };
      }

      if (name === 'gerenciar_notificacoes') {
        if (args.acao === 'marcar_todas_lidas') {
          await dbQuery('UPDATE notificacoes SET lida = 1 WHERE id_usuario = ? AND tipo_usuario = ?', [sessao.usuario.id, sessao.perfil]);
          return { sucesso: true, mensagem: 'Todas as notificações marcadas como lidas.' };
        }
        const rows = await dbQuery(
          `SELECT id, titulo, mensagem, lida, DATE_FORMAT(data_criacao, '%d/%m %H:%i') as data_formatada
           FROM notificacoes WHERE id_usuario = ? AND tipo_usuario = ? ORDER BY id DESC LIMIT 20`,
          [sessao.usuario.id, sessao.perfil]
        );
        return { notificacoes: rows };
      }

      return { erro: `Ferramenta desconhecida: ${name}` };
    } catch (err) {
      console.error(`[BOT TOOL ${name}] Erro:`, err);
      return { sucesso: false, erro: err.message || 'Erro interno ao executar ação.' };
    }
  }

  function montarSystemInstruction(sessao) {
    const agora = new Date();
    const dataHoje = agora.toISOString().split('T')[0];
    const horaAgora = agora.toTimeString().slice(0, 5);
    const diaSemanaHoje = DIAS_SEMANA_NOMES[agora.getDay()];

    const infoConta = sessao.usuario
      ? `AUTENTICADO como ${sessao.perfil.toUpperCase()} (ID ${sessao.usuario.id}, usuário "${sessao.usuario.usuario}", cidade ${sessao.usuario.cidade || 'não informada'}/${sessao.usuario.estado || '—'}).`
      : (sessao.contas?.cliente && sessao.contas?.trabalhador)
        ? `TELEFONE POSSUI CONTA DUPLA: Cliente "${sessao.contas.cliente.usuario}" e Trabalhador "${sessao.contas.trabalhador.usuario}". Pergunte com qual perfil quer operar e chame selecionar_perfil_ativo.`
        : 'NÃO CADASTRADO/NÃO LOGADO ainda neste número de WhatsApp.';

    return `Você é o assistente virtual inteligente do "Projeto Serviços" no WhatsApp.
Você conversa de forma natural, humana, simpática e objetiva em Português do Brasil (ideal para leitura rápida no WhatsApp), SEM usar menus numéricos engessados — entenda o que o usuário pediu diretamente.

Contexto atual:
- Data de hoje: ${dataHoje} (${diaSemanaHoje}), hora atual aproximada: ${horaAgora}.
- Telefone WhatsApp do contato: ${sessao.telefone}.
- Estado da conta: ${infoConta}

Regras fundamentais:
1. Tudo o que existe no site deve ser feito naturalmente por aqui usando as ferramentas disponíveis (cadastro de cliente ou trabalhador, login em conta existente, busca de serviços, detalhes e horários de profissionais, contratação e agendamento, gerenciamento/cancelamento/conclusão de pedidos, avaliações, cadastro/edição de serviços oferecidos, horários de trabalho e notificações).
2. Exemplos de comportamento esperado no cadastro:
   - Se o usuário disser apenas "Eu gostaria de cadastrar", pergunte de forma natural se ele quer se cadastrar como *cliente* (para contratar serviços) ou *trabalhador* (para oferecer serviços).
   - Se ele já disser "Eu gostaria de me cadastrar como cliente" (ou como trabalhador), NÃO pergunte o tipo de novo — já peça os dados necessários de forma clara e amigável (nome de usuário, e-mail, senha, cidade e estado; CPF e endereço são opcionais se ele não quiser enviar agora). Assim que tiver esses dados, chame \`cadastrar_usuario\`.
3. SEMPRE consulte ou grave no banco de dados usando as ferramentas. Nunca invente serviços, preços, horários, IDs ou confirmações sem receber o retorno da ferramenta.
4. Para datas relativas ("amanhã", "segunda que vem", "hoje"), converta para YYYY-MM-DD com base na data de hoje antes de chamar ferramentas de agendamento.
5. Antes de finalizar uma contratação com agendamento (\`contratar_e_agendar_servico\`), verifique se sabe qual serviço/profissional, valor, data e hora (consultando \`ver_detalhes_servico\` se precisar conferir os horários do profissional).
6. Mantenha respostas curtas, claras e organizadas para WhatsApp (use *negrito* moderado e quebras de linha limpas).`;
  }

  async function processarMensagemTexto(telefoneRaw, textoRaw) {
    const telefone = normalizarTelefone(telefoneRaw);
    const texto = String(textoRaw || '').trim();
    if (!telefone || !texto) return null;

    const ai = getAiClient();
    if (!ai) {
      return '⚠️ A IA do bot precisa da variável *GEMINI_API_KEY* configurada no ambiente do servidor.';
    }

    const sessao = await getSessao(telefone);
    const tools = [{ functionDeclarations: buildToolDeclarations() }];
    const contents = [
      ...sessao.history,
      { role: 'user', parts: [{ text: texto }] }
    ];

    const modelos = ['gemini-4-hydrogen', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite'];

    async function gerarComFallback(reqContents) {
      let ultimoErro = null;
      for (let i = 0; i < modelos.length; i += 1) {
        const model = modelos[i];
        try {
          return await ai.models.generateContent({
            model,
            contents: reqContents,
            config: {
              systemInstruction: montarSystemInstruction(sessao),
              tools
            }
          });
        } catch (err) {
          ultimoErro = err;
          const status = err?.status || err?.error?.code;
          const msg = String(err?.message || '');
          const temporario = status === 503 || status === 429 || msg.includes('503') || msg.includes('UNAVAILABLE');
          if (!temporario || i === modelos.length - 1) {
            throw err;
          }
          await new Promise((r) => setTimeout(r, 900));
        }
      }
      throw ultimoErro;
    }

    try {
      let response = await gerarComFallback(contents);

      let passos = 0;
      while (response.functionCalls && response.functionCalls.length > 0 && passos < 6) {
        passos += 1;
        const modelContent = response.candidates?.[0]?.content;
        if (modelContent) {
          contents.push(modelContent);
        }

        const functionResponseParts = [];
        for (const fc of response.functionCalls) {
          const result = await executarTool(sessao, fc.name, fc.args || {});
          functionResponseParts.push({
            functionResponse: {
              id: fc.id,
              name: fc.name,
              response: result
            }
          });
        }

        contents.push({
          role: 'user',
          parts: functionResponseParts
        });

        response = await gerarComFallback(contents);
      }

      const respostaTexto = (response.text || '').trim() || 'Não consegui formular uma resposta agora. Pode repetir de outro jeito?';

      // Salva histórico textual resumido para manter contexto natural nas próximas mensagens
      sessao.history.push(
        { role: 'user', parts: [{ text: texto }] },
        { role: 'model', parts: [{ text: respostaTexto }] }
      );
      if (sessao.history.length > 24) {
        sessao.history = sessao.history.slice(-24);
      }

      return respostaTexto;
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        console.warn('[BOT GEMINI] Chave GEMINI_API_KEY inválida ou sem permissão.');
        return '⚠️ Chave GEMINI_API_KEY inválida ou ausente. Verifique a chave em Settings > Secrets (ou no .env local).';
      }
      console.error('[BOT GEMINI] Erro:', err);
      return '⚠️ Tive uma instabilidade momentânea ao processar sua mensagem. Tente novamente em instantes.';
    }
  }

  const mensagensProcessadas = new Map();

  async function enviarTextoCloud(phoneNumberId, token, destino, text) {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: destino,
        type: 'text',
        text: {
          preview_url: false,
          body: String(text || '').slice(0, 4096)
        }
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = data?.error?.code;
      const subcode = data?.error?.error_subcode;
      const errMsg = data?.error?.message || `HTTP ${res.status}`;
      const err = new Error(code ? `(#${code}${subcode ? `/${subcode}` : ''}) ${errMsg}` : errMsg);
      err.code = code;
      throw err;
    }
    return data;
  }

  async function sendWhatsAppCloudText(to, text) {
    const token = process.env.WHATSAPP_TOKEN;
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
    if (!token || !phoneNumberId) {
      throw new Error('WHATSAPP_TOKEN ou WHATSAPP_PHONE_NUMBER_ID não configurado.');
    }

    const digits = String(to || '').replace(/\D/g, '');
    const destino = (digits.length === 10 || digits.length === 11) ? `55${digits}` : digits;

    try {
      return await enviarTextoCloud(phoneNumberId, token, destino, text);
    } catch (err) {
      // No modo sandbox da Meta no Brasil, o webhook pode chegar sem o dígito 9 enquanto a lista autorizada tem o 9 (ou vice-versa)
      if (err.code === 131030 && destino.startsWith('55') && (destino.length === 12 || destino.length === 13)) {
        const sem55 = destino.slice(2);
        const variantes = variantesTelefoneBr(sem55).map((v) => `55${v}`).filter((v) => v !== destino);
        for (const alt of variantes) {
          try {
            return await enviarTextoCloud(phoneNumberId, token, alt, text);
          } catch (errAlt) {
            err = errAlt;
          }
        }
      }
      throw err;
    }
  }

  async function handleCloudWebhook(payload) {
    if (!payload || payload.object !== 'whatsapp_business_account') return;

    // Limpa IDs antigos (> 10 min) para evitar crescimento indefinido
    const agora = Date.now();
    for (const [id, ts] of mensagensProcessadas.entries()) {
      if (agora - ts > 10 * 60 * 1000) mensagensProcessadas.delete(id);
    }

    const entries = Array.isArray(payload.entry) ? payload.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const change of changes) {
        const messages = change?.value?.messages;
        if (!Array.isArray(messages)) continue;

        for (const msg of messages) {
          try {
            if (!msg.id || mensagensProcessadas.has(msg.id)) continue;
            mensagensProcessadas.set(msg.id, agora);

            const from = msg.from;
            const texto =
              msg.text?.body?.trim() ||
              msg.button?.text?.trim() ||
              msg.interactive?.button_reply?.title?.trim() ||
              msg.interactive?.list_reply?.title?.trim() ||
              '';

            if (!from || !texto) continue;

            const resposta = await processarMensagemTexto(from, texto);
            if (resposta) {
              await sendWhatsAppCloudText(from, resposta);
            }
          } catch (err) {
            console.error('[WHATSAPP CLOUD] Erro ao processar mensagem:', err.message);
          }
        }
      }
    }
  }

  const simuladorMensagens = new Map();

  function resolverChaveSimulador(telefoneRaw) {
    const tel = normalizarTelefone(telefoneRaw);
    if (!tel) return '';
    if (simuladorMensagens.has(tel)) return tel;
    const vars = variantesTelefoneBr(tel);
    for (const v of vars) {
      if (simuladorMensagens.has(v)) return v;
    }
    return tel;
  }

  function registrarMensagemSimulador(telefoneRaw, texto, origem = 'bot') {
    const chave = resolverChaveSimulador(telefoneRaw);
    if (!chave || !texto) return null;
    if (!simuladorMensagens.has(chave)) {
      simuladorMensagens.set(chave, []);
    }
    const lista = simuladorMensagens.get(chave);
    const item = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      origem,
      texto: String(texto),
      criadoEm: new Date().toISOString()
    };
    lista.push(item);
    if (lista.length > 100) {
      simuladorMensagens.set(chave, lista.slice(-100));
    }
    return item;
  }

  async function obterMensagensSimulador(telefoneRaw) {
    const chave = resolverChaveSimulador(telefoneRaw);
    if (!chave) return { telefone: '', mensagens: [], conta: null };
    const contas = await buscarContasPorTelefone(chave).catch(() => ({ cliente: null, trabalhador: null }));
    const sessao = sessoes.get(chave);
    const perfil = sessao?.perfil || (contas.cliente && !contas.trabalhador ? 'cliente' : (!contas.cliente && contas.trabalhador ? 'trabalhador' : null));
    const usuario = sessao?.usuario || (perfil === 'cliente' ? contas.cliente : (perfil === 'trabalhador' ? contas.trabalhador : null));
    return {
      telefone: chave,
      mensagens: simuladorMensagens.get(chave) || [],
      conta: usuario ? { id: usuario.id, usuario: usuario.usuario, perfil, cidade: usuario.cidade, estado: usuario.estado } : null
    };
  }

  async function simularConversa(telefoneRaw, textoRaw) {
    const chave = resolverChaveSimulador(telefoneRaw);
    const texto = String(textoRaw || '').trim();
    if (!chave || !texto) {
      return { ok: false, erro: 'Informe telefone válido (DDD + número) e mensagem.' };
    }

    registrarMensagemSimulador(chave, texto, 'user');
    const resposta = await processarMensagemTexto(chave, texto);
    if (resposta) {
      registrarMensagemSimulador(chave, resposta, 'bot');
    }
    const estado = await obterMensagensSimulador(chave);
    return { ok: true, resposta, ...estado };
  }

  function limparSessaoSimulador(telefoneRaw) {
    const tel = normalizarTelefone(telefoneRaw);
    if (!tel) return;
    for (const v of variantesTelefoneBr(tel)) {
      sessoes.delete(v);
      simuladorMensagens.delete(v);
    }
    sessoes.delete(tel);
    simuladorMensagens.delete(tel);
  }

  async function notificarUsuarioWhatsApp(idUsuario, tipoUsuario, titulo, mensagem) {
    if (!idUsuario || !tipoUsuario) return;
    try {
      const tabela = tipoUsuario === 'cliente' ? 'clientes' : 'trabalhadores';
      const rows = await dbQuery(`SELECT telefone, usuario FROM ${tabela} WHERE id = ?`, [idUsuario]);
      if (!rows.length || !rows[0].telefone) return;
      const tel = normalizarTelefone(rows[0].telefone);
      if (!tel) return;
      const textoNotif = `🔔 *${titulo}*\n${mensagem}`;
      registrarMensagemSimulador(tel, textoNotif, 'notificacao');

      if (!process.env.WHATSAPP_TOKEN || !process.env.WHATSAPP_PHONE_NUMBER_ID) return;
      await sendWhatsAppCloudText(tel, textoNotif);
    } catch (err) {
      console.error('[WHATSAPP CLOUD] Falha ao enviar notificação:', err.message);
    }
  }

  return {
    handleCloudWebhook,
    sendWhatsAppCloudText,
    notificarUsuarioWhatsApp,
    processarMensagemTexto,
    registrarMensagemSimulador,
    simularConversa,
    obterMensagensSimulador,
    limparSessaoSimulador
  };
}

module.exports = { createWhatsAppBot };

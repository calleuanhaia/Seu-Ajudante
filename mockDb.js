const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, '.data');
const DB_FILE = path.join(DATA_DIR, 'mock-db.json');

// Persistent local fallback database matching database.sql for environments without MySQL
function createMockDb() {
  const demoPasswordHash = bcrypt.hashSync('123456', 10);

  const defaultState = {
    nextId: {
      clientes: 2,
      trabalhadores: 3,
      servicos_oferecidos: 4,
      servicos: 2,
      agendamentos: 2,
      avaliacoes_servicos: 2,
      horarios_trabalhador: 7,
      notificacoes: 2,
      verificacoes_cadastro: 1
    },
    clientes: [
      {
        id: 1,
        usuario: 'cliente_demo',
        email: 'cliente@exemplo.com',
        telefone: '11999990001',
        senha: demoPasswordHash,
        cpf: '11111111111',
        status: 'OFFLINE',
        endereco: 'Av. Paulista, 1000',
        cidade: 'São Paulo',
        estado: 'SP',
        cep: '01310-100',
        latitude: -23.561414,
        longitude: -46.6558819
      }
    ],
    trabalhadores: [
      {
        id: 1,
        usuario: 'carlos_eletricista',
        email: 'carlos@exemplo.com',
        telefone: '11999990002',
        senha: demoPasswordHash,
        cpf: '22222222222',
        status: 'OFFLINE',
        endereco: 'Rua Augusta, 500',
        cidade: 'São Paulo',
        estado: 'SP',
        cep: '01304-000',
        latitude: -23.5535,
        longitude: -46.6505
      },
      {
        id: 2,
        usuario: 'ana_encanadora',
        email: 'ana@exemplo.com',
        telefone: '11999990003',
        senha: demoPasswordHash,
        cpf: '33333333333',
        status: 'OFFLINE',
        endereco: 'Rua Oscar Freire, 200',
        cidade: 'São Paulo',
        estado: 'SP',
        cep: '01426-001',
        latitude: -23.5665,
        longitude: -46.6685
      }
    ],
    servicos_oferecidos: [
      {
        id: 1,
        id_trabalhador: 1,
        titulo: 'Instalação e Reparo Elétrico',
        descricao: 'Troca de tomadas, disjuntores, chuveiros e revisão elétrica residencial.',
        preco: 150.0,
        data_criacao: new Date()
      },
      {
        id: 2,
        id_trabalhador: 2,
        titulo: 'Reparos Hidráulicos Completos',
        descricao: 'Conserto de vazamentos, torneiras, registros e desentupimentos.',
        preco: 120.0,
        data_criacao: new Date()
      },
      {
        id: 3,
        id_trabalhador: 1,
        titulo: 'Instalação de Ar-Condicionado e Iluminação',
        descricao: 'Projeto e instalação de luminárias LED e ponto elétrico dedicado.',
        preco: 220.0,
        data_criacao: new Date()
      }
    ],
    horarios_trabalhador: [
      { id: 1, id_trabalhador: 1, dia_semana: 1, periodo: 'manha', hora_inicio: '08:00:00', hora_fim: '12:00:00' },
      { id: 2, id_trabalhador: 1, dia_semana: 1, periodo: 'tarde', hora_inicio: '13:00:00', hora_fim: '18:00:00' },
      { id: 3, id_trabalhador: 1, dia_semana: 3, periodo: 'manha', hora_inicio: '08:00:00', hora_fim: '12:00:00' },
      { id: 4, id_trabalhador: 1, dia_semana: 5, periodo: 'tarde', hora_inicio: '13:00:00', hora_fim: '18:00:00' },
      { id: 5, id_trabalhador: 2, dia_semana: 2, periodo: 'manha', hora_inicio: '09:00:00', hora_fim: '12:00:00' },
      { id: 6, id_trabalhador: 2, dia_semana: 4, periodo: 'tarde', hora_inicio: '13:00:00', hora_fim: '18:00:00' }
    ],
    servicos: [
      {
        id: 1,
        id_cliente: 1,
        id_trabalhador: 1,
        descricao: 'Instalação e Reparo Elétrico',
        valor: 150.0,
        data_pedido: new Date().toISOString().split('T')[0],
        data_finalizado: null,
        status: 'AGUARDANDO APROVAÇÃO',
        motivo_cancelamento: null,
        cancelado_por: null,
        id_servico_oferecido: 1
      }
    ],
    agendamentos: [
      {
        id: 1,
        id_servico: 1,
        id_cliente: 1,
        id_trabalhador: 1,
        data_agendamento: new Date(Date.now() + 86400000).toISOString().split('T')[0],
        hora_agendamento: '10:00:00',
        observacao: 'Verificar disjuntor da cozinha',
        status_agendamento: 'pendente',
        criado_em: new Date()
      }
    ],
    avaliacoes_servicos: [
      {
        id: 1,
        id_servico: 1,
        id_cliente: 1,
        nota: 5,
        comentario: 'Excelente atendimento, rápido e muito caprichoso!',
        data_avaliacao: new Date()
      }
    ],
    notificacoes: [
      {
        id: 1,
        id_usuario: 1,
        tipo_usuario: 'trabalhador',
        titulo: 'Bem-vindo ao modo demonstração',
        mensagem: 'Banco de dados em memória ativo.',
        data_criacao: new Date(),
        lida: 0
      }
    ],
    verificacoes_cadastro: []
  };

  let state = defaultState;
  try {
    if (fs.existsSync(DB_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
      if (parsed && parsed.nextId && Array.isArray(parsed.clientes)) {
        state = parsed;
      }
    } else {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
    }
  } catch (e) {
    console.warn('[DB] Não foi possível ler/criar persistência local:', e.message);
  }

  function salvarEstado() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DB_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch (e) {
      console.warn('[DB] Erro ao salvar persistência local:', e.message);
    }
  }

  function formatDateBR(d) {
    const dt = d instanceof Date ? d : new Date(d);
    const dd = String(dt.getDate()).padStart(2, '0');
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mi = String(dt.getMinutes()).padStart(2, '0');
    return `${dd}/${mm} ${hh}:${mi}`;
  }

  function execute(sql, params) {
    const s = sql.replace(/\s+/g, ' ').trim();
    const p = Array.isArray(params) ? params : [];

    // 1. verificacoes_cadastro
    if (s.startsWith('DELETE FROM verificacoes_cadastro WHERE verificado = 0 AND expira_em < NOW()')) {
      const now = Date.now();
      state.verificacoes_cadastro = state.verificacoes_cadastro.filter(
        (v) => !(v.verificado === 0 && new Date(v.expira_em).getTime() < now)
      );
      return { affectedRows: 0 };
    }
    if (s.startsWith('DELETE FROM verificacoes_cadastro WHERE destino = ? AND tipo = ? AND verificado = 0')) {
      state.verificacoes_cadastro = state.verificacoes_cadastro.filter(
        (v) => !(v.destino === p[0] && v.tipo === p[1] && v.verificado === 0)
      );
      return { affectedRows: 1 };
    }
    if (s.startsWith('DELETE FROM verificacoes_cadastro WHERE destino = ? AND tipo = ?')) {
      state.verificacoes_cadastro = state.verificacoes_cadastro.filter(
        (v) => !(v.destino === p[0] && v.tipo === p[1])
      );
      return { affectedRows: 1 };
    }
    if (s.startsWith('DELETE FROM verificacoes_cadastro WHERE id = ?')) {
      state.verificacoes_cadastro = state.verificacoes_cadastro.filter((v) => v.id !== Number(p[0]));
      return { affectedRows: 1 };
    }
    if (s.startsWith("DELETE FROM verificacoes_cadastro WHERE (destino = ? AND tipo = 'email') OR (destino = ? AND tipo = 'telefone')")) {
      state.verificacoes_cadastro = state.verificacoes_cadastro.filter(
        (v) => !((v.destino === p[0] && v.tipo === 'email') || (v.destino === p[1] && v.tipo === 'telefone'))
      );
      return { affectedRows: 1 };
    }
    if (s.startsWith('INSERT INTO verificacoes_cadastro')) {
      const tipo = s.includes("'telefone'") ? 'telefone' : 'email';
      const id = state.nextId.verificacoes_cadastro++;
      state.verificacoes_cadastro.push({
        id,
        destino: p[0],
        tipo,
        codigo: p[1],
        verificado: 0,
        tentativas: 0,
        expira_em: new Date(Date.now() + 60 * 1000),
        criado_em: new Date()
      });
      return { insertId: id };
    }
    if (s.startsWith('SELECT * FROM verificacoes_cadastro WHERE destino = ? AND tipo = ?')) {
      const rows = state.verificacoes_cadastro
        .filter((v) => v.destino === p[0] && v.tipo === p[1])
        .sort((a, b) => b.id - a.id)
        .slice(0, 1);
      return rows;
    }
    if (s.startsWith('UPDATE verificacoes_cadastro SET tentativas = tentativas + 1 WHERE id = ?')) {
      const reg = state.verificacoes_cadastro.find((v) => v.id === Number(p[0]));
      if (reg) reg.tentativas += 1;
      return { affectedRows: reg ? 1 : 0 };
    }
    if (s.startsWith('UPDATE verificacoes_cadastro SET verificado = 1 WHERE id = ?')) {
      const reg = state.verificacoes_cadastro.find((v) => v.id === Number(p[0]));
      if (reg) reg.verificado = 1;
      return { affectedRows: reg ? 1 : 0 };
    }
    if (s.startsWith('SELECT tipo FROM verificacoes_cadastro')) {
      const limit = Date.now() - 30 * 60 * 1000;
      return state.verificacoes_cadastro
        .filter(
          (v) =>
            ((v.destino === p[0] && v.tipo === 'email') || (v.destino === p[1] && v.tipo === 'telefone')) &&
            v.verificado === 1 &&
            new Date(v.expira_em).getTime() >= limit
        )
        .map((v) => ({ tipo: v.tipo }));
    }

    // 2. clientes & trabalhadores
    if (s.startsWith('INSERT INTO clientes ') || s.startsWith('INSERT INTO trabalhadores ')) {
      const tabela = s.startsWith('INSERT INTO clientes ') ? 'clientes' : 'trabalhadores';
      const [usuario, email, telefone, senha, cpf, endereco, cidade, estado, cep, latitude, longitude] = p;
      const dup = state[tabela].some(
        (u) => (email && u.email === email) || (telefone && u.telefone === telefone) || (cpf && u.cpf === cpf)
      );
      if (dup) {
        const err = new Error('Duplicate entry');
        err.code = 'ER_DUP_ENTRY';
        throw err;
      }
      const id = state.nextId[tabela]++;
      state[tabela].push({
        id,
        usuario,
        email,
        telefone,
        senha,
        cpf,
        status: 'OFFLINE',
        endereco,
        cidade,
        estado,
        cep,
        latitude,
        longitude
      });
      return { insertId: id };
    }
    if (s.startsWith('SELECT * FROM clientes WHERE usuario = ? OR email = ?')) {
      return state.clientes.filter((u) => u.usuario === p[0] || u.email === p[1]);
    }
    if (s.startsWith('SELECT * FROM trabalhadores WHERE usuario = ? OR email = ?')) {
      return state.trabalhadores.filter((u) => u.usuario === p[0] || u.email === p[1]);
    }
    if (s.includes('FROM clientes WHERE telefone IN (')) {
      const lista = Array.isArray(p[0]) ? p[0] : p;
      return state.clientes.filter((u) => lista.includes(u.telefone));
    }
    if (s.includes('FROM trabalhadores WHERE telefone IN (')) {
      const lista = Array.isArray(p[0]) ? p[0] : p;
      return state.trabalhadores.filter((u) => lista.includes(u.telefone));
    }
    if (s.includes('FROM clientes WHERE telefone = ?')) {
      return state.clientes.filter((u) => u.telefone === p[0]);
    }
    if (s.includes('FROM trabalhadores WHERE telefone = ?')) {
      return state.trabalhadores.filter((u) => u.telefone === p[0]);
    }
    if (s.startsWith('UPDATE clientes SET telefone = ? WHERE id = ?')) {
      const u = state.clientes.find((x) => x.id === Number(p[1]));
      if (u) u.telefone = p[0];
      return { affectedRows: u ? 1 : 0 };
    }
    if (s.startsWith('UPDATE trabalhadores SET telefone = ? WHERE id = ?')) {
      const u = state.trabalhadores.find((x) => x.id === Number(p[1]));
      if (u) u.telefone = p[0];
      return { affectedRows: u ? 1 : 0 };
    }
    if (s.startsWith('SELECT telefone, usuario FROM clientes WHERE id = ?')) {
      const u = state.clientes.find((x) => x.id === Number(p[0]));
      return u ? [{ telefone: u.telefone, usuario: u.usuario }] : [];
    }
    if (s.startsWith('SELECT telefone, usuario FROM trabalhadores WHERE id = ?')) {
      const u = state.trabalhadores.find((x) => x.id === Number(p[0]));
      return u ? [{ telefone: u.telefone, usuario: u.usuario }] : [];
    }
    if (s.startsWith('SELECT endereco, cidade, estado, cep, latitude, longitude FROM ')) {
      const tabela = s.includes('FROM clientes') ? 'clientes' : 'trabalhadores';
      const user = state[tabela].find((u) => u.id === Number(p[0]));
      return user ? [{
        endereco: user.endereco,
        cidade: user.cidade,
        estado: user.estado,
        cep: user.cep,
        latitude: user.latitude,
        longitude: user.longitude
      }] : [];
    }
    if (s.startsWith('SELECT cidade, estado, latitude, longitude FROM clientes WHERE id = ?')) {
      const user = state.clientes.find((u) => u.id === Number(p[0]));
      return user ? [{
        cidade: user.cidade,
        estado: user.estado,
        latitude: user.latitude,
        longitude: user.longitude
      }] : [];
    }

    // 3. horarios_trabalhador
    if (s.startsWith('INSERT INTO horarios_trabalhador')) {
      const valores = Array.isArray(p[0]) ? p[0] : [];
      for (const row of valores) {
        const [id_trabalhador, dia_semana, periodo, hora_inicio, hora_fim] = row;
        state.horarios_trabalhador.push({
          id: state.nextId.horarios_trabalhador++,
          id_trabalhador: Number(id_trabalhador),
          dia_semana: Number(dia_semana),
          periodo,
          hora_inicio: hora_inicio.length === 5 ? `${hora_inicio}:00` : hora_inicio,
          hora_fim: hora_fim.length === 5 ? `${hora_fim}:00` : hora_fim
        });
      }
      return { affectedRows: valores.length };
    }
    if (s.startsWith('SELECT * FROM horarios_trabalhador WHERE id_trabalhador = ? AND dia_semana = (DAYOFWEEK(?) - 1)')) {
      const idTrab = Number(p[0]);
      const [y, m, d] = String(p[1]).split('-').map(Number);
      const diaSemana = new Date(y, m - 1, d).getDay();
      return state.horarios_trabalhador.filter((h) => h.id_trabalhador === idTrab && h.dia_semana === diaSemana);
    }
    if (s.startsWith('SELECT * FROM horarios_trabalhador WHERE id_trabalhador = ?')) {
      return state.horarios_trabalhador
        .filter((h) => h.id_trabalhador === Number(p[0]))
        .sort((a, b) => a.dia_semana - b.dia_semana || a.hora_inicio.localeCompare(b.hora_inicio));
    }
    if (s.startsWith('DELETE FROM horarios_trabalhador WHERE id_trabalhador = ?')) {
      state.horarios_trabalhador = state.horarios_trabalhador.filter((h) => h.id_trabalhador !== Number(p[0]));
      return { affectedRows: 1 };
    }

    // 4. servicos_oferecidos & avaliacoes_servicos
    if (s.startsWith('INSERT INTO servicos_oferecidos')) {
      const id = state.nextId.servicos_oferecidos++;
      state.servicos_oferecidos.push({
        id,
        id_trabalhador: Number(p[0]),
        titulo: p[1],
        descricao: p[2] || '',
        preco: Number(p[3]),
        data_criacao: new Date()
      });
      return { insertId: id };
    }
    if (s.startsWith('UPDATE servicos_oferecidos SET titulo = ?, descricao = ?, preco = ? WHERE id = ? AND id_trabalhador = ?')) {
      const serv = state.servicos_oferecidos.find(
        (x) => x.id === Number(p[3]) && x.id_trabalhador === Number(p[4])
      );
      if (!serv) return { affectedRows: 0 };
      serv.titulo = p[0];
      serv.descricao = p[1];
      serv.preco = Number(p[2]);
      return { affectedRows: 1 };
    }
    if (s.includes('FROM servicos_oferecidos so') && s.includes('LEFT JOIN avaliacoes_servicos a')) {
      let idx = 0;
      let rows = state.servicos_oferecidos.map((so) => {
        const t = state.trabalhadores.find((tr) => tr.id === so.id_trabalhador) || {};
        const avals = state.avaliacoes_servicos.filter((av) => av.id_servico === so.id);
        const media_nota = avals.length ? avals.reduce((acc, a) => acc + a.nota, 0) / avals.length : null;
        return {
          id: so.id,
          id_trabalhador: so.id_trabalhador,
          titulo: so.titulo,
          descricao: so.descricao,
          preco: so.preco,
          data_criacao: so.data_criacao,
          nome_trabalhador: t.usuario || 'Profissional',
          email_trabalhador: t.email || '',
          telefone_trabalhador: t.telefone || '',
          cidade_trabalhador: t.cidade || '',
          estado_trabalhador: t.estado || '',
          lat_trabalhador: t.latitude,
          lon_trabalhador: t.longitude,
          media_nota
        };
      });
      if (s.includes('LOWER(so.titulo) LIKE ?')) {
        const term = String(p[idx]).replace(/%/g, '').toLowerCase();
        idx += 3;
        rows = rows.filter(
          (r) =>
            (r.titulo || '').toLowerCase().includes(term) ||
            (r.descricao || '').toLowerCase().includes(term) ||
            (r.nome_trabalhador || '').toLowerCase().includes(term)
        );
      }
      if (s.includes('LOWER(t.cidade) LIKE ?')) {
        const cid = String(p[idx++]).replace(/%/g, '').toLowerCase();
        rows = rows.filter((r) => (r.cidade_trabalhador || '').toLowerCase().includes(cid));
      }
      if (s.includes('UPPER(t.estado) = ?')) {
        const est = String(p[idx++]).toUpperCase();
        rows = rows.filter((r) => (r.estado_trabalhador || '').toUpperCase() === est);
      }
      if (s.includes('so.preco <= ?')) {
        const max = Number(p[idx++]);
        rows = rows.filter((r) => Number(r.preco) <= max);
      }
      return rows.sort((a, b) => b.id - a.id);
    }
    if (s.startsWith('SELECT id, titulo, descricao, preco FROM servicos_oferecidos WHERE id_trabalhador = ?')) {
      return state.servicos_oferecidos
        .filter((so) => so.id_trabalhador === Number(p[0]))
        .sort((a, b) => b.id - a.id);
    }
    if (s.includes('FROM servicos_oferecidos so') && s.includes('WHERE so.id = ?')) {
      const so = state.servicos_oferecidos.find((x) => x.id === Number(p[0]));
      if (!so) return [];
      const t = state.trabalhadores.find((tr) => tr.id === so.id_trabalhador) || {};
      return [{
        id: so.id,
        id_trabalhador: so.id_trabalhador,
        titulo: so.titulo,
        descricao: so.descricao,
        preco: so.preco,
        nome_trabalhador: t.usuario || 'Profissional',
        telefone_trabalhador: t.telefone || ''
      }];
    }
    if (s.startsWith('SELECT id_trabalhador, titulo FROM servicos_oferecidos WHERE id = ?')) {
      const so = state.servicos_oferecidos.find((x) => x.id === Number(p[0]));
      return so ? [{ id_trabalhador: so.id_trabalhador, titulo: so.titulo }] : [];
    }
    if (s.includes('FROM servicos_oferecidos so WHERE so.id_trabalhador = ?')) {
      return state.servicos_oferecidos
        .filter((so) => so.id_trabalhador === Number(p[0]))
        .sort((a, b) => b.id - a.id)
        .slice(0, 5)
        .map((so) => ({
          id: so.id,
          titulo: so.titulo,
          preco: so.preco,
          status: 'ativo',
          nome_cliente: 'Sem solicitações'
        }));
    }
    if (s.includes('FROM avaliacoes_servicos a INNER JOIN clientes c')) {
      return state.avaliacoes_servicos
        .filter((a) => a.id_servico === Number(p[0]))
        .sort((a, b) => b.id - a.id)
        .map((a) => {
          const c = state.clientes.find((cl) => cl.id === a.id_cliente) || {};
          return {
            id_cliente: a.id_cliente,
            nota: a.nota,
            comentario: a.comentario,
            data_avaliacao: a.data_avaliacao,
            nome_cliente: c.usuario || 'Cliente'
          };
        });
    }
    if (s.startsWith('SELECT id FROM avaliacoes_servicos WHERE id_servico = ? AND id_cliente = ?')) {
      return state.avaliacoes_servicos
        .filter((a) => a.id_servico === Number(p[0]) && a.id_cliente === Number(p[1]))
        .map((a) => ({ id: a.id }));
    }
    if (s.startsWith('INSERT INTO avaliacoes_servicos')) {
      const id = state.nextId.avaliacoes_servicos++;
      state.avaliacoes_servicos.push({
        id,
        id_servico: Number(p[0]),
        id_cliente: Number(p[1]),
        nota: Number(p[2]),
        comentario: p[3] || '',
        data_avaliacao: new Date()
      });
      return { insertId: id };
    }

    // 5. notificacoes
    if (s.startsWith('INSERT INTO notificacoes')) {
      const id = state.nextId.notificacoes++;
      state.notificacoes.push({
        id,
        id_usuario: Number(p[0]),
        tipo_usuario: p[1],
        titulo: p[2],
        mensagem: p[3],
        data_criacao: new Date(),
        lida: 0
      });
      return { insertId: id };
    }
    if (s.includes('FROM notificacoes WHERE id_usuario = ? AND tipo_usuario = ?')) {
      return state.notificacoes
        .filter((n) => n.id_usuario === Number(p[0]) && n.tipo_usuario === p[1])
        .sort((a, b) => b.id - a.id)
        .slice(0, 20)
        .map((n) => ({
          id: n.id,
          titulo: n.titulo,
          mensagem: n.mensagem,
          lida: n.lida,
          data_formatada: formatDateBR(n.data_criacao)
        }));
    }
    if (s.startsWith('UPDATE notificacoes SET lida = 1 WHERE id_usuario = ? AND tipo_usuario = ?')) {
      state.notificacoes.forEach((n) => {
        if (n.id_usuario === Number(p[0]) && n.tipo_usuario === p[1]) n.lida = 1;
      });
      return { affectedRows: 1 };
    }
    if (s.startsWith('UPDATE notificacoes SET lida = 1 WHERE id = ? AND id_usuario = ? AND tipo_usuario = ?')) {
      const n = state.notificacoes.find(
        (x) => x.id === Number(p[0]) && x.id_usuario === Number(p[1]) && x.tipo_usuario === p[2]
      );
      if (n) n.lida = 1;
      return { affectedRows: n ? 1 : 0 };
    }
    if (s.startsWith('DELETE FROM notificacoes WHERE id_usuario = ? AND tipo_usuario = ? AND lida = 1')) {
      state.notificacoes = state.notificacoes.filter(
        (n) => !(n.id_usuario === Number(p[0]) && n.tipo_usuario === p[1] && n.lida === 1)
      );
      return { affectedRows: 1 };
    }

    // 6. servicos (contratados)
    if (s.includes('FROM servicos s INNER JOIN clientes c')) {
      const isCliente = s.includes('WHERE s.id_cliente = ?');
      return state.servicos
        .filter((sv) => (isCliente ? sv.id_cliente === Number(p[0]) : sv.id_trabalhador === Number(p[0])))
        .sort((a, b) => b.id - a.id)
        .map((sv) => {
          const c = state.clientes.find((cl) => cl.id === sv.id_cliente) || {};
          const t = state.trabalhadores.find((tr) => tr.id === sv.id_trabalhador) || {};
          const ag = state.agendamentos
            .filter((a) => a.id_servico === sv.id && a.status_agendamento !== 'cancelado')
            .sort((a, b) => b.id - a.id)[0];
          return {
            id: sv.id,
            titulo: sv.descricao,
            descricao: sv.descricao,
            valor: sv.valor,
            preco: sv.valor,
            data_pedido: sv.data_pedido,
            data_finalizado: sv.data_finalizado,
            status: sv.status,
            motivo_cancelamento: sv.motivo_cancelamento,
            cancelado_por: sv.cancelado_por,
            nome_cliente: c.usuario || 'Cliente',
            nome_trabalhador: t.usuario || 'Trabalhador',
            data_agendamento: ag ? ag.data_agendamento : null,
            hora_agendamento: ag ? ag.hora_agendamento : null,
            status_agendamento: ag ? ag.status_agendamento : null
          };
        });
    }
    if (s.startsWith('UPDATE servicos SET status = ?')) {
      const isCliente = s.includes('id_cliente = ?');
      const sv = state.servicos.find(
        (x) => x.id === Number(p[3]) && (isCliente ? x.id_cliente : x.id_trabalhador) === Number(p[4])
      );
      if (!sv) return { affectedRows: 0 };
      sv.status = p[0];
      sv.data_finalizado = s.includes('data_finalizado = NOW()') ? new Date().toISOString().split('T')[0] : null;
      sv.motivo_cancelamento = p[1];
      sv.cancelado_por = p[2];
      return { affectedRows: 1 };
    }
    if (s.startsWith('SELECT id_cliente, id_trabalhador FROM servicos WHERE id = ?')) {
      const sv = state.servicos.find((x) => x.id === Number(p[0]));
      return sv ? [{ id_cliente: sv.id_cliente, id_trabalhador: sv.id_trabalhador }] : [];
    }
    if (s.startsWith('SELECT id_trabalhador FROM servicos WHERE id = ? AND id_cliente = ?')) {
      const sv = state.servicos.find((x) => x.id === Number(p[0]) && x.id_cliente === Number(p[1]));
      return sv ? [{ id_trabalhador: sv.id_trabalhador }] : [];
    }
    if (s.startsWith('INSERT INTO servicos (')) {
      const id = state.nextId.servicos++;
      state.servicos.push({
        id,
        id_cliente: Number(p[0]),
        id_trabalhador: Number(p[1]),
        descricao: p[2],
        valor: Number(p[3]),
        data_pedido: new Date().toISOString().split('T')[0],
        data_finalizado: null,
        status: 'AGUARDANDO APROVAÇÃO',
        motivo_cancelamento: null,
        cancelado_por: null,
        id_servico_oferecido: null
      });
      return { insertId: id };
    }

    // 7. agendamentos
    if (s.startsWith("UPDATE agendamentos SET status_agendamento = 'cancelado' WHERE id_servico = ?")) {
      state.agendamentos.forEach((a) => {
        if (a.id_servico === Number(p[0])) a.status_agendamento = 'cancelado';
      });
      return { affectedRows: 1 };
    }
    if (s.startsWith("UPDATE agendamentos SET status_agendamento = 'confirmado' WHERE id_servico = ?")) {
      state.agendamentos.forEach((a) => {
        if (a.id_servico === Number(p[0]) && a.status_agendamento === 'pendente') a.status_agendamento = 'confirmado';
      });
      return { affectedRows: 1 };
    }
    if (s.startsWith('INSERT INTO agendamentos')) {
      const id = state.nextId.agendamentos++;
      state.agendamentos.push({
        id,
        id_servico: Number(p[0]),
        id_cliente: Number(p[1]),
        id_trabalhador: Number(p[2]),
        data_agendamento: p[3],
        hora_agendamento: p[4],
        observacao: p[5] || null,
        status_agendamento: 'pendente',
        criado_em: new Date()
      });
      return { insertId: id };
    }
    if (s.includes('FROM agendamentos ag') && s.includes('YEAR(ag.data_agendamento) = ?')) {
      const isCliente = s.includes('WHERE ag.id_cliente = ?');
      const userId = Number(p[1]);
      const ano = Number(p[2]);
      const mes = Number(p[3]);
      return state.agendamentos
        .filter((ag) => {
          const matchesUser = isCliente ? ag.id_cliente === userId : ag.id_trabalhador === userId;
          const [y, m] = String(ag.data_agendamento).split('-').map(Number);
          return matchesUser && y === ano && m === mes;
        })
        .sort((a, b) => a.data_agendamento.localeCompare(b.data_agendamento) || a.hora_agendamento.localeCompare(b.hora_agendamento))
        .map((ag) => {
          const sv = state.servicos.find((x) => x.id === ag.id_servico) || {};
          const c = state.clientes.find((x) => x.id === ag.id_cliente) || {};
          const t = state.trabalhadores.find((x) => x.id === ag.id_trabalhador) || {};
          return {
            ...ag,
            descricao: sv.descricao || '',
            valor: sv.valor || 0,
            nome_outro: ag.id_cliente === Number(p[0]) ? t.usuario : c.usuario
          };
        });
    }
    if (s.includes('FROM agendamentos ag') && s.includes('LIMIT 10')) {
      const isCliente = s.includes('WHERE ag.id_cliente = ?');
      const userId = Number(p[1]);
      const now = new Date();
      return state.agendamentos
        .filter((ag) => {
          const matchesUser = isCliente ? ag.id_cliente === userId : ag.id_trabalhador === userId;
          const dt = new Date(`${ag.data_agendamento}T${ag.hora_agendamento || '23:59'}`);
          return matchesUser && ag.status_agendamento !== 'cancelado' && dt >= now;
        })
        .sort((a, b) => a.data_agendamento.localeCompare(b.data_agendamento) || a.hora_agendamento.localeCompare(b.hora_agendamento))
        .slice(0, 10)
        .map((ag) => {
          const sv = state.servicos.find((x) => x.id === ag.id_servico) || {};
          const c = state.clientes.find((x) => x.id === ag.id_cliente) || {};
          const t = state.trabalhadores.find((x) => x.id === ag.id_trabalhador) || {};
          return {
            ...ag,
            descricao: sv.descricao || '',
            valor: sv.valor || 0,
            nome_outro: ag.id_cliente === Number(p[0]) ? t.usuario : c.usuario
          };
        });
    }
    if (s.startsWith("UPDATE agendamentos SET status_agendamento = 'cancelado' WHERE id = ?")) {
      const isCliente = s.includes('id_cliente = ?');
      const ag = state.agendamentos.find(
        (x) => x.id === Number(p[0]) && (isCliente ? x.id_cliente : x.id_trabalhador) === Number(p[1])
      );
      if (!ag) return { affectedRows: 0 };
      ag.status_agendamento = 'cancelado';
      return { affectedRows: 1 };
    }
    if (s.startsWith('SELECT id_cliente, id_trabalhador, data_agendamento, hora_agendamento FROM agendamentos WHERE id = ?')) {
      const ag = state.agendamentos.find((x) => x.id === Number(p[0]));
      return ag ? [{
        id_cliente: ag.id_cliente,
        id_trabalhador: ag.id_trabalhador,
        data_agendamento: ag.data_agendamento,
        hora_agendamento: ag.hora_agendamento
      }] : [];
    }

    return [];
  }

  return {
    query(sql, paramsOrCb, maybeCb) {
      let params = [];
      let cb = null;
      if (typeof paramsOrCb === 'function') {
        cb = paramsOrCb;
      } else {
        params = paramsOrCb || [];
        cb = typeof maybeCb === 'function' ? maybeCb : null;
      }
      try {
        const sNorm = sql.replace(/\s+/g, ' ').trim();
        const isMutation = /^(INSERT|UPDATE|DELETE)/i.test(sNorm) &&
          !sNorm.startsWith('DELETE FROM verificacoes_cadastro WHERE verificado = 0 AND expira_em < NOW()');
        const result = execute(sql, params);
        if (isMutation) salvarEstado();
        if (cb) cb(null, result);
      } catch (err) {
        if (cb) cb(err);
      }
    }
  };
}

module.exports = { createMockDb };

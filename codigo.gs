const TABELAS = [
  'responsaveis',
  'responsaveis_emails',
  'termos_adesao',
  'criancas',
  'eventos',
  'presenca_espaco_kids'
];

function respostaJSON(obj, statusCode = 200) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getPlanilha() {
  return SpreadsheetApp.getActiveSpreadsheet();
}

function normalizarTexto(texto) {
  return String(texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

function normalizarCPF(cpf) {
  return String(cpf || '').replace(/\D/g, '');
}

function lerAbaComoObjetos(nomeAba) {
  const sheet = getPlanilha().getSheetByName(nomeAba);
  if (!sheet) return [];

  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return [];

  const headers = values[0].map(h => String(h).trim());
  const rows = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row.every(cell => cell === '' || cell === null || cell === undefined)) continue;

    const item = {};
    for (let c = 0; c < headers.length; c++) {
      const chave = headers[c];
      if (!chave) continue;
      let val = row[c];
      if (val instanceof Date) {
        val = val.toISOString();
      }
      item[chave] = val;
    }
    rows.push(item);
  }
  return rows;
}

function proximoId(nomeAba, colunaId) {
  const itens = lerAbaComoObjetos(nomeAba);
  let maxId = 0;
  for (const item of itens) {
    const num = parseInt(item[colunaId], 10);
    if (!isNaN(num) && num > maxId) {
      maxId = num;
    }
  }
  return maxId + 1;
}

function inserirObjetoNaAba(nomeAba, obj) {
  const sheet = getPlanilha().getSheetByName(nomeAba);
  if (!sheet) throw new Error(`Aba "${nomeAba}" não encontrada.`);

  const lastCol = sheet.getLastColumn();
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim());
  const novaLinha = headers.map(h => (obj[h] !== undefined && obj[h] !== null ? obj[h] : ''));

  // Procura a primeira linha realmente em branco a partir da linha 2
  const lastRow = sheet.getLastRow();
  let linhaDestino = lastRow + 1;

  if (lastRow >= 2) {
    const dados = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (let i = 0; i < dados.length; i++) {
      const linhaVazia = dados[i].every(celula => String(celula).trim() === '');
      if (linhaVazia) {
        linhaDestino = i + 2;
        break;
      }
    }
  }

  sheet.getRange(linhaDestino, 1, 1, lastCol).setValues([novaLinha]);
}

function calcularIdadeAppsScript(dataNascimento) {
  if (!dataNascimento) return '-';
  const nasc = new Date(String(dataNascimento).split('T')[0] + 'T00:00:00');
  if (isNaN(nasc.getTime())) return '-';
  const hoje = new Date();
  let idade = hoje.getFullYear() - nasc.getFullYear();
  const m = hoje.getMonth() - nasc.getMonth();
  if (m < 0 || (m === 0 && hoje.getDate() < nasc.getDate())) {
    idade--;
  }
  return idade;
}

function obterTodosDados() {
  const resultado = {};
  for (const nome of TABELAS) {
    resultado[nome] = lerAbaComoObjetos(nome);
  }
  return resultado;
}

function buscarEmergencia(termo) {
  const t = String(termo || '').trim().toLowerCase();
  if (!t) return [];

  const presencas = lerAbaComoObjetos('presenca_espaco_kids').filter(
    p => String(p.status).trim().toUpperCase() === 'PRESENTE'
  );
  const criancas = lerAbaComoObjetos('criancas');
  const responsaveis = lerAbaComoObjetos('responsaveis');

  const mapaCriancas = {};
  for (const c of criancas) mapaCriancas[String(c.id_crianca)] = c;

  const mapaResp = {};
  for (const r of responsaveis) mapaResp[String(r.id_responsavel)] = r;

  return presencas
    .map(p => {
      const c = mapaCriancas[String(p.id_crianca)] || {};
      const r = mapaResp[String(c.id_responsavel_principal)] || {};
      return {
        nome_crianca: c.nome || '',
        idade: calcularIdadeAppsScript(c.data_nascimento),
        tipo_sanguineo: c.tipo_sanguineo || '',
        alergias: c.alergias || '',
        necessidades_especiais: c.necessidades_especiais || '',
        observacoes_medicas: c.observacoes_medicas || '',
        nome_responsavel: r.nome || '',
        parentesco: r.parentesco || '',
        telefone: r.telefone || '',
        pulseira_identificacao: p.pulseira_identificacao || ''
      };
    })
    .filter(item =>
      String(item.nome_crianca).toLowerCase().includes(t) ||
      String(item.pulseira_identificacao).toLowerCase() === t
    );
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'dados';
    if (action === 'emergencia') {
      const termo = (e && e.parameter && e.parameter.termo) || '';
      return respostaJSON(buscarEmergencia(termo));
    }
    return respostaJSON(obterTodosDados());
  } catch (err) {
    return respostaJSON({ erro: err.message || 'Erro ao processar GET.' });
  }
}

function doPost(e) {
  try {
    const raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action;
    const payload = body.payload || {};

    if (action === 'cadastrarResponsavel') {
      const lock = LockService.getScriptLock();
      lock.waitLock(10000);
      try {
        const cpfLimpo = String(payload.cpf || '').trim();
        const cpfDigitos = normalizarCPF(cpfLimpo);
        const nomeNorm = normalizarTexto(payload.nome);

        const responsaveisExistentes = lerAbaComoObjetos('responsaveis');
        const duplicado = responsaveisExistentes.find(r => {
          const cpfExistente = normalizarCPF(r.cpf);
          const nomeExistente = normalizarTexto(r.nome);
          return (cpfDigitos && cpfExistente === cpfDigitos) || (nomeNorm && nomeExistente === nomeNorm);
        });

        if (duplicado) {
          return respostaJSON({ erro: 'Este responsável já está cadastrado no sistema.' });
        }

        const id_responsavel = proximoId('responsaveis', 'id_responsavel');
        inserirObjetoNaAba('responsaveis', {
          id_responsavel,
          nome: String(payload.nome || '').trim(),
          cpf: cpfLimpo,
          telefone: payload.telefone,
          parentesco: payload.parentesco,
          logradouro: payload.logradouro || '',
          numero: payload.numero || '',
          bairro: payload.bairro || '',
          cidade: payload.cidade || '',
          uf: payload.uf || '',
          cep: payload.cep || '',
          criado_em: new Date().toISOString()
        });

        if (Array.isArray(payload.emails)) {
          for (const email of payload.emails) {
            if (!email) continue;
            const id_email = proximoId('responsaveis_emails', 'id_email');
            inserirObjetoNaAba('responsaveis_emails', {
              id_email,
              id_responsavel,
              email
            });
          }
        }

        const id_termo = proximoId('termos_adesao', 'id_termo');
        inserirObjetoNaAba('termos_adesao', {
          id_termo,
          id_responsavel,
          tipo_assinatura: payload.tipo_assinatura,
          hash_assinatura_digital: payload.hash_assinatura_digital || '',
          termo_aceito: payload.termo_aceito ? 1 : 0,
          data_assinatura: new Date().toISOString(),
          ip_assinatura: String(payload.ip_assinatura || 'Não identificado').trim()
        });

        return respostaJSON({ mensagem: 'Responsável, e-mails, termo e IP salvos no Google Sheets!', id_responsavel });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'cadastrarCrianca') {
      const lock = LockService.getScriptLock();
      lock.waitLock(10000);
      try {
        const nomeNorm = normalizarTexto(payload.nome);
        const nascNovo = String(payload.data_nascimento || '').split('T')[0].trim();
        const idRespNovo = Number(payload.id_responsavel_principal);

        const criancasExistentes = lerAbaComoObjetos('criancas');
        const duplicada = criancasExistentes.find(c => {
          const nomeExistente = normalizarTexto(c.nome);
          const nascExistente = String(c.data_nascimento || '').split('T')[0].trim();
          const idRespExistente = Number(c.id_responsavel_principal);
          return nomeNorm && nomeExistente === nomeNorm && (nascExistente === nascNovo || idRespExistente === idRespNovo);
        });

        if (duplicada) {
          return respostaJSON({ erro: 'Esta criança já está cadastrada no sistema.' });
        }

        const id_crianca = proximoId('criancas', 'id_crianca');
        inserirObjetoNaAba('criancas', {
          id_crianca,
          id_responsavel_principal: payload.id_responsavel_principal,
          nome: String(payload.nome || '').trim(),
          data_nascimento: payload.data_nascimento,
          tipo_sanguineo: payload.tipo_sanguineo || '',
          alergias: payload.alergias || '',
          necessidades_especiais: payload.necessidades_especiais || '',
          observacoes_medicas: payload.observacoes_medicas || '',
          criado_em: new Date().toISOString(),
          shalom: payload.shalom || 'Não é do Shalom'
        });
        return respostaJSON({ mensagem: 'Criança cadastrada no Google Sheets!', id_crianca });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'cadastrarEvento') {
      const id_evento = proximoId('eventos', 'id_evento');
      inserirObjetoNaAba('eventos', {
        id_evento,
        nome_evento: payload.nome_evento,
        local: payload.local || '',
        data_inicio: payload.data_inicio,
        data_fim: payload.data_fim
      });
      return respostaJSON({ mensagem: 'Evento criado no Google Sheets!', id_evento });
    }

    if (action === 'registrarCheckin') {
      const lock = LockService.getScriptLock();
      lock.waitLock(10000);
      try {
        const presencas = lerAbaComoObjetos('presenca_espaco_kids');
        const presencaAtiva = presencas.find(
          p =>
            Number(p.id_crianca) === Number(payload.id_crianca) &&
            String(p.status).trim().toUpperCase() === 'PRESENTE'
        );

        if (presencaAtiva) {
          if (Number(presencaAtiva.id_evento) === Number(payload.id_evento)) {
            return respostaJSON({ erro: 'Esta criança já está presente neste evento.' });
          }
          return respostaJSON({ erro: 'A criança ainda está presente em outro evento.' });
        }

        const id_presenca = proximoId('presenca_espaco_kids', 'id_presenca');
        inserirObjetoNaAba('presenca_espaco_kids', {
          id_presenca,
          id_evento: Number(payload.id_evento),
          id_crianca: Number(payload.id_crianca),
          id_responsavel_entrada: Number(payload.id_responsavel_entrada),
          id_responsavel_saida: '',
          data_hora_entrada: new Date().toISOString(),
          data_hora_saida: '',
          status: 'PRESENTE',
          pulseira_identificacao: payload.pulseira_identificacao,
          observacoes_turno: payload.observacoes_turno || ''
        });
        return respostaJSON({ mensagem: 'Check-in registrado no Google Sheets!', id_presenca });
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'confirmarCheckout') {
      const sheet = getPlanilha().getSheetByName('presenca_espaco_kids');
      const values = sheet.getDataRange().getValues();
      const headers = values[0].map(h => String(h).trim());
      const colId = headers.indexOf('id_presenca');
      const colRespSaida = headers.indexOf('id_responsavel_saida');
      const colHoraSaida = headers.indexOf('data_hora_saida');
      const colStatus = headers.indexOf('status');
      const colObs = headers.indexOf('observacoes_turno');

      let encontrou = false;
      for (let i = 1; i < values.length; i++) {
        if (String(values[i][colId]) === String(payload.id_presenca)) {
          const linha = i + 1;
          if (colRespSaida !== -1) sheet.getRange(linha, colRespSaida + 1).setValue(payload.id_responsavel_saida);
          if (colHoraSaida !== -1) sheet.getRange(linha, colHoraSaida + 1).setValue(new Date().toISOString());
          if (colStatus !== -1) sheet.getRange(linha, colStatus + 1).setValue('AUSENTE');
          if (colObs !== -1) sheet.getRange(linha, colObs + 1).setValue(payload.observacoes_turno || '');
          encontrou = true;
          break;
        }
      }

      if (!encontrou) {
        return respostaJSON({ erro: 'Registro de presença não encontrado.' });
      }
      return respostaJSON({ mensagem: 'Check-out registrado no Google Sheets!' });
    }

    return respostaJSON({ erro: 'Ação desconhecida.' });
  } catch (err) {
    return respostaJSON({ erro: err.message || 'Erro ao processar POST.' });
  }
}

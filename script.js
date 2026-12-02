const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbxOm11UQtoFhE1tq_47XJSIkYw_VlgaMaAnW_rWd1UwQwBQpraCacoqOOkVGsXJVwy8NQ/exec';

let db = {
    responsaveis: [],
    responsaveis_emails: [],
    termos_adesao: [],
    criancas: [],
    eventos: [],
    presenca_espaco_kids: []
};

let sqlCount = 0;

// ============================================================================
// NAVEGAÇÃO POR ABAS E NOTIFICAÇÕES
// ============================================================================
function mudarAba(abaId, botaoEl) {
    document.querySelectorAll('.tab-content').forEach(sec => sec.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));

    const abaAlvo = document.getElementById(`aba-${abaId}`);
    if (abaAlvo) abaAlvo.classList.add('active');
    if (botaoEl) botaoEl.classList.add('active');
}

function mostrarToast(mensagem) {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.textContent = mensagem;
    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 3500);
}

// ============================================================================
// UTILITÁRIOS DE FORMATAÇÃO, HASH E CONSOLE SQL
// ============================================================================
function escaparHTML(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
        .replace(/&/g, '&')
        .replace(/</g, '<')
        .replace(/>/g, '>')
        .replace(/"/g, '"')
        .replace(/'/g, ''');
}

function calcularIdade(dataNascimento) {
    if (!dataNascimento) return '-';
    const dataLimpa = String(dataNascimento).split('T')[0];
    const nasc = new Date(dataLimpa + 'T00:00:00');
    if (isNaN(nasc.getTime())) return '-';
    const hoje = new Date();
    let idade = hoje.getFullYear() - nasc.getFullYear();
    const m = hoje.getMonth() - nasc.getMonth();
    if (m < 0 || (m === 0 && hoje.getDate() < nasc.getDate())) {
        idade--;
    }
    return idade;
}

function formatarDataHora(valor) {
    if (!valor) return '-';
    const d = new Date(valor);
    if (isNaN(d.getTime())) return String(valor);
    return d.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

function gerarHashSimulado(base = '') {
    const semente = `${base}-${Date.now()}-${Math.random()}`;
    let hash = '';
    for (let i = 0; i < 64; i++) {
        const charCode = semente.charCodeAt(i % semente.length);
        const val = (charCode * (i + 7) + i * 13) % 16;
        hash += val.toString(16);
    }
    return hash;
}

function registrarLogSQL(operacao, sql) {
    const logEl = document.getElementById('sql-console-log');
    const countEl = document.getElementById('sql-count');
    if (!logEl) return;

    sqlCount++;
    if (countEl) countEl.textContent = sqlCount;

    const entry = document.createElement('div');
    entry.className = 'sql-entry';
    const hora = new Date().toLocaleTimeString('pt-BR');
    entry.innerHTML = `
        <div class="sql-meta">[${hora}] ${escaparHTML(operacao)}</div>
        <div class="sql-code">${escaparHTML(sql)}</div>
    `;
    logEl.prepend(entry);
}

function limparConsoleSQL() {
    const logEl = document.getElementById('sql-console-log');
    const countEl = document.getElementById('sql-count');
    if (logEl) logEl.innerHTML = '';
    sqlCount = 0;
    if (countEl) countEl.textContent = '0';
    mostrarToast('Console SQL limpo.');
}

// ============================================================================
// COMUNICAÇÃO COM O GOOGLE APPS SCRIPT (GOOGLE SHEETS)
// ============================================================================
async function chamarAppsScriptPost(action, payload) {
    // Usa text/plain para evitar preflight CORS bloqueado pelo Google Apps Script
    const res = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload })
    });
    if (!res.ok) {
        throw new Error(`Falha HTTP ${res.status}`);
    }
    return await res.json();
}

async function carregarBancoDoServidor() {
    try {
        const url = `${APPS_SCRIPT_URL}?action=dados&_t=${Date.now()}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error('Resposta inválida do Google Apps Script');
        const data = await res.json();
        if (data.erro) throw new Error(data.erro);

        db = {
            responsaveis: data.responsaveis || [],
            responsaveis_emails: data.responsaveis_emails || [],
            termos_adesao: data.termos_adesao || [],
            criancas: data.criancas || [],
            eventos: data.eventos || [],
            presenca_espaco_kids: data.presenca_espaco_kids || []
        };

        db.criancas.forEach(c => {
            if (c.data_nascimento) {
                c.data_nascimento = String(c.data_nascimento).split('T')[0];
            }
        });

        atualizarTudo();
    } catch (erro) {
        console.error('Erro ao conectar ao Google Apps Script:', erro);
        mostrarToast('Erro ao carregar dados da planilha no Google Drive.');
        atualizarTudo();
    }
}

async function resetarBancoDados() {
    await carregarBancoDoServidor();
    mostrarToast('Dados recarregados da planilha kidsDB.');
}

function exportarDumpSQL() {
    const linhas = [
        '-- Dump SQL gerado pela interface Espaço Kids (kidsDB / Google Sheets)',
        `-- Data: ${new Date().toLocaleString('pt-BR')}`,
        'USE kidsDB;',
        ''
    ];

    db.responsaveis.forEach(r => {
        linhas.push(`INSERT INTO responsaveis (id_responsavel, nome, cpf, telefone, parentesco, logradouro, numero, bairro, cidade, uf, cep) VALUES (${r.id_responsavel}, '${r.nome}', '${r.cpf}', '${r.telefone}', '${r.parentesco}', ${r.logradouro ? `'${r.logradouro}'` : 'NULL'}, ${r.numero ? `'${r.numero}'` : 'NULL'}, ${r.bairro ? `'${r.bairro}'` : 'NULL'}, ${r.cidade ? `'${r.cidade}'` : 'NULL'}, ${r.uf ? `'${r.uf}'` : 'NULL'}, ${r.cep ? `'${r.cep}'` : 'NULL'});`);
    });

    db.responsaveis_emails.forEach(e => {
        linhas.push(`INSERT INTO responsaveis_emails (id_email, id_responsavel, email) VALUES (${e.id_email}, ${e.id_responsavel}, '${e.email}');`);
    });

    db.termos_adesao.forEach(t => {
        linhas.push(`INSERT INTO termos_adesao (id_termo, id_responsavel, tipo_assinatura, hash_assinatura_digital, termo_aceito) VALUES (${t.id_termo}, ${t.id_responsavel}, '${t.tipo_assinatura}', ${t.hash_assinatura_digital ? `'${t.hash_assinatura_digital}'` : 'NULL'}, ${t.termo_aceito ? 1 : 0});`);
    });

    db.criancas.forEach(c => {
        linhas.push(`INSERT INTO criancas (id_crianca, id_responsavel_principal, nome, data_nascimento, tipo_sanguineo, alergias, necessidades_especiais, observacoes_medicas) VALUES (${c.id_crianca}, ${c.id_responsavel_principal}, '${c.nome}', '${c.data_nascimento}', ${c.tipo_sanguineo ? `'${c.tipo_sanguineo}'` : 'NULL'}, ${c.alergias ? `'${c.alergias}'` : 'NULL'}, ${c.necessidades_especiais ? `'${c.necessidades_especiais}'` : 'NULL'}, ${c.observacoes_medicas ? `'${c.observacoes_medicas}'` : 'NULL'});`);
    });

    db.eventos.forEach(ev => {
        linhas.push(`INSERT INTO eventos (id_evento, nome_evento, local, data_inicio, data_fim) VALUES (${ev.id_evento}, '${ev.nome_evento}', ${ev.local ? `'${ev.local}'` : 'NULL'}, '${ev.data_inicio}', '${ev.data_fim}');`);
    });

    db.presenca_espaco_kids.forEach(p => {
        linhas.push(`INSERT INTO presenca_espaco_kids (id_presenca, id_evento, id_crianca, id_responsavel_entrada, id_responsavel_saida, status, pulseira_identificacao, observacoes_turno) VALUES (${p.id_presenca}, ${p.id_evento}, ${p.id_crianca}, ${p.id_responsavel_entrada}, ${p.id_responsavel_saida || 'NULL'}, '${p.status}', '${p.pulseira_identificacao || ''}', ${p.observacoes_turno ? `'${p.observacoes_turno}'` : 'NULL'});`);
    });

    const blob = new Blob([linhas.join('\n')], { type: 'text/sql;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kidsDB_dump_${new Date().toISOString().slice(0, 10)}.sql`;
    a.click();
    URL.revokeObjectURL(url);
    mostrarToast('Dump SQL exportado com sucesso!');
}

// ============================================================================
// ATUALIZAÇÃO DA INTERFACE (INDICADORES, SELECTS E TABELAS)
// ============================================================================
function atualizarTudo() {
    atualizarEstatisticas();
    atualizarSelects();
    renderizarTabelaPresentes(false);
    renderizarTabelaResponsaveis();
    renderizarTabelaCriancas();
    renderizarTabelaEventos();
}

function atualizarEstatisticas() {
    const presentes = db.presenca_espaco_kids.filter(p => String(p.status).toUpperCase() === 'PRESENTE').length;
    document.getElementById('stat-presentes').textContent = presentes;
    document.getElementById('stat-criancas').textContent = db.criancas.length;
    document.getElementById('stat-responsaveis').textContent = db.responsaveis.length;
    document.getElementById('stat-eventos').textContent = db.eventos.length;
}

function atualizarSelects() {
    const preencher = (id, itens, textoPadrao) => {
        const el = document.getElementById(id);
        if (!el) return;
        const valorAtual = el.value;
        el.innerHTML = itens.length
            ? itens.map(i => `<option value="${i.value}">${escaparHTML(i.label)}</option>`).join('')
            : `<option value="">${escaparHTML(textoPadrao)}</option>`;
        if (valorAtual && itens.some(i => String(i.value) === String(valorAtual))) {
            el.value = valorAtual;
        }
    };

    const optsEventos = db.eventos.map(e => ({ value: e.id_evento, label: e.nome_evento }));
    const optsCriancas = db.criancas.map(c => ({ value: c.id_crianca, label: `${c.nome} (${calcularIdade(c.data_nascimento)} anos)` }));
    const optsResponsaveis = db.responsaveis.map(r => ({ value: r.id_responsavel, label: `${r.nome} (${r.parentesco})` }));

    preencher('checkin-evento', optsEventos, 'Nenhum evento cadastrado');
    preencher('filtro-evento-presenca', optsEventos, 'Nenhum evento cadastrado');
    preencher('checkin-crianca', optsCriancas, 'Nenhuma criança cadastrada');
    preencher('checkin-responsavel', optsResponsaveis, 'Nenhum responsável cadastrado');
    preencher('crianca-responsavel', optsResponsaveis, 'Nenhum responsável cadastrado');
    preencher('checkout-responsavel', optsResponsaveis, 'Nenhum responsável cadastrado');

    autoSelecionarResponsavelCheckin();
}

function autoSelecionarResponsavelCheckin() {
    const idCrianca = document.getElementById('checkin-crianca')?.value;
    const selectResp = document.getElementById('checkin-responsavel');
    if (!idCrianca || !selectResp) return;

    const crianca = db.criancas.find(c => String(c.id_crianca) === String(idCrianca));
    if (crianca && crianca.id_responsavel_principal) {
        selectResp.value = crianca.id_responsavel_principal;
    }
}

function renderizarTabelaPresentes(logarSQL = false) {
    const tbody = document.getElementById('tbody-presentes');
    const badge = document.getElementById('badge-total-evento');
    const selectEvento = document.getElementById('filtro-evento-presenca');
    if (!tbody || !selectEvento) return;

    const idEvento = selectEvento.value;
    if (!idEvento) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color: var(--texto-suave);">Selecione ou cadastre um evento para visualizar as crianças presentes.</td></tr>';
        if (badge) badge.textContent = '0 presentes';
        return;
    }

    const presentes = db.presenca_espaco_kids
        .filter(p => String(p.id_evento) === String(idEvento) && String(p.status).toUpperCase() === 'PRESENTE')
        .sort((a, b) => new Date(b.data_hora_entrada) - new Date(a.data_hora_entrada));

    if (badge) {
        badge.textContent = `${presentes.length} ${presentes.length === 1 ? 'presente' : 'presentes'}`;
    }

    if (logarSQL) {
        registrarLogSQL(
            'CONSULTA 2 (Filtro de Frequência)',
            `SELECT c.nome, r.nome, r.telefone, p.pulseira_identificacao, p.data_hora_entrada\nFROM presenca_espaco_kids p\nJOIN criancas c ON p.id_crianca = c.id_crianca\nJOIN responsaveis r ON c.id_responsavel_principal = r.id_responsavel\nWHERE p.id_evento = ${idEvento} AND p.status = 'PRESENTE'\nORDER BY p.data_hora_entrada DESC;`
        );
    }

    if (presentes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color: var(--texto-suave);">Nenhuma criança presente neste evento no momento.</td></tr>';
        return;
    }

    tbody.innerHTML = presentes.map(p => {
        const crianca = db.criancas.find(c => String(c.id_crianca) === String(p.id_crianca)) || {};
        const resp = db.responsaveis.find(r => String(r.id_responsavel) === String(p.id_responsavel_entrada)) || {};
        const alertas = [crianca.alergias, crianca.necessidades_especiais].filter(Boolean).join(' | ');

        return `
            <tr>
                <td><span class="badge badge-laranja">${escaparHTML(p.pulseira_identificacao || '-')}</span></td>
                <td><strong>${escaparHTML(crianca.nome || '-')}</strong> (${calcularIdade(crianca.data_nascimento)} anos)</td>
                <td>${alertas ? `<span class="badge badge-alerta">${escaparHTML(alertas)}</span>` : '<span style="color: var(--texto-suave);">Sem alertas</span>'}</td>
                <td>${escaparHTML(resp.nome || '-')}</td>
                <td>${escaparHTML(resp.telefone || '-')}</td>
                <td>${formatarDataHora(p.data_hora_entrada)}</td>
                <td><button type="button" class="btn btn-outline btn-sm" onclick="abrirModalCheckout('${escaparHTML(p.id_presenca)}')">Check-out</button></td>
            </tr>
        `;
    }).join('');
}

function renderizarTabelaResponsaveis() {
    const tbody = document.getElementById('tbody-responsaveis');
    if (!tbody) return;

    if (db.responsaveis.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color: var(--texto-suave);">Nenhum responsável cadastrado.</td></tr>';
        return;
    }

    tbody.innerHTML = db.responsaveis.map(r => {
        const emails = db.responsaveis_emails
            .filter(e => String(e.id_responsavel) === String(r.id_responsavel))
            .map(e => escaparHTML(e.email))
            .join('<br>');
        const termo = db.termos_adesao.find(t => String(t.id_responsavel) === String(r.id_responsavel));
        const endereco = [r.logradouro, r.numero, r.bairro, r.cidade, r.uf].filter(Boolean).join(', ');

        return `
            <tr>
                <td>#${r.id_responsavel}</td>
                <td><strong>${escaparHTML(r.nome)}</strong><br><small style="color: var(--texto-suave);">${escaparHTML(r.parentesco)}</small></td>
                <td>${escaparHTML(r.cpf)}</td>
                <td>${escaparHTML(r.telefone)}</td>
                <td>${emails || '-'}</td>
                <td>${escaparHTML(endereco || '-')}</td>
                <td>${termo ? `<span class="badge badge-sucesso">${escaparHTML(termo.tipo_assinatura)}</span>` : '<span class="badge badge-alerta">Pendente</span>'}</td>
            </tr>
        `;
    }).join('');
}

function renderizarTabelaCriancas() {
    const tbody = document.getElementById('tbody-criancas');
    if (!tbody) return;

    if (db.criancas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; color: var(--texto-suave);">Nenhuma criança cadastrada.</td></tr>';
        return;
    }

    tbody.innerHTML = db.criancas.map(c => {
        const resp = db.responsaveis.find(r => String(r.id_responsavel) === String(c.id_responsavel_principal));
        const saude = [c.alergias, c.necessidades_especiais, c.observacoes_medicas].filter(Boolean).join(' | ');

        return `
            <tr>
                <td>#${c.id_crianca}</td>
                <td><strong>${escaparHTML(c.nome)}</strong></td>
                <td>${calcularIdade(c.data_nascimento)} anos <small style="color: var(--texto-suave);">(${escaparHTML(c.data_nascimento)})</small></td>
                <td><span class="badge badge-azul">${escaparHTML(c.tipo_sanguineo || 'N/I')}</span></td>
                <td>${resp ? escaparHTML(`${resp.nome} (${resp.parentesco})`) : '-'}</td>
                <td>${saude ? `<span class="badge badge-alerta">${escaparHTML(saude)}</span>` : '<span style="color: var(--texto-suave);">Sem observações</span>'}</td>
            </tr>
        `;
    }).join('');
}

function renderizarTabelaEventos() {
    const tbody = document.getElementById('tbody-eventos');
    if (!tbody) return;

    if (db.eventos.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; color: var(--texto-suave);">Nenhum evento cadastrado.</td></tr>';
        return;
    }

    tbody.innerHTML = db.eventos.map(ev => `
        <tr>
            <td>#${ev.id_evento}</td>
            <td><strong>${escaparHTML(ev.nome_evento)}</strong></td>
            <td>${escaparHTML(ev.local || '-')}</td>
            <td>${formatarDataHora(ev.data_inicio)}</td>
            <td>${formatarDataHora(ev.data_fim)}</td>
        </tr>
    `).join('');
}

// ============================================================================
// BUSCA RÁPIDA DE EMERGÊNCIA (CONSULTA 1)
// ============================================================================
async function executarBuscaEmergencia(logarSQL = false) {
    const input = document.getElementById('busca-emergencia');
    const container = document.getElementById('resultado-emergencia');
    if (!input || !container) return;

    const termo = input.value.trim();
    if (!termo) {
        container.innerHTML = '';
        return;
    }

    if (logarSQL) {
        registrarLogSQL(
            'CONSULTA 1 (Busca Rápida de Emergência)',
            `SELECT c.nome, TIMESTAMPDIFF(YEAR, c.data_nascimento, CURDATE()) AS idade, c.alergias, c.necessidades_especiais, c.observacoes_medicas, r.nome, r.telefone, p.pulseira_identificacao\nFROM presenca_espaco_kids p\nJOIN criancas c ON p.id_crianca = c.id_crianca\nJOIN responsaveis r ON c.id_responsavel_principal = r.id_responsavel\nWHERE (c.nome LIKE '%${termo}%' OR p.pulseira_identificacao = '${termo}') AND p.status = 'PRESENTE';`
        );
    }

    let resultados = [];
    try {
        const res = await fetch(`${APPS_SCRIPT_URL}?action=emergencia&termo=${encodeURIComponent(termo)}&_t=${Date.now()}`);
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data)) resultados = data;
        }
    } catch {
        const t = termo.toLowerCase();
        resultados = db.presenca_espaco_kids
            .filter(p => String(p.status).toUpperCase() === 'PRESENTE')
            .map(p => {
                const c = db.criancas.find(x => String(x.id_crianca) === String(p.id_crianca)) || {};
                const r = db.responsaveis.find(x => String(x.id_responsavel) === String(c.id_responsavel_principal)) || {};
                return {
                    nome_crianca: c.nome,
                    idade: calcularIdade(c.data_nascimento),
                    tipo_sanguineo: c.tipo_sanguineo,
                    alergias: c.alergias,
                    necessidades_especiais: c.necessidades_especiais,
                    observacoes_medicas: c.observacoes_medicas,
                    nome_responsavel: r.nome,
                    parentesco: r.parentesco,
                    telefone: r.telefone,
                    pulseira_identificacao: p.pulseira_identificacao
                };
            })
            .filter(item =>
                (item.nome_crianca || '').toLowerCase().includes(t) ||
                (item.pulseira_identificacao || '').toLowerCase() === t
            );
    }

    if (resultados.length === 0) {
        container.innerHTML = '<p style="color: var(--texto-suave); font-size: 0.9rem;">Nenhuma criança presente encontrada com esse nome ou pulseira.</p>';
        return;
    }

    container.innerHTML = resultados.map(r => `
        <div class="alerta-box">
            <h4>
                <span>${escaparHTML(r.nome_crianca)} (${escaparHTML(r.idade)} anos)</span>
                <span class="badge badge-laranja">${escaparHTML(r.pulseira_identificacao)}</span>
            </h4>
            <div class="alerta-item"><strong>Responsável:</strong> ${escaparHTML(r.nome_responsavel)} (${escaparHTML(r.parentesco || '-')})</div>
            <div class="alerta-item"><strong>Telefone:</strong> ${escaparHTML(r.telefone)}</div>
            <div class="alerta-item"><strong>Tipo Sanguíneo:</strong> ${escaparHTML(r.tipo_sanguineo || 'Não informado')}</div>
            ${r.alergias ? `<div class="alerta-destaque">Alergias: ${escaparHTML(r.alergias)}</div>` : ''}
            ${r.necessidades_especiais ? `<div class="alerta-destaque">Necessidades Especiais: ${escaparHTML(r.necessidades_especiais)}</div>` : ''}
            ${r.observacoes_medicas ? `<div class="alerta-destaque">Obs. Médicas: ${escaparHTML(r.observacoes_medicas)}</div>` : ''}
        </div>
    `).join('');
}

// ============================================================================
// CONTROLES DE FORMULÁRIO (E-MAILS, TERMO E MODAL CHECK-OUT)
// ============================================================================
function adicionarCampoEmail() {
    const lista = document.getElementById('lista-inputs-emails');
    if (!lista) return;

    const row = document.createElement('div');
    row.className = 'email-item-row';
    row.innerHTML = `
        <input type="email" class="input-email-resp" placeholder="outro@email.com" required>
        <button type="button" class="btn btn-outline btn-sm" onclick="this.parentElement.remove()">Remover</button>
    `;
    lista.appendChild(row);
}

function alternarHashTermo() {
    const tipo = document.getElementById('termo-tipo')?.value;
    const grupoHash = document.getElementById('grupo-hash');
    const inputHash = document.getElementById('termo-hash');
    if (!grupoHash || !inputHash) return;

    if (tipo === 'DIGITAL') {
        grupoHash.style.display = 'block';
        const cpf = document.getElementById('resp-cpf')?.value || '';
        inputHash.value = gerarHashSimulado(cpf);
    } else {
        grupoHash.style.display = 'none';
        inputHash.value = '';
    }
}

function abrirModalCheckout(idPresenca) {
    const presenca = db.presenca_espaco_kids.find(p => String(p.id_presenca) === String(idPresenca));
    if (!presenca) return;

    const crianca = db.criancas.find(c => String(c.id_crianca) === String(presenca.id_crianca)) || {};
    document.getElementById('checkout-id-presenca').value = idPresenca;
    document.getElementById('checkout-info-crianca').innerHTML =
        `<strong>Criança:</strong> ${escaparHTML(crianca.nome || '-')} • <strong>Pulseira:</strong> ${escaparHTML(presenca.pulseira_identificacao || '-')}`;
    document.getElementById('checkout-responsavel').value = crianca.id_responsavel_principal || '';
    document.getElementById('checkout-obs').value = '';
    document.getElementById('modal-checkout').classList.add('open');
}

function fecharModalCheckout() {
    document.getElementById('modal-checkout')?.classList.remove('open');
}

// ============================================================================
// OPERAÇÕES CRUD VIA GOOGLE APPS SCRIPT
// ============================================================================
async function cadastrarResponsavel(event) {
    event.preventDefault();
    try {
        const cpf = document.getElementById('resp-cpf').value.trim();
        const emails = Array.from(document.querySelectorAll('.input-email-resp')).map(i => i.value.trim()).filter(Boolean);
        const tipo_assinatura = document.getElementById('termo-tipo').value;
        const hash_assinatura_digital = tipo_assinatura === 'DIGITAL' ? (document.getElementById('termo-hash').value || gerarHashSimulado(cpf)) : null;

        const payload = {
            nome: document.getElementById('resp-nome').value.trim(),
            cpf,
            telefone: document.getElementById('resp-telefone').value.trim(),
            parentesco: document.getElementById('resp-parentesco').value,
            logradouro: document.getElementById('resp-logradouro').value.trim(),
            numero: document.getElementById('resp-numero').value.trim(),
            bairro: document.getElementById('resp-bairro').value.trim(),
            cidade: document.getElementById('resp-cidade').value.trim(),
            uf: document.getElementById('resp-uf').value.trim().toUpperCase(),
            cep: document.getElementById('resp-cep').value.trim(),
            emails,
            tipo_assinatura,
            hash_assinatura_digital,
            termo_aceito: document.getElementById('termo-aceito').checked
        };

        const data = await chamarAppsScriptPost('cadastrarResponsavel', payload);
        if (data.erro) return mostrarToast(data.erro);

        registrarLogSQL(
            'INSERT Responsável + E-mails + Termo',
            `INSERT INTO responsaveis (nome, cpf, telefone, parentesco) VALUES ('${payload.nome}', '${payload.cpf}', '${payload.telefone}', '${payload.parentesco}');`
        );

        document.getElementById('form-responsavel').reset();
        alternarHashTermo();
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (erro) {
        console.error(erro);
        mostrarToast('Erro ao salvar responsável no Google Sheets.');
    }
}

async function cadastrarCrianca(event) {
    event.preventDefault();
    try {
        const payload = {
            id_responsavel_principal: parseInt(document.getElementById('crianca-responsavel').value, 10),
            nome: document.getElementById('crianca-nome').value.trim(),
            data_nascimento: document.getElementById('crianca-nascimento').value,
            tipo_sanguineo: document.getElementById('crianca-sangue').value,
            alergias: document.getElementById('crianca-alergias').value.trim(),
            necessidades_especiais: document.getElementById('crianca-necessidades').value.trim(),
            observacoes_medicas: document.getElementById('crianca-obs').value.trim()
        };

        const data = await chamarAppsScriptPost('cadastrarCrianca', payload);
        if (data.erro) return mostrarToast(data.erro);

        registrarLogSQL(
            'INSERT Criança',
            `INSERT INTO criancas (id_responsavel_principal, nome, data_nascimento, tipo_sanguineo) VALUES (${payload.id_responsavel_principal}, '${payload.nome}', '${payload.data_nascimento}', '${payload.tipo_sanguineo || ''}');`
        );

        document.getElementById('form-crianca').reset();
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (erro) {
        console.error(erro);
        mostrarToast('Erro ao salvar criança no Google Sheets.');
    }
}

async function cadastrarEvento(event) {
    event.preventDefault();
    try {
        const payload = {
            nome_evento: document.getElementById('evento-nome').value.trim(),
            local: document.getElementById('evento-local').value.trim(),
            data_inicio: document.getElementById('evento-inicio').value,
            data_fim: document.getElementById('evento-fim').value
        };

        const data = await chamarAppsScriptPost('cadastrarEvento', payload);
        if (data.erro) return mostrarToast(data.erro);

        registrarLogSQL(
            'INSERT Evento',
            `INSERT INTO eventos (nome_evento, local, data_inicio, data_fim) VALUES ('${payload.nome_evento}', '${payload.local}', '${payload.data_inicio}', '${payload.data_fim}');`
        );

        document.getElementById('form-evento').reset();
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (erro) {
        console.error(erro);
        mostrarToast('Erro ao criar evento no Google Sheets.');
    }
}

async function registrarCheckin(event) {
    event.preventDefault();
    try {
        const payload = {
            id_evento: parseInt(document.getElementById('checkin-evento').value, 10),
            id_crianca: parseInt(document.getElementById('checkin-crianca').value, 10),
            id_responsavel_entrada: parseInt(document.getElementById('checkin-responsavel').value, 10),
            pulseira_identificacao: document.getElementById('checkin-pulseira').value.trim().toUpperCase(),
            observacoes_turno: document.getElementById('checkin-obs').value.trim()
        };

        const data = await chamarAppsScriptPost('registrarCheckin', payload);
        if (data.erro) return mostrarToast(data.erro);

        registrarLogSQL(
            'INSERT Check-in (PRESENTE)',
            `INSERT INTO presenca_espaco_kids (id_evento, id_crianca, id_responsavel_entrada, status, pulseira_identificacao) VALUES (${payload.id_evento}, ${payload.id_crianca}, ${payload.id_responsavel_entrada}, 'PRESENTE', '${payload.pulseira_identificacao}');`
        );

        document.getElementById('checkin-pulseira').value = '';
        document.getElementById('checkin-obs').value = '';
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (erro) {
        console.error(erro);
        mostrarToast('Erro ao registrar check-in no Google Sheets.');
    }
}

async function confirmarCheckout() {
    try {
        const idPresenca = parseInt(document.getElementById('checkout-id-presenca').value, 10);
        const idRespSaida = parseInt(document.getElementById('checkout-responsavel').value, 10);
        const obsSaida = document.getElementById('checkout-obs').value.trim();

        const presenca = db.presenca_espaco_kids.find(p => String(p.id_presenca) === String(idPresenca));
        const obsFinal = obsSaida
            ? (presenca?.observacoes_turno ? `${presenca.observacoes_turno} | Saída: ${obsSaida}` : `Saída: ${obsSaida}`)
            : (presenca?.observacoes_turno || '');

        const data = await chamarAppsScriptPost('confirmarCheckout', {
            id_presenca: idPresenca,
            id_responsavel_saida: idRespSaida,
            observacoes_turno: obsFinal
        });
        if (data.erro) return mostrarToast(data.erro);

        registrarLogSQL(
            'UPDATE Check-out (AUSENTE)',
            `UPDATE presenca_espaco_kids SET id_responsavel_saida = ${idRespSaida}, data_hora_saida = NOW(), status = 'AUSENTE' WHERE id_presenca = ${idPresenca};`
        );

        fecharModalCheckout();
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (erro) {
        console.error(erro);
        mostrarToast('Erro ao registrar check-out no Google Sheets.');
    }
}

// Inicialização da página
window.onload = function () {
    alternarHashTermo();
    carregarBancoDoServidor();
};

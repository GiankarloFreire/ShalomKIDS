const API_URL = 'http://localhost:3000/api';

let db = {
    responsaveis: [],
    responsaveis_emails: [],
    responsaveis_telefones: [],
    termos_adesao: [],
    criancas: [],
    criancas_responsaveis: [],
    eventos: [],
    presenca_espaco_kids: []
};

// ============================================================================
// CAPTURA DE IP DA MÁQUINA NO MOMENTO DA ASSINATURA DO TERMO
// ============================================================================
async function obterIPMaquina() {
    const servicos = [
        'https://api.ipify.org?format=json',
        'https://api64.ipify.org?format=json'
    ];
    for (const url of servicos) {
        try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 3000);
            const res = await fetch(url, { signal: controller.signal });
            clearTimeout(timer);
            if (res.ok) {
                const json = await res.json();
                if (json && json.ip) return String(json.ip).trim();
            }
        } catch (e) {
            // Tenta o próximo serviço caso ocorra timeout ou bloqueio de rede
        }
    }
    return '';
}

// ============================================================================
// NAVEGAÇÃO POR ABAS, MODAIS E NOTIFICAÇÕES
// ============================================================================
function mudarAba(abaId, botaoEl) {
    document.querySelectorAll('.tab-content').forEach(sec => sec.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));

    const abaAlvo = document.getElementById(`aba-${abaId}`);
    if (abaAlvo) abaAlvo.classList.add('active');
    if (botaoEl) botaoEl.classList.add('active');
}

function mostrarToast(mensagem, tipo = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'toast';
    if (tipo === 'erro') {
        toast.style.borderLeftColor = 'var(--vermelho-alerta)';
        toast.style.backgroundColor = '#7f1d1d';
    }
    toast.textContent = mensagem;
    container.appendChild(toast);

    setTimeout(() => {
        toast.remove();
    }, 4500);
}

function exibirAlertaBloqueio(mensagem, titulo = 'Ação Não Permitida') {
    mostrarToast(mensagem, 'erro');
    const modal = document.getElementById('modal-alerta');
    const texto = document.getElementById('modal-alerta-texto');
    const tituloEl = modal?.querySelector('h3');

    if (modal && texto) {
        if (tituloEl) {
            const svg = tituloEl.querySelector('svg');
            tituloEl.innerHTML = '';
            if (svg) tituloEl.appendChild(svg);
            tituloEl.appendChild(document.createTextNode(' ' + titulo));
        }
        texto.textContent = mensagem;
        modal.classList.add('open');
    } else {
        alert(mensagem);
    }
}

function fecharModalAlerta() {
    document.getElementById('modal-alerta')?.classList.remove('open');
}

// ============================================================================
// UTILITÁRIOS DE FORMATAÇÃO, NORMALIZAÇÃO E HASH
// ============================================================================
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

function escaparHTML(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function calcularIdade(dataNascimento) {
    if (!dataNascimento) return '-';
    const nasc = new Date(dataNascimento + 'T00:00:00');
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

// ============================================================================
// CARREGAMENTO DE DADOS DO MYSQL
// ============================================================================
async function carregarBancoDoServidor() {
    try {
        const res = await fetch(`${API_URL}/dados?_t=${Date.now()}`);
        if (!res.ok) throw new Error('Resposta inválida do servidor Node.js');
        const dadosRecebidos = await res.json();

        db.responsaveis = (dadosRecebidos.responsaveis || []).map(r => ({
            ...r,
            id_responsavel: Number(r.id_responsavel),
            cpf: String(r.cpf || ''),
            telefone: String(r.telefone || '')
        }));

        db.responsaveis_emails = (dadosRecebidos.responsaveis_emails || []).map(e => ({
            ...e,
            id_email: Number(e.id_email),
            id_responsavel: Number(e.id_responsavel)
        }));

        db.responsaveis_telefones = (dadosRecebidos.responsaveis_telefones || []).map(t => ({
            ...t,
            id_telefone: Number(t.id_telefone),
            id_responsavel: Number(t.id_responsavel)
        }));

        db.termos_adesao = (dadosRecebidos.termos_adesao || []).map(t => ({
            ...t,
            id_termo: Number(t.id_termo),
            id_responsavel: Number(t.id_responsavel),
            ip_assinatura: t.ip_assinatura || ''
        }));

        db.criancas = (dadosRecebidos.criancas || []).map(c => ({
            ...c,
            id_crianca: Number(c.id_crianca),
            id_responsavel_principal: c.id_responsavel_principal ? Number(c.id_responsavel_principal) : null,
            parentesco: c.parentesco || '',
            data_nascimento: c.data_nascimento ? String(c.data_nascimento).split('T')[0] : '',
            shalom: c.shalom || 'Não é do Shalom'
        }));

        db.criancas_responsaveis = (dadosRecebidos.criancas_responsaveis || []).map(cr => ({
            ...cr,
            id_crianca: Number(cr.id_crianca),
            id_responsavel: Number(cr.id_responsavel),
            is_principal: Boolean(cr.is_principal)
        }));

        db.eventos = (dadosRecebidos.eventos || []).map(ev => ({
            ...ev,
            id_evento: Number(ev.id_evento)
        }));

        db.presenca_espaco_kids = (dadosRecebidos.presenca_espaco_kids || []).map(p => ({
            ...p,
            id_presenca: Number(p.id_presenca),
            id_evento: Number(p.id_evento),
            id_crianca: Number(p.id_crianca),
            id_responsavel_entrada: Number(p.id_responsavel_entrada),
            id_responsavel_saida: p.id_responsavel_saida ? Number(p.id_responsavel_saida) : null,
            status: String(p.status || '').trim().toUpperCase()
        }));

        atualizarTudo();
    } catch (erro) {
        console.error('Erro ao conectar ao servidor Node.js:', erro);
        mostrarToast('Erro ao conectar com o servidor Node.js / MySQL!', 'erro');
        atualizarTudo();
    }
}


function atualizarTudo() {
    atualizarEstatisticas();
    atualizarSelects();
    renderizarTabelaPresentes();
    renderizarTabelaResponsaveis();
    renderizarTabelaCriancas();
    renderizarTabelaEventos();
}

function atualizarEstatisticas() {
    const presentes = db.presenca_espaco_kids.filter(p => p.status === 'PRESENTE').length;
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
    const optsResponsaveis = db.responsaveis.map(r => ({ value: r.id_responsavel, label: r.nome }));

    preencher('checkin-evento', optsEventos, 'Nenhum evento cadastrado');
    preencher('filtro-evento-presenca', optsEventos, 'Nenhum evento cadastrado');
    preencher('checkin-crianca', optsCriancas, 'Nenhuma criança cadastrada');
    preencher('checkin-responsavel', optsResponsaveis, 'Nenhum responsável cadastrado');
    preencher('crianca-responsavel', optsResponsaveis, 'Nenhum responsável cadastrado');
    preencher('checkout-responsavel', optsResponsaveis, 'Nenhum responsável cadastrado');

    autoSelecionarResponsavelCheckin();
}

function autoSelecionarResponsavelCheckin() {
    const idCrianca = Number(document.getElementById('checkin-crianca')?.value);
    const selectResp = document.getElementById('checkin-responsavel');
    if (!idCrianca || !selectResp) return;

    const crianca = db.criancas.find(c => Number(c.id_crianca) === idCrianca);
    if (crianca && crianca.id_responsavel_principal) {
        selectResp.value = crianca.id_responsavel_principal;
    }
}

function renderizarTabelaPresentes() {
    const tbody = document.getElementById('tbody-presentes');
    const badge = document.getElementById('badge-total-evento');
    const selectEvento = document.getElementById('filtro-evento-presenca');
    if (!tbody || !selectEvento) return;

    const idEvento = Number(selectEvento.value);
    if (!idEvento) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color: var(--texto-suave);">Selecione ou cadastre um evento para visualizar as crianças presentes.</td></tr>';
        if (badge) badge.textContent = '0 presentes';
        return;
    }

    const presentes = db.presenca_espaco_kids
        .filter(p => Number(p.id_evento) === idEvento && p.status === 'PRESENTE')
        .sort((a, b) => new Date(b.data_hora_entrada) - new Date(a.data_hora_entrada));

    if (badge) {
        badge.textContent = `${presentes.length} ${presentes.length === 1 ? 'presente' : 'presentes'}`;
    }

    if (presentes.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color: var(--texto-suave);">Nenhuma criança presente neste evento no momento.</td></tr>';
        return;
    }

    tbody.innerHTML = presentes.map(p => {
        const crianca = db.criancas.find(c => Number(c.id_crianca) === Number(p.id_crianca)) || {};
        const resp = db.responsaveis.find(r => Number(r.id_responsavel) === Number(p.id_responsavel_entrada)) || {};
        const alertas = [crianca.alergias, crianca.necessidades_especiais].filter(Boolean).join(' | ');

        return `
            <tr>
                <td><span class="badge badge-laranja">${escaparHTML(p.pulseira_identificacao || '-')}</span></td>
                <td><strong>${escaparHTML(crianca.nome || '-')}</strong> (${calcularIdade(crianca.data_nascimento)} anos)</td>
                <td>${alertas ? `<span class="badge badge-alerta">${escaparHTML(alertas)}</span>` : '<span style="color: var(--texto-suave);">Sem alertas</span>'}</td>
                <td>${escaparHTML(resp.nome || '-')}</td>
                <td>${escaparHTML(resp.telefone || '-')}</td>
                <td>${formatarDataHora(p.data_hora_entrada)}</td>
                <td><button type="button" class="btn btn-outline btn-sm" onclick="abrirModalCheckout(${p.id_presenca})">Check-out</button></td>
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
            .filter(e => Number(e.id_responsavel) === Number(r.id_responsavel))
            .map(e => escaparHTML(e.email))
            .join('<br>');

        const termo = db.termos_adesao.find(t => Number(t.id_responsavel) === Number(r.id_responsavel));
        const endereco = [r.logradouro, r.numero, r.bairro, r.cidade, r.uf].filter(Boolean).join(', ');
        const infoIP = termo && termo.ip_assinatura ? `<br><small style="color: var(--texto-suave); font-family: monospace;">IP: ${escaparHTML(termo.ip_assinatura)}</small>` : '';

        return `
            <tr>
                <td>#${r.id_responsavel}</td>
                <td><strong>${escaparHTML(r.nome)}</strong></td>
                <td>${escaparHTML(r.cpf)}</td>
                <td>${escaparHTML(r.telefone || '-')}</td>
                <td>${emails || '-'}</td>
                <td>${escaparHTML(endereco || '-')}</td>
                <td>${termo ? `<span class="badge badge-sucesso">${escaparHTML(termo.tipo_assinatura)}</span>${infoIP}` : '<span class="badge badge-alerta">Pendente</span>'}</td>
            </tr>
        `;
    }).join('');
}

function renderizarTabelaCriancas() {
    const tbody = document.getElementById('tbody-criancas');
    if (!tbody) return;

    if (db.criancas.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color: var(--texto-suave);">Nenhuma criança cadastrada.</td></tr>';
        return;
    }

    tbody.innerHTML = db.criancas.map(c => {
        const resp = db.responsaveis.find(r => Number(r.id_responsavel) === Number(c.id_responsavel_principal));
        const saude = [c.alergias, c.necessidades_especiais, c.observacoes_medicas].filter(Boolean).join(' | ');
        const ehShalom = c.shalom === 'É do Shalom';
        const badgeShalom = ehShalom
            ? '<span class="badge badge-laranja">É do Shalom</span>'
            : '<span class="badge badge-azul">Não é do Shalom</span>';

        const textoResp = resp
            ? escaparHTML(`${resp.nome}${c.parentesco ? ' (' + c.parentesco + ')' : ''}`)
            : '-';

        return `
            <tr>
                <td>#${c.id_crianca}</td>
                <td><strong>${escaparHTML(c.nome)}</strong></td>
                <td>${calcularIdade(c.data_nascimento)} anos <small style="color: var(--texto-suave);">(${escaparHTML(c.data_nascimento)})</small></td>
                <td><span class="badge badge-azul">${escaparHTML(c.tipo_sanguineo || 'N/I')}</span></td>
                <td>${badgeShalom}</td>
                <td>${textoResp}</td>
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
// BUSCA RÁPIDA DE EMERGÊNCIA
// ============================================================================
async function executarBuscaEmergencia() {
    const input = document.getElementById('busca-emergencia');
    const container = document.getElementById('resultado-emergencia');
    if (!input || !container) return;

    const termo = input.value.trim();
    if (!termo) {
        container.innerHTML = '';
        return;
    }

    let resultados = [];
    try {
        const res = await fetch(`${API_URL}/emergencia?termo=${encodeURIComponent(termo)}`);
        if (res.ok) {
            resultados = await res.json();
        }
    } catch {
        // Fallback local caso o servidor não responda
        const t = termo.toLowerCase();
        resultados = db.presenca_espaco_kids
            .filter(p => p.status === 'PRESENTE')
            .map(p => {
                const c = db.criancas.find(x => Number(x.id_crianca) === Number(p.id_crianca)) || {};
                const r = db.responsaveis.find(x => Number(x.id_responsavel) === Number(c.id_responsavel_principal)) || {};
                return {
                    nome_crianca: c.nome,
                    idade: calcularIdade(c.data_nascimento),
                    tipo_sanguineo: c.tipo_sanguineo,
                    alergias: c.alergias,
                    necessidades_especiais: c.necessidades_especiais,
                    observacoes_medicas: c.observacoes_medicas,
                    nome_responsavel: r.nome,
                    parentesco: c.parentesco,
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
            <div class="alerta-item"><strong>Telefone:</strong> ${escaparHTML(r.telefone || '-')}</div>
            <div class="alerta-item"><strong>Tipo Sanguíneo:</strong> ${escaparHTML(r.tipo_sanguineo || 'Não informado')}</div>
            ${r.alergias ? `<div class="alerta-destaque">Alergias: ${escaparHTML(r.alergias)}</div>` : ''}
            ${r.necessidades_especiais ? `<div class="alerta-destaque">Necessidades Especiais: ${escaparHTML(r.necessidades_especiais)}</div>` : ''}
            ${r.observacoes_medicas ? `<div class="alerta-destaque">Obs. Médicas: ${escaparHTML(r.observacoes_medicas)}</div>` : ''}
        </div>
    `).join('');
}

// ============================================================================
// CONTROLES DE FORMULÁRIO (E-MAILS, TERMO E CHECK-OUT)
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
    const presenca = db.presenca_espaco_kids.find(p => Number(p.id_presenca) === Number(idPresenca));
    if (!presenca) return;
    const crianca = db.criancas.find(c => Number(c.id_crianca) === Number(presenca.id_crianca)) || {};

    document.getElementById('checkout-id-presenca').value = idPresenca;
    document.getElementById('checkout-info-crianca').innerHTML =
        `<strong>Criança:</strong> ${escaparHTML(crianca.nome || '-')} &bull; <strong>Pulseira:</strong> ${escaparHTML(presenca.pulseira_identificacao || '-')}`;
    document.getElementById('checkout-responsavel').value = crianca.id_responsavel_principal || '';
    document.getElementById('checkout-obs').value = '';
    document.getElementById('modal-checkout').classList.add('open');
}

function fecharModalCheckout() {
    document.getElementById('modal-checkout')?.classList.remove('open');
}

// ============================================================================
// OPERAÇÕES CRUD COM A API NODE.JS / MYSQL
// ============================================================================
async function cadastrarResponsavel(event) {
    event.preventDefault();
    const btnSubmit = event.target.querySelector('button[type="submit"]');
    const textoOriginalBtn = btnSubmit ? btnSubmit.textContent : '';
    if (btnSubmit) {
        btnSubmit.disabled = true;
        btnSubmit.textContent = 'Registrando assinatura e salvando...';
    }

    try {
        const nomeDigitado = document.getElementById('resp-nome').value.trim();
        const cpf = document.getElementById('resp-cpf').value.trim();
        const cpfDigitos = normalizarCPF(cpf);
        const nomeNorm = normalizarTexto(nomeDigitado);

        // Verifica duplicidade localmente antes de enviar ao MySQL
        const respDuplicado = db.responsaveis.find(r => {
            const cpfExistente = normalizarCPF(r.cpf);
            const nomeExistente = normalizarTexto(r.nome);
            return (cpfDigitos && cpfExistente === cpfDigitos) || (nomeNorm && nomeExistente === nomeNorm);
        });

        if (respDuplicado) {
            exibirAlertaBloqueio('Este responsável já está cadastrado no sistema.', 'Cadastro Duplicado');
            return;
        }

        // Captura o IP público (se disponível; caso contrário o server.js usa o IP da requisição)
        const ipMaquina = await obterIPMaquina();

        const emails = Array.from(document.querySelectorAll('.input-email-resp'))
            .map(i => i.value.trim())
            .filter(Boolean);

        const tipo_assinatura = document.getElementById('termo-tipo').value;
        const hash_assinatura_digital = tipo_assinatura === 'DIGITAL'
            ? (document.getElementById('termo-hash').value || gerarHashSimulado(cpf))
            : null;

        const payload = {
            nome: nomeDigitado,
            cpf,
            telefone: document.getElementById('resp-telefone').value.trim(),
            logradouro: document.getElementById('resp-logradouro').value.trim(),
            numero: document.getElementById('resp-numero').value.trim(),
            bairro: document.getElementById('resp-bairro').value.trim(),
            cidade: document.getElementById('resp-cidade').value.trim(),
            uf: document.getElementById('resp-uf').value.trim().toUpperCase(),
            cep: document.getElementById('resp-cep').value.trim(),
            emails,
            tipo_assinatura,
            hash_assinatura_digital,
            termo_aceito: document.getElementById('termo-aceito').checked,
            ip_assinatura: ipMaquina
        };

        const res = await fetch(`${API_URL}/responsaveis`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.erro || 'Erro ao cadastrar responsável.');
        }

        document.getElementById('form-responsavel').reset();
        alternarHashTermo();
        mostrarToast(ipMaquina ? `${data.mensagem} (IP: ${ipMaquina})` : data.mensagem);
        await carregarBancoDoServidor();
    } catch (err) {
        exibirAlertaBloqueio(err.message, 'Cadastro Não Permitido');
    } finally {
        if (btnSubmit) {
            btnSubmit.disabled = false;
            btnSubmit.textContent = textoOriginalBtn;
        }
    }
}

async function cadastrarCrianca(event) {
    event.preventDefault();
    const btnSubmit = event.target.querySelector('button[type="submit"]');
    if (btnSubmit) btnSubmit.disabled = true;

    try {
        const idResp = Number(document.getElementById('crianca-responsavel').value);
        const parentesco = document.getElementById('crianca-parentesco').value;
        const nomeDigitado = document.getElementById('crianca-nome').value.trim();
        const dataNasc = document.getElementById('crianca-nascimento').value;
        const nomeNorm = normalizarTexto(nomeDigitado);

        // Verifica duplicidade localmente antes de enviar ao MySQL
        const criancaDuplicada = db.criancas.find(c => {
            const nomeExistente = normalizarTexto(c.nome);
            const nascExistente = String(c.data_nascimento || '').trim();
            const idRespExistente = Number(c.id_responsavel_principal);
            return nomeNorm && nomeExistente === nomeNorm && (nascExistente === dataNasc || idRespExistente === idResp);
        });

        if (criancaDuplicada) {
            exibirAlertaBloqueio('Esta criança já está cadastrada no sistema.', 'Cadastro Duplicado');
            return;
        }

        const payload = {
            id_responsavel_principal: idResp,
            parentesco,
            nome: nomeDigitado,
            data_nascimento: dataNasc,
            tipo_sanguineo: document.getElementById('crianca-sangue').value,
            shalom: document.getElementById('crianca-shalom').value,
            alergias: document.getElementById('crianca-alergias').value.trim(),
            necessidades_especiais: document.getElementById('crianca-necessidades').value.trim(),
            observacoes_medicas: document.getElementById('crianca-obs').value.trim()
        };

        const res = await fetch(`${API_URL}/criancas`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.erro || 'Erro ao cadastrar criança.');
        }

        document.getElementById('form-crianca').reset();
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (err) {
        exibirAlertaBloqueio(err.message, 'Cadastro Não Permitido');
    } finally {
        if (btnSubmit) btnSubmit.disabled = false;
    }
}

async function cadastrarEvento(event) {
    event.preventDefault();
    const btnSubmit = event.target.querySelector('button[type="submit"]');
    if (btnSubmit) btnSubmit.disabled = true;

    try {
        const payload = {
            nome_evento: document.getElementById('evento-nome').value.trim(),
            local: document.getElementById('evento-local').value.trim(),
            data_inicio: document.getElementById('evento-inicio').value,
            data_fim: document.getElementById('evento-fim').value
        };

        const res = await fetch(`${API_URL}/eventos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.erro || 'Erro ao cadastrar evento.');
        }

        document.getElementById('form-evento').reset();
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (err) {
        mostrarToast(err.message, 'erro');
    } finally {
        if (btnSubmit) btnSubmit.disabled = false;
    }
}

async function registrarCheckin(event) {
    event.preventDefault();
    const btnSubmit = event.target.querySelector('button[type="submit"]');
    if (btnSubmit) btnSubmit.disabled = true;

    try {
        const idEvento = Number(document.getElementById('checkin-evento').value);
        const idCrianca = Number(document.getElementById('checkin-crianca').value);

        // Verifica localmente antes de enviar ao MySQL
        const presencaAtiva = db.presenca_espaco_kids.find(
            p => Number(p.id_crianca) === idCrianca && String(p.status).trim().toUpperCase() === 'PRESENTE'
        );

        if (presencaAtiva) {
            if (Number(presencaAtiva.id_evento) === idEvento) {
                exibirAlertaBloqueio('Esta criança já está presente neste evento.', 'Check-in Não Permitido');
            } else {
                const eventoAtivo = db.eventos.find(ev => Number(ev.id_evento) === Number(presencaAtiva.id_evento));
                const nomeEvento = eventoAtivo ? ` (${eventoAtivo.nome_evento})` : '';
                exibirAlertaBloqueio(`A criança ainda está presente em outro evento${nomeEvento}.`, 'Check-in Não Permitido');
            }
            return;
        }

        const payload = {
            id_evento: idEvento,
            id_crianca: idCrianca,
            id_responsavel_entrada: Number(document.getElementById('checkin-responsavel').value),
            pulseira_identificacao: document.getElementById('checkin-pulseira').value.trim().toUpperCase(),
            observacoes_turno: document.getElementById('checkin-obs').value.trim()
        };

        const res = await fetch(`${API_URL}/checkin`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.erro || 'Erro ao registrar check-in.');
        }

        document.getElementById('checkin-pulseira').value = '';
        document.getElementById('checkin-obs').value = '';
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (err) {
        exibirAlertaBloqueio(err.message, 'Check-in Não Permitido');
    } finally {
        if (btnSubmit) btnSubmit.disabled = false;
    }
}

async function confirmarCheckout() {
    try {
        const idPresenca = Number(document.getElementById('checkout-id-presenca').value);
        const idRespSaida = Number(document.getElementById('checkout-responsavel').value);
        const obsSaida = document.getElementById('checkout-obs').value.trim();

        const presenca = db.presenca_espaco_kids.find(p => Number(p.id_presenca) === idPresenca);
        const obsFinal = obsSaida
            ? (presenca.observacoes_turno ? `${presenca.observacoes_turno} | Saída: ${obsSaida}` : `Saída: ${obsSaida}`)
            : presenca.observacoes_turno;

        const res = await fetch(`${API_URL}/checkout/${idPresenca}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id_responsavel_saida: idRespSaida,
                observacoes_turno: obsFinal
            })
        });

        const data = await res.json();
        if (!res.ok) {
            throw new Error(data.erro || 'Erro ao registrar check-out.');
        }

        fecharModalCheckout();
        mostrarToast(data.mensagem);
        await carregarBancoDoServidor();
    } catch (err) {
        mostrarToast(err.message, 'erro');
    }
}

// Inicialização da página
window.onload = function () {
    alternarHashTermo();
    carregarBancoDoServidor();
};

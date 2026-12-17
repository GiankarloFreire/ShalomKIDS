const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // Serve index.html, style.css e script.js

// Configuração da conexão com o MySQL (kidsDB)
const pool = mysql.createPool({
    host: 'localhost',
    user: 'root',          // Altere para seu usuário do MySQL
    password: '',          // Altere para sua senha do MySQL
    database: 'kidsDB',
    waitForConnections: true,
    connectionLimit: 10
});

// ============================================================================
// FUNÇÕES AUXILIARES DE NORMALIZAÇÃO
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

// Função auxiliar para transformar texto "amendoim, lactose" em array ["amendoim", "lactose"]
function extrairLista(valor) {
    if (Array.isArray(valor)) {
        return valor.map(v => String(v || '').trim()).filter(Boolean);
    }
    if (!valor) return [];
    return String(valor)
        .split(/[,;\n]+/)
        .map(v => v.trim())
        .filter(Boolean);
}

// ============================================================================
// ROTA PARA CARREGAR TODOS OS DADOS INICIAIS DA INTERFACE
// ============================================================================
app.get('/api/dados', async (req, res) => {
    try {
        // Monta responsáveis já trazendo endereço (3FN) e telefones (1FN)
        const [responsaveis] = await pool.query(`
            SELECT 
                r.id_responsavel,
                r.nome,
                r.cpf,
                GROUP_CONCAT(DISTINCT rt.telefone SEPARATOR ' | ') AS telefone,
                cp.logradouro,
                r.numero,
                r.complemento,
                cp.bairro,
                ci.nome_cidade AS cidade,
                ci.uf,
                r.cep,
                r.criado_em
            FROM responsaveis r
            LEFT JOIN ceps cp ON r.cep = cp.cep
            LEFT JOIN cidades ci ON cp.id_cidade = ci.id_cidade
            LEFT JOIN responsaveis_telefones rt ON r.id_responsavel = rt.id_responsavel
            GROUP BY 
                r.id_responsavel, r.nome, r.cpf, cp.logradouro, r.numero, 
                r.complemento, cp.bairro, ci.nome_cidade, ci.uf, r.cep, r.criado_em
        `);

        const [responsaveis_emails] = await pool.query('SELECT * FROM responsaveis_emails');
        const [responsaveis_telefones] = await pool.query('SELECT * FROM responsaveis_telefones');
        const [termos_adesao] = await pool.query('SELECT * FROM termos_adesao');

        // Monta crianças já trazendo responsável principal, alergias e necessidades
        const [criancas] = await pool.query(`
            SELECT 
                c.id_crianca,
                cr.id_responsavel AS id_responsavel_principal,
                cr.parentesco,
                c.nome,
                c.data_nascimento,
                c.tipo_sanguineo,
                COALESCE(GROUP_CONCAT(DISTINCT a.descricao SEPARATOR ', '), '') AS alergias,
                COALESCE(GROUP_CONCAT(DISTINCT ne.descricao SEPARATOR ', '), '') AS necessidades_especiais,
                c.observacoes_medicas,
                c.shalom,
                c.criado_em
            FROM criancas c
            LEFT JOIN criancas_responsaveis cr 
                ON c.id_crianca = cr.id_crianca AND cr.is_principal = TRUE
            LEFT JOIN criancas_alergias ca ON c.id_crianca = ca.id_crianca
            LEFT JOIN alergias a ON ca.id_alergia = a.id_alergia
            LEFT JOIN criancas_necessidades cn ON c.id_crianca = cn.id_crianca
            LEFT JOIN necessidades_especiais ne ON cn.id_necessidade = ne.id_necessidade
            GROUP BY 
                c.id_crianca, cr.id_responsavel, cr.parentesco, c.nome, 
                c.data_nascimento, c.tipo_sanguineo, c.observacoes_medicas, 
                c.shalom, c.criado_em
        `);

        const [criancas_responsaveis] = await pool.query('SELECT * FROM criancas_responsaveis');
        const [eventos] = await pool.query('SELECT * FROM eventos');
        const [presenca_espaco_kids] = await pool.query('SELECT * FROM presenca_espaco_kids');

        res.json({
            responsaveis,
            responsaveis_emails,
            responsaveis_telefones,
            termos_adesao,
            criancas,
            criancas_responsaveis,
            eventos,
            presenca_espaco_kids
        });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao buscar dados do banco kidsDB.' });
    }
});

// ============================================================================
//  CADASTRAR RESPONSÁVEL + ENDEREÇO + TELEFONES/E-MAILS + TERMO
// ============================================================================
app.post('/api/responsaveis', async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const {
            nome, cpf, telefone, telefones,
            logradouro, numero, complemento, bairro, cidade, uf, cep,
            emails, tipo_assinatura, hash_assinatura_digital, termo_aceito,
            ip_assinatura
        } = req.body;

        const cpfLimpo = String(cpf || '').trim();
        const cpfDigitos = normalizarCPF(cpfLimpo);
        const nomeNorm = normalizarTexto(nome);

        // Verifica duplicidade por CPF ou Nome Normalizado
        const [responsaveisExistentes] = await conn.query('SELECT id_responsavel, nome, cpf FROM responsaveis');
        const duplicado = responsaveisExistentes.find(r => {
            const cpfExistente = normalizarCPF(r.cpf);
            const nomeExistente = normalizarTexto(r.nome);
            return (cpfDigitos && cpfExistente === cpfDigitos) || (nomeNorm && nomeExistente === nomeNorm);
        });

        if (duplicado) {
            await conn.rollback();
            return res.status(400).json({ erro: 'Este responsável já está cadastrado no sistema.' });
        }

        //  Tratar Endereço (estados -> cidades -> ceps)
        let cepFinal = null;
        if (cep && String(cep).trim()) {
            cepFinal = String(cep).trim();
            const ufFinal = String(uf || 'XX').trim().toUpperCase().slice(0, 2);
            const cidadeFinal = String(cidade || 'Não informada').trim();
            const bairroFinal = String(bairro || 'Não informado').trim();
            const logradouroFinal = String(logradouro || 'Não informado').trim();

            //  Estado
            await conn.query(
                'INSERT IGNORE INTO estados (uf, nome_estado) VALUES (?, ?)',
                [ufFinal, ufFinal]
            );

            //  Cidade
            const [cidadeRows] = await conn.query(
                'SELECT id_cidade FROM cidades WHERE nome_cidade = ? AND uf = ? LIMIT 1',
                [cidadeFinal, ufFinal]
            );
            let id_cidade;
            if (cidadeRows.length > 0) {
                id_cidade = cidadeRows[0].id_cidade;
            } else {
                const [resCidade] = await conn.query(
                    'INSERT INTO cidades (nome_cidade, uf) VALUES (?, ?)',
                    [cidadeFinal, ufFinal]
                );
                id_cidade = resCidade.insertId;
            }

            //  CEP
            await conn.query(
                `INSERT IGNORE INTO ceps (cep, logradouro, bairro, id_cidade)
                 VALUES (?, ?, ?, ?)`,
                [cepFinal, logradouroFinal, bairroFinal, id_cidade]
            );
        }

        //  Inserir Responsável
        const [resultResp] = await conn.query(
            `INSERT INTO responsaveis (nome, cpf, cep, numero, complemento)
             VALUES (?, ?, ?, ?, ?)`,
            [
                String(nome || '').trim(),
                cpfLimpo,
                cepFinal,
                numero || '',
                complemento || ''
            ]
        );
        const id_responsavel = resultResp.insertId;

        // Inserir Telefones  — aceita tanto "telefone" único quanto o array "telefones"
        const listaTelefones = Array.isArray(telefones) && telefones.length > 0
            ? telefones
            : extrairLista(telefone);

        for (const tel of listaTelefones) {
            if (!tel || !String(tel).trim()) continue;
            await conn.query(
                `INSERT INTO responsaveis_telefones (id_responsavel, telefone, tipo)
                 VALUES (?, ?, 'CELULAR')`,
                [id_responsavel, String(tel).trim()]
            );
        }

        // Inserir E-mails 
        if (Array.isArray(emails)) {
            for (const email of emails) {
                if (!email || !String(email).trim()) continue;
                await conn.query(
                    'INSERT INTO responsaveis_emails (id_responsavel, email) VALUES (?, ?)',
                    [id_responsavel, String(email).trim()]
                );
            }
        }

        //  Captura IP enviado pelo front-end ou extrai da requisição HTTP
        const ipReal = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
        const ipFinal = String(ip_assinatura || ipReal || 'Não identificado').trim();

        // Inserir Termo de Adesão com IP
        await conn.query(
            `INSERT INTO termos_adesao (id_responsavel, tipo_assinatura, hash_assinatura_digital, termo_aceito, ip_assinatura)
             VALUES (?, ?, ?, ?, ?)`,
            [id_responsavel, tipo_assinatura, hash_assinatura_digital || '', termo_aceito ? 1 : 0, ipFinal]
        );

        await conn.commit();
        res.status(201).json({ mensagem: 'Responsável, contatos, endereço, termo e IP salvos no MySQL!', id_responsavel });
    } catch (erro) {
        await conn.rollback();
        console.error(erro);
        if (erro.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ erro: 'Este responsável já está cadastrado no sistema.' });
        }
        res.status(500).json({ erro: 'Erro ao cadastrar responsável.' });
    } finally {
        conn.release();
    }
});

// ============================================================================
// CADASTRAR CRIANÇA + VÍNCULO (3FN) + ALERGIAS E NECESSIDADES 
// ============================================================================
app.post('/api/criancas', async (req, res) => {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();

        const {
            id_responsavel_principal, parentesco, nome, data_nascimento,
            tipo_sanguineo, alergias, necessidades_especiais, observacoes_medicas,
            shalom
        } = req.body;

        const nomeNorm = normalizarTexto(nome);
        const nascNovo = String(data_nascimento || '').split('T')[0].trim();
        const idRespNovo = Number(id_responsavel_principal);

        // Verifica duplicidade via tabela criancas_responsaveis
        const [criancasExistentes] = await conn.query(`
            SELECT c.id_crianca, c.nome, c.data_nascimento, cr.id_responsavel AS id_responsavel_principal
            FROM criancas c
            LEFT JOIN criancas_responsaveis cr 
                ON c.id_crianca = cr.id_crianca AND cr.is_principal = TRUE
        `);

        const duplicada = criancasExistentes.find(c => {
            const nomeExistente = normalizarTexto(c.nome);
            const nascExistente = c.data_nascimento instanceof Date
                ? c.data_nascimento.toISOString().split('T')[0]
                : String(c.data_nascimento || '').split('T')[0].trim();
            const idRespExistente = Number(c.id_responsavel_principal);

            return nomeNorm && nomeExistente === nomeNorm && (nascExistente === nascNovo || idRespExistente === idRespNovo);
        });

        if (duplicada) {
            await conn.rollback();
            return res.status(400).json({ erro: 'Esta criança já está cadastrada no sistema.' });
        }

        //  Inserir Criança
        const [result] = await conn.query(
            `INSERT INTO criancas (nome, data_nascimento, tipo_sanguineo, observacoes_medicas, shalom)
             VALUES (?, ?, ?, ?, ?)`,
            [
                String(nome || '').trim(),
                nascNovo,
                tipo_sanguineo || '',
                observacoes_medicas || '',
                shalom || 'Não é do Shalom'
            ]
        );
        const id_crianca = result.insertId;

        // Vincular Responsável Principal em criancas_responsaveis 
        if (idRespNovo) {
            await conn.query(
                `INSERT INTO criancas_responsaveis (id_crianca, id_responsavel, parentesco, is_principal)
                 VALUES (?, ?, ?, TRUE)`,
                [id_crianca, idRespNovo, String(parentesco || 'Responsável').trim()]
            );
        }

        //  Inserir Alergias 
        const listaAlergias = extrairLista(alergias);
        for (const desc of listaAlergias) {
            if (normalizarTexto(desc) === 'nenhuma') continue;
            await conn.query('INSERT IGNORE INTO alergias (descricao) VALUES (?)', [desc]);
            const [rowsAl] = await conn.query('SELECT id_alergia FROM alergias WHERE descricao = ? LIMIT 1', [desc]);
            if (rowsAl.length > 0) {
                await conn.query(
                    'INSERT IGNORE INTO criancas_alergias (id_crianca, id_alergia) VALUES (?, ?)',
                    [id_crianca, rowsAl[0].id_alergia]
                );
            }
        }

        //  Inserir Necessidades Especiais 
        const listaNecessidades = extrairLista(necessidades_especiais);
        for (const desc of listaNecessidades) {
            if (normalizarTexto(desc) === 'nenhuma') continue;
            await conn.query('INSERT IGNORE INTO necessidades_especiais (descricao) VALUES (?)', [desc]);
            const [rowsNe] = await conn.query('SELECT id_necessidade FROM necessidades_especiais WHERE descricao = ? LIMIT 1', [desc]);
            if (rowsNe.length > 0) {
                await conn.query(
                    'INSERT IGNORE INTO criancas_necessidades (id_crianca, id_necessidade) VALUES (?, ?)',
                    [id_crianca, rowsNe[0].id_necessidade]
                );
            }
        }

        await conn.commit();
        res.status(201).json({ mensagem: 'Criança cadastrada no MySQL!', id_crianca });
    } catch (erro) {
        await conn.rollback();
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao cadastrar criança.' });
    } finally {
        conn.release();
    }
});

// ============================================================================
// CADASTRAR EVENTO
// ============================================================================
app.post('/api/eventos', async (req, res) => {
    try {
        const { nome_evento, local, data_inicio, data_fim } = req.body;

        const [result] = await pool.query(
            `INSERT INTO eventos (nome_evento, local, data_inicio, data_fim)
             VALUES (?, ?, ?, ?)`,
            [nome_evento, local || '', data_inicio, data_fim]
        );

        res.status(201).json({ mensagem: 'Evento criado no MySQL!', id_evento: result.insertId });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao cadastrar evento.' });
    }
});

// ============================================================================
//  CHECK-IN (ENTRADA NO ESPAÇO KIDS - BLOQUEIA PRESENÇA SIMULTÂNEA)
// ============================================================================
app.post('/api/checkin', async (req, res) => {
    try {
        const { id_evento, id_crianca, id_responsavel_entrada, pulseira_identificacao, observacoes_turno } = req.body;

        const [presencasAtivas] = await pool.query(
            `SELECT id_presenca, id_evento FROM presenca_espaco_kids 
             WHERE id_crianca = ? AND UPPER(TRIM(status)) = 'PRESENTE'`,
            [Number(id_crianca)]
        );

        if (presencasAtivas.length > 0) {
            const mesmaSala = presencasAtivas.some(p => Number(p.id_evento) === Number(id_evento));
            if (mesmaSala) {
                return res.status(400).json({ erro: 'Esta criança já está presente neste evento.' });
            }
            return res.status(400).json({ erro: 'A criança ainda está presente em outro evento.' });
        }

        const [result] = await pool.query(
            `INSERT INTO presenca_espaco_kids (id_evento, id_crianca, id_responsavel_entrada, status, pulseira_identificacao, observacoes_turno)
             VALUES (?, ?, ?, 'PRESENTE', ?, ?)`,
            [
                Number(id_evento),
                Number(id_crianca),
                Number(id_responsavel_entrada),
                pulseira_identificacao,
                observacoes_turno || ''
            ]
        );

        res.status(201).json({ mensagem: 'Check-in registrado com sucesso!', id_presenca: result.insertId });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao registrar check-in.' });
    }
});

// ============================================================================
//  CHECK-OUT (SAÍDA DO ESPAÇO KIDS)
// ============================================================================
app.put('/api/checkout/:id_presenca', async (req, res) => {
    try {
        const { id_presenca } = req.params;
        const { id_responsavel_saida, observacoes_turno } = req.body;

        const [result] = await pool.query(
            `UPDATE presenca_espaco_kids
             SET id_responsavel_saida = ?,
                 data_hora_saida = NOW(),
                 status = 'AUSENTE',
                 observacoes_turno = ?
             WHERE id_presenca = ?`,
            [id_responsavel_saida, observacoes_turno || '', id_presenca]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ erro: 'Registro de presença não encontrado.' });
        }

        res.json({ mensagem: 'Check-out registrado com sucesso!' });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro ao registrar check-out.' });
    }
});

// ============================================================================
//  CONSULTA 1: BUSCA RÁPIDA DE EMERGÊNCIA
// ============================================================================
app.get('/api/emergencia', async (req, res) => {
    try {
        const termo = String(req.query.termo || '').trim();
        if (!termo) return res.json([]);

        const [rows] = await pool.query(
            `SELECT 
                c.nome AS nome_crianca,
                TIMESTAMPDIFF(YEAR, c.data_nascimento, CURDATE()) AS idade,
                c.tipo_sanguineo,
                COALESCE(GROUP_CONCAT(DISTINCT a.descricao SEPARATOR ', '), 'Nenhuma') AS alergias,
                COALESCE(GROUP_CONCAT(DISTINCT ne.descricao SEPARATOR ', '), 'Nenhuma') AS necessidades_especiais,
                c.observacoes_medicas,
                r.nome AS nome_responsavel,
                cr.parentesco,
                GROUP_CONCAT(DISTINCT rt.telefone SEPARATOR ' | ') AS telefone,
                p.pulseira_identificacao
            FROM presenca_espaco_kids p
            INNER JOIN criancas c ON p.id_crianca = c.id_crianca
            INNER JOIN criancas_responsaveis cr 
                ON c.id_crianca = cr.id_crianca AND cr.is_principal = TRUE
            INNER JOIN responsaveis r ON cr.id_responsavel = r.id_responsavel
            LEFT JOIN responsaveis_telefones rt ON r.id_responsavel = rt.id_responsavel
            LEFT JOIN criancas_alergias ca ON c.id_crianca = ca.id_crianca
            LEFT JOIN alergias a ON ca.id_alergia = a.id_alergia
            LEFT JOIN criancas_necessidades cn ON c.id_crianca = cn.id_crianca
            LEFT JOIN necessidades_especiais ne ON cn.id_necessidade = ne.id_necessidade
            WHERE (c.nome LIKE ? OR p.pulseira_identificacao = ?)
              AND UPPER(TRIM(p.status)) = 'PRESENTE'
            GROUP BY 
                p.id_presenca, c.nome, c.data_nascimento, c.tipo_sanguineo, 
                c.observacoes_medicas, r.nome, cr.parentesco, p.pulseira_identificacao`,
            [`%${termo}%`, termo]
        );
        res.json(rows);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ erro: 'Erro na consulta de emergência.' });
    }
});

const PORT = 3000;
app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
});

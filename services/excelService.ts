
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { User, ChecklistItem, ChecklistLog, MeetingLog, LineStopData, ChecklistData, ScrapData, PreparationLog } from '../types';
import { getLogs, getLogsByWeekSyncStrict } from './storageService';
import { getAllUsers } from './authService';
import { getMaterials } from './scrapService';
import { apiFetch } from '../services/networkConfig';

const getWeekNumber = (d: Date) => {
    d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7));
    var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    var weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
    return weekNo;
}

export const exportEmployeeTemplate = async (rolesList: any[] = []) => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Cadastro');

    sheet.columns = [
        { header: 'Matrícula', key: 'matricula', width: 15 },
        { header: 'Nome', key: 'nome', width: 30 },
        { header: 'Função', key: 'funcao', width: 25 },
        { header: 'Turno', key: 'turno', width: 15 },
        { header: 'Líder', key: 'lider', width: 25 },
        { header: 'Setor', key: 'setor', width: 20 },
        { header: 'IDL-ST', key: 'idlst', width: 15 },
        { header: 'Tipo', key: 'tipo', width: 15 }
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    headerRow.alignment = { horizontal: 'center' };

    const gabarito = workbook.addWorksheet('Gabarito');
    gabarito.columns = [
        { header: 'Funções (CARGOS)', key: 'roles', width: 30 },
        { header: 'Setores', key: 'sectors', width: 20 },
        { header: 'Turnos', key: 'shifts', width: 15 },
        { header: 'IDL-ST', key: 'idlst', width: 15 },
        { header: 'Tipo', key: 'type', width: 15 },
    ];
    gabarito.getRow(1).font = { bold: true };

    const sectors = ['PRODUÇÃO', 'LOGISTICA', 'ASG', 'AGP', 'MANUTENÇÃO', 'RETRABALHO', 'QUALIDADE', 'QUALIDADE PQC', 'QUALIDADE RMA', 'QUALIDADE IQC', 'QUALIDADE OQC', 'REPARO', 'PCP'];
    const shifts = ['1º TURNO', '2º TURNO'];
    const idlsts = ['DIRETO', 'INDIRETO'];
    const types = ['EFETIVO', 'TEMPORARIO', 'APRENDIZ', 'ESTAGIARIO', 'GRAVIDA', 'LICENÇA INSS', 'PCD'];
    const roles = rolesList.map(r => r.name || r.id);

    const maxRows = Math.max(roles.length, sectors.length, shifts.length, idlsts.length, types.length);

    for (let i = 0; i < maxRows; i++) {
        gabarito.addRow({
            roles: roles[i] || '',
            sectors: sectors[i] || '',
            shifts: shifts[i] || '',
            idlst: idlsts[i] || '',
            type: types[i] || ''
        });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, 'Template_Cadastro_Funcionarios.xlsx');
};

export const exportEmployeeListForManagers = async (employees: any[], label?: string) => {
    const getShiftPriority = (shift: string) => {
        const s = String(shift || '').trim();
        if (s.includes('1')) return 0;
        if (s.includes('2')) return 1;
        return 2;
    };

    const sorted = [...employees].sort((a, b) => {
        const shiftDiff = getShiftPriority(a.shift) - getShiftPriority(b.shift);
        if (shiftDiff !== 0) return shiftDiff;
        const roleDiff = String(a.role || '').localeCompare(String(b.role || ''), 'pt-BR', { sensitivity: 'base' });
        if (roleDiff !== 0) return roleDiff;
        return String(a.fullName || '').localeCompare(String(b.fullName || ''), 'pt-BR', { sensitivity: 'base' });
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Colaboradores');

    sheet.columns = [
        { header: 'Matrícula', key: 'matricula', width: 15 },
        { header: 'Nome', key: 'nome', width: 30 },
        { header: 'Função', key: 'funcao', width: 25 },
        { header: 'Turno', key: 'turno', width: 15 },
        { header: 'Líder', key: 'lider', width: 25 },
        { header: 'Setor', key: 'setor', width: 20 },
        { header: 'IDL-ST', key: 'idlst', width: 15 },
        { header: 'Tipo', key: 'tipo', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
    ];

    const headerRow = sheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7C3AED' } };
    headerRow.alignment = { horizontal: 'center', vertical: 'middle' };
    headerRow.height = 20;
    headerRow.eachCell(cell => {
        cell.border = {
            top: { style: 'thin' }, left: { style: 'thin' },
            bottom: { style: 'thin' }, right: { style: 'thin' }
        };
    });

    const borderStyle: Partial<ExcelJS.Borders> = {
        top: { style: 'thin' }, left: { style: 'thin' },
        bottom: { style: 'thin' }, right: { style: 'thin' }
    };

    sorted.forEach((emp, idx) => {
        const dataRow = sheet.addRow({
            matricula: emp.matricula || '',
            nome: emp.fullName || '',
            funcao: emp.role || '',
            turno: emp.shift || '',
            lider: emp.superiorId || '',
            setor: emp.sector || '',
            idlst: emp.idlSt || '',
            tipo: emp.type || '',
            status: emp.status || '',
        });
        dataRow.fill = {
            type: 'pattern', pattern: 'solid',
            fgColor: { argb: idx % 2 === 0 ? 'FFFAFAFA' : 'FFFFFFFF' }
        };
        for (let col = 1; col <= 9; col++) {
            dataRow.getCell(col).border = borderStyle;
        }
    });

    const fileName = label ? `Lista_Colaboradores_${label}.xlsx` : 'Lista_Colaboradores.xlsx';
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, fileName);
};

const loadTemplate = async (): Promise<ExcelJS.Workbook> => {
    const workbook = new ExcelJS.Workbook();
    try {
        const response = await fetch('/template_checklist.xlsx');
        if (!response.ok) throw new Error(`Template fetch status: ${response.status}`);
        const buffer = await response.arrayBuffer();
        await workbook.xlsx.load(buffer);
    } catch (e) {
        console.warn("Template não encontrado. Criando nova planilha em memória.", e);
        workbook.addWorksheet('Checklist');
    }
    return workbook;
};

const getChecklistItemsFromLog = (log: ChecklistLog | undefined, currentItems: ChecklistItem[]): ChecklistItem[] => {
    // Prioriza o snapshot salvo no log para manter histórico fiel
    if (log && log.itemsSnapshot && log.itemsSnapshot.length > 0) {
        return log.itemsSnapshot;
    }
    return currentItems;
}

// Utilitário para garantir mesclagem sem erro
const forceMerge = (sheet: ExcelJS.Worksheet, range: string) => {
    try {
        sheet.unMergeCells(range);
    } catch (e) { }
    try {
        sheet.mergeCells(range);
    } catch (e) { console.warn('Merge error', range); }
};

export const createExcelBuffer = async (
    lineName: string,
    shiftName: string,
    dateObj: Date,
    items: ChecklistItem[],
    allLogs: ChecklistLog[],
    allUsers: User[]
) => {
    console.log("Iniciando geração do Excel...");
    const workbook = await loadTemplate();
    let worksheet = workbook.worksheets[0];
    if (!worksheet) worksheet = workbook.addWorksheet('Checklist');

    // --- CONFIGURAÇÃO DE COLUNAS (Layout Fixo) ---
    worksheet.getColumn('A').width = 5;  // ID
    worksheet.getColumn('B').width = 15; // Categoria
    worksheet.getColumn('C').width = 10; // Texto
    worksheet.getColumn('D').width = 10; // Texto
    worksheet.getColumn('E').width = 10; // Texto
    worksheet.getColumn('F').width = 21; // Imagem Ref (Ajustado para 21 conforme solicitado)
    // Dias da semana
    ['G', 'H', 'I', 'J', 'K', 'L'].forEach(col => worksheet.getColumn(col).width = 8);

    // --- DADOS DA SEMANA ---
    // Busca logs filtrados rigorosamente
    const weeklyLogs = getLogsByWeekSyncStrict(allLogs, dateObj, lineName, shiftName, allUsers);

    // Mapa: '2023-10-25' => Log
    const logsByDateMap: { [dateStr: string]: ChecklistLog } = {};
    weeklyLogs.forEach(l => {
        // Garante formato YYYY-MM-DD
        const dStr = l.date.split('T')[0];
        logsByDateMap[dStr] = l;
    });

    // Calcular datas dos dias da semana (Segunda a Sábado)
    const current = new Date(dateObj);
    const day = current.getDay();
    const diff = current.getDate() - day + (day === 0 ? -6 : 1); // Ajuste para pegar Segunda
    const monday = new Date(current);
    monday.setDate(diff);

    const weekDateStrings: string[] = [];
    const weekDisplayDates: string[] = [];

    for (let i = 0; i < 6; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        // String para busca no Map
        weekDateStrings.push(d.toISOString().split('T')[0]);
        // String para exibição no cabeçalho (dd/mm)
        weekDisplayDates.push(`${d.getDate().toString().padStart(2, '0')}/${(d.getMonth() + 1).toString().padStart(2, '0')}`);
    }

    // Define quais itens usar (do log mais recente ou da lista atual)
    const referenceLog = weeklyLogs.length > 0 ? weeklyLogs[weeklyLogs.length - 1] : undefined;
    const itemsToUse = getChecklistItemsFromLog(referenceLog, items);

    const weekNum = getWeekNumber(dateObj);
    const monthName = dateObj.toLocaleString('pt-BR', { month: 'long' }).toUpperCase();

    // --- ESTILOS PADRÃO ---
    const centerStyle: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center', wrapText: true };
    const leftStyle: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left', wrapText: true };
    const borderStyle: Partial<ExcelJS.Borders> = {
        top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' }
    };
    const headerFont = { bold: true, size: 10, name: 'Arial' };
    const dataFont = { size: 9, name: 'Arial' };

    // --- CABEÇALHO DO RELATÓRIO ---
    // Limpa merges antigos do cabeçalho para evitar conflito
    ['A5:E5', 'G5:H5', 'I5:L5'].forEach(range => {
        try { worksheet.unMergeCells(range); } catch (e) { }
    });

    forceMerge(worksheet, 'A5:E5');
    const cellA5 = worksheet.getCell('A5');
    cellA5.value = `MÊS: ${monthName} / ${dateObj.getFullYear()}`;
    cellA5.font = headerFont; cellA5.alignment = centerStyle; cellA5.border = borderStyle;

    const cellF5 = worksheet.getCell('F5');
    cellF5.value = `LINHA: ${lineName}`;
    cellF5.font = headerFont; cellF5.alignment = centerStyle; cellF5.border = borderStyle;

    forceMerge(worksheet, 'G5:H5');
    const cellG5 = worksheet.getCell('G5');
    cellG5.value = `TURNO: ${shiftName}`;
    cellG5.font = headerFont; cellG5.alignment = centerStyle; cellG5.border = borderStyle;

    forceMerge(worksheet, 'I5:L5');
    const cellI5 = worksheet.getCell('I5');
    cellI5.value = `WEEK: ${weekNum}`;
    cellI5.font = headerFont; cellI5.alignment = centerStyle; cellI5.border = borderStyle;

    // Cabeçalho dos Dias (Linha 6)
    const colLetters = ['G', 'H', 'I', 'J', 'K', 'L'];
    const daysOfWeek = ['SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SAB'];

    colLetters.forEach((col, idx) => {
        const cell = worksheet.getCell(`${col}6`);
        cell.value = `${daysOfWeek[idx]}\n${weekDisplayDates[idx]}`;
        cell.alignment = centerStyle;
        cell.font = { bold: true, size: 8 };
        cell.border = borderStyle;
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' } };
    });

    // --- CORPO DO CHECKLIST (Itens) ---
    const startRow = 7;

    // Itera sobre os itens
    for (let i = 0; i < itemsToUse.length; i++) {
        const item = itemsToUse[i];
        const currentRow = startRow + i;
        const row = worksheet.getRow(currentRow);

        // Define altura fixa para caber imagem
        row.height = 65;

        // Limpa merges que possam existir nessa linha (se for template reutilizado)
        try { worksheet.unMergeCells(`C${currentRow}:E${currentRow}`); } catch (e) { }

        // A: ID (Sequencial Visual)
        const cellA = worksheet.getCell(`A${currentRow}`);
        cellA.value = i + 1;
        cellA.alignment = centerStyle;
        cellA.border = borderStyle;
        cellA.font = dataFont;

        // B: Categoria
        const cellB = worksheet.getCell(`B${currentRow}`);
        cellB.value = item.category;
        cellB.alignment = centerStyle;
        cellB.border = borderStyle;
        cellB.font = { size: 8, bold: true };

        // C:E: Texto (Mesclar e escrever)
        forceMerge(worksheet, `C${currentRow}:E${currentRow}`);
        const cellC = worksheet.getCell(`C${currentRow}`);
        cellC.value = item.text;
        cellC.alignment = { ...leftStyle, wrapText: true };
        cellC.border = borderStyle;
        cellC.font = { size: 9 };

        // F: Imagem Referência
        const cellF = worksheet.getCell(`F${currentRow}`);
        cellF.value = "";
        cellF.border = borderStyle;

        // Lógica de Imagem
        if (item.imageUrl && item.imageUrl.length > 50) {
            try {
                let base64 = item.imageUrl;
                if (base64.includes('base64,')) {
                    base64 = base64.split('base64,')[1];
                }
                const imgId = workbook.addImage({ base64: base64, extension: 'png' });

                // CORREÇÃO: Posicionamento preciso usando 'oneCell' e coordenadas inteiras
                worksheet.addImage(imgId, {
                    tl: { col: 5, row: currentRow - 1 }, // Coluna F é index 5
                    br: { col: 6, row: currentRow },     // Até inicio da próxima coluna
                    editAs: 'oneCell'
                } as any);
            } catch (e) {
                console.warn(`Erro ao adicionar imagem na linha ${currentRow}`, e);
                cellF.value = "[Erro Img]";
            }
        } else if (item.evidence) {
            cellF.value = item.evidence;
            cellF.alignment = centerStyle;
            cellF.font = { size: 7, italic: true };
        }

        // G-L: Respostas (Dados dos Logs)
        weekDateStrings.forEach((dateStr, idx) => {
            if (idx >= 6) return; // Limite Sábado

            const colLetter = colLetters[idx];
            const cell = worksheet.getCell(`${colLetter}${currentRow}`);

            const log = logsByDateMap[dateStr];
            let val: string | undefined = undefined;

            if (log && log.data) {
                val = (log.data as ChecklistData)[item.id];
            }

            cell.alignment = centerStyle;
            cell.border = borderStyle;

            // CORREÇÃO: Fonte preta e fundo sem cor (branco)
            cell.font = { color: { argb: 'FF000000' }, bold: true }; // Preto
            cell.fill = { type: 'pattern', pattern: 'none' }; // Sem preenchimento

            if (val === 'OK') {
                cell.value = 'OK';
            } else if (val === 'NG') {
                cell.value = 'NG';
            } else if (val === 'N/A') {
                cell.value = 'N/A';
            } else {
                cell.value = '';
            }
        });
    }

    // --- RODAPÉ ---
    const lastItemRow = startRow + itemsToUse.length;
    const footerRow = lastItemRow + 1;

    worksheet.getRow(footerRow).height = 80;

    try { worksheet.unMergeCells(`A${footerRow}:F${footerRow}`); } catch (e) { }

    forceMerge(worksheet, `A${footerRow}:F${footerRow}`);
    const footerLabel = worksheet.getCell(`A${footerRow}`);
    footerLabel.value = "VISTO DO RESPONSÁVEL (Assinatura Eletrônica)";
    footerLabel.alignment = centerStyle;
    footerLabel.font = { bold: true, size: 10 };
    footerLabel.border = borderStyle;
    footerLabel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };

    // Preenche os nomes dos responsáveis nas colunas de dia
    weekDateStrings.forEach((dateStr, idx) => {
        if (idx >= 6) return;
        const colLetter = colLetters[idx];
        const cell = worksheet.getCell(`${colLetter}${footerRow}`);
        const log = logsByDateMap[dateStr];

        if (log) {
            cell.value = `${log.userName}\n(${log.userId})`;
        } else {
            cell.value = "";
        }

        cell.alignment = { textRotation: 90, vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.font = { size: 8, bold: true };
        cell.border = borderStyle;
    });

    console.log("Excel montado, gerando buffer...");
    return await workbook.xlsx.writeBuffer();
};

export const downloadShiftExcel = async (line: string, shift: string, dateStr: string, items: ChecklistItem[]) => {
    // dateStr vem como "2024-W10" ou data ISO
    let dateObj = new Date();

    // Tratamento robusto para pegar a data correta da semana selecionada
    if (dateStr.includes('-W')) {
        const [yearStr, weekStr] = dateStr.split('-W');
        const year = parseInt(yearStr);
        const week = parseInt(weekStr);
        // Calcula a segunda-feira daquela semana
        const simpleDate = new Date(year, 0, 1 + (week - 1) * 7);
        const day = simpleDate.getDay();
        const diff = simpleDate.getDate() - day + (day === 0 ? -6 : 1);
        dateObj = new Date(simpleDate.setDate(diff));
    } else {
        dateObj = new Date(dateStr);
    }

    const allLogs = await getLogs();
    const allUsers = await getAllUsers();

    try {
        const buffer = await createExcelBuffer(line, shift, dateObj, items, allLogs, allUsers);
        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        // FORMATO: CHECKLIST_LINHA_SEMANA.XLSX
        saveAs(blob, `CHECKLIST_${line}_Week${getWeekNumber(dateObj)}.xlsx`);
    } catch (e) {
        console.error("ERRO CRÍTICO NO DOWNLOAD EXCEL:", e);
        alert(`Erro ao gerar planilha: ${e instanceof Error ? e.message : 'Erro desconhecido'}`);
    }
}

// Export individual
export const exportLogToExcel = async (log: ChecklistLog, currentItems: ChecklistItem[]) => {
    if (log.type === 'LINE_STOP') return exportLineStopToExcel(log);

    const allLogs = await getLogs();
    const allUsers = await getAllUsers();

    try {
        const buffer = await createExcelBuffer(
            log.line || 'GERAL',
            log.userRole.includes('Turno 2') ? '2' : '1',
            new Date(log.date),
            currentItems,
            allLogs,
            allUsers
        );

        const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

        // FORMATO: CHECKLIST_NOME DO LIDER(SÓ O PRIMEIRO NOME)_LINHA_DATA.XLSX
        const firstName = log.userName.split(' ')[0].toUpperCase();
        const simpleDate = log.date.split('T')[0];
        const fileName = `CHECKLIST_${firstName}_${log.line}_${simpleDate}.xlsx`;

        saveAs(blob, fileName);
    } catch (e) {
        console.error("ERRO CRÍTICO NO DOWNLOAD INDIVIDUAL:", e);
        alert(`Erro ao gerar planilha individual: ${e instanceof Error ? e.message : 'Erro desconhecido'}`);
    }
}

export const exportMeetingToExcel = async (meeting: MeetingLog) => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Ata');

    // Headers and Styling...
    worksheet.mergeCells('A1:H1');
    worksheet.getCell('A1').value = `ATA: ${meeting.title}`;
    worksheet.getCell('A1').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2563EB' } };
    worksheet.getCell('A1').font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 12 };
    worksheet.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };

    worksheet.mergeCells('A2:H2');
    worksheet.getCell('A2').value = `DATA: ${new Date(meeting.date).toLocaleDateString()} | HORÁRIO: ${meeting.startTime} - ${meeting.endTime}`;
    worksheet.getCell('A2').alignment = { horizontal: 'center' };

    worksheet.mergeCells('A4:H15');
    if (meeting.photoUrl) {
        const imgId = workbook.addImage({ base64: meeting.photoUrl.replace(/^data:image\/\w+;base64,/, ""), extension: 'png' });
        worksheet.addImage(imgId, { tl: { col: 0, row: 3 }, br: { col: 8, row: 15 }, editAs: 'oneCell' } as any);
    } else {
        worksheet.getCell('A4').value = "SEM FOTO";
        worksheet.getCell('A4').alignment = { horizontal: 'center', vertical: 'middle' };
    }

    worksheet.mergeCells('A16:H16');
    worksheet.getCell('A16').value = "PARTICIPANTES";
    worksheet.getCell('A16').font = { bold: true };
    worksheet.getCell('A16').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };

    let r = 17;
    const uniqueParticipants = meeting.participants.filter(p => p.trim().toLowerCase() !== meeting.createdBy.trim().toLowerCase());

    uniqueParticipants.forEach(p => {
        worksheet.mergeCells(`A${r}:H${r}`);
        worksheet.getCell(`A${r}`).value = `• ${p}`;
        r++;
    });

    worksheet.mergeCells(`A${r}:H${r}`);
    worksheet.getCell(`A${r}`).value = `• ${meeting.createdBy} (Relator)`;
    worksheet.getCell(`A${r}`).font = { bold: true, italic: true };
    r++;

    worksheet.mergeCells(`A${r}:H${r}`);
    worksheet.getCell(`A${r}`).value = "PAUTA / ASSUNTOS";
    worksheet.getCell(`A${r}`).font = { bold: true };
    worksheet.getCell(`A${r}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEEEEE' } };
    r++;

    worksheet.mergeCells(`A${r}:H${r + 5}`);
    worksheet.getCell(`A${r}`).value = meeting.topics;
    worksheet.getCell(`A${r}`).alignment = { vertical: 'top', wrapText: true };

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const safeTitle = meeting.title.replace(/[^a-z0-9]/gi, '_').toUpperCase();
    saveAs(blob, `ATA_${safeTitle}_${meeting.date.substring(0, 10)}.xlsx`);
}

/**
 * Função reescrita com blindagem completa de dados e novo layout de assinatura (célula única mesclada).
 */
export const exportLineStopToExcel = async (log: ChecklistLog) => {
    // 1. Validação Inicial
    if (!log || !log.data) {
        throw new Error("Dados de parada inválidos ou inexistentes.");
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Parada');

    // Casting seguro
    const data = (log.data || {}) as LineStopData;

    // Definição de colunas: 10 colunas (A-J) para caber 5 blocos de assinatura duplos
    worksheet.columns = [
        { width: 12 }, { width: 12 },
        { width: 12 }, { width: 12 },
        { width: 12 }, { width: 12 },
        { width: 12 }, { width: 12 },
        { width: 12 }, { width: 12 }
    ];

    const border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } } as Partial<ExcelJS.Borders>;
    const center = { vertical: 'middle', horizontal: 'center', wrapText: true } as Partial<ExcelJS.Alignment>;

    // 2. Extração segura do Turno e Data
    const roleStr = log.userRole || '';
    let shift = 'N/A';
    // Tenta extrair turno de diferentes formatos
    if (roleStr.includes('Turno')) {
        shift = roleStr.split('Turno')[1]?.trim() || 'N/A';
    } else if (roleStr.match(/T[1-3]/)) {
        shift = roleStr.match(/T[1-3]/)?.[0] || 'N/A';
    }

    let dateStr = 'Data Inválida';
    try {
        const d = new Date(log.date);
        if (!isNaN(d.getTime())) {
            dateStr = d.toLocaleDateString();
        }
    } catch (e) { }

    // --- TÍTULO ---
    worksheet.mergeCells('A1:J1');
    const title = worksheet.getCell('A1');
    title.value = "EXPRESSO DE PARADA DE LINHA";
    title.font = { size: 16, bold: true };
    title.alignment = center;
    title.border = border;

    const addField = (range: string, label: string, val: string | undefined | null) => {
        worksheet.mergeCells(range);
        const cell = worksheet.getCell(range.split(':')[0]);
        cell.value = `${label}:\n${val || ''}`;
        cell.alignment = center;
        cell.border = border;
        cell.font = { bold: true };
    }

    // --- CABEÇALHO DADOS ---
    addField('A2:B3', 'MODELO', data.model);
    addField('C2:D3', 'DATA', dateStr);
    addField('E2:F3', 'TURNO', shift);
    // Usa nome do autor (log.userName) para o campo Líder
    const leaderName = log.userName || (log as any).user_name || 'N/A';
    addField('G2:H3', 'LÍDER/RESP', leaderName);
    addField('I2:J3', 'CLIENTE', data.client);

    const addVal = (range: string, val: string) => {
        worksheet.mergeCells(range);
        const c = worksheet.getCell(range.split(':')[0]);
        c.value = val;
        c.border = border;
        c.alignment = center;
    }

    // --- TEMPOS E DETALHES ---
    addVal('A4:B4', `INICIO: ${data.startTime || '--:--'}`);
    addVal('C4:D4', `FIM: ${data.endTime || '--:--'}`);
    addVal('E4:F4', `LINHA: ${data.line || log.line || ''}`);
    addVal('G4:H4', `FASE: ${data.phase || ''}`);
    addVal('I4:J4', `PERCA: ${data.productionLoss || '0'}`);

    worksheet.mergeCells('A6:F6');
    worksheet.getCell('A6').value = `POSTO: ${data.stationStart || '?'} ATÉ ${data.stationEnd || '?'}`;
    worksheet.getCell('A6').border = border;

    worksheet.mergeCells('G6:J6');
    worksheet.getCell('G6').value = `TOTAL PARADO: ${data.totalTime || '00:00'}`;
    worksheet.getCell('G6').font = { color: { argb: 'FFFF0000' }, bold: true };
    worksheet.getCell('G6').border = border;

    // --- MOTIVO ---
    worksheet.mergeCells('A7:J7');
    worksheet.getCell('A7').value = "MOTIVO / OCORRÊNCIA:";
    worksheet.getCell('A7').font = { bold: true };

    worksheet.mergeCells('A8:J11');
    const motivo = worksheet.getCell('A8');
    motivo.value = data.motivo || 'Sem descrição.';
    motivo.alignment = { vertical: 'top', wrapText: true };
    motivo.border = border;

    // --- SETORES ---
    const sectors = [
        { k: 'GQ', l: 'PRODUÇÃO', c: 0 }, { k: 'SMD/IAC', l: 'PRÉ-FORMA', c: 2 },
        { k: 'MANUTENÇÃO', l: 'MATERIAIS', c: 4 }, { k: 'PCP', l: 'ÁREA TÉCNICA', c: 6 },
        { k: 'SAMSUNG', l: 'EXTERNO', c: 8 }
    ];

    const respSector = (data.responsibleSector || '').toUpperCase();

    sectors.forEach((s, i) => {
        worksheet.mergeCells(12, s.c + 1, 12, s.c + 2);
        worksheet.getCell(12, s.c + 1).value = `${respSector === s.k ? '☑' : '☐'} ${s.k}`;
        worksheet.getCell(12, s.c + 1).border = border;

        worksheet.mergeCells(13, s.c + 1, 13, s.c + 2);
        worksheet.getCell(13, s.c + 1).value = `${respSector === s.l ? '☑' : '☐'} ${s.l}`;
        worksheet.getCell(13, s.c + 1).border = border;
    });

    // --- JUSTIFICATIVA ---
    worksheet.mergeCells('A15:J15');
    worksheet.getCell('A15').value = "JUSTIFICATIVAS / SOLUÇÃO DEFINITIVA:";
    worksheet.getCell('A15').font = { bold: true, underline: true };

    worksheet.mergeCells('A16:J19');
    const just = worksheet.getCell('A16');
    just.value = data.justification || 'Pendente de justificativa.';
    just.alignment = { vertical: 'top', wrapText: true };
    just.border = border;

    // --- NOVO BLOCO DE ASSINATURAS (5 ASSINATURAS LADO A LADO) ---
    // Ajuste de espaçamento
    const signRowStart = 21;

    // Títulos específicos solicitados
    const signatures = [
        'SETOR RESP.',
        'SUPERVISOR GERAL',
        'COORDENADOR',
        'PCP',
        'DIRETOR GERAL'
    ];

    let colIndex = 1; // Coluna A (index 1 no ExcelJS)

    signatures.forEach((title) => {
        // Mescla um bloco grande para cada assinatura (2 colunas x 4 linhas)
        // Ex: A21:B24
        const startR = signRowStart;
        const endR = signRowStart + 3;

        worksheet.mergeCells(startR, colIndex, endR, colIndex + 1);
        const cell = worksheet.getCell(startR, colIndex);

        // Conteúdo com quebra de linha para ficar na mesma célula
        cell.value = `${title}\n\n\n__________________________\nDATA: __/__/____`;

        // Estilização Essencial
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = border; // Borda em volta do bloco inteiro
        cell.font = { bold: true, size: 8 };

        // Avança 2 colunas para o próximo bloco
        colIndex += 2;
    });

    // 3. Geração do Arquivo com nome seguro
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });

    // Nome do arquivo seguro
    const dateFile = dateStr.replace(/\//g, '-');
    saveAs(blob, `Parada_${log.line || 'LINHA'}_${dateFile}.xlsx`);
}

export const exportScrapToExcel = async (scraps: any[]) => {
    const workbook = new ExcelJS.Workbook();
    let templateBuffer: ArrayBuffer | null = null;

    try {
        const response = await fetch('/template_scrap.xlsx');
        if (response.ok) {
            templateBuffer = await response.arrayBuffer();
        }
    } catch (e) {
        console.warn("Template de Scrap não encontrado.", e);
    }

    if (templateBuffer) {
        await workbook.xlsx.load(templateBuffer);
    }

    if (scraps.length === 0) return;

    // Helper to fill sheet
    const fillSheet = (sheet: ExcelJS.Worksheet, data: any[]) => {
        // Sort
        data.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        const startRow = 4;
        const borderStyle: Partial<ExcelJS.Borders> = {
            top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' }
        };
        const centerStyle: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center', wrapText: true };
        const leftStyle: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left', wrapText: true };
        const greenMedium = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6E0B4' } } as ExcelJS.Fill;
        const greenLight = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2EFDA' } } as ExcelJS.Fill;

        const columnWidths: { [key: string]: number } = {
            'B': 12, 'C': 8, 'D': 8, 'E': 10, 'F': 20, 'G': 15, 'H': 15, 'I': 8,
            'J': 15, 'K': 10, 'L': 12, 'M': 40, 'N': 12, 'O': 12, 'P': 15, 'Q': 15,
            'R': 12, 'S': 30, 'T': 20, 'U': 30
        };

        const updateWidth = (col: string, val: any) => {
            if (!val) return;
            const len = String(val).length;
            if (len > (columnWidths[col] || 10)) {
                columnWidths[col] = Math.min(len + 2, 60);
            }
        };

        data.forEach((scrap, index) => {
            const currentRow = startRow + index;
            const row = sheet.getRow(currentRow);
            row.height = 25;

            let dateVal = scrap.date;
            try {
                if (dateVal) {
                    const d = new Date(dateVal);
                    const userTimezoneOffset = d.getTimezoneOffset() * 60000;
                    const offsetDate = new Date(d.getTime() + userTimezoneOffset);
                    dateVal = offsetDate.toLocaleDateString('pt-BR');
                }
            } catch (e) { }

            const fillStyle = index % 2 === 0 ? greenMedium : greenLight;
            const setCell = (col: string, val: any, format?: string, alignIsLeft = false) => {
                const cell = sheet.getCell(`${col}${currentRow}`);
                cell.value = val;
                cell.border = borderStyle;
                cell.fill = fillStyle;
                cell.alignment = alignIsLeft ? leftStyle : centerStyle;
                if (format) cell.numFmt = format;
                updateWidth(col, val);
            };

            setCell('B', dateVal);
            setCell('C', scrap.week);
            setCell('D', scrap.shift);
            setCell('E', scrap.line);
            setCell('F', scrap.leaderName);
            setCell('G', scrap.pqc || '');
            setCell('H', scrap.model);
            setCell('I', scrap.qty);
            setCell('J', scrap.item);
            setCell('K', scrap.status || 'NG');
            setCell('L', scrap.code);
            setCell('M', scrap.description, undefined, true);
            setCell('N', scrap.unitValue, '"R$"#,##0.00');
            setCell('O', scrap.totalValue, '"R$"#,##0.00');
            setCell('P', scrap.usedModel || scrap.model);
            setCell('Q', scrap.responsible);
            setCell('R', scrap.station);
            setCell('S', scrap.reason, undefined, true);
            setCell('T', scrap.rootCause);
            setCell('U', scrap.countermeasure, undefined, true);
        });

        Object.keys(columnWidths).forEach(col => {
            sheet.getColumn(col).width = columnWidths[col];
        });

    };

    let sheet = workbook.worksheets[0];
    if (!sheet) {
        sheet = workbook.addWorksheet('Dados Operacionais');
    } else {
        sheet.name = 'Dados Operacionais';
    }

    fillSheet(sheet, scraps);

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const dateStr = new Date().toISOString().split('T')[0];
    saveAs(blob, `Relatorio_Scrap_Operacional_${dateStr}.xlsx`);
};

export const exportExecutiveReport = async (scraps: ScrapData[], fileNamePrefix: string = 'Relatorio_Detalhado_SCRAP-IQC') => {
    // Ordenação: Do Mais Antigo para o Mais Novo
    const sortedScraps = [...scraps].sort((a, b) => {
        const dateA = a.date ? new Date(`${a.date}T00:00:00`).getTime() : 0;
        const dateB = b.date ? new Date(`${b.date}T00:00:00`).getTime() : 0;
        return dateA - dateB;
    });

    const workbook = new ExcelJS.Workbook();

    // --------------------------------------------------------------------------------
    // 1. DATA PROCESSING
    // --------------------------------------------------------------------------------
    const PLANTS = ['P81L', 'P81M', 'P81N'];
    const CATEGORIES_PRIORITY = ['CAMERA', 'FRONT', 'REAR', 'OCTA', 'BATERIA RMA', 'BATERIA SCRAP', 'PLACA'];

    // Fetch materials for Plant lookup if missing in Scrap
    const materials = await getMaterials();
    const materialMap: Record<string, string> = {};
    materials.forEach(m => {
        if (m.code) materialMap[m.code] = m.plant;
    });

    // Structure: Plant -> Category -> { qty, val }
    const plantData: Record<string, Record<string, { qty: number, val: number }>> = {};
    const globalData: Record<string, { qty: number, val: number }> = {};
    const modelStats: Record<string, { qty: number, val: number }> = {};

    PLANTS.forEach(p => plantData[p] = {});

    sortedScraps.forEach(s => {
        // Categorization Rules
        const itemUpper = (s.item || '').toUpperCase();
        let category = 'MIUDEZAS';

        if (itemUpper.includes('PLACA')) {
            category = 'PLACA';
        } else if (itemUpper.includes('CAMERA')) {
            category = 'CAMERA';
        } else {
            const found = CATEGORIES_PRIORITY.find(c => itemUpper.includes(c) && c !== 'CAMERA' && c !== 'PLACA');
            if (found) category = found;
        }

        // Determine Plant: Use scrap record first, then fallback to material lookup matches code
        let plant = s.plant;
        if (!plant && s.code) {
            plant = materialMap[s.code];
        }
        if (!plant) plant = 'ND';
        plant = plant.toUpperCase().trim();

        const safePlant = (PLANTS.includes(plant) || plant === 'ND') ? plant : 'OUTROS';
        if (!plantData[safePlant]) plantData[safePlant] = {};

        if (!plantData[safePlant][category]) plantData[safePlant][category] = { qty: 0, val: 0 };
        if (!globalData[category]) globalData[category] = { qty: 0, val: 0 };

        // Model Stats
        const model = s.model || 'Unknown';
        if (!modelStats[model]) modelStats[model] = { qty: 0, val: 0 };

        const qty = Number(s.qty || 0);
        const val = Number(s.totalValue || 0);

        plantData[safePlant][category].qty += qty;
        plantData[safePlant][category].val += val;

        globalData[category].qty += qty;
        globalData[category].val += val;

        modelStats[model].qty += qty;
        modelStats[model].val += val;
    });

    // --------------------------------------------------------------------------------
    // 2. STYLES
    // --------------------------------------------------------------------------------
    const headerStyle: Partial<ExcelJS.Style> = {
        font: { bold: true, color: { argb: 'FFFFFFFF' } },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }, // Dark Blue
        alignment: { horizontal: 'center', vertical: 'middle' },
        border: { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }
    };

    const subtotalStyle: Partial<ExcelJS.Style> = {
        font: { bold: true },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }, // Light Gray
        alignment: { horizontal: 'center', vertical: 'middle' },
        border: { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }
    };

    // Helper to format cells ensuring strictly one formatting application per cell
    const formatCell = (cell: ExcelJS.Cell, value: any, numFmt: string, style?: Partial<ExcelJS.Style>) => {
        // Set value
        cell.value = value;
        // Set Number format immediately
        if (numFmt) {
            cell.numFmt = numFmt;
        }

        // Apply Styles
        if (style) {
            cell.font = style.font || {};
            cell.fill = style.fill || { type: 'pattern', pattern: 'none' };
            cell.alignment = style.alignment || { horizontal: 'center', vertical: 'middle' };
            cell.border = style.border || {};
        } else {
            // Default Style if none provided
            cell.alignment = { horizontal: 'center', vertical: 'middle' };
            cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        }
    };

    // --------------------------------------------------------------------------------
    // 3. SHEET 1: Resumo por Planta
    // --------------------------------------------------------------------------------
    const sheet1 = workbook.addWorksheet("Resumo por Planta");

    // Set Columns
    sheet1.columns = [
        { header: 'Categoria', key: 'cat', width: 30 },
        { header: 'Qtd', key: 'qty', width: 15 },
        { header: 'Valor Total (R$)', key: 'val', width: 25 },
        { header: '% (Share)', key: 'pct', width: 15 },
    ];

    let currentRow = 1;

    const plantsToSort = Object.keys(plantData).sort();

    plantsToSort.forEach(plant => {
        const cats = plantData[plant];
        const catKeys = Object.keys(cats);
        if (catKeys.length === 0) return;

        // Calculate Plant Total
        const plantTotalVal = Object.values(cats).reduce((acc, curr) => acc + curr.val, 0);
        const plantTotalQty = Object.values(cats).reduce((acc, curr) => acc + curr.qty, 0);

        // Plant Header
        sheet1.mergeCells(`A${currentRow}:D${currentRow}`);
        const titleCell = sheet1.getCell(`A${currentRow}`);
        titleCell.value = `PLANTA: ${plant}`;
        titleCell.style = headerStyle;
        titleCell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
        currentRow++;

        // Column Headers
        const headers = ['Categoria', 'Qtd', 'Valor Total (R$)', '% (Share da Planta)'];
        for (let i = 0; i < 4; i++) {
            const cell = sheet1.getCell(currentRow, i + 1);
            cell.value = headers[i];
            cell.style = headerStyle;
        }
        currentRow++;

        // Sort Categories by Value Desc
        catKeys.sort((a, b) => cats[b].val - cats[a].val);

        catKeys.forEach(cat => {
            const item = cats[cat];
            const pct = plantTotalVal > 0 ? item.val / plantTotalVal : 0;

            const row = sheet1.getRow(currentRow);

            // 1. Categoria
            formatCell(row.getCell(1), cat, '@');

            // 2. Qtd (Strict Integer)
            formatCell(row.getCell(2), Math.trunc(Number(item.qty)), '0');

            // 3. Val (Strict Currency)
            formatCell(row.getCell(3), Number(item.val), '"R$ "#,##0.00');

            // 4. Share (Strict %)
            formatCell(row.getCell(4), Number(pct), '0.00%');

            currentRow++;
        });

        // Subtotal Row
        const subRow = sheet1.getRow(currentRow);

        formatCell(subRow.getCell(1), `Subtotal ${plant}`, '', subtotalStyle);
        formatCell(subRow.getCell(2), Math.trunc(Number(plantTotalQty)), '0', subtotalStyle);
        formatCell(subRow.getCell(3), Number(plantTotalVal), '"R$ "#,##0.00', subtotalStyle);
        formatCell(subRow.getCell(4), 1, '0.00%', subtotalStyle);

        currentRow += 2; // Spacer
    });


    // --------------------------------------------------------------------------------
    // 4. SHEET 2: Resumo Geral
    // --------------------------------------------------------------------------------
    const sheet2 = workbook.addWorksheet("Resumo Geral");
    sheet2.columns = [
        { header: 'Categoria', key: 'cat', width: 30 },
        { header: 'Qtd Total', key: 'qty', width: 15 },
        { header: 'Valor Total (R$)', key: 'val', width: 25 },
        { header: '% (Share Global)', key: 'pct', width: 15 },
    ];

    currentRow = 1;

    // --- TABLE 1: CATEGORIES ---

    // Global Header
    const headers2 = ['Categoria', 'Qtd Total', 'Valor Total (R$)', '% (Share Global)'];
    for (let i = 0; i < 4; i++) {
        const cell = sheet2.getCell(currentRow, i + 1);
        cell.value = headers2[i];
        cell.style = headerStyle;
    }
    currentRow++;

    const globalCats = Object.keys(globalData);
    const globalTotalVal = Object.values(globalData).reduce((acc, curr) => acc + curr.val, 0);
    const globalTotalQty = Object.values(globalData).reduce((acc, curr) => acc + curr.qty, 0);

    // Sort by Value Desc
    globalCats.sort((a, b) => globalData[b].val - globalData[a].val);

    globalCats.forEach(cat => {
        const item = globalData[cat];
        const pct = globalTotalVal > 0 ? item.val / globalTotalVal : 0;

        const row = sheet2.getRow(currentRow);

        formatCell(row.getCell(1), cat, '@');
        formatCell(row.getCell(2), Math.trunc(Number(item.qty)), '0');
        formatCell(row.getCell(3), Number(item.val), '"R$ "#,##0.00');
        formatCell(row.getCell(4), Number(pct), '0.00%');

        currentRow++;
    });

    // Grand Total Row
    const grandRow = sheet2.getRow(currentRow);
    // TOTAL GERAL with custom styling
    const totalStyle: Partial<ExcelJS.Style> = {
        font: { bold: true, color: { argb: 'FFFFFFFF' } },
        fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } },
        alignment: { horizontal: 'center', vertical: 'middle' },
        border: { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }
    };

    formatCell(grandRow.getCell(1), "TOTAL GERAL", '', totalStyle);
    formatCell(grandRow.getCell(2), Math.trunc(Number(globalTotalQty)), '0', totalStyle);
    formatCell(grandRow.getCell(3), Number(globalTotalVal), '"R$ "#,##0.00', totalStyle);
    formatCell(grandRow.getCell(4), 1, '0.00%', totalStyle);

    currentRow += 3; // Space before next table

    // --- TABLE 2: SHARE POR MODELO ---

    // Header
    const headersModel = ['Modelo', 'Qtd Total', 'Valor Total (R$)', '% do Valor Total'];
    for (let i = 0; i < 4; i++) {
        const cell = sheet2.getCell(currentRow, i + 1);
        cell.value = headersModel[i];
        cell.style = headerStyle;
    }
    currentRow++;

    // Process Models
    const modelKeys = Object.keys(modelStats);
    // Sort by Value Desc
    modelKeys.sort((a, b) => modelStats[b].val - modelStats[a].val);

    modelKeys.forEach(model => {
        const item = modelStats[model];
        const pct = globalTotalVal > 0 ? item.val / globalTotalVal : 0;

        const row = sheet2.getRow(currentRow);

        formatCell(row.getCell(1), model, '@');
        formatCell(row.getCell(2), Math.trunc(Number(item.qty)), '0');
        formatCell(row.getCell(3), Number(item.val), '"R$ "#,##0.00');
        formatCell(row.getCell(4), Number(pct), '0.00%');

        currentRow++;
    });

    // --- SHEET 3: DADOS BRUTOS ---
    const sheet3 = workbook.addWorksheet("Dados Brutos");
    sheet3.columns = [
        { header: 'Data', key: 'date', width: 12 },
        { header: 'Nota Fiscal', key: 'nf', width: 15 },
        { header: 'Enviado Por', key: 'sentBy', width: 20 },
        { header: 'Planta', key: 'plant', width: 10 },
        { header: 'Líder', key: 'leader', width: 20 },
        { header: 'Turno', key: 'shift', width: 8 },
        { header: 'Linha', key: 'line', width: 10 },
        { header: 'Modelo', key: 'model', width: 15 },
        { header: 'Código', key: 'code', width: 12 },
        { header: 'Descrição', key: 'desc', width: 30 },
        { header: 'Item', key: 'item', width: 20 },
        { header: 'Qtd', key: 'qty', width: 10 },
        { header: 'Valor Un.', key: 'unitVal', width: 15 },
        { header: 'Valor Total', key: 'totalVal', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Responsável', key: 'resp', width: 20 },
        { header: 'Motivo', key: 'reason', width: 30 },
        { header: 'Contra Medida', key: 'cm', width: 30 },
    ];

    // Header Style for Raw Data
    const rawHeaderRow = sheet3.getRow(1);
    rawHeaderRow.eachCell((cell) => {
        cell.style = headerStyle;
    });

    sortedScraps.forEach((s, idx) => {
        // Format Date
        let dateStr = s.date;
        try {
            if (dateStr) {
                const d = new Date(dateStr);
                const userTimezoneOffset = d.getTimezoneOffset() * 60000;
                const offsetDate = new Date(d.getTime() + userTimezoneOffset);
                dateStr = offsetDate.toLocaleDateString('pt-BR');
            }
        } catch (e) { }

        // Adicionar Planta na aba de Dados Brutos
        let plantName = s.plant;
        if (!plantName && s.code) {
            plantName = materialMap[s.code];
        }

        // ADD ROW with placeholder values we will overwrite immediately
        const rawRow = sheet3.addRow([
            dateStr || '-',
            s.nfNumber || '-',
            s.sentBy || (s.userId ? s.userId : '-'),
            plantName || '-',
            s.leaderName,
            s.shift,
            s.line,
            s.model,
            s.code,
            s.description,
            s.item,
            // Values placeholders
            0, 0, 0,
            s.status,
            s.responsible,
            s.reason,
            s.countermeasure
        ]);

        // Estilização: Todas as Bordas (All Borders)
        rawRow.eachCell((cell) => {
            cell.border = {
                top: { style: 'thin' },
                left: { style: 'thin' },
                bottom: { style: 'thin' },
                right: { style: 'thin' }
            };
        });

        // STRICT CELL FORMATTING FOR DATA VALUES

        // Qty (Col 12)
        formatCell(rawRow.getCell(12), Math.trunc(Number(s.qty || 0)), '0');

        // Unit Val (Col 13)
        formatCell(rawRow.getCell(13), Number(s.unitValue || 0), '"R$ "#,##0.00');

        // Total Val (Col 14)
        formatCell(rawRow.getCell(14), Number(s.totalValue || 0), '"R$ "#,##0.00');
    });

    // Auto-Ajuste do Tamanho das Colunas (Auto-fit Width)
    [sheet1, sheet2, sheet3].forEach(worksheet => {
        worksheet.columns.forEach((column) => {
            if (!column || !column.eachCell) return;
            let maxLength = 0;
            column.eachCell({ includeEmpty: true }, (cell) => {
                const columnLength = cell.value ? cell.value.toString().length : 10;
                if (columnLength > maxLength) {
                    maxLength = columnLength;
                }
            });
            // Adiciona uma margem de respiro de 2 caracteres
            column.width = maxLength < 10 ? 10 : maxLength + 2;
        });
    });

    // Generate Buffer
    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const dateStr = new Date().toISOString().split('T')[0];
    saveAs(blob, `${fileNamePrefix}_${dateStr}.xlsx`);
};

export const exportInvoiceReport = async (scraps: ScrapData[], nfNumber: string) => {
    await exportExecutiveReport(scraps, `Relatorio_NF_${nfNumber}`);
};

export const exportIQCEnvioTemplate = async (scraps: any[], nfNumber?: string, dateFilter?: string) => {
    const workbook = new ExcelJS.Workbook();
    const modelsData = await apiFetch('/config/models').catch(() => []);
    const unifiedModelMap: Record<string, string> = {};
    modelsData.forEach((m: any) => { unifiedModelMap[m.name] = m.unifiedCode || String(m.name || '').split('/')[0].trim(); });

    const formatDateBR = (input: any): string => {
        if (!input) return '';
        const date = new Date(input);
        if (isNaN(date.getTime())) return '';
        const day = String(date.getDate()).padStart(2, '0');
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const year = String(date.getFullYear());
        return `${day}/${month}/${year}`;
    };

    const parseDate = (input: any): Date | null => {
        if (!input) return null;
        const date = new Date(input);
        return isNaN(date.getTime()) ? null : date;
    };

    let loadedTemplate = false;
    try {
        const response = await fetch('/template_envio.xlsx');
        if (!response.ok) throw new Error(`Template fetch status: ${response.status}`);
        const buffer = await response.arrayBuffer();
        await workbook.xlsx.load(buffer);
        loadedTemplate = true;
    } catch (e) {
        console.warn('Template de envio não encontrado. Criando planilha base.', e);
    }

    let sheet = workbook.worksheets[0];
    if (!sheet) {
        sheet = workbook.addWorksheet('Envio IQC');
    }

    if (!loadedTemplate) {
        sheet.columns = [
            { key: 'code', width: 16 },
            { key: 'model', width: 16 },
            { key: 'description', width: 32 },
            { key: 'item', width: 18 },
            { key: 'plant', width: 12 },
            { key: 'scrapType', width: 12 },
            { key: 'qty', width: 12 },
            { key: 'status', width: 12 },
            { key: 'client', width: 14 },
            { key: 'nf', width: 16 },
            { key: 'totalValue', width: 16 },
            { key: 'sentAt', width: 14 },
        ];

        const baseHeaderRow = sheet.getRow(4);
        baseHeaderRow.values = [
            '',
            'Codigo',
            'Modelo',
            'Descricao',
            'Categoria',
            'Planta',
            'Tipo',
            'QTY',
            'Status',
            'Cliente',
            'NF',
            'Valor Total',
            'Data Envio'
        ];
        baseHeaderRow.font = { bold: true };
    }

    type GroupedItem = {
        code: string;
        model: string;
        description: string;
        item: string;
        plant: string;
        status: string;
        nf: string;
        sentAt: string;
        sentAtDate: Date | null;
        qty: number;
        totalValue: number;
    };

    const grouped: Record<string, GroupedItem> = {};

    scraps.forEach((scrap) => {
        const code = String(scrap?.code || '').trim();
        const rawModel = String(scrap?.model || '').trim();
        const model = unifiedModelMap[rawModel] || rawModel.split('/')[0].trim();
        const description = String(scrap?.description || '').trim();
        const item = String(scrap?.item || '').trim();
        const plant = String(scrap?.plant || '').trim();
        const status = String(scrap?.status || '').trim();
        const currentNf = String(nfNumber || scrap?.nfNumber || '').trim();
        const sentAtDate = parseDate(scrap?.sentAt);
        const sentAt = formatDateBR(sentAtDate);

        const key = `${code}||${model}||${description}||${item}||${plant}||${status}||${currentNf}||${sentAt}`;

        if (!grouped[key]) {
            grouped[key] = {
                code,
                model,
                description,
                item,
                plant,
                status,
                nf: currentNf,
                sentAt,
                sentAtDate,
                qty: 0,
                totalValue: 0,
            };
        }

        grouped[key].qty += Number(scrap?.qty || 0);
        grouped[key].totalValue += Number(scrap?.totalValue || 0);
    });

    const groupedSorted = Object.values(grouped).sort((a, b) => {
        const dateA = a.sentAtDate ? a.sentAtDate.getTime() : Number.MAX_SAFE_INTEGER;
        const dateB = b.sentAtDate ? b.sentAtDate.getTime() : Number.MAX_SAFE_INTEGER;
        return dateA - dateB;
    });

    let currentRow = 5;
    groupedSorted.forEach((rowData) => {
        const row = sheet.getRow(currentRow);
        sheet.getCell(`A${currentRow}`).value = rowData.code;
        row.getCell(2).value = String(rowData.model);
        row.getCell(2).numFmt = '@';
        sheet.getCell(`C${currentRow}`).value = rowData.description;
        sheet.getCell(`D${currentRow}`).value = rowData.item;
        sheet.getCell(`E${currentRow}`).value = rowData.plant;
        sheet.getCell(`F${currentRow}`).value = 'SCRAP';
        sheet.getCell(`G${currentRow}`).value = rowData.qty;
        sheet.getCell(`H${currentRow}`).value = rowData.status;
        sheet.getCell(`I${currentRow}`).value = 'SAMSUNG';
        sheet.getCell(`J${currentRow}`).value = rowData.nf;
        sheet.getCell(`K${currentRow}`).value = rowData.totalValue;
        sheet.getCell(`L${currentRow}`).value = rowData.sentAt;

        row.eachCell({ includeEmpty: false }, (cell) => {
            cell.border = {
                top: { style: 'thin' },
                left: { style: 'thin' },
                bottom: { style: 'thin' },
                right: { style: 'thin' },
            };
        });

        currentRow += 1;
    });

    const today = new Date();
    const dateStr = dateFilter || `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    const safeDate = String(dateStr).replace(/[\\/:*?"<>|]/g, '_');
    const safeNf = String(nfNumber || '').replace(/[\\/:*?"<>|]/g, '_');

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const fileName = safeNf ? `FORQIT_05 CONTROLE DE DEVOLUÇÃO_NF=${safeNf}_${safeDate}.xlsx` : `FORQIT_05 CONTROLE DE DEVOLUÇÃO_${safeDate}.xlsx`;
    saveAs(blob, fileName);
};

export const exportEspelhoScrapTemplate = async (scraps: any[], nfNumber: string) => {
    const workbook = new ExcelJS.Workbook();
    const modelsData = await apiFetch('/config/models').catch(() => []);
    const unifiedModelMap: Record<string, string> = {};
    modelsData.forEach((m: any) => { unifiedModelMap[m.name] = m.unifiedCode || String(m.name || '').split('/')[0].trim(); });

    try {
        const response = await fetch('/template_espelho.xlsx');
        if (!response.ok) throw new Error(`Template fetch status: ${response.status}`);
        const buffer = await response.arrayBuffer();
        await workbook.xlsx.load(buffer);
    } catch (e) {
        console.warn('Template espelho não encontrado. Criando planilha em branco.', e);
    }

    let sheet = workbook.worksheets[0];
    if (!sheet) {
        sheet = workbook.addWorksheet('Espelho Scrap');
    }

    const grouped: Record<string, { code: string; model: string; description: string; qty: number; status: string }> = {};

    scraps.forEach((scrap) => {
        const code = String(scrap?.code || '').trim();
        const rawModel = String(scrap?.model || '').trim();
        const model = unifiedModelMap[rawModel] || rawModel.split('/')[0].trim();
        const description = String(scrap?.description || '').trim();
        const status = String(scrap?.status || '').trim();
        const key = `${code}||${model}||${description}||${status}`;

        if (!grouped[key]) {
            grouped[key] = { code, model, description, qty: 0, status };
        }

        grouped[key].qty += Number(scrap?.qty || 0);
    });

    let currentRow = 3;
    Object.values(grouped).forEach((group) => {
        const row = sheet.getRow(currentRow);
        sheet.getCell(currentRow, 1).value = group.code;
        row.getCell(2).value = String(group.model);
        row.getCell(2).numFmt = '@';
        sheet.getCell(currentRow, 3).value = group.description;
        sheet.getCell(currentRow, 4).value = group.qty;
        sheet.getCell(currentRow, 5).value = group.status;
        sheet.getCell(currentRow, 6).value = nfNumber;

        for (let col = 1; col <= 6; col++) {
            const cell = row.getCell(col);
            cell.border = {
                top: { style: 'thin' },
                left: { style: 'thin' },
                bottom: { style: 'thin' },
                right: { style: 'thin' },
            };
        }

        currentRow += 1;
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, `Espelho_Scrap_NF_${nfNumber}.xlsx`);
};

// ... existing exports ...

export const getPreparationExcelBuffer = async (logs: PreparationLog[], filters: { date: string, shift: string }): Promise<ArrayBuffer> => {
    const workbook = new ExcelJS.Workbook();
    try {
        const response = await fetch('/template_preparacao.xlsx');
        if (response.ok) {
            const buffer = await response.arrayBuffer();
            await workbook.xlsx.load(buffer);
        } else {
            console.warn("Template de preparação não encontrado, criando novo.");
            throw new Error("Template Missing");
        }
    } catch (e) {
        // Create basic structure if template fails
        workbook.addWorksheet('Preparacao');
        // Basic fallback headers would go here if needed, but assuming template exists.
        throw new Error("Erro: Template 'template_preparacao.xlsx' não encontrado na pasta public.");
    }

    const sheet = workbook.worksheets[0];

    // Injetar a data EXATAMENTE na célula T6
    let formattedDate = new Date().toLocaleDateString('pt-BR');
    if (filters.date) {
        const d = new Date(filters.date);
        const userTimezoneOffset = d.getTimezoneOffset() * 60000;
        formattedDate = new Date(d.getTime() + userTimezoneOffset).toLocaleDateString('pt-BR');
    }
    sheet.getCell('T6').value = formattedDate;

    // Filter Logs
    const shift1 = logs.filter(l => (l.shift.includes('1') || l.shift.toUpperCase().includes('TURNO 1')));
    const shift2 = logs.filter(l => (l.shift.includes('2') || l.shift.toUpperCase().includes('TURNO 2')));

    let currentRow = 8;

    // Style Helpers
    const borderStyle: Partial<ExcelJS.Borders> = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
    const centerStyle: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center', wrapText: true };

    const writeLog = (rowIdx: number, l: PreparationLog) => {
        const row = sheet.getRow(rowIdx);

        try { sheet.unMergeCells(`B${rowIdx}:D${rowIdx}`); } catch (e) { }
        sheet.mergeCells(`B${rowIdx}:D${rowIdx}`);

        // Helper to safely get number or 0
        const getVal = (v: any) => (v === null || v === undefined || v === '') ? 0 : v;

        row.getCell('B').value = l.line;
        row.getCell('E').value = l.model;
        row.getCell('F').value = l.sku;
        row.getCell('G').value = getVal(l.plate);
        row.getCell('H').value = getVal(l.rear);
        row.getCell('I').value = getVal(l.btFt);
        row.getCell('J').value = getVal(l.pba);
        row.getCell('K').value = getVal(l.currentRfCal);
        row.getCell('L').value = getVal(l.input);
        row.getCell('M').value = getVal(l.preKey);
        row.getCell('N').value = getVal(l.lcia);
        row.getCell('O').value = getVal(l.audio);
        row.getCell('P').value = getVal(l.radiation);
        row.getCell('Q').value = getVal(l.imei);
        row.getCell('R').value = getVal(l.vct);
        row.getCell('S').value = getVal(l.revision);
        row.getCell('T').value = getVal(l.desmonte);
        row.getCell('U').value = getVal(l.oven);
        row.getCell('V').value = getVal(l.repair);

        row.eachCell((cell, colNumber) => {
            if (colNumber >= 2 && colNumber <= 22) { // B to V
                cell.border = borderStyle;
                cell.alignment = centerStyle;
                cell.font = { name: 'Arial', size: 9 };
            }
        });
    };

    const copyRowStyleAndValue = (srcRowIdx: number, targetRowIdx: number) => {
        const srcRow = sheet.getRow(srcRowIdx);
        const targetRow = sheet.getRow(targetRowIdx);

        targetRow.height = srcRow.height;

        // Iterate B to V (Col 2 to 22)
        for (let col = 2; col <= 22; col++) {
            const srcCell = srcRow.getCell(col);
            const targetCell = targetRow.getCell(col);

            targetCell.value = srcCell.value;
            targetCell.style = srcCell.style;

            // Merges
            const model = srcCell.model as any; // Access internal model to check merge
            if (srcCell.isMerged && srcCell.address === srcCell.master.address) {
                // If it behaves like a master, try to merge target similarly? 
                // ExcelJS doesn't easily expose merge dimensions from cell. 
                // We will manually replicate known merges for headers:
                // Row 6: B6:D6 (1st Shift) -> We will set value manually later for "2nd Shift" text
            }
        }
    };

    // Logic: 1st Shift OR 2nd Shift Main Header
    // If Filter is specifically '2', we just use the main header as 2nd Turno
    if (filters.shift === '2' || (shift1.length === 0 && shift2.length > 0 && filters.shift !== '1')) {
        // SCENARIO: Only 2nd Shift (or requested 2, or Is All but only 2 exists)
        sheet.getCell('B6').value = "2º TURNO";

        shift2.forEach((l, idx) => {
            writeLog(currentRow + idx, l);
        });
        currentRow += shift2.length;
    } else {
        // SCENARIO: 1st Shift (or ALL with 1st Shift data)
        sheet.getCell('B6').value = "1º TURNO";

        if (shift1.length > 0) {
            shift1.forEach((l, idx) => {
                writeLog(currentRow + idx, l);
            });
            currentRow += shift1.length;
        }

        // SCENARIO: Append 2nd Shift (If ALL and we have data for both or just appending)
        if (filters.shift === 'ALL' && shift2.length > 0) {
            currentRow += 2; // Gap

            const headerRowIdx = currentRow;
            const subHeaderRowIdx = currentRow + 1;

            // Copy Headers (Rows 6 and 7)
            copyRowStyleAndValue(6, headerRowIdx);

            // 1. Update Title (Modifica exclusivamente a célula alvo do turno)
            sheet.getCell(`B${headerRowIdx}`).value = "2º TURNO";

            // Atribuição explícita do valor da data formatada na célula da coluna T
            sheet.getCell(`T${headerRowIdx}`).value = formattedDate;

            // 2. Fix Merges for Header Row (Row 6 copy) apenas onde necessário
            try {
                sheet.unMergeCells(`B${headerRowIdx}:D${headerRowIdx}`); // Safety unmerge
                sheet.mergeCells(`B${headerRowIdx}:D${headerRowIdx}`);   // Title

                // Mesclagem explícita T:V para alinhar com a formatação (Defeitos)
                sheet.unMergeCells(`T${headerRowIdx}:V${headerRowIdx}`);
                sheet.mergeCells(`T${headerRowIdx}:V${headerRowIdx}`);

                // Configuração SheetJS fallback (instrução explícita ws['!merges'])
                const ws: any = sheet;
                if (!ws['!merges']) ws['!merges'] = [];
                ws['!merges'].push({ s: { r: headerRowIdx - 1, c: 19 }, e: { r: headerRowIdx - 1, c: 21 } });

            } catch (e) { }

            copyRowStyleAndValue(7, subHeaderRowIdx);

            // 3. Fix Merges for SubHeader Row (Row 7 copy)
            // "LINHA" usually spans B:D
            try {
                sheet.unMergeCells(`B${subHeaderRowIdx}:D${subHeaderRowIdx}`);
                sheet.mergeCells(`B${subHeaderRowIdx}:D${subHeaderRowIdx}`);
            } catch (e) { }

            currentRow += 2; // Move past new headers

            shift2.forEach((l, idx) => {
                writeLog(currentRow + idx, l);
            });
        }
    }


    return await workbook.xlsx.writeBuffer() as ArrayBuffer;
};

export const downloadPreparationExcel = async (logs: PreparationLog[], filters: { date: string, shift: string }) => {
    const buffer = await getPreparationExcelBuffer(logs, filters);
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const shiftLabel = filters.shift === 'ALL' ? 'Ambos' : filters.shift;
    const dateLabel = (filters.date || '').split('-').reverse().join('_');
    saveAs(blob, `Preparação De Linha (turno_ ${shiftLabel}) - ${dateLabel}.xlsx`);
}

type AttendanceExcelRow = {
    matricula?: string;
    fullName?: string;
    shift?: string;
    role?: string;
    type?: string;
    date?: string;
    time?: string;
};

export const getAttendanceExcelBuffer = async (
    logs: AttendanceExcelRow[],
    filters: { startDate?: string; endDate?: string; shift?: string }
): Promise<ArrayBuffer> => {
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Controle de Presença');
    const shiftLabel = filters.shift && filters.shift !== 'ALL' ? filters.shift : 'Todos os turnos';
    const thinBorder: Partial<ExcelJS.Borders> = {
        top: { style: 'thin' },
        left: { style: 'thin' },
        bottom: { style: 'thin' },
        right: { style: 'thin' }
    };

    worksheet.columns = [
        { header: 'Matrícula', key: 'matricula', width: 16 },
        { header: 'Nome do Colaborador', key: 'fullName', width: 32 },
        { header: 'Turno', key: 'shift', width: 16 },
        { header: 'Função', key: 'role', width: 24 },
        { header: 'Tipo', key: 'type', width: 18 },
        { header: 'Data', key: 'date', width: 16 },
        { header: 'Horário Informado', key: 'time', width: 18 },
    ];

    worksheet.mergeCells('A1:G1');
    const titleCell = worksheet.getCell('A1');
    titleCell.value = 'Controle de Presença';
    titleCell.font = { bold: true, size: 16, color: { argb: 'FFFFFFFF' } };
    titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
    titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF7F7F7F' } };
    worksheet.getRow(1).height = 26;

    const headerRow = worksheet.getRow(3);
    ['Matrícula', 'Nome do Colaborador', 'Turno', 'Função', 'Tipo', 'Data', 'Horário Informado'].forEach((header, index) => {
        const cell = headerRow.getCell(index + 1);
        cell.value = header;
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFA6A6A6' } };
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });
    headerRow.height = 22;

    logs.forEach((log, index) => {
        const row = worksheet.addRow({
            matricula: log.matricula || '',
            fullName: log.fullName || '',
            shift: log.shift || '',
            role: log.role || '',
            type: log.type || '',
            date: log.date || '',
            time: log.time || '-',
        });

        row.eachCell((cell) => {
            cell.alignment = { vertical: 'middle', horizontal: 'left' };
            if (index % 2 === 0) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
            }
        });
    });

    worksheet.eachRow((row) => {
        row.eachCell({ includeEmpty: false }, (cell) => {
            if (cell.value !== null && cell.value !== undefined) {
                cell.border = thinBorder;
            }
        });
    });

    return await workbook.xlsx.writeBuffer() as ArrayBuffer;
};

export const downloadAttendanceExcel = async (
    logs: AttendanceExcelRow[],
    filters: { startDate?: string; endDate?: string; shift?: string; fileName?: string }
) => {
    const shiftLabel = filters.shift && filters.shift !== 'ALL' ? filters.shift : 'Todos os turnos';
    const safeShift = String(shiftLabel || 'todos').replace(/[^a-zA-Z0-9_-]+/g, '_');
    const fileName = filters.fileName || `controle_presenca_${filters.startDate || 'inicio'}_${filters.endDate || 'fim'}_${safeShift}.xlsx`;
    const buffer = await getAttendanceExcelBuffer(logs, filters);
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, fileName);
};

export const generateBoxLabels = async (boxId: number | string, scraps: any[], extraParams: any) => {
    // 1. Agrupar scraps pelo código
    const groups: { [code: string]: { plant: string, model: string, code: string, desc: string, qty: number, user: string } } = {};

    scraps.forEach(s => {
        if (!groups[s.code]) {
            groups[s.code] = {
                plant: s.plant || 'ND',
                model: s.usedModel || s.model || 'ND',
                code: s.code,
                desc: s.description || 'ND',
                qty: 0,
                user: s.leaderName || 'ND'
            };
        }
        groups[s.code].qty += Number(s.qty) || 0;
    });

    const uniqueCodes = Object.values(groups);
    if (uniqueCodes.length === 0) return;

    const workbook = new ExcelJS.Workbook();
    let templateBuffer: ArrayBuffer | null = null;

    try {
        const response = await fetch('/template_placa-identificacao.xlsx');
        if (response.ok) {
            templateBuffer = await response.arrayBuffer();
        } else {
            throw new Error("Template não encontrado");
        }
    } catch (e) {
        alert("Erro ao carregar template_placa-identificacao.xlsx");
        return;
    }

    await workbook.xlsx.load(templateBuffer);
    const templateSheet = workbook.worksheets[0];

    const outputWorkbook = new ExcelJS.Workbook();

    const copyCell = (srcCell: ExcelJS.Cell, destCell: ExcelJS.Cell) => {
        destCell.value = srcCell.value;
        if (srcCell.style) {
            destCell.style = JSON.parse(JSON.stringify(srcCell.style));
        }
    };

    // Extrair e armazenar imagens do template uma única vez no outputWorkbook
    const cachedImages: { outputImgId: number, originalRange: any }[] = [];
    templateSheet.getImages().forEach((img: any) => {
        const sourceImg = workbook.getImage(img.imageId);
        if (!sourceImg || !sourceImg.buffer) return;

        const outputImgId = outputWorkbook.addImage({
            buffer: sourceImg.buffer,
            extension: sourceImg.extension as any,
        });
        cachedImages.push({ outputImgId, originalRange: img.range });
    });

    const copyBlock = (sheet: ExcelJS.Worksheet, startRowOutput: number, data: any) => {
        const BLOCK_SIZE = 14; // Tamanho exato da parte visível da placa
        for (let r = 1; r <= BLOCK_SIZE; r++) {
            const srcRow = templateSheet.getRow(r);
            const destRow = sheet.getRow(startRowOutput + r - 1);
            destRow.height = srcRow.height;

            srcRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                copyCell(cell, destRow.getCell(colNumber));
            });
        }

        // Replicar imagens via cache com novo range literal para evitar mutação cumulativa
        cachedImages.forEach(({ outputImgId, originalRange }) => {
            const newRange: any = {
                tl: { ...originalRange.tl, nativeRow: originalRange.tl.nativeRow + (startRowOutput - 1) },
                br: { ...originalRange.br, nativeRow: originalRange.br.nativeRow + (startRowOutput - 1) }
            };
            sheet.addImage(outputImgId, newRange);
        });

        const dateStr = new Date().toLocaleDateString('pt-BR');

        const mergeSafe = (r: number) => {
            const rowOutput = startRowOutput + r - 1;
            try { sheet.mergeCells(`B${rowOutput}:F${rowOutput}`); } catch (e) { }
        };

        // Linha 2: merge A2:F2 com texto em A2 (preserva imagem no template)
        const row2Abs = startRowOutput + 1;
        try { sheet.mergeCells(`A${row2Abs}:F${row2Abs}`); } catch (e) { }
        sheet.getCell(`A${row2Abs}`).value = 'PLACA DE IDENTIFICAÇÃO';

        // Correção da Planta (Linha 3 -> Célula B3) e Mesclagem B3:F3
        mergeSafe(3);
        sheet.getCell(`B${startRowOutput + 2}`).value = data.plant;

        // Linha 4: Mesclar estritamente de B4 até F4 (B4:F4)
        mergeSafe(4);

        // Deslocamento de Dados (Linhas 4 a 9 para 5 a 10) e Mesclagens correspondentes
        [5, 6, 7, 8, 9, 10, 13].forEach(rowOffset => mergeSafe(rowOffset));

        sheet.getCell(`B${startRowOutput + 4}`).value = extraParams.type === 'BATERIA' ? (extraParams.volumes || '1') : '1'; // Era na linha 4, agora 5
        sheet.getCell(`B${startRowOutput + 5}`).value = data.model; // Era na linha 5, agora 6
        sheet.getCell(`B${startRowOutput + 6}`).value = data.code; // Era na linha 6, agora 7
        sheet.getCell(`B${startRowOutput + 7}`).value = data.desc; // Era na linha 7, agora 8
        sheet.getCell(`B${startRowOutput + 8}`).value = data.qty; // Era na linha 8, agora 9

        // Linha 10: Injetar usuário acionando
        sheet.getCell(`B${startRowOutput + 9}`).value = extraParams.userName || 'Sistema';

        // Manutenção do Rodapé (Linhas 11, 12, 13, 14) 
        mergeSafe(11);
        sheet.getCell(`B${startRowOutput + 10}`).value = extraParams.para || '';

        mergeSafe(12);
        sheet.getCell(`B${startRowOutput + 11}`).value = extraParams.statusMaterial || 'SCRAP';

        sheet.getCell(`B${startRowOutput + 12}`).value = dateStr;

        // Linha 14: merge B14:F14 e injeta data (ou conteúdo do template)
        const row14Abs = startRowOutput + 13;
        try { sheet.mergeCells(`B${row14Abs}:F${row14Abs}`); } catch (e) { }
        sheet.getCell(`B${row14Abs}`).value = templateSheet.getCell('B14').value;

        // Apply borders iteratively
        for (let r = 1; r <= BLOCK_SIZE; r++) {
            const destRow = sheet.getRow(startRowOutput + r - 1);
            destRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
                if (!cell.border) {
                    cell.border = {
                        top: { style: 'thin' },
                        left: { style: 'thin' },
                        bottom: { style: 'thin' },
                        right: { style: 'thin' }
                    };
                }
                // Apply right border specifically for column F (6) on rows 6, 7, 8, 9, 12, 14
                if (colNumber === 6 && [6, 7, 8, 9, 12, 14].includes(r)) {
                    if (!cell.border) cell.border = {};
                    cell.border.right = { style: 'thin' };
                }
            });
        }
    };

    let currentPage = 1;
    let currentSheet = outputWorkbook.addWorksheet(`Pagina ${currentPage}`);

    const applyColumnWidths = (target: ExcelJS.Worksheet) => {
        templateSheet.columns.forEach((col, i) => {
            if (col && col.width) target.getColumn(i + 1).width = col.width;
        });
    };
    applyColumnWidths(currentSheet);

    let currentOutputRow = 1;
    let itemsOnPage = 0;

    for (let i = 0; i < uniqueCodes.length; i++) {
        // Se já tem 3 itens na aba atual, cria uma nova
        if (itemsOnPage >= 3) {
            currentPage++;
            currentSheet = outputWorkbook.addWorksheet(`Pagina ${currentPage}`);
            applyColumnWidths(currentSheet);
            currentOutputRow = 1; // Reseta a linha para o topo da nova aba
            itemsOnPage = 0;
        }

        // Passa a aba (currentSheet) explicitamente para a função
        copyBlock(currentSheet, currentOutputRow, uniqueCodes[i]);
        currentOutputRow += 15;
        itemsOnPage++;
    }

    const buffer = await outputWorkbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, `Placas_Caixa_${boxId}.xlsx`);
};

// --- PEOPLE MANAGEMENT MODULE EXPORTS ---

const commonHeaderStyle: Partial<ExcelJS.Style> = {
    font: { bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A8A' } }, // Dark Blue
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }
};

const commonDataStyle: Partial<ExcelJS.Style> = {
    font: { size: 10 },
    alignment: { vertical: 'middle', horizontal: 'left', wrapText: true },
    border: { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }
};

export const exportLeaderLayout = async (leader: any, subordinados: any[]) => {
    const getLayoutRolePriority = (role: string) => {
        const normalizedRole = String(role || '').toLowerCase();
        if (normalizedRole.includes('desmonte')) return 0;
        if (normalizedRole.includes('alimentador')) return 1;
        if (normalizedRole.includes('montador')) return 2;
        return 3;
    };

    const workbook = new ExcelJS.Workbook();
    try {
        const response = await fetch('/template_manpower.xlsx');
        if (!response.ok) throw new Error(`Template fetch status: ${response.status}`);
        const buffer = await response.arrayBuffer();
        await workbook.xlsx.load(buffer);
    } catch (e) {
        workbook.addWorksheet('Layout por Líder');
    }

    const sheet = workbook.getWorksheet(1) || workbook.addWorksheet('Layout por Líder');
    // Injeta o nome do líder dinamicamente no cabeçalho da planilha
    try {
        const titleCell = sheet.getCell('A1');
        const leaderName = String(leader?.name || leader?.fullName || 'GERAL').toUpperCase();
        titleCell.value = `MANPOWER DO LÍDER: ${leaderName}`;
    } catch (e) { console.warn('Falha ao injetar título do líder', e); }

    const sortedSubordinados = [...(Array.isArray(subordinados) ? subordinados : [])]
        .sort((a, b) => {
            const priorityDiff = getLayoutRolePriority(String(a?.role || '')) - getLayoutRolePriority(String(b?.role || ''));
            if (priorityDiff !== 0) return priorityDiff;
            return String(a?.fullName || '').localeCompare(String(b?.fullName || ''));
        });

    const thinBorder: Partial<ExcelJS.Borders> = {
        top: { style: 'thin' },
        bottom: { style: 'thin' },
        left: { style: 'thin' },
        right: { style: 'thin' }
    };
    let maxPostosTextLength = 0;

    // Normaliza o objeto do líder (User usa .name, Employee usa .fullName)
    const leaderFormatted = leader ? {
        matricula: leader.matricula || '',
        fullName: leader.fullName || leader.name || '',
        role: leader.role || 'Líder de Produção',
        shift: leader.shift || ''
    } : null;

    // Injeta o líder ESTRITAMENTE na primeira posição
    const finalTeamList = leaderFormatted ? [leaderFormatted, ...sortedSubordinados] : sortedSubordinados;

    for (let i = 0; i < finalTeamList.length; i++) {
        const subordinado = finalTeamList[i];
        const rowNumber = 3 + i;

        let postosText = '';
        try {
            const layouts = await apiFetch(`/layout?matricula=${encodeURIComponent(String(subordinado?.matricula || ''))}`);
            if (Array.isArray(layouts)) {
                postosText = layouts
                    .map((layout: any) => String(layout?.ordemPosto || '').trim())
                    .filter(Boolean)
                    .join(', ');
            }
        } catch (e) {
            postosText = '';
        }

        maxPostosTextLength = Math.max(maxPostosTextLength, postosText.length);

        const cellA = sheet.getCell(`A${rowNumber}`);
        const cellB = sheet.getCell(`B${rowNumber}`);
        const cellC = sheet.getCell(`C${rowNumber}`);
        const cellD = sheet.getCell(`D${rowNumber}`);
        const cellE = sheet.getCell(`E${rowNumber}`);

        cellA.value = subordinado?.matricula || '';
        cellB.value = subordinado?.fullName || '';
        cellC.value = subordinado?.role || '';
        cellD.value = subordinado?.shift || '';
        cellE.value = postosText;

        cellA.alignment = { vertical: 'middle', horizontal: 'center' };
        cellB.alignment = { vertical: 'middle', horizontal: 'left' };
        cellC.alignment = { vertical: 'middle', horizontal: 'center' };
        cellD.alignment = { vertical: 'middle', horizontal: 'center' };
        cellE.alignment = { vertical: 'middle', horizontal: 'center' };

        cellA.border = thinBorder;
        cellB.border = thinBorder;
        cellC.border = thinBorder;
        cellD.border = thinBorder;
        cellE.border = thinBorder;
    }

    sheet.getColumn('E').width = Math.max(10, maxPostosTextLength + 2);

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const safeName = (leader?.name || 'LIDER').replace(/[^a-z0-9]/gi, '_').toUpperCase();
    saveAs(blob, `LAYOUT_LIDER_${safeName}.xlsx`);
};

export const exportModelLayout = async (model: string, workstations: any[], employees: any[], leaderName: string, targetLeaderMatricula: string) => {
    try {
        const workbook = new ExcelJS.Workbook();
        const response = await fetch('/template_layout.xlsx');
        if (!response.ok) throw new Error('Erro 404: template_layout.xlsx');
        const buffer = await response.arrayBuffer();
        await workbook.xlsx.load(buffer);
        const sheet = workbook.worksheets[0];
        if (!sheet) throw new Error('Aba 1 não encontrada');
        // Injeta o nome do modelo dinamicamente no cabeçalho da planilha
        try {
            const titleCell = sheet.getCell('A1');
            titleCell.value = `LAYOUT DO MODELO: ${String(model || 'N/A').toUpperCase()}`;
        } catch (e) { console.warn('Falha ao injetar título do modelo', e); }

        // BARREIRA DE LIDERANÇA: Filtra apenas subordinados diretos do líder alvo
        const validEmployees = (Array.isArray(employees) ? employees : []).filter(emp =>
            String(emp.superiorId || emp.leader || '').trim() === String(targetLeaderMatricula).trim()
        );

        const normalize = (value: any) => String(value || '').trim();
        const workstationMatchesModel = (workstation: any) => {
            const workstationModel = normalize(workstation?.modelName);
            const targetModel = normalize(model);
            return workstationModel === targetModel || workstationModel.substring(0, 7) === targetModel;
        };

        const modelWorkstations = [...(Array.isArray(workstations) ? workstations : [])]
            .filter(workstationMatchesModel)
            .sort((a, b) => (Number(a?.order) || 0) - (Number(b?.order) || 0));

        const thinBorder: Partial<ExcelJS.Borders> = {
            top: { style: 'thin' },
            left: { style: 'thin' },
            bottom: { style: 'thin' },
            right: { style: 'thin' }
        };
        const applyRowBorderABC = (row: ExcelJS.Row) => {
            row.getCell(1).border = thinBorder;
            row.getCell(2).border = thinBorder;
            row.getCell(3).border = thinBorder;
        };

        let safeLayouts: any[] = [];
        try {
            const result = await apiFetch(`/layout?modelo=${encodeURIComponent(model)}`);
            safeLayouts = Array.isArray(result) ? result : [];
        } catch (apiErr) {
            console.warn('Aviso: falha ao buscar layouts, assumindo array vazio:', apiErr);
        }
        const postosDoModelo = new Set(modelWorkstations.map((w: any) => normalize(w?.name)));
        const montadorEmployees = validEmployees
            .filter((emp: any) => String(emp?.role || '').toUpperCase().includes('MONTADOR(A)'));
        const employeeByMatricula = new Map(montadorEmployees.map((emp: any) => [String(emp?.matricula || ''), emp]));

        const currentByMatricula = new Map<string, any>();
        safeLayouts
            .filter((layout: any) => !!layout?.postoAtual)
            .forEach((layout: any) => {
                currentByMatricula.set(String(layout?.matricula || ''), layout);
            });

        // Rastreador de matrículas já inseridas na planilha
        const allocatedMatriculas = new Set<string>();

        let rowNumber = 3;

        modelWorkstations.forEach((workstation: any) => {
            const postoName = normalize(workstation?.name);
            const currentForPost = safeLayouts
                .filter((layout: any) => !!layout?.postoAtual && normalize(layout?.ordemPosto) === postoName)
                .map((layout: any) => employeeByMatricula.get(String(layout?.matricula || '')))
                .filter(Boolean)
                .sort((a: any, b: any) => normalize(a?.fullName).localeCompare(normalize(b?.fullName)));

            currentForPost.forEach((employee: any) => {
                const row = sheet.getRow(rowNumber);
                row.getCell(1).value = employee?.matricula || '';
                row.getCell(2).value = employee?.fullName || '';
                row.getCell(3).value = postoName;
                applyRowBorderABC(row);
                allocatedMatriculas.add(String(employee?.matricula || '').trim());
                rowNumber++;
            });

            if (currentForPost.length === 0) {
                const row = sheet.getRow(rowNumber);
                row.getCell(1).value = '-';
                row.getCell(2).value = '-';
                row.getCell(3).value = postoName;
                applyRowBorderABC(row);
                rowNumber++;
            }
        });

        const habilitadosMatriculas = new Set(
            safeLayouts
                .map((layout: any) => String(layout?.matricula || ''))
                .filter(Boolean)
        );

        const postoADefinir = Array.from(habilitadosMatriculas)
            .map((matricula) => {
                const current = currentByMatricula.get(matricula);
                const currentPosto = normalize(current?.ordemPosto);
                const hasCurrentInModel = !!current && postosDoModelo.has(currentPosto);
                if (hasCurrentInModel) return null;
                return employeeByMatricula.get(matricula) || null;
            })
            .filter(Boolean)
            .sort((a: any, b: any) => normalize(a?.fullName).localeCompare(normalize(b?.fullName)));

        postoADefinir.forEach((employee: any) => {
            const row = sheet.getRow(rowNumber);
            row.getCell(1).value = employee?.matricula || '';
            row.getCell(2).value = employee?.fullName || '';
            row.getCell(3).value = 'POSTO A DEFINIR';
            applyRowBorderABC(row);
            allocatedMatriculas.add(String(employee?.matricula || '').trim());
            rowNumber++;
        });

        // ── NÃO ALOCADOS: Apenas MONTADOR(A) da equipe sem nenhum posto ──
        const unallocatedEmployees = validEmployees
            .filter(emp =>
                !allocatedMatriculas.has(String(emp?.matricula || '').trim()) &&
                String(emp?.role || '').toUpperCase().includes('MONTADOR(A)')
            )
            .sort((a: any, b: any) => normalize(a?.fullName).localeCompare(normalize(b?.fullName)));

        unallocatedEmployees.forEach((employee: any, index: number) => {
            const row = sheet.getRow(rowNumber);
            row.getCell(1).value = employee?.matricula || '';
            row.getCell(2).value = employee?.fullName || '';
            row.getCell(3).value = 'POSTO A DEFINIR';
            applyRowBorderABC(row);
            // Zebrado laranja direto na criação da linha
            if (index % 2 === 1) {
                row.eachCell((cell) => {
                    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCE4D6' } };
                });
            }
            rowNumber++;
        });

        // ── ZEBRA STRIPING DINÂMICO (Azul → Laranja) ──
        let useOrangeTheme = false;
        let rowsSincePostoADefinir = 0;

        for (let ri = 4; ri < rowNumber; ri++) {
            const row = sheet.getRow(ri);
            const cellCValue = String(row.getCell(3).value || '').toUpperCase();

            if (cellCValue.includes('POSTO A DEFINIR')) {
                useOrangeTheme = true;
                rowsSincePostoADefinir = 1;
            }

            const isZebraRow = (ri % 2 === 0);

            if (isZebraRow) {
                if (!useOrangeTheme) {
                    // Azul Escuro, Texto 2, Mais Claro 80%
                    row.eachCell((cell) => {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCE6F1' } };
                    });
                } else if (rowsSincePostoADefinir > 1) {
                    // Laranja, Ênfase 6, Mais Claro 80%
                    row.eachCell((cell) => {
                        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCE4D6' } };
                    });
                }
            }

            if (useOrangeTheme && rowsSincePostoADefinir === 1) {
                rowsSincePostoADefinir = 2;
            }
        }

        const outputBuffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([outputBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const firstName = String(leaderName || 'LIDER').trim().split(/\s+/)[0] || 'LIDER';
        const safeFirstName = firstName.replace(/[^a-z0-9]/gi, '_');
        const safeModel = String(model || '').replace(/[^a-z0-9]/gi, '_');
        saveAs(blob, `layout_${safeFirstName}_${safeModel}.xlsx`);
    } catch (error: any) {
        console.error('Erro em exportModelLayout:', error);
        alert(`Falha ao gerar Excel: ${error?.message || 'Erro interno desconhecido'}`);
    }
};

export const exportWorkstationsByModel = async (workstations: any[]) => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Postos de Trabalho');

    sheet.columns = [
        { header: 'Modelo', key: 'modelo', width: 20 },
        { header: 'ID', key: 'id', width: 10 },
        { header: 'Posto de Trabalho', key: 'posto', width: 30 },
        { header: 'Pessoas Necessárias', key: 'pessoas', width: 20 }
    ];

    sheet.getRow(1).eachCell(cell => { cell.style = commonHeaderStyle as any; });

    // Grouping workstations by model
    const sortedWks = [...workstations].sort((a, b) => a.modelName.localeCompare(b.modelName));

    sortedWks.forEach(wks => {
        const row = sheet.addRow({
            modelo: wks.modelName,
            id: wks.id,
            posto: wks.name,
            pessoas: wks.peopleNeeded
        });
        row.eachCell(cell => { cell.style = commonDataStyle as any; });
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(blob, `POSTOS_DE_TRABALHO.xlsx`);
};

export const exportGloveControl = async (displayList: any[], leaderName: string) => {
    await exportGloveControlTemplate(displayList, leaderName);
};

export const exportGloveControlTemplate = async (employees: any[], leaderName: string = '') => {
    try {
        const workbook = new ExcelJS.Workbook();

        const response = await fetch('/template_luvas.xlsx');
        if (!response.ok) throw new Error('Erro 404: template_luvas.xlsx não encontrado na pasta public');
        const buffer = await response.arrayBuffer();
        await workbook.xlsx.load(buffer);

        const sheet = workbook.worksheets[0];
        if (!sheet) throw new Error('Aba 1 não encontrada no template');

        const getRolePriority = (role: string) => {
            const r = (role || '').toLowerCase();
            if (r.includes('lider') || r.includes('líder')) return 0;
            if (r.includes('operador multifuncional')) return 1;
            if (r.includes('alimentador')) return 2;
            return 3;
        };

        const safeEmployees = Array.isArray(employees) ? employees : [];
        const sorted = [...safeEmployees].sort((a, b) => {
            const roleA = (a?.role || '').toLowerCase();
            const roleB = (b?.role || '').toLowerCase();
            return getRolePriority(roleA) - getRolePriority(roleB);
        });

        const thinBorder: Partial<ExcelJS.Borders> = {
            top: { style: 'thin' }, left: { style: 'thin' },
            bottom: { style: 'thin' }, right: { style: 'thin' },
        };
        const applyBorder = (cell: ExcelJS.Cell) => { cell.border = thinBorder; };
        const leftAlignment: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'left' };
        const centerAlignment: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center' };
        const highlightFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFF00' } };

        type RowEntry = { name: string; matricula: string; role: string; sizeDisplay: string; gloveType: string; fValue: number };
        const rowData: RowEntry[] = sorted.map(emp => {
            const role = emp?.role || '';
            const gloveType = emp?.gloveType || '';
            const gloveTypeLower = (emp?.gloveType || '').toLowerCase();
            const trocasExtras = isNaN(Number(emp?.gloveExchanges)) ? 0 : Number(emp?.gloveExchanges);
            const sizeDisplay = `${emp?.gloveSize || ''}${gloveTypeLower.includes('dedinho') ? '(D)' : ''}`.trim();
            const fValue = 1 + trocasExtras;
            return {
                name: emp?.fullName || emp?.name || '',
                matricula: emp?.matricula || '',
                role,
                sizeDisplay,
                gloveType,
                fValue,
            };
        });

        // Main data A-F from row 3
        let currentRow = 3;
        rowData.forEach(rd => {
            const row = sheet.getRow(currentRow);
            row.getCell(1).value = rd.name;
            row.getCell(2).value = rd.matricula;
            row.getCell(3).value = rd.role;
            row.getCell(4).value = rd.sizeDisplay;
            row.getCell(5).value = rd.gloveType;
            row.getCell(6).value = rd.fValue;
            [1, 2, 3, 4, 5, 6].forEach(col => applyBorder(row.getCell(col)));
            row.getCell(1).alignment = leftAlignment;
            row.getCell(2).alignment = centerAlignment;
            row.getCell(3).alignment = centerAlignment;
            row.getCell(4).alignment = centerAlignment;
            row.getCell(5).alignment = centerAlignment;
            row.getCell(6).alignment = centerAlignment;

            if ((rd.role || '').toUpperCase() !== 'MONTADOR(A)') {
                row.getCell(3).font = { bold: true };
                row.getCell(3).fill = highlightFill;
            }

            if ((rd.sizeDisplay || '').includes('(D)')) {
                row.getCell(4).font = { bold: true };
                row.getCell(4).fill = highlightFill;
            }

            if ((rd.gloveType || '').toLowerCase().includes('dedinho')) {
                row.getCell(5).font = { bold: true };
                row.getCell(5).fill = highlightFill;
            }

            if (rd.fValue > 1) {
                row.getCell(6).font = { bold: true };
                row.getCell(6).fill = highlightFill;
            }
            currentRow++;
        });

        // Size summary H:I from row 3
        const sizeMap: Record<string, number> = {};
        const sizeOrder: string[] = [];
        rowData.forEach(rd => {
            if (!rd.sizeDisplay) return;
            if (sizeMap[rd.sizeDisplay] === undefined) {
                sizeMap[rd.sizeDisplay] = 0;
                sizeOrder.push(rd.sizeDisplay);
            }
            sizeMap[rd.sizeDisplay] += rd.fValue;
        });

        let sizeRow = 3;
        let sizeTotalQty = 0;
        sizeOrder.forEach(size => {
            const qty = sizeMap[size];
            const row = sheet.getRow(sizeRow);
            row.getCell(8).value = size;
            row.getCell(9).value = qty;
            applyBorder(row.getCell(8));
            applyBorder(row.getCell(9));
            row.getCell(8).alignment = centerAlignment;
            row.getCell(9).alignment = centerAlignment;
            sizeTotalQty += qty;
            sizeRow++;
        });

        const sizeTotalRow = sheet.getRow(sizeRow);
        sizeTotalRow.getCell(8).value = 'TOTAL';
        sizeTotalRow.getCell(9).value = sizeTotalQty;
        applyBorder(sizeTotalRow.getCell(8));
        applyBorder(sizeTotalRow.getCell(9));
        sizeTotalRow.getCell(8).alignment = centerAlignment;
        sizeTotalRow.getCell(9).alignment = centerAlignment;
        sizeTotalRow.getCell(8).font = { bold: true };
        sizeTotalRow.getCell(8).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
        sizeTotalRow.getCell(9).font = { bold: true };
        sizeTotalRow.getCell(9).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };

        // Role summary K:L from row 3
        const roleMap: Record<string, number> = {};
        const roleOrder: string[] = [];
        rowData.forEach(rd => {
            if (!rd.role) return;
            if (roleMap[rd.role] === undefined) {
                roleMap[rd.role] = 0;
                roleOrder.push(rd.role);
            }
            roleMap[rd.role] += 1;
        });

        let roleRow = 3;
        let roleTotalQty = 0;
        roleOrder.forEach(role => {
            const qty = roleMap[role];
            const row = sheet.getRow(roleRow);
            row.getCell(11).value = role;
            row.getCell(12).value = qty;
            applyBorder(row.getCell(11));
            applyBorder(row.getCell(12));
            row.getCell(11).alignment = centerAlignment;
            row.getCell(12).alignment = centerAlignment;
            roleTotalQty += qty;
            roleRow++;
        });

        const roleTotalRow = sheet.getRow(roleRow);
        roleTotalRow.getCell(11).value = 'TOTAL';
        roleTotalRow.getCell(12).value = roleTotalQty;
        applyBorder(roleTotalRow.getCell(11));
        applyBorder(roleTotalRow.getCell(12));
        roleTotalRow.getCell(11).alignment = centerAlignment;
        roleTotalRow.getCell(12).alignment = centerAlignment;
        roleTotalRow.getCell(11).font = { bold: true };
        roleTotalRow.getCell(11).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };
        roleTotalRow.getCell(12).font = { bold: true };
        roleTotalRow.getCell(12).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9D9D9' } };

        const outputBuffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([outputBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        const weekNum = getWeekNumber(new Date());
        const firstName = String(leaderName && leaderName !== 'Geral' ? leaderName : 'Lider').trim().split(/\s+/)[0];
        saveAs(blob, `Controle de luvas_${firstName}_Semana${weekNum}.xlsx`);
    } catch (error) {
        console.error('Erro na geração de luvas:', error);
        throw error;
    }
};

export const exportGloveConsolidatedReport = async (employeesData: any[], usersData: any[]) => {
    try {
        const workbook = new ExcelJS.Workbook();
        const response = await fetch('/template_luvas-ttl.xlsx');
        if (!response.ok) throw new Error('Erro 404: template_luvas-ttl.xlsx não encontrado na pasta public');
        const buffer = await response.arrayBuffer();
        await workbook.xlsx.load(buffer);

        const sheet = workbook.worksheets[0];
        if (!sheet) throw new Error('Aba 1 não encontrada');

        sheet.getColumn(1).width = 15;
        sheet.getColumn(2).width = 15;
        sheet.getColumn(3).width = 15;
        sheet.getColumn(4).width = 15;

        const thinBorder: Partial<ExcelJS.Borders> = {
            top: { style: 'thin' }, left: { style: 'thin' },
            bottom: { style: 'thin' }, right: { style: 'thin' },
        };
        const applyBorder = (cell: ExcelJS.Cell) => { cell.border = thinBorder; };
        const centerAlign: Partial<ExcelJS.Alignment> = { vertical: 'middle', horizontal: 'center' };
        const headerFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFBFBFBF' } };

        const leaderMap = new Map(usersData.map(u => [u.matricula, u.name]));

        const shifts = ['1º TURNO', '2º TURNO'];
        let currentRow = 2; // start row

        for (const shift of shifts) {
            const shiftEmployees = employeesData.filter(emp => emp.shift === shift && emp.superiorId);

            const groups: Record<string, { sizes: Record<string, number>, roles: Record<string, number>, totalGloves: number, totalPeople: number }> = {};
            const excludedRoles = ['SUPERVISOR', 'TÉCNICO DE PROCESSO', 'TECNICO DE PROCESSO', 'COORDENADOR'];

            shiftEmployees.forEach(emp => {
                // 1. Identifica o líder
                const leaderId = emp.superiorId || emp.leader;
                if (!leaderId) return;

                const leaderObj = usersData.find(u => u.matricula === leaderId);

                // BARREIRA 1: Se o líder for um Supervisor ou Técnico, ignora a criação deste grupo
                if (leaderObj && excludedRoles.includes(leaderObj.role?.toUpperCase() || '')) {
                    return;
                }

                // BARREIRA 2: Se o colaborador atual for Supervisor ou Técnico, não contabiliza
                if (excludedRoles.includes(emp.role?.toUpperCase() || '')) {
                    return;
                }

                const leaderName = leaderObj ? leaderObj.name : leaderId;

                // INJEÇÃO DA LUVA DO LÍDER (Executa apenas 1x na criação do container da equipe)
                if (!groups[leaderName]) {
                    groups[leaderName] = { sizes: {}, roles: {}, totalGloves: 0, totalPeople: 0 };

                    // Puxa o cadastro do PRÓPRIO líder para contar sua luva e cargo
                    const leaderEmployeeObj = employeesData.find(e => e.matricula === leaderId);
                    if (leaderEmployeeObj) {
                        const gloveType = String(leaderEmployeeObj.gloveType || '').toLowerCase();
                        const gloveSize = String(leaderEmployeeObj.gloveSize || '').trim();
                        const leaderSize = gloveSize ? `${gloveSize}${gloveType.includes('dedinho') ? ' (D)' : ''}` : 'Não informado';

                        const exchanges = isNaN(Number(leaderEmployeeObj.gloveExchanges)) ? 0 : Number(leaderEmployeeObj.gloveExchanges);
                        const leaderQty = 1 + exchanges;
                        const leaderRole = leaderEmployeeObj.role || 'LÍDER';

                        groups[leaderName].sizes[leaderSize] = leaderQty;
                        groups[leaderName].roles[leaderRole] = 1;
                        groups[leaderName].totalGloves = leaderQty;
                        groups[leaderName].totalPeople = 1;
                    }
                }

                // CONTABILIZA O LIDERADO ATUAL
                const gloveTypeLower = (emp?.gloveType || '').toLowerCase();
                const sizeDisplayRaw = String(emp?.gloveSize || '').trim();
                const size = sizeDisplayRaw ? `${sizeDisplayRaw}${gloveTypeLower.includes('dedinho') ? ' (D)' : ''}` : 'Não informado';

                const exchanges = isNaN(Number(emp?.gloveExchanges)) ? 0 : Number(emp?.gloveExchanges);
                const qty = 1 + exchanges;
                const role = emp.role || 'Não informada';

                groups[leaderName].sizes[size] = (groups[leaderName].sizes[size] || 0) + qty;
                groups[leaderName].roles[role] = (groups[leaderName].roles[role] || 0) + 1;
                groups[leaderName].totalGloves += qty;
                groups[leaderName].totalPeople += 1;
            });

            const leaderNames = Object.keys(groups).sort((a, b) => a.localeCompare(b));

            for (const lName of leaderNames) {
                const leaderGroup = groups[lName];

                // Leader Header
                sheet.mergeCells(currentRow, 1, currentRow, 4);
                const lCell = sheet.getCell(currentRow, 1);
                lCell.value = `LÍDER: ${lName.toUpperCase()} / ${shift}`;
                lCell.font = { bold: true };
                lCell.fill = headerFill;
                lCell.alignment = centerAlign;
                applyBorder(lCell);
                sheet.getCell(currentRow, 2).border = thinBorder;
                sheet.getCell(currentRow, 3).border = thinBorder;
                sheet.getCell(currentRow, 4).border = thinBorder;
                currentRow += 2; // skip 1 row

                // Section Titles
                sheet.mergeCells(currentRow, 1, currentRow, 2);
                const s1 = sheet.getCell(currentRow, 1);
                s1.value = 'QTY DE LUVAS';
                s1.font = { bold: true }; s1.fill = headerFill; s1.alignment = centerAlign;
                applyBorder(s1); applyBorder(sheet.getCell(currentRow, 2));

                sheet.mergeCells(currentRow, 3, currentRow, 4);
                const s2 = sheet.getCell(currentRow, 3);
                s2.value = 'QTY DE PESSOAS';
                s2.font = { bold: true }; s2.fill = headerFill; s2.alignment = centerAlign;
                applyBorder(s2); applyBorder(sheet.getCell(currentRow, 4));
                currentRow++;

                // Subtitles
                const subtitles = ['TAMANHO', 'QTY', 'CARGO', 'QTY'];
                subtitles.forEach((text, idx) => {
                    const c = sheet.getCell(currentRow, idx + 1);
                    c.value = text;
                    c.font = { bold: true }; c.fill = headerFill; c.alignment = centerAlign;
                    applyBorder(c);
                });
                currentRow++;

                const gloves = Object.entries(leaderGroup.sizes).sort((a, b) => a[0].localeCompare(b[0]));
                const roles = Object.entries(leaderGroup.roles).sort((a, b) => a[0].localeCompare(b[0]));

                const maxRows = Math.max(gloves.length, roles.length);

                let totalGloves = 0;
                let totalPeople = 0;

                for (let i = 0; i < maxRows; i++) {
                    // Gloves side
                    if (i < gloves.length) {
                        sheet.getCell(currentRow, 1).value = gloves[i][0];
                        sheet.getCell(currentRow, 2).value = gloves[i][1];
                        totalGloves += gloves[i][1];
                    } else {
                        sheet.getCell(currentRow, 1).value = '';
                        sheet.getCell(currentRow, 2).value = '';
                    }
                    applyBorder(sheet.getCell(currentRow, 1));
                    applyBorder(sheet.getCell(currentRow, 2));
                    sheet.getCell(currentRow, 1).alignment = centerAlign;
                    sheet.getCell(currentRow, 2).alignment = centerAlign;

                    // Roles side
                    if (i < roles.length) {
                        sheet.getCell(currentRow, 3).value = roles[i][0];
                        sheet.getCell(currentRow, 4).value = roles[i][1];
                        totalPeople += roles[i][1];
                    } else {
                        sheet.getCell(currentRow, 3).value = '';
                        sheet.getCell(currentRow, 4).value = '';
                    }
                    applyBorder(sheet.getCell(currentRow, 3));
                    applyBorder(sheet.getCell(currentRow, 4));
                    sheet.getCell(currentRow, 3).alignment = centerAlign;
                    sheet.getCell(currentRow, 4).alignment = centerAlign;

                    currentRow++;
                }

                // Totals
                const totalsText = ['TOTAL', totalGloves, 'TOTAL', totalPeople];
                totalsText.forEach((text, idx) => {
                    const c = sheet.getCell(currentRow, idx + 1);
                    c.value = text;
                    c.font = { bold: true }; c.fill = headerFill; c.alignment = centerAlign;
                    applyBorder(c);
                });

                currentRow += 2; // 1 blank row between blocks
            }
        }

        const outputBuffer = await workbook.xlsx.writeBuffer();
        const blob = new Blob([outputBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
        saveAs(blob, `Relatorio_TTL_Luvas.xlsx`);
    } catch (error) {
        console.error('Erro na exportação consolidada de luvas:', error);
        throw error;
    }
};

import { Difficulty, PaperTemplate, Question, QuestionType } from '../types/exam';

function normalizeType(raw?: string): QuestionType {
  const val = (raw || '').trim().toLowerCase();
  if (val.includes('mcq') || val.includes('multiple') || val.includes('choice')) return 'MCQ';
  if (val.includes('long') || val.includes('essay') || val.includes('descriptive')) return 'Long Answer';
  if (val.includes('num') || val.includes('calc') || val.includes('math')) return 'Numerical';
  return 'Short Answer';
}

function normalizeDifficulty(raw?: string): Difficulty {
  const val = (raw || '').trim().toLowerCase();
  if (val.startsWith('e')) return 'Easy';
  if (val.startsWith('h')) return 'Hard';
  return 'Medium';
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (inQuotes) {
      if (char === '"' && nextChar === '"') {
        currentField += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        currentField += char;
      }
    } else {
      if (char === '"') {
        inQuotes = true;
      } else if (char === ',') {
        currentRow.push(currentField.trim());
        currentField = '';
      } else if (char === '\n') {
        currentRow.push(currentField.trim());
        if (currentRow.some((cell) => cell.length > 0)) {
          rows.push(currentRow);
        }
        currentRow = [];
        currentField = '';
      } else {
        currentField += char;
      }
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export function parseQuestionBankCsv(csvText: string): Question[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));

  const findIndex = (candidates: string[]) =>
    headers.findIndex((h) => candidates.some((c) => h === c || h.includes(c)));

  const idxText = findIndex(['questiontext', 'question', 'text', 'prompt', 'statement']);
  const idxType = findIndex(['type', 'questiontype', 'qtype', 'format']);
  const idxDiff = findIndex(['difficulty', 'level', 'bloom']);
  const idxTopic = findIndex(['topic', 'subject', 'unit', 'module', 'chapter']);
  const idxMarks = findIndex(['marks', 'points', 'score', 'weight']);
  const idxOptions = findIndex(['options', 'choices']);
  const idxOptA = findIndex(['optiona', 'opta', 'choicea', 'a']);
  const idxOptB = findIndex(['optionb', 'optb', 'choiceb', 'b']);
  const idxOptC = findIndex(['optionc', 'optc', 'choicec', 'c']);
  const idxOptD = findIndex(['optiond', 'optd', 'choiced', 'd']);
  const idxAnswer = findIndex(['correctanswer', 'answer', 'key', 'correct']);
  const idxNotes = findIndex(['solutionnotes', 'solution', 'explanation', 'rubric', 'notes']);

  const textCol = idxText >= 0 ? idxText : 0;
  const parsed: Question[] = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const qText = (row[textCol] || '').trim();
    if (!qText) continue;

    let options: string[] | undefined;
    if (idxOptA >= 0 || idxOptB >= 0 || idxOptC >= 0 || idxOptD >= 0) {
      const collected = [idxOptA, idxOptB, idxOptC, idxOptD]
        .filter((idx) => idx >= 0 && row[idx] && row[idx].trim().length > 0)
        .map((idx) => row[idx].trim());
      if (collected.length > 0) options = collected;
    } else if (idxOptions >= 0 && row[idxOptions]) {
      const split = row[idxOptions]
        .split(/[|;]/)
        .map((s) => s.trim())
        .filter(Boolean);
      if (split.length > 0) options = split;
    }

    const type = normalizeType(idxType >= 0 ? row[idxType] : options && options.length >= 2 ? 'MCQ' : 'Short Answer');
    const difficulty = normalizeDifficulty(idxDiff >= 0 ? row[idxDiff] : 'Medium');
    const topic = (idxTopic >= 0 && row[idxTopic] ? row[idxTopic] : 'General').trim();
    const rawMarks = idxMarks >= 0 ? parseFloat(row[idxMarks]) : NaN;
    const marks = Number.isFinite(rawMarks) && rawMarks > 0 ? rawMarks : type === 'MCQ' ? 2 : type === 'Long Answer' ? 10 : 5;
    let correctAnswer = idxAnswer >= 0 ? (row[idxAnswer] || '').trim() : undefined;

    // Resolve letter answers (e.g. "A", "B") to actual option text if options exist
    if (options && options.length > 0 && correctAnswer && /^[A-Da-d]$/.test(correctAnswer)) {
      const letterIdx = correctAnswer.toUpperCase().charCodeAt(0) - 65;
      if (options[letterIdx]) {
        correctAnswer = options[letterIdx];
      }
    }

    const solutionNotes = idxNotes >= 0 ? (row[idxNotes] || '').trim() : undefined;

    parsed.push({
      id: `q-imp-${Date.now()}-${r}-${Math.random().toString(36).slice(2, 6)}`,
      text: qText,
      type,
      difficulty,
      topic,
      marks,
      options: type === 'MCQ' ? options || ['Option A', 'Option B', 'Option C', 'Option D'] : undefined,
      correctAnswer: correctAnswer || undefined,
      solutionNotes: solutionNotes || undefined,
    });
  }

  return parsed;
}

export function parseQuestionBankJson(jsonText: string): Question[] {
  const data = JSON.parse(jsonText);
  const items = Array.isArray(data) ? data : Array.isArray(data?.questions) ? data.questions : [];
  if (!Array.isArray(items)) return [];

  return items
    .filter((item) => item && typeof item.text === 'string' && item.text.trim().length > 0)
    .map((item, idx) => {
      const type = normalizeType(item.type);
      const options = Array.isArray(item.options)
        ? item.options.map((o: unknown) => String(o).trim()).filter(Boolean)
        : undefined;
      return {
        id: typeof item.id === 'string' && item.id.trim() ? item.id : `q-json-${Date.now()}-${idx}`,
        text: item.text.trim(),
        type,
        difficulty: normalizeDifficulty(item.difficulty),
        topic: typeof item.topic === 'string' && item.topic.trim() ? item.topic.trim() : 'General',
        marks: typeof item.marks === 'number' && item.marks > 0 ? item.marks : 5,
        options: type === 'MCQ' ? options || ['Option A', 'Option B', 'Option C', 'Option D'] : undefined,
        correctAnswer: typeof item.correctAnswer === 'string' ? item.correctAnswer.trim() : undefined,
        solutionNotes: typeof item.solutionNotes === 'string' ? item.solutionNotes.trim() : undefined,
      };
    });
}

export function parsePlainTextQuestions(
  rawText: string,
  defaults: { type: QuestionType; difficulty: Difficulty; topic: string; marks: number }
): Question[] {
  const blocks = rawText
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  // If single newline separated list without blank lines, split per line
  const items =
    blocks.length === 1 && blocks[0].includes('\n')
      ? blocks[0]
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean)
      : blocks;

  return items.map((block, idx) => {
    const cleaned = block.replace(/^(Q?\d+[.):]\s*)/i, '').trim();
    return {
      id: `q-txt-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      text: cleaned,
      type: defaults.type,
      difficulty: defaults.difficulty,
      topic: defaults.topic.trim() || 'General',
      marks: defaults.marks > 0 ? defaults.marks : 5,
      options: defaults.type === 'MCQ' ? ['Option A', 'Option B', 'Option C', 'Option D'] : undefined,
    };
  });
}

function escapeCsvCell(val: string | number | undefined): string {
  const str = val === undefined || val === null ? '' : String(val);
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportQuestionBankToCsv(questions: Question[]): string {
  const headers = [
    'ID',
    'Question',
    'Type',
    'Difficulty',
    'Topic',
    'Marks',
    'Option A',
    'Option B',
    'Option C',
    'Option D',
    'Correct Answer',
    'Solution Notes',
  ];

  const lines = [headers.join(',')];
  for (const q of questions) {
    const opts = q.options || [];
    lines.push(
      [
        escapeCsvCell(q.id),
        escapeCsvCell(q.text),
        escapeCsvCell(q.type),
        escapeCsvCell(q.difficulty),
        escapeCsvCell(q.topic),
        escapeCsvCell(q.marks),
        escapeCsvCell(opts[0] || ''),
        escapeCsvCell(opts[1] || ''),
        escapeCsvCell(opts[2] || ''),
        escapeCsvCell(opts[3] || ''),
        escapeCsvCell(q.correctAnswer || ''),
        escapeCsvCell(q.solutionNotes || ''),
      ].join(',')
    );
  }
  return lines.join('\n');
}

export function parsePaperTemplateJson(jsonText: string): PaperTemplate {
  const data = JSON.parse(jsonText);
  if (!data || typeof data !== 'object' || !Array.isArray(data.sections)) {
    throw new Error('Invalid template JSON: missing sections array.');
  }
  return {
    institutionName: String(data.institutionName || 'Institution Name'),
    departmentName: String(data.departmentName || 'Department Name'),
    examTitle: String(data.examTitle || 'Examination'),
    courseCode: String(data.courseCode || 'COURSE-101'),
    courseTitle: String(data.courseTitle || 'Course Title'),
    duration: String(data.duration || '2 Hours'),
    examDate: String(data.examDate || ''),
    headerNote: String(data.headerNote || ''),
    showStudentFields: typeof data.showStudentFields === 'boolean' ? data.showStudentFields : true,
    instructions: Array.isArray(data.instructions)
      ? data.instructions.map((s: unknown) => String(s))
      : [],
    sections: data.sections.map((sec: Record<string, unknown>, idx: number) => ({
      id: typeof sec.id === 'string' && sec.id ? sec.id : `sec-${Date.now()}-${idx}`,
      title: String(sec.title || `Section ${String.fromCharCode(65 + idx)}`),
      instructions: String(sec.instructions || ''),
      questionCount: Math.max(1, Number(sec.questionCount) || 1),
      marksPerQuestion: Math.max(1, Number(sec.marksPerQuestion) || 2),
      questionType:
        sec.questionType === 'Any'
          ? 'Any'
          : normalizeType(typeof sec.questionType === 'string' ? sec.questionType : 'Short Answer'),
      difficulty:
        sec.difficulty === 'Mixed'
          ? 'Mixed'
          : normalizeDifficulty(typeof sec.difficulty === 'string' ? sec.difficulty : 'Medium'),
      topic: typeof sec.topic === 'string' && sec.topic ? sec.topic : 'All',
      enableInternalChoice: Boolean(sec.enableInternalChoice),
    })),
  };
}

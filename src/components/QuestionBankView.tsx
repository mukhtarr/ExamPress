import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Pencil,
  Copy,
  X,
  Check,
} from 'lucide-react';
import { Difficulty, Question, QuestionType } from '../types/exam';
import {
  exportQuestionBankToCsv,
  parsePlainTextQuestions,
  parseQuestionBankCsv,
  parseQuestionBankJson,
} from '../utils/parsers';
import { triggerBlobDownload } from '../utils/exporters';
import { SAMPLE_QUESTION_BANK } from '../data/sampleData';

interface QuestionBankViewProps {
  bank: Question[];
  onChangeBank: (next: Question[]) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
  onProceedToTemplate: () => void;
}

const QUESTION_TYPES: QuestionType[] = ['MCQ', 'Short Answer', 'Long Answer', 'Numerical'];
const DIFFICULTIES: Difficulty[] = ['Easy', 'Medium', 'Hard'];

const emptyFormState = (): Omit<Question, 'id'> => ({
  text: '',
  type: 'Short Answer',
  difficulty: 'Medium',
  topic: 'Algorithms',
  marks: 5,
  options: ['', '', '', ''],
  correctAnswer: '',
  solutionNotes: '',
});

export const QuestionBankView: React.FC<QuestionBankViewProps> = ({
  bank,
  onChangeBank,
  onNotify,
  onProceedToTemplate,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<QuestionType | 'All'>('All');
  const [diffFilter, setDiffFilter] = useState<Difficulty | 'All'>('All');
  const [topicFilter, setTopicFilter] = useState<string>('All');

  // Add/Edit Modal
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<Omit<Question, 'id'>>(emptyFormState());

  // Bulk Paste Modal
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteType, setPasteType] = useState<QuestionType>('Short Answer');
  const [pasteDifficulty, setPasteDifficulty] = useState<Difficulty>('Medium');
  const [pasteTopic, setPasteTopic] = useState('General');
  const [pasteMarks, setPasteMarks] = useState(5);

  // Confirm Clear state
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const topics = useMemo(() => {
    const set = new Set<string>();
    bank.forEach((q) => {
      if (q.topic.trim()) set.add(q.topic.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [bank]);

  const filtered = useMemo(() => {
    const qLower = search.trim().toLowerCase();
    return bank.filter((q) => {
      if (typeFilter !== 'All' && q.type !== typeFilter) return false;
      if (diffFilter !== 'All' && q.difficulty !== diffFilter) return false;
      if (topicFilter !== 'All' && q.topic !== topicFilter) return false;
      if (
        qLower &&
        !q.text.toLowerCase().includes(qLower) &&
        !q.topic.toLowerCase().includes(qLower) &&
        !(q.correctAnswer || '').toLowerCase().includes(qLower)
      ) {
        return false;
      }
      return true;
    });
  }, [bank, search, typeFilter, diffFilter, topicFilter]);

  const stats = useMemo(() => {
    const totalMarks = bank.reduce((sum, q) => sum + q.marks, 0);
    const byType = QUESTION_TYPES.map((t) => ({
      type: t,
      count: bank.filter((q) => q.type === t).length,
    }));
    return { totalMarks, byType };
  }, [bank]);

  const openAddModal = () => {
    setEditingId(null);
    setForm(emptyFormState());
    setIsFormOpen(true);
  };

  const openEditModal = (q: Question) => {
    setEditingId(q.id);
    setForm({
      text: q.text,
      type: q.type,
      difficulty: q.difficulty,
      topic: q.topic,
      marks: q.marks,
      options: q.options && q.options.length > 0 ? [...q.options] : ['', '', '', ''],
      correctAnswer: q.correctAnswer || '',
      solutionNotes: q.solutionNotes || '',
    });
    setIsFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.text.trim()) {
      onNotify('Question text cannot be empty.', 'error');
      return;
    }

    const cleanedOptions =
      form.type === 'MCQ'
        ? (form.options || []).map((o) => o.trim()).filter(Boolean)
        : undefined;

    if (form.type === 'MCQ' && (!cleanedOptions || cleanedOptions.length < 2)) {
      onNotify('Multiple choice questions require at least 2 options.', 'error');
      return;
    }

    const payload: Question = {
      id: editingId || `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: form.text.trim(),
      type: form.type,
      difficulty: form.difficulty,
      topic: form.topic.trim() || 'General',
      marks: Math.max(1, Number(form.marks) || 1),
      options: cleanedOptions,
      correctAnswer: form.correctAnswer?.trim() || undefined,
      solutionNotes: form.solutionNotes?.trim() || undefined,
    };

    if (editingId) {
      onChangeBank(bank.map((q) => (q.id === editingId ? payload : q)));
      onNotify('Question updated in bank.');
    } else {
      onChangeBank([payload, ...bank]);
      onNotify('Question added to bank.');
    }
    setIsFormOpen(false);
  };

  const handleDuplicate = (q: Question) => {
    const clone: Question = {
      ...q,
      id: `q-copy-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text: `${q.text} (Copy)`,
      options: q.options ? [...q.options] : undefined,
    };
    onChangeBank([clone, ...bank]);
    onNotify('Question duplicated.');
  };

  const handleDelete = (id: string) => {
    onChangeBank(bank.filter((q) => q.id !== id));
    onNotify('Question removed from bank.');
  };

  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      let imported: Question[] = [];
      if (file.name.toLowerCase().endsWith('.json')) {
        imported = parseQuestionBankJson(content);
      } else {
        imported = parseQuestionBankCsv(content);
      }
      if (imported.length === 0) {
        onNotify('No valid questions found in the uploaded file.', 'error');
      } else {
        onChangeBank([...imported, ...bank]);
        onNotify(`Imported ${imported.length} questions from ${file.name}.`);
      }
    } catch {
      onNotify('Could not parse file. Check CSV or JSON formatting.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePasteImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteText.trim()) return;
    // Detect if user pasted CSV with header
    const firstLine = pasteText.trim().split('\n')[0].toLowerCase();
    let imported: Question[] = [];
    if (firstLine.includes(',') && (firstLine.includes('question') || firstLine.includes('text'))) {
      imported = parseQuestionBankCsv(pasteText);
    } else if (pasteText.trim().startsWith('[') || pasteText.trim().startsWith('{')) {
      try {
        imported = parseQuestionBankJson(pasteText);
      } catch {
        imported = [];
      }
    } else {
      imported = parsePlainTextQuestions(pasteText, {
        type: pasteType,
        difficulty: pasteDifficulty,
        topic: pasteTopic,
        marks: pasteMarks,
      });
    }

    if (imported.length === 0) {
      onNotify('No questions could be parsed from your input.', 'error');
      return;
    }

    onChangeBank([...imported, ...bank]);
    setPasteText('');
    setIsPasteOpen(false);
    onNotify(`Added ${imported.length} questions to the bank.`);
  };

  const handleDownloadSampleCsv = () => {
    const csv = exportQuestionBankToCsv(SAMPLE_QUESTION_BANK.slice(0, 6));
    triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'Sample_Question_Bank.csv');
    onNotify('Sample CSV template downloaded.');
  };

  const handleExportCsv = () => {
    const csv = exportQuestionBankToCsv(bank);
    triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'Question_Bank.csv');
    onNotify('Exported Question Bank as CSV.');
  };

  const handleExportJson = () => {
    const json = JSON.stringify(bank, null, 2);
    triggerBlobDownload(new Blob([json], { type: 'application/json' }), 'Question_Bank.json');
    onNotify('Exported Question Bank as JSON.');
  };

  return (
    <div className="space-y-6">
      {/* Section Header & Actions */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            01. Question Bank Repository
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Import questions from CSV or JSON, paste lists directly, or author questions individually with marks, topic, difficulty, and answer keys.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,.txt"
            onChange={handleFileImport}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4 text-slate-500" />
            Import CSV / JSON
          </button>
          <button
            type="button"
            onClick={() => setIsPasteOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-slate-500" />
            Bulk Paste
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Question
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="px-2">
          <div className="text-xs font-medium text-slate-500">Total Questions</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {bank.length}
          </div>
        </div>
        <div className="px-2">
          <div className="text-xs font-medium text-slate-500">Pool Marks</div>
          <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
            {stats.totalMarks}
          </div>
        </div>
        {stats.byType.map((item) => (
          <div key={item.type} className="px-2">
            <div className="text-xs font-medium text-slate-500">{item.type}</div>
            <div className="mt-1 text-2xl font-semibold text-slate-900 font-mono tabular-nums">
              {item.count}
            </div>
          </div>
        ))}
      </div>

      {/* Filter & Utility Bar */}
      <div className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-1 flex-wrap items-center gap-3">
            <div className="relative min-w-[240px] flex-1 max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search questions, topics, or answers..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
              />
            </div>

            {/* Interactive Type Segmented Control */}
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 overflow-x-auto">
              {(['All', ...QUESTION_TYPES] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    typeFilter === t
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by difficulty"
              value={diffFilter}
              onChange={(e) => setDiffFilter(e.target.value as Difficulty | 'All')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Difficulties</option>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by topic"
              value={topicFilter}
              onChange={(e) => setTopicFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="All">All Topics</option>
              {topics.map((tp) => (
                <option key={tp} value={tp}>
                  {tp}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={handleDownloadSampleCsv}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              CSV Format
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Export CSV
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                onChangeBank(SAMPLE_QUESTION_BANK);
                onNotify('Loaded sample 36-question Computer Science bank.');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Load Sample
            </button>
            {bank.length > 0 && (
              confirmClear ? (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onChangeBank([]);
                      setConfirmClear(false);
                      onNotify('Question bank cleared.');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 font-semibold text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="rounded-lg px-2 py-1.5 font-medium text-slate-600 hover:bg-slate-100"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-red-600 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Clear All
                </button>
              )
            )}
          </div>
        </div>

        {/* Question Table */}
        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-base font-semibold text-slate-900">
              {bank.length === 0 ? 'Your question bank is empty' : 'No questions match your current filters'}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {bank.length === 0
                ? 'Import a CSV/JSON file, add questions manually, or load the sample bank to get started.'
                : 'Clear your search query or reset filters to view all questions.'}
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              {bank.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={openAddModal}
                    className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                  >
                    Add First Question
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeBank(SAMPLE_QUESTION_BANK)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Load Sample Bank
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter('All');
                    setDiffFilter('All');
                    setTopicFilter('All');
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-4 pr-3 w-12 font-mono">#</th>
                  <th className="py-3 px-3">Question Prompt & Metadata</th>
                  <th className="py-3 px-3 w-32">Topic</th>
                  <th className="py-3 px-3 w-28">Type</th>
                  <th className="py-3 px-3 w-24">Difficulty</th>
                  <th className="py-3 px-3 w-20 text-right">Marks</th>
                  <th className="py-3 pl-3 pr-4 w-28 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filtered.map((q, idx) => (
                  <tr key={q.id} className="hover:bg-slate-50/80 transition-colors align-top">
                    <td className="py-3.5 pl-4 pr-3 font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-medium text-slate-900 leading-relaxed">{q.text}</p>
                      {q.type === 'MCQ' && q.options && q.options.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          {q.options.map((opt, optIdx) => {
                            const isCorrect =
                              q.correctAnswer &&
                              opt.trim().toLowerCase() === q.correctAnswer.trim().toLowerCase();
                            return (
                              <span
                                key={optIdx}
                                className={isCorrect ? 'font-semibold text-emerald-700' : ''}
                              >
                                ({String.fromCharCode(97 + optIdx)}) {opt}
                                {isCorrect ? ' [Key]' : ''}
                              </span>
                            );
                          })}
                        </div>
                      )}
                      {q.type !== 'MCQ' && q.correctAnswer && (
                        <p className="mt-1 text-xs text-slate-500 line-clamp-2">
                          Answer Key: {q.correctAnswer}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-xs text-slate-700 whitespace-nowrap">
                      {q.topic}
                    </td>
                    <td className="py-3.5 px-3 text-xs font-medium text-slate-700 whitespace-nowrap">
                      {q.type}
                    </td>
                    <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                      <span
                        className={
                          q.difficulty === 'Hard'
                            ? 'font-semibold text-red-700'
                            : q.difficulty === 'Medium'
                            ? 'font-medium text-amber-700'
                            : 'font-medium text-emerald-700'
                        }
                      >
                        {q.difficulty}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {q.marks}
                    </td>
                    <td className="py-3.5 pl-3 pr-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(q)}
                          title="Edit question"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicate(q)}
                          title="Duplicate question"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(q.id)}
                          title="Delete question"
                          className="rounded-md p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Footer Next Step Prompt */}
      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <p className="text-xs text-slate-500 tabular-nums">
          Showing {filtered.length} of {bank.length} questions in repository
        </p>
        <button
          type="button"
          onClick={onProceedToTemplate}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          Continue to Paper Template →
        </button>
      </div>

      {/* Add / Edit Question Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingId ? 'Edit Question' : 'Add Question to Bank'}
              </h2>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveForm} className="space-y-4 p-6">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Question Statement
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.text}
                  onChange={(e) => setForm({ ...form, text: e.target.value })}
                  placeholder="Enter the full question prompt..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as QuestionType })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {QUESTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Difficulty
                  </label>
                  <select
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Topic</label>
                  <input
                    type="text"
                    value={form.topic}
                    onChange={(e) => setForm({ ...form, topic: e.target.value })}
                    placeholder="e.g. Algorithms"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Marks</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={form.marks}
                    onChange={(e) => setForm({ ...form, marks: Number(e.target.value) })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              {form.type === 'MCQ' && (
                <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      Multiple Choice Options
                    </span>
                    <span className="text-xs text-slate-500">
                      Select radio button to mark correct key
                    </span>
                  </div>
                  {(form.options || ['', '', '', '']).map((opt, idx) => {
                    const isChecked =
                      Boolean(opt.trim()) &&
                      (form.correctAnswer || '').trim().toLowerCase() === opt.trim().toLowerCase();
                    return (
                      <div key={idx} className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="correct-mcq-opt"
                          checked={isChecked}
                          onChange={() => setForm({ ...form, correctAnswer: opt })}
                          aria-label={`Mark option ${String.fromCharCode(65 + idx)} correct`}
                          className="h-4 w-4 text-blue-700"
                        />
                        <span className="w-5 font-mono text-xs font-semibold text-slate-500">
                          ({String.fromCharCode(97 + idx)})
                        </span>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const nextOpts = [...(form.options || ['', '', '', ''])];
                            const prevVal = nextOpts[idx];
                            nextOpts[idx] = e.target.value;
                            const nextCorrect =
                              form.correctAnswer === prevVal ? e.target.value : form.correctAnswer;
                            setForm({ ...form, options: nextOpts, correctAnswer: nextCorrect });
                          }}
                          placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {form.type === 'MCQ' ? 'Correct Answer Text' : 'Model Answer / Key'}
                </label>
                <input
                  type="text"
                  value={form.correctAnswer || ''}
                  onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
                  placeholder={
                    form.type === 'MCQ'
                      ? 'Exact text of the correct option'
                      : 'Concise answer key or expected points'
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Marking Rubric / Solution Notes (Optional)
                </label>
                <input
                  type="text"
                  value={form.solutionNotes || ''}
                  onChange={(e) => setForm({ ...form, solutionNotes: e.target.value })}
                  placeholder="e.g. 2 marks for recurrence, 3 marks for trace"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  {editingId ? 'Save Changes' : 'Add Question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Paste Modal */}
      {isPasteOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">Bulk Paste Questions</h2>
              <button
                type="button"
                onClick={() => setIsPasteOpen(false)}
                className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handlePasteImport} className="space-y-4 p-6">
              <p className="text-xs text-slate-600">
                Paste numbered or blank-line-separated questions, raw CSV (with headers), or a JSON array. Plain-text questions will use the defaults below.
              </p>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
                  <select
                    value={pasteType}
                    onChange={(e) => setPasteType(e.target.value as QuestionType)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {QUESTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Difficulty
                  </label>
                  <select
                    value={pasteDifficulty}
                    onChange={(e) => setPasteDifficulty(e.target.value as Difficulty)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    {DIFFICULTIES.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Topic</label>
                  <input
                    type="text"
                    value={pasteTopic}
                    onChange={(e) => setPasteTopic(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Marks</label>
                  <input
                    type="number"
                    min={1}
                    value={pasteMarks}
                    onChange={(e) => setPasteMarks(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>

              <textarea
                rows={8}
                required
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={`1. Define asymptotic notation Big-O, Big-Omega, and Big-Theta.\n2. Explain how Dijkstra's algorithm maintains a priority queue.\n3. Compare B-Trees and Hash Indexes for range queries.`}
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
              />

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setIsPasteOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  Parse & Add Questions
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

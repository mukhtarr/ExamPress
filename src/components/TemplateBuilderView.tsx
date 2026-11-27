import React, { useMemo, useRef } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { Difficulty, PaperTemplate, Question, QuestionType, SectionRule } from '../types/exam';
import { analyzeTemplateFeasibility, getTemplateTotalMarks } from '../utils/generator';
import { parsePaperTemplateJson } from '../utils/parsers';
import { triggerBlobDownload } from '../utils/exporters';
import { DEFAULT_TEMPLATE } from '../data/sampleData';

interface TemplateBuilderViewProps {
  bank: Question[];
  template: PaperTemplate;
  numberOfSets: number;
  onChangeTemplate: (next: PaperTemplate) => void;
  onNotify: (message: string, tone?: 'info' | 'error') => void;
  onProceedToGenerate: () => void;
}

export const TemplateBuilderView: React.FC<TemplateBuilderViewProps> = ({
  bank,
  template,
  numberOfSets,
  onChangeTemplate,
  onNotify,
  onProceedToGenerate,
}) => {
  const templateFileRef = useRef<HTMLInputElement>(null);

  const topics = useMemo(() => {
    const set = new Set<string>();
    bank.forEach((q) => {
      if (q.topic.trim()) set.add(q.topic.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [bank]);

  const totalMarks = useMemo(() => getTemplateTotalMarks(template), [template]);
  const totalQuestions = useMemo(
    () => template.sections.reduce((acc, sec) => acc + sec.questionCount, 0),
    [template]
  );

  const feasibility = useMemo(
    () => analyzeTemplateFeasibility(bank, template, numberOfSets),
    [bank, template, numberOfSets]
  );

  const updateField = <K extends keyof PaperTemplate>(key: K, value: PaperTemplate[K]) => {
    onChangeTemplate({ ...template, [key]: value });
  };

  const updateSection = (id: string, patch: Partial<SectionRule>) => {
    onChangeTemplate({
      ...template,
      sections: template.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  };

  const addSection = () => {
    const nextIdx = template.sections.length;
    const letter = nextIdx < 26 ? String.fromCharCode(65 + nextIdx) : String(nextIdx + 1);
    const newSec: SectionRule = {
      id: `sec-${Date.now()}`,
      title: `Section ${letter} — New Section`,
      instructions: 'Answer all questions in this section.',
      questionCount: 3,
      marksPerQuestion: 5,
      questionType: 'Any',
      difficulty: 'Mixed',
      topic: 'All',
      enableInternalChoice: false,
    };
    onChangeTemplate({
      ...template,
      sections: [...template.sections, newSec],
    });
    onNotify(`Added ${newSec.title}.`);
  };

  const removeSection = (id: string) => {
    if (template.sections.length <= 1) {
      onNotify('A template must contain at least one section.', 'error');
      return;
    }
    onChangeTemplate({
      ...template,
      sections: template.sections.filter((s) => s.id !== id),
    });
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= template.sections.length) return;
    const next = [...template.sections];
    [next[index], next[target]] = [next[target], next[index]];
    onChangeTemplate({ ...template, sections: next });
  };

  const handleImportTemplate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      const parsed = parsePaperTemplateJson(content);
      onChangeTemplate(parsed);
      onNotify(`Loaded template from ${file.name}.`);
    } catch {
      onNotify('Invalid template JSON file.', 'error');
    } finally {
      if (templateFileRef.current) templateFileRef.current.value = '';
    }
  };

  const handleExportTemplate = () => {
    triggerBlobDownload(
      new Blob([JSON.stringify(template, null, 2)], { type: 'application/json' }),
      `${template.courseCode || 'Exam'}_Template.json`
    );
    onNotify('Template downloaded as JSON.');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            02. Question Paper Template Blueprint
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Configure examination header metadata, general instructions, and section-by-section question selection rules.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={templateFileRef}
            type="file"
            accept=".json"
            onChange={handleImportTemplate}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => templateFileRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="h-4 w-4 text-slate-500" />
            Import Template JSON
          </button>
          <button
            type="button"
            onClick={handleExportTemplate}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4 text-slate-500" />
            Export Template
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeTemplate(structuredClone(DEFAULT_TEMPLATE));
              onNotify('Reset to default 50-mark 3-section exam template.');
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4 text-slate-500" />
            Reset Default
          </button>
        </div>
      </div>

      {/* Main Two-Column Blueprint Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Paper Header & Instructions */}
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="border-b border-slate-200 pb-3">
              <h2 className="text-base font-semibold text-slate-900">Header & Exam Metadata</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Printed at the top of every generated question paper set.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Institution / University Name
              </label>
              <input
                type="text"
                value={template.institutionName}
                onChange={(e) => updateField('institutionName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Department / Faculty (Optional)
              </label>
              <input
                type="text"
                value={template.departmentName}
                onChange={(e) => updateField('departmentName', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Examination Title
              </label>
              <input
                type="text"
                value={template.examTitle}
                onChange={(e) => updateField('examTitle', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Course Code
                </label>
                <input
                  type="text"
                  value={template.courseCode}
                  onChange={(e) => updateField('courseCode', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Course Title
                </label>
                <input
                  type="text"
                  value={template.courseTitle}
                  onChange={(e) => updateField('courseTitle', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Time Allowed
                </label>
                <input
                  type="text"
                  value={template.duration}
                  onChange={(e) => updateField('duration', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Exam Date
                </label>
                <input
                  type="text"
                  value={template.examDate}
                  onChange={(e) => updateField('examDate', e.target.value)}
                  placeholder="e.g. December 14, 2026"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 pt-1 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={template.showStudentFields}
                onChange={(e) => updateField('showStudentFields', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              Include Roll No. / Candidate Name line on header
            </label>
          </div>

          {/* General Instructions Editor */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900">General Instructions</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Numbered rules displayed before Section A.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  updateField('instructions', [...template.instructions, 'New examination rule.'])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Rule
              </button>
            </div>

            <div className="space-y-2.5">
              {template.instructions.map((inst, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <span className="mt-2 w-5 font-mono text-xs text-slate-500 tabular-nums">
                    {idx + 1}.
                  </span>
                  <input
                    type="text"
                    value={inst}
                    onChange={(e) => {
                      const next = [...template.instructions];
                      next[idx] = e.target.value;
                      updateField('instructions', next);
                    }}
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateField(
                        'instructions',
                        template.instructions.filter((_, i) => i !== idx)
                      )
                    }
                    className="mt-1 rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                    title="Remove instruction"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
              {template.instructions.length === 0 && (
                <p className="text-xs text-slate-500 italic">No general instructions added.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Sections Blueprint & Bank Feasibility */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Section Rules & Mark Distribution
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {template.sections.length} Sections · {totalQuestions} Questions per paper ·{' '}
                  <span className="font-semibold text-slate-900">{totalMarks} Total Marks</span>
                </p>
              </div>
              <button
                type="button"
                onClick={addSection}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" />
                Add Section
              </button>
            </div>

            <div className="divide-y divide-slate-200">
              {template.sections.map((sec, idx) => {
                const diag = feasibility.find((f) => f.sectionId === sec.id);
                const sectionTotal = sec.questionCount * sec.marksPerQuestion;

                return (
                  <div key={sec.id} className="p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex-1 min-w-[240px] space-y-2">
                        <input
                          type="text"
                          value={sec.title}
                          onChange={(e) => updateSection(sec.id, { title: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                        <input
                          type="text"
                          value={sec.instructions}
                          onChange={(e) => updateSection(sec.id, { instructions: e.target.value })}
                          placeholder="Section instructions (e.g., Answer all questions...)"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 focus:border-blue-600 focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums mr-1">
                          {sectionTotal} Marks
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                          title="Move section up"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === template.sections.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                          title="Move section down"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSection(sec.id)}
                          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          title="Delete section"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Questions
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={sec.questionCount}
                          onChange={(e) =>
                            updateSection(sec.id, {
                              questionCount: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Marks Each
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={sec.marksPerQuestion}
                          onChange={(e) =>
                            updateSection(sec.id, {
                              marksPerQuestion: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Type Filter
                        </label>
                        <select
                          value={sec.questionType}
                          onChange={(e) =>
                            updateSection(sec.id, {
                              questionType: e.target.value as QuestionType | 'Any',
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                        >
                          <option value="Any">Any Type</option>
                          <option value="MCQ">MCQ</option>
                          <option value="Short Answer">Short Answer</option>
                          <option value="Long Answer">Long Answer</option>
                          <option value="Numerical">Numerical</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Difficulty
                        </label>
                        <select
                          value={sec.difficulty}
                          onChange={(e) =>
                            updateSection(sec.id, {
                              difficulty: e.target.value as Difficulty | 'Mixed',
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                        >
                          <option value="Mixed">Mixed</option>
                          <option value="Easy">Easy</option>
                          <option value="Medium">Medium</option>
                          <option value="Hard">Hard</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Topic
                        </label>
                        <select
                          value={sec.topic}
                          onChange={(e) => updateSection(sec.id, { topic: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                        >
                          <option value="All">All Topics</option>
                          {topics.map((tp) => (
                            <option key={tp} value={tp}>
                              {tp}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={sec.enableInternalChoice}
                          onChange={(e) =>
                            updateSection(sec.id, { enableInternalChoice: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-300 text-blue-700"
                        />
                        Enable Internal &ldquo;OR&rdquo; Choice per Question (draws 2 questions per slot)
                      </label>

                      {diag && (
                        <div
                          className={`flex items-center gap-1.5 text-xs font-medium ${
                            diag.status === 'ok'
                              ? 'text-emerald-700'
                              : diag.status === 'overlap'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                        >
                          {diag.status === 'ok' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                          {diag.status === 'overlap' && (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          )}
                          {diag.status === 'insufficient' && (
                            <XCircle className="h-3.5 w-3.5 shrink-0" />
                          )}
                          <span className="tabular-nums">{diag.message}</span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Footer Action */}
      <div className="flex items-center justify-between border-t border-slate-200 pt-4">
        <p className="text-xs text-slate-500 tabular-nums">
          Blueprint Total: {totalQuestions} questions · {totalMarks} marks
        </p>
        <button
          type="button"
          onClick={onProceedToGenerate}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          Configure Set Generation →
        </button>
      </div>
    </div>
  );
};

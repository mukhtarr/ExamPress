import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import {
  AppStep,
  GeneratedPaperSet,
  PaperTemplate,
  Question,
  SetGenerationConfig,
} from './types/exam';
import {
  DEFAULT_GENERATION_CONFIG,
  DEFAULT_TEMPLATE,
  SAMPLE_QUESTION_BANK,
} from './data/sampleData';
import { analyzeTemplateFeasibility, generatePaperSets } from './utils/generator';
import { QuestionBankView } from './components/QuestionBankView';
import { TemplateBuilderView } from './components/TemplateBuilderView';
import { SetGeneratorView } from './components/SetGeneratorView';
import { PaperEditorExportView } from './components/PaperEditorExportView';

const STORAGE_KEYS = {
  bank: 'exampress_bank_v1',
  template: 'exampress_template_v1',
  config: 'exampress_config_v1',
  sets: 'exampress_sets_v1',
};

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

export default function App() {
  const [activeStep, setActiveStep] = useState<AppStep>('bank');
  const [bank, setBank] = useState<Question[]>(() =>
    loadFromStorage<Question[]>(STORAGE_KEYS.bank, SAMPLE_QUESTION_BANK)
  );
  const [template, setTemplate] = useState<PaperTemplate>(() =>
    loadFromStorage<PaperTemplate>(STORAGE_KEYS.template, DEFAULT_TEMPLATE)
  );
  const [genConfig, setGenConfig] = useState<SetGenerationConfig>(() =>
    loadFromStorage<SetGenerationConfig>(STORAGE_KEYS.config, DEFAULT_GENERATION_CONFIG)
  );
  const [generatedSets, setGeneratedSets] = useState<GeneratedPaperSet[]>(() =>
    loadFromStorage<GeneratedPaperSet[]>(STORAGE_KEYS.sets, [])
  );
  const [toast, setToast] = useState<ToastMessage | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.bank, JSON.stringify(bank));
    } catch {
      // Ignore storage quota errors
    }
  }, [bank]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.template, JSON.stringify(template));
    } catch {
      // Ignore storage quota errors
    }
  }, [template]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.config, JSON.stringify(genConfig));
    } catch {
      // Ignore storage quota errors
    }
  }, [genConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.sets, JSON.stringify(generatedSets));
    } catch {
      // Ignore storage quota errors
    }
  }, [generatedSets]);

  const notify = (text: string, tone: 'info' | 'error' = 'info') => {
    const id = Date.now();
    setToast({ id, text, tone });
    setTimeout(() => {
      setToast((curr) => (curr && curr.id === id ? null : curr));
    }, 3800);
  };

  const handleGenerateSets = () => {
    if (bank.length === 0) {
      notify('Add or import questions into the Question Bank before generating sets.', 'error');
      setActiveStep('bank');
      return;
    }

    if (template.sections.length === 0) {
      notify('Add at least one section to the Paper Template.', 'error');
      setActiveStep('template');
      return;
    }

    const feasibility = analyzeTemplateFeasibility(bank, template, genConfig.numberOfSets);
    const blocker = feasibility.find((f) => f.status === 'insufficient');
    if (blocker) {
      notify(`${blocker.sectionTitle}: ${blocker.message}`, 'error');
      setActiveStep('generate');
      return;
    }

    const seed = Date.now();
    const sets = generatePaperSets(bank, template, genConfig, seed);
    setGeneratedSets(sets);
    setActiveStep('editor');
    notify(
      `Generated ${sets.length} question paper set${sets.length > 1 ? 's' : ''}. Ready to edit or export.`
    );
  };

  const navItems: { id: AppStep; label: string }[] = [
    { id: 'bank', label: 'Question Bank' },
    { id: 'template', label: 'Paper Template' },
    { id: 'generate', label: 'Set Generator' },
    { id: 'editor', label: 'Edit & Export' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 py-3.5">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveStep('bank')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ExamPress
          </button>

          {/* Zone 2: 4 Single-line Navigation Links */}
          <nav
            aria-label="Primary workflow steps"
            className="flex items-center gap-6 overflow-x-auto text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeStep === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveStep(item.id)}
                  className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-blue-700 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action Button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleGenerateSets}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
            >
              Generate {genConfig.numberOfSets} Set{genConfig.numberOfSets > 1 ? 's' : ''}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-6 py-8">
        {activeStep === 'bank' && (
          <QuestionBankView
            bank={bank}
            onChangeBank={setBank}
            onNotify={notify}
            onProceedToTemplate={() => setActiveStep('template')}
          />
        )}

        {activeStep === 'template' && (
          <TemplateBuilderView
            bank={bank}
            template={template}
            numberOfSets={genConfig.numberOfSets}
            onChangeTemplate={setTemplate}
            onNotify={notify}
            onProceedToGenerate={() => setActiveStep('generate')}
          />
        )}

        {activeStep === 'generate' && (
          <SetGeneratorView
            bank={bank}
            template={template}
            config={genConfig}
            existingSetsCount={generatedSets.length}
            onChangeConfig={setGenConfig}
            onGenerate={handleGenerateSets}
            onGoToEditor={() => setActiveStep('editor')}
          />
        )}

        {activeStep === 'editor' && (
          <PaperEditorExportView
            sets={generatedSets}
            bank={bank}
            includeAnswerKey={genConfig.includeAnswerKey}
            onToggleAnswerKey={(next) =>
              setGenConfig({ ...genConfig, includeAnswerKey: next })
            }
            onUpdateSets={setGeneratedSets}
            onRegenerateAll={handleGenerateSets}
            onGoToGenerator={() => setActiveStep('generate')}
            onNotify={notify}
          />
        )}
      </main>

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-5 right-5 z-50 flex items-center gap-2.5 rounded-lg border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.tone === 'error'
              ? 'border-red-200 bg-red-50 text-red-900'
              : 'border-slate-200 bg-white text-slate-900'
          }`}
        >
          {toast.tone === 'error' ? (
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-1 rounded p-0.5 text-slate-400 hover:text-slate-700"
            aria-label="Dismiss message"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

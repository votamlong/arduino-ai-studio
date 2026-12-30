import React from 'react';
import { Sparkles, Code2, Cpu, Activity, Check } from 'lucide-react';
import type { WizardStep } from '../types';

interface WizardStepperProps {
  currentStep: WizardStep;
  hasGeneratedCode: boolean;
  onSelectStep: (step: WizardStep) => void;
}

const STEPS: {
  id: WizardStep;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 1, title: 'Bước 1', subtitle: 'Chọn bo & Mô tả AI', icon: Sparkles },
  { id: 2, title: 'Bước 2', subtitle: 'Code & Nối dây', icon: Code2 },
  { id: 3, title: 'Bước 3', subtitle: 'Biên dịch & Nạp USB', icon: Cpu },
  { id: 4, title: 'Bước 4', subtitle: 'Chạy thử & Đánh giá', icon: Activity },
];

export const WizardStepper: React.FC<WizardStepperProps> = ({
  currentStep,
  hasGeneratedCode,
  onSelectStep,
}) => {
  return (
    <nav aria-label="Quy trình 4 bước Arduino" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {STEPS.map((step) => {
        const Icon = step.icon;
        const isActive = currentStep === step.id;
        const isCompleted = currentStep > step.id;
        const isDisabled = step.id === 2 && !hasGeneratedCode && currentStep === 1;

        return (
          <button
            key={step.id}
            type="button"
            disabled={isDisabled}
            onClick={() => onSelectStep(step.id)}
            className={`group flex items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
              isActive
                ? 'border-teal-400 bg-teal-500/15 shadow-lg shadow-teal-500/10'
                : isCompleted
                ? 'border-emerald-500/40 bg-emerald-500/10 hover:border-emerald-400/70'
                : isDisabled
                ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 opacity-50'
                : 'border-slate-800 bg-slate-900/70 hover:border-slate-600 hover:bg-slate-800/80'
            }`}
          >
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl font-bold ${
                isActive
                  ? 'bg-teal-400 text-slate-950'
                  : isCompleted
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-slate-800 text-slate-400 group-hover:text-slate-200'
              }`}
            >
              {isCompleted ? <Check className="h-6 w-6" /> : <Icon className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <div
                className={`text-sm font-bold tracking-wide uppercase ${
                  isActive ? 'text-teal-300' : isCompleted ? 'text-emerald-300' : 'text-slate-400'
                }`}
              >
                {step.title}
              </div>
              <div className="truncate text-base font-semibold text-white">{step.subtitle}</div>
            </div>
          </button>
        );
      })}
    </nav>
  );
};

'use client';

import type { ExplanationDto } from '@careloop/shared';
import { useT } from '../lib/i18n/context';
import { ReviewNoticeBanner } from './ReviewNoticeBanner';

const sectionKeys = ['resultMeaning', 'nextStep', 'meaningAndDiagnosis', 'contactClinic', 'limitations'] as const;

export type ExplanationViewInput = Omit<ExplanationDto, 'doctorNote'> & {
  doctorNote?: string | null;
};

export function ExplanationView({ explanation }: { explanation: ExplanationViewInput }) {
  const { t } = useT();
  const arabic = explanation.language === 'AR';
  return (
    <div className="space-y-3 text-sm text-slate-800">
      {explanation.reviewNotice === 'UNREVIEWED_TRANSLATION' && <ReviewNoticeBanner forceShow />}
      {sectionKeys.map((key) => explanation.sections[key] && (
        <section key={key}>
          <h3 className="font-semibold">{t(`explanation_${key}`)}</h3>
          <p lang={arabic ? 'ar' : 'en'} dir={arabic ? 'rtl' : 'ltr'} className="whitespace-pre-line">{explanation.sections[key]}</p>
        </section>
      ))}
      {explanation.doctorNote && (
        <aside className="rounded-lg border border-slate-300 bg-slate-50 p-4">
          <h3 className="font-semibold">{t('explanation_doctorNote')}</h3>
          <p dir="auto" className="whitespace-pre-line">{explanation.doctorNote}</p>
          <p className="mt-1 text-xs">{t('patient_noteNotTranslated')}</p>
        </aside>
      )}
      {explanation.notTranslatedNote && <p lang="ar" dir="rtl">{explanation.notTranslatedNote}</p>}
      {explanation.disclaimer && <p lang={arabic ? 'ar' : 'en'} dir={arabic ? 'rtl' : 'ltr'}>{explanation.disclaimer}</p>}
    </div>
  );
}

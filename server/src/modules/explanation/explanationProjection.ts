import { type ExplanationDraft } from '@prisma/client';
import { ExplanationDtoSchema } from '@careloop/shared';
import { fixedSentences } from './catalog';
import { isSafePatientDoctorNote } from './validator';

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function string(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function projectExplanation(row: ExplanationDraft, current = true) {
  let parsed: unknown;
  let plainText = '';
  try {
    parsed = JSON.parse(row.text);
  } catch {
    // Older rows can store plain prose. Suppress malformed serialized objects.
    if (!/^[\s]*[{\[]/.test(row.text)) plainText = row.text;
  }
  const output = record(parsed);
  const sections = record(output.sections);
  const doctorNote = string(output.doctorNote ?? sections.doctorNote);
  const arabic = row.language === 'AR';

  return ExplanationDtoSchema.parse({
    id: row.id,
    language: row.language,
    status: row.status,
    current,
    inputHash: row.inputHash,
    reviewNotice: arabic ? 'UNREVIEWED_TRANSLATION' : 'NONE',
    sections: {
      resultMeaning: string(sections.resultMeaning) || plainText,
      nextStep: string(sections.nextStep),
      meaningAndDiagnosis: string(sections.meaningAndDiagnosis),
      contactClinic: string(sections.contactClinic),
      limitations: string(sections.limitations),
    },
    doctorNote: doctorNote && isSafePatientDoctorNote(doctorNote) ? doctorNote : null,
    disclaimer: string(output.disclaimer),
    notTranslatedNote: arabic ? string(output.notTranslatedNote) || fixedSentences.AR.notTranslatedNote : null,
  });
}

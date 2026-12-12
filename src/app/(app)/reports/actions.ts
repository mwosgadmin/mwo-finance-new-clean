'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ReportError, saveReport, submitReport, updateReportNames } from '@/lib/dal/reports';
import { formError, saved, type FormState } from '@/lib/form-action';

export type ReportFormState = FormState;

const SHOWN = [ReportError];
const refreshReports = () => revalidatePath('/reports', 'layout');

export async function saveReportAction(_prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  let id: string;
  try {
    id = await saveReport(Object.fromEntries(formData));
  } catch (e) {
    return formError(e, SHOWN);
  }
  revalidatePath('/reports');
  redirect(`/reports/${id}`);
}

export async function submitReportAction(_prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  return saved(async () => { await submitReport(formData.get('id')); return 'Marked as the submitted copy.'; }, SHOWN, refreshReports);
}

export async function saveNamesAction(_prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  return saved(async () => {
    await updateReportNames(Object.fromEntries(formData));
    return 'Saved. New reports use these names; saved reports keep the names they were saved with.';
  }, SHOWN, refreshReports);
}

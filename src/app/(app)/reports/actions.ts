'use server';

import { revalidatePath } from 'next/cache';
import { redirect, unstable_rethrow } from 'next/navigation';
import { ReportError, saveReport, submitReport, updateReportNames } from '@/lib/dal/reports';

export type ReportFormState = { ok?: string; error?: string } | undefined;

function failed(e: unknown): ReportFormState {
  unstable_rethrow(e);
  if (e instanceof ReportError) return { error: e.message };
  console.error(e);
  return { error: 'Something went wrong. Please try again.' };
}

export async function saveReportAction(_prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  let id: string;
  try {
    id = await saveReport(Object.fromEntries(formData));
  } catch (e) {
    return failed(e);
  }
  revalidatePath('/reports');
  redirect(`/reports/${id}`);
}

export async function submitReportAction(_prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  try {
    await submitReport(formData.get('id'));
  } catch (e) {
    return failed(e);
  }
  revalidatePath('/reports', 'layout');
  return { ok: 'Marked as the submitted copy.' };
}

export async function saveNamesAction(_prev: ReportFormState, formData: FormData): Promise<ReportFormState> {
  try {
    await updateReportNames(Object.fromEntries(formData));
  } catch (e) {
    return failed(e);
  }
  revalidatePath('/reports', 'layout');
  return { ok: 'Saved. New reports use these names; saved reports keep the names they were saved with.' };
}

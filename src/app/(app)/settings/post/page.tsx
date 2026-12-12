import Link from 'next/link';
import { getPostSettingsForEdit } from '@/lib/dal/post';
import { DEFAULT_TIME_ZONE, missingPostSettings, timeZones } from '@/lib/post';
import { PostForm } from './post-form';

export default async function PostSettingsPage() {
  const { settings, localEntries, today } = await getPostSettingsForEdit();
  const missing = missingPostSettings(settings);
  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <Link href="/settings" className="text-xs text-ink-2 hover:underline">← Settings</Link>
        <h1 className="mt-1 text-xl font-semibold">Post &amp; currency</h1>
        <p className="mt-1 text-sm text-ink-2">
          Who the books belong to, the local currency cash is held in besides USD, the time zone the office works in, and
          the first year the books cover.
        </p>
      </header>
      {missing.length > 0 && (
        <p className="rounded-lg border border-warn/40 bg-warn-soft/60 px-4 py-3 text-sm">
          Still to set: {missing.join(', ')}.
          {!settings.timeZone && ` Until a time zone is set, “today” is taken in ${DEFAULT_TIME_ZONE}, which can put an entry on the wrong day.`}
        </p>
      )}
      <PostForm settings={settings} localEntries={localEntries} timeZones={timeZones()} today={today} />
    </div>
  );
}
